import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookHeart,
  Check,
  CheckCircle2,
  Coins,
  Copy,
  ExternalLink,
  LifeBuoy,
  Loader2,
  Lock,
  MoonStar,
  Send,
  Sparkles,
  Trash2,
  Type,
  UserPlus,
  X,
} from 'lucide-react';
import {
  AiAssistantMode,
  AiConfig,
  AiFontFamily,
  AiFontScale,
  AiQuotaStatus,
  Language,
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
  createSupportTicket,
  DEFAULT_AI_CONFIG,
  getAiFontClass,
  getAiTextSizeClass,
  mapFirebaseAuthError,
  signInGoogle,
} from '../services/firebase';
import { formatNumber } from '../i18n/translations';
import { GoogleBrandIcon } from './GoogleBrandIcon';
import { TICKET_CATEGORIES, TicketCategoryIcon } from './SupportTicketsPanel';
import assistantEmblemUrl from '../assets/images/crystal_assistant_icon_1796505104077.jpg';
import crystalBackdropUrl from '../assets/images/crystal_player_backdrop_1796480054499.jpg';

interface NourAiAssistantModalProps {
  open: boolean;
  lang: Language;
  isGuest: boolean;
  userName?: string;
  aiConfig?: AiConfig;
  onClose: () => void;
  onOpenAuth?: (mode: 'login' | 'signup') => void;
  onNavigateRoute?: (path: string) => void;
  onOpenSupportTab?: () => void;
}

interface ChatMessage extends AiChatTurn {
  id: string;
  mode: AiAssistantMode;
}

const DEFAULT_QUOTA: AiQuotaStatus = {
  dailyLimit: 10,
  costPerRequest: 2,
  cooldownHours: 17,
  pointsUsed: 0,
  pointsRemaining: 10,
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

const MODE_OPTIONS: {
  id: AiAssistantMode;
  labelAr: string;
  labelEn: string;
  Icon: typeof Sparkles;
  hintAr: string;
  hintEn: string;
  promptsAr: string[];
  promptsEn: string[];
}[] = [
  {
    id: 'general',
    labelAr: 'دليل نور والحلول',
    labelEn: 'Nour & Support',
    Icon: Sparkles,
    hintAr: 'دليل تطبيق نور، روابط الموقع، حل المشكلات التقنية، وتنظيم الختمة والعبادة.',
    hintEn: 'Full Nour guide, website links, troubleshooting, support requests & worship companion.',
    promptsAr: [
      'أعطني جميع روابط أقسام موقع نور وماذا يقدم كل قسم',
      'أواجه مشكلة في الصوت أو مواقيت الصلاة وأريد الحل أو تقديم طلب دعم',
    ],
    promptsEn: [
      'Share all Nour website section links and what each section offers',
      'I have a problem with audio or prayer times and need help or support',
    ],
  },
  {
    id: 'dream',
    labelAr: 'تفسير الأحلام',
    labelEn: 'Dream Guide',
    Icon: MoonStar,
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
    labelAr: 'أسئلة دينية',
    labelEn: 'Religious Q&A',
    Icon: BookHeart,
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

function formatCooldownRemaining(resetAtIso: string, nowMs: number, lang: Language): string {
  if (!resetAtIso) {
    return lang === 'ar' ? 'الحد الأقصى ١٠ نقاط' : 'Max cap: 10 pts';
  }
  const targetMs = Date.parse(resetAtIso);
  if (!Number.isFinite(targetMs) || targetMs <= nowMs) {
    return lang === 'ar' ? 'يتجدد بعد ١٧ ساعة من الاستهلاك' : 'Resets 17h after use';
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

function parseAssistantMessage(rawText: string): {
  cleanText: string;
  showSupportAction: boolean;
  navPaths: string[];
} {
  let showSupportAction = false;
  const navSet = new Set<string>();

  const cleanText = rawText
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
  };
}

const AssistantAvatar: React.FC<{
  size?: 'sm' | 'md' | 'lg';
  isSupport?: boolean;
  altText: string;
}> = ({ size = 'md', isSupport = false, altText }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const sizeClass =
    size === 'lg' ? 'w-16 h-16 rounded-2xl' : size === 'sm' ? 'w-8 h-8 rounded-xl' : 'w-11 h-11 rounded-2xl';
  const iconClass = size === 'lg' ? 'w-7 h-7' : size === 'sm' ? 'w-4 h-4' : 'w-5 h-5';

  if (isSupport) {
    return (
      <div
        className={`${sizeClass} bg-white/15 border border-white/30 flex items-center justify-center shrink-0 shadow-xs`}
      >
        <LifeBuoy className={`${iconClass} text-[#AEEEEB]`} />
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} bg-[#6C1530] border border-[#FFA8B9]/65 flex items-center justify-center shrink-0 overflow-hidden shadow-xs`}
    >
      {!imgFailed ? (
        <img
          src={assistantEmblemUrl}
          alt={altText}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <Sparkles className={`${iconClass} text-[#FFA8B9]`} />
      )}
    </div>
  );
};

export const NourAiAssistantModal: React.FC<NourAiAssistantModalProps> = ({
  open,
  lang,
  isGuest,
  userName,
  aiConfig = DEFAULT_AI_CONFIG,
  onClose,
  onOpenAuth,
  onNavigateRoute,
  onOpenSupportTab,
}) => {
  const [viewMode, setViewMode] = useState<'chat' | 'support'>('chat');
  const [mode, setMode] = useState<AiAssistantMode>('general');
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
  const listEndRef = useRef<HTMLDivElement | null>(null);

  // Inline Quick Support Ticket Form (0 AI point cost)
  const [supportCategory, setSupportCategory] = useState<SupportTicketCategory>('technical');
  const [supportTitle, setSupportTitle] = useState('');
  const [supportDescription, setSupportDescription] = useState('');
  const [submittingSupport, setSubmittingSupport] = useState(false);
  const [supportFeedback, setSupportFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  const supportCharCount = useMemo(() => supportDescription.trim().length, [supportDescription]);
  const supportCharsLeft = Math.max(0, 50 - supportCharCount);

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
    if (viewMode === 'chat') {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, sending, viewMode]);

  if (!open) return null;

  const isAr = lang === 'ar';
  const activeModeMeta = MODE_OPTIONS.find((m) => m.id === mode) || MODE_OPTIONS[0];
  const hasEnoughPoints = quota.pointsRemaining >= quota.costPerRequest;
  const cooldownLabel = formatCooldownRemaining(quota.resetAtIso, nowTickMs, lang);
  const cleanUserName = userName && userName !== 'ضيف نور' && userName !== 'Nour Guest' ? userName.trim() : '';
  const effectiveFontFamily = fontFamilyOverride ?? aiConfig?.fontFamily ?? DEFAULT_AI_CONFIG.fontFamily;
  const effectiveFontScale = fontScaleOverride ?? aiConfig?.fontScale ?? DEFAULT_AI_CONFIG.fontScale;
  const aiFontClass = getAiFontClass(effectiveFontFamily);
  const aiTextSizeClass = getAiTextSizeClass(effectiveFontScale);

  const handleSubmit = async (overrideQuestion?: string) => {
    const q = (overrideQuestion ?? input).trim();
    if (!q || sending) return;
    if (!hasEnoughPoints) {
      setErrorMsg(
        isAr
          ? 'نفد رصيدك (١٠ نقاط كحد أقصى). لا يتجدد الرصيد بتسجيل الدخول، ويتجدد تلقائياً إلى ١٠ نقاط بعد مرور ١٧ ساعة من آخر استهلاك.'
          : 'Your 10-point balance is exhausted. Points never reset on re-login and reset strictly 17 hours after last consumption.'
      );
      return;
    }

    setErrorMsg(null);
    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: q,
      mode,
    };
    setMessages((prev) => [...prev, userMsg]);
    if (!overrideQuestion) setInput('');
    setSending(true);

    try {
      const history: AiChatTurn[] = messages.slice(-4).map((m) => ({
        role: m.role,
        text: m.text,
      }));
      const res = await askNourAssistant({
        question: q,
        mode,
        lang,
        history,
      });
      setQuota(normalizeQuotaStatus(res.quota));
      setNowTickMs(Date.now());
      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          text: res.answer,
          mode,
        },
      ]);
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

  const handleSubmitSupportFromAssistant = async (e: React.FormEvent) => {
    e.preventDefault();
    setSupportFeedback(null);
    if (supportTitle.trim().length < 3) {
      setSupportFeedback({
        type: 'err',
        text: isAr
          ? 'يرجى كتابة عنوان واضح للطلب (٣ أحرف على الأقل).'
          : 'Please enter a clear title (at least 3 characters).',
      });
      return;
    }
    if (supportCharCount < 50) {
      setSupportFeedback({
        type: 'err',
        text: isAr
          ? `وصف المشكلة يجب ألا يقل عن ٥٠ حرفاً (المتبقي: ${formatNumber(supportCharsLeft, lang)} حرف).`
          : `Description must be at least 50 characters (${supportCharsLeft} left).`,
      });
      return;
    }

    setSubmittingSupport(true);
    try {
      await createSupportTicket({
        category: supportCategory,
        title: supportTitle,
        description: supportDescription,
        userName,
      });
      setSupportTitle('');
      setSupportDescription('');
      setSupportFeedback({
        type: 'ok',
        text: isAr
          ? 'تم إرسال طلب الدعم المباشر للمشرف بنجاح! يمكنك متابعة الردود مباشرة من قسم الدعم.'
          : 'Support ticket submitted successfully! You can follow admin replies in Direct Support.',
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
            <ExternalLink className="w-3.5 h-3.5 shrink-0 inline" />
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
      const rawLine = lines[i];
      const trimmed = rawLine.trim();

      if (!trimmed) {
        i++;
        continue;
      }

      // Markdown heading (#, ##, ###)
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

      // Bullet list (-, *, •, ▪)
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

      // Numbered list (1., ١., 1))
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

      // Blockquote (> ...)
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

      // Consecutive normal text lines grouped into a paragraph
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

  return (
    <div
      className="fixed inset-0 z-50 bg-[#1C1B1C]/55 backdrop-blur-md flex items-end sm:items-center justify-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={isAr ? 'رفيق نور الذكي' : 'Nour Smart Companion'}
    >
      <div
        className="relative w-full max-w-3xl h-[92dvh] sm:h-[85dvh] max-h-[820px] rounded-t-[28px] sm:rounded-3xl bg-[#FDF8F9]/96 dark:bg-[#141314]/96 border border-white/85 dark:border-white/12 shadow-[0_24px_60px_rgba(108,21,48,0.25)] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <img
          src={crystalBackdropUrl}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover opacity-15 dark:opacity-10 pointer-events-none"
        />

        {/* Crystal Plum Rose Header */}
        <div className="relative z-10 bg-[#6C1530] dark:bg-[#8A2D46] text-white px-4 sm:px-6 py-3.5 sm:py-4 border-b border-white/15 flex items-center justify-between gap-3 shrink-0 overflow-hidden">
          <div className="flex items-center gap-3.5 min-w-0">
            <AssistantAvatar
              size="md"
              isSupport={viewMode === 'support'}
              altText={isAr ? 'شعار مساعد نور' : 'Nour Assistant Emblem'}
            />
            <div className="min-w-0 space-y-0.5">
              <h2 className="text-sm sm:text-base font-bold text-white truncate">
                {viewMode === 'support'
                  ? isAr
                    ? 'تقديم طلب دعم مباشر للمشرف'
                    : 'Submit Direct Support Ticket'
                  : isAr
                  ? 'رفيق نور الذكي'
                  : 'Nour Smart Companion'}
              </h2>
              <p className="text-[11px] sm:text-xs text-[#FFA8B9] truncate">
                {viewMode === 'support'
                  ? isAr
                    ? 'مجاناً بدون خصم نقاط · حد أدنى ٥٠ حرفاً للوصف'
                    : 'Free (0 AI points) · minimum 50 characters'
                  : isAr
                  ? 'مساعدك الذكي في نور · دليل · رؤى · أسئلة دينية'
                  : 'App Guide · Troubleshooting · Dreams · Islamic Q&A'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!isGuest && viewMode === 'chat' && (
              <button
                type="button"
                onClick={() => setFontBarOpen((prev) => !prev)}
                aria-expanded={fontBarOpen}
                aria-label={isAr ? 'تنسيق وحجم خط المحادثة' : 'Typography & font size'}
                title={isAr ? 'تنسيق وحجم الخط' : 'Font & Size'}
                className={`w-10 h-10 rounded-full border flex items-center justify-center transition-colors ${
                  fontBarOpen
                    ? 'bg-[#AEEEEB] dark:bg-[#00504E] text-[#2E6E6C] dark:text-[#93D2CF] border-transparent'
                    : 'bg-white/12 hover:bg-white/22 text-white border-white/20'
                }`}
              >
                <Type className="w-4 h-4" />
              </button>
            )}
            {!isGuest && (
              <button
                type="button"
                onClick={() => {
                  setSupportFeedback(null);
                  setViewMode((prev) => (prev === 'chat' ? 'support' : 'chat'));
                }}
                title={
                  viewMode === 'chat'
                    ? isAr
                      ? 'تقديم طلب دعم مباشر'
                      : 'Submit Support Ticket'
                    : isAr
                    ? 'العودة للمحادثة'
                    : 'Back to Chat'
                }
                className="min-h-[40px] px-3 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 flex items-center gap-1.5 text-[11px] sm:text-xs font-bold text-white whitespace-nowrap transition-colors"
              >
                {viewMode === 'chat' ? (
                  <>
                    <LifeBuoy className="w-3.5 h-3.5 text-[#AEEEEB] shrink-0" />
                    <span className="hidden sm:inline">{isAr ? 'طلب دعم' : 'Support'}</span>
                  </>
                ) : (
                  <>
                    {isAr ? (
                      <ArrowRight className="w-3.5 h-3.5 text-[#AEEEEB] shrink-0" />
                    ) : (
                      <ArrowLeft className="w-3.5 h-3.5 text-[#AEEEEB] shrink-0" />
                    )}
                    <span>{isAr ? 'المحادثة' : 'Chat'}</span>
                  </>
                )}
              </button>
            )}
            {viewMode === 'chat' && messages.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setMessages([]);
                  setErrorMsg(null);
                }}
                aria-label={isAr ? 'مسح المحادثة' : 'Clear chat'}
                className="w-10 h-10 rounded-full bg-white/12 hover:bg-white/22 flex items-center justify-center text-white transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label={isAr ? 'إغلاق' : 'Close'}
              className="w-10 h-10 rounded-full bg-white/12 border border-white/20 hover:bg-white/25 flex items-center justify-center text-white transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {isGuest ? (
          <div className="relative z-10 flex-1 overflow-y-auto px-5 py-8 flex flex-col items-center justify-center text-center space-y-5">
            <div className="relative">
              <AssistantAvatar
                size="lg"
                altText={isAr ? 'شعار مساعد نور' : 'Nour Assistant'}
              />
              <span className="w-7 h-7 rounded-full bg-white dark:bg-[#1C1B1C] border border-[#DBC0C3] dark:border-white/20 flex items-center justify-center absolute -bottom-1 -end-1 shadow-sm">
                <Lock className="w-3.5 h-3.5 text-[#6C1530] dark:text-[#FFB2BF]" />
              </span>
            </div>

            <div className="space-y-2 max-w-md">
              <h3 className="text-lg font-bold text-[#1C1B1C] dark:text-[#E6E1E2] text-balance">
                {isAr
                  ? 'رفيق نور الذكي متاح لأصحاب الحسابات'
                  : 'Nour Companion Requires an Account'}
              </h3>
              <p className="text-xs sm:text-sm text-[#554245] dark:text-[#DBC0C3] leading-relaxed">
                {isAr
                  ? 'أنشئ حساباً مجانياً في ثوانٍ أو سجّل الدخول عبر Google للاستفادة من دليل نور الذكي والحصول على ١٠ نقاط تتجدد كل ١٧ ساعة.'
                  : 'Create a free account or sign in with Google to unlock Nour Companion with 10 points renewing every 17 hours.'}
              </p>
            </div>

            {errorMsg && (
              <div className="w-full max-w-sm rounded-2xl border border-[#BA1A1A]/35 bg-[#FFDAD6]/60 dark:bg-[#93000A]/30 px-3.5 py-2.5 text-xs text-[#93000A] dark:text-[#FFB4AB] flex items-start gap-2 text-start">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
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
                  <UserPlus className="w-4 h-4" />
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
                  <Loader2 className="w-4 h-4 animate-spin text-[#6C1530] dark:text-[#FFB2BF]" />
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
        ) : viewMode === 'support' ? (
          <div className="relative z-10 flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
            <div className="rounded-3xl bg-[#6C1530] dark:bg-[#8A2D46] text-white border border-white/15 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 shadow-[0_14px_34px_rgba(108,21,48,0.2)]">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-10 h-10 rounded-full bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                  <LifeBuoy className="w-5 h-5 text-[#AEEEEB]" />
                </div>
                <div className="space-y-0.5 min-w-0">
                  <p className="text-sm font-bold">
                    {isAr ? 'رفع تذكرة دعم مباشر للإدارة' : 'Direct Support Request'}
                  </p>
                  <p className="text-[11px] text-[#FFA8B9]">
                    {isAr
                      ? 'خدمة مجانية بالكامل — أرسل مشكلتك أو اقتراحك بوصف ٥٠ حرفاً على الأقل.'
                      : 'Completely free — describe your issue or idea (50+ characters) for direct reply.'}
                  </p>
                </div>
              </div>
              {onOpenSupportTab && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenSupportTab();
                  }}
                  className="shrink-0 min-h-[38px] px-4 rounded-full bg-[#AEEEEB] dark:bg-[#00504E] text-[#2E6E6C] dark:text-[#93D2CF] text-xs font-bold hover:brightness-95 transition-all whitespace-nowrap"
                >
                  {isAr ? 'سجل التذاكر' : 'My Tickets'}
                </button>
              )}
            </div>

            {supportFeedback && (
              <div
                className={`rounded-2xl px-4 py-3 text-xs font-semibold border flex items-start gap-2 ${
                  supportFeedback.type === 'ok'
                    ? 'bg-[#AEEEEB]/65 dark:bg-[#00504E]/55 border-[#276866]/30 text-[#2E6E6C] dark:text-[#93D2CF]'
                    : 'bg-[#FFDAD6]/65 dark:bg-[#93000A]/30 border-[#BA1A1A]/30 text-[#93000A] dark:text-[#FFB4AB]'
                }`}
              >
                {supportFeedback.type === 'ok' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <div className="space-y-2">
                  <p>{supportFeedback.text}</p>
                  {supportFeedback.type === 'ok' && onOpenSupportTab && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenSupportTab();
                      }}
                      className="min-h-[38px] px-4 rounded-full bg-[#276866] dark:bg-[#93D2CF] text-white dark:text-[#003736] text-xs font-bold"
                    >
                      {isAr ? 'فتح صفحة الدعم المباشر الآن' : 'Open Direct Support Now'}
                    </button>
                  )}
                </div>
              </div>
            )}

            <form onSubmit={handleSubmitSupportFromAssistant} className="space-y-4">
              <div className="space-y-2">
                <p className="text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                  {isAr ? '١. موضوع الطلب *' : '1. Request Topic *'}
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {TICKET_CATEGORIES.map((c) => {
                    const selected = supportCategory === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setSupportCategory(c.id)}
                        aria-pressed={selected}
                        className={`min-h-[68px] rounded-2xl p-2.5 border text-start flex flex-col justify-between gap-1.5 transition-all ${
                          selected
                            ? 'bg-[#6C1530] dark:bg-[#FFB2BF] border-[#6C1530] dark:border-[#FFB2BF] text-white dark:text-[#620C29] shadow-xs'
                            : 'bg-white/86 dark:bg-[#1C1B1C]/88 border-[#DBC0C3]/50 dark:border-white/12 text-[#1C1B1C] dark:text-[#E6E1E2] hover:border-[#6C1530]/45'
                        }`}
                      >
                        <TicketCategoryIcon
                          category={c.id}
                          className={`w-4 h-4 ${
                            selected ? 'text-[#AEEEEB] dark:text-[#620C29]' : 'text-[#6C1530] dark:text-[#FFB2BF]'
                          }`}
                        />
                        <span className="text-xs font-bold leading-tight">
                          {isAr ? c.labelAr : c.labelEn}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="block space-y-1.5 text-xs">
                <span className="font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                  {isAr ? '٢. عنوان الطلب *' : '2. Ticket Title *'}
                </span>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={160}
                  value={supportTitle}
                  onChange={(e) => setSupportTitle(e.target.value)}
                  placeholder={
                    isAr
                      ? 'مثال: عدم ظهور تنبيه أذان الفجر أو توقف التلاوة'
                      : 'e.g., Fajr Athan alert not firing or audio pauses'
                  }
                  className="w-full min-h-[46px] px-4 rounded-2xl bg-white/90 dark:bg-[#201F20] border border-[#DBC0C3]/55 dark:border-white/12 text-xs sm:text-sm text-[#1C1B1C] dark:text-[#E6E1E2] focus:outline-none focus:border-[#6C1530] dark:focus:border-[#FFB2BF]"
                />
              </label>

              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="modal-support-desc" className="font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                    {isAr
                      ? '٣. وصف المشكلة (٥٠ حرفاً على الأقل) *'
                      : '3. Description (minimum 50 characters) *'}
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
                <textarea
                  id="modal-support-desc"
                  rows={5}
                  required
                  maxLength={5000}
                  value={supportDescription}
                  onChange={(e) => setSupportDescription(e.target.value)}
                  placeholder={
                    isAr
                      ? 'اكتب تفاصيل المشكلة أو الاقتراح بوضوح (٥٠ حرفاً على الأقل)...'
                      : 'Describe the issue or suggestion clearly (at least 50 characters)...'
                  }
                  className="w-full p-4 rounded-2xl bg-white/90 dark:bg-[#201F20] border border-[#DBC0C3]/55 dark:border-white/12 text-xs sm:text-sm text-[#1C1B1C] dark:text-[#E6E1E2] leading-relaxed focus:outline-none focus:border-[#6C1530] dark:focus:border-[#FFB2BF]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setViewMode('chat')}
                  className="min-h-[44px] px-4 rounded-full border border-[#DBC0C3]/60 dark:border-white/15 bg-white/85 dark:bg-[#201F20] text-[#1C1B1C] dark:text-[#E6E1E2] text-xs font-bold hover:bg-[#F7F2F3] dark:hover:bg-white/10 transition-colors"
                >
                  {isAr ? 'العودة للمساعد' : 'Back to Chat'}
                </button>
                <button
                  type="submit"
                  disabled={submittingSupport || supportCharCount < 50 || supportTitle.trim().length < 3}
                  className="min-h-[44px] px-6 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] text-xs sm:text-sm font-bold flex items-center gap-2 hover:brightness-105 disabled:opacity-50 shadow-sm transition-all"
                >
                  {submittingSupport ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  <span>{isAr ? 'إرسال طلب الدعم' : 'Submit Ticket'}</span>
                </button>
              </div>
            </form>
          </div>
        ) : (
          <>
            {/* Compact Crystal Points & Domain Pill Bar */}
            <div className="relative z-10 px-4 sm:px-6 pt-3 pb-2.5 bg-white/75 dark:bg-[#1C1B1C]/80 backdrop-blur-xl border-b border-[#DBC0C3]/40 dark:border-white/10 space-y-2.5 shrink-0">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                  <Coins className="w-4 h-4 text-[#6C1530] dark:text-[#FFB2BF] shrink-0" />
                  <span className="tabular-nums">
                    {loadingQuota
                      ? isAr
                        ? 'جاري التحقق من الرصيد...'
                        : 'Checking points...'
                      : isAr
                      ? `الرصيد: ${formatNumber(quota.pointsRemaining, lang)} / ${formatNumber(
                          quota.dailyLimit,
                          lang
                        )} نقطة · ${formatNumber(quota.costPerRequest, lang)} نقاط للسؤال`
                      : `Balance: ${quota.pointsRemaining}/${quota.dailyLimit} pts · ${quota.costPerRequest} pts/query`}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <progress
                    value={quota.pointsRemaining}
                    max={Math.max(1, quota.dailyLimit)}
                    aria-label={isAr ? 'رصيد النقاط المتبقي' : 'Remaining points'}
                    className={`w-20 sm:w-24 h-2 rounded-full overflow-hidden ${
                      hasEnoughPoints
                        ? 'crystal-download-progress'
                        : 'appearance-none [&::-webkit-progress-bar]:bg-[#FFDAD6] [&::-webkit-progress-value]:bg-[#BA1A1A] [&::-moz-progress-bar]:bg-[#BA1A1A]'
                    }`}
                  />
                  <span className="px-2.5 py-0.5 rounded-full bg-[#AEEEEB] dark:bg-[#00504E] text-[#2E6E6C] dark:text-[#93D2CF] text-[11px] font-bold">
                    {cooldownLabel}
                  </span>
                </div>
              </div>

              {/* 3 Domain Selector Pill Tabs */}
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/40 dark:border-white/10">
                {MODE_OPTIONS.map((item) => {
                  const Icon = item.Icon;
                  const active = mode === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setMode(item.id)}
                      className={`min-h-[38px] px-2.5 rounded-full text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1.5 transition-all whitespace-nowrap ${
                        active
                          ? 'bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] shadow-xs'
                          : 'text-[#554245] dark:text-[#DBC0C3] hover:text-[#1C1B1C] dark:hover:text-[#E6E1E2]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{isAr ? item.labelAr : item.labelEn}</span>
                    </button>
                  );
                })}
              </div>

              <p className="text-[11px] text-[#554245] dark:text-[#DBC0C3] px-1">
                {isAr ? activeModeMeta.hintAr : activeModeMeta.hintEn}
              </p>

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

            {/* Conversation Canvas */}
            <div className="relative z-10 flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-4">
              {messages.length === 0 && (
                <div className="space-y-5 py-2">
                  {/* Crystal Sanctuary Intro Card */}
                  <div className="rounded-3xl crystal-card border border-white/90 dark:border-white/12 p-5 flex flex-col sm:flex-row items-center sm:items-start gap-4 text-center sm:text-start shadow-[0_16px_40px_-10px_rgba(108,21,48,0.1)]">
                    <AssistantAvatar
                      size="lg"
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
                          ? 'اسألني عن أقسام التطبيق والروابط، حل مشاكل الصوت والمواقيت، أو اختر تبويب تعبير الرؤى والأسئلة الدينية. الإجابات استرشادية ولا تغني عن أهل العلم.'
                          : 'Ask about Nour sections, links, audio/prayer troubleshooting, or switch tabs for Dream guidance and Islamic Q&A (advisory only).'}
                      </p>
                    </div>
                  </div>

                  {/* Quick Prompt Cards */}
                  <div className="space-y-2.5">
                    <p className="text-xs font-bold text-[#554245] dark:text-[#DBC0C3] px-1">
                      {isAr ? 'ابدأ بسؤال سريع:' : 'Try a quick prompt:'}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {(isAr ? activeModeMeta.promptsAr : activeModeMeta.promptsEn).map((sample) => (
                        <button
                          key={sample}
                          type="button"
                          disabled={sending || !hasEnoughPoints}
                          onClick={() => void handleSubmit(sample)}
                          className={`group text-start rounded-2xl crystal-card border border-white/90 dark:border-white/12 hover:border-[#6C1530]/45 dark:hover:border-[#FFB2BF]/45 px-4 py-3 text-[13px] font-medium leading-relaxed transition-all disabled:opacity-50 flex items-start justify-between gap-2.5 shadow-[0_8px_24px_rgba(108,21,48,0.06)] ${aiFontClass}`}
                        >
                          <span className="text-[#1C1B1C] dark:text-[#E6E1E2]">{sample}</span>
                          {isAr ? (
                            <ArrowLeft className="w-4 h-4 text-[#276866] dark:text-[#93D2CF] shrink-0 mt-0.5 transition-transform group-hover:-translate-x-0.5" />
                          ) : (
                            <ArrowRight className="w-4 h-4 text-[#276866] dark:text-[#93D2CF] shrink-0 mt-0.5 transition-transform group-hover:translate-x-0.5" />
                          )}
                        </button>
                      ))}
                    </div>

                    {mode === 'general' && (
                      <button
                        type="button"
                        onClick={() => setViewMode('support')}
                        className="w-full text-start rounded-2xl bg-[#AEEEEB]/80 dark:bg-[#00504E]/80 border border-[#276866]/20 dark:border-[#93D2CF]/20 hover:brightness-95 px-4 py-3 text-xs font-bold text-[#2E6E6C] dark:text-[#93D2CF] flex items-center justify-between gap-2 transition-all"
                      >
                        <span className="flex items-center gap-2.5">
                          <LifeBuoy className="w-4 h-4 shrink-0" />
                          <span>
                            {isAr
                              ? 'تقديم طلب دعم مباشر للإدارة فوراً (بدون نقاط)'
                              : 'Submit a Direct Support Ticket Now (Free)'}
                          </span>
                        </span>
                        <span className="text-[11px] opacity-85 whitespace-nowrap">
                          {isAr ? '٥٠ حرفاً+' : '50+ chars'}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {messages.map((msg) => {
                if (msg.role === 'user') {
                  return (
                    <div key={msg.id} className="flex justify-end">
                      <div className={`max-w-[85%] rounded-2xl rounded-ee-sm px-4 py-3 whitespace-pre-wrap bg-[#6C1530] dark:bg-[#8A2D46] text-white shadow-sm ${aiFontClass} ${aiTextSizeClass}`}>
                        {msg.text}
                      </div>
                    </div>
                  );
                }

                const parsed = parseAssistantMessage(msg.text);
                const isCopied = copiedId === msg.id;

                return (
                  <div key={msg.id} className="flex items-start gap-2.5">
                    <AssistantAvatar
                      size="sm"
                      altText={isAr ? 'مساعد نور' : 'Nour Assistant'}
                    />
                    <div className="flex-1 min-w-0 flex flex-col items-start gap-2">
                      <div className={`max-w-[95%] rounded-2xl rounded-ss-sm px-4 sm:px-5 py-3.5 sm:py-4 bg-white/92 dark:bg-[#1C1B1C]/92 backdrop-blur-xl border border-white/95 dark:border-white/12 text-[#1C1B1C] dark:text-[#E6E1E2] shadow-[0_10px_28px_rgba(108,21,48,0.08)] ${aiFontClass} ${aiTextSizeClass}`}>
                        <div>{renderFormattedAiMessage(parsed.cleanText)}</div>

                        <div className="mt-3 pt-2 border-t border-[#DBC0C3]/35 dark:border-white/10 flex items-center justify-between gap-2">
                          <span className="text-[10px] font-medium text-[#554245] dark:text-[#DBC0C3]">
                            {isAr ? 'رفيق نور' : 'Nour Companion'}
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleCopyMessage(msg.id, parsed.cleanText)}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-[#6C1530] dark:text-[#FFB2BF] hover:opacity-80 transition-opacity"
                          >
                            {isCopied ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                <span>{isAr ? 'تم النسخ' : 'Copied'}</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span>{isAr ? 'نسخ' : 'Copy'}</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>

                      {(parsed.showSupportAction || parsed.navPaths.length > 0) && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {parsed.showSupportAction && (
                            <button
                              type="button"
                              onClick={() => setViewMode('support')}
                              className="min-h-[38px] px-3.5 rounded-full bg-[#276866] dark:bg-[#93D2CF] text-white dark:text-[#003736] text-xs font-bold flex items-center gap-1.5 hover:brightness-105 shadow-xs whitespace-nowrap"
                            >
                              <LifeBuoy className="w-3.5 h-3.5" />
                              <span>{isAr ? 'تقديم طلب دعم الآن' : 'Submit Support Request'}</span>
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
                                <ExternalLink className="w-3 h-3 shrink-0" />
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
                    altText={isAr ? 'مساعد نور' : 'Nour Assistant'}
                  />
                  <div className="rounded-2xl rounded-ss-sm px-4 py-3 bg-white/88 dark:bg-[#1C1B1C]/90 backdrop-blur-xl border border-white/90 dark:border-white/12 text-xs flex items-center gap-2.5 text-[#6C1530] dark:text-[#FFB2BF] shadow-xs">
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    <span className="font-semibold">
                      {isAr ? 'يصيغ رفيق نور الإجابة...' : 'Nour Companion is composing a reply...'}
                    </span>
                  </div>
                </div>
              )}

              {errorMsg && (
                <div className="rounded-2xl border border-[#BA1A1A]/35 bg-[#FFDAD6]/65 dark:bg-[#93000A]/30 px-3.5 py-2.5 text-xs text-[#93000A] dark:text-[#FFB4AB] flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div ref={listEndRef} />
            </div>

            {/* Crystal Floating Pill Composer Bar */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSubmit();
              }}
              className="relative z-10 p-3 sm:p-4 bg-white/82 dark:bg-[#1C1B1C]/86 backdrop-blur-2xl border-t border-[#DBC0C3]/40 dark:border-white/10 shrink-0"
            >
              <div className="flex items-end gap-2 bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/55 dark:border-white/12 rounded-[26px] p-1.5 ps-3">
                <textarea
                  rows={1}
                  maxLength={1200}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      void handleSubmit();
                    }
                  }}
                  disabled={sending || !hasEnoughPoints}
                  placeholder={
                    hasEnoughPoints
                      ? isAr
                        ? 'اكتب سؤالك هنا (Enter للإرسال، Shift+Enter لسطر جديد)...'
                        : 'Ask Nour Companion (Enter to send, Shift+Enter for newline)...'
                      : isAr
                      ? `نفد الرصيد — ${cooldownLabel} (١٠ نقاط كحد أقصى)`
                      : `Points exhausted — ${cooldownLabel} (10 pts max)`
                  }
                  className={`flex-1 py-2 bg-transparent text-xs sm:text-sm text-[#1C1B1C] dark:text-[#E6E1E2] placeholder:text-[#887275] focus:outline-none resize-none disabled:opacity-60 min-h-[40px] max-h-28 ${aiFontClass}`}
                />
                <button
                  type="submit"
                  disabled={sending || !hasEnoughPoints || input.trim().length < 2}
                  aria-label={isAr ? 'إرسال' : 'Send'}
                  className="min-h-[42px] px-4 sm:px-5 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] text-xs font-bold flex items-center gap-1.5 hover:brightness-105 disabled:opacity-50 shrink-0 shadow-xs whitespace-nowrap transition-all"
                >
                  {sending ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  <span>{isAr ? 'إرسال (-٢)' : 'Send (-2)'}</span>
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
};
