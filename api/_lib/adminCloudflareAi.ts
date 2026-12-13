const DEFAULT_CF_MODEL = '@cf/google/gemma-4-26b-a4b-it';
const FALLBACK_CF_MODEL = '@cf/meta/llama-3.1-8b-instruct';
const CF_ACCOUNT_ID_REGEX = /^[a-f0-9]{32}$/i;
const CF_MODEL_REGEX = /^(?:@cf|@hf)\/[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+$/;

export type AdminCopilotAction =
  | 'panel_advisor'
  | 'ticket_reply'
  | 'generate_survey'
  | 'draft_notification';

export class AdminAiError extends Error {
  statusCode: number;
  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

interface CloudflareAiConfig {
  accountId: string;
  apiToken: string;
  modelId: string;
}

function getCloudflareAdminConfig(): CloudflareAiConfig | null {
  const accountId = (process.env.CLOUDFLARE_ACCOUNT_ID || '').trim();
  const apiToken = (process.env.CLOUDFLARE_API_TOKEN || '').trim();
  if (!accountId || !apiToken || !CF_ACCOUNT_ID_REGEX.test(accountId)) {
    return null;
  }
  const rawModel = (process.env.CLOUDFLARE_AI_MODEL || DEFAULT_CF_MODEL).trim();
  const modelId = CF_MODEL_REGEX.test(rawModel) ? rawModel : DEFAULT_CF_MODEL;
  return { accountId, apiToken, modelId };
}

export function isCloudflareAdminConfigured(): boolean {
  return Boolean(getCloudflareAdminConfig());
}

function cleanText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().slice(0, maxLen);
}

function extractBalancedJsonObject(rawText: string): string {
  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  const startIdx = cleaned.indexOf('{');
  if (startIdx < 0) return cleaned;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = startIdx; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) {
        return cleaned.slice(startIdx, i + 1);
      }
    }
  }

  return cleaned.slice(startIdx);
}

function parseJsonResponse<T>(rawText: string): T {
  const candidate = extractBalancedJsonObject(rawText);
  try {
    return JSON.parse(candidate) as T;
  } catch {
    throw new AdminAiError(
      502,
      'تعذر قراءة صيغة JSON من استجابة Cloudflare Workers AI، حاول مرة أخرى.'
    );
  }
}

async function callCloudflareOnce(
  cfg: CloudflareAiConfig,
  modelId: string,
  systemInstruction: string,
  userContent: string
): Promise<string> {
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(
    cfg.accountId
  )}/ai/run/${modelId}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 35000);
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.apiToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messages: [
          { role: 'system', content: systemInstruction },
          { role: 'user', content: userContent },
        ],
        max_tokens: 1800,
        temperature: 0.25,
      }),
      signal: controller.signal,
    });

    const json = (await res.json().catch(() => ({}))) as {
      success?: boolean;
      errors?: { message?: string; code?: number }[];
      result?: {
        response?: string | Record<string, unknown>;
        choices?: { message?: { content?: string } }[];
      };
      choices?: { message?: { content?: string } }[];
    };

    if (!res.ok || json.success === false) {
      const msg = json.errors?.[0]?.message || `Cloudflare Workers AI HTTP ${res.status}`;
      if (res.status === 401 || res.status === 403) {
        throw new AdminAiError(502, `Cloudflare Workers AI authentication failed: ${msg}`);
      }
      if (res.status === 429) {
        throw new AdminAiError(429, `Cloudflare Workers AI rate/quota limit reached: ${msg}`);
      }
      throw new AdminAiError(502, `Cloudflare Workers AI error: ${msg}`);
    }

    const directResult = json.result?.response;
    if (directResult && typeof directResult === 'object') {
      return JSON.stringify(directResult);
    }

    const answer = String(
      directResult ??
        json.result?.choices?.[0]?.message?.content ??
        json.choices?.[0]?.message?.content ??
        ''
    ).trim();

    if (!answer) {
      throw new AdminAiError(502, 'Cloudflare Workers AI returned an empty response.');
    }

    return answer;
  } catch (err) {
    if (err instanceof AdminAiError) throw err;
    const msg = err instanceof Error ? err.message : String(err || 'Cloudflare request failed');
    throw new AdminAiError(502, `Cloudflare Workers AI upstream error: ${msg}`);
  } finally {
    clearTimeout(timeout);
  }
}

async function runCloudflareStructuredJson<T>(
  systemInstruction: string,
  userContent: string
): Promise<T> {
  const cfg = getCloudflareAdminConfig();
  if (!cfg) {
    throw new AdminAiError(
      503,
      'خدمة Cloudflare Workers AI غير مهيأة بعد (أضف CLOUDFLARE_ACCOUNT_ID و CLOUDFLARE_API_TOKEN في إعدادات الخادم / Secrets).'
    );
  }

  let primaryErr: unknown;
  try {
    const raw = await callCloudflareOnce(cfg, cfg.modelId, systemInstruction, userContent);
    return parseJsonResponse<T>(raw);
  } catch (err) {
    primaryErr = err;
    if (
      err instanceof AdminAiError &&
      (err.statusCode === 429 || /authentication failed/i.test(err.message))
    ) {
      throw err;
    }
  }

  if (cfg.modelId !== FALLBACK_CF_MODEL) {
    const rawFallback = await callCloudflareOnce(
      cfg,
      FALLBACK_CF_MODEL,
      systemInstruction,
      userContent
    );
    return parseJsonResponse<T>(rawFallback);
  }

  if (primaryErr instanceof AdminAiError) throw primaryErr;
  throw new AdminAiError(502, 'Unable to reach Cloudflare Workers AI right now.');
}

export async function runPanelAdvisor(rawBody: Record<string, unknown>) {
  const prompt = cleanText(rawBody.prompt, 1500);
  const metrics =
    rawBody.metrics && typeof rawBody.metrics === 'object' ? rawBody.metrics : {};
  const metricsJson = JSON.stringify(metrics).slice(0, 3500);

  const systemInstruction = [
    'You are the Senior Product & Engineering AI Copilot for the "نور" (Nour Quran Companion) Admin Dashboard v2.0.',
    'Analyze the live operational metrics JSON and answer the Admin request concisely, concretely, and insightfully.',
    'Respond cleanly in bilingual Arabic + English summaries, actionable prioritized items, and specific UI/operational improvements for the Nour Admin panel and app health.',
    'Keep Arabic text clear, modern, and practical; never invent fake user stats beyond the supplied metrics JSON.',
    'OUTPUT RULE: Return ONLY a valid raw JSON object (no markdown fences, no commentary outside JSON) with exact keys:',
    '{',
    '  "summaryAr": "string",',
    '  "summaryEn": "string",',
    '  "answerAr": "string",',
    '  "priorities": [{ "titleAr": "string", "titleEn": "string", "detailAr": "string", "detailEn": "string", "impact": "high|medium|low" }],',
    '  "panelUpgradeIdeasAr": ["string"]',
    '}',
  ].join('\n');

  const userContents = [
    `Live Nour Metrics JSON:\n${metricsJson}`,
    prompt
      ? `Admin Question / Focus:\n${prompt}`
      : 'Provide a crisp operational audit, top 3 action priorities, and 3 concrete Admin Dashboard / app development ideas.',
  ].join('\n\n');

  const parsed = await runCloudflareStructuredJson<{
    summaryAr?: string;
    summaryEn?: string;
    answerAr?: string;
    priorities?: Array<{
      titleAr?: string;
      titleEn?: string;
      detailAr?: string;
      detailEn?: string;
      impact?: string;
    }>;
    panelUpgradeIdeasAr?: string[];
  }>(systemInstruction, userContents);

  const priorities = Array.isArray(parsed.priorities)
    ? parsed.priorities.slice(0, 5).map((p) => ({
        titleAr: cleanText(p.titleAr, 140) || 'أولوية تشغيلية',
        titleEn: cleanText(p.titleEn, 140) || 'Operational priority',
        detailAr: cleanText(p.detailAr, 400),
        detailEn: cleanText(p.detailEn, 400),
        impact: (p.impact === 'high' || p.impact === 'low' ? p.impact : 'medium') as
          | 'high'
          | 'medium'
          | 'low',
      }))
    : [];

  return {
    summaryAr: cleanText(parsed.summaryAr, 1000) || 'تم تحليل حالة التطبيق بنجاح عبر Cloudflare Workers AI.',
    summaryEn: cleanText(parsed.summaryEn, 1000) || 'Operational analysis complete via Cloudflare Workers AI.',
    answerAr: cleanText(parsed.answerAr, 2000) || undefined,
    priorities,
    panelUpgradeIdeasAr: Array.isArray(parsed.panelUpgradeIdeasAr)
      ? parsed.panelUpgradeIdeasAr.map((s) => cleanText(s, 280)).filter(Boolean).slice(0, 6)
      : [],
  };
}

export async function runTicketReplyDraft(rawBody: Record<string, unknown>) {
  const ticketTitle = cleanText(rawBody.ticketTitle, 200);
  const ticketCategory = cleanText(rawBody.ticketCategory, 60);
  const ticketDescription = cleanText(rawBody.ticketDescription, 2000);
  const userName = cleanText(rawBody.userName, 80) || 'المستخدم الكريم';
  const adminHint = cleanText(rawBody.adminHint, 500);
  const lang = rawBody.lang === 'en' ? 'en' : 'ar';

  const rawMessages = Array.isArray(rawBody.messages) ? rawBody.messages.slice(-8) : [];
  const threadText = rawMessages
    .map((m) => {
      if (!m || typeof m !== 'object') return '';
      const obj = m as Record<string, unknown>;
      const role = obj.senderRole === 'admin' ? 'Admin' : 'User';
      const txt = cleanText(obj.text, 500);
      return txt ? `${role}: ${txt}` : '';
    })
    .filter(Boolean)
    .join('\n');

  if (!ticketTitle && !ticketDescription && !threadText) {
    throw new AdminAiError(400, 'Ticket context is required to draft a support reply.');
  }

  const systemInstruction = [
    'You are the Admin Support Reply Copilot for the Nour Quran Companion app (نور).',
    'Draft a warm, respectful, accurate, and actionable customer support reply from the Admin team to the user.',
    'Known troubleshooting facts about Nour:',
    '- Quran & Tafsir pages work offline after initial load; audio recitations can be saved inside Library (/library).',
    '- Prayer / Adhan notifications on Android require Notification + Exact Alarm permissions and disabling battery optimization; users can test or choose their city in Prayer Times (/prayer-times).',
    '- Latest web updates apply cleanly by refreshing the browser or reopening the app; official Android updates use the verified HTTPS download link.',
    '- Never promise timelines or features you cannot verify unless stated in Admin hint.',
    lang === 'en'
      ? 'Make replyTextEn thorough and replyTextAr matching Arabic.'
      : 'اكتب الرد الأساسي باللغة العربية الفصيحة اللطيفة والواضحة دون إطالة زائدة.',
    'OUTPUT RULE: Return ONLY a valid raw JSON object (no markdown fences) with exact keys:',
    '{ "replyTextAr": "string", "replyTextEn": "string", "suggestedStatus": "answered|closed" }',
  ].join('\n');

  const userContents = [
    `User Name: ${userName}`,
    `Ticket Category: ${ticketCategory}`,
    `Ticket Title: ${ticketTitle}`,
    `Ticket Description:\n${ticketDescription}`,
    threadText ? `Recent Messages:\n${threadText}` : '',
    adminHint ? `Admin Direction / Note:\n${adminHint}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  const parsed = await runCloudflareStructuredJson<{
    replyTextAr?: string;
    replyTextEn?: string;
    suggestedStatus?: string;
  }>(systemInstruction, userContents);

  return {
    replyTextAr: cleanText(parsed.replyTextAr, 2400),
    replyTextEn: cleanText(parsed.replyTextEn, 2400),
    suggestedStatus: parsed.suggestedStatus === 'closed' ? ('closed' as const) : ('answered' as const),
  };
}

export async function runSurveyGenerator(rawBody: Record<string, unknown>) {
  const topic = cleanText(rawBody.topic, 800);
  const audience = cleanText(rawBody.audience, 300) || 'جميع مستخدمي تطبيق نور للقرآن الكريم';
  const rawCount = Number(rawBody.questionCount);
  const questionCount = Math.max(3, Math.min(10, Number.isFinite(rawCount) ? Math.round(rawCount) : 5));

  if (!topic) {
    throw new AdminAiError(400, 'Survey topic or goal is required.');
  }

  const systemInstruction = [
    'You are an expert UX researcher designing in-app community surveys for "نور" (Nour Quran Companion).',
    `Generate a balanced, respectful bilingual Arabic + English survey with exactly ${questionCount} questions.`,
    'Question type MUST strictly be one of: single, multiple, rating, text.',
    'For "single" or "multiple" questions, provide 3 to 5 clear short Arabic options in options[].',
    'For "rating" or "text" questions, set options: [].',
    'Mix question types thoughtfully so completion takes under 60 seconds.',
    'OUTPUT RULE: Return ONLY a valid raw JSON object (no markdown fences) with exact keys:',
    '{',
    '  "titleAr": "string",',
    '  "titleEn": "string",',
    '  "descriptionAr": "string",',
    '  "descriptionEn": "string",',
    '  "questions": [{ "type": "single|multiple|rating|text", "promptAr": "string", "promptEn": "string", "required": true, "options": ["string"] }]',
    '}',
  ].join('\n');

  const userContents = [
    `Survey Topic / Goal: ${topic}`,
    `Target Audience: ${audience}`,
    `Desired Question Count: ${questionCount}`,
  ].join('\n');

  const parsed = await runCloudflareStructuredJson<{
    titleAr?: string;
    titleEn?: string;
    descriptionAr?: string;
    descriptionEn?: string;
    questions?: Array<{
      type?: string;
      promptAr?: string;
      promptEn?: string;
      required?: boolean;
      options?: string[];
    }>;
  }>(systemInstruction, userContents);

  const validTypes = new Set(['single', 'multiple', 'rating', 'text']);
  const stamp = Date.now().toString(36);
  const questions = (Array.isArray(parsed.questions) ? parsed.questions : [])
    .slice(0, 12)
    .map((q, idx) => {
      const type = validTypes.has(String(q.type))
        ? (q.type as 'single' | 'multiple' | 'rating' | 'text')
        : 'single';
      const options =
        type === 'single' || type === 'multiple'
          ? (Array.isArray(q.options) ? q.options : [])
              .map((opt) => cleanText(opt, 120))
              .filter(Boolean)
              .slice(0, 8)
          : [];
      return {
        id: `q_${stamp}_${idx + 1}`,
        type,
        promptAr: cleanText(q.promptAr, 280) || `السؤال ${idx + 1}`,
        promptEn: cleanText(q.promptEn, 280),
        required: Boolean(q.required),
        options:
          (type === 'single' || type === 'multiple') && options.length === 0
            ? ['ممتاز', 'جيد', 'يحتاج تحسين']
            : options,
      };
    });

  if (questions.length === 0) {
    throw new AdminAiError(502, 'Cloudflare Workers AI did not return valid survey questions.');
  }

  return {
    titleAr: cleanText(parsed.titleAr, 150) || 'استبيان تحسين تطبيق نور',
    titleEn: cleanText(parsed.titleEn, 150) || 'Nour App Feedback Survey',
    descriptionAr: cleanText(parsed.descriptionAr, 1200),
    descriptionEn: cleanText(parsed.descriptionEn, 1200),
    questions,
  };
}

export async function runNotificationDraft(rawBody: Record<string, unknown>) {
  const topic = cleanText(rawBody.topic, 600);
  const category = cleanText(rawBody.category, 40) || 'announcement';

  if (!topic) {
    throw new AdminAiError(400, 'Notification topic is required.');
  }

  const systemInstruction = [
    'You draft crisp, respectful broadcast push notifications for users of "نور" (Nour Quran Companion).',
    'Keep Arabic title under 65 chars and body clear & concise (under 240 chars). Provide matching English title/body.',
    'Choose best suggestedRoute from: "", "/", "/quran", "/tafsir", "/recitations", "/library", "/adhkar", "/prayer-times", "/profile".',
    'OUTPUT RULE: Return ONLY a valid raw JSON object (no markdown fences) with exact keys:',
    '{ "titleAr": "string", "titleEn": "string", "bodyAr": "string", "bodyEn": "string", "suggestedRoute": "string" }',
  ].join('\n');

  const parsed = await runCloudflareStructuredJson<{
    titleAr?: string;
    titleEn?: string;
    bodyAr?: string;
    bodyEn?: string;
    suggestedRoute?: string;
  }>(systemInstruction, `Category: ${category}\nTopic / Purpose: ${topic}`);

  const allowedRoutes = new Set([
    '',
    '/',
    '/quran',
    '/tafsir',
    '/recitations',
    '/library',
    '/adhkar',
    '/prayer-times',
    '/profile',
  ]);

  const rawRoute = cleanText(parsed.suggestedRoute, 40);
  return {
    titleAr: cleanText(parsed.titleAr, 140),
    titleEn: cleanText(parsed.titleEn, 140),
    bodyAr: cleanText(parsed.bodyAr, 1000),
    bodyEn: cleanText(parsed.bodyEn, 1000),
    suggestedRoute: allowedRoutes.has(rawRoute) ? rawRoute : '/',
  };
}

export async function executeAdminCopilotAction(body: Record<string, unknown>) {
  const action = cleanText(body.action, 40) as AdminCopilotAction;
  switch (action) {
    case 'panel_advisor':
      return runPanelAdvisor(body);
    case 'ticket_reply':
      return runTicketReplyDraft(body);
    case 'generate_survey':
      return runSurveyGenerator(body);
    case 'draft_notification':
      return runNotificationDraft(body);
    default:
      throw new AdminAiError(400, 'Unsupported admin AI action');
  }
}
