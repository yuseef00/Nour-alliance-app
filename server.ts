import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import { GoogleGenAI, ThinkingLevel, type Content } from '@google/genai';

interface FirebaseAppletConfig {
  projectId: string;
  apiKey: string;
  firestoreDatabaseId: string;
}

type AiMode = 'general' | 'dream' | 'religious';
type AppLang = 'ar' | 'en';

interface AiQuotaStatus {
  dailyLimit: number;
  costPerRequest: number;
  pointsUsed: number;
  pointsRemaining: number;
  dateKey: string;
  resetAtIso: string;
}

interface QuotaBucket {
  dateKey: string;
  pointsUsed: number;
}

interface HistoryTurn {
  role: 'user' | 'assistant';
  text: string;
}

interface VerifiedUser {
  uid: string;
  emailVerified: boolean;
  idToken: string;
}

const DAILY_POINT_LIMIT = 5;
const COST_PER_REQUEST = 2;
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function loadFirebaseConfig(): FirebaseAppletConfig | null {
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) return null;
    const raw = fs.readFileSync(cfgPath, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<FirebaseAppletConfig>;
    if (!parsed.projectId || !parsed.apiKey || !parsed.firestoreDatabaseId) return null;
    return {
      projectId: parsed.projectId,
      apiKey: parsed.apiKey,
      firestoreDatabaseId: parsed.firestoreDatabaseId,
    };
  } catch {
    return null;
  }
}

const firebaseCfg = loadFirebaseConfig();

let cachedAiClient: GoogleGenAI | null = null;
function getAiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  if (!cachedAiClient) {
    cachedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedAiClient;
}

function getCurrentUtcDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function getNextResetIso(): string {
  const now = new Date();
  const nextMidnight = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0, 0)
  );
  return nextMidnight.toISOString();
}

function buildQuotaStatus(pointsUsed: number, dateKey: string): AiQuotaStatus {
  const clampedUsed = Math.max(0, Math.min(DAILY_POINT_LIMIT, Math.round(pointsUsed)));
  return {
    dailyLimit: DAILY_POINT_LIMIT,
    costPerRequest: COST_PER_REQUEST,
    pointsUsed: clampedUsed,
    pointsRemaining: Math.max(0, DAILY_POINT_LIMIT - clampedUsed),
    dateKey,
    resetAtIso: getNextResetIso(),
  };
}

// In-memory daily quota store (keyed by verified uid or guest fingerprint)
const memoryQuotaMap = new Map<string, QuotaBucket>();
// Lightweight short-term IP cap for unauthenticated bursts
const ipQuotaMap = new Map<string, QuotaBucket>();

function pruneStaleQuotaEntries(todayKey: string) {
  if (memoryQuotaMap.size > 5000) {
    for (const [k, v] of memoryQuotaMap.entries()) {
      if (v.dateKey !== todayKey) memoryQuotaMap.delete(k);
    }
  }
  if (ipQuotaMap.size > 5000) {
    for (const [k, v] of ipQuotaMap.entries()) {
      if (v.dateKey !== todayKey) ipQuotaMap.delete(k);
    }
  }
}

function getMemoryPoints(map: Map<string, QuotaBucket>, key: string, dateKey: string): number {
  const entry = map.get(key);
  if (!entry || entry.dateKey !== dateKey) return 0;
  return entry.pointsUsed;
}

function setMemoryPoints(
  map: Map<string, QuotaBucket>,
  key: string,
  dateKey: string,
  pointsUsed: number
) {
  map.set(key, {
    dateKey,
    pointsUsed: Math.max(0, Math.min(DAILY_POINT_LIMIT, Math.round(pointsUsed))),
  });
}

async function verifyBearerToken(authHeader: string | undefined): Promise<VerifiedUser | null> {
  if (!authHeader || !firebaseCfg) return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  const idToken = match[1].trim();
  if (!idToken || idToken.length > 4096) return null;

  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseCfg.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!res.ok) return null;
    const json = (await res.json()) as {
      users?: { localId?: string; emailVerified?: boolean }[];
    };
    const u = json.users?.[0];
    if (!u?.localId || !/^[a-zA-Z0-9_-]{1,128}$/.test(u.localId)) {
      return null;
    }
    return {
      uid: u.localId,
      emailVerified: Boolean(u.emailVerified),
      idToken,
    };
  } catch {
    return null;
  }
}

async function readFirestoreDailyPoints(
  user: VerifiedUser,
  dateKey: string
): Promise<number | null> {
  if (!firebaseCfg || !user.emailVerified) return null;
  const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseCfg.projectId
  )}/databases/${encodeURIComponent(
    firebaseCfg.firestoreDatabaseId
  )}/documents/users/${encodeURIComponent(user.uid)}/aiQuota/${encodeURIComponent(dateKey)}`;
  try {
    const res = await fetch(docUrl, {
      headers: { Authorization: `Bearer ${user.idToken}` },
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      fields?: { pointsUsed?: { integerValue?: string; doubleValue?: number } };
    };
    const raw = json.fields?.pointsUsed?.integerValue ?? json.fields?.pointsUsed?.doubleValue;
    const num = Number(raw);
    return Number.isFinite(num) ? Math.max(0, Math.min(DAILY_POINT_LIMIT, Math.round(num))) : 0;
  } catch {
    return null;
  }
}

async function writeFirestoreDailyPoints(
  user: VerifiedUser,
  dateKey: string,
  pointsUsed: number
): Promise<void> {
  if (!firebaseCfg || !user.emailVerified) return;
  const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseCfg.projectId
  )}/databases/${encodeURIComponent(
    firebaseCfg.firestoreDatabaseId
  )}/documents/users/${encodeURIComponent(user.uid)}/aiQuota/${encodeURIComponent(dateKey)}`;
  try {
    await fetch(docUrl, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${user.idToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        fields: {
          uid: { stringValue: user.uid },
          dateKey: { stringValue: dateKey },
          pointsUsed: { integerValue: String(Math.min(DAILY_POINT_LIMIT, Math.max(0, pointsUsed))) },
          updatedAt: { timestampValue: new Date().toISOString() },
        },
      }),
    });
  } catch {
    // Non-fatal: in-memory store still enforces limit for the session
  }
}

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  const first = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  const raw = (first ? first.split(',')[0] : req.socket.remoteAddress || 'unknown').trim();
  return raw.slice(0, 64) || 'unknown';
}

function resolveGuestBucketKey(req: Request): { clientKey: string; ipKey: string } {
  const rawClient = String(req.headers['x-nour-client-id'] || '').trim();
  const safeClient = /^[a-zA-Z0-9_-]{6,80}$/.test(rawClient) ? rawClient : '';
  const ip = getClientIp(req);
  const ipKey = `ip:${ip}`;
  const clientKey = safeClient ? `guest:${safeClient}` : ipKey;
  return { clientKey, ipKey };
}

async function getCallerPointsUsed(req: Request): Promise<{
  dateKey: string;
  pointsUsed: number;
  verifiedUser: VerifiedUser | null;
  memKey: string;
  ipKey: string;
}> {
  const dateKey = getCurrentUtcDateKey();
  pruneStaleQuotaEntries(dateKey);

  const verifiedUser = await verifyBearerToken(req.headers.authorization);
  const { clientKey, ipKey } = resolveGuestBucketKey(req);

  if (verifiedUser) {
    const memKey = `uid:${verifiedUser.uid}`;
    const memPoints = getMemoryPoints(memoryQuotaMap, memKey, dateKey);
    const remotePoints = await readFirestoreDailyPoints(verifiedUser, dateKey);
    const pointsUsed = Math.max(memPoints, remotePoints ?? 0);
    setMemoryPoints(memoryQuotaMap, memKey, dateKey, pointsUsed);
    return { dateKey, pointsUsed, verifiedUser, memKey, ipKey };
  }

  const clientPoints = getMemoryPoints(memoryQuotaMap, clientKey, dateKey);
  const ipPoints = getMemoryPoints(ipQuotaMap, ipKey, dateKey);
  const pointsUsed = Math.max(clientPoints, ipPoints);
  return { dateKey, pointsUsed, verifiedUser: null, memKey: clientKey, ipKey };
}

function buildSystemInstruction(mode: AiMode, lang: AppLang): string {
  const baseLang =
    lang === 'en'
      ? 'Respond in clear, respectful, structured English.'
      : 'أجب باللغة العربية الفصحى الواضحة والميسرة وبأسلوب لطيف ومنظّم.';

  if (mode === 'dream') {
    return [
      'You are a knowledgeable, balanced general Islamic assistant inside the "Nour" app.',
      baseLang,
      'The user is asking about dream interpretation (تفسير الأحلام / الرؤى).',
      'Provide calm, comforting, realistic guidance inspired by classical Sunni scholarly principles (such as Ibn Sirin principles and Prophetic etiquette regarding good dreams vs troubling dreams).',
      'Clearly remind the user gently that dream interpretation is speculative (ظني لا يُبنى عليه حكم شرعي أو يقين غيبي) and advise seeking goodness and refuge in Allah from bad dreams.',
      'Never give medical/legal diagnoses or claim knowledge of the unseen (الغيب). Keep answer concise (under 240 words).',
    ].join('\n');
  }

  if (mode === 'religious') {
    return [
      'You are a balanced, respectful Islamic Q&A and general helpful assistant inside the "Nour" app.',
      baseLang,
      'Focus on authentic Quran & Sunnah principles, mainstream Sunni jurisprudence, good character, and worship guidance.',
      'When there is valid scholarly difference or personal ruling nuance, mention it fairly and advise consulting a trusted local scholar/Mufti for personal fatwas.',
      'Be accurate when referencing Quran verses or Hadith; do not invent chains or verse numbers. Keep answer clear and concise (under 260 words).',
    ].join('\n');
  }

  return [
    'You are "Nour Assistant", a helpful, polite, general-purpose AI companion inside the Nour Quran app.',
    baseLang,
    'You can help with general everyday questions, productivity, learning, religious questions, and dream etiquette/interpretation.',
    'Keep answers practical, concise, respectful, and accurate (under 250 words).',
  ].join('\n');
}

const VALID_SPA_PATHS = new Set([
  '/',
  '/quran',
  '/tafsir',
  '/recitations',
  '/library',
  '/adhkar',
  '/prayer-times',
  '/admin',
  '/privacy-policy',
]);

function normalizeReqPathname(rawUrl: string | undefined): string {
  const pathPart = (rawUrl || '/').split('?')[0].split('#')[0];
  try {
    const decoded = decodeURIComponent(pathPart);
    return decoded.replace(/\/+$/, '').toLowerCase() || '/';
  } catch {
    return pathPart.replace(/\/+$/, '').toLowerCase() || '/';
  }
}

function isStaticOrViteInternal(rawPath: string): boolean {
  if (
    rawPath.startsWith('/@') ||
    rawPath.startsWith('/src/') ||
    rawPath.startsWith('/node_modules/') ||
    rawPath.startsWith('/assets/') ||
    rawPath.startsWith('/api/')
  ) {
    return true;
  }
  return /\.(js|mjs|cjs|ts|tsx|jsx|css|png|jpg|jpeg|webp|gif|svg|ico|json|webmanifest|woff|woff2|ttf|map|txt|xml|mp3|wav|ogg)$/i.test(
    rawPath
  );
}

function isAllowedApiOrigin(origin: string | undefined, host: string | undefined): boolean {
  if (!origin) return true; // Same-origin or native non-browser client
  const normalized = origin.toLowerCase();
  if (
    normalized === 'https://nouralqran.vercel.app' ||
    normalized === 'capacitor://localhost' ||
    normalized === 'http://localhost' ||
    normalized === 'https://localhost' ||
    normalized.startsWith('http://localhost:') ||
    normalized.startsWith('http://127.0.0.1:')
  ) {
    return true;
  }
  const appUrl = (process.env.APP_URL || '').trim().toLowerCase().replace(/\/+$/, '');
  if (appUrl && normalized === appUrl) {
    return true;
  }
  if (host) {
    const cleanHost = host.toLowerCase();
    if (normalized === `https://${cleanHost}` || normalized === `http://${cleanHost}`) {
      return true;
    }
  }
  return false;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  // Scoped CORS for /api/* routes (strict allowlist)
  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    const origin = req.headers.origin;
    const host = req.headers.host;
    if (origin && isAllowedApiOrigin(origin, host)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization, X-Nour-Client-Id'
      );
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, aiConfigured: Boolean(getAiClient()) });
  });

  app.get('/api/ai/quota', async (req: Request, res: Response) => {
    try {
      const state = await getCallerPointsUsed(req);
      res.json(buildQuotaStatus(state.pointsUsed, state.dateKey));
    } catch {
      const dateKey = getCurrentUtcDateKey();
      res.json(buildQuotaStatus(0, dateKey));
    }
  });

  app.post('/api/ai/ask', async (req: Request, res: Response) => {
    const body = (req.body || {}) as {
      question?: unknown;
      mode?: unknown;
      lang?: unknown;
      history?: unknown;
    };

    const lang: AppLang = body.lang === 'en' ? 'en' : 'ar';
    const mode: AiMode =
      body.mode === 'dream' || body.mode === 'religious' ? body.mode : 'general';
    const question = typeof body.question === 'string' ? body.question.trim() : '';

    if (!question || question.length < 2) {
      res.status(400).json({
        error:
          lang === 'ar'
            ? 'يرجى كتابة سؤالك أولاً.'
            : 'Please enter a valid question first.',
      });
      return;
    }

    if (question.length > 1200) {
      res.status(400).json({
        error:
          lang === 'ar'
            ? 'النص طويل جداً، يرجى اختصار السؤال إلى ١٢٠٠ حرف كحد أقصى.'
            : 'Question is too long (maximum 1200 characters).',
      });
      return;
    }

    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error:
          lang === 'ar'
            ? 'خدمة المساعد الذكي غير مفعلة حالياً على الخادم. يرجى المحاولة لاحقاً.'
            : 'AI Assistant service is currently not configured on the server.',
      });
      return;
    }

    const state = await getCallerPointsUsed(req);
    const currentQuota = buildQuotaStatus(state.pointsUsed, state.dateKey);

    if (currentQuota.pointsRemaining < COST_PER_REQUEST) {
      res.status(429).json({
        error:
          lang === 'ar'
            ? 'استنفدت نقاطك اليومية المتاحة (٥ نقاط يومياً، كل طلب بنقطتين). تتجدد النقاط تلقائياً غداً إن شاء الله.'
            : 'You have reached your daily point limit (5 points/day, 2 points/request). Your points reset automatically tomorrow.',
        quota: currentQuota,
      });
      return;
    }

    const safeHistory: HistoryTurn[] = Array.isArray(body.history)
      ? body.history
          .slice(-4)
          .filter(
            (item): item is HistoryTurn =>
              Boolean(item) &&
              typeof item === 'object' &&
              ((item as HistoryTurn).role === 'user' ||
                (item as HistoryTurn).role === 'assistant') &&
              typeof (item as HistoryTurn).text === 'string' &&
              (item as HistoryTurn).text.trim().length > 0
          )
          .map((item) => ({
            role: item.role,
            text: item.text.trim().slice(0, 800),
          }))
      : [];

    const contents: Content[] = [
      ...safeHistory.map((turn) => ({
        role: turn.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: turn.text }],
      })),
      {
        role: 'user',
        parts: [{ text: question }],
      },
    ];

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents,
        config: {
          systemInstruction: buildSystemInstruction(mode, lang),
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const answer = (response.text || '').trim();
      if (!answer) {
        res.status(502).json({
          error:
            lang === 'ar'
              ? 'لم يرد المساعد بإجابة واضحة، لم يتم خصم أي نقاط. حاول مجدداً.'
              : 'Assistant returned an empty response. No points were deducted.',
          quota: currentQuota,
        });
        return;
      }

      const nextPointsUsed = Math.min(DAILY_POINT_LIMIT, state.pointsUsed + COST_PER_REQUEST);
      setMemoryPoints(memoryQuotaMap, state.memKey, state.dateKey, nextPointsUsed);
      if (!state.verifiedUser) {
        setMemoryPoints(ipQuotaMap, state.ipKey, state.dateKey, nextPointsUsed);
      } else {
        await writeFirestoreDailyPoints(state.verifiedUser, state.dateKey, nextPointsUsed);
      }

      res.json({
        answer,
        quota: buildQuotaStatus(nextPointsUsed, state.dateKey),
      });
    } catch (err) {
      console.error('Gemini API error:', err);
      res.status(502).json({
        error:
          lang === 'ar'
            ? 'تعذر الاتصال بالمساعد حالياً، ولم يتم خصم أي نقاط. يرجى المحاولة بعد قليل.'
            : 'Unable to reach the assistant right now. No points were deducted.',
        quota: currentQuota,
      });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use((req: Request, res: Response, next: NextFunction) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        next();
        return;
      }
      const normPath = normalizeReqPathname(req.url);
      if (normPath === '/robots.txt' || normPath === '/sitemap.xml') {
        const f = path.join(distDir, normPath.slice(1));
        if (fs.existsSync(f)) {
          res.type(normPath === '/robots.txt' ? 'text/plain' : 'application/xml').sendFile(f);
          return;
        }
      }
      if (isStaticOrViteInternal(normPath)) {
        next();
        return;
      }
      if (VALID_SPA_PATHS.has(normPath)) {
        if (normPath !== '/') {
          const subHtml = path.join(distDir, normPath.slice(1), 'index.html');
          if (fs.existsSync(subHtml)) {
            if (normPath === '/admin') {
              res.setHeader('X-Robots-Tag', 'noindex, nofollow');
            }
            res.sendFile(subHtml);
            return;
          }
        }
        const rootHtml = path.join(distDir, 'index.html');
        if (fs.existsSync(rootHtml)) {
          res.sendFile(rootHtml);
          return;
        }
      }
      const file404 = path.join(distDir, '404.html');
      res.status(404).setHeader('X-Robots-Tag', 'noindex, nofollow');
      if (fs.existsSync(file404)) {
        res.sendFile(file404);
      } else {
        res.status(404).send('404 - Page Not Found');
      }
    });
    app.use(express.static(distDir));
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Nour server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
