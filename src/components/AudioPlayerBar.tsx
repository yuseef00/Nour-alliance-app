import React, { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  FolderDown,
  ListMusic,
  Loader2,
  Maximize2,
  Minimize2,
  Play,
  RefreshCw,
  Search,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import crystalBackdropImg from '../assets/images/crystal_player_backdrop_1796480054499.jpg';
import surahCrystalMedallionImg from '../assets/images/surah_crystal_medallion_1796480054752.jpg';
import { AudioTrack, Chapter, Language, Reciter, Verse, VerseBookmark } from '../types/nour';
import { formatNumber, t } from '../i18n/translations';
import { downloadSurahToDevice, extractRadioReciterHint, fetchReciters } from '../services/mp3QuranApi';
import { fetchAllChapterVersesFromBundle } from '../services/quranApi';
import { RECITER_PORTRAITS_UPDATED_EVENT } from '../services/reciterPortraits';
import { ReciterAvatar } from './ReciterAvatar';

interface AudioPlayerBarProps {
  lang: Language;
  track: AudioTrack;
  chapters?: Chapter[];
  bookmarks?: VerseBookmark[];
  isPlaying: boolean;
  isBuffering: boolean;
  audioError: string | null;
  duration: number;
  speed: number;
  repeat: boolean;
  sleepMinutes: number | null;
  volume: number;
  isMuted: boolean;
  canSkipPrev: boolean;
  canSkipNext: boolean;
  queue?: AudioTrack[];
  onSelectQueueTrack?: (track: AudioTrack) => void;
  onRetryAudio?: () => void;
  onToggleBookmarkVerse?: (verse: Verse) => void;
  onPlayVerse?: (verse: Verse) => void;
  onSwitchReciter?: (reciter: Reciter) => void;
  onTogglePlay: () => void;
  onSeek: (time: number) => void;
  onSkipPrev: () => void;
  onSkipNext: () => void;
  onCycleSpeed: () => void;
  onToggleRepeat: () => void;
  onCycleSleep: () => void;
  onToggleMute: () => void;
  onVolumeChange: (vol: number) => void;
  onClose: () => void;
}

/* Bespoke Geometric Audio SVG Icons */
const IconPlayGlyph: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M8.2 5.4c0-1.05 1.15-1.7 2.04-1.15l9.4 5.8a1.35 1.35 0 0 1 0 2.3l-9.4 5.8c-.89.55-2.04-.1-2.04-1.15V5.4Z" />
  </svg>
);

const IconPauseGlyph: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <rect x="6.5" y="5" width="4.2" height="14" rx="1.6" />
    <rect x="13.3" y="5" width="4.2" height="14" rx="1.6" />
  </svg>
);

const IconSkipPrevGlyph: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <rect x="5" y="5.5" width="2.3" height="13" rx="1.15" />
    <path d="M18.2 6.2a1 1 0 0 0-1.52-.85l-7.9 4.9a1.2 1.2 0 0 0 0 2.04l7.9 4.9a1 1 0 0 0 1.52-.85V6.2Z" />
  </svg>
);

const IconSkipNextGlyph: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <rect x="16.7" y="5.5" width="2.3" height="13" rx="1.15" />
    <path d="M5.8 6.2a1 1 0 0 1 1.52-.85l7.9 4.9a1.2 1.2 0 0 1 0 2.04l-7.9 4.9a1 1 0 0 1-1.52-.85V6.2Z" />
  </svg>
);

const IconJump15Back: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M11 6.5 7.8 4 11 1.8" />
    <path d="M8.5 4.2A8 8 0 1 1 4.2 12" />
    <text x="12" y="15.2" textAnchor="middle" fill="currentColor" stroke="none" fontSize="7.4" fontWeight="700">15</text>
  </svg>
);

const IconJump15Forward: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="m13 6.5 3.2-2.5L13 1.8" />
    <path d="M15.5 4.2A8 8 0 1 0 19.8 12" />
    <text x="12" y="15.2" textAnchor="middle" fill="currentColor" stroke="none" fontSize="7.4" fontWeight="700">15</text>
  </svg>
);

const IconSanctuaryRepeat: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="m17 3 3 3-3 3" />
    <path d="M4 11V9a3 3 0 0 1 3-3h13" />
    <path d="m7 21-3-3 3-3" />
    <path d="M20 13v2a3 3 0 0 1-3 3H4" />
  </svg>
);

const IconCrescentSleep: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M20.2 14.8A8.3 8.3 0 0 1 9.2 3.8a8.5 8.5 0 1 0 11 11Z" />
    <path d="M16 4v3M14.5 5.5h3" />
  </svg>
);

const IconSpeedDial: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M12 14l4-4" />
    <path d="M3.5 13a8.5 8.5 0 1 1 17 0" />
    <circle cx="12" cy="14" r="1.4" fill="currentColor" />
  </svg>
);

function formatClock(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const total = Math.floor(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

function formatRemaining(currentTime: number, duration: number): string {
  if (!Number.isFinite(duration) || duration <= 0) return '00:00';
  const remaining = Math.max(0, duration - currentTime);
  return `-${formatClock(remaining)}`;
}

const CompactSeekTrack: React.FC<{
  currentTime: number;
  duration: number;
  onSeek: (time: number) => void;
  ariaLabel: string;
}> = ({ currentTime, duration, onSeek, ariaLabel }) => {
  const safeMax = duration > 0 ? duration : 100;
  const safeVal = Math.min(Math.max(0, currentTime), safeMax);
  const pct = duration > 0 ? Math.min(100, Math.max(0, (safeVal / safeMax) * 100)) : 0;
  return (
    <div className="relative w-full flex items-center h-5 group" dir="ltr">
      <div className="relative w-full h-1.5 rounded-full bg-[#DBC0C3]/55 dark:bg-[#554245]/55 overflow-hidden">
        <div
          className="h-full rounded-full bg-gradient-to-r from-[#6C1530] to-[#276866] dark:from-[#FFB2BF] dark:to-[#93D2CF] shadow-[0_0_8px_rgba(108,21,48,0.35)] dark:shadow-[0_0_8px_rgba(255,178,191,0.5)] transition-[width] duration-150 ease-linear"
          style={{ width: `${pct}%` }}
        />
      </div>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-[#6C1530] dark:bg-white ring-2 ring-white dark:ring-[#FFB2BF] shadow-sm transition-[left,transform] duration-150 group-hover:scale-125"
        style={{ left: `${pct}%` }}
      />
      <input
        type="range"
        min={0}
        max={safeMax}
        step={1}
        value={safeVal}
        onChange={(e) => onSeek(Number(e.target.value))}
        aria-label={ariaLabel}
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
      />
    </div>
  );
};

export const AudioPlayerBar: React.FC<AudioPlayerBarProps> = React.memo(({
  lang,
  track,
  chapters = [],
  bookmarks = [],
  isPlaying,
  isBuffering,
  audioError,
  duration,
  speed,
  repeat,
  sleepMinutes,
  volume,
  isMuted,
  canSkipPrev,
  canSkipNext,
  queue = [],
  onSelectQueueTrack,
  onRetryAudio,
  onToggleBookmarkVerse,
  onPlayVerse,
  onSwitchReciter,
  onTogglePlay,
  onSeek,
  onSkipPrev,
  onSkipNext,
  onCycleSpeed,
  onToggleRepeat,
  onCycleSleep,
  onToggleMute,
  onVolumeChange,
  onClose,
}) => {
  const copy = t(lang);
  const [expanded, setExpanded] = useState(false);
  const [mobileMinimized, setMobileMinimized] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  const [reciterPickerOpen, setReciterPickerOpen] = useState(false);
  const [recitersList, setRecitersList] = useState<Reciter[]>([]);
  const [reciterSearch, setReciterSearch] = useState('');
  const [loadingReciters, setLoadingReciters] = useState(false);
  const [surahVerses, setSurahVerses] = useState<Verse[]>([]);
  const [manualAyahIdx, setManualAyahIdx] = useState<number | null>(null);
  const [deviceDlPct, setDeviceDlPct] = useState<number | null>(null);
  const [deviceDlMsg, setDeviceDlMsg] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [, setPortraitTick] = useState(0);

  useEffect(() => {
    setCurrentTime(0);
  }, [track.id]);

  useEffect(() => {
    const onAudioTime = (e: Event) => {
      const sec = (e as CustomEvent<{ time?: number }>).detail?.time;
      if (typeof sec === 'number' && Number.isFinite(sec)) {
        setCurrentTime(sec);
      }
    };
    window.addEventListener('nour:audio-time', onAudioTime);
    return () => window.removeEventListener('nour:audio-time', onAudioTime);
  }, []);

  useEffect(() => {
    const onPortraitsUpdated = () => setPortraitTick((n) => n + 1);
    window.addEventListener(RECITER_PORTRAITS_UPDATED_EVENT, onPortraitsUpdated);
    return () => window.removeEventListener(RECITER_PORTRAITS_UPDATED_EVENT, onPortraitsUpdated);
  }, []);

  // Load full Surah verses locally from bundle whenever surahNumber changes
  useEffect(() => {
    setManualAyahIdx(null);
    if (!track.surahNumber || track.type === 'radio') {
      setSurahVerses([]);
      return;
    }
    let cancelled = false;
    void fetchAllChapterVersesFromBundle(track.surahNumber)
      .then((list) => {
        if (!cancelled) setSurahVerses(list);
      })
      .catch(() => {
        if (!cancelled) setSurahVerses([]);
      });
    return () => {
      cancelled = true;
    };
  }, [track.id, track.surahNumber, track.type]);

  // Lazy-load reciters directory when user opens Reciter Switcher
  useEffect(() => {
    if (!reciterPickerOpen || recitersList.length > 0) return;
    let cancelled = false;
    setLoadingReciters(true);
    void fetchReciters(lang)
      .then((list) => {
        if (!cancelled) setRecitersList(list);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingReciters(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reciterPickerOpen, recitersList.length, lang]);

  const isRadio = track.type === 'radio';
  const radioHint = isRadio ? extractRadioReciterHint(track.title) : null;
  const avatarName = radioHint || track.reciterName || track.subtitle;
  const showPortrait = !isRadio || Boolean(radioHint);
  const effectiveVolume = isMuted ? 0 : volume;
  const showEq = isPlaying && !isBuffering && !audioError;

  const activeChapter = useMemo(
    () => (track.surahNumber ? chapters.find((c) => c.id === track.surahNumber) : undefined),
    [chapters, track.surahNumber]
  );

  // Weighted progress checkpoints per Ayah so Surah MP3 tracks smoothly along verses
  const cumulativeWeights = useMemo(() => {
    if (surahVerses.length === 0) return [];
    let total = 0;
    const weights = surahVerses.map((v) => {
      const len = Math.max(12, v.text_uthmani.length);
      total += len;
      return total;
    });
    return weights.map((w) => w / Math.max(1, total));
  }, [surahVerses]);

  const syncedAyahIndex = useMemo(() => {
    if (surahVerses.length === 0) return 0;
    if (track.type === 'ayah' && track.verseKey) {
      const exact = surahVerses.findIndex((v) => v.verse_key === track.verseKey);
      if (exact >= 0) return exact;
    }
    if (duration <= 0 || cumulativeWeights.length === 0) return 0;
    const ratio = Math.min(0.9999, Math.max(0, currentTime / duration));
    const idx = cumulativeWeights.findIndex((threshold) => ratio <= threshold);
    return idx >= 0 ? idx : surahVerses.length - 1;
  }, [surahVerses, track.type, track.verseKey, duration, currentTime, cumulativeWeights]);

  const activeAyahIndex =
    manualAyahIdx !== null && manualAyahIdx >= 0 && manualAyahIdx < surahVerses.length
      ? manualAyahIdx
      : syncedAyahIndex;

  const displayedVerse: Verse | null = useMemo(() => {
    if (isRadio) return null;
    if (surahVerses.length > 0) {
      return surahVerses[activeAyahIndex] || surahVerses[0];
    }
    if (track.verseKey && track.verseText) {
      return {
        id: track.ayahNumber || 1,
        verse_number: track.ayahNumber || 1,
        verse_key: track.verseKey,
        hizb_number: 1,
        rub_el_hizb_number: 1,
        page_number: track.pageNumber || 1,
        juz_number: 1,
        text_uthmani: track.verseText,
      };
    }
    return null;
  }, [isRadio, surahVerses, activeAyahIndex, track]);

  const isDisplayedVerseBookmarked = Boolean(
    displayedVerse && bookmarks.some((b) => b.verseKey === displayedVerse.verse_key)
  );

  const filteredReciters = useMemo(() => {
    const q = reciterSearch.trim().toLowerCase();
    const pool = q
      ? recitersList.filter((r) => r.name.toLowerCase().includes(q))
      : recitersList;
    return pool.slice(0, 45);
  }, [recitersList, reciterSearch]);

  const jumpSeconds = (delta: number) => {
    if (isRadio) return;
    const upper = duration > 0 ? duration : currentTime + Math.max(0, delta);
    const nextTime = Math.min(upper, Math.max(0, currentTime + delta));
    onSeek(nextTime);
  };

  useEffect(() => {
    setDeviceDlPct(null);
    setDeviceDlMsg(null);
  }, [track.url]);

  const handleDownloadCurrentSurahToPhone = async () => {
    if (isRadio || !track.url || deviceDlPct !== null) return;
    setDeviceDlMsg(null);
    setDeviceDlPct(5);
    try {
      const res = await downloadSurahToDevice({
        url: track.url,
        title: surahDisplayName || track.title,
        reciterName: track.reciterName || track.subtitle,
        surahNumber: track.surahNumber,
        onProgress: (pct) => setDeviceDlPct(pct),
      });
      setDeviceDlMsg(
        res.mode === 'native'
          ? lang === 'ar'
            ? `تم بدء التنزيل إلى الهاتف (${res.folder || 'Downloads/Nour'})`
            : `Downloading to phone (${res.folder || 'Downloads/Nour'})`
          : lang === 'ar'
          ? 'تم تنزيل ملف السورة (MP3) إلى جهازك'
          : 'Surah MP3 downloaded to device'
      );
    } catch {
      setDeviceDlMsg(
        lang === 'ar' ? 'تعذر تنزيل السورة للهاتف حالياً' : 'Unable to download Surah to phone'
      );
    } finally {
      setDeviceDlPct(null);
    }
  };

  const totalSurahAyahs = activeChapter?.verses_count || surahVerses.length || 1;
  const surahDisplayName = activeChapter
    ? lang === 'ar'
      ? `سورة ${activeChapter.name_arabic}`
      : activeChapter.name_simple
    : track.title.split('·')[0].trim();

  const surahMetaLine = activeChapter
    ? lang === 'ar'
      ? `${activeChapter.revelation_place === 'makkah' ? 'مكية' : 'مدنية'} · ${formatNumber(activeChapter.verses_count, lang)} آية`
      : `${activeChapter.revelation_place === 'makkah' ? 'Makki' : 'Madani'} · ${activeChapter.verses_count} Ayahs`
    : track.subtitle;

  return (
    <>
      {/* Full-Screen Crystal Now-Playing Sanctuary ("بلور") — Responsive for Mobile & Desktop */}
      {expanded && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lang === 'ar' ? 'شاشة التشغيل الحالي — بلور' : 'Crystal Now Playing'}
          className="fixed inset-0 z-50 overflow-y-auto bg-[#FDF8F9] dark:bg-[#141314] text-[#1C1B1C] dark:text-[#E6E1E2]"
        >
          {/* Atmospheric Crystal Backdrop */}
          <div className="fixed inset-0 pointer-events-none -z-0">
            <img
              src={crystalBackdropImg}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover opacity-80 dark:opacity-25"
            />
            <div className="absolute inset-0 bg-[#FDF8F9]/62 dark:bg-[#141314]/82 backdrop-blur-sm" />
          </div>

          <div className="relative z-10 min-h-full w-full max-w-lg mx-auto px-5 py-6 pt-safe pb-8 flex flex-col justify-between gap-4">
            {/* Top Navigation Bar */}
            <header className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setQueueOpen(false);
                  setReciterPickerOpen(false);
                  setExpanded(false);
                }}
                aria-label={lang === 'ar' ? 'طي المشغّل' : 'Collapse player'}
                className="w-11 h-11 rounded-full bg-white/85 dark:bg-[#1C1B1C]/85 backdrop-blur-md border border-white/90 dark:border-white/15 text-[#1C1B1C] dark:text-[#E6E1E2] shadow-sm hover:bg-white dark:hover:bg-[#2B292B] active:scale-95 transition-transform flex items-center justify-center shrink-0"
              >
                <ChevronDown className="w-5 h-5" />
              </button>

              <div className="flex flex-col items-center text-center px-5 py-1.5 rounded-full bg-white/70 dark:bg-[#1C1B1C]/75 backdrop-blur-md border border-white/85 dark:border-white/15">
                <span className="text-[11px] font-medium text-[#554245] dark:text-[#DBC0C3] leading-tight">
                  {isRadio
                    ? lang === 'ar'
                      ? 'بث مباشر'
                      : 'Live Radio'
                    : lang === 'ar'
                    ? 'تلاوة الآن'
                    : 'Now Playing'}
                </span>
                <span className="text-sm font-semibold text-[#1C1B1C] dark:text-[#E6E1E2] leading-tight">
                  {track.type === 'ayah'
                    ? lang === 'ar'
                      ? 'التلاوة المتتبعة'
                      : 'Tracked Ayah'
                    : isRadio
                    ? lang === 'ar'
                      ? 'الإذاعات القرآنية'
                      : 'Quran Radio'
                    : lang === 'ar'
                    ? 'المصحف المرتل'
                    : 'Holy Recitation'}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setQueueOpen((prev) => !prev)}
                aria-label={lang === 'ar' ? 'قائمة التلاوة' : 'Playback Queue'}
                aria-expanded={queueOpen}
                className={`w-11 h-11 rounded-full backdrop-blur-md border shadow-sm active:scale-95 transition-all flex items-center justify-center shrink-0 ${
                  queueOpen
                    ? 'bg-[#6C1530] border-[#6C1530] text-white dark:bg-[#FFB2BF] dark:border-[#FFB2BF] dark:text-[#620C29]'
                    : 'bg-white/85 dark:bg-[#1C1B1C]/85 border-white/90 dark:border-white/15 text-[#1C1B1C] dark:text-[#E6E1E2] hover:bg-white dark:hover:bg-[#2B292B]'
                }`}
              >
                <ListMusic className="w-5 h-5" />
              </button>
            </header>

            {/* Crystal Centerpiece & Surah Identity */}
            <section className="flex flex-col items-center gap-4">
              <div className="relative p-3 rounded-full bg-white/65 dark:bg-[#1C1B1C]/70 backdrop-blur-xl border border-white/90 dark:border-white/15 shadow-[0_24px_60px_-15px_rgba(108,21,48,0.18)]">
                <div className="relative w-44 h-44 rounded-full overflow-hidden border border-white/80 dark:border-white/15 bg-gradient-to-br from-[#F7F2F3] to-[#ECE7E8] dark:from-[#201F20] dark:to-[#141314]">
                  <img
                    src={surahCrystalMedallionImg}
                    alt={lang === 'ar' ? `زخرفة بلورية لـ ${surahDisplayName}` : `Crystal medallion for ${surahDisplayName}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-[#FDF8F9]/35 dark:bg-[#141314]/55 flex flex-col items-center justify-center p-4 text-center">
                    <span className="text-[11px] font-semibold text-[#554245] dark:text-[#DBC0C3] bg-white/88 dark:bg-[#1C1B1C]/85 backdrop-blur-md px-3 py-0.5 rounded-full mb-1.5 tabular-nums shadow-xs">
                      {surahMetaLine}
                    </span>
                    <h2 className="font-quran text-2xl sm:text-3xl font-bold text-[#1C1B1C] dark:text-[#FFFFFF] drop-shadow-xs text-balance leading-snug">
                      {surahDisplayName}
                    </h2>
                  </div>
                </div>
              </div>

              {/* Interactive Reciter Selector Pill */}
              <button
                type="button"
                onClick={() => !isRadio && onSwitchReciter && setReciterPickerOpen(true)}
                disabled={isRadio || !onSwitchReciter}
                className="min-h-[44px] inline-flex items-center gap-2.5 px-4 py-2 rounded-full bg-white/85 dark:bg-[#1C1B1C]/85 backdrop-blur-md border border-white/90 dark:border-white/15 text-[#1C1B1C] dark:text-[#E6E1E2] shadow-sm hover:bg-white dark:hover:bg-[#2B292B] active:scale-[0.98] transition-all disabled:cursor-default max-w-full"
              >
                {showPortrait ? (
                  <ReciterAvatar
                    name={avatarName}
                    reciterId={track.reciterId}
                    size="xs"
                    active={isPlaying}
                    className="w-6 h-6 shrink-0"
                  />
                ) : (
                  <span className="w-2.5 h-2.5 rounded-full bg-[#276866] dark:bg-[#93D2CF] shrink-0" />
                )}
                <span className="text-sm font-medium truncate">
                  {track.reciterName || track.subtitle}
                </span>
                {!isRadio && onSwitchReciter && (
                  <ChevronDown className="w-4 h-4 text-[#554245] dark:text-[#DBC0C3] shrink-0" />
                )}
              </button>
            </section>

            {/* Synchronized Ayah Glass Card */}
            <article className="w-full p-5 sm:p-6 rounded-[28px] bg-white/82 dark:bg-[#1C1B1C]/85 backdrop-blur-xl border border-white/90 dark:border-white/15 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.12)] flex flex-col gap-3">
              <header className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-2 min-w-0">
                  {/* Live waveform bars when active */}
                  <span className="flex items-end gap-0.5 h-3.5 shrink-0 text-[#276866] dark:text-[#93D2CF]" aria-hidden="true">
                    {showEq ? (
                      <>
                        <span className="w-0.5 h-2.5 rounded-full bg-current eq-bar eq-bar-1" />
                        <span className="w-0.5 h-3.5 rounded-full bg-current eq-bar eq-bar-2" />
                        <span className="w-0.5 h-2 rounded-full bg-current eq-bar eq-bar-3" />
                      </>
                    ) : (
                      <span className="w-1.5 h-1.5 rounded-full bg-current mb-1" />
                    )}
                  </span>
                  <span className="text-xs font-semibold text-[#276866] dark:text-[#93D2CF] tabular-nums truncate">
                    {isRadio
                      ? lang === 'ar'
                        ? 'بث إذاعي متواصل'
                        : 'Continuous Live Stream'
                      : displayedVerse
                      ? lang === 'ar'
                        ? `الآية ${formatNumber(displayedVerse.verse_number, lang)} من ${formatNumber(totalSurahAyahs, lang)}`
                        : `Ayah ${displayedVerse.verse_number} of ${totalSurahAyahs}`
                      : track.title}
                  </span>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {!isRadio && surahVerses.length > 1 && (
                    <>
                      <button
                        type="button"
                        disabled={activeAyahIndex <= 0}
                        onClick={() => setManualAyahIdx(Math.max(0, activeAyahIndex - 1))}
                        aria-label={lang === 'ar' ? 'عرض الآية السابقة' : 'Previous Ayah preview'}
                        className="w-8 h-8 rounded-full hover:bg-[#6C1530]/10 dark:hover:bg-white/10 text-[#554245] dark:text-[#DBC0C3] disabled:opacity-30 flex items-center justify-center transition-colors"
                      >
                        {lang === 'ar' ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
                      </button>
                      <button
                        type="button"
                        disabled={activeAyahIndex >= surahVerses.length - 1}
                        onClick={() => setManualAyahIdx(Math.min(surahVerses.length - 1, activeAyahIndex + 1))}
                        aria-label={lang === 'ar' ? 'عرض الآية التالية' : 'Next Ayah preview'}
                        className="w-8 h-8 rounded-full hover:bg-[#6C1530]/10 dark:hover:bg-white/10 text-[#554245] dark:text-[#DBC0C3] disabled:opacity-30 flex items-center justify-center transition-colors"
                      >
                        {lang === 'ar' ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                      </button>
                    </>
                  )}

                  {displayedVerse && track.type === 'surah' && onPlayVerse && (
                    <button
                      type="button"
                      onClick={() => onPlayVerse(displayedVerse)}
                      title={lang === 'ar' ? 'الاستماع لهذه الآية تحديداً' : 'Listen to this specific Ayah'}
                      aria-label={lang === 'ar' ? 'تشغيل هذه الآية' : 'Play this Ayah'}
                      className="h-8 px-2.5 rounded-full bg-[#276866]/12 dark:bg-[#93D2CF]/15 text-[#276866] dark:text-[#93D2CF] text-[11px] font-bold flex items-center gap-1 hover:bg-[#276866]/20 transition-colors"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      <span>{lang === 'ar' ? 'تتبع' : 'Sync'}</span>
                    </button>
                  )}

                  {displayedVerse && onToggleBookmarkVerse && (
                    <button
                      type="button"
                      onClick={() => onToggleBookmarkVerse(displayedVerse)}
                      aria-label={
                        isDisplayedVerseBookmarked
                          ? lang === 'ar'
                            ? 'إزالة الآية من المفضلة'
                            : 'Remove verse bookmark'
                          : lang === 'ar'
                          ? 'حفظ الآية في المفضلة'
                          : 'Bookmark verse'
                      }
                      aria-pressed={isDisplayedVerseBookmarked}
                      className="w-9 h-9 rounded-full hover:bg-[#6C1530]/10 dark:hover:bg-white/10 text-[#6C1530] dark:text-[#FFB2BF] flex items-center justify-center transition-colors"
                    >
                      <Bookmark
                        className={`w-4.5 h-4.5 ${isDisplayedVerseBookmarked ? 'fill-current' : ''}`}
                      />
                    </button>
                  )}
                </div>
              </header>

              <div className="py-1 max-h-40 overflow-y-auto">
                {isRadio ? (
                  <p className="font-quran text-2xl sm:text-[26px] leading-[1.8] text-center text-[#1C1B1C] dark:text-[#E6E1E2] text-balance">
                    {track.title}
                  </p>
                ) : displayedVerse ? (
                  <p
                    className="font-quran text-2xl sm:text-[27px] leading-[1.9] text-center text-[#1C1B1C] dark:text-[#E6E1E2] text-balance"
                    dir="rtl"
                  >
                    ﴿{displayedVerse.text_uthmani}﴾
                  </p>
                ) : (
                  <p className="font-quran text-xl text-center text-[#554245] dark:text-[#DBC0C3]">
                    {track.title}
                  </p>
                )}
              </div>

              {manualAyahIdx !== null && track.type === 'surah' && (
                <div className="flex justify-center">
                  <button
                    type="button"
                    onClick={() => setManualAyahIdx(null)}
                    className="text-[11px] font-semibold text-[#6C1530] dark:text-[#FFB2BF] hover:underline"
                  >
                    {lang === 'ar' ? 'العودة للمزامنة التلقائية مع الصوت' : 'Return to auto-synced Ayah'}
                  </button>
                </div>
              )}
            </article>

            {audioError && (
              <div
                role="alert"
                className="w-full rounded-2xl bg-[#FFDAD6] dark:bg-[#93000A]/80 border border-[#BA1A1A]/30 px-4 py-3 text-xs text-[#93000A] dark:text-[#FFDAD6] flex items-center justify-between gap-2"
              >
                <span>{audioError}</span>
                {onRetryAudio && (
                  <button
                    type="button"
                    onClick={onRetryAudio}
                    className="min-h-[36px] px-3 rounded-full bg-[#6C1530] text-white font-bold flex items-center gap-1 shrink-0"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>{lang === 'ar' ? 'إعادة' : 'Retry'}</span>
                  </button>
                )}
              </div>
            )}

            {/* Audio Scrubber & Transport Dock */}
            <section className="w-full p-5 sm:p-6 rounded-[28px] bg-white/85 dark:bg-[#1C1B1C]/88 backdrop-blur-xl border border-white/90 dark:border-white/15 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.12)] flex flex-col gap-4">
              {!isRadio && (
                <label className="w-full flex flex-col gap-1.5" dir="ltr">
                  <span className="sr-only">
                    {lang === 'ar' ? 'موضع التلاوة' : 'Playback position'}
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={duration > 0 ? duration : 100}
                    step={1}
                    value={Math.min(Math.max(0, currentTime), duration > 0 ? duration : 100)}
                    onChange={(e) => onSeek(Number(e.target.value))}
                    className="crystal-range w-full cursor-pointer"
                  />
                  <div className="flex items-center justify-between text-xs font-mono tabular-nums text-[#554245] dark:text-[#DBC0C3]">
                    <span>{formatClock(currentTime)}</span>
                    <span>{duration > 0 ? formatClock(duration) : formatRemaining(currentTime, duration)}</span>
                  </div>
                </label>
              )}

              {/* Main Transport Controls */}
              <div className="flex items-center justify-center gap-4 sm:gap-5">
                {!isRadio && (
                  <button
                    type="button"
                    onClick={() => jumpSeconds(-15)}
                    aria-label={lang === 'ar' ? 'ترجيع ١٥ ثانية' : 'Rewind 15 seconds'}
                    className="w-10 h-10 rounded-full bg-white/75 dark:bg-[#2B292B]/80 border border-white/90 dark:border-white/10 text-[#554245] dark:text-[#DBC0C3] hover:bg-white active:scale-95 transition-transform flex items-center justify-center"
                  >
                    <IconJump15Back className="w-4.5 h-4.5" />
                  </button>
                )}

                {!isRadio && (
                  <button
                    type="button"
                    disabled={!canSkipPrev}
                    onClick={onSkipPrev}
                    aria-label={track.type === 'ayah' ? (lang === 'ar' ? 'الآية السابقة' : 'Previous Ayah') : lang === 'ar' ? 'السورة السابقة' : 'Previous Surah'}
                    className="w-11 h-11 rounded-full bg-white/85 dark:bg-[#2B292B] border border-white/90 dark:border-white/15 text-[#1C1B1C] dark:text-[#E6E1E2] shadow-sm hover:bg-white disabled:opacity-35 active:scale-95 transition-transform flex items-center justify-center"
                  >
                    {lang === 'ar' ? <IconSkipNextGlyph className="w-5 h-5" /> : <IconSkipPrevGlyph className="w-5 h-5" />}
                  </button>
                )}

                <button
                  type="button"
                  onClick={onTogglePlay}
                  aria-label={isPlaying ? (lang === 'ar' ? 'إيقاف مؤقت' : 'Pause') : lang === 'ar' ? 'تشغيل' : 'Play'}
                  className="w-16 h-16 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] shadow-[0_12px_28px_-6px_rgba(108,21,48,0.4)] hover:bg-[#8A2D46] dark:hover:brightness-105 active:scale-95 transition-all flex items-center justify-center shrink-0"
                >
                  {isBuffering ? (
                    <Loader2 className="w-7 h-7 animate-spin" />
                  ) : isPlaying ? (
                    <IconPauseGlyph className="w-7 h-7" />
                  ) : (
                    <IconPlayGlyph className="w-7 h-7" />
                  )}
                </button>

                {!isRadio && (
                  <button
                    type="button"
                    disabled={!canSkipNext}
                    onClick={onSkipNext}
                    aria-label={track.type === 'ayah' ? (lang === 'ar' ? 'الآية التالية' : 'Next Ayah') : lang === 'ar' ? 'السورة التالية' : 'Next Surah'}
                    className="w-11 h-11 rounded-full bg-white/85 dark:bg-[#2B292B] border border-white/90 dark:border-white/15 text-[#1C1B1C] dark:text-[#E6E1E2] shadow-sm hover:bg-white disabled:opacity-35 active:scale-95 transition-transform flex items-center justify-center"
                  >
                    {lang === 'ar' ? <IconSkipPrevGlyph className="w-5 h-5" /> : <IconSkipNextGlyph className="w-5 h-5" />}
                  </button>
                )}

                {!isRadio && (
                  <button
                    type="button"
                    onClick={() => jumpSeconds(15)}
                    aria-label={lang === 'ar' ? 'تقديم ١٥ ثانية' : 'Forward 15 seconds'}
                    className="w-10 h-10 rounded-full bg-white/75 dark:bg-[#2B292B]/80 border border-white/90 dark:border-white/10 text-[#554245] dark:text-[#DBC0C3] hover:bg-white active:scale-95 transition-transform flex items-center justify-center"
                  >
                    <IconJump15Forward className="w-4.5 h-4.5" />
                  </button>
                )}
              </div>

              {/* Volume row */}
              <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-2xl bg-[#F7F2F3]/80 dark:bg-[#141314]/65" dir="ltr">
                <button
                  type="button"
                  onClick={onToggleMute}
                  aria-label={isMuted || volume === 0 ? (lang === 'ar' ? 'إلغاء الكتم' : 'Unmute') : lang === 'ar' ? 'كتم الصوت' : 'Mute'}
                  className="w-8 h-8 rounded-full hover:bg-black/5 dark:hover:bg-white/10 flex items-center justify-center text-[#554245] dark:text-[#DBC0C3]"
                >
                  {isMuted || volume === 0 ? <VolumeX className="w-4 h-4 text-[#6C1530] dark:text-[#FFB2BF]" /> : <Volume2 className="w-4 h-4" />}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={effectiveVolume}
                  onChange={(e) => onVolumeChange(Number(e.target.value))}
                  aria-label={lang === 'ar' ? 'مستوى الصوت' : 'Volume'}
                  className="crystal-range flex-1 cursor-pointer"
                />
              </div>

              {/* Secondary Utility Strip */}
              <div
                className={`grid gap-2 pt-3 border-t border-[#DBC0C3]/55 dark:border-[#554245]/55 ${
                  !isRadio && track.type === 'surah' ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'
                }`}
              >
                {!isRadio && (
                  <button
                    type="button"
                    onClick={onCycleSpeed}
                    aria-label={copy.speed}
                    className="min-h-[42px] inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-full bg-white/70 dark:bg-[#2B292B]/75 hover:bg-white dark:hover:bg-[#363435] text-[#1C1B1C] dark:text-[#E6E1E2] text-xs font-semibold tabular-nums transition-colors"
                  >
                    <IconSpeedDial className="w-4 h-4 text-[#554245] dark:text-[#DBC0C3] shrink-0" />
                    <span>{formatNumber(speed, lang)}x</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onCycleSleep}
                  aria-label={copy.sleepTimer}
                  className={`min-h-[42px] inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-full text-xs font-semibold tabular-nums transition-colors ${
                    isRadio ? 'col-span-3' : ''
                  } ${
                    sleepMinutes
                      ? 'bg-[#AEEEEB] text-[#2E6E6C] dark:bg-[#00504E] dark:text-[#93D2CF]'
                      : 'bg-white/70 dark:bg-[#2B292B]/75 hover:bg-white dark:hover:bg-[#363435] text-[#1C1B1C] dark:text-[#E6E1E2]'
                  }`}
                >
                  <IconCrescentSleep className="w-4 h-4 shrink-0" />
                  <span className="truncate">
                    {sleepMinutes
                      ? lang === 'ar'
                        ? `${formatNumber(sleepMinutes, lang)} د`
                        : `${sleepMinutes}m`
                      : copy.sleepTimer}
                  </span>
                </button>

                {!isRadio && (
                  <button
                    type="button"
                    onClick={onToggleRepeat}
                    aria-label={copy.repeat}
                    aria-pressed={repeat}
                    className={`min-h-[42px] inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-full text-xs font-semibold transition-colors ${
                      repeat
                        ? 'bg-[#6C1530]/15 text-[#6C1530] dark:bg-[#FFB2BF]/20 dark:text-[#FFB2BF]'
                        : 'bg-white/70 dark:bg-[#2B292B]/75 hover:bg-white dark:hover:bg-[#363435] text-[#1C1B1C] dark:text-[#E6E1E2]'
                    }`}
                  >
                    <IconSanctuaryRepeat className="w-4 h-4 shrink-0" />
                    <span className="truncate">
                      {repeat
                        ? track.type === 'ayah'
                          ? lang === 'ar'
                            ? 'تكرار آية'
                            : 'Loop Ayah'
                          : lang === 'ar'
                          ? 'تكرار سورة'
                          : 'Loop Surah'
                        : lang === 'ar'
                        ? 'بلا تكرار'
                        : 'No Repeat'}
                    </span>
                  </button>
                )}

                {!isRadio && track.type === 'surah' && (
                  <button
                    type="button"
                    disabled={deviceDlPct !== null}
                    onClick={() => void handleDownloadCurrentSurahToPhone()}
                    aria-label={lang === 'ar' ? 'تنزيل السورة مباشرة للهاتف' : 'Download Surah to phone'}
                    className="min-h-[42px] inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-full bg-[#AEEEEB]/75 dark:bg-[#00504E]/80 hover:brightness-95 text-[#2E6E6C] dark:text-[#93D2CF] text-xs font-bold tabular-nums transition-all disabled:opacity-65"
                  >
                    {deviceDlPct !== null ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                        <span>{formatNumber(deviceDlPct, lang)}%</span>
                      </>
                    ) : (
                      <>
                        <FolderDown className="w-4 h-4 shrink-0" />
                        <span className="truncate">{lang === 'ar' ? 'تنزيل للهاتف' : 'Save MP3'}</span>
                      </>
                    )}
                  </button>
                )}
              </div>

              {deviceDlMsg && (
                <p className="text-[11px] text-center font-semibold text-[#276866] dark:text-[#93D2CF]">
                  {deviceDlMsg}
                </p>
              )}
            </section>

            {/* Close player text link at bottom */}
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => {
                  setExpanded(false);
                  onClose();
                }}
                className="text-xs font-medium text-[#554245] dark:text-[#DBC0C3] hover:text-[#6C1530] dark:hover:text-[#FFB2BF] transition-colors py-1"
              >
                {lang === 'ar' ? 'إغلاق مشغل التلاوة' : 'Close Audio Player'}
              </button>
            </div>
          </div>

          {/* Queue Overlay Sheet */}
          {queueOpen && (
            <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
              <div className="w-full max-w-lg max-h-[75vh] rounded-t-3xl sm:rounded-3xl bg-[#FDF8F9]/95 dark:bg-[#1C1B1C]/95 backdrop-blur-xl border border-white/80 dark:border-white/15 p-5 flex flex-col gap-3 shadow-2xl">
                <div className="flex items-center justify-between pb-2 border-b border-[#DBC0C3]/40 dark:border-white/10">
                  <h3 className="font-bold text-sm text-[#6C1530] dark:text-[#FFB2BF] flex items-center gap-2">
                    <ListMusic className="w-4 h-4" />
                    <span>{lang === 'ar' ? 'قائمة التلاوة' : 'Playback Queue'}</span>
                  </h3>
                  <button
                    type="button"
                    onClick={() => setQueueOpen(false)}
                    aria-label={lang === 'ar' ? 'إغلاق القائمة' : 'Close queue'}
                    className="w-9 h-9 rounded-full hover:bg-black/5 dark:hover:bg-white/10 flex items-center justify-center"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="overflow-y-auto space-y-1.5 pe-1">
                  {queue.length > 0 ? (
                    queue.map((qItem) => {
                      const isCurrent = qItem.url === track.url;
                      const qHint = qItem.type === 'radio' ? extractRadioReciterHint(qItem.title) : null;
                      const qAvatarName = qHint || qItem.reciterName || qItem.subtitle;
                      return (
                        <button
                          key={qItem.id}
                          type="button"
                          onClick={() => {
                            onSelectQueueTrack?.(qItem);
                            setQueueOpen(false);
                          }}
                          className={`w-full min-h-[46px] px-3 py-2 rounded-2xl text-start text-xs flex items-center justify-between gap-2 transition-colors ${
                            isCurrent
                              ? 'bg-[#6C1530] text-white dark:bg-[#FFB2BF] dark:text-[#620C29] font-bold'
                              : 'hover:bg-[#6C1530]/8 dark:hover:bg-white/10'
                          }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <ReciterAvatar
                              name={qAvatarName}
                              reciterId={qItem.reciterId}
                              size="xs"
                              active={isCurrent}
                            />
                            <span className="truncate">{qItem.title}</span>
                          </span>
                          <span className="text-[11px] opacity-80 shrink-0 truncate max-w-[110px]">
                            {qItem.reciterName || qItem.subtitle}
                          </span>
                        </button>
                      );
                    })
                  ) : (
                    <p className="text-xs text-center py-8 text-[#554245] dark:text-[#DBC0C3]">
                      {lang === 'ar'
                        ? 'تشغّل حالياً مقطعاً منفرداً. اختر قارئاً أو سورة من «الاستماع» لملء القائمة.'
                        : 'Playing single track. Start playback from Listen view to populate the queue.'}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Reciter Switcher Sheet */}
          {reciterPickerOpen && (
            <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
              <div className="w-full max-w-lg max-h-[78vh] rounded-t-3xl sm:rounded-3xl bg-[#FDF8F9]/96 dark:bg-[#1C1B1C]/96 backdrop-blur-xl border border-white/80 dark:border-white/15 p-5 flex flex-col gap-3 shadow-2xl">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-sm text-[#6C1530] dark:text-[#FFB2BF]">
                    {lang === 'ar' ? 'تغيير القارئ' : 'Switch Reciter'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setReciterPickerOpen(false)}
                    aria-label={lang === 'ar' ? 'إغلاق' : 'Close'}
                    className="w-9 h-9 rounded-full hover:bg-black/5 dark:hover:bg-white/10 flex items-center justify-center"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="relative">
                  <Search className="w-4 h-4 text-[#554245] dark:text-[#DBC0C3] absolute start-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={reciterSearch}
                    onChange={(e) => setReciterSearch(e.target.value)}
                    placeholder={lang === 'ar' ? 'ابحث باسم القارئ...' : 'Search reciter name...'}
                    className="w-full min-h-[42px] ps-10 pe-3 rounded-2xl bg-[#F7F2F3] dark:bg-[#141314] border border-[#DBC0C3]/60 dark:border-[#554245] text-xs"
                  />
                </div>

                <div className="overflow-y-auto space-y-1.5 pe-1">
                  {loadingReciters ? (
                    <div className="py-10 flex items-center justify-center gap-2 text-xs text-[#554245] dark:text-[#DBC0C3]">
                      <Loader2 className="w-4 h-4 animate-spin text-[#6C1530] dark:text-[#FFB2BF]" />
                      <span>{lang === 'ar' ? 'جارٍ تحميل القرّاء...' : 'Loading reciters...'}</span>
                    </div>
                  ) : (
                    filteredReciters.map((r) => {
                      const active = r.id === track.reciterId;
                      return (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => {
                            onSwitchReciter?.(r);
                            setReciterPickerOpen(false);
                          }}
                          className={`w-full min-h-[46px] px-3 py-2 rounded-2xl text-start text-xs flex items-center justify-between gap-2 transition-colors ${
                            active
                              ? 'bg-[#6C1530] text-white dark:bg-[#FFB2BF] dark:text-[#620C29] font-bold'
                              : 'hover:bg-[#6C1530]/8 dark:hover:bg-white/10'
                          }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <ReciterAvatar name={r.name} reciterId={r.id} size="xs" active={active} />
                            <span className="truncate">{r.name}</span>
                          </span>
                          <span className="text-[10px] opacity-75 shrink-0 truncate max-w-[100px]">
                            {r.moshaf[0]?.name || ''}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Minimized Floating Capsule on Mobile for Maximum Reading Space */}
      {mobileMinimized && !expanded && (
        <div className={`lg:hidden flex justify-end ${!showEq ? 'is-paused' : ''}`}>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/95 dark:bg-[#201F20]/95 backdrop-blur-xl text-[#1C1B1C] dark:text-[#E6E1E2] border border-[#6C1530]/20 dark:border-[#FFB2BF]/30 p-1.5 pe-2 shadow-[0_14px_34px_-10px_rgba(108,21,48,0.28)] dark:shadow-[0_16px_38px_-10px_rgba(0,0,0,0.65)] max-w-[92vw]">
            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? (lang === 'ar' ? 'إيقاف مؤقت' : 'Pause') : lang === 'ar' ? 'تشغيل' : 'Play'}
              className="relative w-9 h-9 rounded-full bg-[#6C1530] text-white dark:bg-[#FFB2BF] dark:text-[#620C29] flex items-center justify-center shrink-0 shadow-sm"
            >
              {isBuffering ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : isPlaying ? (
                <IconPauseGlyph className="w-4 h-4" />
              ) : (
                <IconPlayGlyph className="w-4 h-4" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setMobileMinimized(false)}
              className="min-w-0 min-h-[36px] px-1.5 text-start flex items-center gap-2"
              aria-label={lang === 'ar' ? 'إظهار شريط المشغل' : 'Show player bar'}
            >
              {showPortrait && (
                <ReciterAvatar
                  name={avatarName}
                  reciterId={track.reciterId}
                  size="xs"
                  active={isPlaying}
                />
              )}
              <span className="flex items-end gap-[2px] h-3 shrink-0" aria-hidden="true">
                <span className="w-[2px] h-full rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] wave-bar" />
                <span className="w-[2px] h-full rounded-full bg-[#276866] dark:bg-[#93D2CF] wave-bar" />
                <span className="w-[2px] h-full rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] wave-bar" />
              </span>
              <span className="text-[11px] font-bold truncate max-w-[130px]">{surahDisplayName}</span>
              <Maximize2 className="w-3.5 h-3.5 text-[#6C1530] dark:text-[#FFB2BF] shrink-0" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={lang === 'ar' ? 'إغلاق المشغل' : 'Close player'}
              className="w-8 h-8 rounded-full text-[#554245] dark:text-[#DBC0C3] hover:bg-black/5 dark:hover:bg-white/10 flex items-center justify-center shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Persistent Compact Crystal Mini Player Bar (Tap Track or Expand Button to open Crystal Sanctuary) */}
      <div
        className={`${mobileMinimized ? 'hidden lg:block' : ''} ${!showEq ? 'is-paused' : ''} relative overflow-hidden rounded-[24px] bg-white/94 dark:bg-[#201F20]/92 backdrop-blur-2xl text-[#1C1B1C] dark:text-[#E6E1E2] border border-[#6C1530]/20 dark:border-[#FFB2BF]/25 px-3 py-2.5 sm:px-4 sm:py-3 space-y-2 shadow-[0_20px_48px_-14px_rgba(108,21,48,0.2)] dark:shadow-[0_24px_48px_-12px_rgba(0,0,0,0.68)] transition-all`}
      >
        {/* Top specular glass rim & soft dual crystal gradient */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-[#6C1530]/25 dark:via-[#FFB2BF]/45 to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#6C1530]/[0.04] via-transparent to-[#276866]/[0.05] dark:from-[#8A2D46]/[0.12] dark:via-transparent dark:to-[#00504E]/[0.12]"
        />

        {/* Row 1: Reciter Halo + Surah/Ayah Wave Header + Transport Controls */}
        <div className="relative z-10 flex items-center justify-between gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="min-w-0 flex items-center gap-2.5 sm:gap-3 flex-1 text-start cursor-pointer group"
            aria-label={lang === 'ar' ? 'فتح شاشة التشغيل البلورية' : 'Open Crystal player'}
          >
            {showPortrait && (
              <div className="relative shrink-0 w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center">
                <div
                  aria-hidden="true"
                  className="halo-spin absolute inset-[-2px] rounded-full bg-[conic-gradient(from_0deg,#6C1530_0deg,#276866_140deg,transparent_220deg,#6C1530_360deg)] dark:bg-[conic-gradient(from_0deg,#FFB2BF_0deg,#93D2CF_140deg,transparent_220deg,#FFB2BF_360deg)] opacity-75 blur-[0.5px]"
                />
                <div className="relative z-10 rounded-full p-[1.5px] bg-white dark:bg-[#201F20]">
                  <ReciterAvatar
                    name={avatarName}
                    reciterId={track.reciterId}
                    size="sm"
                    active={isPlaying}
                  />
                </div>
              </div>
            )}

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <p className="text-xs sm:text-sm font-bold truncate text-[#1C1B1C] dark:text-[#E6E1E2] shimmer-sweep">
                  {surahDisplayName}
                </p>
                {displayedVerse && !isRadio && (
                  <span className="text-[11px] font-medium text-[#276866] dark:text-[#93D2CF] shrink-0 tabular-nums">
                    · {copy.ayah} {formatNumber(displayedVerse.verse_number, lang)}
                  </span>
                )}
                {/* Animated Acoustic Equalizer */}
                <span className="flex items-end gap-[2px] h-3.5 shrink-0 ms-0.5" aria-hidden="true">
                  <span className="w-[2.5px] h-full rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] wave-bar" />
                  <span className="w-[2.5px] h-full rounded-full bg-[#276866] dark:bg-[#93D2CF] wave-bar" />
                  <span className="w-[2.5px] h-full rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] wave-bar" />
                  <span className="w-[2.5px] h-full rounded-full bg-[#276866] dark:bg-[#93D2CF] wave-bar" />
                </span>
              </div>
              <p
                className={`text-[11px] truncate mt-0.5 ${
                  audioError
                    ? 'text-[#BA1A1A] dark:text-[#FFB4AB] font-semibold'
                    : 'text-[#554245] dark:text-[#DBC0C3]'
                }`}
              >
                {audioError ? audioError : track.reciterName || track.subtitle}
                {isRadio && !audioError ? ` · ${lang === 'ar' ? 'بث مباشر' : 'Live'}` : ''}
              </p>
            </div>
          </button>

          {/* Transport & Ayah Controls */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {audioError && onRetryAudio && (
              <button
                type="button"
                onClick={onRetryAudio}
                className="min-h-[36px] px-2.5 rounded-full bg-[#6C1530] text-white dark:bg-[#FFB2BF] dark:text-[#620C29] text-[11px] font-bold flex items-center gap-1"
              >
                <RefreshCw className="w-3 h-3" />
                <span>{lang === 'ar' ? 'إعادة' : 'Retry'}</span>
              </button>
            )}

            {!isRadio && (
              <button
                type="button"
                disabled={!canSkipPrev}
                onClick={onSkipPrev}
                aria-label={lang === 'ar' ? 'السابق' : 'Previous'}
                className="hidden sm:flex w-9 h-9 rounded-full bg-[#F7F2F3] dark:bg-[#2B292B] border border-[#DBC0C3]/60 dark:border-[#554245]/60 text-[#1C1B1C] dark:text-[#E6E1E2] hover:border-[#6C1530]/40 dark:hover:border-[#FFB2BF]/40 disabled:opacity-35 items-center justify-center shrink-0 transition-colors"
              >
                {lang === 'ar' ? <IconSkipNextGlyph className="w-4 h-4" /> : <IconSkipPrevGlyph className="w-4 h-4" />}
              </button>
            )}

            {/* Primary Circular Play/Pause Button with Animated Ripple Halo */}
            <div className="relative flex items-center justify-center">
              <span
                aria-hidden="true"
                className="play-ripple pointer-events-none absolute inset-0 rounded-full border-2 border-[#6C1530]/60 dark:border-[#FFB2BF]/70"
              />
              <button
                type="button"
                onClick={onTogglePlay}
                aria-label={isPlaying ? (lang === 'ar' ? 'إيقاف مؤقت' : 'Pause') : lang === 'ar' ? 'تشغيل' : 'Play'}
                className="relative z-10 w-11 h-11 rounded-full bg-[#6C1530] text-white dark:bg-[#FFB2BF] dark:text-[#620C29] flex items-center justify-center shrink-0 hover:brightness-105 active:scale-95 transition-all shadow-[0_6px_18px_-4px_rgba(108,21,48,0.45)] dark:shadow-[0_6px_18px_-4px_rgba(255,178,191,0.4)]"
              >
                {isBuffering ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : isPlaying ? (
                  <IconPauseGlyph className="w-4 h-4" />
                ) : (
                  <IconPlayGlyph className="w-4 h-4" />
                )}
              </button>
            </div>

            {!isRadio && (
              <button
                type="button"
                disabled={!canSkipNext}
                onClick={onSkipNext}
                aria-label={lang === 'ar' ? 'التالي' : 'Next'}
                className="hidden sm:flex w-9 h-9 rounded-full bg-[#F7F2F3] dark:bg-[#2B292B] border border-[#DBC0C3]/60 dark:border-[#554245]/60 text-[#1C1B1C] dark:text-[#E6E1E2] hover:border-[#6C1530]/40 dark:hover:border-[#FFB2BF]/40 disabled:opacity-35 items-center justify-center shrink-0 transition-colors"
              >
                {lang === 'ar' ? <IconSkipPrevGlyph className="w-4 h-4" /> : <IconSkipNextGlyph className="w-4 h-4" />}
              </button>
            )}

            {/* Quick Ayah Preview Up/Down Controls */}
            {!isRadio && surahVerses.length > 1 && (
              <div className="flex items-center rounded-full bg-[#F7F2F3] dark:bg-[#2B292B] border border-[#DBC0C3]/60 dark:border-[#554245]/60 p-0.5 shrink-0">
                <button
                  type="button"
                  disabled={activeAyahIndex <= 0}
                  onClick={() => setManualAyahIdx(Math.max(0, activeAyahIndex - 1))}
                  aria-label={lang === 'ar' ? 'الآية السابقة' : 'Previous Ayah'}
                  className="w-7 h-7 rounded-full hover:bg-black/5 dark:hover:bg-white/10 text-[#554245] dark:text-[#DBC0C3] disabled:opacity-30 flex items-center justify-center transition-colors"
                >
                  <ChevronUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={activeAyahIndex >= surahVerses.length - 1}
                  onClick={() => setManualAyahIdx(Math.min(surahVerses.length - 1, activeAyahIndex + 1))}
                  aria-label={lang === 'ar' ? 'الآية التالية' : 'Next Ayah'}
                  className="w-7 h-7 rounded-full hover:bg-black/5 dark:hover:bg-white/10 text-[#554245] dark:text-[#DBC0C3] disabled:opacity-30 flex items-center justify-center transition-colors"
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {!isRadio && (
              <button
                type="button"
                onClick={onCycleSpeed}
                aria-label={copy.speed}
                className="hidden md:flex min-h-[34px] min-w-[38px] px-2 rounded-full bg-[#F7F2F3] dark:bg-[#2B292B] border border-[#DBC0C3]/60 dark:border-[#554245]/60 hover:border-[#6C1530]/40 dark:hover:border-[#FFB2BF]/40 text-[11px] font-bold tabular-nums items-center justify-center transition-colors"
              >
                {speed}x
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileMinimized(true)}
              aria-label={lang === 'ar' ? 'تصغير الشريط' : 'Minimize bar'}
              className="lg:hidden w-8 h-8 rounded-full hover:bg-black/5 dark:hover:bg-white/10 text-[#554245] dark:text-[#DBC0C3] flex items-center justify-center"
            >
              <Minimize2 className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setExpanded(true)}
              aria-label={lang === 'ar' ? 'توسيع المشغل البلوري' : 'Expand Crystal player'}
              className="w-8 h-8 rounded-full hover:bg-black/5 dark:hover:bg-white/10 text-[#6C1530] dark:text-[#FFB2BF] flex items-center justify-center"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label={lang === 'ar' ? 'إغلاق المشغل' : 'Close player'}
              className="w-8 h-8 rounded-full hover:bg-black/5 dark:hover:bg-white/10 text-[#554245] dark:text-[#DBC0C3] flex items-center justify-center transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Row 2: Live Animated Ayah Strip */}
        {!isRadio && displayedVerse ? (
          <div className="relative z-10 flex items-center gap-2 rounded-xl bg-[#F7F2F3]/85 dark:bg-[#141314]/55 border border-[#DBC0C3]/55 dark:border-[#554245]/40 px-3 py-1.5">
            <button
              key={displayedVerse.verse_key}
              type="button"
              onClick={() => setExpanded(true)}
              className="ayah-animate flex-1 min-w-0 text-center"
              aria-label={lang === 'ar' ? 'فتح الآية في المشغل الموسع' : 'Open Ayah in full player'}
            >
              <p
                className="font-quran text-sm sm:text-base leading-relaxed text-[#1C1B1C] dark:text-[#E6E1E2] truncate"
                dir="rtl"
              >
                ﴿{displayedVerse.text_uthmani}﴾
              </p>
            </button>
            {manualAyahIdx !== null && track.type === 'surah' && (
              <button
                type="button"
                onClick={() => setManualAyahIdx(null)}
                className="text-[10px] font-bold text-[#276866] dark:text-[#93D2CF] hover:underline shrink-0"
              >
                {lang === 'ar' ? 'مزامنة' : 'Sync'}
              </button>
            )}
          </div>
        ) : null}

        {/* Row 3: Luminous Crystal Seek Progress Bar + Tabular-Nums Clock */}
        {!isRadio && (
          <div
            className="relative z-10 flex items-center gap-2.5 text-[10px] font-mono tabular-nums text-[#554245] dark:text-[#DBC0C3]"
            dir="ltr"
          >
            <span className="w-10 text-end">{formatClock(currentTime)}</span>
            <div className="flex-1">
              <CompactSeekTrack
                currentTime={currentTime}
                duration={duration}
                onSeek={onSeek}
                ariaLabel={lang === 'ar' ? 'التحكم بموضع التلاوة' : 'Seek audio'}
              />
            </div>
            <span className="w-11 text-start">{formatRemaining(currentTime, duration)}</span>
          </div>
        )}
      </div>
    </>
  );
});
