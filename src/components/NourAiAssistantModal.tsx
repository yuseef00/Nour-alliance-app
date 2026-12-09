import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AiAssistantMode,
  AiConfig,
  AiFontFamily,
  AiFontScale,
  AiQuotaStatus,
  CustomIconRecord,
  Language,
  NavIconsConfig,
  SupportMessage,
  SupportTicket,
  SupportTicketCategory,
} from '../types/nour';
import {
  AiChatTurn,
  askNourAssistant,
  fetchAiQuota,
  normalizeQuotaStatus,
} from '../services/aiAssistantService';
import {
  AI_FONT_FAMILY_OPTIONS,
  AI_FONT_SCALE_OPTIONS,
  auth,
  createSupportTicket,
  DEFAULT_AI_CONFIG,
  getAiFontClass,
  getAiTextSizeClass,
  mapFirebaseAuthError,
  resolveAppIconSlot,
  sendSupportMessage,
  signInGoogle,
  subscribeToTicketMessages,
  subscribeToUserSupportTickets,
} from '../services/firebase';
import { formatNumber } from '../i18n/translations';
import { GoogleBrandIcon } from './GoogleBrandIcon';
import { CrystalSlotIcon } from './CrystalSymbolIcon';
import {
  getTicketCategoryLabel,
  getTicketStatusMeta,
  TICKET_CATEGORIES,
  TicketCategoryIcon,
} from './SupportTicketsPanel';
import assistantEmblemUrl from '../assets/images/crystal_assistant_icon_1796505104077.jpg';
import crystalBackdropUrl from '../assets/images/crystal_player_backdrop_1796480054499.jpg';

export type NourAssistantTab = AiAssistantMode | 'support';

interface NourAiAssistantModalProps {
  open: boolean;
  lang: Language;
  isGuest: boolean;
  userUid?: string;
  userName?: string;
  emailVerified?: boolean;
  aiConfig?: AiConfig;
  navIcons?: NavIconsConfig;
  customIcons?: CustomIconRecord[];
  initialTab?: NourAssistantTab;
  initialTabNonce?: number;
  onClose: () => void;
  onOpenAuth?: (mode: 'login' | 'signup') => void;
  onNavigateRoute?: (path: string) => void;
}

interface AutoTicketPayload {
  category: SupportTicketCategory;
  title: string;
  description: string;
}

interface ChatAutoTicketState {
  status: 'creating' | 'created' | 'failed';
  ticketId?: string;
  ticketNumber?: string;
  title: string;
  category: SupportTicketCategory;
  error?: string;
}

interface ChatMessage extends AiChatTurn {
  id: string;
  mode: AiAssistantMode;
  createdAtIso: string;
  autoTicket?: ChatAutoTicketState;
}

const DEFAULT_QUOTA: AiQuotaStatus = {
  dailyLimit: 20,
  costPerRequest: 2,
  cooldownHours: 17,
  pointsUsed: 0,
  pointsRemaining: 20,
  dateKey: 'current',
  resetAtIso: '',
};

const NAV_ROUTE_LABELS: Record<string, { ar: string; en: string }> = {
  '/': { ar: 'فتح الصفحة الرئيسية', en: 'Open Home' },
  '/quran': { ar: 'فتح المصحف الشريف', en: 'Open Mushaf' },
  '/tafsir': { ar: 'فتح التفسير والتدبر', en: 'Open Tafsir' },
  '/recitations': { ar: 'فتح التلاوات والإذاعات', en: 'Open Recitations & Radio' },
  '/library': { ar: 'فتح المكتبة والتنزيلات', en: 'Open Library & Downloads' },
  '/adhkar': { ar: 'فتح الأذكار والتسبيح', en: 'Open Adhkar & Tasbih' },
  '/prayer-times': { ar: 'فتح مواقيت الصلاة والقبلة', en: 'Open Prayer Times & Qibla' },
  '/privacy-policy': { ar: 'عرض سياسة الخصوصية', en: 'View Privacy Policy' },
  '/profile': { ar: 'فتح الملف الشخصي', en: 'Open Profile' },
};

const AI_MODE_OPTIONS: {
  id: AiAssistantMode;
  iconKey: string;
  shortLabelAr: string;
  shortLabelEn: string;
  labelAr: string;
  labelEn: string;
  hintAr: string;
  hintEn: string;
  promptsAr: string[];
  promptsEn: string[];
}[] = [
  {
    id: 'general',
    iconKey: 'assistant',
    shortLabelAr: 'دليل نور',
    shortLabelEn: 'Nour Guide',
    labelAr: 'دليل نور والحلول',
    labelEn: 'Nour & Solutions',
    hintAr: 'دليل تطبيق نور، روابط الموقع، حل المشكلات التقنية، وتنظيم الختمة والعبادة.',
    hintEn: 'Full Nour guide, website links, troubleshooting & worship companion.',
    promptsAr: [
      'أعطني جميع روابط أقسام موقع نور وماذا يقدم كل قسم',
      'أواجه مشكلة في الصوت أو مواقيت الصلاة وأريد الحل',
    ],
    promptsEn: [
      'Share all Nour website section links and what each section offers',
      'I have a problem with audio or prayer times and need help',
    ],
  },
  {
    id: 'dream',
    iconKey: 'dream',
    shortLabelAr: 'الأحلام',
    shortLabelEn: 'Dreams',
    labelAr: 'تفسير الأحلام',
    labelEn: 'Dream Guide',
    hintAr: 'تعبير رؤى متزن وفق آداب الرؤيا في السنة (التفسير ظني واسترشادي).',
    hintEn: 'Balanced dream guidance inspired by prophetic etiquette (advisory only).',
    promptsAr: [
      'رأيت في المنام أنني أقرأ القرآن بصوت هادئ في مسجد مضيء، ما دلالة ذلك؟',
      'ما الآداب النبوية عند رؤية حلم مزعج في المنام؟',
    ],
    promptsEn: [
      'I dreamed I was reading Quran calmly in a bright mosque, what might it symbolize?',
      'What is the Prophetic etiquette after seeing a troubling dream?',
    ],
  },
  {
    id: 'religious',
    iconKey: 'religious',
    shortLabelAr: 'أسئلة دينية',
    shortLabelEn: 'Religious',
    labelAr: 'أسئلة دينية',
    labelEn: 'Religious Q&A',
    hintAr: 'إجابات دينية مبسطة وموثوقة، مع التنبيه لمراجعة أهل العلم في الفتاوى الخاصة.',
    hintEn: 'Clear Islamic Q&A guidance (consult a local scholar for personal fatwas).',
    promptsAr: [
      'ما فضل صلاة الضحى ومتى يبدأ وقتها وينتهي؟',
      'ما الأذكار المأثورة التي يُنصح بالمحافظة عليها صباحاً ومساءً؟',
    ],
    promptsEn: [
      'What is the virtue and time window of Duha prayer?',
      'What authentic morning and evening adhkar are recommended daily?',
    ],
  },
];

const SUPPORT_STARTER_SNIPPETS: Record<SupportTicketCategory, { ar: string; en: string }> = {
  technical: {
    ar: 'عند فتح القسم يظهر لي بطء أو خطأ غير متوقع على جهازي، وهذه خطوات تكرار المشكلة: ',
    en: 'When opening this screen on my device an unexpected error happens. Steps to reproduce: ',
  },
  quran_audio: {
    ar: 'أثناء الاستماع للتلاوة الصوتية للقارئ تتوقف السورة عند الخروج من الشاشة على جهازي: ',
    en: 'While listening to audio recitation, playback pauses when leaving the screen on my device: ',
  },
  prayer_notifications: {
    ar: 'تنبيه الصلاة والأذان في مدينتي لم يعمل في الموعد المحدد، وإعدادات جهازي هي: ',
    en: 'Prayer alert in my city did not trigger on time. My device settings are: ',
  },
  account_sync: {
    ar: 'أواجه صعوبة في مزامنة تقدم الختمة أو تسجيل الدخول عبر حسابي بالبريد الإلكتروني: ',
    en: 'I am having trouble syncing my Khatma progress or signing in with my account: ',
  },
  suggestion: {
    ar: 'أقترح إضافة هذه الميزة المفيدة في تطبيق نور لتسهيل القراءة والعبادة اليومية: ',
    en: 'I suggest adding this helpful feature to Nour to improve daily reading and worship: ',
  },
};

function formatCooldownRemaining(resetAtIso: string, nowMs: number, lang: Language): string {
  if (!resetAtIso) {
    return lang === 'ar'
      ? 'رصيد البداية ٢٠ • ثم ١٠ كل ١٧ ساعة'
      : '20 welcome pts • then 10 / 17h';
  }
  const targetMs = Date.parse(resetAtIso);
  if (!Number.isFinite(targetMs) || targetMs <= nowMs) {
    return lang === 'ar' ? 'يتجدد لـ ١٠ نقاط بعد ١٧ ساعة' : 'Resets to 10 pts after 17h';
  }
  const diffMinutes = Math.max(1, Math.ceil((targetMs - nowMs) / 60000));
  const hours = Math.floor(diffMinutes / 60);
  const mins = diffMinutes % 60;
  if (lang === 'ar') {
    return hours > 0
      ? `يتجدد بعد ${formatNumber(hours, lang)} س${mins > 0 ? ` و${formatNumber(mins, lang)} د` : ''}`
      : `يتجدد بعد ${formatNumber(mins, lang)} دقيقة`;
  }
  return hours > 0 ? `Resets in ${hours}h ${mins}m` : `Resets in ${mins}m`;
}

function formatMessageTime(iso: string, lang: Language): string {
  try {
    return new Date(iso).toLocaleTimeString(lang === 'ar' ? 'ar-SA' : 'en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function deriveTicketTitle(text: string, category: SupportTicketCategory, lang: Language): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (cleaned.length >= 6) {
    const words = cleaned.split(' ').slice(0, 7).join(' ');
    return words.length > 72 ? `${words.slice(0, 69)}...` : words;
  }
  const catLabel = getTicketCategoryLabel(category, lang);
  return lang === 'ar' ? `طلب دعم: ${catLabel}` : `Support: ${catLabel}`;
}

const VALID_SUPPORT_CATEGORIES = new Set<SupportTicketCategory>([
  'technical',
  'quran_audio',
  'prayer_notifications',
  'account_sync',
  'suggestion',
]);

function normalizeTicketCategory(raw: unknown): SupportTicketCategory {
  if (typeof raw === 'string') {
    const cleaned = raw.trim().toLowerCase() as SupportTicketCategory;
    if (VALID_SUPPORT_CATEGORIES.has(cleaned)) return cleaned;
  }
  return 'technical';
}

function parseAssistantMessage(rawText: string): {
  cleanText: string;
  showSupportAction: boolean;
  navPaths: string[];
  autoTicket: AutoTicketPayload | null;
} {
  let showSupportAction = false;
  const navSet = new Set<string>();
  let autoTicket: AutoTicketPayload | null = null;

  const cleanText = rawText
    .replace(/\[\[CREATE_TICKET:(\{[\s\S]*?\})\]\]/gi, (_m, jsonRaw: string) => {
      try {
        const parsed = JSON.parse(jsonRaw) as {
          category?: unknown;
          title?: unknown;
          description?: unknown;
        };
        const category = normalizeTicketCategory(parsed?.category);
        const title =
          typeof parsed?.title === 'string' && parsed.title.trim().length >= 3
            ? parsed.title.trim().slice(0, 160)
            : 'طلب دعم عبر المساعد الذكي';
        const description =
          typeof parsed?.description === 'string' ? parsed.description.trim().slice(0, 4500) : '';
        if (title || description) {
          autoTicket = { category, title, description };
        }
      } catch {
        // Fallback: surface manual support button if JSON malformed
        showSupportAction = true;
      }
      return '';
    })
    .replace(/\[\[CREATE_TICKET:[\s\S]*$/gi, '')
    .replace(/\[\[SUPPORT_ACTION\]\]/gi, () => {
      showSupportAction = true;
      return '';
    })
    .replace(/\[\[NAV:(\/[a-z0-9\-/]*)\]\]/gi, (_m, path: string) => {
      const normalized = path.trim().toLowerCase() || '/';
      navSet.add(normalized);
      return '';
    })
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return {
    cleanText,
    showSupportAction,
    navPaths: Array.from(navSet),
    autoTicket,
  };
}

const AssistantAvatar: React.FC<{
  size?: 'sm' | 'md' | 'lg';
  isSupport?: boolean;
  showOnlineDot?: boolean;
  altText: string;
  customSrc?: string;
  hideEmblem?: boolean;
}> = ({
  size = 'md',
  isSupport = false,
  showOnlineDot = false,
  altText,
  customSrc,
  hideEmblem = false,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const sizeClass =
    size === 'lg' ? 'w-16 h-16 rounded-2xl' : size === 'sm' ? 'w-8 h-8 rounded-xl' : 'w-11 h-11 rounded-2xl';
  const iconTextClass = size === 'lg' ? 'text-[28px]' : size === 'sm' ? 'text-[17px]' : 'text-[22px]';
  const effectiveSrc = customSrc || assistantEmblemUrl;

  return (
    <div className="relative shrink-0">
      {isSupport ? (
        <div
          className={`${sizeClass} bg-white/15 border border-white/30 flex items-center justify-center shadow-xs backdrop-blur-md`}
        >
          <CrystalSlotIcon iconKey="support" className={`${iconTextClass} text-[#AEEEEB]`} />
        </div>
      ) : (
        <div
          className={`${sizeClass} bg-[#6C1530] border border-[#FFA8B9]/65 flex items-center justify-center overflow-hidden shadow-xs`}
        >
          {!hideEmblem && !imgFailed && effectiveSrc ? (
            <img
              src={effectiveSrc}
              alt={altText}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <CrystalSlotIcon iconKey="assistant" filled className={`${iconTextClass} text-[#FFA8B9]`} />
          )}
        </div>
      )}
      {showOnlineDot && (
        <span
          aria-hidden="true"
          className="absolute -bottom-0.5 -end-0.5 w-3.5 h-3.5 rounded-full bg-[#83D38F] border-2 border-[#6C1530] shadow-xs"
        />
      )}
    </div>
  );
};

export const NourAiAssistantModal: React.FC<NourAiAssistantModalProps> = ({
  open,
  lang,
  isGuest,
  userUid,
  userName,
  emailVerified = true,
  aiConfig = DEFAULT_AI_CONFIG,
  navIcons,
  customIcons,
  initialTab,
  initialTabNonce,
  onClose,
  onOpenAuth,
  onNavigateRoute,
}) => {
  const [activeTab, setActiveTab] = useState<NourAssistantTab>(initialTab || 'general');
  const [quota, setQuota] = useState<AiQuotaStatus>(DEFAULT_QUOTA);
  const [loadingQuota, setLoadingQuota] = useState(false);
  const [nowTickMs, setNowTickMs] = useState(() => Date.now());
  const [sending, setSending] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [fontBarOpen, setFontBarOpen] = useState(false);
  const [fontFamilyOverride, setFontFamilyOverride] = useState<AiFontFamily | null>(null);
  const [fontScaleOverride, setFontScaleOverride] = useState<AiFontScale | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const ticketEndRef = useRef<HTMLDivElement | null>(null);

  // Integrated Live Support State (0 AI points)
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [ticketMessages, setTicketMessages] = useState<SupportMessage[]>([]);
  const [showNewTicketCard, setShowNewTicketCard] = useState(false);
  const [supportCategory, setSupportCategory] = useState<SupportTicketCategory>('technical');
  const [supportTitle, setSupportTitle] = useState('');
  const [supportDescription, setSupportDescription] = useState('');
  const [supportComposerText, setSupportComposerText] = useState('');
  const [submittingSupport, setSubmittingSupport] = useState(false);
  const [sendingTicketReply, setSendingTicketReply] = useState(false);
  const [supportFeedback, setSupportFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  const effectiveUid = userUid || auth.currentUser?.uid || '';
  const isVerifiedUser =
    !isGuest && Boolean(effectiveUid) && effectiveUid !== 'guest' && emailVerified !== false;

  const supportCharCount = useMemo(() => supportDescription.trim().length, [supportDescription]);
  const supportCharsLeft = Math.max(0, 50 - supportCharCount);

  const answeredTickets = useMemo(
    () => tickets.filter((t) => t.status === 'answered' || t.lastSenderRole === 'admin'),
    [tickets]
  );

  const selectedTicket = useMemo(
    () => tickets.find((t) => t.id === selectedTicketId) || null,
    [tickets, selectedTicketId]
  );

  const lastUserQuestion = useMemo(() => {
    for (let idx = messages.length - 1; idx >= 0; idx--) {
      if (messages[idx].role === 'user') return messages[idx].text;
    }
    return '';
  }, [messages]);

  useEffect(() => {
    if (open && initialTab) {
      setActiveTab(initialTab);
    }
  }, [open, initialTab, initialTabNonce]);

  useEffect(() => {
    if (!open || isGuest) return;
    setErrorMsg(null);
    setLoadingQuota(true);
    setNowTickMs(Date.now());
    fetchAiQuota(lang)
      .then((q) => setQuota(normalizeQuotaStatus(q)))
      .catch((err: unknown) => {
        const typed = err as Error & { requiresAuth?: boolean };
        if (typed?.message && !typed.requiresAuth) {
          setErrorMsg(typed.message);
        }
      })
      .finally(() => setLoadingQuota(false));
  }, [open, isGuest, lang]);

  useEffect(() => {
    if (!open || !quota.resetAtIso) return;
    const id = window.setInterval(() => setNowTickMs(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, [open, quota.resetAtIso]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || !isVerifiedUser || !effectiveUid) {
      setTickets([]);
      return;
    }
    const unsub = subscribeToUserSupportTickets(effectiveUid, (list) => {
      setTickets(list);
      setSelectedTicketId((prev) => {
        if (prev && list.some((t) => t.id === prev)) return prev;
        const latestAnswered = list.find((t) => t.lastSenderRole === 'admin' || t.status === 'answered');
        return latestAnswered?.id || list[0]?.id || null;
      });
    });
    return unsub;
  }, [open, isVerifiedUser, effectiveUid]);

  useEffect(() => {
    if (!open || !isVerifiedUser || !selectedTicket?.id) {
      setTicketMessages([]);
      return;
    }
    const unsub = subscribeToTicketMessages(selectedTicket.id, (msgs) => {
      setTicketMessages(msgs);
    });
    return unsub;
  }, [open, isVerifiedUser, selectedTicket?.id]);

  useEffect(() => {
    if (activeTab !== 'support') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, sending, activeTab]);

  useEffect(() => {
    if (activeTab === 'support' && !showNewTicketCard && selectedTicket) {
      ticketEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [ticketMessages.length, activeTab, showNewTicketCard, selectedTicket?.id]);

  if (!open) return null;

  const isAr = lang === 'ar';
  const assistantSlot = resolveAppIconSlot(navIcons, customIcons, 'assistant', assistantEmblemUrl);
  const currentAiMode: AiAssistantMode = activeTab === 'support' ? 'general' : activeTab;
  const activeModeMeta = AI_MODE_OPTIONS.find((m) => m.id === currentAiMode) || AI_MODE_OPTIONS[0];
  const hasEnoughPoints = quota.pointsRemaining >= quota.costPerRequest;
  const cooldownLabel = formatCooldownRemaining(quota.resetAtIso, nowTickMs, lang);
  const cleanUserName =
    userName && userName !== 'ضيف نور' && userName !== 'Nour Guest' ? userName.trim() : '';
  const effectiveFontFamily = fontFamilyOverride ?? aiConfig?.fontFamily ?? DEFAULT_AI_CONFIG.fontFamily;
  const effectiveFontScale = fontScaleOverride ?? aiConfig?.fontScale ?? DEFAULT_AI_CONFIG.fontScale;
  const aiFontClass = getAiFontClass(effectiveFontFamily);
  const aiTextSizeClass = getAiTextSizeClass(effectiveFontScale);

  const switchToSupportComposer = (prefillFromAi = false) => {
    setSupportFeedback(null);
    setActiveTab('support');
    if (prefillFromAi && lastUserQuestion && !supportDescription.trim()) {
      setSupportDescription(lastUserQuestion);
      if (!supportTitle.trim()) {
        setSupportTitle(deriveTicketTitle(lastUserQuestion, supportCategory, lang));
      }
      setShowNewTicketCard(true);
    } else if (tickets.length === 0 || prefillFromAi) {
      setShowNewTicketCard(true);
    }
  };

  const handleSubmitAi = async (overrideQuestion?: string) => {
    const q = (overrideQuestion ?? input).trim();
    if (!q || sending) return;
    if (!hasEnoughPoints) {
      setErrorMsg(
        isAr
          ? `نفد رصيدك (${quota.dailyLimit === 20 ? '٢٠' : '١٠'} نقاط). لا يتجدد الرصيد بتسجيل الدخول، ويتجدد تلقائياً إلى ١٠ نقاط بعد مرور ١٧ ساعة من آخر استهلاك.`
          : `Your ${quota.dailyLimit}-point balance is exhausted. Points reset to 10 strictly 17 hours after last consumption.`
      );
      return;
    }

    setErrorMsg(null);
    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: q,
      mode: currentAiMode,
      createdAtIso: new Date().toISOString(),
    };
    const priorHistory = messages.slice(-8).map((m) => ({
      role: m.role,
      text: parseAssistantMessage(m.text).cleanText || m.text,
    }));
    setMessages((prev) => [...prev, userMsg]);
    if (!overrideQuestion) setInput('');
    setSending(true);

    try {
      const res = await askNourAssistant({
        question: q,
        mode: currentAiMode,
        lang,
        history: priorHistory,
      });
      setQuota(normalizeQuotaStatus(res.quota));
      setNowTickMs(Date.now());

      const parsed = parseAssistantMessage(res.answer);
      const assistantMsgId = `a_${Date.now()}`;
      const pendingTicket = parsed.autoTicket;

      setMessages((prev) => [
        ...prev,
        {
          id: assistantMsgId,
          role: 'assistant',
          text: res.answer,
          mode: currentAiMode,
          createdAtIso: new Date().toISOString(),
          autoTicket:
            pendingTicket && isVerifiedUser
              ? {
                  status: 'creating',
                  title: pendingTicket.title,
                  category: pendingTicket.category,
                }
              : undefined,
        },
      ]);

      if (pendingTicket && isVerifiedUser) {
        const recentUserNotes = [...priorHistory.filter((m) => m.role === 'user').map((m) => m.text), q]
          .filter(Boolean)
          .slice(-3)
          .join(' | ');
        const combinedDescription =
          pendingTicket.description.length >= 60
            ? pendingTicket.description
            : `${pendingTicket.description ? `${pendingTicket.description} — ` : ''}${recentUserNotes}`.trim();

        void createSupportTicket({
          category: pendingTicket.category,
          title: pendingTicket.title,
          description: combinedDescription,
          userName,
          autoEscalated: true,
        })
          .then(({ ticketId, ticketNumber }) => {
            setSelectedTicketId(ticketId);
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantMsgId
                  ? {
                      ...m,
                      autoTicket: {
                        status: 'created',
                        ticketId,
                        ticketNumber,
                        title: pendingTicket.title,
                        category: pendingTicket.category,
                      },
                    }
                  : m
              )
            );
          })
          .catch((err: unknown) => {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantMsgId
                  ? {
                      ...m,
                      autoTicket: {
                        status: 'failed',
                        title: pendingTicket.title,
                        category: pendingTicket.category,
                        error: err instanceof Error ? err.message : 'Unable to submit ticket',
                      },
                    }
                  : m
              )
            );
          });
      }
    } catch (err) {
      const typed = err as Error & { quota?: AiQuotaStatus };
      if (typed.quota) setQuota(normalizeQuotaStatus(typed.quota));
      setErrorMsg(
        typed.message ||
          (isAr ? 'حدث خطأ أثناء التواصل مع المساعد.' : 'Error contacting assistant.')
      );
    } finally {
      setSending(false);
    }
  };

  const handleCreateSupportTicket = async (
    overrideDescription?: string,
    overrideTitle?: string
  ) => {
    setSupportFeedback(null);
    const desc = (overrideDescription ?? supportDescription).trim();
    const rawTitle = (overrideTitle ?? supportTitle).trim();
    const finalTitle =
      rawTitle.length >= 3 ? rawTitle : deriveTicketTitle(desc, supportCategory, lang);

    if (desc.length < 50) {
      const left = Math.max(0, 50 - desc.length);
      if (overrideDescription && !supportDescription.trim()) {
        setSupportDescription(overrideDescription);
      }
      setShowNewTicketCard(true);
      setSupportFeedback({
        type: 'err',
        text: isAr
          ? `يرجى كتابة ٥٠ حرفاً على الأقل في وصف الطلب ليتم فتح التذكرة وإرسالها للمشرف (المتبقي: ${formatNumber(
              left,
              lang
            )} حرف).`
          : `Please enter at least 50 characters so your ticket can be sent to admin (${left} chars left).`,
      });
      return;
    }

    setSubmittingSupport(true);
    try {
      const { ticketId, ticketNumber } = await createSupportTicket({
        category: supportCategory,
        title: finalTitle,
        description: desc,
        userName,
      });
      setSupportTitle('');
      setSupportDescription('');
      setSupportComposerText('');
      setSelectedTicketId(ticketId);
      setShowNewTicketCard(false);
      setSupportFeedback({
        type: 'ok',
        text: isAr
          ? `تم إرسال تذكرتك رقم #${ticketNumber} للمشرف بنجاح! سيظهر رد المشرف هنا مباشرة فور إضافته.`
          : `Ticket #${ticketNumber} sent! Admin replies will appear right here in real time.`,
      });
    } catch (err) {
      setSupportFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to submit support ticket',
      });
    } finally {
      setSubmittingSupport(false);
    }
  };

  const handleSendTicketFollowUp = async (textInput: string) => {
    if (!selectedTicket || selectedTicket.status === 'closed' || sendingTicketReply) return;
    const text = textInput.trim();
    if (!text) return;

    setSupportFeedback(null);
    setSendingTicketReply(true);
    try {
      await sendSupportMessage({
        ticketId: selectedTicket.id,
        ticketOwnerUid: selectedTicket.uid,
        senderRole: 'user',
        senderName: cleanUserName || (isAr ? 'مستخدم نور' : 'Nour User'),
        text,
      });
      setSupportComposerText('');
    } catch (err) {
      setSupportFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to send reply',
      });
    } finally {
      setSendingTicketReply(false);
    }
  };

  const handleCopyMessage = async (msgId: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(msgId);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === msgId ? null : prev));
      }, 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleDirectGoogleSignIn = async () => {
    if (googleBusy) return;
    setErrorMsg(null);
    setGoogleBusy(true);
    try {
      await signInGoogle(lang);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/cancelled-popup-request') return;
      setErrorMsg(mapFirebaseAuthError(err, lang));
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleRouteClick = (rawUrlOrPath: string) => {
    try {
      let path = rawUrlOrPath;
      if (rawUrlOrPath.startsWith('http')) {
        const parsed = new URL(rawUrlOrPath);
        if (parsed.hostname.includes('nouralqran.vercel.app') && onNavigateRoute) {
          path = parsed.pathname || '/';
        } else {
          return;
        }
      }
      if (onNavigateRoute) {
        onClose();
        onNavigateRoute(path);
      }
    } catch {
      // ignore invalid URL
    }
  };

  const handleResetView = () => {
    if (activeTab === 'support') {
      setSupportFeedback(null);
      if (tickets.length > 0 && showNewTicketCard) {
        setShowNewTicketCard(false);
      }
      return;
    }
    setMessages([]);
    setErrorMsg(null);
  };

  const renderInlineTokens = (line: string, keyPrefix: string): React.ReactNode[] => {
    const tokenRegex =
      /(https:\/\/nouralqran\.vercel\.app(?:\/[^\s)»"'،؛]*)?|﴿[^﴾]+﴾|«[^»]+»|\*\*[^*]+\*\*)/gi;
    const nodes: React.ReactNode[] = [];
    let lastIndex = 0;
    let match: RegExpExecArray | null;
    let tokenIdx = 0;

    while ((match = tokenRegex.exec(line)) !== null) {
      if (match.index > lastIndex) {
        nodes.push(
          <React.Fragment key={`${keyPrefix}_txt_${tokenIdx++}`}>
            {line.slice(lastIndex, match.index)}
          </React.Fragment>
        );
      }

      const token = match[0];
      if (/^https:\/\/nouralqran\.vercel\.app/i.test(token)) {
        nodes.push(
          <button
            key={`${keyPrefix}_url_${tokenIdx++}`}
            type="button"
            onClick={() => handleRouteClick(token)}
            className="inline-flex items-center gap-1 underline decoration-[#276866]/55 dark:decoration-[#93D2CF]/55 underline-offset-2 font-bold text-[#276866] dark:text-[#93D2CF] hover:opacity-80 mx-0.5 break-all text-start"
          >
            <span>{token}</span>
            <CrystalSlotIcon iconName="open_in_new" className="text-[14px] inline" />
          </button>
        );
      } else if (token.startsWith('﴿') && token.endsWith('﴾')) {
        nodes.push(
          <span
            key={`${keyPrefix}_verse_${tokenIdx++}`}
            className="font-quran text-[1.15em] leading-[1.9] text-[#276866] dark:text-[#93D2CF] bg-[#AEEEEB]/35 dark:bg-[#00504E]/45 border border-[#276866]/15 dark:border-[#93D2CF]/20 px-2 py-0.5 rounded-lg inline-block mx-0.5"
          >
            {token}
          </span>
        );
      } else if (token.startsWith('«') && token.endsWith('»')) {
        nodes.push(
          <span
            key={`${keyPrefix}_quote_${tokenIdx++}`}
            className="font-semibold text-[#6C1530] dark:text-[#FFB2BF]"
          >
            {token}
          </span>
        );
      } else if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
        nodes.push(
          <strong
            key={`${keyPrefix}_bold_${tokenIdx++}`}
            className="font-bold text-[#1C1B1C] dark:text-white"
          >
            {token.slice(2, -2)}
          </strong>
        );
      } else {
        nodes.push(
          <React.Fragment key={`${keyPrefix}_raw_${tokenIdx++}`}>{token}</React.Fragment>
        );
      }

      lastIndex = match.index + token.length;
    }

    if (lastIndex < line.length) {
      nodes.push(
        <React.Fragment key={`${keyPrefix}_tail`}>{line.slice(lastIndex)}</React.Fragment>
      );
    }

    return nodes;
  };

  const renderFormattedAiMessage = (text: string) => {
    const lines = text.split(/\r?\n/);
    const blocks: React.ReactNode[] = [];
    let i = 0;

    while (i < lines.length) {
      const trimmed = lines[i].trim();

      if (!trimmed) {
        i++;
        continue;
      }

      const headingMatch = trimmed.match(/^#{1,3}\s+(.+)$/);
      if (headingMatch) {
        blocks.push(
          <h4
            key={`h_${i}`}
            className="font-bold text-[#6C1530] dark:text-[#FFB2BF] text-[1.06em] pt-1 first:pt-0"
          >
            {renderInlineTokens(headingMatch[1].trim(), `h_${i}`)}
          </h4>
        );
        i++;
        continue;
      }

      if (/^(?:[-*•▪])\s+/.test(trimmed)) {
        const items: string[] = [];
        const startIdx = i;
        while (i < lines.length && /^(?:[-*•▪])\s+/.test(lines[i].trim())) {
          items.push(lines[i].trim().replace(/^(?:[-*•▪])\s+/, ''));
          i++;
        }
        blocks.push(
          <ul
            key={`ul_${startIdx}`}
            className="space-y-1.5 ps-5 list-disc marker:text-[#6C1530] dark:marker:text-[#FFB2BF]"
          >
            {items.map((itemText, idx) => (
              <li key={`li_${startIdx}_${idx}`} className="ps-0.5">
                {renderInlineTokens(itemText, `ul_${startIdx}_${idx}`)}
              </li>
            ))}
          </ul>
        );
        continue;
      }

      if (/^(?:[\d٠-٩]+)[.)]\s+/.test(trimmed)) {
        const items: string[] = [];
        const startIdx = i;
        while (i < lines.length && /^(?:[\d٠-٩]+)[.)]\s+/.test(lines[i].trim())) {
          items.push(lines[i].trim().replace(/^(?:[\d٠-٩]+)[.)]\s+/, ''));
          i++;
        }
        blocks.push(
          <ol
            key={`ol_${startIdx}`}
            className="space-y-1.5 ps-5 list-decimal marker:font-bold marker:text-[#276866] dark:marker:text-[#93D2CF]"
          >
            {items.map((itemText, idx) => (
              <li key={`oli_${startIdx}_${idx}`} className="ps-0.5">
                {renderInlineTokens(itemText, `ol_${startIdx}_${idx}`)}
              </li>
            ))}
          </ol>
        );
        continue;
      }

      if (/^>\s+/.test(trimmed)) {
        const quoteLines: string[] = [];
        const startIdx = i;
        while (i < lines.length && /^>\s+/.test(lines[i].trim())) {
          quoteLines.push(lines[i].trim().replace(/^>\s+/, ''));
          i++;
        }
        blocks.push(
          <blockquote
            key={`bq_${startIdx}`}
            className="border-s-3 border-[#276866] dark:border-[#93D2CF] bg-[#AEEEEB]/20 dark:bg-[#00504E]/25 rounded-e-xl px-3.5 py-2 space-y-1"
          >
            {quoteLines.map((ql, idx) => (
              <p key={`bqp_${startIdx}_${idx}`}>
                {renderInlineTokens(ql, `bq_${startIdx}_${idx}`)}
              </p>
            ))}
          </blockquote>
        );
        continue;
      }

      const paraLines: string[] = [];
      const startIdx = i;
      while (
        i < lines.length &&
        lines[i].trim() !== '' &&
        !/^#{1,3}\s+/.test(lines[i].trim()) &&
        !/^(?:[-*•▪])\s+/.test(lines[i].trim()) &&
        !/^(?:[\d٠-٩]+)[.)]\s+/.test(lines[i].trim()) &&
        !/^>\s+/.test(lines[i].trim())
      ) {
        paraLines.push(lines[i].trim());
        i++;
      }
      blocks.push(
        <p key={`p_${startIdx}`}>
          {paraLines.map((pl, idx) => (
            <React.Fragment key={`pl_${startIdx}_${idx}`}>
              {idx > 0 && <br />}
              {renderInlineTokens(pl, `p_${startIdx}_${idx}`)}
            </React.Fragment>
          ))}
        </p>
      );
    }

    return <div className="space-y-2.5">{blocks}</div>;
  };

  const showSupportComposer =
    activeTab === 'support' &&
    isVerifiedUser &&
    (showNewTicketCard || tickets.length === 0 || (selectedTicket && selectedTicket.status !== 'closed'));

  return (
    <div
      className="fixed inset-0 z-50 bg-[#1C1B1C]/55 backdrop-blur-md flex items-end sm:items-center justify-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={isAr ? 'رفيق نور الذكي' : 'Nour Smart Companion'}
    >
      <div
        className="relative w-full max-w-3xl h-[93dvh] sm:h-[87dvh] max-h-[840px] rounded-t-[28px] sm:rounded-3xl bg-[#FDF8F9]/96 dark:bg-[#141314]/96 border border-white/85 dark:border-white/12 shadow-[0_24px_60px_rgba(108,21,48,0.28)] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <img
          src={crystalBackdropUrl}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover opacity-15 dark:opacity-10 pointer-events-none"
        />

        {/* Crystal Plum Gradient Header ("رفيق نور الذكي — بلور") */}
        <div className="relative z-10 bg-gradient-to-l from-[#6C1530] via-[#7A1D38] to-[#8A2D46] dark:from-[#620C29] dark:via-[#781B36] dark:to-[#8A2D46] text-white px-4 sm:px-6 py-3.5 sm:py-4 border-b border-white/15 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3.5 min-w-0">
            <AssistantAvatar
              size="md"
              isSupport={activeTab === 'support'}
              showOnlineDot
              customSrc={assistantSlot.src}
              hideEmblem={assistantSlot.hidden}
              altText={isAr ? 'شعار رفيق نور الذكي' : 'Nour Smart Companion Emblem'}
            />
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-2">
                <h2 className="text-sm sm:text-base font-bold text-white truncate">
                  {isAr ? 'رفيق نور الذكي' : 'Nour Smart Companion'}
                </h2>
                {activeTab === 'support' && (
                  <span className="px-2 py-0.5 rounded-full bg-[#AEEEEB] text-[#003736] text-[10px] font-extrabold shrink-0">
                    {isAr ? 'دعم مباشر' : 'Live Support'}
                  </span>
                )}
              </div>
              <p className="text-[11px] sm:text-xs text-[#FFA8B9] truncate">
                {activeTab === 'support'
                  ? isAr
                    ? 'متصل الآن • تقديم الطلبات ومتابعة رد المشرف مجاناً'
                    : 'Online • Submit tickets & receive live admin replies free'
                  : isAr
                  ? 'متصل الآن • دليل التطبيق والرؤى والأسئلة الدينية'
                  : 'Online now • App guide, Dreams & Islamic Q&A'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!isGuest && (
              <button
                type="button"
                onClick={() => setFontBarOpen((prev) => !prev)}
                aria-expanded={fontBarOpen}
                aria-label={isAr ? 'تنسيق وحجم خط المحادثة' : 'Typography & font size'}
                title={isAr ? 'تنسيق وحجم الخط' : 'Font & Size'}
                className={`w-9 h-9 sm:w-10 sm:h-10 rounded-full border flex items-center justify-center transition-colors ${
                  fontBarOpen
                    ? 'bg-[#AEEEEB] dark:bg-[#00504E] text-[#2E6E6C] dark:text-[#93D2CF] border-transparent'
                    : 'bg-white/12 hover:bg-white/22 text-white border-white/20'
                }`}
              >
                <CrystalSlotIcon iconName="text_fields" className="text-[18px]" />
              </button>
            )}

            {((activeTab !== 'support' && messages.length > 0) ||
              (activeTab === 'support' && showNewTicketCard && tickets.length > 0)) && (
              <button
                type="button"
                onClick={handleResetView}
                aria-label={
                  activeTab === 'support'
                    ? isAr
                      ? 'العودة لتذاكري'
                      : 'Back to my tickets'
                    : isAr
                    ? 'محادثة جديدة'
                    : 'New conversation'
                }
                title={
                  activeTab === 'support'
                    ? isAr
                      ? 'تذاكري'
                      : 'My Tickets'
                    : isAr
                    ? 'محادثة جديدة'
                    : 'New Chat'
                }
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white/12 border border-white/20 hover:bg-white/22 flex items-center justify-center text-white transition-colors"
              >
                <CrystalSlotIcon iconName="restart_alt" className="text-[18px]" />
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label={isAr ? 'إغلاق' : 'Close'}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white/12 border border-white/20 hover:bg-white/25 flex items-center justify-center text-white transition-colors"
            >
              <CrystalSlotIcon iconName="close" className="text-[18px]" />
            </button>
          </div>
        </div>

        {isGuest ? (
          <div className="relative z-10 flex-1 overflow-y-auto px-5 py-8 flex flex-col items-center justify-center text-center space-y-5">
            <div className="relative">
              <AssistantAvatar
                size="lg"
                customSrc={assistantSlot.src}
                hideEmblem={assistantSlot.hidden}
                altText={isAr ? 'شعار مساعد نور' : 'Nour Assistant'}
              />
              <span className="w-7 h-7 rounded-full bg-white dark:bg-[#1C1B1C] border border-[#DBC0C3] dark:border-white/20 flex items-center justify-center absolute -bottom-1 -end-1 shadow-sm">
                <CrystalSlotIcon iconName="lock" className="text-[15px] text-[#6C1530] dark:text-[#FFB2BF]" />
              </span>
            </div>

            <div className="space-y-2 max-w-md">
              <h3 className="text-lg font-bold text-[#1C1B1C] dark:text-[#E6E1E2] text-balance">
                {isAr
                  ? 'رفيق نور الذكي والدعم المباشر لأصحاب الحسابات'
                  : 'Nour Companion & Direct Support Require an Account'}
              </h3>
              <p className="text-xs sm:text-sm text-[#554245] dark:text-[#DBC0C3] leading-relaxed">
                {isAr
                  ? 'أنشئ حساباً مجانياً في ثوانٍ أو سجّل الدخول عبر Google للاستفادة من دليل نور الذكي (٢٠ نقطة لأول مرة ثم ١٠ نقاط تتجدد كل ١٧ ساعة) وفتح تذاكر الدعم تلقائياً عبر المحادثة.'
                  : 'Create a free account or sign in with Google to unlock Nour Companion (20 pts first cycle, then 10 pts / 17h) and chat with AI to open support tickets.'}
              </p>
            </div>

            {errorMsg && (
              <div className="w-full max-w-sm rounded-2xl border border-[#BA1A1A]/35 bg-[#FFDAD6]/60 dark:bg-[#93000A]/30 px-3.5 py-2.5 text-xs text-[#93000A] dark:text-[#FFB4AB] flex items-start gap-2 text-start">
                <CrystalSlotIcon iconName="error" className="text-[17px] mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="w-full max-w-sm space-y-2.5 pt-1">
              {onOpenAuth && (
                <button
                  type="button"
                  onClick={() => onOpenAuth('signup')}
                  className="w-full min-h-[46px] px-5 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] text-xs sm:text-sm font-bold flex items-center justify-center gap-2 hover:brightness-105 shadow-sm transition-all"
                >
                  <CrystalSlotIcon iconName="person_add" className="text-[18px]" />
                  <span>{isAr ? 'إنشاء حساب جديد' : 'Create Free Account'}</span>
                </button>
              )}

              <button
                type="button"
                disabled={googleBusy}
                onClick={handleDirectGoogleSignIn}
                className="w-full min-h-[46px] px-5 rounded-full border border-[#DBC0C3]/65 dark:border-white/15 bg-white/90 dark:bg-[#201F20] text-[#1C1B1C] dark:text-[#E6E1E2] text-xs sm:text-sm font-bold flex items-center justify-center gap-2.5 hover:border-[#6C1530] dark:hover:border-[#FFB2BF] disabled:opacity-60 transition-colors"
              >
                {googleBusy ? (
                  <CrystalSlotIcon iconName="progress_activity" className="text-[17px] animate-spin text-[#6C1530] dark:text-[#FFB2BF]" />
                ) : (
                  <GoogleBrandIcon className="w-4 h-4" />
                )}
                <span>
                  {googleBusy
                    ? isAr
                      ? 'جاري الاتصال بـ Google...'
                      : 'Connecting to Google...'
                    : isAr
                    ? 'المتابعة عبر حساب Google'
                    : 'Continue with Google'}
                </span>
              </button>

              {onOpenAuth && (
                <button
                  type="button"
                  onClick={() => onOpenAuth('login')}
                  className="w-full min-h-[42px] px-4 rounded-full text-xs font-bold text-[#6C1530] dark:text-[#FFB2BF] hover:bg-[#F8DCDF]/55 dark:hover:bg-white/8 transition-colors"
                >
                  {isAr ? 'لدي حساب بالفعل — تسجيل الدخول' : 'Already have an account? Sign In'}
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            {/* Points Pill + Progress + 4-Way Segmented Crystal Tabs */}
            <div className="relative z-10 px-4 sm:px-6 pt-3 pb-2.5 bg-white/78 dark:bg-[#1C1B1C]/82 backdrop-blur-xl border-b border-[#DBC0C3]/40 dark:border-white/10 space-y-2.5 shrink-0">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                  {activeTab === 'support' ? (
                    <>
                      <CrystalSlotIcon iconName="verified_user" filled className="text-[17px] text-[#276866] dark:text-[#93D2CF]" />
                      <span>
                        {isAr
                          ? 'تذاكر الدعم المباشر • مجاناً (٠ نقاط)'
                          : 'Direct Support Tickets • Free (0 AI pts)'}
                      </span>
                    </>
                  ) : (
                    <>
                      <CrystalSlotIcon iconName="toll" className="text-[17px] text-[#6C1530] dark:text-[#FFB2BF]" />
                      <span className="tabular-nums">
                        {loadingQuota
                          ? isAr
                            ? 'جاري التحقق من الرصيد...'
                            : 'Checking points...'
                          : isAr
                          ? `الرصيد: ${formatNumber(quota.pointsRemaining, lang)} / ${formatNumber(
                              quota.dailyLimit,
                              lang
                            )} نقاط • ${formatNumber(quota.costPerRequest, lang)} للسؤال`
                          : `Balance: ${quota.pointsRemaining}/${quota.dailyLimit} pts • ${quota.costPerRequest}/query`}
                      </span>
                    </>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {answeredTickets.length > 0 && activeTab !== 'support' && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedTicketId(answeredTickets[0].id);
                        setShowNewTicketCard(false);
                        setActiveTab('support');
                      }}
                      className="px-2.5 py-0.5 rounded-full bg-[#276866] dark:bg-[#93D2CF] text-white dark:text-[#003736] text-[11px] font-bold flex items-center gap-1 hover:brightness-105 transition-all"
                    >
                      <CrystalSlotIcon iconName="verified_user" filled className="text-[13px]" />
                      <span>
                        {isAr
                          ? `رد المشرف (${formatNumber(answeredTickets.length, lang)})`
                          : `Admin Reply (${answeredTickets.length})`}
                      </span>
                    </button>
                  )}

                  {activeTab !== 'support' && (
                    <>
                      <progress
                        value={quota.pointsRemaining}
                        max={Math.max(1, quota.dailyLimit)}
                        aria-label={isAr ? 'رصيد النقاط المتبقي' : 'Remaining points'}
                        className={`w-16 sm:w-24 h-2 rounded-full overflow-hidden ${
                          hasEnoughPoints
                            ? 'crystal-download-progress'
                            : 'appearance-none [&::-webkit-progress-bar]:bg-[#FFDAD6] [&::-webkit-progress-value]:bg-[#BA1A1A] [&::-moz-progress-bar]:bg-[#BA1A1A]'
                        }`}
                      />
                      <span className="px-2.5 py-0.5 rounded-full bg-[#AEEEEB] dark:bg-[#00504E] text-[#2E6E6C] dark:text-[#93D2CF] text-[11px] font-bold">
                        {cooldownLabel}
                      </span>
                    </>
                  )}

                  {activeTab === 'support' && tickets.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setSupportFeedback(null);
                        setShowNewTicketCard((prev) => !prev);
                      }}
                      className="px-3 py-1 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] text-[11px] font-bold flex items-center gap-1.5 hover:brightness-105 transition-all"
                    >
                      <CrystalSlotIcon iconName="add_comment" className="text-[15px]" />
                      <span>
                        {showNewTicketCard
                          ? isAr
                            ? `عرض التذاكر (${formatNumber(tickets.length, lang)})`
                            : `My Tickets (${tickets.length})`
                          : isAr
                          ? 'تذكرة جديدة (مجاناً)'
                          : 'New Ticket (Free)'}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {/* 4-Way Segmented Crystal Tabs: دليل نور · الأحلام · أسئلة دينية · الدعم */}
              <div
                role="tablist"
                aria-label={isAr ? 'أقسام رفيق نور' : 'Nour Companion Tabs'}
                className="grid grid-cols-4 gap-1 p-1 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/40 dark:border-white/10"
              >
                {AI_MODE_OPTIONS.map((item) => {
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveTab(item.id)}
                      className={`min-h-[38px] px-2 rounded-full text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1.5 transition-all whitespace-nowrap ${
                        active
                          ? 'bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] shadow-xs'
                          : 'text-[#554245] dark:text-[#DBC0C3] hover:text-[#1C1B1C] dark:hover:text-[#E6E1E2]'
                      }`}
                    >
                      <CrystalSlotIcon iconKey={item.iconKey} filled={active} className="text-[16px]" />
                      <span className="truncate">{isAr ? item.shortLabelAr : item.shortLabelEn}</span>
                    </button>
                  );
                })}

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'support'}
                  onClick={() => setActiveTab('support')}
                  className={`relative min-h-[38px] px-2 rounded-full text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1.5 transition-all whitespace-nowrap ${
                    activeTab === 'support'
                      ? 'bg-[#276866] dark:bg-[#93D2CF] text-white dark:text-[#003736] shadow-xs'
                      : 'text-[#276866] dark:text-[#93D2CF] hover:bg-[#AEEEEB]/40 dark:hover:bg-[#00504E]/35'
                  }`}
                >
                  <CrystalSlotIcon iconKey="support" filled={activeTab === 'support'} className="text-[16px]" />
                  <span className="truncate">{isAr ? 'الدعم' : 'Support'}</span>
                  {answeredTickets.length > 0 && (
                    <span
                      className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold tabular-nums leading-tight ${
                        activeTab === 'support'
                          ? 'bg-white/25 text-white dark:bg-[#003736]/20 dark:text-[#003736]'
                          : 'bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29]'
                      }`}
                    >
                      {formatNumber(answeredTickets.length, lang)}
                    </span>
                  )}
                </button>
              </div>

              {activeTab !== 'support' && (
                <p className="text-[11px] text-[#554245] dark:text-[#DBC0C3] px-1">
                  {isAr ? activeModeMeta.hintAr : activeModeMeta.hintEn}
                </p>
              )}

              {fontBarOpen && (
                <div className="rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/50 dark:border-white/12 p-2.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-[#6C1530] dark:text-[#FFB2BF]">
                      {isAr ? 'خط ردود المساعد:' : 'Assistant Font:'}
                    </span>
                    <div className="flex flex-wrap items-center gap-1">
                      {AI_FONT_FAMILY_OPTIONS.map((fontOpt) => {
                        const active = effectiveFontFamily === fontOpt.id;
                        return (
                          <button
                            key={fontOpt.id}
                            type="button"
                            onClick={() => setFontFamilyOverride(fontOpt.id)}
                            className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors ${fontOpt.cssClass} ${
                              active
                                ? 'bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29]'
                                : 'bg-white dark:bg-[#141314] text-[#554245] dark:text-[#DBC0C3] border border-[#DBC0C3]/45 dark:border-white/10'
                            }`}
                          >
                            {fontOpt.id === 'readex'
                              ? 'Readex'
                              : fontOpt.id === 'naskh'
                              ? isAr
                                ? 'نسخ'
                                : 'Naskh'
                              : fontOpt.id === 'amiri'
                              ? isAr
                                ? 'الأميري'
                                : 'Amiri'
                              : 'Cairo'}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-[#276866] dark:text-[#93D2CF]">
                      {isAr ? 'حجم الخط:' : 'Text Size:'}
                    </span>
                    <div className="flex flex-wrap items-center gap-1">
                      {AI_FONT_SCALE_OPTIONS.map((scaleOpt) => {
                        const active = effectiveFontScale === scaleOpt.id;
                        return (
                          <button
                            key={scaleOpt.id}
                            type="button"
                            onClick={() => setFontScaleOverride(scaleOpt.id)}
                            className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors ${
                              active
                                ? 'bg-[#276866] dark:bg-[#93D2CF] text-white dark:text-[#003736]'
                                : 'bg-white dark:bg-[#141314] text-[#554245] dark:text-[#DBC0C3] border border-[#DBC0C3]/45 dark:border-white/10'
                            }`}
                          >
                            {isAr ? scaleOpt.labelAr : scaleOpt.labelEn}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {activeTab === 'support' ? (
              /* Integrated Direct Support View (Free 0-point Tickets & Live Admin Replies) */
              <div
                id="ticket-feed"
                className="relative z-10 flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-4"
              >
                {!isVerifiedUser ? (
                  <div className="rounded-3xl crystal-card border border-[#6C1530]/25 dark:border-[#FFB2BF]/30 p-5 sm:p-6 text-center space-y-3.5 my-4">
                    <div className="w-12 h-12 mx-auto rounded-full bg-[#F8DCDF] dark:bg-[#8A2D46]/40 text-[#6C1530] dark:text-[#FFB2BF] flex items-center justify-center">
                      <CrystalSlotIcon iconName="lock" className="text-[20px]" />
                    </div>
                    <h3 className="text-base font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                      {isAr ? 'يرجى تأكيد بريدك الإلكتروني' : 'Email Verification Required'}
                    </h3>
                    <p className="text-xs sm:text-sm text-[#554245] dark:text-[#DBC0C3] max-w-md mx-auto leading-relaxed">
                      {isAr
                        ? 'لحماية خصوصية تذاكر الدعم وردود الإدارة، يرجى تأكيد بريدك الإلكتروني أولاً من صفحة التأكيد أو الملف الشخصي.'
                        : 'To keep your support tickets and admin replies private, please verify your email first.'}
                    </p>
                    {onNavigateRoute && (
                      <button
                        type="button"
                        onClick={() => handleRouteClick('/verify-email')}
                        className="min-h-[42px] px-5 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] text-xs font-bold hover:brightness-105 transition-all"
                      >
                        {isAr ? 'فتح صفحة تأكيد البريد' : 'Open Email Verification'}
                      </button>
                    )}
                  </div>
                ) : (
                  <>
                    {supportFeedback && (
                      <div
                        role="status"
                        className={`rounded-2xl px-4 py-3 text-xs font-semibold border flex items-start gap-2.5 ${
                          supportFeedback.type === 'ok'
                            ? 'bg-[#AEEEEB]/65 dark:bg-[#00504E]/55 border-[#276866]/30 text-[#2E6E6C] dark:text-[#93D2CF]'
                            : 'bg-[#FFDAD6]/65 dark:bg-[#93000A]/30 border-[#BA1A1A]/30 text-[#93000A] dark:text-[#FFB4AB]'
                        }`}
                      >
                        {supportFeedback.type === 'ok' ? (
                          <CrystalSlotIcon iconName="check_circle" filled className="text-[17px] mt-0.5" />
                        ) : (
                          <CrystalSlotIcon iconName="error" className="text-[17px] mt-0.5" />
                        )}
                        <span>{supportFeedback.text}</span>
                      </div>
                    )}

                    {/* User Ticket Switcher Pills when multiple tickets exist */}
                    {tickets.length > 0 && !showNewTicketCard && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between px-1">
                          <span className="text-[11px] font-bold text-[#554245] dark:text-[#DBC0C3]">
                            {isAr
                              ? `تذاكر الدعم المباشر (${formatNumber(tickets.length, lang)})`
                              : `Your Support Tickets (${tickets.length})`}
                          </span>
                          <span className="text-[11px] font-semibold text-[#276866] dark:text-[#93D2CF]">
                            {isAr ? 'ردود المشرف تظهر فوراً هنا' : 'Admin replies appear here live'}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                          {tickets.map((tkt) => {
                            const statusMeta = getTicketStatusMeta(tkt.status, lang);
                            const selected = tkt.id === selectedTicket?.id;
                            const hasAdminReply = tkt.lastSenderRole === 'admin' || tkt.status === 'answered';
                            return (
                              <button
                                key={tkt.id}
                                type="button"
                                onClick={() => {
                                  setSelectedTicketId(tkt.id);
                                  setSupportFeedback(null);
                                }}
                                className={`shrink-0 max-w-[235px] rounded-2xl px-3.5 py-2 border text-start transition-all flex items-center gap-2.5 ${
                                  selected
                                    ? 'bg-[#6C1530] dark:bg-[#FFB2BF] border-[#6C1530] dark:border-[#FFB2BF] text-white dark:text-[#620C29] shadow-xs'
                                    : 'bg-white/86 dark:bg-[#1C1B1C]/90 border-[#DBC0C3]/50 dark:border-white/12 text-[#1C1B1C] dark:text-[#E6E1E2] hover:border-[#6C1530]/45'
                                }`}
                              >
                                <TicketCategoryIcon
                                  category={tkt.category}
                                  className={`text-[17px] ${
                                    selected
                                      ? 'text-[#AEEEEB] dark:text-[#620C29]'
                                      : 'text-[#6C1530] dark:text-[#FFB2BF]'
                                  }`}
                                />
                                <div className="min-w-0 flex-1">
                                  <p className="text-xs font-bold truncate">{tkt.title}</p>
                                  <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                                    {tkt.ticketNumber && (
                                      <span
                                        dir="ltr"
                                        className={`font-mono text-[10px] font-extrabold ${
                                          selected
                                            ? 'text-[#AEEEEB] dark:text-[#620C29]'
                                            : 'text-[#6C1530] dark:text-[#FFB2BF]'
                                        }`}
                                      >
                                        #{tkt.ticketNumber}
                                      </span>
                                    )}
                                    <span
                                      className={`text-[10px] font-bold ${
                                        selected
                                          ? 'text-[#FFA8B9] dark:text-[#620C29]/80'
                                          : 'text-[#554245] dark:text-[#DBC0C3]'
                                      }`}
                                    >
                                      {statusMeta.label}
                                    </span>
                                    {hasAdminReply && (
                                      <span
                                        aria-label={isAr ? 'يوجد رد من المشرف' : 'Has admin reply'}
                                        className="w-2 h-2 rounded-full bg-[#83D38F] shrink-0"
                                      />
                                    )}
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* New Support Ticket Card */}
                    {(showNewTicketCard || tickets.length === 0) && (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void handleCreateSupportTicket();
                        }}
                        className="rounded-3xl crystal-card border border-white/95 dark:border-white/12 p-4 sm:p-5 space-y-4 shadow-[0_14px_34px_rgba(108,21,48,0.1)]"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#DBC0C3]/35 dark:border-white/10">
                          <div className="flex items-center gap-2.5">
                            <span className="w-9 h-9 rounded-2xl bg-[#AEEEEB]/75 dark:bg-[#00504E]/65 text-[#276866] dark:text-[#93D2CF] flex items-center justify-center shrink-0">
                              <CrystalSlotIcon iconKey="support" className="text-[18px]" />
                            </span>
                            <div>
                              <h3 className="text-sm font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                                {isAr ? 'فتح تذكرة دعم جديدة' : 'Open New Support Ticket'}
                              </h3>
                              <p className="text-[11px] text-[#554245] dark:text-[#DBC0C3]">
                                {isAr
                                  ? 'تصل مباشرة إلى لوحة المشرف ويصلك الرد في هذه النافذة مجاناً'
                                  : 'Sent straight to Admin — replies appear directly in this window free'}
                              </p>
                            </div>
                          </div>
                          <span className="px-3 py-1 rounded-full bg-[#AEEEEB]/70 dark:bg-[#00504E]/60 text-[#2E6E6C] dark:text-[#93D2CF] text-[11px] font-bold">
                            {isAr ? 'مجاناً • ٠ نقاط' : 'Free • 0 pts'}
                          </span>
                        </div>

                        {/* Topic Pills */}
                        <div className="space-y-2">
                          <p className="text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                            {isAr ? '١. اختر موضوع الطلب' : '1. Choose Topic'}
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {TICKET_CATEGORIES.map((c) => {
                              const selected = supportCategory === c.id;
                              return (
                                <button
                                  key={c.id}
                                  type="button"
                                  onClick={() => setSupportCategory(c.id)}
                                  aria-pressed={selected}
                                  className={`min-h-[38px] px-3.5 rounded-full border text-xs font-bold inline-flex items-center gap-1.5 transition-all ${
                                    selected
                                      ? 'bg-[#6C1530] dark:bg-[#FFB2BF] border-[#6C1530] dark:border-[#FFB2BF] text-white dark:text-[#620C29] shadow-xs'
                                      : 'bg-white/90 dark:bg-[#201F20] border-[#DBC0C3]/55 dark:border-white/12 text-[#554245] dark:text-[#DBC0C3] hover:border-[#6C1530]/45'
                                  }`}
                                >
                                  <TicketCategoryIcon category={c.id} className="text-[15px]" />
                                  <span>{isAr ? c.labelAr : c.labelEn}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Title Input */}
                        <label className="block space-y-1.5 text-xs">
                          <span className="font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                            {isAr ? '٢. عنوان الطلب' : '2. Ticket Subject'}
                          </span>
                          <input
                            type="text"
                            maxLength={160}
                            value={supportTitle}
                            onChange={(e) => setSupportTitle(e.target.value)}
                            placeholder={
                              isAr
                                ? 'مثال: عدم عمل تنبيه الفجر أو استفسار عن حسابي (يُنشأ تلقائياً إن تُرك فارغاً)'
                                : 'e.g., Fajr alert not triggering (auto-filled if left blank)'
                            }
                            className="w-full min-h-[44px] px-4 rounded-2xl bg-white/90 dark:bg-[#201F20] border border-[#DBC0C3]/55 dark:border-white/12 text-xs sm:text-sm text-[#1C1B1C] dark:text-[#E6E1E2] focus:outline-none focus:border-[#6C1530] dark:focus:border-[#FFB2BF]"
                          />
                        </label>

                        {/* Description + Completeness Bar */}
                        <div className="space-y-2 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <label
                              htmlFor="modal-support-desc"
                              className="font-bold text-[#1C1B1C] dark:text-[#E6E1E2]"
                            >
                              {isAr
                                ? '٣. تفاصيل الطلب (٥٠ حرفاً على الأقل) *'
                                : '3. Details (50+ characters) *'}
                            </label>
                            <span
                              className={`font-bold tabular-nums ${
                                supportCharCount >= 50
                                  ? 'text-[#276866] dark:text-[#93D2CF]'
                                  : 'text-[#6C1530] dark:text-[#FFB2BF]'
                              }`}
                            >
                              {isAr
                                ? `${formatNumber(supportCharCount, lang)} / ٥٠ حرف${
                                    supportCharCount >= 50
                                      ? ' · جاهز'
                                      : ` (متبقي ${formatNumber(supportCharsLeft, lang)})`
                                  }`
                                : `${supportCharCount} / 50 chars${
                                    supportCharCount >= 50 ? ' · Ready' : ` (${supportCharsLeft} left)`
                                  }`}
                            </span>
                          </div>

                          <progress
                            value={Math.min(50, supportCharCount)}
                            max={50}
                            aria-hidden="true"
                            className="crystal-download-progress w-full h-1.5 rounded-full overflow-hidden block"
                          />

                          {!supportDescription.trim() && (
                            <div className="flex flex-wrap items-center gap-3 pt-0.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setSupportDescription(
                                    isAr
                                      ? SUPPORT_STARTER_SNIPPETS[supportCategory].ar
                                      : SUPPORT_STARTER_SNIPPETS[supportCategory].en
                                  )
                                }
                                className="text-[11px] font-bold text-[#276866] dark:text-[#93D2CF] underline hover:opacity-80"
                              >
                                {isAr ? 'إدراج صياغة مساعدة' : 'Insert starter template'}
                              </button>
                              {lastUserQuestion && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSupportDescription(lastUserQuestion);
                                    if (!supportTitle.trim()) {
                                      setSupportTitle(
                                        deriveTicketTitle(lastUserQuestion, supportCategory, lang)
                                      );
                                    }
                                  }}
                                  className="text-[11px] font-bold text-[#6C1530] dark:text-[#FFB2BF] underline hover:opacity-80"
                                >
                                  {isAr
                                    ? 'نسخ آخر رسالة من المحادثة'
                                    : 'Use my last chat question'}
                                </button>
                              )}
                            </div>
                          )}

                          <textarea
                            id="modal-support-desc"
                            rows={4}
                            maxLength={5000}
                            value={supportDescription}
                            onChange={(e) => setSupportDescription(e.target.value)}
                            placeholder={
                              isAr
                                ? 'اشرح تفاصيل المشكلة أو الاقتراح بوضوح ليتواصل معك المشرف هنا (٥٠ حرفاً على الأقل)...'
                                : 'Describe your issue or suggestion clearly for our admin team (50+ characters)...'
                            }
                            className={`w-full p-3.5 rounded-2xl bg-white/90 dark:bg-[#201F20] border border-[#DBC0C3]/55 dark:border-white/12 text-xs sm:text-sm text-[#1C1B1C] dark:text-[#E6E1E2] leading-relaxed focus:outline-none focus:border-[#6C1530] dark:focus:border-[#FFB2BF] ${aiFontClass}`}
                          />
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                          {tickets.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setShowNewTicketCard(false)}
                              className="min-h-[42px] px-4 rounded-full border border-[#DBC0C3]/65 dark:border-white/15 bg-white/85 dark:bg-[#201F20] text-[#1C1B1C] dark:text-[#E6E1E2] text-xs font-bold hover:bg-[#F7F2F3] dark:hover:bg-white/10 transition-colors"
                            >
                              {isAr ? 'إلغاء' : 'Cancel'}
                            </button>
                          )}
                          <button
                            type="submit"
                            disabled={submittingSupport || supportCharCount < 50}
                            className="min-h-[42px] px-5 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] text-xs sm:text-sm font-bold flex items-center gap-2 hover:brightness-105 disabled:opacity-50 shadow-sm transition-all"
                          >
                            {submittingSupport ? (
                              <CrystalSlotIcon iconName="progress_activity" className="text-[17px] animate-spin" />
                            ) : (
                              <CrystalSlotIcon iconName="send" className="text-[17px]" />
                            )}
                            <span>
                              {isAr ? 'إرسال الطلب للإدارة (مجاناً)' : 'Submit Ticket (Free)'}
                            </span>
                          </button>
                        </div>
                      </form>
                    )}

                    {/* Selected Ticket Live Thread + Highlighted Admin Replies */}
                    {!showNewTicketCard && selectedTicket && (
                      <div className="space-y-4">
                        <div className="rounded-3xl crystal-card border border-white/95 dark:border-white/12 p-4 flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-start gap-3 min-w-0">
                            <span className="w-10 h-10 rounded-2xl bg-[#F8DCDF]/80 dark:bg-[#8A2D46]/40 text-[#6C1530] dark:text-[#FFB2BF] flex items-center justify-center shrink-0">
                              <TicketCategoryIcon category={selectedTicket.category} className="text-[18px]" />
                            </span>
                            <div className="min-w-0 space-y-1 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="text-sm font-bold text-[#1C1B1C] dark:text-[#E6E1E2] truncate">
                                  {selectedTicket.title}
                                </h3>
                                {selectedTicket.ticketNumber && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleCopyMessage(
                                        `tktnum_${selectedTicket.id}`,
                                        selectedTicket.ticketNumber || ''
                                      )
                                    }
                                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#F8DCDF]/85 dark:bg-[#8A2D46]/45 border border-[#6C1530]/25 dark:border-[#FFB2BF]/30 font-mono text-[11px] font-extrabold text-[#6C1530] dark:text-[#FFB2BF] hover:opacity-85"
                                    title={isAr ? 'نسخ رقم التذكرة' : 'Copy ticket number'}
                                  >
                                    <span dir="ltr">#{selectedTicket.ticketNumber}</span>
                                    {copiedId === `tktnum_${selectedTicket.id}` ? (
                                      <CrystalSlotIcon iconName="check" className="text-[14px]" />
                                    ) : (
                                      <CrystalSlotIcon iconName="content_copy" className="text-[14px]" />
                                    )}
                                  </button>
                                )}
                                <span
                                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                                    getTicketStatusMeta(selectedTicket.status, lang).className
                                  }`}
                                >
                                  {getTicketStatusMeta(selectedTicket.status, lang).label}
                                </span>
                              </div>
                              <p className="text-[11px] text-[#554245] dark:text-[#DBC0C3] flex items-center gap-1.5 tabular-nums">
                                <span>{getTicketCategoryLabel(selectedTicket.category, lang)}</span>
                                <span aria-hidden="true">·</span>
                                <CrystalSlotIcon iconName="schedule" className="text-[14px]" />
                                <span>
                                  {new Date(selectedTicket.createdAt).toLocaleDateString(
                                    isAr ? 'ar-SA' : 'en-US'
                                  )}
                                </span>
                              </p>
                            </div>
                          </div>
                        </div>

                        {/* Two-Way Messages Thread */}
                        <div className="space-y-3.5">
                          {(ticketMessages.length > 0
                            ? ticketMessages
                            : [
                                {
                                  id: `${selectedTicket.id}_initial`,
                                  ticketId: selectedTicket.id,
                                  ticketOwnerUid: selectedTicket.uid,
                                  senderUid: selectedTicket.uid,
                                  senderName: selectedTicket.userName,
                                  senderRole: 'user' as const,
                                  text: selectedTicket.description,
                                  createdAt: selectedTicket.createdAt,
                                },
                              ]
                          ).map((msg) => {
                            const isMine = msg.senderRole === 'user';
                            const timeLabel = formatMessageTime(msg.createdAt, lang);
                            const isCopied = copiedId === msg.id;

                            if (isMine) {
                              return (
                                <div key={msg.id} className="flex flex-col items-end gap-1">
                                  <div
                                    className={`max-w-[85%] rounded-2xl rounded-ee-sm px-4 py-3 whitespace-pre-wrap bg-gradient-to-br from-[#6C1530] to-[#8A2D46] text-white shadow-sm ${aiFontClass} ${aiTextSizeClass}`}
                                  >
                                    {msg.text}
                                  </div>
                                  <span className="text-[10px] font-semibold text-[#554245] dark:text-[#DBC0C3] px-1 tabular-nums">
                                    {cleanUserName || msg.senderName}
                                    {timeLabel ? ` · ${timeLabel}` : ''}
                                  </span>
                                </div>
                              );
                            }

                            return (
                              <div key={msg.id} className="flex items-start gap-2.5">
                                <div className="w-8 h-8 rounded-xl bg-[#276866] dark:bg-[#93D2CF] text-white dark:text-[#003736] flex items-center justify-center shrink-0 shadow-xs">
                                  <CrystalSlotIcon iconName="verified_user" filled className="text-[17px]" />
                                </div>
                                <div className="flex-1 min-w-0 flex flex-col items-start gap-1">
                                  <div
                                    className={`w-full max-w-[95%] rounded-2xl rounded-ss-sm px-4 sm:px-5 py-3.5 bg-gradient-to-br from-[#AEEEEB]/55 via-white/95 to-white/92 dark:from-[#00504E]/55 dark:via-[#1C1B1C]/95 dark:to-[#1C1B1C]/92 backdrop-blur-xl border border-[#276866]/25 dark:border-[#93D2CF]/30 text-[#1C1B1C] dark:text-[#E6E1E2] shadow-[0_10px_28px_rgba(39,104,102,0.12)] ${aiFontClass} ${aiTextSizeClass}`}
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-2 border-b border-[#276866]/15 dark:border-[#93D2CF]/20">
                                      <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-[#276866] dark:text-[#93D2CF]">
                                        <CrystalSlotIcon iconName="verified_user" filled className="text-[15px]" />
                                        <span>
                                          {isAr
                                            ? `رد المشرف • ${msg.senderName || 'إدارة نور'}`
                                            : `Admin Reply • ${msg.senderName || 'Nour Admin'}`}
                                        </span>
                                      </span>
                                      {timeLabel && (
                                        <span className="text-[10px] font-semibold text-[#554245] dark:text-[#DBC0C3] tabular-nums">
                                          {timeLabel}
                                        </span>
                                      )}
                                    </div>

                                    <p className="whitespace-pre-wrap leading-relaxed">{msg.text}</p>

                                    <div className="mt-2.5 pt-2 border-t border-[#276866]/12 dark:border-white/10 flex items-center justify-end">
                                      <button
                                        type="button"
                                        onClick={() => void handleCopyMessage(msg.id, msg.text)}
                                        className="inline-flex items-center gap-1 text-[11px] font-bold text-[#276866] dark:text-[#93D2CF] hover:opacity-80 transition-opacity"
                                      >
                                        {isCopied ? (
                                          <>
                                            <CrystalSlotIcon iconName="check" className="text-[15px]" />
                                            <span>{isAr ? 'تم النسخ' : 'Copied'}</span>
                                          </>
                                        ) : (
                                          <>
                                            <CrystalSlotIcon iconName="content_copy" className="text-[15px]" />
                                            <span>{isAr ? 'نسخ الرد' : 'Copy'}</span>
                                          </>
                                        )}
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            );
                          })}

                          {selectedTicket.status === 'open' &&
                            !ticketMessages.some((m) => m.senderRole === 'admin') && (
                              <div className="rounded-2xl bg-[#F7F2F3]/90 dark:bg-[#201F20]/90 border border-[#DBC0C3]/40 dark:border-white/10 px-4 py-3 text-xs text-[#554245] dark:text-[#DBC0C3] flex items-center gap-2.5">
                                <CrystalSlotIcon iconName="schedule" className="text-[17px] text-[#6C1530] dark:text-[#FFB2BF]" />
                                <span>
                                  {isAr
                                    ? 'تذكرتك مفتوحة الآن لدى الإدارة — سيظهر رد المشرف هنا فور كتابته.'
                                    : 'Your ticket is open — the admin reply will appear right here as soon as posted.'}
                                </span>
                              </div>
                            )}

                          {selectedTicket.status === 'closed' && (
                            <div className="rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/45 dark:border-white/12 px-4 py-3 text-xs text-[#554245] dark:text-[#DBC0C3] flex flex-wrap items-center justify-between gap-2 font-semibold">
                              <span className="flex items-center gap-2">
                                <CrystalSlotIcon iconName="lock" className="text-[17px] text-[#6C1530] dark:text-[#FFB2BF]" />
                                <span>
                                  {isAr
                                    ? 'تم إغلاق هذه التذكرة من قبل المشرف.'
                                    : 'This ticket was closed by an admin.'}
                                </span>
                              </span>
                              <button
                                type="button"
                                onClick={() => setShowNewTicketCard(true)}
                                className="min-h-[34px] px-3.5 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] text-xs font-bold"
                              >
                                {isAr ? 'فتح تذكرة جديدة' : 'Open New Ticket'}
                              </button>
                            </div>
                          )}

                          <div ref={ticketEndRef} />
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            ) : (
              /* AI Conversation Feed (دليل نور · الأحلام · أسئلة دينية) */
              <div
                id="chat-feed"
                className="relative z-10 flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-4"
              >
                {messages.length === 0 && (
                  <div className="space-y-5 py-1">
                    {/* Crystal Sanctuary Intro Card */}
                    <div className="rounded-3xl crystal-card border border-white/95 dark:border-white/12 p-5 flex flex-col sm:flex-row items-center sm:items-start gap-4 text-center sm:text-start shadow-[0_16px_40px_-10px_rgba(108,21,48,0.1)]">
                      <AssistantAvatar
                        size="lg"
                        customSrc={assistantSlot.src}
                        hideEmblem={assistantSlot.hidden}
                        altText={isAr ? 'شعار رفيق نور' : 'Nour Companion Emblem'}
                      />
                      <div className={`space-y-1.5 min-w-0 ${aiFontClass}`}>
                        <h3 className="text-base sm:text-lg font-bold text-[#6C1530] dark:text-[#FFB2BF]">
                          {isAr
                            ? cleanUserName
                              ? `مرحباً ${cleanUserName} في رفيق نور`
                              : 'مرحباً بك في رفيق نور الذكي'
                            : cleanUserName
                            ? `Welcome ${cleanUserName} to Nour Companion`
                            : 'Welcome to Nour Smart Companion'}
                        </h3>
                        <p className={`text-[#554245] dark:text-[#DBC0C3] ${aiTextSizeClass}`}>
                          {isAr
                            ? 'تحدث معي عن أي مشكلة في التطبيق وسأفهمها وأحوّلها تلقائياً للمشرف مع رقم تذكرة لمتابعة الرد، أو اسألني عن الأقسام والأحلام والأسئلة الدينية.'
                            : 'Tell me any app issue and I will automatically forward it to Admin with a ticket number, or ask about Nour sections, Dreams & Islamic Q&A.'}
                        </p>
                      </div>
                    </div>

                    {/* Quick Prompt Cards */}
                    <div className="space-y-2.5">
                      <p className="text-xs font-bold text-[#554245] dark:text-[#DBC0C3] px-1">
                        {isAr ? 'ابدأ بسؤال أو اشرح مشكلتك مباشرة:' : 'Try a quick prompt or describe your issue:'}
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {(isAr ? activeModeMeta.promptsAr : activeModeMeta.promptsEn).map((sample) => (
                          <button
                            key={sample}
                            type="button"
                            disabled={sending || !hasEnoughPoints}
                            onClick={() => void handleSubmitAi(sample)}
                            className={`group text-start rounded-2xl crystal-card border border-white/95 dark:border-white/12 hover:border-[#6C1530]/45 dark:hover:border-[#FFB2BF]/45 px-4 py-3 text-[13px] font-medium leading-relaxed transition-all disabled:opacity-50 flex items-start justify-between gap-2.5 shadow-[0_8px_24px_rgba(108,21,48,0.06)] ${aiFontClass}`}
                          >
                            <span className="text-[#1C1B1C] dark:text-[#E6E1E2]">{sample}</span>
                            <CrystalSlotIcon
                              iconName={isAr ? 'arrow_back' : 'arrow_forward'}
                              className={`text-[17px] text-[#276866] dark:text-[#93D2CF] mt-0.5 transition-transform ${
                                isAr ? 'group-hover:-translate-x-0.5' : 'group-hover:translate-x-0.5'
                              }`}
                            />
                          </button>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setSupportFeedback(null);
                          setShowNewTicketCard(tickets.length === 0);
                          setActiveTab('support');
                        }}
                        className="w-full text-start rounded-2xl bg-[#AEEEEB]/80 dark:bg-[#00504E]/80 border border-[#276866]/20 dark:border-[#93D2CF]/20 hover:brightness-95 px-4 py-3 text-xs font-bold text-[#2E6E6C] dark:text-[#93D2CF] flex items-center justify-between gap-2 transition-all"
                      >
                        <span className="flex items-center gap-2.5">
                          <CrystalSlotIcon iconKey="support" className="text-[18px]" />
                          <span>
                            {answeredTickets.length > 0
                              ? isAr
                                ? `عرض رد المشرف وتذاكر الدعم المباشر (${formatNumber(
                                    answeredTickets.length,
                                    lang
                                  )} رد جديد)`
                                : `View Admin Reply & Support Tickets (${answeredTickets.length} answered)`
                              : isAr
                              ? 'متابعة التذاكر وردود المشرف في تبويب الدعم'
                              : 'View Your Tickets & Admin Replies in Support Tab'}
                          </span>
                        </span>
                        <span className="text-[11px] opacity-85 whitespace-nowrap">
                          {tickets.length > 0
                            ? `${formatNumber(tickets.length, lang)} ${isAr ? 'تذكرة' : 'tickets'}`
                            : isAr
                            ? '٠ نقاط'
                            : '0 pts'}
                        </span>
                      </button>
                    </div>
                  </div>
                )}

                {messages.map((msg) => {
                  const timeLabel = formatMessageTime(msg.createdAtIso, lang);
                  if (msg.role === 'user') {
                    return (
                      <div key={msg.id} className="flex flex-col items-end gap-1">
                        <div
                          className={`max-w-[85%] rounded-2xl rounded-ee-sm px-4 py-3 whitespace-pre-wrap bg-gradient-to-br from-[#6C1530] to-[#8A2D46] text-white shadow-sm ${aiFontClass} ${aiTextSizeClass}`}
                        >
                          {msg.text}
                        </div>
                        {timeLabel && (
                          <span className="text-[10px] font-semibold text-[#554245] dark:text-[#DBC0C3] px-1 tabular-nums">
                            {timeLabel}
                          </span>
                        )}
                      </div>
                    );
                  }

                  const parsed = parseAssistantMessage(msg.text);
                  const isCopied = copiedId === msg.id;
                  const msgModeMeta = AI_MODE_OPTIONS.find((m) => m.id === msg.mode) || AI_MODE_OPTIONS[0];

                  return (
                    <div key={msg.id} className="flex items-start gap-2.5">
                      <AssistantAvatar
                        size="sm"
                        customSrc={assistantSlot.src}
                        hideEmblem={assistantSlot.hidden}
                        altText={isAr ? 'مساعد نور' : 'Nour Assistant'}
                      />
                      <div className="flex-1 min-w-0 flex flex-col items-start gap-2">
                        <div
                          className={`max-w-[95%] rounded-2xl rounded-ss-sm px-4 sm:px-5 py-3.5 sm:py-4 bg-white/92 dark:bg-[#1C1B1C]/92 backdrop-blur-xl border border-white/95 dark:border-white/12 text-[#1C1B1C] dark:text-[#E6E1E2] shadow-[0_10px_28px_rgba(108,21,48,0.08)] ${aiFontClass} ${aiTextSizeClass}`}
                        >
                          <div>{renderFormattedAiMessage(parsed.cleanText)}</div>

                          <div className="mt-3 pt-2 border-t border-[#DBC0C3]/35 dark:border-white/10 flex items-center justify-between gap-2">
                            <span className="text-[10px] font-semibold text-[#554245] dark:text-[#DBC0C3] flex items-center gap-1.5">
                              <span>
                                {isAr
                                  ? `رفيق نور • ${msgModeMeta.shortLabelAr}`
                                  : `Nour • ${msgModeMeta.shortLabelEn}`}
                              </span>
                              {timeLabel && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="tabular-nums opacity-80">{timeLabel}</span>
                                </>
                              )}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleCopyMessage(msg.id, parsed.cleanText)}
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#6C1530] dark:text-[#FFB2BF] hover:opacity-80 transition-opacity"
                            >
                              {isCopied ? (
                                <>
                                  <CrystalSlotIcon iconName="check" className="text-[15px]" />
                                  <span>{isAr ? 'تم النسخ' : 'Copied'}</span>
                                </>
                              ) : (
                                <>
                                  <CrystalSlotIcon iconName="content_copy" className="text-[15px]" />
                                  <span>{isAr ? 'نسخ' : 'Copy'}</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>

                        {msg.autoTicket && (
                          <div className="w-full max-w-[95%] rounded-2xl border border-[#276866]/30 dark:border-[#93D2CF]/35 bg-gradient-to-br from-[#AEEEEB]/55 via-white/95 to-white/90 dark:from-[#00504E]/60 dark:via-[#1C1B1C]/95 dark:to-[#1C1B1C]/92 p-3.5 sm:p-4 shadow-sm space-y-2.5">
                            {msg.autoTicket.status === 'creating' && (
                              <div className="flex items-center gap-2 text-xs font-bold text-[#276866] dark:text-[#93D2CF]">
                                <CrystalSlotIcon iconName="progress_activity" className="text-[17px] animate-spin" />
                                <span>
                                  {isAr
                                    ? 'جاري تحويل طلب الدعم تلقائياً إلى المشرف وإصدار رقم التذكرة...'
                                    : 'Automatically forwarding ticket to Admin & generating ticket number...'}
                                </span>
                              </div>
                            )}

                            {msg.autoTicket.status === 'created' && (
                              <>
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#276866] dark:text-[#93D2CF]">
                                    <CrystalSlotIcon iconName="check_circle" filled className="text-[17px]" />
                                    <span>
                                      {isAr
                                        ? 'تم تحويل المشكلة للمشرف تلقائياً'
                                        : 'Automatically Escalated to Admin'}
                                    </span>
                                  </span>
                                  {msg.autoTicket.ticketNumber && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void handleCopyMessage(
                                          `autotkt_${msg.id}`,
                                          msg.autoTicket?.ticketNumber || ''
                                        )
                                      }
                                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] font-mono text-xs font-extrabold shadow-xs hover:brightness-105"
                                    >
                                      <span dir="ltr">#{msg.autoTicket.ticketNumber}</span>
                                      {copiedId === `autotkt_${msg.id}` ? (
                                        <CrystalSlotIcon iconName="check" className="text-[15px]" />
                                      ) : (
                                        <CrystalSlotIcon iconName="content_copy" className="text-[15px]" />
                                      )}
                                    </button>
                                  )}
                                </div>

                                <div className="text-xs text-[#1C1B1C] dark:text-[#E6E1E2] space-y-0.5">
                                  <p className="font-bold truncate">{msg.autoTicket.title}</p>
                                  <p className="text-[11px] text-[#554245] dark:text-[#DBC0C3]">
                                    {getTicketCategoryLabel(msg.autoTicket.category, lang)} ·{' '}
                                    {isAr
                                      ? 'مرتبطة مباشرة بلوحة المشرف وبانتظار الرد'
                                      : 'Linked live with Admin Desk • Open'}
                                  </p>
                                </div>

                                {msg.autoTicket.ticketId && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSupportFeedback(null);
                                      setShowNewTicketCard(false);
                                      setSelectedTicketId(msg.autoTicket?.ticketId || null);
                                      setActiveTab('support');
                                    }}
                                    className="min-h-[38px] px-4 rounded-full bg-[#276866] dark:bg-[#93D2CF] text-white dark:text-[#003736] text-xs font-bold inline-flex items-center gap-1.5 hover:brightness-105 transition-all"
                                  >
                                    <CrystalSlotIcon iconName="verified_user" filled className="text-[15px]" />
                                    <span>
                                      {isAr
                                        ? 'فتح التذكرة ومتابعة رد المشرف'
                                        : 'Open Ticket & View Admin Reply'}
                                    </span>
                                  </button>
                                )}
                              </>
                            )}

                            {msg.autoTicket.status === 'failed' && (
                              <div className="space-y-2">
                                <p className="text-xs font-semibold text-[#93000A] dark:text-[#FFB4AB]">
                                  {msg.autoTicket.error ||
                                    (isAr
                                      ? 'تعذر التحويل التلقائي الآن — يمكنك إرسالها يدوياً مجاناً.'
                                      : 'Auto-escalation failed — please submit manually.')}
                                </p>
                                <button
                                  type="button"
                                  onClick={() => switchToSupportComposer(true)}
                                  className="min-h-[36px] px-3.5 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] text-xs font-bold inline-flex items-center gap-1.5"
                                >
                                  <CrystalSlotIcon iconKey="support" className="text-[15px]" />
                                  <span>{isAr ? 'فتح تبويب الدعم يدوياً' : 'Open Support Tab'}</span>
                                </button>
                              </div>
                            )}
                          </div>
                        )}

                        {(parsed.showSupportAction || parsed.navPaths.length > 0) && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {parsed.showSupportAction && !msg.autoTicket && (
                              <button
                                type="button"
                                onClick={() => switchToSupportComposer(true)}
                                className="min-h-[38px] px-3.5 rounded-full bg-[#276866] dark:bg-[#93D2CF] text-white dark:text-[#003736] text-xs font-bold flex items-center gap-1.5 hover:brightness-105 shadow-xs whitespace-nowrap"
                              >
                                <CrystalSlotIcon iconKey="support" className="text-[15px]" />
                                <span>
                                  {isAr
                                    ? 'متابعة طلب الدعم (مجاناً)'
                                    : 'Continue Support Ticket (Free)'}
                                </span>
                              </button>
                            )}
                            {parsed.navPaths.map((navPath) => {
                              const labelMeta = NAV_ROUTE_LABELS[navPath];
                              const label = labelMeta
                                ? isAr
                                  ? labelMeta.ar
                                  : labelMeta.en
                                : navPath;
                              return (
                                <button
                                  key={navPath}
                                  type="button"
                                  onClick={() => handleRouteClick(navPath)}
                                  className="min-h-[38px] px-3.5 rounded-full border border-[#276866]/20 dark:border-[#93D2CF]/20 bg-[#AEEEEB]/75 dark:bg-[#00504E]/80 text-[#2E6E6C] dark:text-[#93D2CF] text-xs font-bold flex items-center gap-1.5 hover:brightness-95 whitespace-nowrap"
                                >
                                  <CrystalSlotIcon iconName="open_in_new" className="text-[14px]" />
                                  <span>{label}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}

                {sending && (
                  <div className="flex items-start gap-2.5">
                    <AssistantAvatar
                      size="sm"
                      customSrc={assistantSlot.src}
                      hideEmblem={assistantSlot.hidden}
                      altText={isAr ? 'مساعد نور' : 'Nour Assistant'}
                    />
                    <div className="rounded-2xl rounded-ss-sm px-4 py-3 bg-white/88 dark:bg-[#1C1B1C]/90 backdrop-blur-xl border border-white/90 dark:border-white/12 text-xs flex items-center gap-2.5 text-[#6C1530] dark:text-[#FFB2BF] shadow-xs">
                      <CrystalSlotIcon iconName="progress_activity" className="text-[17px] animate-spin" />
                      <span className="font-semibold">
                        {isAr ? 'يصيغ رفيق نور الإجابة...' : 'Nour Companion is composing a reply...'}
                      </span>
                    </div>
                  </div>
                )}

                {errorMsg && (
                  <div className="rounded-2xl border border-[#BA1A1A]/35 bg-[#FFDAD6]/65 dark:bg-[#93000A]/30 px-3.5 py-2.5 text-xs text-[#93000A] dark:text-[#FFB4AB] flex items-start gap-2">
                    <CrystalSlotIcon iconName="error" className="text-[17px] mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <div ref={chatEndRef} />
              </div>
            )}

            {/* Unified Crystal Floating Pill Bottom Composer */}
            {(activeTab !== 'support' || showSupportComposer) && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (activeTab === 'support') {
                    if (selectedTicket && !showNewTicketCard) {
                      void handleSendTicketFollowUp(supportComposerText);
                    } else {
                      void handleCreateSupportTicket(supportComposerText || supportDescription);
                    }
                  } else {
                    void handleSubmitAi();
                  }
                }}
                className="relative z-10 p-3 sm:p-4 bg-white/84 dark:bg-[#1C1B1C]/88 backdrop-blur-2xl border-t border-[#DBC0C3]/40 dark:border-white/10 shrink-0"
              >
                <div className="flex items-end gap-2 bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/55 dark:border-white/12 rounded-[26px] p-1.5 ps-3">
                  <textarea
                    rows={1}
                    maxLength={activeTab === 'support' ? 3000 : 1200}
                    value={activeTab === 'support' ? supportComposerText : input}
                    onChange={(e) => {
                      if (activeTab === 'support') {
                        setSupportComposerText(e.target.value);
                      } else {
                        setInput(e.target.value);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                        e.preventDefault();
                        if (activeTab === 'support') {
                          if (selectedTicket && !showNewTicketCard) {
                            void handleSendTicketFollowUp(supportComposerText);
                          } else {
                            void handleCreateSupportTicket(
                              supportComposerText || supportDescription
                            );
                          }
                        } else {
                          void handleSubmitAi();
                        }
                      }
                    }}
                    disabled={
                      activeTab === 'support'
                        ? submittingSupport || sendingTicketReply
                        : sending || !hasEnoughPoints
                    }
                    placeholder={
                      activeTab === 'support'
                        ? selectedTicket && !showNewTicketCard
                          ? isAr
                            ? 'أضف رداً أو متابعة للتذكرة...'
                            : 'Add a reply or follow-up to this ticket...'
                          : isAr
                          ? 'اكتب مشكلتك أو طلبك مباشرة (٥٠ حرفاً فأكثر)...'
                          : 'Describe your issue or request (50+ chars)...'
                        : hasEnoughPoints
                        ? isAr
                          ? 'اكتب سؤالك هنا (Enter للإرسال، Shift+Enter لسطر جديد)...'
                          : 'Ask Nour Companion (Enter to send, Shift+Enter for newline)...'
                        : isAr
                        ? `نفد الرصيد — ${cooldownLabel} (يتجدد لـ ١٠ نقاط)`
                        : `Points exhausted — ${cooldownLabel} (resets to 10 pts)`
                    }
                    className={`flex-1 py-2 bg-transparent text-xs sm:text-sm text-[#1C1B1C] dark:text-[#E6E1E2] placeholder:text-[#887275] focus:outline-none resize-none disabled:opacity-60 min-h-[40px] max-h-28 ${aiFontClass}`}
                  />
                  <button
                    type="submit"
                    disabled={
                      activeTab === 'support'
                        ? submittingSupport ||
                          sendingTicketReply ||
                          (selectedTicket && !showNewTicketCard
                            ? !supportComposerText.trim()
                            : !supportComposerText.trim() && supportCharCount < 50)
                        : sending || !hasEnoughPoints || input.trim().length < 2
                    }
                    aria-label={isAr ? 'إرسال' : 'Send'}
                    className={`min-h-[42px] px-4 sm:px-5 rounded-full text-xs font-bold flex items-center gap-1.5 hover:brightness-105 disabled:opacity-50 shrink-0 shadow-xs whitespace-nowrap transition-all ${
                      activeTab === 'support'
                        ? 'bg-[#276866] dark:bg-[#93D2CF] text-white dark:text-[#003736]'
                        : 'bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29]'
                    }`}
                  >
                    {sending || submittingSupport || sendingTicketReply ? (
                      <CrystalSlotIcon iconName="progress_activity" className="text-[17px] animate-spin" />
                    ) : (
                      <CrystalSlotIcon iconName="send" className="text-[17px]" />
                    )}
                    <span>
                      {activeTab === 'support'
                        ? isAr
                          ? 'إرسال (مجاناً)'
                          : 'Send (Free)'
                        : isAr
                        ? 'إرسال (-٢)'
                        : 'Send (-2)'}
                    </span>
                  </button>
                </div>
              </form>
            )}
          </>
        )}
      </div>
    </div>
  );
};
