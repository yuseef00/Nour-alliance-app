import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  LifeBuoy,
  Loader2,
  Lock,
  MessageSquarePlus,
  Send,
  ShieldCheck,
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
}[] = [
  { id: 'technical', labelAr: 'مشكلة تقنية أو تعطل', labelEn: 'Technical Issue / Bug' },
  { id: 'quran_audio', labelAr: 'المصحف والتلاوات الصوتية', labelEn: 'Quran & Audio Recitations' },
  { id: 'prayer_notifications', labelAr: 'مواقيت الصلاة والتنبيهات', labelEn: 'Prayer Times & Alerts' },
  { id: 'account_sync', labelAr: 'الحساب والمزامنة السحابية', labelEn: 'Account & Cloud Sync' },
  { id: 'suggestion', labelAr: 'اقتراح ميزة جديدة', labelEn: 'Feature Suggestion' },
];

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

export const SupportTicketsPanel: React.FC<SupportTicketsPanelProps> = ({
  lang,
  profile,
  onRequestSignIn,
}) => {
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
        text:
          lang === 'ar'
            ? 'يرجى كتابة عنوان واضح للمشكلة (٣ أحرف على الأقل).'
            : 'Please enter a clear ticket title (at least 3 characters).',
      });
      return;
    }
    if (charCount < 50) {
      setFormNotice({
        type: 'err',
        text:
          lang === 'ar'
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
        text:
          lang === 'ar'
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
      <div className="crystal-card rounded-3xl border border-[#0f6b4f]/15 dark:border-[#c9a44c]/20 p-6 sm:p-8 text-center space-y-4">
        <div className="w-12 h-12 mx-auto rounded-full bg-[#0f6b4f]/12 text-[#0f6b4f] dark:text-[#c9a44c] flex items-center justify-center">
          <LifeBuoy className="w-6 h-6" />
        </div>
        <div className="space-y-1.5 max-w-md mx-auto">
          <h3 className="text-base font-bold">
            {lang === 'ar' ? 'الدعم المباشر والتواصل مع الإدارة' : 'Direct Live Support'}
          </h3>
          <p className="text-xs text-[#5c6862] dark:text-[#98a69f] leading-relaxed">
            {profile.isGuest
              ? lang === 'ar'
                ? 'سجّل الدخول بحسابك أو بحساب Google لتتمكن من فتح تذاكر الدعم ومتابعة ردود المشرف مباشرة وبخصوصية تامة.'
                : 'Sign in with an account or Google to open support tickets and chat live with an admin.'
              : lang === 'ar'
              ? 'يرجى تأكيد بريدك الإلكتروني أولاً لتفعيل نظام تذاكر الدعم المباشر.'
              : 'Please verify your email first to unlock direct live support tickets.'}
          </p>
        </div>
        {profile.isGuest && (
          <button
            type="button"
            onClick={onRequestSignIn}
            className="min-h-[44px] px-6 rounded-full bg-[#0f6b4f] text-white text-xs font-bold hover:bg-[#0a4e39] transition-colors"
          >
            {lang === 'ar' ? 'تسجيل الدخول / إنشاء حساب' : 'Sign In / Create Account'}
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header & Action Bar */}
      <div className="crystal-card rounded-3xl border border-[#0f6b4f]/15 dark:border-[#c9a44c]/20 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-[#0f6b4f]/12 text-[#0f6b4f] dark:text-[#c9a44c] flex items-center justify-center shrink-0">
            <LifeBuoy className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-bold truncate">
              {lang === 'ar' ? 'الدعم المباشر' : 'Direct Live Support'}
            </h3>
            <p className="text-[11px] text-[#5c6862] dark:text-[#98a69f]">
              {lang === 'ar'
                ? 'افتح تذكرة وتواصل مباشرة مع المشرف حتى إغلاقها بعد الحل'
                : 'Open a ticket and chat directly with an admin until resolved'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setShowNewForm((v) => !v);
            setFormNotice(null);
          }}
          className="min-h-[42px] px-4 rounded-full bg-[#0f6b4f] text-white text-xs font-bold flex items-center gap-2 hover:bg-[#0a4e39] transition-colors shadow-xs"
        >
          <MessageSquarePlus className="w-4 h-4" />
          <span>
            {showNewForm
              ? lang === 'ar'
                ? 'عرض التذاكر'
                : 'View Tickets'
              : lang === 'ar'
              ? 'فتح تذكرة جديدة'
              : 'New Support Ticket'}
          </span>
        </button>
      </div>

      {formNotice && (
        <div
          className={`rounded-2xl px-4 py-3 text-xs font-semibold border flex items-center gap-2 ${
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

      {/* Pre-Submission Ticket Form */}
      {(showNewForm || tickets.length === 0) && (
        <form
          onSubmit={handleCreateTicket}
          className="crystal-card rounded-3xl border border-[#0f6b4f]/15 dark:border-[#c9a44c]/25 p-5 sm:p-6 space-y-4"
        >
          <div className="space-y-1">
            <h4 className="text-sm sm:text-base font-bold">
              {lang === 'ar' ? 'نموذج فتح تذكرة دعم' : 'Open a Support Ticket'}
            </h4>
            <p className="text-xs text-[#5c6862] dark:text-[#98a69f]">
              {lang === 'ar'
                ? 'حدّد الفئة واكتب عنواناً ووصفاً تفصيلياً لا يقل عن ٥٠ حرفاً لتصلك المساعدة الدقيقة.'
                : 'Select category, enter a title, and write a detailed description (minimum 50 characters).'}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1.5 text-xs">
              <span className="font-bold block">
                {lang === 'ar' ? 'فئة المشكلة *' : 'Problem Category *'}
              </span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as SupportTicketCategory)}
                className="w-full min-h-[44px] px-3.5 rounded-2xl bg-[#f7f3ea]/80 dark:bg-[#0b1411]/80 border border-[#0f6b4f]/20 text-xs font-semibold focus:outline-none focus:border-[#0f6b4f]"
              >
                {TICKET_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {lang === 'ar' ? c.labelAr : c.labelEn}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1.5 text-xs">
              <span className="font-bold block">
                {lang === 'ar' ? 'عنوان التذكرة *' : 'Ticket Title *'}
              </span>
              <input
                type="text"
                required
                minLength={3}
                maxLength={160}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  lang === 'ar'
                    ? 'مثال: توقف تلاوة سورة البقرة عند الخروج من الشاشة'
                    : 'e.g., Audio playback stops when locking screen'
                }
                className="w-full min-h-[44px] px-3.5 rounded-2xl bg-[#f7f3ea]/80 dark:bg-[#0b1411]/80 border border-[#0f6b4f]/20 text-xs focus:outline-none focus:border-[#0f6b4f]"
              />
            </label>
          </div>

          <label className="space-y-1.5 text-xs block">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold">
                {lang === 'ar'
                  ? 'وصف المشكلة بالتفصيل (٥٠ حرفاً على الأقل) *'
                  : 'Detailed Description (minimum 50 characters) *'}
              </span>
              <span
                className={`font-bold tabular-nums ${
                  charCount >= 50
                    ? 'text-[#0f6b4f] dark:text-[#34d399]'
                    : 'text-[#c9a44c]'
                }`}
              >
                {lang === 'ar'
                  ? `${formatNumber(charCount, lang)} / ٥٠ حرف${
                      charCount >= 50 ? ' ✓ مكتمل' : ` (متبقي ${formatNumber(charsRemaining, lang)})`
                    }`
                  : `${charCount} / 50 chars${charCount >= 50 ? ' ✓ Ready' : ` (${charsRemaining} left)`}`}
              </span>
            </div>
            <textarea
              rows={5}
              required
              maxLength={5000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                lang === 'ar'
                  ? 'اشرح خطوات حدوث المشكلة، نوع جهازك، ومتى ظهرت بالتفصيل (لا يقل عن ٥٠ حرفاً)...'
                  : 'Explain what happened, your device, and exact steps to reproduce (at least 50 characters)...'
              }
              className="w-full p-3.5 rounded-2xl bg-[#f7f3ea]/80 dark:bg-[#0b1411]/80 border border-[#0f6b4f]/20 text-xs sm:text-sm leading-relaxed focus:outline-none focus:border-[#0f6b4f]"
            />
          </label>

          <div className="flex flex-wrap items-center justify-end gap-2">
            {tickets.length > 0 && showNewForm && (
              <button
                type="button"
                onClick={() => setShowNewForm(false)}
                className="min-h-[42px] px-4 rounded-full border border-[#0f6b4f]/20 text-xs font-semibold hover:bg-[#0f6b4f]/10"
              >
                {lang === 'ar' ? 'إلغاء' : 'Cancel'}
              </button>
            )}
            <button
              type="submit"
              disabled={submittingTicket || charCount < 50 || title.trim().length < 3}
              className="min-h-[44px] px-6 rounded-full bg-[#0f6b4f] text-white text-xs font-bold flex items-center gap-2 hover:bg-[#0a4e39] disabled:opacity-50 shadow-sm"
            >
              {submittingTicket ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              <span>{lang === 'ar' ? 'إرسال التذكرة للمشرف' : 'Submit Ticket'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Tickets List & Live Two-Way Conversation */}
      {tickets.length > 0 && !showNewForm && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Ticket Selector Sidebar */}
          <div className="lg:col-span-5 crystal-card rounded-3xl border border-[#0f6b4f]/15 dark:border-[#c9a44c]/20 p-4 space-y-2.5">
            <h4 className="text-xs font-bold text-[#5c6862] dark:text-[#98a69f] px-1">
              {lang === 'ar'
                ? `تذاكرك (${formatNumber(tickets.length, lang)})`
                : `Your Tickets (${tickets.length})`}
            </h4>
            <div className="space-y-2 max-h-[420px] overflow-y-auto">
              {tickets.map((tkt) => {
                const statusMeta = getTicketStatusMeta(tkt.status, lang);
                const selected = tkt.id === selectedTicket?.id;
                return (
                  <button
                    key={tkt.id}
                    type="button"
                    onClick={() => setSelectedTicketId(tkt.id)}
                    className={`w-full text-start rounded-2xl p-3.5 border transition-colors space-y-1.5 ${
                      selected
                        ? 'bg-[#0f6b4f]/10 border-[#0f6b4f]/45 dark:border-[#c9a44c]/50'
                        : 'bg-[#f7f3ea]/70 dark:bg-[#0b1411]/70 border-[#0f6b4f]/12 hover:border-[#0f6b4f]/30'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-[#5c6862] dark:text-[#98a69f] truncate">
                        {getTicketCategoryLabel(tkt.category, lang)}
                      </span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${statusMeta.className}`}>
                        {statusMeta.label}
                      </span>
                    </div>
                    <p className="text-xs font-bold truncate">{tkt.title}</p>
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
            <div className="lg:col-span-7 crystal-card rounded-3xl border border-[#0f6b4f]/15 dark:border-[#c9a44c]/20 flex flex-col overflow-hidden min-h-[430px] max-h-[580px]">
              <div className="px-4 sm:px-5 py-3.5 border-b border-[#0f6b4f]/12 flex items-start justify-between gap-3 bg-[#f7f3ea]/65 dark:bg-[#0b1411]/65">
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="text-sm font-bold truncate">{selectedTicket.title}</h4>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                        getTicketStatusMeta(selectedTicket.status, lang).className
                      }`}
                    >
                      {getTicketStatusMeta(selectedTicket.status, lang).label}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#5c6862] dark:text-[#98a69f] flex items-center gap-2">
                    <span>{getTicketCategoryLabel(selectedTicket.category, lang)}</span>
                    <span>·</span>
                    <Clock className="w-3 h-3 inline" />
                    <span>{new Date(selectedTicket.createdAt).toLocaleDateString(lang === 'ar' ? 'ar-SA' : 'en-US')}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedTicketId(null)}
                  className="lg:hidden w-8 h-8 rounded-full border border-[#0f6b4f]/20 flex items-center justify-center shrink-0"
                  aria-label="Back"
                >
                  {lang === 'ar' ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {messages.map((msg) => {
                  const isMine = msg.senderRole === 'user';
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isMine ? 'items-end' : 'items-start'} gap-1`}
                    >
                      <span className="text-[10px] font-bold text-[#5c6862] dark:text-[#98a69f] flex items-center gap-1 px-1">
                        {msg.senderRole === 'admin' && (
                          <ShieldCheck className="w-3 h-3 text-[#c9a44c]" />
                        )}
                        <span>
                          {msg.senderRole === 'admin'
                            ? lang === 'ar'
                              ? `المشرف (${msg.senderName})`
                              : `Admin (${msg.senderName})`
                            : msg.senderName}
                        </span>
                      </span>
                      <div
                        className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                          isMine
                            ? 'bg-[#0f6b4f] text-white rounded-ee-sm'
                            : 'bg-[#f7f3ea] dark:bg-[#0b1411] border border-[#c9a44c]/35 text-[#17211d] dark:text-[#ede7da] rounded-es-sm'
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
                    {lang === 'ar'
                      ? 'تم إغلاق هذه التذكرة من قبل المشرف. يمكنك فتح تذكرة جديدة لأي استفسار آخر.'
                      : 'This ticket was closed by an admin. Open a new ticket if you need more help.'}
                  </span>
                </div>
              ) : (
                <form
                  onSubmit={handleSendReply}
                  className="p-3 bg-[#f7f3ea]/80 dark:bg-[#0b1411]/80 border-t border-[#0f6b4f]/12 flex items-center gap-2"
                >
                  <input
                    type="text"
                    maxLength={3000}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    disabled={sendingReply}
                    placeholder={lang === 'ar' ? 'اكتب ردك هنا للمشرف...' : 'Write your reply to admin...'}
                    className="flex-1 min-h-[42px] px-4 rounded-full bg-white dark:bg-[#13201b] border border-[#0f6b4f]/20 text-xs focus:outline-none focus:border-[#0f6b4f]"
                  />
                  <button
                    type="submit"
                    disabled={sendingReply || !replyText.trim()}
                    aria-label={lang === 'ar' ? 'إرسال' : 'Send'}
                    className="min-h-[42px] px-4 rounded-full bg-[#0f6b4f] text-white text-xs font-bold flex items-center gap-1.5 hover:bg-[#0a4e39] disabled:opacity-50 shrink-0"
                  >
                    {sendingReply ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    <span>{lang === 'ar' ? 'إرسال' : 'Send'}</span>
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
