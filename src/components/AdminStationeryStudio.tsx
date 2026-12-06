import React, { useEffect, useMemo, useState } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignRight,
  Calendar,
  Check,
  Eraser,
  FileText,
  Hash,
  Minus,
  Palette,
  Plus,
  Printer,
  RotateCcw,
  Sparkles,
  Stamp,
  Type,
  User,
} from 'lucide-react';
const nourLogo = '/assets/aistudio/1000510656_59c81d11.png';
import { Language } from '../types/nour';

interface AdminStationeryStudioProps {
  lang: Language;
}

type CalligraphyFontId = 'ruqaa' | 'amiri' | 'scheherazade' | 'kufi' | 'cairo';
type PaperThemeId = 'parchment' | 'emeraldHeader' | 'minimalWhite';
type TextAlignId = 'right' | 'center' | 'justify';
type InkToneId = 'charcoal' | 'emerald' | 'sepia';
type TemplatePresetId = 'statement' | 'certificate' | 'letter' | 'blank';

interface StationeryDraft {
  templateId: TemplatePresetId;
  fontId: CalligraphyFontId;
  fontSizeStep: number; // index into FONT_SIZE_CLASSES
  lineHeightStep: number; // index into LINE_HEIGHT_CLASSES
  textAlign: TextAlignId;
  inkTone: InkToneId;
  paperTheme: PaperThemeId;
  showBasmala: boolean;
  showWatermark: boolean;
  showStamp: boolean;
  showSignature: boolean;
  showFooterInfo: boolean;
  documentTitle: string;
  departmentLine: string;
  recipientLine: string;
  referenceNumber: string;
  dateLabel: string;
  bodyText: string;
  signerTitle: string;
  signerName: string;
}

const STORAGE_KEY = 'nour_admin_stationery_draft_v1';

const FONT_OPTIONS: {
  id: CalligraphyFontId;
  nameAr: string;
  nameEn: string;
  sampleAr: string;
  className: string;
}[] = [
  {
    id: 'ruqaa',
    nameAr: 'خط الرقعة المميز',
    nameEn: 'Aref Ruqaa',
    sampleAr: 'نور للقرآن الكريم',
    className: "font-['Aref_Ruqaa','Amiri',serif]",
  },
  {
    id: 'amiri',
    nameAr: 'خط النسخ الأميري',
    nameEn: 'Amiri Naskh',
    sampleAr: 'نور للقرآن الكريم',
    className: "font-['Amiri','Traditional_Arabic',serif]",
  },
  {
    id: 'scheherazade',
    nameAr: 'خط المصحف الواضح',
    nameEn: 'Scheherazade',
    sampleAr: 'نور للقرآن الكريم',
    className: "font-['Scheherazade_New','Amiri',serif]",
  },
  {
    id: 'kufi',
    nameAr: 'الخط الكوفي الحديث',
    nameEn: 'Reem Kufi',
    sampleAr: 'نور للقرآن الكريم',
    className: "font-['Reem_Kufi','Cairo',sans-serif]",
  },
  {
    id: 'cairo',
    nameAr: 'الخط العصري المرتب',
    nameEn: 'Cairo Modern',
    sampleAr: 'نور للقرآن الكريم',
    className: "font-['Cairo',sans-serif]",
  },
];

const FONT_SIZE_STEPS: { px: number; className: string }[] = [
  { px: 15, className: 'text-[15px]' },
  { px: 17, className: 'text-[17px]' },
  { px: 19, className: 'text-[19px]' },
  { px: 21, className: 'text-[21px]' },
  { px: 24, className: 'text-[24px]' },
  { px: 27, className: 'text-[27px]' },
  { px: 30, className: 'text-[30px]' },
];

const LINE_HEIGHT_STEPS: { labelAr: string; labelEn: string; className: string }[] = [
  { labelAr: 'متقارب', labelEn: 'Tight', className: 'leading-[1.7]' },
  { labelAr: 'متوازن', labelEn: 'Balanced', className: 'leading-[1.95]' },
  { labelAr: 'واسع', labelEn: 'Relaxed', className: 'leading-[2.2]' },
  { labelAr: 'مخطوطة', labelEn: 'Manuscript', className: 'leading-[2.45]' },
];

const INK_TONES: { id: InkToneId; labelAr: string; labelEn: string; swatchClass: string; textClass: string }[] = [
  {
    id: 'charcoal',
    labelAr: 'حبر فحمي',
    labelEn: 'Charcoal Ink',
    swatchClass: 'bg-[#17211d]',
    textClass: 'text-[#17211d]',
  },
  {
    id: 'emerald',
    labelAr: 'حبر زمردي',
    labelEn: 'Emerald Ink',
    swatchClass: 'bg-[#0a4e39]',
    textClass: 'text-[#0a4e39]',
  },
  {
    id: 'sepia',
    labelAr: 'حبر مخطوط',
    labelEn: 'Classic Sepia',
    swatchClass: 'bg-[#3e2723]',
    textClass: 'text-[#3e2723]',
  },
];

const PAPER_THEMES: {
  id: PaperThemeId;
  labelAr: string;
  labelEn: string;
  descAr: string;
  descEn: string;
}[] = [
  {
    id: 'parchment',
    labelAr: 'ورق مصحفي كريمي',
    labelEn: 'Cream Parchment',
    descAr: 'خلفية عاجية دافئة بإطار ذهبي مزدوج',
    descEn: 'Warm ivory paper with double gold border',
  },
  {
    id: 'emeraldHeader',
    labelAr: 'ترويسة زمردية ملكية',
    labelEn: 'Royal Emerald Header',
    descAr: 'شريط علوي زمردي فخم مع ورق أبيض نقي',
    descEn: 'Emerald letterhead band on crisp white',
  },
  {
    id: 'minimalWhite',
    labelAr: 'ورق أبيض نقي',
    labelEn: 'Clean Print White',
    descAr: 'أبيض صافي للطباعة اليومية والاقتصادية',
    descEn: 'Minimal white sheet for everyday printing',
  },
];

function getFormattedTodayDate(): string {
  const now = new Date();
  let hijri = '';
  try {
    hijri = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(now);
  } catch {
    hijri = '';
  }
  const gregorian = new Intl.DateTimeFormat('ar-EG', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(now);

  return hijri ? `${hijri} · الموافق ${gregorian}` : gregorian;
}

function buildPresetDraft(preset: TemplatePresetId): StationeryDraft {
  const today = getFormattedTodayDate();

  switch (preset) {
    case 'certificate':
      return {
        templateId: 'certificate',
        fontId: 'ruqaa',
        fontSizeStep: 4, // 24px
        lineHeightStep: 2,
        textAlign: 'center',
        inkTone: 'charcoal',
        paperTheme: 'parchment',
        showBasmala: true,
        showWatermark: true,
        showStamp: true,
        showSignature: true,
        showFooterInfo: true,
        documentTitle: 'شهادة شكر وتقدير',
        departmentLine: 'إدارة تطبيق نور — رفيق القرآن الكريم',
        recipientLine: 'تُمنح للأخ الفاضل / ............................... حفظه الله',
        referenceNumber: 'NOUR-CERT-01',
        dateLabel: today,
        bodyText:
          'تتقدم إدارة تطبيق نور بخالص الشكر وعظيم التقدير والامتنان\nنظير جهودكم المباركة ومساهمتكم الكريمة في خدمة كتاب الله تعالى ونشر الخير.\n\nسائلين المولى عز وجل أن يبارك في علمكم وعملكم، وأن يجعل القرآن العظيم ربيع قلوبكم ونور صدوركم.',
        signerTitle: 'المشرف العام على تطبيق نور',
        signerName: 'yuseef.tel',
      };

    case 'letter':
      return {
        templateId: 'letter',
        fontId: 'amiri',
        fontSizeStep: 3, // 21px
        lineHeightStep: 1,
        textAlign: 'right',
        inkTone: 'charcoal',
        paperTheme: 'emeraldHeader',
        showBasmala: true,
        showWatermark: true,
        showStamp: true,
        showSignature: true,
        showFooterInfo: true,
        documentTitle: 'خطاب رسمي',
        departmentLine: 'مكتب الإدارة والتطوير — تطبيق نور',
        recipientLine: 'السادة / ............................... المحترمين',
        referenceNumber: 'NOUR-LTR-104',
        dateLabel: today,
        bodyText:
          'السلام عليكم ورحمة الله وبركاته،،\n\nتحية طيبة مباركة وبعد؛\n\nنود إفادتكم بأن إدارة تطبيق نور للقرآن الكريم تعمل بشكل متواصل على تطوير الخدمات القرآنية وتيسيرها لعموم المسلمين في شتى بقاع الأرض.\n\nوتفضلوا بقبول فائق الاحترام والتقدير.',
        signerTitle: 'إدارة تطبيق نور',
        signerName: 'yuseef.tel',
      };

    case 'blank':
      return {
        templateId: 'blank',
        fontId: 'ruqaa',
        fontSizeStep: 3, // 21px
        lineHeightStep: 2,
        textAlign: 'right',
        inkTone: 'charcoal',
        paperTheme: 'parchment',
        showBasmala: true,
        showWatermark: true,
        showStamp: false,
        showSignature: true,
        showFooterInfo: true,
        documentTitle: '',
        departmentLine: 'تطبيق نور — رفيق القرآن الكريم',
        recipientLine: '',
        referenceNumber: '',
        dateLabel: today,
        bodyText: 'اكتب هنا ما تشاء بالخط المميز ليظهر مباشرة على ورقة نور الرسمية الجاهزة للطباعة...',
        signerTitle: 'إدارة تطبيق نور',
        signerName: 'yuseef.tel',
      };

    case 'statement':
    default:
      return {
        templateId: 'statement',
        fontId: 'amiri',
        fontSizeStep: 3, // 21px
        lineHeightStep: 1,
        textAlign: 'right',
        inkTone: 'charcoal',
        paperTheme: 'parchment',
        showBasmala: true,
        showWatermark: true,
        showStamp: true,
        showSignature: true,
        showFooterInfo: true,
        documentTitle: 'بيان رسمي من إدارة تطبيق نور',
        departmentLine: 'إدارة تطبيق نور — رفيق القرآن الكريم',
        recipientLine: 'إلى مستخدمي تطبيق نور الكرام في كل مكان',
        referenceNumber: 'NOUR-001',
        dateLabel: today,
        bodyText:
          'السلام عليكم ورحمة الله وبركاته،\n\nالحمد لله الذي أنزل على عبده الكتاب ولم يجعل له عوجا، والصلاة والسلام على نبينا محمد وعلى آله وصحبه أجمعين.\n\nيسر إدارة تطبيق نور أن تؤكد التزامها الدائم بتقديم تجربة قرآنية متكاملة وموثوقة خالية من الإعلانات المزعجة، سائلين الله أن يتقبل منا ومنكم صالح الأعمال.',
        signerTitle: 'المؤسس والمشرف العام',
        signerName: 'yuseef.tel',
      };
  }
}

function loadInitialDraft(): StationeryDraft {
  const fallback = buildPresetDraft('statement');
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<StationeryDraft>;
    return {
      ...fallback,
      ...parsed,
      fontSizeStep:
        typeof parsed.fontSizeStep === 'number'
          ? Math.max(0, Math.min(FONT_SIZE_STEPS.length - 1, parsed.fontSizeStep))
          : fallback.fontSizeStep,
      lineHeightStep:
        typeof parsed.lineHeightStep === 'number'
          ? Math.max(0, Math.min(LINE_HEIGHT_STEPS.length - 1, parsed.lineHeightStep))
          : fallback.lineHeightStep,
    };
  } catch {
    return fallback;
  }
}

export const AdminStationeryStudio: React.FC<AdminStationeryStudioProps> = ({ lang }) => {
  const [draft, setDraft] = useState<StationeryDraft>(() => loadInitialDraft());

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(draft));
    } catch {
      // Ignore storage quota errors
    }
  }, [draft]);

  const activeFont = useMemo(
    () => FONT_OPTIONS.find((f) => f.id === draft.fontId) ?? FONT_OPTIONS[0],
    [draft.fontId]
  );

  const activeSize = FONT_SIZE_STEPS[draft.fontSizeStep] ?? FONT_SIZE_STEPS[3];
  const activeLeading = LINE_HEIGHT_STEPS[draft.lineHeightStep] ?? LINE_HEIGHT_STEPS[1];
  const activeInk = useMemo(
    () => INK_TONES.find((t) => t.id === draft.inkTone) ?? INK_TONES[0],
    [draft.inkTone]
  );

  const alignClass =
    draft.textAlign === 'center'
      ? 'text-center'
      : draft.textAlign === 'justify'
      ? 'text-justify'
      : 'text-right';

  const wordCount = useMemo(() => {
    const trimmed = draft.bodyText.trim();
    if (!trimmed) return 0;
    return trimmed.split(/\s+/).length;
  }, [draft.bodyText]);

  const handleApplyPreset = (preset: TemplatePresetId) => {
    const fresh = buildPresetDraft(preset);
    setDraft(fresh);
  };

  const handlePrint = () => {
    window.print();
  };

  const isEmeraldHeader = draft.paperTheme === 'emeraldHeader';
  const isParchment = draft.paperTheme === 'parchment';

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start nour-print-container">
      {/* LEFT / EDITOR CONTROLS PANEL (HIDDEN WHEN PRINTING) */}
      <div className="xl:col-span-5 space-y-4 nour-no-print">
        {/* Print Action Banner */}
        <div className="rounded-3xl crystal-card border border-[#0f6b4f]/20 dark:border-[#c9a44c]/25 p-5 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold flex items-center gap-2 text-[#0f6b4f] dark:text-[#c9a44c]">
                <FileText className="w-4 h-4" />
                <span>{lang === 'ar' ? 'استوديو الورقة الرسمية — نور' : 'Nour Official Stationery'}</span>
              </h2>
              <p className="text-xs text-[#5c6862] dark:text-[#98a69f] mt-1 leading-relaxed">
                {lang === 'ar'
                  ? 'اكتب بالخط العربي المميز على قالب ورق نور الرسمي بمقاس A4 واطبعها فوراً أو احفظها كملف PDF.'
                  : 'Write in classical Arabic calligraphy on an official A4 Nour letterhead and print or save as PDF.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={handlePrint}
              className="flex-1 min-h-[46px] px-5 rounded-full bg-gradient-to-l from-[#0f6b4f] to-[#0a4e39] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-md hover:brightness-110 transition-all cursor-pointer"
            >
              <Printer className="w-4 h-4 text-[#e5c570]" />
              <span>{lang === 'ar' ? 'طباعة الورقة / حفظ PDF' : 'Print Sheet / Save PDF'}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                setDraft((prev) => ({
                  ...prev,
                  bodyText: '',
                  documentTitle: '',
                  recipientLine: '',
                }))
              }
              title={lang === 'ar' ? 'تفريغ النص للكتابة من الصفر' : 'Clear text'}
              className="min-h-[46px] px-4 rounded-full border border-[#0f6b4f]/20 dark:border-[#c9a44c]/25 text-xs font-semibold flex items-center gap-1.5 hover:bg-[#0f6b4f]/8 cursor-pointer"
            >
              <Eraser className="w-3.5 h-3.5" />
              <span>{lang === 'ar' ? 'تفريغ' : 'Clear'}</span>
            </button>
            <button
              type="button"
              onClick={() => handleApplyPreset(draft.templateId)}
              title={lang === 'ar' ? 'إعادة ضبط القالب الحالي' : 'Reset current template'}
              className="min-h-[46px] px-3.5 rounded-full border border-[#0f6b4f]/20 dark:border-[#c9a44c]/25 text-xs font-semibold flex items-center gap-1.5 hover:bg-[#0f6b4f]/8 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Templates Picker */}
        <div className="rounded-3xl crystal-card border border-[#0f6b4f]/15 dark:border-[#c9a44c]/20 p-5 space-y-3">
          <p className="text-xs font-bold flex items-center gap-1.5 text-[#17211d] dark:text-[#ede7da]">
            <Sparkles className="w-3.5 h-3.5 text-[#c9a44c]" />
            <span>{lang === 'ar' ? 'قوالب جاهزة' : 'Ready Templates'}</span>
          </p>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { id: 'statement', labelAr: 'بيان رسمي', labelEn: 'Official Statement' },
                { id: 'certificate', labelAr: 'شهادة شكر وتقدير', labelEn: 'Certificate' },
                { id: 'letter', labelAr: 'خطاب ومراسلة', labelEn: 'Formal Letter' },
                { id: 'blank', labelAr: 'ورقة بيضاء حرة', labelEn: 'Free Blank Sheet' },
              ] as const
            ).map((tpl) => {
              const active = draft.templateId === tpl.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => handleApplyPreset(tpl.id)}
                  className={`px-3 py-2.5 rounded-2xl border text-xs font-bold text-start flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#0f6b4f] text-white border-[#0f6b4f]'
                      : 'bg-[#f7f3ea]/70 dark:bg-[#0b1411]/70 border-[#0f6b4f]/15 dark:border-[#c9a44c]/20 hover:border-[#0f6b4f]/40'
                  }`}
                >
                  <span className="truncate">{lang === 'ar' ? tpl.labelAr : tpl.labelEn}</span>
                  {active && <Check className="w-3.5 h-3.5 shrink-0 text-[#e5c570]" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Calligraphy Font Selector */}
        <div className="rounded-3xl crystal-card border border-[#0f6b4f]/15 dark:border-[#c9a44c]/20 p-5 space-y-3.5">
          <p className="text-xs font-bold flex items-center gap-1.5">
            <Type className="w-3.5 h-3.5 text-[#0f6b4f] dark:text-[#c9a44c]" />
            <span>{lang === 'ar' ? 'نوع الخط العربي' : 'Arabic Calligraphy Font'}</span>
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {FONT_OPTIONS.map((font) => {
              const active = draft.fontId === font.id;
              return (
                <button
                  key={font.id}
                  type="button"
                  onClick={() => setDraft((prev) => ({ ...prev, fontId: font.id }))}
                  className={`p-3 rounded-2xl border text-start transition-all cursor-pointer ${
                    active
                      ? 'bg-[#0f6b4f]/12 dark:bg-[#0f6b4f]/25 border-[#0f6b4f] dark:border-[#c9a44c] shadow-xs'
                      : 'bg-[#f7f3ea]/60 dark:bg-[#0b1411]/60 border-[#0f6b4f]/15 dark:border-[#c9a44c]/15 hover:border-[#0f6b4f]/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-[#5c6862] dark:text-[#98a69f]">
                      {lang === 'ar' ? font.nameAr : font.nameEn}
                    </span>
                    {active && <Check className="w-3.5 h-3.5 text-[#0f6b4f] dark:text-[#c9a44c]" />}
                  </div>
                  <p className={`text-lg mt-1 text-[#17211d] dark:text-[#ede7da] ${font.className}`}>
                    {font.sampleAr}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Font Size, Line Height, Alignment & Ink Color */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div className="rounded-2xl bg-[#f7f3ea]/70 dark:bg-[#0b1411]/70 border border-[#0f6b4f]/15 p-3 space-y-2">
              <span className="text-[11px] font-bold text-[#5c6862] dark:text-[#98a69f] block">
                {lang === 'ar' ? `حجم الخط (${activeSize.px}px)` : `Font Size (${activeSize.px}px)`}
              </span>
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({ ...prev, fontSizeStep: Math.max(0, prev.fontSizeStep - 1) }))
                  }
                  disabled={draft.fontSizeStep === 0}
                  className="w-9 h-9 rounded-full border border-[#0f6b4f]/20 flex items-center justify-center disabled:opacity-40 cursor-pointer"
                  aria-label="Decrease font size"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <div className="flex gap-1">
                  {FONT_SIZE_STEPS.map((s, idx) => (
                    <button
                      key={s.px}
                      type="button"
                      onClick={() => setDraft((prev) => ({ ...prev, fontSizeStep: idx }))}
                      className={`w-2.5 h-2.5 rounded-full transition-colors cursor-pointer ${
                        idx === draft.fontSizeStep ? 'bg-[#0f6b4f] dark:bg-[#c9a44c]' : 'bg-[#0f6b4f]/20'
                      }`}
                      aria-label={`Set size ${s.px}px`}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      fontSizeStep: Math.min(FONT_SIZE_STEPS.length - 1, prev.fontSizeStep + 1),
                    }))
                  }
                  disabled={draft.fontSizeStep === FONT_SIZE_STEPS.length - 1}
                  className="w-9 h-9 rounded-full border border-[#0f6b4f]/20 flex items-center justify-center disabled:opacity-40 cursor-pointer"
                  aria-label="Increase font size"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="rounded-2xl bg-[#f7f3ea]/70 dark:bg-[#0b1411]/70 border border-[#0f6b4f]/15 p-3 space-y-2">
              <span className="text-[11px] font-bold text-[#5c6862] dark:text-[#98a69f] block">
                {lang === 'ar' ? 'المحاذاة وتباعد الأسطر' : 'Align & Spacing'}
              </span>
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex gap-1">
                  {(
                    [
                      { id: 'right', icon: AlignRight, label: 'Right' },
                      { id: 'center', icon: AlignCenter, label: 'Center' },
                      { id: 'justify', icon: AlignJustify, label: 'Justify' },
                    ] as const
                  ).map((al) => {
                    const Icon = al.icon;
                    const active = draft.textAlign === al.id;
                    return (
                      <button
                        key={al.id}
                        type="button"
                        onClick={() => setDraft((prev) => ({ ...prev, textAlign: al.id }))}
                        aria-label={al.label}
                        className={`w-8 h-8 rounded-full flex items-center justify-center border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#0f6b4f] text-white border-[#0f6b4f]'
                            : 'border-[#0f6b4f]/20 text-[#5c6862] dark:text-[#98a69f]'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      lineHeightStep: (prev.lineHeightStep + 1) % LINE_HEIGHT_STEPS.length,
                    }))
                  }
                  className="px-2.5 py-1.5 rounded-full border border-[#0f6b4f]/20 text-[11px] font-bold hover:bg-[#0f6b4f]/10 cursor-pointer"
                >
                  {lang === 'ar' ? activeLeading.labelAr : activeLeading.labelEn}
                </button>
              </div>
            </div>
          </div>

          {/* Ink Color */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-[11px] font-bold text-[#5c6862] dark:text-[#98a69f]">
              {lang === 'ar' ? 'لون الحبر:' : 'Ink Color:'}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {INK_TONES.map((ink) => {
                const active = draft.inkTone === ink.id;
                return (
                  <button
                    key={ink.id}
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, inkTone: ink.id }))}
                    className={`px-3 py-1.5 rounded-full border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer ${
                      active
                        ? 'border-[#0f6b4f] bg-[#0f6b4f]/10 dark:border-[#c9a44c]'
                        : 'border-[#0f6b4f]/15'
                    }`}
                  >
                    <span className={`w-3 h-3 rounded-full ${ink.swatchClass}`} />
                    <span>{lang === 'ar' ? ink.labelAr : ink.labelEn}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Writing & Metadata Form */}
        <div className="rounded-3xl crystal-card border border-[#0f6b4f]/15 dark:border-[#c9a44c]/20 p-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold">{lang === 'ar' ? 'محتوى الورقة والكتابة' : 'Document Content'}</p>
            <span className="text-[11px] text-[#5c6862] dark:text-[#98a69f] tabular-nums">
              {lang === 'ar' ? `${wordCount} كلمة` : `${wordCount} words`}
            </span>
          </div>

          <div className="space-y-2.5">
            <input
              type="text"
              value={draft.documentTitle}
              onChange={(e) => setDraft((prev) => ({ ...prev, documentTitle: e.target.value }))}
              placeholder={lang === 'ar' ? 'عنوان الورقة (مثال: بيان رسمي / شهادة شكر)' : 'Document Title'}
              className="w-full min-h-[42px] px-4 rounded-2xl bg-[#f7f3ea]/80 dark:bg-[#0b1411]/80 border border-[#0f6b4f]/20 text-xs font-semibold"
            />

            <input
              type="text"
              value={draft.departmentLine}
              onChange={(e) => setDraft((prev) => ({ ...prev, departmentLine: e.target.value }))}
              placeholder={lang === 'ar' ? 'الجهة أو القسم (مثال: إدارة تطبيق نور)' : 'Department / Header Subtitle'}
              className="w-full min-h-[40px] px-4 rounded-2xl bg-[#f7f3ea]/80 dark:bg-[#0b1411]/80 border border-[#0f6b4f]/20 text-xs"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="relative">
                <User className="w-3.5 h-3.5 text-[#5c6862] absolute top-3 start-3.5 pointer-events-none" />
                <input
                  type="text"
                  value={draft.recipientLine}
                  onChange={(e) => setDraft((prev) => ({ ...prev, recipientLine: e.target.value }))}
                  placeholder={lang === 'ar' ? 'الموجّه إليه (اختياري)' : 'Recipient (optional)'}
                  className="w-full min-h-[40px] ps-9 pe-3 rounded-2xl bg-[#f7f3ea]/80 dark:bg-[#0b1411]/80 border border-[#0f6b4f]/20 text-xs"
                />
              </div>

              <div className="relative">
                <Hash className="w-3.5 h-3.5 text-[#5c6862] absolute top-3 start-3.5 pointer-events-none" />
                <input
                  type="text"
                  value={draft.referenceNumber}
                  onChange={(e) => setDraft((prev) => ({ ...prev, referenceNumber: e.target.value }))}
                  placeholder={lang === 'ar' ? 'الرقم المرجعي (اختياري)' : 'Ref No. (optional)'}
                  className="w-full min-h-[40px] ps-9 pe-3 rounded-2xl bg-[#f7f3ea]/80 dark:bg-[#0b1411]/80 border border-[#0f6b4f]/20 text-xs font-mono"
                />
              </div>
            </div>

            <div className="flex gap-2">
              <div className="relative flex-1">
                <Calendar className="w-3.5 h-3.5 text-[#5c6862] absolute top-3 start-3.5 pointer-events-none" />
                <input
                  type="text"
                  value={draft.dateLabel}
                  onChange={(e) => setDraft((prev) => ({ ...prev, dateLabel: e.target.value }))}
                  placeholder={lang === 'ar' ? 'التاريخ' : 'Date'}
                  className="w-full min-h-[40px] ps-9 pe-3 rounded-2xl bg-[#f7f3ea]/80 dark:bg-[#0b1411]/80 border border-[#0f6b4f]/20 text-xs"
                />
              </div>
              <button
                type="button"
                onClick={() => setDraft((prev) => ({ ...prev, dateLabel: getFormattedTodayDate() }))}
                className="px-3.5 rounded-2xl border border-[#0f6b4f]/20 text-[11px] font-bold hover:bg-[#0f6b4f]/8 shrink-0 cursor-pointer"
              >
                {lang === 'ar' ? 'اليوم' : 'Today'}
              </button>
            </div>

            <textarea
              rows={8}
              dir="auto"
              value={draft.bodyText}
              onChange={(e) => setDraft((prev) => ({ ...prev, bodyText: e.target.value }))}
              placeholder={lang === 'ar' ? 'اكتب نص الورقة هنا ليظهر مباشرة في المعاينة...' : 'Write your document body here...'}
              className={`w-full p-4 rounded-2xl bg-[#f7f3ea]/80 dark:bg-[#0b1411]/80 border border-[#0f6b4f]/20 text-base leading-relaxed resize-y ${activeFont.className}`}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                value={draft.signerTitle}
                onChange={(e) => setDraft((prev) => ({ ...prev, signerTitle: e.target.value }))}
                placeholder={lang === 'ar' ? 'صفة الموقّع' : 'Signer Role'}
                className="w-full min-h-[40px] px-4 rounded-2xl bg-[#f7f3ea]/80 dark:bg-[#0b1411]/80 border border-[#0f6b4f]/20 text-xs"
              />
              <input
                type="text"
                value={draft.signerName}
                onChange={(e) => setDraft((prev) => ({ ...prev, signerName: e.target.value }))}
                placeholder={lang === 'ar' ? 'الاسم / التوقيع' : 'Signer Name'}
                className="w-full min-h-[40px] px-4 rounded-2xl bg-[#f7f3ea]/80 dark:bg-[#0b1411]/80 border border-[#0f6b4f]/20 text-xs font-semibold"
              />
            </div>
          </div>
        </div>

        {/* Paper Style & Official Seal Toggles */}
        <div className="rounded-3xl crystal-card border border-[#0f6b4f]/15 dark:border-[#c9a44c]/20 p-5 space-y-3.5">
          <p className="text-xs font-bold flex items-center gap-1.5">
            <Palette className="w-3.5 h-3.5 text-[#0f6b4f] dark:text-[#c9a44c]" />
            <span>{lang === 'ar' ? 'تصميم الورقة والختم' : 'Paper Theme & Seal'}</span>
          </p>

          <div className="grid grid-cols-1 gap-2">
            {PAPER_THEMES.map((theme) => {
              const active = draft.paperTheme === theme.id;
              return (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => setDraft((prev) => ({ ...prev, paperTheme: theme.id }))}
                  className={`p-3 rounded-2xl border text-start flex items-center justify-between gap-2 cursor-pointer ${
                    active
                      ? 'bg-[#0f6b4f]/10 dark:bg-[#0f6b4f]/25 border-[#0f6b4f] dark:border-[#c9a44c]'
                      : 'bg-[#f7f3ea]/60 dark:bg-[#0b1411]/60 border-[#0f6b4f]/15'
                  }`}
                >
                  <div>
                    <p className="text-xs font-bold">{lang === 'ar' ? theme.labelAr : theme.labelEn}</p>
                    <p className="text-[11px] text-[#5c6862] dark:text-[#98a69f]">
                      {lang === 'ar' ? theme.descAr : theme.descEn}
                    </p>
                  </div>
                  {active && <Check className="w-4 h-4 text-[#0f6b4f] dark:text-[#c9a44c] shrink-0" />}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            {(
              [
                { key: 'showBasmala', labelAr: 'البسملة العلوية', labelEn: 'Top Basmala' },
                { key: 'showWatermark', labelAr: 'علامة مائية للشعار', labelEn: 'Logo Watermark' },
                { key: 'showStamp', labelAr: 'ختم نور المعتمد', labelEn: 'Official Nour Seal' },
                { key: 'showSignature', labelAr: 'خانة التوقيع', labelEn: 'Signature Block' },
              ] as const
            ).map((toggle) => {
              const checked = draft[toggle.key];
              return (
                <button
                  key={toggle.key}
                  type="button"
                  onClick={() => setDraft((prev) => ({ ...prev, [toggle.key]: !prev[toggle.key] }))}
                  className={`px-3 py-2.5 rounded-2xl border text-[11px] font-bold flex items-center justify-between gap-1.5 cursor-pointer ${
                    checked
                      ? 'bg-[#0f6b4f]/12 border-[#0f6b4f]/40 text-[#0f6b4f] dark:text-[#34d399]'
                      : 'border-[#0f6b4f]/15 text-[#5c6862] dark:text-[#98a69f]'
                  }`}
                >
                  <span>{lang === 'ar' ? toggle.labelAr : toggle.labelEn}</span>
                  {checked && <Check className="w-3.5 h-3.5 shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* RIGHT / LIVE A4 PRINTABLE STATIONERY SHEET */}
      <div className="xl:col-span-7 space-y-3">
        <div className="flex items-center justify-between px-2 nour-no-print">
          <span className="text-xs font-bold text-[#5c6862] dark:text-[#98a69f] flex items-center gap-1.5">
            <Stamp className="w-3.5 h-3.5 text-[#c9a44c]" />
            <span>{lang === 'ar' ? 'معاينة حية لورقة الطباعة (مقاس A4)' : 'Live A4 Paper Preview'}</span>
          </span>
          <span className="text-[11px] text-[#5c6862] dark:text-[#98a69f]">
            {lang === 'ar'
              ? 'اختر "حفظ كملف PDF" عند الضغط على طباعة'
              : 'Choose "Save as PDF" in the print dialog'}
          </span>
        </div>

        {/* Actual Printable A4 Sheet */}
        <div
          dir="rtl"
          className={`nour-a4-sheet relative w-full max-w-[794px] mx-auto min-h-[820px] sm:min-h-[1080px] flex flex-col overflow-hidden rounded-xl sm:rounded-2xl shadow-[0_24px_60px_-24px_rgba(11,81,59,0.28)] border transition-colors ${
            isParchment
              ? 'bg-[#fdfaf3] border-[#c9a44c]/60 text-[#17211d]'
              : isEmeraldHeader
              ? 'bg-white border-[#0f6b4f]/25 text-[#17211d]'
              : 'bg-white border-neutral-300 text-[#17211d]'
          }`}
        >
          {/* Inner Ornamental Double Hairline Frame */}
          <div
            className={`pointer-events-none absolute inset-3 sm:inset-4 rounded-lg border ${
              isParchment
                ? 'border-[#c9a44c]/55'
                : isEmeraldHeader
                ? 'border-[#0f6b4f]/25'
                : 'border-neutral-300/80'
            }`}
          />
          <div
            className={`pointer-events-none absolute inset-[17px] sm:inset-[21px] rounded-md border ${
              isParchment
                ? 'border-[#0f6b4f]/20'
                : isEmeraldHeader
                ? 'border-[#c9a44c]/35'
                : 'border-neutral-200'
            }`}
          />

          {/* Subtle Islamic Corner Accents */}
          <svg
            aria-hidden="true"
            viewBox="0 0 40 40"
            className={`pointer-events-none absolute top-4 right-4 sm:top-5 sm:right-5 w-8 h-8 ${
              isParchment || isEmeraldHeader ? 'text-[#c9a44c]' : 'text-neutral-400'
            }`}
            fill="none"
          >
            <path d="M38 2H12C6.5 2 2 6.5 2 12V38" stroke="currentColor" strokeWidth="1.4" />
            <circle cx="10" cy="10" r="2.2" fill="currentColor" opacity="0.7" />
          </svg>
          <svg
            aria-hidden="true"
            viewBox="0 0 40 40"
            className={`pointer-events-none absolute top-4 left-4 sm:top-5 sm:left-5 w-8 h-8 -scale-x-100 ${
              isParchment || isEmeraldHeader ? 'text-[#c9a44c]' : 'text-neutral-400'
            }`}
            fill="none"
          >
            <path d="M38 2H12C6.5 2 2 6.5 2 12V38" stroke="currentColor" strokeWidth="1.4" />
            <circle cx="10" cy="10" r="2.2" fill="currentColor" opacity="0.7" />
          </svg>
          <svg
            aria-hidden="true"
            viewBox="0 0 40 40"
            className={`pointer-events-none absolute bottom-4 right-4 sm:bottom-5 sm:right-5 w-8 h-8 -scale-y-100 ${
              isParchment || isEmeraldHeader ? 'text-[#c9a44c]' : 'text-neutral-400'
            }`}
            fill="none"
          >
            <path d="M38 2H12C6.5 2 2 6.5 2 12V38" stroke="currentColor" strokeWidth="1.4" />
            <circle cx="10" cy="10" r="2.2" fill="currentColor" opacity="0.7" />
          </svg>
          <svg
            aria-hidden="true"
            viewBox="0 0 40 40"
            className={`pointer-events-none absolute bottom-4 left-4 sm:bottom-5 sm:left-5 w-8 h-8 scale-x-[-1] scale-y-[-1] ${
              isParchment || isEmeraldHeader ? 'text-[#c9a44c]' : 'text-neutral-400'
            }`}
            fill="none"
          >
            <path d="M38 2H12C6.5 2 2 6.5 2 12V38" stroke="currentColor" strokeWidth="1.4" />
            <circle cx="10" cy="10" r="2.2" fill="currentColor" opacity="0.7" />
          </svg>

          {/* Subtle Center Logo Watermark */}
          {draft.showWatermark && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <img
                src={nourLogo}
                alt=""
                aria-hidden="true"
                className="w-64 h-64 sm:w-80 sm:h-80 object-contain opacity-[0.06] select-none"
              />
            </div>
          )}

          {/* Letterhead Top Section */}
          <div
            className={`relative z-10 px-8 sm:px-14 pt-8 sm:pt-11 pb-5 border-b ${
              isEmeraldHeader
                ? 'bg-gradient-to-l from-[#0b513b] via-[#0f6b4f] to-[#083e2d] text-[#f7f3ea] border-[#c9a44c]/60 mx-4 sm:mx-5 mt-4 sm:mt-5 rounded-t-md'
                : isParchment
                ? 'border-[#c9a44c]/45 mx-4 sm:mx-5 mt-2'
                : 'border-neutral-300 mx-4 sm:mx-5 mt-2'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <img
                  src={nourLogo}
                  alt="شعار تطبيق نور"
                  className="w-14 h-14 sm:w-16 sm:h-16 object-contain shrink-0"
                />
                <div>
                  <h2
                    className={`text-xl sm:text-2xl font-bold font-['Amiri',serif] ${
                      isEmeraldHeader ? 'text-[#f7f3ea]' : 'text-[#0b513b]'
                    }`}
                  >
                    نور — رفيق القرآن الكريم
                  </h2>
                  {draft.departmentLine.trim() && (
                    <p
                      className={`text-xs sm:text-sm font-semibold mt-0.5 ${
                        isEmeraldHeader ? 'text-[#e5c570]' : 'text-[#5c6862]'
                      }`}
                    >
                      {draft.departmentLine}
                    </p>
                  )}
                </div>
              </div>

              <div
                className={`text-[11px] sm:text-xs space-y-1 text-end ${
                  isEmeraldHeader ? 'text-[#f7f3ea]/90' : 'text-[#5c6862]'
                }`}
              >
                {draft.dateLabel.trim() && (
                  <p className="font-semibold">
                    <span className={isEmeraldHeader ? 'text-[#e5c570]' : 'text-[#0b513b]'}>التاريخ: </span>
                    {draft.dateLabel}
                  </p>
                )}
                {draft.referenceNumber.trim() && (
                  <p className="font-mono tabular-nums">
                    <span className={`font-sans font-semibold ${isEmeraldHeader ? 'text-[#e5c570]' : 'text-[#0b513b]'}`}>
                      المرجع:{' '}
                    </span>
                    {draft.referenceNumber}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Main Printable Writing Canvas */}
          <div className="relative z-10 flex-1 flex flex-col px-10 sm:px-16 py-7 sm:py-9">
            {draft.showBasmala && (
              <p className="text-center text-xl sm:text-2xl font-['Amiri',serif] text-[#0b513b] mb-5 select-none">
                بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ
              </p>
            )}

            {draft.documentTitle.trim() && (
              <div className="text-center mb-6 space-y-2">
                <h1
                  className={`text-2xl sm:text-3xl font-bold text-[#0b513b] ${activeFont.className}`}
                >
                  {draft.documentTitle}
                </h1>
                <div className="flex items-center justify-center gap-2">
                  <span className="h-[1px] w-16 bg-[#c9a44c]/70" />
                  <span className="w-2 h-2 rotate-45 bg-[#c9a44c]" />
                  <span className="h-[1px] w-16 bg-[#c9a44c]/70" />
                </div>
              </div>
            )}

            {draft.recipientLine.trim() && (
              <p
                className={`mb-5 font-bold text-base sm:text-lg ${activeFont.className} ${activeInk.textClass}`}
              >
                {draft.recipientLine}
              </p>
            )}

            {/* User Calligraphic Body Copy */}
            <div
              dir="auto"
              className={`whitespace-pre-wrap break-words flex-1 ${activeFont.className} ${activeSize.className} ${activeLeading.className} ${alignClass} ${activeInk.textClass}`}
            >
              {draft.bodyText.trim()
                ? draft.bodyText
                : 'اكتب نصك في لوحة التحرير وسيظهر هنا بخط عربي أنيق جاهز للطباعة...'}
            </div>

            {/* Bottom Signature + Official Circular Stamp */}
            {(draft.showSignature || draft.showStamp) && (
              <div className="mt-10 pt-6 flex flex-wrap items-end justify-between gap-6">
                {draft.showSignature ? (
                  <div className="space-y-1.5 min-w-[180px]">
                    <p className="text-xs font-bold text-[#5c6862]">{draft.signerTitle}</p>
                    <p
                      className={`text-xl sm:text-2xl font-bold text-[#0b513b] ${
                        draft.fontId === 'kufi' || draft.fontId === 'cairo'
                          ? "font-['Aref_Ruqaa','Amiri',serif]"
                          : activeFont.className
                      }`}
                    >
                      {draft.signerName}
                    </p>
                    <div className="h-[1px] w-36 bg-[#c9a44c]/60" />
                  </div>
                ) : (
                  <div />
                )}

                {draft.showStamp && (
                  <div
                    className="relative w-28 h-28 flex items-center justify-center select-none -rotate-6"
                    aria-label="ختم تطبيق نور الرسمي"
                  >
                    <svg viewBox="0 0 120 120" className="w-full h-full text-[#0f6b4f]">
                      <circle
                        cx="60"
                        cy="60"
                        r="54"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeDasharray="4 2"
                      />
                      <circle cx="60" cy="60" r="46" fill="none" stroke="#c9a44c" strokeWidth="1.4" />
                      <circle cx="60" cy="60" r="32" fill="none" stroke="currentColor" strokeWidth="1" opacity="0.55" />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3">
                      <span className="text-[9px] font-bold text-[#0f6b4f]">تطبيق نور</span>
                      <span className="text-sm font-bold font-['Amiri',serif] text-[#0b513b] leading-tight my-0.5">
                        وثيقة معتمدة
                      </span>
                      <span className="text-[8px] font-mono text-[#a6832c]">NOUR OFFICIAL</span>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Official Sheet Footer */}
          {draft.showFooterInfo && (
            <div
              className={`relative z-10 mx-8 sm:mx-14 mb-6 sm:mb-8 pt-3 border-t flex flex-wrap items-center justify-between gap-2 text-[10px] sm:text-[11px] ${
                isParchment ? 'border-[#c9a44c]/45 text-[#5c6862]' : 'border-neutral-200 text-[#5c6862]'
              }`}
            >
              <span>نور — رفيق القرآن الكريم · وثيقة صادرة عن لوحة الإدارة</span>
              <span className="font-mono">nouralqran.vercel.app</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
