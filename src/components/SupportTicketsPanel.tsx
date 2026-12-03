import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BellRing,
  CheckCircle2,
  Clock,
  CloudCog,
  Headphones,
  LifeBuoy,
  Lightbulb,
  Loader2,
  Lock,
  MessageSquarePlus,
  Send,
  ShieldCheck,
  Sparkles,
  Wrench,
} from 'lucide-react';
import {
  Language,
  SupportMessage,
  SupportTicket,
  SupportTicketCategory,
  SupportTicketStatus,
  UserProfile,
} from '../types/nour';
import {
  createSupportTicket,
  sendSupportMessage,
  subscribeToTicketMessages,
  subscribeToUserSupportTickets,
} from '../services/firebase';
import { formatNumber } from '../i18n/translations';

interface SupportTicketsPanelProps {
  lang: Language;
  profile: UserProfile;
  onRequestSignIn: () => void;
}

export const TICKET_CATEGORIES: {
  id: SupportTicketCategory;
  labelAr: string;
  labelEn: string;
  hintAr: string;
  hintEn: string;
}[] = [
  {
    id: 'technical',
    labelAr: 'مشكلة تقنية',
    labelEn: 'Technical Bug',
    hintAr: 'توقف شاشة أو خطأ غير متوقع',
    hintEn: 'Crash or unexpected error',
  },
  {
    id: 'quran_audio',
    labelAr: 'المصحف والصوت',
    labelEn: 'Quran & Audio',
    hintAr: 'تلاوة، تحميل سور، أو إذاعة',
    hintEn: 'Recitations, downloads, radio',
  },
  {
    id: 'prayer_notifications',
    labelAr: 'الصلاة والأذان',
    labelEn: 'Prayer & Athan',
    hintAr: 'المواقيت، القبلة، أو التنبيهات',
    hintEn: 'Timings, Qibla, alerts',
  },
  {
    id: 'account_sync',
    labelAr: 'الحساب والمزامنة',
    labelEn: 'Account & Sync',
    hintAr: 'تسجيل الدخول أو حفظ الختمة',
    hintEn: 'Sign-in or cloud progress',
  },
  {
    id: 'suggestion',
    labelAr: 'اقتراح تطوير',
    labelEn: 'Suggestion',
    hintAr: 'فكرة ميزة جديدة لتطبيق نور',
    hintEn: 'Idea to improve Nour',
  },
];

export const TicketCategoryIcon: React.FC<{
  category: SupportTicketCategory;
  className?: string;
}> = ({ category, className = 'w-4 h-4' }) => {
  switch (category) {
    case 'quran_audio':
      return <Headphones className={className} />;
    case 'prayer_notifications':
      return <BellRing className={className} />;
    case 'account_sync':
      return <CloudCog className={className} />;
    case 'suggestion':
      return <Lightbulb className={className} />;
    case 'technical':
    default:
      return <Wrench className={className} />;
  }
};

export function getTicketCategoryLabel(cat: SupportTicketCategory, lang: Language): string {
  const found = TICKET_CATEGORIES.find((c) => c.id === cat);
  return found ? (lang === 'ar' ? found.labelAr : found.labelEn) : cat;
}

export function getTicketStatusMeta(
  status: SupportTicketStatus,
  lang: Language
): { label: string; className: string } {
  if (status === 'answered') {
    return {
      label: lang === 'ar' ? 'تم رد الإدارة' : 'Answered',
      className: 'bg-[#0f6b4f]/14 text-[#0f6b4f] dark:text-[#34d399] border-[#0f6b4f]/30',
    };
  }
  if (status === 'closed') {
    return {
      label: lang === 'ar' ? 'مغلقة' : 'Closed',
      className: 'bg-neutral-500/15 text-[#5c6862] dark:text-[#98a69f] border-neutral-500/30',
    };
  }
  return {
    label: lang === 'ar' ? 'مفتوحة' : 'Open',
    className: 'bg-[#c9a44c]/18 text-[#9a7622] dark:text-[#e6c773] border-[#c9a44c]/40',
  };
}

const SUPPORT_STARTER_SNIPPETS: Record<
  SupportTicketCategory,
  { ar: string; en: string }[]
> = {
  technical: [
    {
      ar: 'عند فتح القسم يظهر لي بطء أو خروج مفاجئ على جهازي، وهذه خطوات تكرار المشكلة: ',
      en: 'When opening this screen on my device it slows down or closes. Steps to reproduce: ',
    },
  ],
  quran_audio: [
    {
      ar: 'أثناء الاستماع للتلاوة الصوتية للقارئ تتوقف السورة عند الخروج من الشاشة على جهازي: ',
      en: 'While listening to a recitation, audio pauses when leaving the screen on my device: ',
    },
  ],
  prayer_notifications: [
    {
      ar: 'تنبيه الصلاة والأذان في مدينتي لم يعمل في الموعد المحدد، وإعدادات جهازي هي: ',
      en: 'Prayer notification in my city did not trigger on time. My device settings are: ',
    },
  ],
  account_sync: [
    {
      ar: 'أواجه صعوبة في مزامنة تقدم الختمة أو تسجيل الدخول عبر حسابي بالبريد الإلكتروني: ',
      en: 'I am having trouble syncing my Khatma progress or signing in with my account: ',
    },
  ],
  suggestion: [
    {
      ar: 'أقترح إضافة هذه الميزة المفيدة في تطبيق نور لتسهيل القراءة والعبادة اليومية: ',
      en: 'I suggest adding this helpful feature to Nour to improve daily reading and worship: ',
    },
  ],
};

export const SupportTicketsPanel: React.FC<SupportTicketsPanelProps> = ({
  lang,
  profile,
  onRequestSignIn,
}) => {
  const isAr = lang === 'ar';
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [showNewForm, setShowNewForm] = useState(false);

  // Pre-submission Form State
  const [category, setCategory] = useState<SupportTicketCategory>('technical');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [submittingTicket, setSubmittingTicket] = useState(false);
  const [formNotice, setFormNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Conversation Reply State
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [replyError, setReplyError] = useState<string | null>(null);
  const chatBottomRef = useRef<HTMLDivElement | null>(null);

  const isVerifiedUser = !profile.isGuest && profile.emailVerified !== false;
  const charCount = useMemo(() => description.trim().length, [description]);
  const charsRemaining = Math.max(0, 50 - charCount);
  const progressValue = Math.min(50, charCount);

  const ticketStats = useMemo(() => {
    return tickets.reduce(
      (acc, item) => {
        if (item.status === 'answered') acc.answered += 1;
        else if (item.status === 'closed') acc.closed += 1;
        else acc.open += 1;
        return acc;
      },
      { open: 0, answered: 0, closed: 0 }
    );
  }, [tickets]);

  useEffect(() => {
    if (!isVerifiedUser) {
      setTickets([]);
      return;
    }
    const unsub = subscribeToUserSupportTickets(profile.uid, (list) => {
      setTickets(list);
      setSelectedTicketId((prev) => {
        if (prev && list.some((t) => t.id === prev)) return prev;
        return list[0]?.id || null;
      });
    });
    return unsub;
  }, [isVerifiedUser, profile.uid]);

  const selectedTicket = useMemo(
    () => tickets.find((t) => t.id === selectedTicketId) || null,
    [tickets, selectedTicketId]
  );

  useEffect(() => {
    if (!selectedTicket || !isVerifiedUser) {
      setMessages([]);
      return;
    }
    const unsub = subscribeToTicketMessages(selectedTicket.id, (msgs) => {
      setMessages(msgs);
    });
    return unsub;
  }, [selectedTicket?.id, isVerifiedUser]);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormNotice(null);
    if (title.trim().length < 3) {
      setFormNotice({
        type: 'err',
        text: isAr
          ? 'يرجى كتابة عنوان واضح للمشكلة (٣ أحرف على الأقل).'
          : 'Please enter a clear ticket title (at least 3 characters).',
      });
      return;
    }
    if (charCount < 50) {
      setFormNotice({
        type: 'err',
        text: isAr
          ? `وصف المشكلة يجب ألا يقل عن ٥٠ حرفاً لمساعدتك بدقة (المتبقي: ${formatNumber(
              charsRemaining,
              lang
            )} حرف).`
          : `Description must be at least 50 characters (${charsRemaining} characters remaining).`,
      });
      return;
    }

    setSubmittingTicket(true);
    try {
      const createdId = await createSupportTicket({
        category,
        title,
        description,
        userName: profile.displayName,
      });
      setTitle('');
      setDescription('');
      setShowNewForm(false);
      setSelectedTicketId(createdId);
      setFormNotice({
        type: 'ok',
        text: isAr
          ? 'تم إرسال تذكرتك للمشرف بنجاح! سيصلك الرد هنا فور مراجعتها.'
          : 'Your ticket was sent to support! Replies will appear here in real time.',
      });
    } catch (err) {
      setFormNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to submit ticket',
      });
    } finally {
      setSubmittingTicket(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || selectedTicket.status === 'closed' || sendingReply) return;
    const text = replyText.trim();
    if (!text) return;

    setReplyError(null);
    setSendingReply(true);
    try {
      await sendSupportMessage({
        ticketId: selectedTicket.id,
        ticketOwnerUid: selectedTicket.uid,
        senderRole: 'user',
        senderName: profile.displayName,
        text,
      });
      setReplyText('');
    } catch (err) {
      setReplyError(err instanceof Error ? err.message : 'Failed to send reply');
    } finally {
      setSendingReply(false);
    }
  };

  if (!isVerifiedUser) {
    return (
      <div className="crystal-card rounded-3xl border border-[#c9a44c]/35 overflow-hidden">
        <div className="hero-emerald-surface text-[#f7f3ea] p-6 sm:p-8 text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-white/12 border border-[#c9a44c]/55 flex items-center justify-center shadow-lg">
            <LifeBuoy className="w-7 h-7 text-[#c9a44c]" />
          </div>
          <div className="space-y-2 max-w-md mx-auto">
            <h3 className="text-lg font-bold text-balance">
              {isAr ? 'مركز مساعدة نور والتواصل المباشر' : 'Nour Direct Support Desk'}
            </h3>
            <p className="text-xs sm:text-sm text-[#f7f3ea]/85 leading-relaxed">
              {profile.isGuest
                ? isAr
                  ? 'سجّل الدخول بحسابك أو بحساب Google لفتح تذاكر الدعم ومتابعة ردود الإدارة في محادثة فورية وبخصوصية تامة.'
                  : 'Sign in with your account or Google to open support tickets and chat live with our admin team.'
                : isAr
                ? 'يرجى تأكيد بريدك الإلكتروني أولاً لتفعيل نظام تذاكر الدعم المباشر.'
                : 'Please verify your email first to unlock direct live support tickets.'}
            </p>
          </div>
          {profile.isGuest && (
            <button
              type="button"
              onClick={onRequestSignIn}
              className="min-h-[46px] px-6 rounded-full bg-gradient-to-r from-[#f2dc9b] to-[#c9a44c] text-[#11221b] text-xs sm:text-sm font-bold hover:brightness-105 transition-all shadow-md"
            >
              {isAr ? 'تسجيل الدخول / إنشاء حساب' : 'Sign In / Create Account'}
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Sanctuary Support Desk Header */}
      <div className="rounded-3xl hero-emerald-surface text-[#f7f3ea] border border-[#c9a44c]/45 p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4 shadow-md">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="w-12 h-12 rounded-2xl bg-white/12 border border-[#c9a44c]/55 flex items-center justify-center shrink-0">
            <LifeBuoy className="w-6 h-6 text-[#c9a44c]" />
          </div>
          <div className="min-w-0 space-y-1">
            <h3 className="text-base sm:text-lg font-bold truncate">
              {isAr ? 'مركز دعم نور المباشر' : 'Nour Direct Support Desk'}
            </h3>
            <p className="text-xs text-[#f7f3ea]/80">
              {isAr
                ? 'تواصل مباشرة مع مشرفي تطبيق نور لحل المشاكل وتقديم المقترحات'
                : 'Reach Nour admins directly for troubleshooting and feature ideas'}
            </p>
            {tickets.length > 0 && (
              <p className="text-[11px] font-semibold text-[#e8c872] pt-0.5 tabular-nums">
                {isAr
                  ? `مفتوحة: ${formatNumber(ticketStats.open, lang)} · مجابة: ${formatNumber(
                      ticketStats.answered,
                      lang
                    )} · مغلقة: ${formatNumber(ticketStats.closed, lang)}`
                  : `Open: ${ticketStats.open} · Answered: ${ticketStats.answered} · Closed: ${ticketStats.closed}`}
              </p>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setShowNewForm((v) => !v);
            setFormNotice(null);
          }}
          className="min-h-[44px] px-5 rounded-full bg-gradient-to-r from-[#f2dc9b] to-[#c9a44c] text-[#11221b] text-xs font-bold flex items-center gap-2 hover:brightness-105 transition-all shadow-sm whitespace-nowrap shrink-0"
        >
          <MessageSquarePlus className="w-4 h-4" />
          <span>
            {showNewForm
              ? isAr
                ? 'عرض التذاكر'
                : 'View Tickets'
              : isAr
              ? 'رفع طلب دعم جديد'
              : 'New Support Request'}
          </span>
        </button>
      </div>

      {formNotice && (
        <div
          role="status"
          className={`rounded-2xl px-4 py-3 text-xs font-semibold border flex items-center gap-2.5 ${
            formNotice.type === 'ok'
              ? 'bg-[#0f6b4f]/12 border-[#0f6b4f]/30 text-[#0f6b4f] dark:text-[#34d399]'
              : 'bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-300'
          }`}
        >
          {formNotice.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{formNotice.text}</span>
        </div>
      )}

      {/* Guided Pre-Submission Ticket Composer */}
      {(showNewForm || tickets.length === 0) && (
        <form
          onSubmit={handleCreateTicket}
          className="crystal-card rounded-3xl border border-[#0f6b4f]/15 dark:border-[#c9a44c]/25 p-5 sm:p-6 space-y-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-[#0f6b4f]/10 dark:border-[#c9a44c]/15">
            <div className="space-y-1">
              <h4 className="text-base font-bold text-[#17211d] dark:text-[#ede7da]">
                {isAr ? 'إرسال طلب دعم فني أو اقتراح' : 'Submit Support Request or Feedback'}
              </h4>
              <p className="text-xs text-[#5c6862] dark:text-[#98a69f]">
                {isAr
                  ? 'اختر نوع الطلب ثم اكتب عنواناً واضحاً ووصفاً مفصلاً ليتم الرد عليك سريعاً.'
                  : 'Pick a category, give it a clear title, and add details so our team can assist promptly.'}
              </p>
            </div>
            <span className="text-[11px] font-semibold text-[#0f6b4f] dark:text-[#c9a44c] flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{isAr ? 'مشمول مجاناً للحسابات' : 'Free for all accounts'}</span>
            </span>
          </div>

          {/* Step 1: Visual Category Cards */}
          <div className="space-y-2">
            <p className="text-xs font-bold text-[#17211d] dark:text-[#ede7da]">
              {isAr ? '١. ما موضوع طلبك؟ *' : '1. Choose Request Topic *'}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
              {TICKET_CATEGORIES.map((c) => {
                const selected = category === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCategory(c.id)}
                    aria-pressed={selected}
                    className={`min-h-[82px] rounded-2xl p-3 border text-start flex flex-col justify-between gap-2 transition-all ${
                      selected
                        ? 'bg-[#0f6b4f] border-[#0f6b4f] text-white shadow-sm'
                        : 'bg-[#f7f3ea]/80 dark:bg-[#0b1411]/80 border-[#0f6b4f]/15 dark:border-[#c9a44c]/20 text-[#17211d] dark:text-[#ede7da] hover:border-[#0f6b4f]/50 dark:hover:border-[#c9a44c]/50'
                    }`}
                  >
                    <span
                      className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                        selected
                          ? 'bg-white/18 text-[#f2dc9b]'
                          : 'bg-[#0f6b4f]/10 dark:bg-[#c9a44c]/15 text-[#0f6b4f] dark:text-[#c9a44c]'
                      }`}
                    >
                      <TicketCategoryIcon category={c.id} className="w-4 h-4" />
                    </span>
                    <div>
                      <p className="text-xs font-bold leading-snug">
                        {isAr ? c.labelAr : c.labelEn}
                      </p>
                      <p
                        className={`text-[10px] leading-tight line-clamp-1 mt-0.5 ${
                          selected ? 'text-white/80' : 'text-[#5c6862] dark:text-[#98a69f]'
                        }`}
                      >
                        {isAr ? c.hintAr : c.hintEn}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 2: Title */}
          <label className="space-y-1.5 text-xs block">
            <span className="font-bold text-[#17211d] dark:text-[#ede7da] block">
              {isAr ? '٢. عنوان الطلب باختصار *' : '2. Short Request Title *'}
            </span>
            <input
              type="text"
              required
              minLength={3}
              maxLength={160}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                isAr
                  ? 'مثال: توقف تلاوة سورة البقرة عند الخروج من الشاشة'
                  : 'e.g., Audio playback stops when locking screen'
              }
              className="w-full min-h-[46px] px-4 rounded-2xl bg-[#f7f3ea]/85 dark:bg-[#0b1411]/85 border border-[#0f6b4f]/20 dark:border-[#c9a44c]/25 text-xs sm:text-sm focus:outline-none focus:border-[#0f6b4f] dark:focus:border-[#c9a44c]"
            />
          </label>

          {/* Step 3: Guided Description + Completeness Bar */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <label htmlFor="support-desc-input" className="font-bold text-[#17211d] dark:text-[#ede7da]">
                {isAr
                  ? '٣. تفاصيل الطلب (٥٠ حرفاً على الأقل) *'
                  : '3. Detailed Explanation (50+ characters) *'}
              </label>
              <span
                className={`font-bold tabular-nums ${
                  charCount >= 50
                    ? 'text-[#0f6b4f] dark:text-[#34d399]'
                    : 'text-[#9a7622] dark:text-[#e6c773]'
                }`}
              >
                {isAr
                  ? `${formatNumber(charCount, lang)} / ٥٠ حرف${
                      charCount >= 50 ? ' · جاهز للإرسال' : ` (متبقي ${formatNumber(charsRemaining, lang)})`
                    }`
                  : `${charCount} / 50 chars${charCount >= 50 ? ' · Ready' : ` (${charsRemaining} left)`}`}
              </span>
            </div>

            <progress
              value={progressValue}
              max={50}
              aria-hidden="true"
              className="nour-support-meter w-full h-1.5 rounded-full overflow-hidden block"
            />

            {!description.trim() && (
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <span className="text-[11px] text-[#5c6862] dark:text-[#98a69f]">
                  {isAr ? 'قالب سريع:' : 'Starter template:'}
                </span>
                {SUPPORT_STARTER_SNIPPETS[category].map((snippet, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setDescription(isAr ? snippet.ar : snippet.en)}
                    className="text-[11px] font-semibold text-[#0f6b4f] dark:text-[#c9a44c] underline hover:opacity-80"
                  >
                    {isAr ? 'إدراج صياغة جاهزة' : 'Insert starter text'}
                  </button>
                ))}
              </div>
            )}

            <textarea
              id="support-desc-input"
              rows={5}
              required
              maxLength={5000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                isAr
                  ? 'اشرح خطوات حدوث المشكلة، نوع جهازك، ومتى ظهرت بالتفصيل (لا يقل عن ٥٠ حرفاً)...'
                  : 'Explain what happened, your device, and exact steps to reproduce (at least 50 characters)...'
              }
              className="w-full p-4 rounded-2xl bg-[#f7f3ea]/85 dark:bg-[#0b1411]/85 border border-[#0f6b4f]/20 dark:border-[#c9a44c]/25 text-xs sm:text-sm leading-relaxed focus:outline-none focus:border-[#0f6b4f] dark:focus:border-[#c9a44c]"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#0f6b4f]/10 dark:border-[#c9a44c]/15">
            <p className="text-[11px] text-[#5c6862] dark:text-[#98a69f]">
              {isAr
                ? `سيُرسل الطلب باسم: ${profile.displayName}`
                : `Submitting as: ${profile.displayName}`}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {tickets.length > 0 && showNewForm && (
                <button
                  type="button"
                  onClick={() => setShowNewForm(false)}
                  className="min-h-[44px] px-4 rounded-full border border-[#0f6b4f]/20 text-xs font-semibold hover:bg-[#0f6b4f]/10 transition-colors"
                >
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
              )}
              <button
                type="submit"
                disabled={submittingTicket || charCount < 50 || title.trim().length < 3}
                className="min-h-[44px] px-6 rounded-full bg-[#0f6b4f] text-white text-xs sm:text-sm font-bold flex items-center gap-2 hover:bg-[#0a4e39] disabled:opacity-45 shadow-sm transition-colors"
              >
                {submittingTicket ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                <span>{isAr ? 'إرسال الطلب للإدارة' : 'Submit Support Request'}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Tickets List & Live Two-Way Conversation */}
      {tickets.length > 0 && !showNewForm && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Ticket Selector Sidebar */}
          <div className="lg:col-span-5 crystal-card rounded-3xl border border-[#0f6b4f]/15 dark:border-[#c9a44c]/20 p-4 space-y-3">
            <div className="flex items-center justify-between px-1">
              <h4 className="text-xs font-bold text-[#5c6862] dark:text-[#98a69f]">
                {isAr
                  ? `طلباتك السابقة (${formatNumber(tickets.length, lang)})`
                  : `Your Requests (${tickets.length})`}
              </h4>
            </div>
            <div className="space-y-2 max-h-[440px] overflow-y-auto">
              {tickets.map((tkt) => {
                const statusMeta = getTicketStatusMeta(tkt.status, lang);
                const selected = tkt.id === selectedTicket?.id;
                return (
                  <button
                    key={tkt.id}
                    type="button"
                    onClick={() => setSelectedTicketId(tkt.id)}
                    className={`w-full text-start rounded-2xl p-3.5 border transition-all space-y-2 ${
                      selected
                        ? 'bg-[#0f6b4f]/10 border-[#0f6b4f] dark:border-[#c9a44c]/70 shadow-xs'
                        : 'bg-[#f7f3ea]/75 dark:bg-[#0b1411]/75 border-[#0f6b4f]/12 hover:border-[#0f6b4f]/35'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-[#5c6862] dark:text-[#98a69f] flex items-center gap-1.5 truncate">
                        <TicketCategoryIcon category={tkt.category} className="w-3.5 h-3.5 text-[#0f6b4f] dark:text-[#c9a44c] shrink-0" />
                        <span className="truncate">{getTicketCategoryLabel(tkt.category, lang)}</span>
                      </span>
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border shrink-0 ${statusMeta.className}`}>
                        {statusMeta.label}
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm font-bold truncate text-[#17211d] dark:text-[#ede7da]">
                      {tkt.title}
                    </p>
                    <p className="text-[11px] text-[#5c6862] dark:text-[#98a69f] truncate">
                      {tkt.lastMessagePreview}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Ticket Conversation */}
          {selectedTicket && (
            <div className="lg:col-span-7 crystal-card rounded-3xl border border-[#0f6b4f]/15 dark:border-[#c9a44c]/20 flex flex-col overflow-hidden min-h-[450px] max-h-[600px]">
              <div className="px-4 sm:px-5 py-3.5 border-b border-[#0f6b4f]/12 flex items-start justify-between gap-3 bg-[#f7f3ea]/75 dark:bg-[#0b1411]/75">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-[#0f6b4f]/12 dark:bg-[#c9a44c]/15 text-[#0f6b4f] dark:text-[#c9a44c] flex items-center justify-center shrink-0 mt-0.5">
                    <TicketCategoryIcon category={selectedTicket.category} className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="text-sm font-bold truncate">{selectedTicket.title}</h4>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                          getTicketStatusMeta(selectedTicket.status, lang).className
                        }`}
                      >
                        {getTicketStatusMeta(selectedTicket.status, lang).label}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#5c6862] dark:text-[#98a69f] flex items-center gap-1.5 tabular-nums">
                      <span>{getTicketCategoryLabel(selectedTicket.category, lang)}</span>
                      <span aria-hidden="true">·</span>
                      <Clock className="w-3 h-3 inline shrink-0" />
                      <span>{new Date(selectedTicket.createdAt).toLocaleDateString(isAr ? 'ar-SA' : 'en-US')}</span>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedTicketId(null)}
                  className="lg:hidden w-9 h-9 rounded-full border border-[#0f6b4f]/20 flex items-center justify-center shrink-0"
                  aria-label={isAr ? 'رجوع' : 'Back'}
                >
                  {isAr ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3.5">
                {messages.map((msg) => {
                  const isMine = msg.senderRole === 'user';
                  const timeLabel = msg.createdAt
                    ? new Date(msg.createdAt).toLocaleTimeString(isAr ? 'ar-SA' : 'en-US', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : '';
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isMine ? 'items-end' : 'items-start'} gap-1`}
                    >
                      <div className="flex items-center gap-1.5 px-1 text-[10px] font-bold text-[#5c6862] dark:text-[#98a69f]">
                        {msg.senderRole === 'admin' && (
                          <span className="w-5 h-5 rounded-full bg-[#0f6b4f] text-[#f2dc9b] flex items-center justify-center shrink-0">
                            <ShieldCheck className="w-3 h-3" />
                          </span>
                        )}
                        <span>
                          {msg.senderRole === 'admin'
                            ? isAr
                              ? `إدارة نور (${msg.senderName})`
                              : `Nour Admin (${msg.senderName})`
                            : msg.senderName}
                        </span>
                        {timeLabel && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums opacity-75">{timeLabel}</span>
                          </>
                        )}
                      </div>
                      <div
                        className={`max-w-[88%] rounded-2xl px-4 py-2.5 text-xs sm:text-sm leading-relaxed whitespace-pre-wrap shadow-xs ${
                          isMine
                            ? 'bg-[#0f6b4f] text-white rounded-ee-sm'
                            : 'bg-[#f7f3ea] dark:bg-[#0b1411] border border-[#c9a44c]/40 text-[#17211d] dark:text-[#ede7da] rounded-es-sm'
                        }`}
                      >
                        {msg.text}
                      </div>
                    </div>
                  );
                })}
                <div ref={chatBottomRef} />
              </div>

              {replyError && (
                <div className="px-4 py-2 bg-red-500/10 text-red-600 dark:text-red-300 text-xs">
                  {replyError}
                </div>
              )}

              {selectedTicket.status === 'closed' ? (
                <div className="p-3.5 bg-[#f7f3ea] dark:bg-[#0b1411] border-t border-[#0f6b4f]/15 text-xs text-[#5c6862] dark:text-[#98a69f] flex items-center justify-center gap-2 font-semibold">
                  <Lock className="w-4 h-4 text-[#c9a44c]" />
                  <span>
                    {isAr
                      ? 'تم إغلاق هذه التذكرة من قبل المشرف. يمكنك فتح تذكرة جديدة لأي استفسار آخر.'
                      : 'This ticket was closed by an admin. Open a new ticket if you need more help.'}
                  </span>
                </div>
              ) : (
                <form
                  onSubmit={handleSendReply}
                  className="p-3 bg-[#f7f3ea]/85 dark:bg-[#0b1411]/85 border-t border-[#0f6b4f]/12 flex items-center gap-2"
                >
                  <input
                    type="text"
                    maxLength={3000}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    disabled={sendingReply}
                    placeholder={isAr ? 'اكتب ردك هنا للمشرف...' : 'Write your reply to admin...'}
                    className="flex-1 min-h-[44px] px-4 rounded-full bg-white dark:bg-[#13201b] border border-[#0f6b4f]/20 text-xs sm:text-sm focus:outline-none focus:border-[#0f6b4f]"
                  />
                  <button
                    type="submit"
                    disabled={sendingReply || !replyText.trim()}
                    aria-label={isAr ? 'إرسال' : 'Send'}
                    className="min-h-[44px] px-5 rounded-full bg-[#0f6b4f] text-white text-xs font-bold flex items-center gap-1.5 hover:bg-[#0a4e39] disabled:opacity-50 shrink-0 transition-colors"
                  >
                    {sendingReply ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    <span>{isAr ? 'إرسال' : 'Send'}</span>
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
