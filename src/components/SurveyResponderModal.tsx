import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Loader2,
  Send,
  Star,
  X,
} from 'lucide-react';
import { Language, SurveyAnswerItem, SurveyRecord } from '../types/nour';
import { submitSurveyResponse } from '../services/firebase';

const SPLASH_EMBLEM = '/assets/aistudio/1000510656_59c81d11.png';

interface SurveyResponderModalProps {
  lang: Language;
  survey: SurveyRecord | null;
  loading?: boolean;
  notFound?: boolean;
  mode: 'link' | 'app';
  defaultUserName?: string;
  onClose: () => void;
  onSubmitted?: (surveyId: string) => void;
}

export const SurveyResponderModal: React.FC<SurveyResponderModalProps> = ({
  lang,
  survey,
  loading = false,
  notFound = false,
  mode,
  defaultUserName = '',
  onClose,
  onSubmitted,
}) => {
  const [respondentName, setRespondentName] = useState(defaultUserName);
  const [singleAndTextValues, setSingleAndTextValues] = useState<Record<string, string>>({});
  const [multiValues, setMultiValues] = useState<Record<string, string[]>>({});
  const [ratingValues, setRatingValues] = useState<Record<string, number>>({});
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedDone, setSubmittedDone] = useState(false);

  useEffect(() => {
    setRespondentName(defaultUserName);
    setSingleAndTextValues({});
    setMultiValues({});
    setRatingValues({});
    setErrorMsg(null);
    setSubmittedDone(false);
  }, [survey?.surveyId, defaultUserName]);

  if (!survey && !loading && !notFound) return null;

  const title = survey
    ? lang === 'ar'
      ? survey.titleAr
      : survey.titleEn || survey.titleAr
    : lang === 'ar'
    ? 'استبيان نور'
    : 'Nour Survey';

  const description = survey
    ? lang === 'ar'
      ? survey.descriptionAr
      : survey.descriptionEn || survey.descriptionAr
    : '';

  const handleToggleMulti = (questionId: string, option: string) => {
    setMultiValues((prev) => {
      const current = prev[questionId] || [];
      const next = current.includes(option)
        ? current.filter((o) => o !== option)
        : [...current, option];
      return { ...prev, [questionId]: next };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!survey || survey.status !== 'active' || submitting) return;
    setErrorMsg(null);

    const answers: SurveyAnswerItem[] = [];
    for (const q of survey.questions) {
      let answerText = '';
      if (q.type === 'multiple') {
        answerText = (multiValues[q.id] || []).join(' | ');
      } else if (q.type === 'rating') {
        const val = ratingValues[q.id] || 0;
        answerText = val > 0 ? String(val) : '';
      } else {
        answerText = (singleAndTextValues[q.id] || '').trim();
      }

      if (q.required && !answerText) {
        setErrorMsg(
          lang === 'ar'
            ? `يرجى الإجابة على السؤال المطلوب: «${q.promptAr || q.promptEn}»`
            : `Please answer the required question: "${q.promptEn || q.promptAr}"`
        );
        return;
      }

      answers.push({
        questionId: q.id,
        answerText: answerText || '-',
      });
    }

    setSubmitting(true);
    try {
      await submitSurveyResponse({
        surveyId: survey.surveyId,
        respondentName: respondentName.trim(),
        answers,
        source: mode,
        language: lang,
      });
      setSubmittedDone(true);
      onSubmitted?.(survey.surveyId);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : lang === 'ar'
          ? 'تعذر إرسال إجابتك حالياً، يرجى المحاولة مرة أخرى.'
          : 'Unable to submit your response right now.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const containerClasses =
    mode === 'link'
      ? 'min-h-screen bg-[#f7f3ea] dark:bg-[#0b1411] text-[#17211d] dark:text-[#ede7da] geometric-pattern py-8 px-4 flex items-center justify-center'
      : 'fixed inset-0 z-50 bg-black/55 backdrop-blur-sm p-4 flex items-center justify-center overflow-y-auto';

  return (
    <div className={containerClasses} role="dialog" aria-modal="true" aria-label={title}>
      <div className="w-full max-w-2xl rounded-3xl crystal-card border border-[#0f6b4f]/20 dark:border-[#c9a44c]/30 shadow-2xl overflow-hidden my-auto">
        {/* Header */}
        <div className="hero-emerald-surface text-[#f7f3ea] px-5 sm:px-6 py-5 flex items-center justify-between gap-3 border-b border-[#c9a44c]/30">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={SPLASH_EMBLEM}
              alt="نور"
              className="w-10 h-10 rounded-2xl object-contain bg-white/10 p-1 shrink-0"
            />
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-[#c9a44c] flex items-center gap-1.5">
                <ClipboardList className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'استبيان تطبيق نور الرسمي' : 'Official Nour Survey'}</span>
              </p>
              <h2 className="text-base sm:text-lg font-bold truncate">{title}</h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'ar' ? 'إغلاق' : 'Close'}
            className="w-9 h-9 rounded-full bg-white/12 hover:bg-white/20 flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 max-h-[78vh] overflow-y-auto space-y-5">
          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3 text-sm text-[#5c6862] dark:text-[#98a69f]">
              <Loader2 className="w-7 h-7 animate-spin text-[#0f6b4f] dark:text-[#c9a44c]" />
              <span>{lang === 'ar' ? 'جاري تحميل الاستبيان...' : 'Loading survey...'}</span>
            </div>
          ) : notFound || !survey ? (
            <div className="py-10 text-center space-y-4">
              <p className="text-sm font-bold text-[#17211d] dark:text-[#ede7da]">
                {lang === 'ar'
                  ? 'عذراً، هذا الاستبيان غير متوفر أو تم حذفه.'
                  : 'Sorry, this survey is unavailable or was removed.'}
              </p>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[42px] px-6 rounded-full bg-[#0f6b4f] text-white text-xs font-bold hover:bg-[#0a4e39]"
              >
                {mode === 'link'
                  ? lang === 'ar'
                    ? 'الدخول إلى تطبيق نور'
                    : 'Open Nour App'
                  : lang === 'ar'
                  ? 'إغلاق'
                  : 'Close'}
              </button>
            </div>
          ) : survey.status === 'closed' ? (
            <div className="py-10 text-center space-y-4">
              <p className="text-sm font-bold text-[#17211d] dark:text-[#ede7da]">
                {lang === 'ar'
                  ? 'تم إغلاق استقبال الإجابات لهذا الاستبيان. جزاكم الله خيراً.'
                  : 'This survey is now closed. Thank you.'}
              </p>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[42px] px-6 rounded-full bg-[#0f6b4f] text-white text-xs font-bold hover:bg-[#0a4e39]"
              >
                {mode === 'link'
                  ? lang === 'ar'
                    ? 'الدخول إلى تطبيق نور'
                    : 'Open Nour App'
                  : lang === 'ar'
                  ? 'إغلاق'
                  : 'Close'}
              </button>
            </div>
          ) : submittedDone ? (
            <div className="py-8 text-center space-y-4">
              <div className="w-14 h-14 rounded-full bg-[#0f6b4f]/15 text-[#0f6b4f] dark:text-[#34d399] flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div className="space-y-1">
                <h3 className="text-lg font-bold text-[#0f6b4f] dark:text-[#c9a44c]">
                  {lang === 'ar' ? 'جزاكم الله خيراً! تم استلام إجابتك' : 'Thank you! Response recorded'}
                </h3>
                <p className="text-xs text-[#5c6862] dark:text-[#98a69f]">
                  {lang === 'ar'
                    ? 'نقدّر وقتك ومشاركتك القيّمة في تطوير تطبيق نور للقرآن الكريم.'
                    : 'We appreciate your time helping us improve Nour.'}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-7 rounded-full bg-[#0f6b4f] text-white text-xs font-bold hover:bg-[#0a4e39]"
              >
                {mode === 'link'
                  ? lang === 'ar'
                    ? 'الدخول إلى تطبيق نور'
                    : 'Continue to Nour App'
                  : lang === 'ar'
                  ? 'العودة للتطبيق'
                  : 'Return to App'}
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              {description && (
                <p className="text-xs sm:text-sm text-[#5c6862] dark:text-[#98a69f] leading-relaxed bg-[#f7f3ea]/80 dark:bg-[#0b1411]/80 rounded-2xl p-3.5 border border-[#0f6b4f]/12">
                  {description}
                </p>
              )}

              <label className="block space-y-1.5 text-xs">
                <span className="font-bold text-[#17211d] dark:text-[#ede7da]">
                  {lang === 'ar' ? 'الاسم (اختياري)' : 'Your Name (Optional)'}
                </span>
                <input
                  type="text"
                  maxLength={80}
                  value={respondentName}
                  onChange={(e) => setRespondentName(e.target.value)}
                  placeholder={lang === 'ar' ? 'يمكنك تركه فارغاً للمشاركة بدون اسم' : 'Optional'}
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#f7f3ea]/80 dark:bg-[#0b1411]/80 border border-[#0f6b4f]/20 text-xs"
                />
              </label>

              <div className="space-y-4">
                {survey.questions.map((q, idx) => {
                  const prompt = lang === 'ar' ? q.promptAr || q.promptEn : q.promptEn || q.promptAr;
                  return (
                    <div
                      key={q.id}
                      className="rounded-2xl bg-[#f7f3ea]/80 dark:bg-[#0b1411]/80 border border-[#0f6b4f]/15 p-4 space-y-3"
                    >
                      <p className="text-xs sm:text-sm font-bold text-[#17211d] dark:text-[#ede7da]">
                        <span>{idx + 1}. {prompt}</span>
                        {q.required && <span className="text-red-500 ms-1">*</span>}
                      </p>

                      {q.type === 'single' && (
                        <div className="space-y-2">
                          {q.options.map((opt) => {
                            const selected = singleAndTextValues[q.id] === opt;
                            return (
                              <button
                                key={opt}
                                type="button"
                                onClick={() =>
                                  setSingleAndTextValues((prev) => ({ ...prev, [q.id]: opt }))
                                }
                                className={`w-full min-h-[40px] px-3.5 py-2 rounded-xl border text-start text-xs font-semibold flex items-center gap-2.5 transition-colors ${
                                  selected
                                    ? 'bg-[#0f6b4f] border-[#0f6b4f] text-white'
                                    : 'bg-white/90 dark:bg-[#13201b] border-[#0f6b4f]/20 hover:border-[#0f6b4f]/45'
                                }`}
                              >
                                <span
                                  className={`w-4 h-4 rounded-full border-2 shrink-0 flex items-center justify-center ${
                                    selected ? 'border-white' : 'border-[#0f6b4f]/40'
                                  }`}
                                >
                                  {selected && <span className="w-2 h-2 rounded-full bg-[#c9a44c]" />}
                                </span>
                                <span>{opt}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {q.type === 'multiple' && (
                        <div className="space-y-2">
                          {q.options.map((opt) => {
                            const selected = (multiValues[q.id] || []).includes(opt);
                            return (
                              <button
                                key={opt}
                                type="button"
                                onClick={() => handleToggleMulti(q.id, opt)}
                                className={`w-full min-h-[40px] px-3.5 py-2 rounded-xl border text-start text-xs font-semibold flex items-center gap-2.5 transition-colors ${
                                  selected
                                    ? 'bg-[#0f6b4f] border-[#0f6b4f] text-white'
                                    : 'bg-white/90 dark:bg-[#13201b] border-[#0f6b4f]/20 hover:border-[#0f6b4f]/45'
                                }`}
                              >
                                <span
                                  className={`w-4 h-4 rounded border-2 shrink-0 flex items-center justify-center text-[10px] ${
                                    selected ? 'border-[#c9a44c] bg-[#c9a44c] text-[#17211d]' : 'border-[#0f6b4f]/40'
                                  }`}
                                >
                                  {selected ? '✓' : ''}
                                </span>
                                <span>{opt}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {q.type === 'rating' && (
                        <div className="flex flex-wrap items-center gap-2">
                          {[1, 2, 3, 4, 5].map((star) => {
                            const active = (ratingValues[q.id] || 0) >= star;
                            return (
                              <button
                                key={star}
                                type="button"
                                onClick={() =>
                                  setRatingValues((prev) => ({ ...prev, [q.id]: star }))
                                }
                                aria-label={`${star} / 5`}
                                className={`w-11 h-11 rounded-xl border flex items-center justify-center transition-colors ${
                                  active
                                    ? 'bg-[#c9a44c]/20 border-[#c9a44c] text-[#c9a44c]'
                                    : 'bg-white/90 dark:bg-[#13201b] border-[#0f6b4f]/20 text-[#5c6862]/50'
                                }`}
                              >
                                <Star className={`w-5 h-5 ${active ? 'fill-current' : ''}`} />
                              </button>
                            );
                          })}
                          {(ratingValues[q.id] || 0) > 0 && (
                            <span className="text-xs font-bold text-[#0f6b4f] dark:text-[#c9a44c] ms-2">
                              {ratingValues[q.id]} / 5
                            </span>
                          )}
                        </div>
                      )}

                      {q.type === 'text' && (
                        <textarea
                          rows={3}
                          maxLength={2000}
                          value={singleAndTextValues[q.id] || ''}
                          onChange={(e) =>
                            setSingleAndTextValues((prev) => ({ ...prev, [q.id]: e.target.value }))
                          }
                          placeholder={lang === 'ar' ? 'اكتب إجابتك هنا...' : 'Write your answer here...'}
                          className="w-full p-3 rounded-xl bg-white/90 dark:bg-[#13201b] border border-[#0f6b4f]/20 text-xs"
                        />
                      )}
                    </div>
                  );
                })}
              </div>

              {errorMsg && (
                <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-4 py-2.5 text-xs font-semibold text-red-600 dark:text-red-300">
                  {errorMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[46px] rounded-full bg-[#0f6b4f] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 hover:bg-[#0a4e39] disabled:opacity-60 shadow-sm"
              >
                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4 text-[#c9a44c]" />}
                <span>
                  {submitting
                    ? lang === 'ar'
                      ? 'جاري الإرسال...'
                      : 'Submitting...'
                    : lang === 'ar'
                    ? 'إرسال الإجابة'
                    : 'Submit Response'}
                </span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
