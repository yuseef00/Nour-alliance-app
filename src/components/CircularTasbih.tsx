import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Infinity as InfinityIcon, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { Language } from '../types/nour';
import { formatNumber } from '../i18n/translations';

export interface TasbihPhraseOption {
  id: string;
  ar: string;
  en: string;
}

export const TASBIH_PHRASES: TasbihPhraseOption[] = [
  { id: 'subhan', ar: 'سبحان الله', en: 'SubhanAllah' },
  { id: 'hamd', ar: 'الحمد لله', en: 'Alhamdulillah' },
  { id: 'akbar', ar: 'الله أكبر', en: 'Allahu Akbar' },
  { id: 'istighfar', ar: 'أستغفر الله', en: 'Astaghfirullah' },
  { id: 'tahlil', ar: 'لا إله إلا الله', en: 'La ilaha illallah' },
  { id: 'salawat', ar: 'اللهم صل على محمد', en: 'Salawat' },
];

export type TasbihGoal = 33 | 99 | 100;

interface CircularTasbihProps {
  lang: Language;
  cycleCount: number;
  totalCount: number;
  goal: TasbihGoal;
  phraseIdx: number;
  onAdvanceBead: () => void;
  onResetCycle: () => void;
  onResetTotal: () => void;
  onChangeGoal: (goal: TasbihGoal) => void;
  onSelectPhrase: (idx: number) => void;
}

const SOUND_STORAGE_KEY = 'nour_tasbih_sound_v1';
const RING_CX = 160;
const RING_CY = 170;
const RING_RADIUS = 126;
const PROGRESS_RADIUS = 88;
const PROGRESS_CIRCUMFERENCE = 2 * Math.PI * PROGRESS_RADIUS; // 552.92

const VISUAL_BEADS = Array.from({ length: 18 })
  .map((_, i) => {
    const deg = i * (360 / 18);
    if (Math.abs(deg - 90) < 12) return null; // Leave bottom gap for Imamah finial & tassel
    const rad = (deg * Math.PI) / 180;
    const bx = RING_CX + RING_RADIUS * Math.cos(rad);
    const by = RING_CY + RING_RADIUS * Math.sin(rad);
    const isSpacer = i % 6 === 0;
    const r = isSpacer ? 11 : 15;
    return {
      key: i,
      bx,
      by,
      r,
      isSpacer,
      hx: bx - r * 0.3,
      hy: by - r * 0.35,
      hrx: r * 0.32,
      hry: r * 0.18,
    };
  })
  .filter((b): b is NonNullable<typeof b> => b !== null);

export const CircularTasbih: React.FC<CircularTasbihProps> = ({
  lang,
  cycleCount,
  totalCount,
  goal,
  phraseIdx,
  onAdvanceBead,
  onResetCycle,
  onResetTotal,
  onChangeGoal,
  onSelectPhrase,
}) => {
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(SOUND_STORAGE_KEY);
      return saved === null ? true : saved === '1';
    } catch {
      return true;
    }
  });
  const [ringAngle, setRingAngle] = useState(0);
  const [dragDeltaX, setDragDeltaX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const stageRef = useRef<HTMLElement | null>(null);
  const dragStartXRef = useRef(0);
  const draggingRef = useRef(false);
  const deltaXRef = useRef(0);
  const audioCtxRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(SOUND_STORAGE_KEY, soundEnabled ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }, [soundEnabled]);

  const playBeadClick = () => {
    if (!soundEnabled) return;
    try {
      if (!audioCtxRef.current) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (!ctx) return;
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(640, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(220, ctx.currentTime + 0.04);
      gain.gain.setValueAtTime(0.16, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.045);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.05);
    } catch {
      // ignore WebAudio restrictions
    }
  };

  const triggerAdvance = (direction: number) => {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(14);
    }
    setRingAngle((prev) => prev + (direction >= 0 ? 20 : -20));
    playBeadClick();
    onAdvanceBead();
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    draggingRef.current = true;
    setIsDragging(true);
    dragStartXRef.current = e.clientX;
    deltaXRef.current = 0;
    setDragDeltaX(0);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore capture errors
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (!draggingRef.current) return;
    const dx = e.clientX - dragStartXRef.current;
    deltaXRef.current = dx;
    setDragDeltaX(dx);
  };

  const finishDrag = (allowTap: boolean) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    setIsDragging(false);
    const dx = deltaXRef.current;
    deltaXRef.current = 0;
    setDragDeltaX(0);

    if (Math.abs(dx) >= 28) {
      triggerAdvance(dx);
    } else if (allowTap && Math.abs(dx) < 10) {
      triggerAdvance(lang === 'ar' ? -1 : 1);
    }
  };

  const currentPhrase = TASBIH_PHRASES[phraseIdx] || TASBIH_PHRASES[0];
  const progressRatio = Math.min(1, cycleCount / goal);
  const progressDashOffset = (PROGRESS_CIRCUMFERENCE * (1 - progressRatio)).toFixed(2);
  const displayBeadCount = useMemo(() => {
    const padded = cycleCount < 10 ? `0${cycleCount}` : String(cycleCount);
    return lang === 'ar' ? formatNumber(cycleCount, 'ar').padStart(2, '٠') : padded;
  }, [cycleCount, lang]);

  const visualAngle = isDragging ? ringAngle + dragDeltaX * 0.28 : ringAngle;

  return (
    <section className="rounded-[28px] bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.12)] dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.5)] p-4 sm:p-6 flex flex-col justify-between gap-4 max-w-2xl mx-auto">
      {/* Contextual Tasbih Header */}
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#DBC0C3]/35 dark:border-white/10">
        <div>
          <h2 className="text-lg sm:text-xl font-bold font-quran text-[#1C1B1C] dark:text-[#E6E1E2]">
            {lang === 'ar' ? 'المسبحة الحلقية' : 'Circular Tasbih'}
          </h2>
          <p className="text-xs text-[#554245] dark:text-[#DBC0C3]">
            {lang === 'ar'
              ? 'اسحب الحلقة يميناً أو يساراً أو المس للتسبيح'
              : 'Swipe the bead ring left or right, or tap to count'}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setSoundEnabled((s) => !s)}
            aria-label={lang === 'ar' ? 'تبديل صوت الحبة' : 'Toggle bead sound'}
            className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors ${
              soundEnabled
                ? 'bg-[#AEEEEB] dark:bg-[#00504E] text-[#2E6E6C] dark:text-[#93D2CF]'
                : 'bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/60 dark:border-white/12 text-[#554245] dark:text-[#DBC0C3]'
            }`}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => {
              if (cycleCount === 0 && totalCount > 0) {
                onResetTotal();
              } else {
                onResetCycle();
              }
            }}
            aria-label={lang === 'ar' ? 'تصفير العداد' : 'Reset counter'}
            title={
              cycleCount === 0 && totalCount > 0
                ? lang === 'ar'
                  ? 'اضغط لتصفير المجموع الكلي'
                  : 'Tap to reset total'
                : lang === 'ar'
                ? 'تصفير الدورة الحالية'
                : 'Reset current cycle'
            }
            className="w-11 h-11 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/60 dark:border-white/12 text-[#6C1530] dark:text-[#FFB2BF] flex items-center justify-center hover:border-[#6C1530]/45 transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Total & Cycle Status Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 rounded-full bg-[#F7F2F3]/90 dark:bg-[#201F20]/90 border border-[#DBC0C3]/50 dark:border-white/10">
        <div className="flex items-center gap-1.5 text-xs text-[#554245] dark:text-[#DBC0C3] tabular-nums">
          <InfinityIcon className="w-4 h-4 text-[#276866] dark:text-[#93D2CF]" />
          <span>
            {lang === 'ar' ? 'المجموع:' : 'Total:'}{' '}
            <strong className="text-[#1C1B1C] dark:text-[#E6E1E2] font-bold">
              {formatNumber(totalCount, lang)}
            </strong>
          </span>
        </div>

        <div className="flex items-center gap-1">
          {([33, 99, 100] as const).map((targetOpt) => {
            const active = goal === targetOpt;
            return (
              <button
                key={targetOpt}
                type="button"
                onClick={() => onChangeGoal(targetOpt)}
                className={`min-h-[34px] px-3 py-1 rounded-full font-mono text-xs font-bold tabular-nums transition-colors ${
                  active
                    ? 'bg-[#276866] dark:bg-[#93D2CF] text-white dark:text-[#003736]'
                    : 'bg-white/75 dark:bg-[#141314]/70 text-[#554245] dark:text-[#DBC0C3] hover:text-[#1C1B1C] dark:hover:text-[#E6E1E2]'
                }`}
              >
                {formatNumber(targetOpt, lang)}
              </button>
            );
          })}
        </div>
      </div>

      {/* Interactive Circular 3D Bead Ring Stage */}
      <section
        ref={stageRef}
        aria-label={lang === 'ar' ? 'حلقة المسبحة القابلة للسحب' : 'Draggable Tasbih bead ring'}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={() => finishDrag(true)}
        onPointerCancel={() => finishDrag(false)}
        onKeyDown={(e) => {
          if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
            e.preventDefault();
            triggerAdvance(e.key === 'ArrowRight' ? 1 : -1);
          }
        }}
        tabIndex={0}
        className="relative flex flex-col items-center justify-center py-1 cursor-grab active:cursor-grabbing touch-none select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#276866] rounded-3xl"
      >
        <div className="relative w-80 h-96 flex items-center justify-center">
          <svg viewBox="0 0 320 380" className="w-80 h-96 overflow-visible pointer-events-none" aria-hidden="true">
            <defs>
              {/* Verdigris Jade Crystal Bead (3D Sphere) */}
              <radialGradient id="tasbih-jade-bead" cx="32%" cy="28%" r="68%">
                <stop offset="0%" stopColor="#E6FAF9" />
                <stop offset="22%" stopColor="#AEEEEB" />
                <stop offset="62%" stopColor="#276866" />
                <stop offset="100%" stopColor="#0E302F" />
              </radialGradient>

              {/* Rose Pearl Spacer Bead */}
              <radialGradient id="tasbih-pearl-bead" cx="32%" cy="28%" r="68%">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="40%" stopColor="#F8DCDF" />
                <stop offset="82%" stopColor="#DBC0C3" />
                <stop offset="100%" stopColor="#887275" />
              </radialGradient>

              {/* Pomegranate Imamah Finial Bead */}
              <radialGradient id="tasbih-pomegranate-imam" cx="32%" cy="28%" r="68%">
                <stop offset="0%" stopColor="#FFA8B9" />
                <stop offset="35%" stopColor="#8A2D46" />
                <stop offset="80%" stopColor="#6C1530" />
                <stop offset="100%" stopColor="#3D0919" />
              </radialGradient>

              <filter id="tasbih-ring-bead-shadow" x="-30%" y="-30%" width="160%" height="160%">
                <feDropShadow dx="0" dy="5" stdDeviation="4" floodColor="#174543" floodOpacity="0.22" />
              </filter>
            </defs>

            {/* Outer Silk Cord Circle */}
            <circle cx={RING_CX} cy={RING_CY} r={RING_RADIUS} fill="none" stroke="#887275" strokeWidth="3.5" />
            <circle cx={RING_CX} cy={RING_CY} r={RING_RADIUS - 1} fill="none" stroke="#DBC0C3" strokeWidth="1" />

            {/* Inner Progress Ring */}
            <circle cx={RING_CX} cy={RING_CY} r={PROGRESS_RADIUS} fill="none" stroke="#ECE7E8" strokeOpacity="0.65" strokeWidth="5" />
            <circle
              cx={RING_CX}
              cy={RING_CY}
              r={PROGRESS_RADIUS}
              fill="none"
              stroke="#276866"
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray={PROGRESS_CIRCUMFERENCE.toFixed(2)}
              strokeDashoffset={progressDashOffset}
              transform={`rotate(-90 ${RING_CX} ${RING_CY})`}
              className="transition-[stroke-dashoffset] duration-150 ease-out"
            />

            {/* Rotating Ring of Realistic 3D Beads */}
            <g
              filter="url(#tasbih-ring-bead-shadow)"
              style={{
                transformOrigin: `${RING_CX}px ${RING_CY}px`,
                transform: `rotate(${visualAngle.toFixed(1)}deg)`,
                transition: isDragging ? 'none' : 'transform 220ms cubic-bezier(0.2, 0.8, 0.2, 1)',
              }}
            >
              {VISUAL_BEADS.map((b) => (
                <g key={b.key}>
                  <circle
                    cx={b.bx.toFixed(1)}
                    cy={b.by.toFixed(1)}
                    r={b.r}
                    fill={b.isSpacer ? 'url(#tasbih-pearl-bead)' : 'url(#tasbih-jade-bead)'}
                  />
                  <ellipse
                    cx={b.hx.toFixed(1)}
                    cy={b.hy.toFixed(1)}
                    rx={b.hrx.toFixed(1)}
                    ry={b.hry.toFixed(1)}
                    fill="#FFFFFF"
                    opacity="0.55"
                    transform={`rotate(-25 ${b.hx.toFixed(1)} ${b.hy.toFixed(1)})`}
                  />
                </g>
              ))}
            </g>

            {/* Fixed Bottom Imamah Divider & Silk Tassel (الشرابة) */}
            <g transform="translate(160, 296)" filter="url(#tasbih-ring-bead-shadow)">
              <ellipse cx="0" cy="0" rx="11" ry="15" fill="url(#tasbih-pomegranate-imam)" />
              <ellipse cx="-3" cy="-5" rx="3" ry="5" fill="#FFFFFF" opacity="0.45" />
              <rect x="-6" y="14" width="12" height="5" rx="2.5" fill="#DBC0C3" />
              <path d="M -7 19 L 7 19 L 12 56 L -12 56 Z" fill="#6C1530" />
              <line x1="-5" y1="21" x2="-8" y2="56" stroke="#FFA8B9" strokeWidth="1" opacity="0.55" />
              <line x1="-2" y1="21" x2="-3" y2="56" stroke="#FFA8B9" strokeWidth="1" opacity="0.55" />
              <line x1="2" y1="21" x2="3" y2="56" stroke="#FFA8B9" strokeWidth="1" opacity="0.55" />
              <line x1="5" y1="21" x2="8" y2="56" stroke="#FFA8B9" strokeWidth="1" opacity="0.55" />
            </g>
          </svg>

          {/* Central Frosted Medallion inside the Bead Ring */}
          <div className="pointer-events-none absolute top-24 w-40 h-40 rounded-full bg-white/92 dark:bg-[#1C1B1C]/92 backdrop-blur-xl border border-white/90 dark:border-white/15 shadow-[0_16px_40px_-10px_rgba(39,104,102,0.22)] flex flex-col items-center justify-center gap-1 p-4 text-center">
            <span className="font-quran text-lg font-bold text-[#6C1530] dark:text-[#FFB2BF] leading-tight line-clamp-2">
              {lang === 'ar' ? currentPhrase.ar : currentPhrase.en}
            </span>
            <div className="flex items-baseline justify-center gap-1">
              <span className="font-mono text-3xl font-bold text-[#276866] dark:text-[#93D2CF] tabular-nums">
                {displayBeadCount}
              </span>
              <span className="font-mono text-xs font-medium text-[#554245] dark:text-[#DBC0C3] tabular-nums">
                / {formatNumber(goal, lang)}
              </span>
            </div>
            <span className="text-[11px] font-medium text-[#554245] dark:text-[#DBC0C3]">
              {lang === 'ar' ? 'اسحب أو المس للتسبيح' : 'Swipe or tap'}
            </span>
          </div>
        </div>
      </section>

      {/* Bottom Dhikr Selector Dock */}
      <div className="p-2 rounded-3xl bg-[#F7F2F3]/90 dark:bg-[#201F20]/90 border border-[#DBC0C3]/50 dark:border-white/10">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
          {TASBIH_PHRASES.map((phrase, idx) => {
            const active = phraseIdx === idx;
            return (
              <button
                key={phrase.id}
                type="button"
                onClick={() => onSelectPhrase(idx)}
                className={`min-h-[44px] px-3 py-2 rounded-2xl text-xs sm:text-sm font-semibold text-center transition-colors ${
                  active
                    ? 'bg-[#276866] dark:bg-[#93D2CF] text-white dark:text-[#003736]'
                    : 'bg-white/85 dark:bg-[#141314]/80 text-[#1C1B1C] dark:text-[#E6E1E2] hover:bg-white dark:hover:bg-[#2B292B]'
                }`}
              >
                {lang === 'ar' ? phrase.ar : phrase.en}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
};
