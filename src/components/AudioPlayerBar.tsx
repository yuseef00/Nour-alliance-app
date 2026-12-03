import React, { useEffect, useState } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import { AudioTrack, Language } from '../types/nour';
import { formatNumber, t } from '../i18n/translations';
import { extractRadioReciterHint } from '../services/mp3QuranApi';
import { getReciterPortraitUrl, RECITER_PORTRAITS_UPDATED_EVENT } from '../services/reciterPortraits';
import { ReciterAvatar } from './ReciterAvatar';

interface AudioPlayerBarProps {
  lang: Language;
  track: AudioTrack;
  isPlaying: boolean;
  isBuffering: boolean;
  audioError: string | null;
  currentTime: number;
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

const IconQueueScroll: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M4 7h12M4 12h12M4 17h7" />
    <path d="M16.5 19.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z" />
    <path d="M18.5 17.5V10l3-1" />
  </svg>
);

const IconSpeakerGlyph: React.FC<{ muted: boolean; className?: string }> = ({ muted, className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M11 5 6.5 9H3.5a1 1 0 0 0-1 1v4a1 1 0 0 0 1 1h3L11 19V5Z" />
    {muted ? (
      <path d="m20.5 9.5-5 5m0-5 5 5" />
    ) : (
      <>
        <path d="M15.2 9.2a4.2 4.2 0 0 1 0 5.6" />
        <path d="M18 6.8a7.6 7.6 0 0 1 0 10.4" />
      </>
    )}
  </svg>
);

const IconChevronVertical: React.FC<{ direction: 'up' | 'down'; className?: string }> = ({ direction, className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    {direction === 'up' ? <path d="m6 15 6-6 6 6" /> : <path d="m6 9 6 6 6-6" />}
  </svg>
);

const IconCloseGlyph: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" className={className} aria-hidden="true">
    <path d="M6.5 6.5 17.5 17.5M17.5 6.5 6.5 17.5" />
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

const SeekTrack: React.FC<{
  currentTime: number;
  duration: number;
  onSeek: (time: number) => void;
  ariaLabel: string;
  compact?: boolean;
}> = ({ currentTime, duration, onSeek, ariaLabel, compact = false }) => {
  const safeMax = duration > 0 ? duration : 100;
  const safeVal = Math.min(Math.max(0, currentTime), safeMax);
  return (
    <div className={`relative w-full flex items-center ${compact ? 'h-4' : 'h-6'}`}>
      <progress
        value={duration > 0 ? safeVal : 0}
        max={safeMax}
        aria-hidden="true"
        className={`nour-audio-progress w-full pointer-events-none appearance-none rounded-full overflow-hidden ${
          compact ? 'h-1.5' : 'h-2'
        }`}
      />
      <input
        type="range"
        min={0}
        max={safeMax}
        step={1}
        value={safeVal}
        onChange={(e) => onSeek(Number(e.target.value))}
        aria-label={ariaLabel}
        className="nour-range-thumb absolute inset-0 w-full h-full opacity-95 appearance-none bg-transparent cursor-pointer"
      />
    </div>
  );
};

export const AudioPlayerBar: React.FC<AudioPlayerBarProps> = ({
  lang,
  track,
  isPlaying,
  isBuffering,
  audioError,
  currentTime,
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
  const [mobileExpanded, setMobileExpanded] = useState(false);
  const [mobileMinimized, setMobileMinimized] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  const [, setPortraitTick] = useState(0);

  useEffect(() => {
    const onPortraitsUpdated = () => setPortraitTick((n) => n + 1);
    window.addEventListener(RECITER_PORTRAITS_UPDATED_EVENT, onPortraitsUpdated);
    return () => window.removeEventListener(RECITER_PORTRAITS_UPDATED_EVENT, onPortraitsUpdated);
  }, []);

  const isRadio = track.type === 'radio';
  const radioHint = isRadio ? extractRadioReciterHint(track.title) : null;
  const avatarName = radioHint || track.reciterName || track.subtitle;
  const showPortrait = !isRadio || Boolean(radioHint);
  const expandedPortraitUrl = showPortrait ? getReciterPortraitUrl(avatarName, track.reciterId) : '';
  const effectiveVolume = isMuted ? 0 : volume;
  const showEq = isPlaying && !isBuffering && !audioError;

  const jumpSeconds = (delta: number) => {
    if (isRadio) return;
    const upper = duration > 0 ? duration : currentTime + Math.max(0, delta);
    const nextTime = Math.min(upper, Math.max(0, currentTime + delta));
    onSeek(nextTime);
  };

  return (
    <>
      {/* Full-Screen Expandable Sanctuary Sheet on Mobile */}
      {mobileExpanded && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lang === 'ar' ? 'مشغل التلاوة الموسّع' : 'Expanded Audio Player'}
          className="lg:hidden fixed inset-0 z-50 hero-emerald-surface text-[#f7f3ea] flex flex-col justify-between p-5 pt-safe pb-8 overflow-y-auto"
        >
          {/* Header Row */}
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setMobileExpanded(false)}
              aria-label={lang === 'ar' ? 'تصغير المشغل' : 'Minimize player'}
              className="w-11 h-11 rounded-full bg-white/10 border border-white/15 hover:bg-white/20 flex items-center justify-center transition-colors"
            >
              <IconChevronVertical direction="down" className="w-5 h-5" />
            </button>
            <div className="text-center space-y-0.5">
              <span className="text-xs font-bold text-[#c9a44c] block">
                {isRadio
                  ? lang === 'ar'
                    ? 'بث إذاعي مباشر'
                    : 'Live Radio'
                  : lang === 'ar'
                  ? 'التلاوة الجارية'
                  : 'Now Playing'}
              </span>
              {!isRadio && duration > 0 && (
                <span className="text-[11px] text-[#f7f3ea]/65 tabular-nums">
                  {formatClock(duration)}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setMobileExpanded(false);
                onClose();
              }}
              aria-label={lang === 'ar' ? 'إغلاق المشغل' : 'Close player'}
              className="w-11 h-11 rounded-full bg-white/10 border border-white/15 hover:bg-white/20 flex items-center justify-center transition-colors"
            >
              <IconCloseGlyph className="w-5 h-5" />
            </button>
          </div>

          {/* Centered Architectural Mihrab Stage */}
          <div className="flex flex-col items-center text-center gap-4 my-auto py-4">
            <div className="relative rounded-t-[96px] rounded-b-3xl border border-[#c9a44c]/35 bg-[#062a1e]/60 px-9 pt-8 pb-6 flex flex-col items-center gap-4 shadow-2xl">
              {showPortrait && expandedPortraitUrl && (
                <img
                  src={expandedPortraitUrl}
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full rounded-t-[96px] rounded-b-3xl object-cover blur-2xl opacity-25 pointer-events-none"
                />
              )}

              <div className="relative flex items-center justify-center">
                <ReciterAvatar
                  name={avatarName}
                  reciterId={track.reciterId}
                  size="xl"
                  active={isPlaying}
                  className="relative z-10 w-32 h-32 ring-4 ring-[#c9a44c]/65 shadow-2xl"
                />
              </div>

              {/* Live 4-bar Equalizer */}
              <div className="h-5 flex items-end justify-center gap-1 relative z-10" aria-hidden="true">
                {showEq ? (
                  <>
                    <span className="w-1 h-3 rounded-full bg-[#c9a44c] eq-bar eq-bar-1" />
                    <span className="w-1 h-5 rounded-full bg-[#f4e6c2] eq-bar eq-bar-2" />
                    <span className="w-1 h-3.5 rounded-full bg-[#c9a44c] eq-bar eq-bar-3" />
                    <span className="w-1 h-4.5 rounded-full bg-[#f4e6c2] eq-bar eq-bar-4" />
                  </>
                ) : (
                  <span className="text-[11px] font-semibold text-[#c9a44c]/85">
                    {isBuffering
                      ? lang === 'ar'
                        ? 'جاري التحميل...'
                        : 'Buffering...'
                      : lang === 'ar'
                      ? 'متوقف مؤقتاً'
                      : 'Paused'}
                  </span>
                )}
              </div>
            </div>

            <div className="space-y-1 max-w-sm px-2">
              <h2 className="font-quran text-2xl sm:text-3xl font-bold leading-snug text-[#f7f3ea] text-balance">
                {track.title}
              </h2>
              <p className="text-sm text-[#e8c872]/90 font-medium">
                {track.reciterName || track.subtitle}
              </p>
            </div>

            {audioError && (
              <div
                role="alert"
                className="w-full max-w-sm rounded-2xl bg-red-500/20 border border-red-300/40 px-4 py-3 text-xs flex items-center justify-between gap-2"
              >
                <span>{audioError}</span>
                {onRetryAudio && (
                  <button
                    type="button"
                    onClick={onRetryAudio}
                    className="min-h-[36px] px-3 rounded-full bg-[#c9a44c] text-[#17211d] font-bold flex items-center gap-1 shrink-0"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>{lang === 'ar' ? 'إعادة' : 'Retry'}</span>
                  </button>
                )}
              </div>
            )}

            {!isRadio && (
              <div className="w-full max-w-sm space-y-1.5 pt-1" dir="ltr">
                <SeekTrack
                  currentTime={currentTime}
                  duration={duration}
                  onSeek={onSeek}
                  ariaLabel={lang === 'ar' ? 'التحكم بموضع التلاوة' : 'Seek audio'}
                />
                <div className="flex items-center justify-between text-xs font-mono tabular-nums text-[#f7f3ea]/85">
                  <span>{formatClock(currentTime)}</span>
                  <span>{formatRemaining(currentTime, duration)}</span>
                </div>
              </div>
            )}

            {/* Primary Transport Console */}
            <div className="flex items-center justify-center gap-3 sm:gap-4 pt-1">
              {!isRadio && (
                <button
                  type="button"
                  disabled={!canSkipPrev}
                  onClick={onSkipPrev}
                  aria-label={lang === 'ar' ? 'السورة السابقة' : 'Previous'}
                  className="w-11 h-11 rounded-full bg-white/10 border border-white/15 hover:bg-white/20 disabled:opacity-35 flex items-center justify-center transition-colors"
                >
                  {lang === 'ar' ? <IconSkipNextGlyph className="w-4 h-4" /> : <IconSkipPrevGlyph className="w-4 h-4" />}
                </button>
              )}

              {!isRadio && (
                <button
                  type="button"
                  onClick={() => jumpSeconds(-15)}
                  aria-label={lang === 'ar' ? 'ترجيع ١٥ ثانية' : 'Rewind 15 seconds'}
                  className="w-11 h-11 rounded-full bg-white/10 border border-white/15 hover:bg-white/20 flex items-center justify-center transition-colors"
                >
                  <IconJump15Back className="w-5 h-5" />
                </button>
              )}

              <button
                type="button"
                onClick={onTogglePlay}
                aria-label={isPlaying ? (lang === 'ar' ? 'إيقاف مؤقت' : 'Pause') : lang === 'ar' ? 'تشغيل' : 'Play'}
                className="w-16 h-16 rounded-full bg-gradient-to-br from-[#f2dc9b] via-[#c9a44c] to-[#9b7626] text-[#11221b] border border-[#fff2cb]/70 flex items-center justify-center shadow-[0_12px_28px_rgba(0,0,0,0.4)] hover:brightness-105 active:scale-95 transition-transform"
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
                  onClick={() => jumpSeconds(15)}
                  aria-label={lang === 'ar' ? 'تقديم ١٥ ثانية' : 'Forward 15 seconds'}
                  className="w-11 h-11 rounded-full bg-white/10 border border-white/15 hover:bg-white/20 flex items-center justify-center transition-colors"
                >
                  <IconJump15Forward className="w-5 h-5" />
                </button>
              )}

              {!isRadio && (
                <button
                  type="button"
                  disabled={!canSkipNext}
                  onClick={onSkipNext}
                  aria-label={lang === 'ar' ? 'السورة التالية' : 'Next'}
                  className="w-11 h-11 rounded-full bg-white/10 border border-white/15 hover:bg-white/20 disabled:opacity-35 flex items-center justify-center transition-colors"
                >
                  {lang === 'ar' ? <IconSkipPrevGlyph className="w-4 h-4" /> : <IconSkipNextGlyph className="w-4 h-4" />}
                </button>
              )}
            </div>
          </div>

          {/* Lower Volume & Tools Deck */}
          <div className="space-y-3.5 max-w-sm w-full mx-auto">
            <div className="flex items-center gap-3 px-4 py-2.5 rounded-2xl bg-black/20 border border-white/12" dir="ltr">
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={isMuted || volume === 0 ? (lang === 'ar' ? 'إلغاء كتم الصوت' : 'Unmute') : lang === 'ar' ? 'كتم الصوت' : 'Mute'}
                className="w-9 h-9 rounded-full hover:bg-white/15 flex items-center justify-center shrink-0"
              >
                <IconSpeakerGlyph muted={isMuted || volume === 0} className={`w-4 h-4 ${isMuted || volume === 0 ? 'text-[#c9a44c]' : ''}`} />
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={effectiveVolume}
                onChange={(e) => onVolumeChange(Number(e.target.value))}
                aria-label={lang === 'ar' ? 'مستوى الصوت' : 'Volume'}
                className="nour-range-thumb w-full h-1.5 rounded-full appearance-none cursor-pointer bg-white/25"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              {!isRadio && (
                <>
                  <button
                    type="button"
                    onClick={onCycleSpeed}
                    aria-label={copy.speed}
                    className="min-h-[44px] px-3 rounded-2xl bg-white/10 border border-white/12 text-xs font-bold tabular-nums hover:bg-white/18 transition-colors whitespace-nowrap"
                  >
                    {formatNumber(speed, lang)}x
                  </button>
                  <button
                    type="button"
                    onClick={onToggleRepeat}
                    aria-label={copy.repeat}
                    aria-pressed={repeat}
                    className={`min-h-[44px] px-3 rounded-2xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                      repeat ? 'bg-[#c9a44c] border-[#f4e6c2] text-[#11221b]' : 'bg-white/10 border-white/12 hover:bg-white/18'
                    }`}
                  >
                    <IconSanctuaryRepeat className="w-4 h-4 shrink-0" />
                    <span>{copy.repeat}</span>
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={onCycleSleep}
                aria-label={copy.sleepTimer}
                className={`min-h-[44px] px-3 rounded-2xl border text-xs font-bold flex items-center justify-center gap-1.5 tabular-nums transition-colors whitespace-nowrap ${
                  isRadio ? 'col-span-3' : ''
                } ${
                  sleepMinutes ? 'bg-[#c9a44c] border-[#f4e6c2] text-[#11221b]' : 'bg-white/10 border-white/12 hover:bg-white/18'
                }`}
              >
                <IconCrescentSleep className="w-4 h-4 shrink-0" />
                <span>{sleepMinutes ? `${formatNumber(sleepMinutes, lang)}m` : copy.sleepTimer}</span>
              </button>
            </div>

            {queue.length > 0 && (
              <div className="rounded-2xl bg-black/25 border border-white/15 p-3 space-y-2 max-h-48 overflow-y-auto">
                <p className="text-xs font-bold text-[#c9a44c] flex items-center gap-1.5 px-1">
                  <IconQueueScroll className="w-4 h-4" />
                  <span>{lang === 'ar' ? 'قائمة التشغيل' : 'Playback Queue'}</span>
                </p>
                {queue.map((qItem) => {
                  const isCurrent = qItem.url === track.url;
                  const qHint = qItem.type === 'radio' ? extractRadioReciterHint(qItem.title) : null;
                  const qAvatarName = qHint || qItem.reciterName || qItem.subtitle;
                  return (
                    <button
                      key={qItem.id}
                      type="button"
                      onClick={() => onSelectQueueTrack?.(qItem)}
                      className={`w-full min-h-[44px] px-2.5 py-1.5 rounded-xl text-start text-xs flex items-center justify-between gap-2 transition-colors ${
                        isCurrent ? 'bg-[#c9a44c] text-[#11221b] font-bold' : 'hover:bg-white/10'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <ReciterAvatar
                          name={qAvatarName}
                          reciterId={qItem.reciterId}
                          size="xs"
                          active={isCurrent}
                        />
                        <span className="truncate">{qItem.title}</span>
                      </span>
                      <span className="text-[11px] opacity-80 shrink-0 truncate max-w-[100px]">
                        {qItem.reciterName || qItem.subtitle}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Minimized Floating Capsule on Mobile for Maximum Reading Space */}
      {mobileMinimized && !mobileExpanded && (
        <div className="lg:hidden flex justify-end">
          <div className="inline-flex items-center gap-1.5 rounded-full crystal-dock text-[#f7f3ea] border border-[#c9a44c]/60 p-1.5 pe-2 shadow-xl max-w-[90vw]">
            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? (lang === 'ar' ? 'إيقاف مؤقت' : 'Pause') : lang === 'ar' ? 'تشغيل' : 'Play'}
              className="w-9 h-9 rounded-full bg-gradient-to-br from-[#f2dc9b] to-[#c9a44c] text-[#11221b] flex items-center justify-center shrink-0 shadow-sm"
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
              {showEq && (
                <span className="flex items-end gap-0.5 h-3 shrink-0" aria-hidden="true">
                  <span className="w-0.5 h-2.5 rounded-full bg-[#c9a44c] eq-bar eq-bar-1" />
                  <span className="w-0.5 h-3 rounded-full bg-[#f7f3ea] eq-bar eq-bar-2" />
                  <span className="w-0.5 h-2 rounded-full bg-[#c9a44c] eq-bar eq-bar-3" />
                </span>
              )}
              <span className="text-[11px] font-bold truncate max-w-[130px]">{track.title}</span>
              <IconChevronVertical direction="up" className="w-3.5 h-3.5 text-[#c9a44c] shrink-0" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={lang === 'ar' ? 'إغلاق المشغل' : 'Close player'}
              className="w-8 h-8 rounded-full hover:bg-white/15 flex items-center justify-center shrink-0"
            >
              <IconCloseGlyph className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Persistent Docked Sanctuary Console */}
      <div className={`${mobileMinimized ? 'hidden lg:block' : ''} relative rounded-3xl crystal-dock text-[#f7f3ea] border border-[#c9a44c]/55 px-3 py-2.5 sm:px-4 sm:py-3 space-y-2 shadow-2xl transition-all`}>
        {/* Desktop Expandable Queue Popover */}
        {queueOpen && queue.length > 0 && (
          <div className="absolute bottom-full mb-2.5 end-0 w-72 sm:w-80 max-h-64 overflow-y-auto rounded-2xl crystal-dock border border-[#c9a44c]/50 p-3 shadow-2xl space-y-1.5 z-50">
            <div className="flex items-center justify-between pb-2 border-b border-white/15">
              <span className="text-xs font-bold text-[#c9a44c] flex items-center gap-1.5">
                <IconQueueScroll className="w-4 h-4" />
                <span>{lang === 'ar' ? 'قائمة التشغيل' : 'Queue'}</span>
              </span>
              <button
                type="button"
                onClick={() => setQueueOpen(false)}
                aria-label={lang === 'ar' ? 'إغلاق القائمة' : 'Close queue'}
                className="w-8 h-8 rounded-full hover:bg-white/15 flex items-center justify-center"
              >
                <IconCloseGlyph className="w-3.5 h-3.5" />
              </button>
            </div>
            {queue.map((qItem) => {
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
                  className={`w-full min-h-[42px] px-2.5 py-1.5 rounded-xl text-start text-xs flex items-center justify-between gap-2 transition-colors ${
                    isCurrent ? 'bg-[#c9a44c] text-[#11221b] font-bold' : 'hover:bg-white/10'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <ReciterAvatar
                      name={qAvatarName}
                      reciterId={qItem.reciterId}
                      size="xs"
                      active={isCurrent}
                    />
                    <span className="truncate">{qItem.title}</span>
                  </span>
                  <span className="text-[10px] opacity-80 shrink-0 truncate max-w-[95px]">
                    {qItem.reciterName || qItem.subtitle}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <div className="flex items-center justify-between gap-2 sm:gap-3">
          {/* Left: Track Info + Avatar + Equalizer */}
          <button
            type="button"
            onClick={() => setMobileExpanded(true)}
            className="min-w-0 flex items-center gap-2.5 flex-1 text-start lg:cursor-default"
            aria-label={lang === 'ar' ? 'توسيع مشغل التلاوة' : 'Expand player'}
          >
            {showPortrait && (
              <ReciterAvatar
                name={avatarName}
                reciterId={track.reciterId}
                size="sm"
                active={isPlaying}
                className="ring-2 ring-[#c9a44c]/45"
              />
            )}
            {showEq && (
              <div className="flex items-end gap-0.5 h-4 shrink-0" aria-hidden="true">
                <span className="w-0.5 h-3 rounded-full bg-[#c9a44c] eq-bar eq-bar-1" />
                <span className="w-0.5 h-4 rounded-full bg-[#f4e6c2] eq-bar eq-bar-2" />
                <span className="w-0.5 h-2.5 rounded-full bg-[#c9a44c] eq-bar eq-bar-3" />
                <span className="w-0.5 h-3.5 rounded-full bg-[#f4e6c2] eq-bar eq-bar-4" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs sm:text-sm font-bold truncate text-[#f7f3ea]">{track.title}</p>
              <p className="text-[11px] text-[#e8c872]/90 truncate">
                {audioError ? audioError : track.reciterName || track.subtitle}
                {isRadio && !audioError ? ` · ${lang === 'ar' ? 'بث مباشر' : 'Live'}` : ''}
              </p>
            </div>
          </button>

          {/* Center: Sculpted Play Medallion & Skip/Seek Controls */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {!isRadio && (
              <button
                type="button"
                disabled={!canSkipPrev}
                onClick={onSkipPrev}
                aria-label={lang === 'ar' ? 'السابق' : 'Previous'}
                className="hidden sm:flex w-9 h-9 rounded-full bg-white/10 border border-white/10 hover:bg-white/20 disabled:opacity-35 items-center justify-center shrink-0 transition-colors"
              >
                {lang === 'ar' ? <IconSkipNextGlyph className="w-4 h-4" /> : <IconSkipPrevGlyph className="w-4 h-4" />}
              </button>
            )}

            {!isRadio && (
              <button
                type="button"
                onClick={() => jumpSeconds(-15)}
                aria-label={lang === 'ar' ? 'ترجيع ١٥ ثانية' : 'Rewind 15s'}
                title={lang === 'ar' ? '-١٥ ثانية' : '-15s'}
                className="hidden md:flex w-9 h-9 rounded-full bg-white/10 border border-white/10 hover:bg-white/20 items-center justify-center shrink-0 transition-colors"
              >
                <IconJump15Back className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? (lang === 'ar' ? 'إيقاف مؤقت' : 'Pause') : lang === 'ar' ? 'تشغيل' : 'Play'}
              className="w-11 h-11 rounded-full bg-gradient-to-br from-[#f2dc9b] via-[#c9a44c] to-[#9b7626] text-[#11221b] border border-[#fff2cb]/70 flex items-center justify-center shrink-0 hover:brightness-105 active:scale-95 transition-all shadow-md"
            >
              {isBuffering ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : isPlaying ? (
                <IconPauseGlyph className="w-4 h-4" />
              ) : (
                <IconPlayGlyph className="w-4 h-4" />
              )}
            </button>

            {!isRadio && (
              <button
                type="button"
                onClick={() => jumpSeconds(15)}
                aria-label={lang === 'ar' ? 'تقديم ١٥ ثانية' : 'Forward 15s'}
                title={lang === 'ar' ? '+١٥ ثانية' : '+15s'}
                className="hidden md:flex w-9 h-9 rounded-full bg-white/10 border border-white/10 hover:bg-white/20 items-center justify-center shrink-0 transition-colors"
              >
                <IconJump15Forward className="w-4 h-4" />
              </button>
            )}

            {!isRadio && (
              <button
                type="button"
                disabled={!canSkipNext}
                onClick={onSkipNext}
                aria-label={lang === 'ar' ? 'التالي' : 'Next'}
                className="hidden sm:flex w-9 h-9 rounded-full bg-white/10 border border-white/10 hover:bg-white/20 disabled:opacity-35 items-center justify-center shrink-0 transition-colors"
              >
                {lang === 'ar' ? <IconSkipPrevGlyph className="w-4 h-4" /> : <IconSkipNextGlyph className="w-4 h-4" />}
              </button>
            )}
          </div>

          {/* Right: Speed, Repeat, Volume, Queue, Sleep, Mobile Expand/Min, Close */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {audioError && onRetryAudio && (
              <button
                type="button"
                onClick={onRetryAudio}
                className="min-h-[36px] px-2.5 rounded-full bg-[#c9a44c] text-[#11221b] text-[11px] font-bold flex items-center gap-1"
              >
                <RefreshCw className="w-3 h-3" />
                <span>{lang === 'ar' ? 'إعادة' : 'Retry'}</span>
              </button>
            )}

            {!isRadio && (
              <div className="hidden md:flex items-center gap-1">
                <button
                  type="button"
                  onClick={onCycleSpeed}
                  aria-label={copy.speed}
                  title={copy.speed}
                  className="min-h-[36px] min-w-[38px] px-2 rounded-full bg-white/10 border border-white/10 hover:bg-white/20 text-[11px] font-bold tabular-nums transition-colors"
                >
                  {speed}x
                </button>
                <button
                  type="button"
                  onClick={onToggleRepeat}
                  aria-label={copy.repeat}
                  title={copy.repeat}
                  aria-pressed={repeat}
                  className={`w-9 h-9 rounded-full border flex items-center justify-center transition-colors ${
                    repeat
                      ? 'bg-[#c9a44c] border-[#f4e6c2] text-[#11221b]'
                      : 'bg-white/10 border-white/10 hover:bg-white/20'
                  }`}
                >
                  <IconSanctuaryRepeat className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Desktop Volume & Mute */}
            <div className="hidden sm:flex items-center gap-1.5 px-2 py-1 rounded-full bg-white/10 border border-white/10">
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={isMuted || volume === 0 ? (lang === 'ar' ? 'إلغاء كتم الصوت' : 'Unmute') : lang === 'ar' ? 'كتم الصوت' : 'Mute'}
                className="w-7 h-7 rounded-full hover:bg-white/15 flex items-center justify-center transition-colors"
              >
                <IconSpeakerGlyph
                  muted={isMuted || volume === 0}
                  className={`w-3.5 h-3.5 ${isMuted || volume === 0 ? 'text-[#c9a44c]' : ''}`}
                />
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={effectiveVolume}
                onChange={(e) => onVolumeChange(Number(e.target.value))}
                aria-label={lang === 'ar' ? 'مستوى الصوت' : 'Volume'}
                dir="ltr"
                className="nour-range-thumb w-16 md:w-20 h-1 rounded-full appearance-none cursor-pointer bg-white/25"
              />
            </div>

            {queue.length > 0 && (
              <button
                type="button"
                onClick={() => setQueueOpen((v) => !v)}
                aria-label={lang === 'ar' ? 'قائمة التشغيل' : 'Queue'}
                className={`hidden sm:flex w-9 h-9 rounded-full border items-center justify-center transition-colors ${
                  queueOpen
                    ? 'bg-[#c9a44c] border-[#f4e6c2] text-[#11221b]'
                    : 'bg-white/10 border-white/10 hover:bg-white/20'
                }`}
              >
                <IconQueueScroll className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={onCycleSleep}
              aria-label={copy.sleepTimer}
              title={copy.sleepTimer}
              className={`hidden sm:flex min-h-[36px] min-w-[36px] px-2 rounded-full border items-center justify-center gap-1 text-[11px] font-bold tabular-nums transition-colors ${
                sleepMinutes
                  ? 'bg-[#c9a44c] border-[#f4e6c2] text-[#11221b]'
                  : 'bg-white/10 border-white/10 hover:bg-white/20'
              }`}
            >
              <IconCrescentSleep className="w-3.5 h-3.5" />
              {sleepMinutes ? <span>{sleepMinutes}m</span> : null}
            </button>

            <button
              type="button"
              onClick={() => setMobileMinimized(true)}
              aria-label={lang === 'ar' ? 'تصغير المشغل أثناء القراءة' : 'Minimize bar'}
              title={lang === 'ar' ? 'تصغير الشريط' : 'Minimize bar'}
              className="lg:hidden w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
            >
              <IconChevronVertical direction="down" className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setMobileExpanded(true)}
              aria-label={lang === 'ar' ? 'توسيع المشغل' : 'Expand player'}
              className="lg:hidden w-9 h-9 rounded-full bg-white/12 hover:bg-white/22 flex items-center justify-center"
            >
              <IconChevronVertical direction="up" className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label={lang === 'ar' ? 'إغلاق المشغل' : 'Close player'}
              className="w-9 h-9 rounded-full hover:bg-white/20 flex items-center justify-center transition-colors"
            >
              <IconCloseGlyph className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Seek Progress Bar with Elapsed & Remaining Time */}
        {!isRadio && (
          <div className="flex items-center gap-2.5 text-[10px] font-mono tabular-nums text-[#f7f3ea]/85" dir="ltr">
            <span className="w-10 text-end">{formatClock(currentTime)}</span>
            <div className="flex-1">
              <SeekTrack
                compact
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
};
