import { Capacitor } from '@capacitor/core';
import { AiAssistantMode, AiQuotaStatus, Language } from '../types/nour';
import { getCurrentFirebaseIdToken } from './firebase';

const CLIENT_ID_KEY = 'nour_ai_client_id_v1';
const FALLBACK_PRODUCTION_API = 'https://ais-dev-vd72mreu5lwdxli3tpp34t-268599048625.us-east1.run.app';

export interface AiChatTurn {
  role: 'user' | 'assistant';
  text: string;
}

export interface AskAiResponse {
  answer: string;
  quota: AiQuotaStatus;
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
  if (typeof window !== 'undefined' && window.location && window.location.origin && window.location.origin.startsWith('http')) {
    return window.location.origin;
  }
  return FALLBACK_PRODUCTION_API;
}

async function buildRequestHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Nour-Client-Id': getOrCreateClientId(),
  };
  const token = await getCurrentFirebaseIdToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export async function fetchAiQuota(lang: Language = 'ar'): Promise<AiQuotaStatus> {
  const headers = await buildRequestHeaders();
  const res = await fetch(`${getApiBaseUrl()}/api/ai/quota?lang=${encodeURIComponent(lang)}`, {
    method: 'GET',
    headers,
  });
  const payload = (await res.json().catch(() => ({}))) as AiQuotaStatus & {
    error?: string;
    requiresAuth?: boolean;
  };
  if (!res.ok) {
    const err = new Error(payload.error || `Quota request failed (${res.status})`) as Error & {
      status?: number;
      requiresAuth?: boolean;
    };
    err.status = res.status;
    err.requiresAuth = Boolean(payload.requiresAuth || res.status === 401);
    throw err;
  }
  return payload as AiQuotaStatus;
}

export async function askNourAssistant(input: {
  question: string;
  mode: AiAssistantMode;
  lang: Language;
  history?: AiChatTurn[];
}): Promise<AskAiResponse> {
  const headers = await buildRequestHeaders();
  const res = await fetch(`${getApiBaseUrl()}/api/ai/ask`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      question: input.question,
      mode: input.mode,
      lang: input.lang,
      history: (input.history || []).slice(-4),
    }),
  });

  const payload = (await res.json().catch(() => ({}))) as {
    answer?: string;
    error?: string;
    quota?: AiQuotaStatus;
    requiresAuth?: boolean;
  };

  if (!res.ok) {
    const err = new Error(
      payload.error ||
        (input.lang === 'ar'
          ? 'تعذر الحصول على رد المساعد حالياً.'
          : 'Unable to reach assistant right now.')
    ) as Error & { quota?: AiQuotaStatus; status?: number; requiresAuth?: boolean };
    err.quota = payload.quota;
    err.status = res.status;
    err.requiresAuth = Boolean(payload.requiresAuth || res.status === 401);
    throw err;
  }

  return {
    answer: String(payload.answer || ''),
    quota: payload.quota || {
      dailyLimit: 10,
      costPerRequest: 2,
      pointsUsed: 2,
      pointsRemaining: 8,
      dateKey: new Date().toISOString().slice(0, 10),
      resetAtIso: new Date(Date.now() + 86400000).toISOString(),
    },
  };
}
