import React, { useEffect, useMemo, useState } from 'react';
import {
  Language,
  SurveyQuestion,
  SurveyQuestionType,
  SurveyRecord,
  SurveyResponseRecord,
  SurveyStatus,
} from '../types/nour';
import {
  createSurveyAdmin,
  deleteSurveyAdmin,
  subscribeToAllSurveysAdmin,
  subscribeToSurveyResponsesAdmin,
  updateSurveyAdmin,
} from '../services/firebase';
import { buildSurveyShareUrl } from '../utils/seoRoutes';
import { formatNumber } from '../i18n/translations';
import { generateAiSurveyDraft } from '../services/adminAi';

interface AdminSurveysPanelProps {
  lang: Language;
  onPreviewSurvey?: (survey: SurveyRecord) => void;
}

function createEmptyQuestion(index: number): SurveyQuestion {
  return {
    id: `q_${Date.now().toString(36)}_${index}`,
    type: 'single',
    promptAr: '',
    promptEn: '',
    required: true,
    options: ['ممتاز', 'جيد جداً', 'جيد'],
  };
}

export const AdminSurveysPanel: React.FC<AdminSurveysPanelProps> = ({ lang, onPreviewSurvey }) => {
  const [surveys, setSurveys] = useState<SurveyRecord[]>([]);
  const [editingSurveyId, setEditingSurveyId] = useState<string | null>(null);
  const [titleAr, setTitleAr] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [descriptionAr, setDescriptionAr] = useState('');
  const [descriptionEn, setDescriptionEn] = useState('');
  const [status, setStatus] = useState<SurveyStatus>('active');
  const [notifyInApp, setNotifyInApp] = useState(true);
  const [questions, setQuestions] = useState<SurveyQuestion[]>(() => [createEmptyQuestion(1)]);

  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [resultsSurveyId, setResultsSurveyId] = useState<string | null>(null);
  const [responses, setResponses] = useState<SurveyResponseRecord[]>([]);

  // AI Survey Generator State
  const [aiTopic, setAiTopic] = useState('');
  const [aiAudience, setAiAudience] = useState('');
  const [aiQuestionCount, setAiQuestionCount] = useState<number>(5);
  const [aiGenerating, setAiGenerating] = useState(false);

  useEffect(() => {
    return subscribeToAllSurveysAdmin((list) => {
      setSurveys(list);
      setResultsSurveyId((prev) => {
        if (prev && list.some((s) => s.surveyId === prev)) return prev;
        return list[0]?.surveyId || null;
      });
    });
  }, []);

  useEffect(() => {
    if (!resultsSurveyId) {
      setResponses([]);
      return;
    }
    return subscribeToSurveyResponsesAdmin(resultsSurveyId, setResponses);
  }, [resultsSurveyId]);

  const selectedResultsSurvey = useMemo(
    () => surveys.find((s) => s.surveyId === resultsSurveyId) || null,
    [surveys, resultsSurveyId]
  );

  const resetForm = () => {
    setEditingSurveyId(null);
    setTitleAr('');
    setTitleEn('');
    setDescriptionAr('');
    setDescriptionEn('');
    setStatus('active');
    setNotifyInApp(true);
    setQuestions([createEmptyQuestion(1)]);
  };

  const loadSurveyIntoForm = (survey: SurveyRecord) => {
    setEditingSurveyId(survey.surveyId);
    setTitleAr(survey.titleAr);
    setTitleEn(survey.titleEn);
    setDescriptionAr(survey.descriptionAr);
    setDescriptionEn(survey.descriptionEn);
    setStatus(survey.status);
    setNotifyInApp(survey.notifyInApp);
    setQuestions(
      survey.questions.length > 0
        ? survey.questions.map((q) => ({ ...q, options: [...q.options] }))
        : [createEmptyQuestion(1)]
    );
    setNotice(null);
  };

  const handleAddQuestion = () => {
    if (questions.length >= 15) return;
    setQuestions((prev) => [...prev, createEmptyQuestion(prev.length + 1)]);
  };

  const handleUpdateQuestion = (idx: number, patch: Partial<SurveyQuestion>) => {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== idx) return q;
        const next = { ...q, ...patch };
        if ((next.type === 'single' || next.type === 'multiple') && next.options.length === 0) {
          next.options = ['الخيار الأول', 'الخيار الثاني'];
        }
        return next;
      })
    );
  };

  const handleRemoveQuestion = (idx: number) => {
    if (questions.length <= 1) return;
    setQuestions((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleGenerateAiSurvey = async () => {
    const cleanTopic = aiTopic.trim() || titleAr.trim();
    if (!cleanTopic) {
      setNotice({
        type: 'err',
        text:
          lang === 'ar'
            ? 'اكتب موضوع الاستبيان المطلوب ليقوم الذكاء الاصطناعي بإنشاء الأسئلة والخيارات.'
            : 'Please enter a survey topic for AI to generate questions.',
      });
      return;
    }
    setAiGenerating(true);
    setNotice(null);
    try {
      const draft = await generateAiSurveyDraft({
        topic: cleanTopic,
        audience: aiAudience.trim(),
        questionCount: Math.max(3, Math.min(10, aiQuestionCount)),
      });
      setTitleAr(draft.titleAr || cleanTopic);
      setTitleEn(draft.titleEn || '');
      setDescriptionAr(draft.descriptionAr || '');
      setDescriptionEn(draft.descriptionEn || '');
      if (draft.questions.length > 0) {
        setQuestions(
          draft.questions.map((q) => ({
            ...q,
            options: [...q.options],
          }))
        );
      }
      setNotice({
        type: 'ok',
        text:
          lang === 'ar'
            ? `تم إنشاء استبيان كامل (${formatNumber(draft.questions.length, lang)} أسئلة) بالذكاء الاصطناعي! يمكنك تعديل أي سؤال ثم الضغط على «نشر الاستبيان».`
            : `Generated a ${draft.questions.length}-question survey with AI! Review and click Publish when ready.`,
      });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to generate survey with AI',
      });
    } finally {
      setAiGenerating(false);
    }
  };

  const handleSaveSurvey = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    const cleanTitleAr = titleAr.trim();
    if (!cleanTitleAr) {
      setNotice({
        type: 'err',
        text: lang === 'ar' ? 'يرجى إدخال عنوان الاستبيان بالعربية.' : 'Please enter the Arabic survey title.',
      });
      return;
    }

    const validQuestions = questions.filter((q) => q.promptAr.trim() || q.promptEn.trim());
    if (validQuestions.length === 0) {
      setNotice({
        type: 'err',
        text: lang === 'ar' ? 'أضف سؤالاً واحداً على الأقل مع نص السؤال.' : 'Please add at least one question with text.',
      });
      return;
    }

    for (const q of validQuestions) {
      if ((q.type === 'single' || q.type === 'multiple') && q.options.filter((o) => o.trim()).length < 1) {
        setNotice({
          type: 'err',
          text:
            lang === 'ar'
              ? `السؤال «${q.promptAr || q.promptEn}» يحتاج خياراً واحداً على الأقل.`
              : `Question "${q.promptEn || q.promptAr}" needs at least one option.`,
        });
        return;
      }
    }

    setSaving(true);
    try {
      if (editingSurveyId) {
        await updateSurveyAdmin(editingSurveyId, {
          titleAr: cleanTitleAr,
          titleEn: titleEn.trim(),
          descriptionAr: descriptionAr.trim(),
          descriptionEn: descriptionEn.trim(),
          status,
          notifyInApp,
          questions: validQuestions,
        });
        setNotice({
          type: 'ok',
          text: lang === 'ar' ? 'تم حفظ تعديلات الاستبيان ونشرها بنجاح.' : 'Survey updated successfully.',
        });
      } else {
        const created = await createSurveyAdmin({
          titleAr: cleanTitleAr,
          titleEn: titleEn.trim(),
          descriptionAr: descriptionAr.trim(),
          descriptionEn: descriptionEn.trim(),
          status,
          notifyInApp,
          questions: validQuestions,
        });
        setResultsSurveyId(created.surveyId);
        resetForm();
        setNotice({
          type: 'ok',
          text: notifyInApp
            ? lang === 'ar'
              ? 'تم إنشاء الاستبيان وإرسال إشعار فوري لمستخدمي التطبيق وتجهيز رابط المشاركة!'
              : 'Survey published with in-app notification & share link ready!'
            : lang === 'ar'
            ? 'تم إنشاء الاستبيان وتجهيز رابط المشاركة بنجاح.'
            : 'Survey created & share link ready.',
        });
      }
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save survey',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleCopyShareLink = async (surveyId: string) => {
    const url = buildSurveyShareUrl(surveyId);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(surveyId);
      window.setTimeout(() => setCopiedId((prev) => (prev === surveyId ? null : prev)), 2500);
    } catch {
      setNotice({
        type: 'ok',
        text: `${lang === 'ar' ? 'رابط المشاركة:' : 'Share link:'} ${url}`,
      });
    }
  };

  const handleShareLinkNative = async (survey: SurveyRecord) => {
    const url = buildSurveyShareUrl(survey.surveyId);
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: survey.titleAr || survey.titleEn,
          text: survey.descriptionAr || survey.titleAr,
          url,
        });
        return;
      } catch {
        // Fallback to copy
      }
    }
    await handleCopyShareLink(survey.surveyId);
  };

  const handleQuickToggle = async (
    survey: SurveyRecord,
    patch: { status?: SurveyStatus; notifyInApp?: boolean }
  ) => {
    setNotice(null);
    try {
      await updateSurveyAdmin(survey.surveyId, {
        titleAr: survey.titleAr,
        titleEn: survey.titleEn,
        descriptionAr: survey.descriptionAr,
        descriptionEn: survey.descriptionEn,
        status: patch.status ?? survey.status,
        notifyInApp: patch.notifyInApp ?? survey.notifyInApp,
        questions: survey.questions,
      });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update survey',
      });
    }
  };

  const handleDeleteSurvey = async (surveyId: string) => {
    setNotice(null);
    try {
      await deleteSurveyAdmin(surveyId);
      setConfirmDeleteId(null);
      if (editingSurveyId === surveyId) resetForm();
      if (resultsSurveyId === surveyId) setResultsSurveyId(null);
      setNotice({
        type: 'ok',
        text: lang === 'ar' ? 'تم حذف الاستبيان بنجاح.' : 'Survey deleted.',
      });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to delete survey',
      });
    }
  };

  const exportResponsesCsv = () => {
    if (!selectedResultsSurvey) return;
    const headers = [
      'Response ID',
      'Respondent Name',
      'Source',
      'Language',
      'Submitted At',
      ...selectedResultsSurvey.questions.map((q) => q.promptAr || q.promptEn || q.id),
    ];
    const rows = responses.map((res) => {
      const answerMap = new Map(res.answers.map((a) => [a.questionId, a.answerText]));
      return [
        res.responseId,
        res.respondentName || 'ضيف / زائر',
        res.source,
        res.language,
        res.createdAt,
        ...selectedResultsSurvey.questions.map((q) => answerMap.get(q.id) || ''),
      ]
        .map((cell) => `"${String(cell || '').replace(/"/g, '""')}"`)
        .join(',');
    });
    const csv = '\uFEFF' + [headers.map((h) => `"${h.replace(/"/g, '""')}"`).join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nour-survey-${selectedResultsSurvey.surveyId}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {notice && (
        <div
          className={`rounded-2xl px-4 py-3 text-xs font-semibold border ${
            notice.type === 'ok'
              ? 'bg-[#AEEEEB]/55 dark:bg-[#00504E]/45 border-[#276866]/35 dark:border-[#93D2CF]/35 text-[#2E6E6C] dark:text-[#93D2CF]'
              : 'bg-[#FFDAD6]/80 dark:bg-[#93000A]/35 border-[#BA1A1A]/35 text-[#93000A] dark:text-[#FFB4AB]'
          }`}
        >
          {notice.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        {/* Survey Builder Form */}
        <form
          onSubmit={handleSaveSurvey}
          className="rounded-3xl bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.12)] dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.55)] p-5 sm:p-6 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[#1C1B1C] dark:text-[#E6E1E2] flex items-center gap-2">
              <span className="material-symbols-outlined text-[20px] text-[#6C1530] dark:text-[#FFB2BF]" aria-hidden="true">
                assignment_add
              </span>
              <span>
                {editingSurveyId
                  ? lang === 'ar'
                    ? 'تعديل الاستبيان الحالي'
                    : 'Edit Survey'
                  : lang === 'ar'
                  ? 'إنشاء استبيان جديد ومشاركته'
                  : 'Create & Share Survey'}
              </span>
            </h2>
            {editingSurveyId && (
              <button
                type="button"
                onClick={resetForm}
                className="min-h-[34px] px-3.5 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/60 dark:border-white/15 text-[11px] font-bold text-[#6C1530] dark:text-[#FFB2BF] hover:opacity-90 whitespace-nowrap"
              >
                {lang === 'ar' ? 'استبيان جديد' : 'New Survey'}
              </button>
            )}
          </div>

          {/* AI Survey Builder Box */}
          <div className="rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#6C1530]/20 dark:border-[#FFB2BF]/25 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] inline-flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[17px]" aria-hidden="true">auto_awesome</span>
                </span>
                <div>
                  <p className="text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2] flex flex-wrap items-center gap-1.5">
                    <span>{lang === 'ar' ? 'إنشاء استبيان تلقائياً بالذكاء الاصطناعي' : 'AI Survey Generator'}</span>
                    <span className="px-2 py-0.5 rounded-md bg-[#AEEEEB]/70 dark:bg-[#00504E]/60 text-[#2E6E6C] dark:text-[#93D2CF] text-[10px] font-bold">
                      Cloudflare Workers AI
                    </span>
                  </p>
                  <p className="text-[11px] text-[#554245] dark:text-[#DBC0C3]">
                    {lang === 'ar'
                      ? 'صف هدف الاستبيان وسيصمم الأسئلة والخيارات والتقييمات باللغتين فوراً عبر Cloudflare AI.'
                      : 'Describe the goal and Cloudflare AI will draft bilingual questions & options.'}
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <input
                type="text"
                maxLength={240}
                value={aiTopic}
                onChange={(e) => setAiTopic(e.target.value)}
                placeholder={
                  lang === 'ar'
                    ? 'موضوع الاستبيان (مثلاً: تقييم جودة الصوت والتلاوات في تطبيق نور)'
                    : 'Survey topic (e.g. App audio & Quran reading experience)'
                }
                className="sm:col-span-6 min-h-[40px] px-3.5 rounded-xl bg-white dark:bg-[#141314] border border-[#DBC0C3]/65 dark:border-white/15 text-xs text-[#1C1B1C] dark:text-[#E6E1E2]"
              />
              <input
                type="text"
                maxLength={120}
                value={aiAudience}
                onChange={(e) => setAiAudience(e.target.value)}
                placeholder={lang === 'ar' ? 'الجمهور (اختياري)' : 'Audience (optional)'}
                className="sm:col-span-4 min-h-[40px] px-3.5 rounded-xl bg-white dark:bg-[#141314] border border-[#DBC0C3]/65 dark:border-white/15 text-xs text-[#1C1B1C] dark:text-[#E6E1E2]"
              />
              <select
                value={aiQuestionCount}
                onChange={(e) => setAiQuestionCount(Number(e.target.value) || 5)}
                aria-label={lang === 'ar' ? 'عدد الأسئلة' : 'Question count'}
                className="sm:col-span-2 min-h-[40px] px-2.5 rounded-xl bg-white dark:bg-[#141314] border border-[#DBC0C3]/65 dark:border-white/15 text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2]"
              >
                {[3, 4, 5, 6, 8, 10].map((n) => (
                  <option key={n} value={n}>
                    {lang === 'ar' ? `${formatNumber(n, lang)} أسئلة` : `${n} Qs`}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              disabled={aiGenerating}
              onClick={() => void handleGenerateAiSurvey()}
              className="w-full min-h-[40px] px-4 rounded-xl bg-[#276866] hover:bg-[#1e5351] dark:bg-[#93D2CF] dark:text-[#003736] text-white text-xs font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60 transition-colors"
            >
              <span className="material-symbols-outlined text-[17px]" aria-hidden="true">auto_awesome</span>
              <span>
                {aiGenerating
                  ? lang === 'ar'
                    ? 'جاري تصميم الاستبيان بالذكاء الاصطناعي...'
                    : 'Generating Survey...'
                  : lang === 'ar'
                  ? 'توليد الاستبيان والأسئلة بالذكاء الاصطناعي'
                  : 'Generate Survey with AI'}
              </span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label className="space-y-1.5 text-xs">
              <span className="font-bold text-[#554245] dark:text-[#DBC0C3] block">
                {lang === 'ar' ? 'عنوان الاستبيان (عربي) *' : 'Title (Arabic) *'}
              </span>
              <input
                type="text"
                required
                maxLength={160}
                value={titleAr}
                onChange={(e) => setTitleAr(e.target.value)}
                placeholder={lang === 'ar' ? 'مثال: استطلاع رأي حول تطوير تطبيق نور' : 'Survey title in Arabic'}
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/65 dark:border-white/12 text-xs text-[#1C1B1C] dark:text-[#E6E1E2] placeholder:text-[#554245]/60 dark:placeholder:text-[#DBC0C3]/55 focus:outline-none focus:ring-2 focus:ring-[#6C1530]/25 dark:focus:ring-[#FFB2BF]/30"
              />
            </label>
            <label className="space-y-1.5 text-xs">
              <span className="font-bold text-[#554245] dark:text-[#DBC0C3] block">
                {lang === 'ar' ? 'العنوان بالإنجليزية (اختياري)' : 'Title (English)'}
              </span>
              <input
                type="text"
                dir="ltr"
                maxLength={160}
                value={titleEn}
                onChange={(e) => setTitleEn(e.target.value)}
                placeholder="Nour User Feedback Survey"
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/65 dark:border-white/12 text-xs text-[#1C1B1C] dark:text-[#E6E1E2] placeholder:text-[#554245]/60 dark:placeholder:text-[#DBC0C3]/55 focus:outline-none focus:ring-2 focus:ring-[#6C1530]/25 dark:focus:ring-[#FFB2BF]/30"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label className="space-y-1.5 text-xs">
              <span className="font-bold text-[#554245] dark:text-[#DBC0C3] block">
                {lang === 'ar' ? 'وصف الاستبيان (عربي)' : 'Description (AR)'}
              </span>
              <textarea
                rows={2}
                maxLength={1500}
                value={descriptionAr}
                onChange={(e) => setDescriptionAr(e.target.value)}
                placeholder={lang === 'ar' ? 'رسالة ترحيبية مختصرة للمشاركين...' : 'Short introduction...'}
                className="w-full p-3 rounded-xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/65 dark:border-white/12 text-xs text-[#1C1B1C] dark:text-[#E6E1E2] placeholder:text-[#554245]/60 dark:placeholder:text-[#DBC0C3]/55 focus:outline-none focus:ring-2 focus:ring-[#6C1530]/25 dark:focus:ring-[#FFB2BF]/30"
              />
            </label>
            <label className="space-y-1.5 text-xs">
              <span className="font-bold text-[#554245] dark:text-[#DBC0C3] block">
                {lang === 'ar' ? 'الوصف بالإنجليزية (اختياري)' : 'Description (EN)'}
              </span>
              <textarea
                rows={2}
                dir="ltr"
                maxLength={1500}
                value={descriptionEn}
                onChange={(e) => setDescriptionEn(e.target.value)}
                placeholder="Optional description..."
                className="w-full p-3 rounded-xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/65 dark:border-white/12 text-xs text-[#1C1B1C] dark:text-[#E6E1E2] placeholder:text-[#554245]/60 dark:placeholder:text-[#DBC0C3]/55 focus:outline-none focus:ring-2 focus:ring-[#6C1530]/25 dark:focus:ring-[#FFB2BF]/30"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label className="flex items-center justify-between gap-2 rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/55 dark:border-white/12 px-4 py-3 text-xs cursor-pointer">
              <span className="font-bold flex items-center gap-2 text-[#1C1B1C] dark:text-[#E6E1E2]">
                <span className="material-symbols-outlined text-[18px] text-[#6C1530] dark:text-[#FFB2BF]" aria-hidden="true">
                  notifications
                </span>
                <span>{lang === 'ar' ? 'إرسال إشعار داخل التطبيق' : 'Notify App Users'}</span>
              </span>
              <input
                type="checkbox"
                checked={notifyInApp}
                onChange={(e) => setNotifyInApp(e.target.checked)}
                className="w-4 h-4 rounded accent-[#6C1530] dark:accent-[#FFB2BF] shrink-0"
              />
            </label>

            <label className="flex items-center justify-between gap-2 rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/55 dark:border-white/12 px-4 py-3 text-xs">
              <span className="font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                {lang === 'ar' ? 'حالة الاستبيان' : 'Status'}
              </span>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as SurveyStatus)}
                className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#141314] border border-[#DBC0C3]/60 dark:border-white/15 text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2] focus:outline-none"
              >
                <option value="active">{lang === 'ar' ? 'نشط ومفتوح' : 'Active'}</option>
                <option value="closed">{lang === 'ar' ? 'مغلق' : 'Closed'}</option>
              </select>
            </label>
          </div>

          {/* Questions Builder */}
          <div className="space-y-3 pt-1">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-[#6C1530] dark:text-[#FFB2BF] tabular-nums">
                {lang === 'ar'
                  ? `الأسئلة (${formatNumber(questions.length, lang)} / ١٥)`
                  : `Questions (${questions.length} / 15)`}
              </h3>
              <button
                type="button"
                disabled={questions.length >= 15}
                onClick={handleAddQuestion}
                className="min-h-[34px] px-3.5 rounded-full bg-[#F8DCDF] dark:bg-[#8A2D46]/45 text-[#6C1530] dark:text-[#FFA8B9] text-[11px] font-bold inline-flex items-center gap-1 hover:opacity-90 disabled:opacity-50 whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">add</span>
                <span>{lang === 'ar' ? 'إضافة سؤال' : 'Add Question'}</span>
              </button>
            </div>

            <div className="space-y-3 max-h-[460px] overflow-y-auto pe-1">
              {questions.map((q, qIdx) => (
                <div
                  key={q.id}
                  className="rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/55 dark:border-white/12 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#6C1530] dark:text-[#FFB2BF] tabular-nums">
                      {lang === 'ar' ? `السؤال ${formatNumber(qIdx + 1, lang)}` : `Question ${qIdx + 1}`}
                    </span>
                    <div className="flex items-center gap-2 flex-wrap">
                      <select
                        value={q.type}
                        onChange={(e) =>
                          handleUpdateQuestion(qIdx, { type: e.target.value as SurveyQuestionType })
                        }
                        className="min-h-[32px] px-2.5 rounded-xl bg-white dark:bg-[#141314] border border-[#DBC0C3]/65 dark:border-white/15 text-[11px] font-semibold text-[#1C1B1C] dark:text-[#E6E1E2] focus:outline-none"
                      >
                        <option value="single">{lang === 'ar' ? 'اختيار واحد' : 'Single Choice'}</option>
                        <option value="multiple">{lang === 'ar' ? 'اختيار متعدد' : 'Multiple Choice'}</option>
                        <option value="rating">{lang === 'ar' ? 'تقييم بالنجوم (١-٥)' : 'Star Rating (1-5)'}</option>
                        <option value="text">{lang === 'ar' ? 'إجابة نصية' : 'Open Text'}</option>
                      </select>
                      <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#554245] dark:text-[#DBC0C3] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={q.required}
                          onChange={(e) => handleUpdateQuestion(qIdx, { required: e.target.checked })}
                          className="rounded accent-[#6C1530] dark:accent-[#FFB2BF]"
                        />
                        <span>{lang === 'ar' ? 'إلزامي' : 'Required'}</span>
                      </label>
                      {questions.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveQuestion(qIdx)}
                          aria-label="Remove question"
                          className="w-7 h-7 rounded-full bg-[#FFDAD6] dark:bg-[#93000A]/45 text-[#93000A] dark:text-[#FFB4AB] hover:opacity-90 flex items-center justify-center"
                        >
                          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">delete</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      required
                      maxLength={300}
                      value={q.promptAr}
                      onChange={(e) => handleUpdateQuestion(qIdx, { promptAr: e.target.value })}
                      placeholder={lang === 'ar' ? 'نص السؤال بالعربية *' : 'Arabic question text *'}
                      className="w-full min-h-[38px] px-3 rounded-xl bg-white dark:bg-[#141314] border border-[#DBC0C3]/65 dark:border-white/15 text-xs text-[#1C1B1C] dark:text-[#E6E1E2] focus:outline-none focus:ring-2 focus:ring-[#6C1530]/20"
                    />
                    <input
                      type="text"
                      dir="ltr"
                      maxLength={300}
                      value={q.promptEn}
                      onChange={(e) => handleUpdateQuestion(qIdx, { promptEn: e.target.value })}
                      placeholder="English question (optional)"
                      className="w-full min-h-[38px] px-3 rounded-xl bg-white dark:bg-[#141314] border border-[#DBC0C3]/65 dark:border-white/15 text-xs text-[#1C1B1C] dark:text-[#E6E1E2] focus:outline-none focus:ring-2 focus:ring-[#6C1530]/20"
                    />
                  </div>

                  {(q.type === 'single' || q.type === 'multiple') && (
                    <div className="space-y-2 pt-1">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-[#554245] dark:text-[#DBC0C3]">
                          {lang === 'ar' ? 'الخيارات:' : 'Options:'}
                        </span>
                        {q.options.length < 10 && (
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateQuestion(qIdx, {
                                options: [...q.options, `${lang === 'ar' ? 'خيار' : 'Option'} ${q.options.length + 1}`],
                              })
                            }
                            className="text-[11px] font-bold text-[#6C1530] dark:text-[#FFB2BF] hover:underline"
                          >
                            + {lang === 'ar' ? 'خيار جديد' : 'Add option'}
                          </button>
                        )}
                      </div>
                      <div className="space-y-1.5">
                        {q.options.map((opt, optIdx) => (
                          <div key={`${q.id}_opt_${optIdx}`} className="flex items-center gap-2">
                            <input
                              type="text"
                              maxLength={140}
                              value={opt}
                              onChange={(e) => {
                                const nextOpts = [...q.options];
                                nextOpts[optIdx] = e.target.value;
                                handleUpdateQuestion(qIdx, { options: nextOpts });
                              }}
                              placeholder={`${lang === 'ar' ? 'الخيار' : 'Option'} ${optIdx + 1}`}
                              className="flex-1 min-h-[36px] px-3 rounded-xl bg-white dark:bg-[#141314] border border-[#DBC0C3]/60 dark:border-white/15 text-xs text-[#1C1B1C] dark:text-[#E6E1E2] focus:outline-none focus:ring-2 focus:ring-[#6C1530]/20"
                            />
                            {q.options.length > 1 && (
                              <button
                                type="button"
                                onClick={() => {
                                  const nextOpts = q.options.filter((_, idx) => idx !== optIdx);
                                  handleUpdateQuestion(qIdx, { options: nextOpts });
                                }}
                                className="w-7 h-7 rounded-full bg-[#FFDAD6] dark:bg-[#93000A]/45 text-[#93000A] dark:text-[#FFB4AB] hover:opacity-90 flex items-center justify-center shrink-0"
                                aria-label="Remove option"
                              >
                                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">delete</span>
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[46px] px-6 rounded-full bg-[#6C1530] hover:bg-[#8A2D46] dark:bg-[#FFB2BF] dark:hover:bg-[#FFA8B9] text-white dark:text-[#620C29] text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-60 shadow-sm transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">check_circle</span>
            <span>
              {saving
                ? lang === 'ar'
                  ? 'جاري الحفظ والنشر...'
                  : 'Publishing...'
                : editingSurveyId
                ? lang === 'ar'
                  ? 'حفظ تعديلات الاستبيان'
                  : 'Save Survey Changes'
                : lang === 'ar'
                ? 'نشر الاستبيان وتجهيز الرابط'
                : 'Publish Survey & Generate Link'}
            </span>
          </button>
        </form>

        {/* Surveys Directory & Analytics */}
        <div className="space-y-5">
          <div className="rounded-3xl bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.12)] dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.55)] p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#1C1B1C] dark:text-[#E6E1E2] flex items-center gap-2">
                <span className="material-symbols-outlined text-[20px] text-[#276866] dark:text-[#93D2CF]" aria-hidden="true">
                  share
                </span>
                <span>
                  {lang === 'ar'
                    ? `الاستبيانات المنشورة (${formatNumber(surveys.length, lang)})`
                    : `Published Surveys (${surveys.length})`}
                </span>
              </h2>
            </div>

            {surveys.length === 0 ? (
              <p className="text-xs text-[#554245] dark:text-[#DBC0C3] py-8 text-center">
                {lang === 'ar'
                  ? 'لم يتم إنشاء أي استبيان بعد. أنشئ أول استبيان من النموذج المجاور لمشاركته مع المستخدمين.'
                  : 'No surveys yet. Create your first survey on the left.'}
              </p>
            ) : (
              <div className="space-y-3 max-h-[360px] overflow-y-auto pe-1">
                {surveys.map((s) => {
                  const shareUrl = buildSurveyShareUrl(s.surveyId);
                  const isSelected = resultsSurveyId === s.surveyId;
                  return (
                    <div
                      key={s.surveyId}
                      className={`rounded-2xl border p-4 space-y-3 transition-colors ${
                        isSelected
                          ? 'bg-[#AEEEEB]/30 dark:bg-[#00504E]/35 border-[#276866]/55 dark:border-[#93D2CF]/50'
                          : 'bg-[#F7F2F3] dark:bg-[#201F20] border-[#DBC0C3]/55 dark:border-white/12'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="text-xs sm:text-sm font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                              {lang === 'ar' ? s.titleAr : s.titleEn || s.titleAr}
                            </p>
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                                s.status === 'active'
                                  ? 'bg-[#F8DCDF] dark:bg-[#8A2D46]/45 text-[#6C1530] dark:text-[#FFA8B9]'
                                  : 'bg-[#ECE7E8] dark:bg-white/10 text-[#554245] dark:text-[#DBC0C3]'
                              }`}
                            >
                              {s.status === 'active'
                                ? lang === 'ar'
                                  ? 'نشط'
                                  : 'Active'
                                : lang === 'ar'
                                ? 'مغلق'
                                : 'Closed'}
                            </span>
                            {s.notifyInApp && (
                              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#AEEEEB] dark:bg-[#00504E] text-[#2E6E6C] dark:text-[#93D2CF]">
                                {lang === 'ar' ? 'إشعار التطبيق ✓' : 'App Notified ✓'}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-[#554245] dark:text-[#DBC0C3] break-all">
                            {formatNumber(s.questions.length, lang)} {lang === 'ar' ? 'أسئلة' : 'questions'} ·{' '}
                            <bdi dir="ltr">{shareUrl}</bdi>
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleCopyShareLink(s.surveyId)}
                          className="min-h-[34px] px-3.5 rounded-full bg-[#276866] hover:bg-[#1e5351] dark:bg-[#93D2CF] dark:text-[#003736] text-white text-[11px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                            {copiedId === s.surveyId ? 'check' : 'content_copy'}
                          </span>
                          <span>
                            {copiedId === s.surveyId
                              ? lang === 'ar'
                                ? 'تم نسخ الرابط'
                                : 'Copied!'
                              : lang === 'ar'
                              ? 'نسخ الرابط'
                              : 'Copy Link'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleShareLinkNative(s)}
                          className="min-h-[34px] px-3 rounded-full bg-white dark:bg-[#141314] border border-[#DBC0C3]/65 dark:border-white/15 text-[11px] font-bold text-[#1C1B1C] dark:text-[#E6E1E2] inline-flex items-center gap-1 hover:border-[#6C1530]/40 whitespace-nowrap"
                        >
                          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">share</span>
                          <span>{lang === 'ar' ? 'مشاركة' : 'Share'}</span>
                        </button>
                        {onPreviewSurvey && (
                          <button
                            type="button"
                            onClick={() => onPreviewSurvey(s)}
                            className="min-h-[34px] px-3 rounded-full bg-white dark:bg-[#141314] border border-[#DBC0C3]/65 dark:border-white/15 text-[11px] font-bold text-[#1C1B1C] dark:text-[#E6E1E2] inline-flex items-center gap-1 hover:border-[#6C1530]/40 whitespace-nowrap"
                          >
                            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">visibility</span>
                            <span>{lang === 'ar' ? 'معاينة' : 'Preview'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setResultsSurveyId(s.surveyId)}
                          className={`min-h-[34px] px-3 rounded-full border text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap transition-colors ${
                            isSelected
                              ? 'bg-[#6C1530] dark:bg-[#FFB2BF] border-[#6C1530] dark:border-[#FFB2BF] text-white dark:text-[#620C29]'
                              : 'bg-white dark:bg-[#141314] border-[#DBC0C3]/65 dark:border-white/15 text-[#1C1B1C] dark:text-[#E6E1E2] hover:border-[#6C1530]/40'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">bar_chart</span>
                          <span>{lang === 'ar' ? 'النتائج' : 'Results'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleQuickToggle(s, { notifyInApp: !s.notifyInApp })}
                          className="w-8 h-8 rounded-full bg-white dark:bg-[#141314] border border-[#DBC0C3]/65 dark:border-white/15 flex items-center justify-center hover:border-[#6C1530]/40"
                          title={lang === 'ar' ? 'تبديل إشعار التطبيق' : 'Toggle app notification'}
                          aria-label={lang === 'ar' ? 'تبديل إشعار التطبيق' : 'Toggle app notification'}
                        >
                          <span
                            className={`material-symbols-outlined text-[15px] ${
                              s.notifyInApp ? 'text-[#276866] dark:text-[#93D2CF]' : 'text-[#554245] dark:text-[#DBC0C3]'
                            }`}
                            aria-hidden="true"
                          >
                            {s.notifyInApp ? 'notifications_active' : 'notifications_off'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void handleQuickToggle(s, {
                              status: s.status === 'active' ? 'closed' : 'active',
                            })
                          }
                          className="min-h-[34px] px-3 rounded-full bg-white dark:bg-[#141314] border border-[#DBC0C3]/65 dark:border-white/15 text-[11px] font-semibold text-[#1C1B1C] dark:text-[#E6E1E2] hover:border-[#6C1530]/40 whitespace-nowrap"
                        >
                          {s.status === 'active' ? (lang === 'ar' ? 'إغلاق' : 'Close') : (lang === 'ar' ? 'فتح' : 'Reopen')}
                        </button>
                        <button
                          type="button"
                          onClick={() => loadSurveyIntoForm(s)}
                          className="w-8 h-8 rounded-full bg-white dark:bg-[#141314] border border-[#DBC0C3]/65 dark:border-white/15 flex items-center justify-center text-[#554245] dark:text-[#DBC0C3] hover:text-[#6C1530] dark:hover:text-[#FFB2BF]"
                          aria-label="Edit survey"
                        >
                          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">edit</span>
                        </button>
                        {confirmDeleteId === s.surveyId ? (
                          <button
                            type="button"
                            onClick={() => void handleDeleteSurvey(s.surveyId)}
                            className="min-h-[34px] px-3 rounded-full bg-[#BA1A1A] text-white text-[11px] font-bold whitespace-nowrap"
                          >
                            {lang === 'ar' ? 'تأكيد الحذف' : 'Confirm'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(s.surveyId)}
                            className="w-8 h-8 rounded-full bg-[#FFDAD6] dark:bg-[#93000A]/45 text-[#93000A] dark:text-[#FFB4AB] hover:opacity-90 flex items-center justify-center"
                            aria-label="Delete survey"
                          >
                            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">delete</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Survey Results & Analytics */}
          {selectedResultsSurvey && (
            <div className="rounded-3xl bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.12)] dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.55)] p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#1C1B1C] dark:text-[#E6E1E2] flex items-center gap-2">
                    <span className="material-symbols-outlined text-[18px] text-[#6C1530] dark:text-[#FFB2BF]" aria-hidden="true">
                      analytics
                    </span>
                    <span>
                      {lang === 'ar' ? 'تحليل الإجابات:' : 'Responses:'}{' '}
                      {lang === 'ar'
                        ? selectedResultsSurvey.titleAr
                        : selectedResultsSurvey.titleEn || selectedResultsSurvey.titleAr}
                    </span>
                  </h3>
                  <p className="text-[11px] text-[#554245] dark:text-[#DBC0C3] tabular-nums">
                    {lang === 'ar'
                      ? `إجمالي المشاركين: ${formatNumber(responses.length, lang)} · من التطبيق: ${formatNumber(
                          responses.filter((r) => r.source === 'app').length,
                          lang
                        )} · من الرابط: ${formatNumber(responses.filter((r) => r.source === 'link').length, lang)}`
                      : `Total: ${responses.length} · App: ${responses.filter((r) => r.source === 'app').length} · Link: ${
                          responses.filter((r) => r.source === 'link').length
                        }`}
                  </p>
                </div>
                {responses.length > 0 && (
                  <button
                    type="button"
                    onClick={exportResponsesCsv}
                    className="min-h-[34px] px-3.5 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/65 dark:border-white/15 text-[11px] font-bold text-[#1C1B1C] dark:text-[#E6E1E2] inline-flex items-center gap-1.5 hover:border-[#6C1530]/40"
                  >
                    <span className="material-symbols-outlined text-[15px]" aria-hidden="true">download</span>
                    <span>CSV</span>
                  </button>
                )}
              </div>

              {responses.length === 0 ? (
                <p className="text-xs text-[#554245] dark:text-[#DBC0C3] py-6 text-center">
                  {lang === 'ar' ? 'لا توجد إجابات مسجلة لهذا الاستبيان بعد.' : 'No responses submitted yet.'}
                </p>
              ) : (
                <div className="space-y-4 max-h-[420px] overflow-y-auto pe-1">
                  {selectedResultsSurvey.questions.map((q) => {
                    const qAnswers = responses
                      .map((r) => r.answers.find((a) => a.questionId === q.id)?.answerText || '')
                      .filter(Boolean);

                    if (q.type === 'rating') {
                      const nums = qAnswers
                        .map((a) => Number(a))
                        .filter((n) => Number.isFinite(n) && n >= 1 && n <= 5);
                      const avg =
                        nums.length > 0 ? (nums.reduce((sum, n) => sum + n, 0) / nums.length).toFixed(1) : '0.0';
                      return (
                        <div
                          key={q.id}
                          className="rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/50 dark:border-white/12 p-4 space-y-1.5"
                        >
                          <p className="text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                            {q.promptAr || q.promptEn}
                          </p>
                          <div className="flex items-center gap-2 text-xs font-bold text-[#6C1530] dark:text-[#FFB2BF] tabular-nums">
                            <span className="material-symbols-outlined material-symbol-filled text-[16px]" aria-hidden="true">
                              star
                            </span>
                            <span>
                              {avg} / 5 ({formatNumber(nums.length, lang)} {lang === 'ar' ? 'تقييم' : 'ratings'})
                            </span>
                          </div>
                        </div>
                      );
                    }

                    if (q.type === 'single' || q.type === 'multiple') {
                      const counts = new Map<string, number>();
                      q.options.forEach((opt) => counts.set(opt, 0));
                      qAnswers.forEach((ans) => {
                        const parts = q.type === 'multiple' ? ans.split(' | ').map((s) => s.trim()) : [ans.trim()];
                        parts.forEach((p) => {
                          if (!p) return;
                          counts.set(p, (counts.get(p) || 0) + 1);
                        });
                      });
                      const totalVotes = Math.max(1, Array.from(counts.values()).reduce((s, c) => s + c, 0));
                      return (
                        <div
                          key={q.id}
                          className="rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/50 dark:border-white/12 p-4 space-y-2.5"
                        >
                          <p className="text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                            {q.promptAr || q.promptEn}
                          </p>
                          <div className="space-y-2">
                            {Array.from(counts.entries()).map(([opt, count]) => {
                              const pct = Math.round((count / totalVotes) * 100);
                              return (
                                <div key={opt} className="space-y-1 text-[11px]">
                                  <div className="flex items-center justify-between text-[#1C1B1C] dark:text-[#E6E1E2]">
                                    <span>{opt}</span>
                                    <span className="font-mono font-bold tabular-nums text-[#6C1530] dark:text-[#FFB2BF]">
                                      {formatNumber(count, lang)} ({pct}%)
                                    </span>
                                  </div>
                                  <progress
                                    value={count}
                                    max={totalVotes}
                                    className="w-full h-2 rounded-full overflow-hidden accent-[#6C1530] dark:accent-[#FFB2BF] [&::-webkit-progress-bar]:bg-[#6C1530]/12 dark:[&::-webkit-progress-bar]:bg-white/10 [&::-webkit-progress-bar]:rounded-full [&::-webkit-progress-value]:bg-[#6C1530] dark:[&::-webkit-progress-value]:bg-[#FFB2BF] [&::-webkit-progress-value]:rounded-full [&::-moz-progress-bar]:bg-[#6C1530]"
                                  />
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={q.id}
                        className="rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/50 dark:border-white/12 p-4 space-y-2"
                      >
                        <p className="text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                          {q.promptAr || q.promptEn}
                        </p>
                        <div className="space-y-1.5 max-h-36 overflow-y-auto">
                          {qAnswers.slice(0, 20).map((txt, idx) => (
                            <p
                              key={`${q.id}_txt_${idx}`}
                              className="text-[11px] bg-white dark:bg-[#141314] text-[#1C1B1C] dark:text-[#E6E1E2] rounded-xl px-3 py-2 border border-[#DBC0C3]/45 dark:border-white/10"
                            >
                              {txt}
                            </p>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
