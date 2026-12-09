import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CrystalSlotIcon } from './CrystalSymbolIcon';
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
}> = ({ category, className = 'text-[17px]' }) => {
  return <CrystalSlotIcon iconKey={category} className={className} />;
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
      className: 'bg-[#AEEEEB]/75 dark:bg-[#00504E]/60 text-[#2E6E6C] dark:text-[#93D2CF] border-[#276866]/25',
    };
  }
  if (status === 'closed') {
    return {
      label: lang === 'ar' ? 'مغلقة' : 'Closed',
      className: 'bg-[#F7F2F3] dark:bg-[#201F20] text-[#554245] dark:text-[#DBC0C3] border-[#DBC0C3]/45 dark:border-white/15',
    };
  }
  return {
    label: lang === 'ar' ? 'مفتوحة' : 'Open',
    className: 'bg-[#F8DCDF]/85 dark:bg-[#8A2D46]/45 text-[#6C1530] dark:text-[#FFB2BF] border-[#6C1530]/25 dark:border-[#FFB2BF]/30',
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
      const { ticketId, ticketNumber } = await createSupportTicket({
        category,
        title,
        description,
        userName: profile.displayName,
      });
      setTitle('');
      setDescription('');
      setShowNewForm(false);
      setSelectedTicketId(ticketId);
      setFormNotice({
        type: 'ok',
        text: isAr
          ? `تم إرسال تذكرتك رقم #${ticketNumber} للمشرف بنجاح! سيصلك الرد هنا فور مراجعتها.`
          : `Ticket #${ticketNumber} sent to support! Replies will appear here in real time.`,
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
      <div className="crystal-card rounded-3xl border border-white/90 dark:border-white/12 overflow-hidden shadow-[0_20px_50px_-16px_rgba(108,21,48,0.16)]">
        <div className="bg-[#6C1530] dark:bg-[#8A2D46] text-white p-6 sm:p-8 text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-full bg-white/15 border border-white/25 flex items-center justify-center shadow-lg">
            <CrystalSlotIcon iconKey="support" className="text-[28px] text-[#FFA8B9]" />
          </div>
          <div className="space-y-2 max-w-md mx-auto">
            <h3 className="text-lg font-bold text-balance">
              {isAr ? 'مركز مساعدة نور والتواصل المباشر' : 'Nour Direct Support Desk'}
            </h3>
            <p className="text-xs sm:text-sm text-[#FFA8B9] leading-relaxed">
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
              className="min-h-[46px] px-6 rounded-full bg-white text-[#6C1530] text-xs sm:text-sm font-bold hover:bg-[#F8DCDF] transition-colors shadow-md"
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
      {/* Pomegranate Crystal Support Desk Hero Header */}
      <div className="rounded-3xl bg-[#6C1530] dark:bg-[#8A2D46] text-white border border-white/20 p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4 shadow-[0_18px_44px_-14px_rgba(108,21,48,0.45)]">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="w-12 h-12 rounded-full bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
            <CrystalSlotIcon iconKey="support" className="text-[24px] text-[#FFA8B9]" />
          </div>
          <div className="min-w-0 space-y-1">
            <h3 className="text-base sm:text-lg font-bold truncate">
              {isAr ? 'مركز دعم نور المباشر' : 'Nour Direct Support Desk'}
            </h3>
            <p className="text-xs text-white/85">
              {isAr
                ? 'تواصل مباشرة مع مشرفي تطبيق نور لحل المشاكل وتقديم المقترحات'
                : 'Reach Nour admins directly for troubleshooting and feature ideas'}
            </p>
            {tickets.length > 0 && (
              <p className="text-[11px] font-bold text-[#FFA8B9] pt-0.5 tabular-nums">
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
          className="min-h-[44px] px-5 rounded-full bg-white text-[#6C1530] text-xs font-bold flex items-center gap-2 hover:bg-[#F8DCDF] transition-colors shadow-sm whitespace-nowrap shrink-0"
        >
          <CrystalSlotIcon iconName="add_comment" className="text-[17px]" />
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
              ? 'bg-[#AEEEEB]/55 dark:bg-[#00504E]/50 border-[#276866]/30 text-[#2E6E6C] dark:text-[#93D2CF]'
              : 'bg-[#FFDAD6]/65 dark:bg-[#93000A]/35 border-[#BA1A1A]/30 text-[#BA1A1A] dark:text-[#FFB4AB]'
          }`}
        >
          {formNotice.type === 'ok' ? (
            <CrystalSlotIcon iconName="check_circle" filled className="text-[17px]" />
          ) : (
            <CrystalSlotIcon iconName="error" className="text-[17px]" />
          )}
          <span>{formNotice.text}</span>
        </div>
      )}

      {/* Guided Pre-Submission Ticket Composer */}
      {(showNewForm || tickets.length === 0) && (
        <form
          onSubmit={handleCreateTicket}
          className="crystal-card rounded-3xl border border-white/90 dark:border-white/12 p-5 sm:p-6 space-y-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-[#DBC0C3]/35 dark:border-white/10">
            <div className="space-y-1">
              <h4 className="text-base font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                {isAr ? 'إرسال طلب دعم فني أو اقتراح' : 'Submit Support Request or Feedback'}
              </h4>
              <p className="text-xs text-[#554245] dark:text-[#DBC0C3]">
                {isAr
                  ? 'اختر نوع الطلب ثم اكتب عنواناً واضحاً ووصفاً مفصلاً ليتم الرد عليك سريعاً.'
                  : 'Pick a category, give it a clear title, and add details so our team can assist promptly.'}
              </p>
            </div>
            <span className="px-3 py-1 rounded-full bg-[#AEEEEB]/65 dark:bg-[#00504E]/55 text-[11px] font-bold text-[#2E6E6C] dark:text-[#93D2CF] flex items-center gap-1.5">
              <CrystalSlotIcon iconKey="assistant" className="text-[15px]" />
              <span>{isAr ? 'مشمول مجاناً للحسابات' : 'Free for all accounts'}</span>
            </span>
          </div>

          {/* Step 1: Visual Category Cards */}
          <div className="space-y-2.5">
            <p className="text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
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
                    className={`min-h-[86px] rounded-2xl p-3 border text-start flex flex-col justify-between gap-2 transition-all ${
                      selected
                        ? 'bg-[#276866] dark:bg-[#93D2CF] border-[#276866] dark:border-[#93D2CF] text-white dark:text-[#003736] shadow-sm'
                        : 'bg-[#F7F2F3]/90 dark:bg-[#201F20]/90 border-[#DBC0C3]/40 dark:border-white/10 text-[#1C1B1C] dark:text-[#E6E1E2] hover:border-[#6C1530]/40 dark:hover:border-[#FFB2BF]/40'
                    }`}
                  >
                    <span
                      className={`w-8 h-8 rounded-full flex items-center justify-center ${
                        selected
                          ? 'bg-white/20 dark:bg-black/15 text-white dark:text-[#003736]'
                          : 'bg-[#F8DCDF]/80 dark:bg-[#8A2D46]/35 text-[#6C1530] dark:text-[#FFB2BF]'
                      }`}
                    >
                      <TicketCategoryIcon category={c.id} className="text-[17px]" />
                    </span>
                    <div>
                      <p className="text-xs font-bold leading-snug">
                        {isAr ? c.labelAr : c.labelEn}
                      </p>
                      <p
                        className={`text-[10px] leading-tight line-clamp-1 mt-0.5 ${
                          selected ? 'text-white/85 dark:text-[#003736]/80' : 'text-[#554245] dark:text-[#DBC0C3]'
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
            <span className="font-bold text-[#1C1B1C] dark:text-[#E6E1E2] block">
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
              className="w-full min-h-[46px] px-4 rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/55 dark:border-white/15 text-xs sm:text-sm focus:outline-none focus:border-[#6C1530] dark:focus:border-[#FFB2BF]"
            />
          </label>

          {/* Step 3: Guided Description + Completeness Bar */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <label htmlFor="support-desc-input" className="font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                {isAr
                  ? '٣. تفاصيل الطلب (٥٠ حرفاً على الأقل) *'
                  : '3. Detailed Explanation (50+ characters) *'}
              </label>
              <span
                className={`font-bold tabular-nums ${
                  charCount >= 50
                    ? 'text-[#276866] dark:text-[#93D2CF]'
                    : 'text-[#6C1530] dark:text-[#FFB2BF]'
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
              className="crystal-download-progress w-full h-2 rounded-full overflow-hidden block"
            />

            {!description.trim() && (
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <span className="text-[11px] text-[#554245] dark:text-[#DBC0C3]">
                  {isAr ? 'قالب سريع:' : 'Starter template:'}
                </span>
                {SUPPORT_STARTER_SNIPPETS[category].map((snippet, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setDescription(isAr ? snippet.ar : snippet.en)}
                    className="text-[11px] font-bold text-[#6C1530] dark:text-[#FFB2BF] underline hover:opacity-80"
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
              className="w-full p-4 rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/55 dark:border-white/15 text-xs sm:text-sm leading-relaxed focus:outline-none focus:border-[#6C1530] dark:focus:border-[#FFB2BF]"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#DBC0C3]/35 dark:border-white/10">
            <p className="text-[11px] text-[#554245] dark:text-[#DBC0C3]">
              {isAr
                ? `سيُرسل الطلب باسم: ${profile.displayName}`
                : `Submitting as: ${profile.displayName}`}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {tickets.length > 0 && showNewForm && (
                <button
                  type="button"
                  onClick={() => setShowNewForm(false)}
                  className="min-h-[44px] px-4 rounded-full border border-[#DBC0C3]/70 dark:border-white/15 text-xs font-semibold hover:bg-[#F8DCDF]/50 transition-colors"
                >
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
              )}
              <button
                type="submit"
                disabled={submittingTicket || charCount < 50 || title.trim().length < 3}
                className="min-h-[44px] px-6 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] text-xs sm:text-sm font-bold flex items-center gap-2 hover:brightness-105 disabled:opacity-45 shadow-sm transition-all"
              >
                {submittingTicket ? (
                  <CrystalSlotIcon iconName="progress_activity" className="text-[17px] animate-spin" />
                ) : (
                  <CrystalSlotIcon iconName="send" className="text-[17px]" />
                )}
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
          <div className="lg:col-span-5 crystal-card rounded-3xl border border-white/90 dark:border-white/12 p-4 space-y-3">
            <div className="flex items-center justify-between px-1">
              <h4 className="text-xs font-bold text-[#554245] dark:text-[#DBC0C3]">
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
                        ? 'bg-[#F8DCDF]/55 dark:bg-[#8A2D46]/30 border-[#6C1530] dark:border-[#FFB2BF] shadow-xs'
                        : 'bg-[#F7F2F3]/85 dark:bg-[#201F20]/85 border-[#DBC0C3]/40 dark:border-white/10 hover:border-[#6C1530]/40 dark:hover:border-[#FFB2BF]/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-[#554245] dark:text-[#DBC0C3] flex items-center gap-1.5 truncate">
                        <TicketCategoryIcon category={tkt.category} className="text-[15px] text-[#6C1530] dark:text-[#FFB2BF]" />
                        <span className="truncate">{getTicketCategoryLabel(tkt.category, lang)}</span>
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {tkt.ticketNumber && (
                          <span dir="ltr" className="px-2 py-0.5 rounded-full bg-white/80 dark:bg-[#141314] border border-[#DBC0C3]/45 dark:border-white/15 font-mono text-[10px] font-bold text-[#6C1530] dark:text-[#FFB2BF]">
                            #{tkt.ticketNumber}
                          </span>
                        )}
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${statusMeta.className}`}>
                          {statusMeta.label}
                        </span>
                      </div>
                    </div>
                    <p className="text-xs sm:text-sm font-bold truncate text-[#1C1B1C] dark:text-[#E6E1E2]">
                      {tkt.title}
                    </p>
                    <p className="text-[11px] text-[#554245] dark:text-[#DBC0C3] truncate">
                      {tkt.lastMessagePreview}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Ticket Conversation */}
          {selectedTicket && (
            <div className="lg:col-span-7 crystal-card rounded-3xl border border-white/90 dark:border-white/12 flex flex-col overflow-hidden min-h-[450px] max-h-[600px]">
              <div className="px-4 sm:px-5 py-3.5 border-b border-[#DBC0C3]/35 dark:border-white/10 flex items-start justify-between gap-3 bg-[#F7F2F3]/85 dark:bg-[#201F20]/85">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-full bg-[#F8DCDF]/80 dark:bg-[#8A2D46]/35 text-[#6C1530] dark:text-[#FFB2BF] flex items-center justify-center shrink-0 mt-0.5">
                    <TicketCategoryIcon category={selectedTicket.category} className="text-[18px]" />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="text-sm font-bold truncate text-[#1C1B1C] dark:text-[#E6E1E2]">{selectedTicket.title}</h4>
                      {selectedTicket.ticketNumber && (
                        <span dir="ltr" className="px-2.5 py-0.5 rounded-full bg-white dark:bg-[#141314] border border-[#6C1530]/25 dark:border-[#FFB2BF]/30 font-mono text-[11px] font-bold text-[#6C1530] dark:text-[#FFB2BF]">
                          #{selectedTicket.ticketNumber}
                        </span>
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
                      <CrystalSlotIcon iconName="schedule" className="text-[13px]" />
                      <span>{new Date(selectedTicket.createdAt).toLocaleDateString(isAr ? 'ar-SA' : 'en-US')}</span>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedTicketId(null)}
                  className="lg:hidden w-9 h-9 rounded-full border border-[#DBC0C3]/60 dark:border-white/15 flex items-center justify-center shrink-0"
                  aria-label={isAr ? 'رجوع' : 'Back'}
                >
                  <CrystalSlotIcon iconName={isAr ? 'arrow_forward' : 'arrow_back'} className="text-[18px]" />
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
                      <div className="flex items-center gap-1.5 px-1 text-[10px] font-bold text-[#554245] dark:text-[#DBC0C3]">
                        {msg.senderRole === 'admin' && (
                          <span className="w-5 h-5 rounded-full bg-[#276866] dark:bg-[#93D2CF] text-white dark:text-[#003736] flex items-center justify-center shrink-0">
                            <CrystalSlotIcon iconName="verified_user" filled className="text-[13px]" />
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
                            ? 'bg-[#6C1530] dark:bg-[#8A2D46] text-white rounded-ee-sm'
                            : 'bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/50 dark:border-white/12 text-[#1C1B1C] dark:text-[#E6E1E2] rounded-es-sm'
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
                <div className="px-4 py-2 bg-[#FFDAD6]/60 dark:bg-[#93000A]/30 text-[#BA1A1A] dark:text-[#FFB4AB] text-xs">
                  {replyError}
                </div>
              )}

              {selectedTicket.status === 'closed' ? (
                <div className="p-3.5 bg-[#F7F2F3] dark:bg-[#201F20] border-t border-[#DBC0C3]/35 dark:border-white/10 text-xs text-[#554245] dark:text-[#DBC0C3] flex items-center justify-center gap-2 font-semibold">
                  <CrystalSlotIcon iconName="lock" className="text-[17px] text-[#6C1530] dark:text-[#FFB2BF]" />
                  <span>
                    {isAr
                      ? 'تم إغلاق هذه التذكرة من قبل المشرف. يمكنك فتح تذكرة جديدة لأي استفسار آخر.'
                      : 'This ticket was closed by an admin. Open a new ticket if you need more help.'}
                  </span>
                </div>
              ) : (
                <form
                  onSubmit={handleSendReply}
                  className="p-3 bg-[#F7F2F3]/90 dark:bg-[#201F20]/90 border-t border-[#DBC0C3]/35 dark:border-white/10 flex items-center gap-2"
                >
                  <input
                    type="text"
                    maxLength={3000}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    disabled={sendingReply}
                    placeholder={isAr ? 'اكتب ردك هنا للمشرف...' : 'Write your reply to admin...'}
                    className="flex-1 min-h-[44px] px-4 rounded-full bg-white dark:bg-[#1C1B1C] border border-[#DBC0C3]/55 dark:border-white/15 text-xs sm:text-sm focus:outline-none focus:border-[#6C1530] dark:focus:border-[#FFB2BF]"
                  />
                  <button
                    type="submit"
                    disabled={sendingReply || !replyText.trim()}
                    aria-label={isAr ? 'إرسال' : 'Send'}
                    className="min-h-[44px] px-5 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] text-xs font-bold flex items-center gap-1.5 hover:brightness-105 disabled:opacity-50 shrink-0 transition-all"
                  >
                    {sendingReply ? (
                      <CrystalSlotIcon iconName="progress_activity" className="text-[17px] animate-spin" />
                    ) : (
                      <CrystalSlotIcon iconName="send" className="text-[17px]" />
                    )}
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
