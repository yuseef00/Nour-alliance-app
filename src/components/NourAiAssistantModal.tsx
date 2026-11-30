import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookHeart,
  Coins,
  Loader2,
  Lock,
  MoonStar,
  Send,
  Sparkles,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { AiAssistantMode, AiQuotaStatus, Language } from '../types/nour';
import {
  AiChatTurn,
  askNourAssistant,
  fetchAiQuota,
  normalizeQuotaStatus,
} from '../services/aiAssistantService';
import { mapFirebaseAuthError, signInGoogle } from '../services/firebase';
import { formatNumber } from '../i18n/translations';
import { GoogleBrandIcon } from './GoogleBrandIcon';

interface NourAiAssistantModalProps {
  open: boolean;
  lang: Language;
  isGuest: boolean;
  onClose: () => void;
  onOpenAuth?: (mode: 'login' | 'signup') => void;
}

interface ChatMessage extends AiChatTurn {
  id: string;
  mode: AiAssistantMode;
}

const DEFAULT_QUOTA: AiQuotaStatus = {
  dailyLimit: 10,
  costPerRequest: 2,
  pointsUsed: 0,
  pointsRemaining: 10,
  dateKey: new Date().toISOString().slice(0, 10),
  resetAtIso: '',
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
    labelAr: 'دليل نور والعبادة',
    labelEn: 'Nour & Worship',
    Icon: Sparkles,
    hintAr: 'مساعد نور الخاص لشرح ميزات تطبيق نور، تنظيم الختمة والحفظ، وتطوير الخشوع.',
    hintEn: 'Dedicated Nour guide for app features, Khatma planning, memorization, and worship.',
    promptsAr: [
      'كيف أستخدم خطة الختمة ونظام المراجعة المتباعدة للحفظ في تطبيق نور؟',
      'اقترح لي خطة عملية لترتيب يومي مع الورد القرآني والأذكار',
    ],
    promptsEn: [
      'How do I use the Khatma plan and spaced-repetition memorization in Nour?',
      'Suggest a practical daily routine for Quran reading and Adhkar',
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

export const NourAiAssistantModal: React.FC<NourAiAssistantModalProps> = ({
  open,
  lang,
  isGuest,
  onClose,
  onOpenAuth,
}) => {
  const [mode, setMode] = useState<AiAssistantMode>('general');
  const [quota, setQuota] = useState<AiQuotaStatus>(DEFAULT_QUOTA);
  const [loadingQuota, setLoadingQuota] = useState(false);
  const [sending, setSending] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const listEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open || isGuest) return;
    setErrorMsg(null);
    setLoadingQuota(true);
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
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  if (!open) return null;

  const activeModeMeta = MODE_OPTIONS.find((m) => m.id === mode) || MODE_OPTIONS[0];
  const hasEnoughPoints = quota.pointsRemaining >= quota.costPerRequest;
  const pctRemaining = Math.round((quota.pointsRemaining / Math.max(1, quota.dailyLimit)) * 100);

  const handleSubmit = async (overrideQuestion?: string) => {
    const q = (overrideQuestion ?? input).trim();
    if (!q || sending) return;
    if (!hasEnoughPoints) {
      setErrorMsg(
        lang === 'ar'
          ? 'نفدت نقاطك اليومية (١٠ نقاط/يوم، كل سؤال بنقطتين). تتجدد النقاط تلقائياً غداً.'
          : 'Your daily points are exhausted (10/day, 2 per request). Points reset tomorrow.'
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
          (lang === 'ar' ? 'حدث خطأ أثناء التواصل مع المساعد.' : 'Error contacting assistant.')
      );
    } finally {
      setSending(false);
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

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'ar' ? 'المساعد الذكي العام' : 'Nour General AI Assistant'}
    >
      <div
        className="w-full max-w-2xl h-[90dvh] sm:h-[82dvh] max-h-[760px] rounded-t-3xl sm:rounded-3xl bg-[#fdfaf3] dark:bg-[#0f1d17] border border-[#c9a44c]/45 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="hero-emerald-surface text-[#f7f3ea] px-4 sm:px-5 py-3.5 border-b border-[#c9a44c]/35 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#fdfaf3]/15 border border-[#c9a44c]/60 flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5 text-[#c9a44c]" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold truncate">
                {lang === 'ar'
                  ? 'مساعد نور (تطبيق نور · أحلام · أسئلة دينية)'
                  : 'Nour Assistant (App Guide · Dreams · Islamic Q&A)'}
              </h2>
              <p className="text-[11px] text-[#e8dcc0] truncate">
                {lang === 'ar'
                  ? 'مخصص لشرح تطبيق نور، القرآن، العبادات، الأسئلة الدينية، وتفسير الأحلام فقط'
                  : 'Dedicated strictly to Nour app guidance, Quran, worship, Islamic Q&A & dreams'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setMessages([]);
                  setErrorMsg(null);
                }}
                aria-label={lang === 'ar' ? 'مسح المحادثة' : 'Clear chat'}
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label={lang === 'ar' ? 'إغلاق' : 'Close'}
              className="w-9 h-9 rounded-full bg-white/12 border border-white/20 hover:bg-white/25 flex items-center justify-center text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {isGuest ? (
          <div className="flex-1 overflow-y-auto px-5 py-7 flex flex-col items-center justify-center text-center space-y-5">
            <div className="w-16 h-16 rounded-full bg-[#0f6b4f]/12 border border-[#c9a44c]/45 flex items-center justify-center">
              <Lock className="w-7 h-7 text-[#0f6b4f] dark:text-[#c9a44c]" />
            </div>
            <div className="space-y-2 max-w-md">
              <h3 className="text-base sm:text-lg font-bold text-[#17211d] dark:text-[#ede7da]">
                {lang === 'ar'
                  ? 'مساعد نور متاح لأصحاب الحسابات فقط'
                  : 'Nour Assistant Requires an Account'}
              </h3>
              <p className="text-xs sm:text-sm text-[#5c6862] dark:text-[#98a69f] leading-relaxed">
                {lang === 'ar'
                  ? 'أنشئ حساباً مجانياً في ثوانٍ أو سجّل الدخول عبر Google لاستخدام مساعد نور والحصول على ١٠ نقاط يومياً (٥ استشارات يومية) مع حفظ رصيدك بأمان.'
                  : 'Create a free account or sign in with Google to unlock Nour Assistant and receive 10 daily points (5 requests/day).'}
              </p>
            </div>

            {errorMsg && (
              <div className="w-full max-w-sm rounded-2xl border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300 flex items-start gap-2 text-start">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="w-full max-w-sm space-y-2.5 pt-1">
              {onOpenAuth && (
                <button
                  type="button"
                  onClick={() => onOpenAuth('signup')}
                  className="w-full min-h-[46px] px-5 rounded-full bg-[#0f6b4f] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 hover:bg-[#0a4e39] shadow-sm transition-colors"
                >
                  <UserPlus className="w-4 h-4 text-[#c9a44c]" />
                  <span>{lang === 'ar' ? 'إنشاء حساب جديد' : 'Create Free Account'}</span>
                </button>
              )}

              <button
                type="button"
                disabled={googleBusy}
                onClick={handleDirectGoogleSignIn}
                className="w-full min-h-[46px] px-5 rounded-full border border-[#0f6b4f]/25 dark:border-[#c9a44c]/30 bg-[#f7f3ea] dark:bg-[#0b1411] text-xs sm:text-sm font-bold flex items-center justify-center gap-2.5 hover:border-[#0f6b4f] disabled:opacity-60 transition-colors"
              >
                {googleBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[#0f6b4f]" />
                ) : (
                  <GoogleBrandIcon className="w-4 h-4" />
                )}
                <span>
                  {googleBusy
                    ? lang === 'ar'
                      ? 'جاري الاتصال بـ Google...'
                      : 'Connecting to Google...'
                    : lang === 'ar'
                    ? 'المتابعة عبر حساب Google'
                    : 'Continue with Google'}
                </span>
              </button>

              {onOpenAuth && (
                <button
                  type="button"
                  onClick={() => onOpenAuth('login')}
                  className="w-full min-h-[40px] px-4 rounded-full text-xs font-bold text-[#0f6b4f] dark:text-[#c9a44c] hover:bg-[#0f6b4f]/8 transition-colors"
                >
                  {lang === 'ar' ? 'لدي حساب بالفعل — تسجيل الدخول' : 'Already have an account? Sign In'}
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
        {/* Daily Points Bar */}
        <div className="px-4 sm:px-5 py-2.5 bg-[#f7f3ea] dark:bg-[#0b1411] border-b border-[#0f6b4f]/12 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
          <div className="flex items-center gap-2 font-bold">
            <Coins className="w-4 h-4 text-[#c9a44c] shrink-0" />
            <span className="tabular-nums">
              {loadingQuota
                ? lang === 'ar'
                  ? 'جاري التحقق من النقاط...'
                  : 'Checking points...'
                : lang === 'ar'
                ? `رصيدك اليوم: ${formatNumber(quota.pointsRemaining, lang)} / ${formatNumber(
                    quota.dailyLimit,
                    lang
                  )} نقاط · كل سؤال بنقطتين (${formatNumber(quota.costPerRequest, lang)})`
                : `Today's Points: ${quota.pointsRemaining}/${quota.dailyLimit} · ${quota.costPerRequest} pts/request`}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-24 h-2 rounded-full bg-[#0f6b4f]/15 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  hasEnoughPoints ? 'bg-[#0f6b4f] dark:bg-[#c9a44c]' : 'bg-red-500'
                }`}
                style={{ width: `${pctRemaining}%` }}
              />
            </div>
            <span className="text-[11px] text-[#5c6862] dark:text-[#98a69f]">
              {lang === 'ar' ? 'يتجدد يومياً' : 'Daily reset'}
            </span>
          </div>
        </div>

        {/* Mode Selector */}
        <div className="px-4 sm:px-5 pt-3 pb-2 border-b border-[#0f6b4f]/10 space-y-2 shrink-0">
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-[#f7f3ea] dark:bg-[#0b1411] border border-[#0f6b4f]/15">
            {MODE_OPTIONS.map((item) => {
              const Icon = item.Icon;
              const active = mode === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setMode(item.id)}
                  className={`min-h-[38px] px-2 rounded-xl text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                    active
                      ? 'bg-[#0f6b4f] text-white shadow-xs'
                      : 'text-[#5c6862] dark:text-[#98a69f] hover:text-[#17211d] dark:hover:text-[#ede7da]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{lang === 'ar' ? item.labelAr : item.labelEn}</span>
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-[#5c6862] dark:text-[#98a69f] px-1">
            {lang === 'ar' ? activeModeMeta.hintAr : activeModeMeta.hintEn}
          </p>
        </div>

        {/* Conversation Body */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-3">
          {messages.length === 0 && (
            <div className="space-y-4 py-2">
              <div className="rounded-2xl border border-[#c9a44c]/35 bg-[#c9a44c]/10 p-3.5 text-xs text-[#17211d] dark:text-[#ede7da] leading-relaxed">
                {lang === 'ar'
                  ? 'تنبيه مهم: إجابات الذكاء الاصطناعي وتعبير الأحلام هي إرشادات عامة استئناسية فقط، ولا تغني عن سؤال أهل العلم والثقات في المسائل الشرعية والفتاوى الخاصة.'
                  : 'Note: AI responses and dream interpretations are general guidance only and do not replace consulting qualified scholars for personal religious rulings.'}
              </div>

              <div className="space-y-2">
                <p className="text-xs font-bold text-[#5c6862] dark:text-[#98a69f]">
                  {lang === 'ar' ? 'أمثلة سريعة (اضغط للتجربة):' : 'Quick examples:'}
                </p>
                <div className="grid grid-cols-1 gap-2">
                  {(lang === 'ar' ? activeModeMeta.promptsAr : activeModeMeta.promptsEn).map(
                    (sample) => (
                      <button
                        key={sample}
                        type="button"
                        disabled={sending || !hasEnoughPoints}
                        onClick={() => void handleSubmit(sample)}
                        className="text-start rounded-2xl border border-[#0f6b4f]/15 bg-[#f7f3ea]/80 dark:bg-[#0b1411]/80 hover:border-[#0f6b4f]/45 px-3.5 py-2.5 text-xs font-medium transition-colors disabled:opacity-50"
                      >
                        {sample}
                      </button>
                    )
                  )}
                </div>
              </div>
            </div>
          )}

          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[88%] rounded-2xl px-4 py-3 text-xs sm:text-sm leading-relaxed whitespace-pre-wrap ${
                  msg.role === 'user'
                    ? 'bg-[#0f6b4f] text-white rounded-ee-sm'
                    : 'bg-[#f7f3ea] dark:bg-[#0b1411] border border-[#0f6b4f]/18 text-[#17211d] dark:text-[#ede7da] rounded-es-sm'
                }`}
              >
                {msg.text}
              </div>
            </div>
          ))}

          {sending && (
            <div className="flex justify-start">
              <div className="rounded-2xl px-4 py-3 bg-[#f7f3ea] dark:bg-[#0b1411] border border-[#0f6b4f]/18 text-xs flex items-center gap-2 text-[#0f6b4f] dark:text-[#c9a44c]">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{lang === 'ar' ? 'جاري صياغة الإجابة...' : 'Generating response...'}</span>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-2xl border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div ref={listEndRef} />
        </div>

        {/* Input Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSubmit();
          }}
          className="p-3 sm:p-4 bg-[#f7f3ea] dark:bg-[#0b1411] border-t border-[#0f6b4f]/15 shrink-0 space-y-2"
        >
          <div className="flex items-end gap-2">
            <textarea
              rows={2}
              maxLength={1200}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={sending || !hasEnoughPoints}
              placeholder={
                hasEnoughPoints
                  ? lang === 'ar'
                    ? 'اسأل مساعد نور عن التطبيق أو القرآن أو العبادات أو حلم أو مسألة دينية...'
                    : 'Ask Nour Assistant about the app, Quran, worship, dreams, or Islamic Q&A...'
                  : lang === 'ar'
                  ? 'استنفدت نقاطك اليومية — تتجدد غداً تلقائياً'
                  : 'Daily quota exhausted — resets tomorrow'
              }
              className="flex-1 px-3.5 py-2.5 rounded-2xl bg-white dark:bg-[#13201b] border border-[#0f6b4f]/20 text-xs sm:text-sm focus:outline-none focus:border-[#0f6b4f] resize-none disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={sending || !hasEnoughPoints || input.trim().length < 2}
              aria-label={lang === 'ar' ? 'إرسال' : 'Send'}
              className="min-h-[46px] px-4 rounded-2xl bg-[#0f6b4f] text-white text-xs font-bold flex items-center gap-1.5 hover:bg-[#0a4e39] disabled:opacity-50 shrink-0"
            >
              {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              <span>{lang === 'ar' ? 'إرسال (-٢)' : 'Send (-2)'}</span>
            </button>
          </div>
        </form>
          </>
        )}
      </div>
    </div>
  );
};
