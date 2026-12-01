import { Capacitor } from '@capacitor/core';
import { AiAssistantMode, AiQuotaStatus, Language } from '../types/nour';
import { getCurrentFirebaseIdToken } from './firebase';

const CLIENT_ID_KEY = 'nour_ai_client_id_v1';
const FALLBACK_PRODUCTION_API = 'https://nouralqran.vercel.app';

export interface AiChatTurn {
  role: 'user' | 'assistant';
  text: string;
}

export interface AskAiResponse {
  answer: string;
  quota: AiQuotaStatus;
}

export function normalizeQuotaStatus(raw?: Partial<AiQuotaStatus> | null): AiQuotaStatus {
  const dailyLimit =
    typeof raw?.dailyLimit === 'number' && Number.isFinite(raw.dailyLimit) && raw.dailyLimit > 0
      ? Math.min(10, raw.dailyLimit)
      : 10;
  const costPerRequest =
    typeof raw?.costPerRequest === 'number' &&
    Number.isFinite(raw.costPerRequest) &&
    raw.costPerRequest > 0
      ? raw.costPerRequest
      : 2;
  const cooldownHours =
    typeof raw?.cooldownHours === 'number' && Number.isFinite(raw.cooldownHours) && raw.cooldownHours > 0
      ? raw.cooldownHours
      : 17;
  const pointsUsed =
    typeof raw?.pointsUsed === 'number' && Number.isFinite(raw.pointsUsed)
      ? Math.max(0, Math.min(dailyLimit, raw.pointsUsed))
      : 0;
  const pointsRemaining =
    typeof raw?.pointsRemaining === 'number' && Number.isFinite(raw.pointsRemaining)
      ? Math.max(0, Math.min(dailyLimit, raw.pointsRemaining))
      : Math.max(0, dailyLimit - pointsUsed);
  return {
    dailyLimit,
    costPerRequest,
    cooldownHours,
    pointsUsed,
    pointsRemaining,
    dateKey: typeof raw?.dateKey === 'string' && raw.dateKey ? raw.dateKey : 'current',
    resetAtIso: typeof raw?.resetAtIso === 'string' ? raw.resetAtIso : '',
  };
}

function getOrCreateClientId(): string {
  try {
    const existing = localStorage.getItem(CLIENT_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,80}$/.test(existing)) {
      return existing;
    }
    const generated = `nc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(CLIENT_ID_KEY, generated);
    return generated;
  } catch {
    return `nc_mem_${Math.random().toString(36).slice(2, 10)}`;
  }
}

function getApiBaseUrl(): string {
  const custom = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
  if (custom) return custom;

  // On native Android/iOS APK (Capacitor), window.location.origin is https://localhost or capacitor://localhost
  // which only serves static bundled assets — always call the hosted production API instead.
  if (Capacitor.isNativePlatform()) {
    return FALLBACK_PRODUCTION_API;
  }

  if (typeof window !== 'undefined' && window.location) {
    const { protocol, origin } = window.location;
    if (protocol === 'http:' || protocol === 'https:') {
      return origin;
    }
  }

  return FALLBACK_PRODUCTION_API;
}

async function parseJsonSafe<T>(res: Response): Promise<{ data: T | null; isJson: boolean }> {
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  const text = await res.text().catch(() => '');
  if (!text) {
    return { data: null, isJson: contentType.includes('application/json') };
  }
  try {
    return { data: JSON.parse(text) as T, isJson: true };
  } catch {
    return { data: null, isJson: false };
  }
}

async function buildRequestHeaders(forceRefresh = false): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Nour-Client-Id': getOrCreateClientId(),
  };
  const token = await getCurrentFirebaseIdToken(forceRefresh);
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function fetchWithTokenRetry(
  url: string,
  init: Omit<RequestInit, 'headers'>
): Promise<Response> {
  const headers = await buildRequestHeaders(false);
  let res = await fetch(url, { ...init, headers });
  if (res.status === 401 && headers.Authorization) {
    const refreshedHeaders = await buildRequestHeaders(true);
    if (refreshedHeaders.Authorization && refreshedHeaders.Authorization !== headers.Authorization) {
      res = await fetch(url, { ...init, headers: refreshedHeaders });
    }
  }
  return res;
}

export async function fetchAiQuota(lang: Language = 'ar'): Promise<AiQuotaStatus> {
  const res = await fetchWithTokenRetry(
    `${getApiBaseUrl()}/api/ai/quota?lang=${encodeURIComponent(lang)}`,
    { method: 'GET' }
  );
  const { data: payload, isJson } = await parseJsonSafe<
    Partial<AiQuotaStatus> & {
      error?: string;
      requiresAuth?: boolean;
    }
  >(res);

  if (!res.ok) {
    const err = new Error(
      payload?.error ||
        (lang === 'ar'
          ? `تعذر التحقق من رصيد النقاط (${res.status}).`
          : `Quota request failed (${res.status}).`)
    ) as Error & {
      status?: number;
      requiresAuth?: boolean;
    };
    err.status = res.status;
    err.requiresAuth = Boolean(payload?.requiresAuth || res.status === 401);
    throw err;
  }

  if (!isJson || !payload || typeof payload.pointsRemaining !== 'number') {
    throw new Error(
      lang === 'ar'
        ? 'خادم الذكاء الاصطناعي غير متاح على هذا الرابط حالياً. يرجى التأكد من نشر مسارات /api على الخادم.'
        : 'AI backend API is not reachable at this endpoint (/api/ai/quota returned non-JSON).'
    );
  }

  return normalizeQuotaStatus(payload);
}

export async function askNourAssistant(input: {
  question: string;
  mode: AiAssistantMode;
  lang: Language;
  history?: AiChatTurn[];
}): Promise<AskAiResponse> {
  const res = await fetchWithTokenRetry(`${getApiBaseUrl()}/api/ai/ask`, {
    method: 'POST',
    body: JSON.stringify({
      question: input.question,
      mode: input.mode,
      lang: input.lang,
      history: (input.history || []).slice(-4),
    }),
  });

  const { data: payload, isJson } = await parseJsonSafe<{
    answer?: string;
    error?: string;
    quota?: Partial<AiQuotaStatus>;
    requiresAuth?: boolean;
  }>(res);

  if (!res.ok) {
    const err = new Error(
      payload?.error ||
        (input.lang === 'ar'
          ? 'تعذر الحصول على رد المساعد حالياً.'
          : 'Unable to reach assistant right now.')
    ) as Error & { quota?: AiQuotaStatus; status?: number; requiresAuth?: boolean };
    if (payload?.quota) {
      err.quota = normalizeQuotaStatus(payload.quota);
    }
    err.status = res.status;
    err.requiresAuth = Boolean(payload?.requiresAuth || res.status === 401);
    throw err;
  }

  if (!isJson || !payload || typeof payload.answer !== 'string' || !payload.answer.trim()) {
    throw new Error(
      input.lang === 'ar'
        ? 'لم يستجب خادم الذكاء الاصطناعي ببيانات صالحة. تأكد من نشر مسارات /api وتفعيل مفاتيح Cloudflare على الخادم.'
        : 'AI backend did not return a valid response.'
    );
  }

  return {
    answer: payload.answer,
    quota: normalizeQuotaStatus(payload.quota),
  };
}
