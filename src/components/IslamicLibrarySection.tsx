import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  HelpCircle,
  RefreshCw,
  RotateCcw,
  ScrollText,
  Search,
  Sparkles,
  XCircle,
} from 'lucide-react';
import {
  IslamicLibraryBundle,
  Language,
  RifqNameOfAllah,
} from '../types/nour';
import { formatNumber } from '../i18n/translations';
import { HADITH_CATEGORY_LABELS } from '../services/islamicLibraryService';
import { stripArabicDiacritics } from '../services/quranApi';

type KnowledgeSubTab = 'names' | 'hadith' | 'guides' | 'why';
type GuideSubTab = 'prayer' | 'wudu' | 'mistakes' | 'faqs' | 'quiz';

interface IslamicLibrarySectionProps {
  lang: Language;
  bundle: IslamicLibraryBundle | null;
  loading: boolean;
  refreshing: boolean;
  lastSyncMs: number;
  onRefreshNow: () => void;
  onOpenSurahAyah?: (surahNumber: number, ayahNumber: number) => void;
}

function normalizeQuery(text: string): string {
  return stripArabicDiacritics(text || '').toLowerCase().trim();
}

export const IslamicLibrarySection: React.FC<IslamicLibrarySectionProps> = ({
  lang,
  bundle,
  loading,
  refreshing,
  lastSyncMs,
  onRefreshNow,
  onOpenSurahAyah,
}) => {
  const [subTab, setSubTab] = useState<KnowledgeSubTab>('names');
  const [guideTab, setGuideTab] = useState<GuideSubTab>('prayer');

  // 99 Names state
  const [namesQuery, setNamesQuery] = useState('');
  const [namesOnlyWithVerse, setNamesOnlyWithVerse] = useState(false);
  const [expandedNameId, setExpandedNameId] = useState<string | null>(null);

  // Hadith state
  const [hadithQuery, setHadithQuery] = useState('');
  const [hadithCat, setHadithCat] = useState<string>('all');
  const [expandedHadithId, setExpandedHadithId] = useState<string | null>(null);
  const [copiedHadithId, setCopiedHadithId] = useState<string | null>(null);

  // Worship guides interactive state
  const [checkedSteps, setCheckedSteps] = useState<Record<string, boolean>>({});
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});

  // Why Encyclopedia state
  const [whyQuery, setWhyQuery] = useState('');
  const [expandedWhyId, setExpandedWhyId] = useState<string | null>(null);

  const namesList = useMemo(() => {
    const all = bundle?.namesOfAllah || [];
    const q = normalizeQuery(namesQuery);
    return all.filter((item) => {
      if (namesOnlyWithVerse && !item.quranVerse) return false;
      if (!q) return true;
      const hay = normalizeQuery(
        `${item.nameArabic} ${item.meaningShort} ${item.explanation} ${item.meaningNature}`
      );
      return hay.includes(q);
    });
  }, [bundle?.namesOfAllah, namesQuery, namesOnlyWithVerse]);

  const hadithCategories = useMemo(() => {
    const all = bundle?.hadiths || [];
    const seen = new Set<string>();
    all.forEach((h) => {
      if (h.categoryId) seen.add(h.categoryId);
    });
    return Array.from(seen);
  }, [bundle?.hadiths]);

  const filteredHadiths = useMemo(() => {
    const all = bundle?.hadiths || [];
    const q = normalizeQuery(hadithQuery);
    return all.filter((h) => {
      if (hadithCat !== 'all' && h.categoryId !== hadithCat) return false;
      if (!q) return true;
      const hay = normalizeQuery(`${h.textAr} ${h.explanationAr} ${h.narrator} ${h.reference}`);
      return hay.includes(q);
    });
  }, [bundle?.hadiths, hadithCat, hadithQuery]);

  const filteredWhy = useMemo(() => {
    const all = [...(bundle?.whyEntries || [])].sort(
      (a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)
    );
    const q = normalizeQuery(whyQuery);
    if (!q) return all;
    return all.filter((w) =>
      normalizeQuery(`${w.title} ${w.question} ${w.summary} ${w.category || ''}`).includes(q)
    );
  }, [bundle?.whyEntries, whyQuery]);

  const worshipGuides = bundle?.worshipGuides;
  const prayerSteps = useMemo(
    () =>
      [...(worshipGuides?.prayerSteps || [])]
        .filter((s) => s.is_active !== false)
        .sort((a, b) => (a.sort_order ?? a.step_number) - (b.sort_order ?? b.step_number)),
    [worshipGuides?.prayerSteps]
  );
  const wuduSteps = useMemo(
    () =>
      [...(worshipGuides?.wuduSteps || [])]
        .filter((s) => s.is_active !== false)
        .sort((a, b) => (a.sort_order ?? a.step_number) - (b.sort_order ?? b.step_number)),
    [worshipGuides?.wuduSteps]
  );
  const wuduMistakes = useMemo(
    () =>
      [...(worshipGuides?.wuduMistakes || [])]
        .filter((m) => m.is_active !== false)
        .sort((a, b) => (a.sort_order ?? 99) - (b.sort_order ?? 99)),
    [worshipGuides?.wuduMistakes]
  );
  const wuduFaqs = useMemo(
    () =>
      [...(worshipGuides?.wuduFaqs || [])]
        .filter((f) => f.is_active !== false)
        .sort((a, b) => (a.sort_order ?? 99) - (b.sort_order ?? 99)),
    [worshipGuides?.wuduFaqs]
  );
  const wuduRulings = useMemo(
    () =>
      [...(worshipGuides?.wuduRulings || [])]
        .filter((r) => r.is_active !== false)
        .sort((a, b) => (a.sort_order ?? 99) - (b.sort_order ?? 99)),
    [worshipGuides?.wuduRulings]
  );
  const wuduQuizzes = useMemo(
    () =>
      [...(worshipGuides?.wuduQuizzes || [])]
        .filter((q) => q.is_active !== false)
        .sort((a, b) => (a.sort_order ?? 99) - (b.sort_order ?? 99)),
    [worshipGuides?.wuduQuizzes]
  );

  const quizScore = useMemo(() => {
    let answered = 0;
    let correct = 0;
    wuduQuizzes.forEach((q) => {
      const key = String(q.id);
      if (typeof quizAnswers[key] === 'number') {
        answered += 1;
        if (quizAnswers[key] === q.correct_option_index) correct += 1;
      }
    });
    return { answered, correct, total: wuduQuizzes.length };
  }, [wuduQuizzes, quizAnswers]);

  const lastSyncText = useMemo(() => {
    if (!lastSyncMs && !bundle?.syncedAt) {
      return lang === 'ar' ? 'محفوظ محلياً للعمل دون إنترنت' : 'Saved offline locally';
    }
    const dt = new Date(lastSyncMs || bundle?.syncedAt || Date.now());
    const datePart = dt.toLocaleDateString(lang === 'ar' ? 'ar-SA' : 'en-US', {
      month: 'short',
      day: 'numeric',
    });
    return lang === 'ar'
      ? `محفوظ تلقائياً دون إنترنت · آخر مزامنة ${datePart}`
      : `Saved offline · Synced ${datePart}`;
  }, [lastSyncMs, bundle?.syncedAt, lang]);

  const handleCopyHadith = async (id: string, textAr: string, reference: string) => {
    try {
      await navigator.clipboard.writeText(`${textAr}\n[${reference}]`);
      setCopiedHadithId(id);
      window.setTimeout(() => setCopiedHadithId(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  if (loading && !bundle) {
    return (
      <section className="rounded-[28px] bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 p-8 text-center">
        <p className="text-sm font-semibold text-[#554245] dark:text-[#DBC0C3]">
          {lang === 'ar' ? 'جارٍ تحضير الموسوعة الإسلامية وحفظها دون إنترنت...' : 'Preparing offline Islamic library...'}
        </p>
      </section>
    );
  }

  return (
    <section className="rounded-[28px] bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.12)] dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.5)] p-4 sm:p-6 space-y-5">
      {/* Header & Offline Save Status */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#DBC0C3]/35 dark:border-white/10">
        <div className="space-y-0.5">
          <h2 className="text-lg sm:text-xl font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
            {lang === 'ar' ? 'الموسوعة الإسلامية والأدلة' : 'Islamic Knowledge & Guides'}
          </h2>
          <p className="text-xs text-[#554245] dark:text-[#DBC0C3] tabular-nums">
            {lastSyncText}
          </p>
        </div>

        <button
          type="button"
          onClick={onRefreshNow}
          disabled={refreshing}
          className="min-h-[44px] px-4 py-2 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/60 dark:border-white/12 text-xs font-bold text-[#6C1530] dark:text-[#FFB2BF] flex items-center gap-2 hover:border-[#6C1530]/45 transition-colors whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          <span>{refreshing ? (lang === 'ar' ? 'جارٍ التحديث...' : 'Syncing...') : (lang === 'ar' ? 'تحديث وحفظ أوفلاين' : 'Sync Offline')}</span>
        </button>
      </div>

      {/* Sub-navigation tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {(
          [
            {
              id: 'names',
              label: lang === 'ar' ? `أسماء الله (${formatNumber(bundle?.namesOfAllah.length || 99, lang)})` : `99 Names`,
              icon: Sparkles,
            },
            {
              id: 'hadith',
              label: lang === 'ar' ? `الأحاديث (${formatNumber(bundle?.hadiths.length || 100, lang)})` : `Hadiths`,
              icon: ScrollText,
            },
            {
              id: 'guides',
              label: lang === 'ar' ? 'دليل الصلاة والوضوء' : 'Prayer & Wudu',
              icon: BookOpen,
            },
            {
              id: 'why',
              label: lang === 'ar' ? `موسوعة لماذا (${formatNumber(bundle?.whyEntries.length || 16, lang)})` : `Why Encyclopedia`,
              icon: HelpCircle,
            },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = subTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSubTab(item.id)}
              className={`min-h-[44px] px-4 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29]'
                  : 'bg-[#F7F2F3] dark:bg-[#201F20] text-[#554245] dark:text-[#DBC0C3] hover:text-[#1C1B1C] dark:hover:text-[#E6E1E2]'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* 1. 99 Names of Allah */}
      {subTab === 'names' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-[#887275] absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={namesQuery}
                onChange={(e) => setNamesQuery(e.target.value)}
                placeholder={lang === 'ar' ? 'ابحث في أسماء الله الحسنى أو معانيها...' : 'Search Names of Allah...'}
                className="w-full min-h-[44px] ps-10 pe-4 rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/55 dark:border-white/12 text-sm text-[#1C1B1C] dark:text-[#E6E1E2] placeholder:text-[#887275] focus:outline-none focus:border-[#6C1530]"
              />
            </div>

            <button
              type="button"
              onClick={() => setNamesOnlyWithVerse((v) => !v)}
              className={`min-h-[44px] px-4 py-2 rounded-2xl border text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                namesOnlyWithVerse
                  ? 'bg-[#276866] dark:bg-[#93D2CF] text-white dark:text-[#003736] border-transparent'
                  : 'bg-[#F7F2F3] dark:bg-[#201F20] text-[#554245] dark:text-[#DBC0C3] border-[#DBC0C3]/55 dark:border-white/12'
              }`}
            >
              {lang === 'ar' ? 'المرتبطة بآية قرآنية فقط' : 'With Quran Verse Only'}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {namesList.map((item: RifqNameOfAllah) => {
              const isOpen = expandedNameId === item.id;
              return (
                <article
                  key={item.id}
                  className="rounded-2xl border border-[#DBC0C3]/50 dark:border-white/10 bg-[#F7F2F3]/85 dark:bg-[#201F20]/88 p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="font-quran text-2xl font-bold text-[#6C1530] dark:text-[#FFB2BF]">
                        {item.nameArabic}
                      </h3>
                      <span className="text-xs font-semibold text-[#554245] dark:text-[#DBC0C3] tabular-nums">
                        {formatNumber(item.number, lang)} · {item.meaningNature}
                      </span>
                    </div>

                    <p className="text-sm leading-relaxed text-[#1C1B1C] dark:text-[#E6E1E2]">
                      {item.meaningShort}
                    </p>

                    {isOpen && (
                      <div className="pt-2 border-t border-[#DBC0C3]/35 dark:border-white/10 space-y-2.5">
                        <p className="text-xs leading-7 text-[#554245] dark:text-[#DBC0C3]">
                          {item.explanation}
                        </p>

                        {item.quranVerse && (
                          <div className="rounded-xl bg-white/80 dark:bg-[#141314]/80 border border-[#DBC0C3]/45 dark:border-white/10 p-3 space-y-2">
                            <p className="font-quran text-lg leading-[1.85] text-[#1C1B1C] dark:text-[#E6E1E2]">
                              ﴿{item.quranVerse.textAr}﴾
                            </p>
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <span className="text-[#554245] dark:text-[#DBC0C3] tabular-nums">
                                {item.quranVerse.surahNameAr} · {formatNumber(item.quranVerse.ayah, lang)}
                              </span>
                              {onOpenSurahAyah && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onOpenSurahAyah(item.quranVerse!.surah, item.quranVerse!.ayah)
                                  }
                                  className="min-h-[36px] px-3 py-1 rounded-full bg-[#276866] dark:bg-[#93D2CF] text-white dark:text-[#003736] font-bold hover:opacity-90 whitespace-nowrap"
                                >
                                  {lang === 'ar' ? 'افتح في المصحف' : 'Open in Mushaf'}
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#DBC0C3]/30 dark:border-white/10">
                    <button
                      type="button"
                      onClick={() => setExpandedNameId(isOpen ? null : item.id)}
                      className="min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-bold text-[#6C1530] dark:text-[#FFB2BF] hover:bg-[#F8DCDF]/45 dark:hover:bg-white/6 flex items-center gap-1 whitespace-nowrap"
                    >
                      <span>{isOpen ? (lang === 'ar' ? 'إخفاء الشرح' : 'Less') : (lang === 'ar' ? 'الشرح والآية' : 'Details & Verse')}</span>
                      <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                    </button>

                    {!isOpen && item.quranVerse && onOpenSurahAyah && (
                      <button
                        type="button"
                        onClick={() => onOpenSurahAyah(item.quranVerse!.surah, item.quranVerse!.ayah)}
                        className="min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-bold text-[#276866] dark:text-[#93D2CF] hover:bg-[#AEEEEB]/30 whitespace-nowrap"
                      >
                        {item.quranVerse.surahNameAr}: {formatNumber(item.quranVerse.ayah, lang)}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          {namesList.length === 0 && (
            <p className="text-center text-sm text-[#554245] dark:text-[#DBC0C3] py-8">
              {lang === 'ar' ? 'لا توجد نتائج مطابقة للبحث.' : 'No matching names found.'}
            </p>
          )}
        </div>
      )}

      {/* 2. 100 Hadiths */}
      {subTab === 'hadith' && (
        <div className="space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-[#887275] absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={hadithQuery}
              onChange={(e) => setHadithQuery(e.target.value)}
              placeholder={lang === 'ar' ? 'ابحث في نص الحديث أو الراوي أو الشرح...' : 'Search hadiths, narrator, or explanation...'}
              className="w-full min-h-[44px] ps-10 pe-4 rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/55 dark:border-white/12 text-sm text-[#1C1B1C] dark:text-[#E6E1E2] placeholder:text-[#887275] focus:outline-none focus:border-[#6C1530]"
            />
          </div>

          {/* Hadith category filters */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setHadithCat('all')}
              className={`min-h-[40px] px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                hadithCat === 'all'
                  ? 'bg-[#276866] dark:bg-[#93D2CF] text-white dark:text-[#003736]'
                  : 'bg-[#F7F2F3] dark:bg-[#201F20] text-[#554245] dark:text-[#DBC0C3]'
              }`}
            >
              {lang === 'ar' ? `الكل (${formatNumber(bundle?.hadiths.length || 0, lang)})` : `All (${bundle?.hadiths.length || 0})`}
            </button>
            {hadithCategories.map((catId) => {
              const label = HADITH_CATEGORY_LABELS[catId]?.[lang === 'ar' ? 'ar' : 'en'] || catId;
              const active = hadithCat === catId;
              return (
                <button
                  key={catId}
                  type="button"
                  onClick={() => setHadithCat(catId)}
                  className={`min-h-[40px] px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-[#276866] dark:bg-[#93D2CF] text-white dark:text-[#003736]'
                      : 'bg-[#F7F2F3] dark:bg-[#201F20] text-[#554245] dark:text-[#DBC0C3]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {filteredHadiths.map((h) => {
              const isOpen = expandedHadithId === h.id;
              const catLabel = HADITH_CATEGORY_LABELS[h.categoryId]?.[lang === 'ar' ? 'ar' : 'en'] || h.categoryId;
              return (
                <article
                  key={h.id}
                  className="rounded-2xl border border-[#DBC0C3]/50 dark:border-white/10 bg-[#F7F2F3]/85 dark:bg-[#201F20]/88 p-4 sm:p-5 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2.5">
                    <p className="text-xs font-semibold text-[#554245] dark:text-[#DBC0C3]">
                      {catLabel} · {h.narrator}
                    </p>
                    <p className="font-quran text-xl leading-[1.95] text-[#1C1B1C] dark:text-[#E6E1E2]">
                      «{h.textAr}»
                    </p>
                    {isOpen && (
                      <div className="pt-2.5 border-t border-[#DBC0C3]/35 dark:border-white/10 space-y-1.5">
                        <p className="text-xs font-bold text-[#6C1530] dark:text-[#FFB2BF]">
                          {lang === 'ar' ? 'شرح الحديث' : 'Explanation'}
                        </p>
                        <p className="text-sm leading-7 text-[#554245] dark:text-[#DBC0C3]">
                          {h.explanationAr}
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[#DBC0C3]/35 dark:border-white/10 text-xs">
                    <span className="text-[#554245] dark:text-[#DBC0C3] font-medium truncate max-w-[230px]">
                      {h.reference}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleCopyHadith(h.id, h.textAr, h.reference)}
                        className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white/80 dark:bg-[#141314]/70 border border-[#DBC0C3]/45 dark:border-white/10 font-bold text-[#554245] dark:text-[#DBC0C3] flex items-center gap-1 whitespace-nowrap"
                      >
                        {copiedHadithId === h.id ? <Check className="w-3.5 h-3.5 text-[#276866]" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedHadithId === h.id ? (lang === 'ar' ? 'تم النسخ' : 'Copied') : (lang === 'ar' ? 'نسخ' : 'Copy')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setExpandedHadithId(isOpen ? null : h.id)}
                        className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#F8DCDF]/65 dark:bg-[#8A2D46]/45 font-bold text-[#6C1530] dark:text-[#FFB2BF] whitespace-nowrap"
                      >
                        {isOpen ? (lang === 'ar' ? 'إخفاء الشرح' : 'Hide') : (lang === 'ar' ? 'الشرح' : 'Explain')}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. Prayer & Wudu Guides + Interactive Quiz */}
      {subTab === 'guides' && (
        <div className="space-y-4">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {(
              [
                { id: 'prayer', label: lang === 'ar' ? `خطوات الصلاة (${formatNumber(prayerSteps.length, lang)})` : `Prayer Steps` },
                { id: 'wudu', label: lang === 'ar' ? `خطوات الوضوء (${formatNumber(wuduSteps.length, lang)})` : `Wudu Steps` },
                { id: 'mistakes', label: lang === 'ar' ? `أخطاء شائعة (${formatNumber(wuduMistakes.length, lang)})` : `Common Mistakes` },
                { id: 'faqs', label: lang === 'ar' ? `أسئلة وأحكام (${formatNumber(wuduFaqs.length + wuduRulings.length, lang)})` : `FAQs & Rulings` },
                { id: 'quiz', label: lang === 'ar' ? `اختبار الوضوء (${formatNumber(wuduQuizzes.length, lang)})` : `Wudu Quiz` },
              ] as const
            ).map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setGuideTab(g.id)}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                  guideTab === g.id
                    ? 'bg-[#276866] dark:bg-[#93D2CF] text-white dark:text-[#003736]'
                    : 'bg-[#F7F2F3] dark:bg-[#201F20] text-[#554245] dark:text-[#DBC0C3]'
                }`}
              >
                {g.label}
              </button>
            ))}
          </div>

          {(guideTab === 'prayer' || guideTab === 'wudu') && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {(guideTab === 'prayer' ? prayerSteps : wuduSteps).map((step) => {
                const checkPrefix = `${guideTab}_${step.id}`;
                return (
                  <article
                    key={checkPrefix}
                    className="rounded-2xl border border-[#DBC0C3]/50 dark:border-white/10 bg-[#F7F2F3]/85 dark:bg-[#201F20]/88 p-4 sm:p-5 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-0.5">
                        <p className="text-xs font-semibold text-[#554245] dark:text-[#DBC0C3] tabular-nums">
                          {lang === 'ar' ? `الخطوة ${formatNumber(step.step_number, lang)}` : `Step ${step.step_number}`}
                          {step.repetitions ? ` · ${step.repetitions}` : ''}
                          {step.is_pillar ? (lang === 'ar' ? ' · ركن' : ' · Pillar') : ''}
                        </p>
                        <h3 className="text-base font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                          {step.title}
                        </h3>
                      </div>
                    </div>

                    <p className="text-sm leading-7 text-[#554245] dark:text-[#DBC0C3]">
                      {step.description}
                    </p>

                    {step.dhikr_ar && (
                      <div className="rounded-xl bg-white/80 dark:bg-[#141314]/80 border border-[#DBC0C3]/40 dark:border-white/10 p-3">
                        <p className="font-quran text-lg leading-[1.85] text-[#6C1530] dark:text-[#FFB2BF]">
                          {step.dhikr_ar}
                        </p>
                      </div>
                    )}

                    {Array.isArray(step.checklist) && step.checklist.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        {step.checklist.map((line, idx) => {
                          const key = `${checkPrefix}_${idx}`;
                          const checked = Boolean(checkedSteps[key]);
                          return (
                            <button
                              key={key}
                              type="button"
                              onClick={() =>
                                setCheckedSteps((prev) => ({ ...prev, [key]: !prev[key] }))
                              }
                              className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-white/70 dark:bg-[#141314]/65 border border-[#DBC0C3]/35 dark:border-white/10 flex items-center gap-2.5 text-start text-xs text-[#1C1B1C] dark:text-[#E6E1E2]"
                            >
                              <span
                                className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 border ${
                                  checked
                                    ? 'bg-[#276866] border-[#276866] text-white'
                                    : 'border-[#887275]/50'
                                }`}
                              >
                                {checked && <Check className="w-3.5 h-3.5" />}
                              </span>
                              <span className={checked ? 'line-through opacity-70' : ''}>{line}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}

          {guideTab === 'mistakes' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {wuduMistakes.map((m) => (
                <article
                  key={m.id}
                  className="rounded-2xl border border-[#DBC0C3]/50 dark:border-white/10 bg-[#F7F2F3]/85 dark:bg-[#201F20]/88 p-4 sm:p-5 space-y-2.5"
                >
                  <h3 className="text-base font-bold text-[#6C1530] dark:text-[#FFB2BF]">{m.title}</h3>
                  <p className="text-sm leading-6 text-[#554245] dark:text-[#DBC0C3]">{m.description}</p>
                  <div className="rounded-xl bg-[#AEEEEB]/30 dark:bg-[#00504E]/35 border border-[#276866]/25 dark:border-[#93D2CF]/25 p-3">
                    <p className="text-xs font-bold text-[#276866] dark:text-[#93D2CF] mb-1">
                      {lang === 'ar' ? 'التصحيح الصحيح' : 'Correction'}
                    </p>
                    <p className="text-sm leading-6 text-[#1C1B1C] dark:text-[#E6E1E2]">{m.correction}</p>
                  </div>
                </article>
              ))}
            </div>
          )}

          {guideTab === 'faqs' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {wuduRulings.map((r) => (
                  <article
                    key={r.id}
                    className="rounded-2xl border border-[#DBC0C3]/50 dark:border-white/10 bg-[#F7F2F3]/85 dark:bg-[#201F20]/88 p-4 space-y-2"
                  >
                    <h3 className="text-sm font-bold text-[#276866] dark:text-[#93D2CF]">{r.title}</h3>
                    <p className="text-sm leading-6 text-[#1C1B1C] dark:text-[#E6E1E2]">{r.description}</p>
                    {r.hadith_reference && (
                      <p className="text-xs text-[#554245] dark:text-[#DBC0C3] pt-1 border-t border-[#DBC0C3]/35 dark:border-white/10">
                        {r.hadith_reference}
                      </p>
                    )}
                  </article>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {wuduFaqs.map((f) => (
                  <article
                    key={f.id}
                    className="rounded-2xl border border-[#DBC0C3]/50 dark:border-white/10 bg-white/80 dark:bg-[#141314]/70 p-4 space-y-2"
                  >
                    <h3 className="text-sm font-bold text-[#6C1530] dark:text-[#FFB2BF]">{f.question}</h3>
                    <p className="text-sm leading-6 text-[#1C1B1C] dark:text-[#E6E1E2]">{f.answer}</p>
                    {f.source && (
                      <p className="text-xs text-[#554245] dark:text-[#DBC0C3]">{f.source}</p>
                    )}
                  </article>
                ))}
              </div>
            </div>
          )}

          {guideTab === 'quiz' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/50 dark:border-white/12 px-4 py-3">
                <p className="text-sm font-bold text-[#1C1B1C] dark:text-[#E6E1E2] tabular-nums">
                  {lang === 'ar'
                    ? `النتيجة: ${formatNumber(quizScore.correct, lang)} من ${formatNumber(quizScore.total, lang)} · أُجيب عن ${formatNumber(quizScore.answered, lang)}`
                    : `Score: ${quizScore.correct}/${quizScore.total} · Answered ${quizScore.answered}`}
                </p>
                <button
                  type="button"
                  onClick={() => setQuizAnswers({})}
                  className="min-h-[40px] px-3.5 py-1.5 rounded-full bg-white dark:bg-[#141314] border border-[#DBC0C3]/60 dark:border-white/12 text-xs font-bold text-[#6C1530] dark:text-[#FFB2BF] flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{lang === 'ar' ? 'إعادة الاختبار' : 'Reset Quiz'}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {wuduQuizzes.map((q, qIdx) => {
                  const qKey = String(q.id);
                  const chosen = quizAnswers[qKey];
                  const hasAnswered = typeof chosen === 'number';
                  return (
                    <article
                      key={qKey}
                      className="rounded-2xl border border-[#DBC0C3]/50 dark:border-white/10 bg-[#F7F2F3]/85 dark:bg-[#201F20]/88 p-4 sm:p-5 space-y-3"
                    >
                      <h3 className="text-sm sm:text-base font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                        {formatNumber(qIdx + 1, lang)}. {q.question}
                      </h3>

                      <div className="space-y-2">
                        {q.options.map((opt, optIdx) => {
                          const isChosen = chosen === optIdx;
                          const isCorrect = q.correct_option_index === optIdx;
                          let style =
                            'bg-white/85 dark:bg-[#141314]/80 border-[#DBC0C3]/50 dark:border-white/10 text-[#1C1B1C] dark:text-[#E6E1E2] hover:border-[#6C1530]/45';
                          if (hasAnswered) {
                            if (isCorrect) {
                              style =
                                'bg-[#AEEEEB]/55 dark:bg-[#00504E]/55 border-[#276866] dark:border-[#93D2CF] text-[#003736] dark:text-[#E6E1E2] font-bold';
                            } else if (isChosen) {
                              style =
                                'bg-[#FFDAD6]/75 dark:bg-[#93000A]/45 border-[#BA1A1A] text-[#93000A] dark:text-[#FFDAD6] font-bold';
                            } else {
                              style =
                                'bg-white/45 dark:bg-[#141314]/45 border-[#DBC0C3]/30 dark:border-white/5 text-[#887275] opacity-75';
                            }
                          }
                          return (
                            <button
                              key={optIdx}
                              type="button"
                              disabled={hasAnswered}
                              onClick={() =>
                                setQuizAnswers((prev) => ({ ...prev, [qKey]: optIdx }))
                              }
                              className={`w-full min-h-[44px] px-3.5 py-2 rounded-xl border text-xs sm:text-sm text-start flex items-center justify-between gap-2 transition-colors ${style}`}
                            >
                              <span>{opt}</span>
                              {hasAnswered && isCorrect && (
                                <span className="flex items-center gap-1 shrink-0 text-xs">
                                  <CheckCircle2 className="w-4 h-4" />
                                  <span>{lang === 'ar' ? 'صحيح' : 'Correct'}</span>
                                </span>
                              )}
                              {hasAnswered && isChosen && !isCorrect && (
                                <span className="flex items-center gap-1 shrink-0 text-xs">
                                  <XCircle className="w-4 h-4" />
                                  <span>{lang === 'ar' ? 'خطأ' : 'Wrong'}</span>
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {hasAnswered && q.explanation && (
                        <p className="text-xs leading-6 text-[#554245] dark:text-[#DBC0C3] pt-2 border-t border-[#DBC0C3]/35 dark:border-white/10">
                          {q.explanation}
                        </p>
                      )}
                    </article>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 4. Why Encyclopedia */}
      {subTab === 'why' && (
        <div className="space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-[#887275] absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={whyQuery}
              onChange={(e) => setWhyQuery(e.target.value)}
              placeholder={lang === 'ar' ? 'ابحث في موسوعة لماذا (الحكمة من العبادات)...' : 'Search Why Encyclopedia...'}
              className="w-full min-h-[44px] ps-10 pe-4 rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/55 dark:border-white/12 text-sm text-[#1C1B1C] dark:text-[#E6E1E2] placeholder:text-[#887275] focus:outline-none focus:border-[#6C1530]"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {filteredWhy.map((entry) => {
              const isOpen = expandedWhyId === entry.id;
              return (
                <article
                  key={entry.id}
                  className="rounded-2xl border border-[#DBC0C3]/50 dark:border-white/10 bg-[#F7F2F3]/85 dark:bg-[#201F20]/88 p-4 sm:p-5 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2.5">
                    <p className="text-xs font-semibold text-[#554245] dark:text-[#DBC0C3] tabular-nums">
                      {entry.category || (lang === 'ar' ? 'موسوعة المعاني' : 'Wisdom')}
                      {entry.readTimeMinutes
                        ? ` · ${formatNumber(entry.readTimeMinutes, lang)} ${lang === 'ar' ? 'دقائق قراءة' : 'min read'}`
                        : ''}
                    </p>
                    <h3 className="text-base sm:text-lg font-bold text-[#6C1530] dark:text-[#FFB2BF]">
                      {entry.title}
                    </h3>
                    <p className="text-xs font-semibold text-[#276866] dark:text-[#93D2CF]">
                      {entry.question}
                    </p>
                    <p className="text-sm leading-7 text-[#1C1B1C] dark:text-[#E6E1E2]">
                      {entry.summary}
                    </p>

                    {isOpen && (
                      <div className="pt-3 border-t border-[#DBC0C3]/35 dark:border-white/10 space-y-3">
                        <p className="text-sm leading-7 whitespace-pre-line text-[#554245] dark:text-[#DBC0C3]">
                          {entry.detailedAnswer}
                        </p>

                        {entry.quoteText && (
                          <div className="rounded-xl bg-white/80 dark:bg-[#141314]/80 border border-[#DBC0C3]/45 dark:border-white/10 p-3 space-y-1">
                            <p className="font-quran text-lg leading-[1.85] text-[#1C1B1C] dark:text-[#E6E1E2]">
                              {entry.quoteText}
                            </p>
                            {entry.quoteSource && (
                              <p className="text-xs text-[#554245] dark:text-[#DBC0C3]">
                                {entry.quoteSource}
                              </p>
                            )}
                          </div>
                        )}

                        {Array.isArray(entry.sources) && entry.sources.length > 0 && (
                          <div className="space-y-1">
                            <p className="text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                              {lang === 'ar' ? 'المصادر والمراجع' : 'Sources'}
                            </p>
                            <ul className="space-y-1 text-xs text-[#554245] dark:text-[#DBC0C3]">
                              {entry.sources.map((src, sIdx) => (
                                <li key={sIdx}>
                                  {src.title}
                                  {src.author ? ` — ${src.author}` : ''}
                                  {src.reference ? ` (${src.reference})` : ''}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setExpandedWhyId(isOpen ? null : entry.id)}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-white/80 dark:bg-[#141314]/75 border border-[#DBC0C3]/45 dark:border-white/10 text-xs font-bold text-[#6C1530] dark:text-[#FFB2BF] flex items-center justify-center gap-1.5 self-start"
                  >
                    <span>{isOpen ? (lang === 'ar' ? 'إغلاق المقال' : 'Collapse') : (lang === 'ar' ? 'قراءة الإجابة الكاملة' : 'Read Full Answer')}</span>
                    <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                  </button>
                </article>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};
