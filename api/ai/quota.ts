import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';

interface ReqLike extends IncomingMessage {
  query?: Record<string, string | string[] | undefined>;
}

interface FirebaseCfg {
  projectId: string;
  apiKey: string;
  firestoreDatabaseId: string;
}

const FIRST_CYCLE_POINTS = 20;
const RECURRING_POINTS = 10;
const COST_PER_REQUEST = 2;
const COOLDOWN_HOURS = 17;
const COOLDOWN_MS = COOLDOWN_HOURS * 60 * 60 * 1000;
const QUOTA_DOC_ID = 'current';

function isAllowedOrigin(origin: string | undefined, host: string | undefined): boolean {
  if (!origin) return true;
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
  if (appUrl && normalized === appUrl) return true;
  if (host) {
    const cleanHost = host.toLowerCase();
    if (normalized === `https://${cleanHost}` || normalized === `http://${cleanHost}`) {
      return true;
    }
  }
  return false;
}

function sendJson(res: ServerResponse, statusCode: number, payload: unknown): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

function loadFirebaseConfig(): FirebaseCfg | null {
  const envProject = (process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || '').trim();
  const envApiKey = (process.env.FIREBASE_WEB_API_KEY || process.env.VITE_FIREBASE_API_KEY || '').trim();
  const envDbId = (process.env.FIREBASE_FIRESTORE_DATABASE_ID || '').trim();
  if (envProject && envApiKey && envDbId) {
    return { projectId: envProject, apiKey: envApiKey, firestoreDatabaseId: envDbId };
  }
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) return null;
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as Partial<FirebaseCfg>;
    if (parsed.projectId && parsed.apiKey && parsed.firestoreDatabaseId) {
      return {
        projectId: parsed.projectId,
        apiKey: parsed.apiKey,
        firestoreDatabaseId: parsed.firestoreDatabaseId,
      };
    }
  } catch {
    return null;
  }
  return null;
}

function resolveLang(req: ReqLike): 'ar' | 'en' {
  if (req.query?.lang === 'en') return 'en';
  if (req.url) {
    try {
      const parsed = new URL(req.url, 'http://localhost');
      if (parsed.searchParams.get('lang') === 'en') return 'en';
    } catch {
      // ignore
    }
  }
  return 'ar';
}

interface FirestoreQuotaDoc {
  fields?: {
    pointsUsed?: { integerValue?: string; doubleValue?: number };
    cycleLimit?: { integerValue?: string; doubleValue?: number };
    firstBonusDone?: { booleanValue?: boolean };
    updatedAt?: { timestampValue?: string };
  };
  updateTime?: string;
}

interface QuotaSnapshot {
  pointsUsed: number;
  cycleLimit: 10 | 20;
  firstBonusDone: boolean;
  updatedAtMs: number;
}

async function fetchQuotaSnapshot(
  firebaseCfg: FirebaseCfg,
  uid: string,
  idToken: string,
  docId: string
): Promise<QuotaSnapshot | null> {
  const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseCfg.projectId
  )}/databases/${encodeURIComponent(
    firebaseCfg.firestoreDatabaseId
  )}/documents/users/${encodeURIComponent(uid)}/aiQuota/${encodeURIComponent(docId)}`;

  try {
    const fsRes = await fetch(docUrl, {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (!fsRes.ok) return null;
    const fsJson = (await fsRes.json()) as FirestoreQuotaDoc;
    const rawLimit = Number(
      fsJson.fields?.cycleLimit?.integerValue ?? fsJson.fields?.cycleLimit?.doubleValue
    );
    const hasBonusField = typeof fsJson.fields?.firstBonusDone?.booleanValue === 'boolean';
    const firstBonusDone = hasBonusField
      ? Boolean(fsJson.fields?.firstBonusDone?.booleanValue)
      : rawLimit !== FIRST_CYCLE_POINTS;
    const cycleLimit: 10 | 20 =
      !firstBonusDone && rawLimit === FIRST_CYCLE_POINTS ? FIRST_CYCLE_POINTS : RECURRING_POINTS;

    const rawPts = fsJson.fields?.pointsUsed?.integerValue ?? fsJson.fields?.pointsUsed?.doubleValue;
    const numPts = Number(rawPts);
    const pointsUsed = Number.isFinite(numPts)
      ? Math.max(0, Math.min(cycleLimit, Math.round(numPts)))
      : 0;
    const tsRaw = fsJson.fields?.updatedAt?.timestampValue || fsJson.updateTime || '';
    const updatedAtMs = tsRaw ? Date.parse(tsRaw) : 0;
    return {
      pointsUsed,
      cycleLimit,
      firstBonusDone,
      updatedAtMs: Number.isFinite(updatedAtMs) ? updatedAtMs : 0,
    };
  } catch {
    return null;
  }
}

export default async function handler(req: ReqLike, res: ServerResponse): Promise<void> {
  try {
    const originHeader = req.headers.origin;
    const origin = Array.isArray(originHeader) ? originHeader[0] : originHeader;
    const hostHeader = req.headers.host;
    const host = Array.isArray(hostHeader) ? hostHeader[0] : hostHeader;

    if (origin && isAllowedOrigin(origin, host)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Nour-Client-Id');
    }

    if (req.method === 'OPTIONS') {
      res.statusCode = 204;
      res.end();
      return;
    }

    if (req.method !== 'GET') {
      sendJson(res, 405, { error: 'Method not allowed' });
      return;
    }

    const lang = resolveLang(req);
    const firebaseCfg = loadFirebaseConfig();
    const rawAuth = Array.isArray(req.headers.authorization)
      ? req.headers.authorization[0]
      : req.headers.authorization;
    const match = rawAuth ? rawAuth.match(/^Bearer\s+(.+)$/i) : null;
    const idToken = match?.[1]?.trim() || '';

    if (!firebaseCfg || !idToken || idToken.length > 4096) {
      sendJson(res, 401, {
        requiresAuth: true,
        error:
          lang === 'ar'
            ? 'يجب تسجيل الدخول أو إنشاء حساب لاستخدام مساعد نور.'
            : 'Please sign in or create an account to use Nour Assistant.',
      });
      return;
    }

    const lookupRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseCfg.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!lookupRes.ok) {
      sendJson(res, 401, {
        requiresAuth: true,
        error:
          lang === 'ar'
            ? 'يجب تسجيل الدخول أو إنشاء حساب لاستخدام مساعد نور.'
            : 'Please sign in or create an account to use Nour Assistant.',
      });
      return;
    }

    const lookupJson = (await lookupRes.json()) as {
      users?: { localId?: string; emailVerified?: boolean }[];
    };
    const u = lookupJson.users?.[0];
    if (!u?.localId || !/^[a-zA-Z0-9_-]{1,128}$/.test(u.localId)) {
      sendJson(res, 401, {
        requiresAuth: true,
        error:
          lang === 'ar'
            ? 'يجب تسجيل الدخول أو إنشاء حساب لاستخدام مساعد نور.'
            : 'Please sign in or create an account to use Nour Assistant.',
      });
      return;
    }

    const todayDateKey = new Date().toISOString().slice(0, 10);
    let activeLimit: 10 | 20 = FIRST_CYCLE_POINTS;
    let effectivePointsUsed = 0;
    let resetAtIso = '';
    const nowMs = Date.now();

    if (u.emailVerified) {
      const currentSnap = await fetchQuotaSnapshot(firebaseCfg, u.localId, idToken, QUOTA_DOC_ID);
      const snap = currentSnap ?? (await fetchQuotaSnapshot(firebaseCfg, u.localId, idToken, todayDateKey));

      if (snap) {
        if (snap.updatedAtMs > 0 && nowMs - snap.updatedAtMs >= COOLDOWN_MS) {
          activeLimit = RECURRING_POINTS;
          effectivePointsUsed = 0;
          resetAtIso = '';
        } else {
          activeLimit =
            snap.firstBonusDone || snap.cycleLimit === RECURRING_POINTS
              ? RECURRING_POINTS
              : FIRST_CYCLE_POINTS;
          if (snap.pointsUsed > 0 && snap.updatedAtMs > 0) {
            effectivePointsUsed = Math.max(0, Math.min(activeLimit, snap.pointsUsed));
            resetAtIso = new Date(snap.updatedAtMs + COOLDOWN_MS).toISOString();
          }
        }
      }
    }

    sendJson(res, 200, {
      dailyLimit: activeLimit,
      costPerRequest: COST_PER_REQUEST,
      cooldownHours: COOLDOWN_HOURS,
      pointsUsed: effectivePointsUsed,
      pointsRemaining: Math.max(0, activeLimit - effectivePointsUsed),
      dateKey: QUOTA_DOC_ID,
      resetAtIso,
    });
  } catch {
    sendJson(res, 500, { error: 'Internal server error' });
  }
}
