import { Capacitor } from '@capacitor/core';
import { getCurrentFirebaseIdToken } from './firebase';
import {
  AdminCopilotAdvice,
  AppNotificationCategory,
  AppNotificationTargetRoute,
  GeneratedSurveyDraft,
  Language,
  SupportMessage,
  SupportTicketCategory,
} from '../types/nour';

const FALLBACK_PRODUCTION_API = 'https://nouralqran.vercel.app';

function getApiBaseUrl(): string {
  if (typeof window === 'undefined') return '';
  if (Capacitor.isNativePlatform()) {
    return FALLBACK_PRODUCTION_API;
  }
  const { protocol, origin } = window.location;
  if (protocol === 'http:' || protocol === 'https:') {
    return origin;
  }
  return FALLBACK_PRODUCTION_API;
}

async function postAdminAi<T>(payload: Record<string, unknown>): Promise<T> {
  const endpoint = `${getApiBaseUrl()}/api/admin/ai-copilot`;

  const doPost = async (forceRefresh: boolean) => {
    const token = await getCurrentFirebaseIdToken(forceRefresh);
    if (!token) {
      throw new Error('يرجى تسجيل الدخول بحساب مشرف موثق أولاً.');
    }
    return fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
  };

  let res = await doPost(false);
  if (res.status === 401) {
    res = await doPost(true);
  }

  const json = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    error?: string;
    result?: T;
  };

  if (!res.ok || !json.result) {
    throw new Error(json.error || `تعذر تشغيل مساعد المشرف الذكي (HTTP ${res.status})`);
  }

  return json.result;
}

export async function requestAdminPanelAdvice(input: {
  prompt?: string;
  metrics: Record<string, unknown>;
}): Promise<AdminCopilotAdvice> {
  return postAdminAi<AdminCopilotAdvice>({
    action: 'panel_advisor',
    prompt: input.prompt || '',
    metrics: input.metrics,
  });
}

export async function requestAiTicketReplyDraft(input: {
  ticketTitle: string;
  ticketCategory: SupportTicketCategory;
  ticketDescription: string;
  userName: string;
  messages: SupportMessage[];
  adminHint?: string;
  lang: Language;
}): Promise<{
  replyTextAr: string;
  replyTextEn: string;
  suggestedStatus: 'answered' | 'closed';
}> {
  return postAdminAi({
    action: 'ticket_reply',
    ticketTitle: input.ticketTitle,
    ticketCategory: input.ticketCategory,
    ticketDescription: input.ticketDescription,
    userName: input.userName,
    messages: input.messages.slice(-8).map((m) => ({
      senderRole: m.senderRole,
      text: m.text,
    })),
    adminHint: input.adminHint || '',
    lang: input.lang,
  });
}

export async function generateAiSurveyDraft(input: {
  topic: string;
  audience?: string;
  questionCount?: number;
}): Promise<GeneratedSurveyDraft> {
  return postAdminAi<GeneratedSurveyDraft>({
    action: 'generate_survey',
    topic: input.topic,
    audience: input.audience || '',
    questionCount: input.questionCount ?? 5,
  });
}

export async function draftAiNotification(input: {
  topic: string;
  category: AppNotificationCategory;
}): Promise<{
  titleAr: string;
  titleEn: string;
  bodyAr: string;
  bodyEn: string;
  suggestedRoute: AppNotificationTargetRoute;
}> {
  return postAdminAi({
    action: 'draft_notification',
    topic: input.topic,
    category: input.category,
  });
}
