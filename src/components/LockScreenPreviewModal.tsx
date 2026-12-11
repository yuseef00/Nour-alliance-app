import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  Check,
  Layers,
  Lock,
  RefreshCw,
  Smartphone,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import crystalBackdropImg from '../assets/images/crystal_player_backdrop_1796480054499.jpg';
import { Language } from '../types/nour';
import {
  calculatePrayerSchedule,
  loadSavedLocation,
  LOCATION_UPDATED_EVENT,
  SavedLocation,
} from '../services/worshipService';
import {
  checkNativeAdhanOverlayStatus,
  clearPrayerBoardNotification,
  enableOsPrayerBoard,
  formatFullCountdown,
  getPrayerLabel,
  getPrayerSoundMode,
  isOsPrayerBoardEnabled,
  isPrayerAudioPlaying,
  playPrayerAlertSound,
  PRAYER_AUDIO_EVENT,
  pushPrayerBoardNotification,
  requestNativeAdhanOverlayAccess,
  setOsPrayerBoardEnabled,
  stopPrayerAlertSound,
  syncPrayerNotificationsSchedule,
  testNativeAdhanOverlayScreen,
} from '../services/prayerNotificationService';

export type LockScreenPreviewTab = 'lockscreen' | 'overlay';

interface LockScreenPreviewModalProps {
  open: boolean;
  initialTab?: LockScreenPreviewTab;
  lang: Language;
  onClose: () => void;
}

export const LockScreenPreviewModal: React.FC<LockScreenPreviewModalProps> = ({
  open,
  initialTab = 'lockscreen',
  lang,
  onClose,
}) => {
  const [tab, setTab] = useState<LockScreenPreviewTab>(initialTab);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [location, setLocation] = useState<SavedLocation>(() => loadSavedLocation());
  const [osEnabled, setOsEnabled] = useState(() => isOsPrayerBoardEnabled());
  const [audioPlaying, setAudioPlaying] = useState(() => isPrayerAudioPlaying());
  const [mutedPreview, setMutedPreview] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [overlayStatus, setOverlayStatus] = useState<{
    supported: boolean;
    granted: boolean;
    canUseFullScreenIntent: boolean;
  }>({ supported: false, granted: false, canUseFullScreenIntent: true });

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setOsEnabled(isOsPrayerBoardEnabled());
    setStatusNotice(null);
    let mounted = true;
    void checkNativeAdhanOverlayStatus().then((st) => {
      if (mounted) setOverlayStatus(st);
    });
    return () => {
      mounted = false;
    };
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onAudio = (e: Event) => {
      const playing = (e as CustomEvent<{ playing?: boolean }>).detail?.playing;
      setAudioPlaying(typeof playing === 'boolean' ? playing : isPrayerAudioPlaying());
    };
    const onLoc = () => setLocation(loadSavedLocation());
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener(PRAYER_AUDIO_EVENT, onAudio);
    window.addEventListener(LOCATION_UPDATED_EVENT, onLoc);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener(PRAYER_AUDIO_EVENT, onAudio);
      window.removeEventListener(LOCATION_UPDATED_EVENT, onLoc);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  const schedule = useMemo(() => {
    return calculatePrayerSchedule(location.lat, location.lng, location.method, new Date(nowMs));
  }, [location, Math.floor(nowMs / 1000)]);

  if (!open) return null;

  const isAr = lang === 'ar';
  const fmt = (d: Date) =>
    d.toLocaleTimeString(isAr ? 'ar-SA' : 'en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });

  const nowDate = new Date(nowMs);
  const lockClockStr = nowDate.toLocaleTimeString(isAr ? 'ar-SA' : 'en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const lockDateStr = nowDate.toLocaleDateString(isAr ? 'ar-SA-u-ca-islamic' : 'en-US', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  const activeOrNextKey = (schedule.activePrayerNowName || schedule.nextPrayerName) as
    | 'fajr'
    | 'dhuhr'
    | 'asr'
    | 'maghrib'
    | 'isha';
  const nextLabel = getPrayerLabel(activeOrNextKey, lang, schedule.nextPrayerTime);
  const nextTimeStr = fmt(schedule.nextPrayerTime);
  const cityLabel = isAr ? location.labelAr : location.labelEn;

  const nextMs = schedule.nextPrayerTime.getTime();
  let prevMs = nowMs - 3600000;
  if (schedule.nextPrayerName === 'fajr') {
    if (nowMs < schedule.fajr.getTime()) {
      const ySched = calculatePrayerSchedule(
        location.lat,
        location.lng,
        location.method,
        new Date(nowMs - 86400000)
      );
      prevMs = ySched.isha.getTime();
    } else {
      prevMs = schedule.isha.getTime();
    }
  } else if (schedule.nextPrayerName === 'dhuhr') {
    prevMs = schedule.fajr.getTime();
  } else if (schedule.nextPrayerName === 'asr') {
    prevMs = schedule.dhuhr.getTime();
  } else if (schedule.nextPrayerName === 'maghrib') {
    prevMs = schedule.asr.getTime();
  } else if (schedule.nextPrayerName === 'isha') {
    prevMs = schedule.maghrib.getTime();
  }
  const progressPercent = schedule.activePrayerNowName
    ? 100
    : Math.round(Math.min(100, Math.max(4, ((nowMs - prevMs) / Math.max(60000, nextMs - prevMs)) * 100)));

  const prayers: Array<{ key: 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha'; time: Date }> = [
    { key: 'fajr', time: schedule.fajr },
    { key: 'dhuhr', time: schedule.dhuhr },
    { key: 'asr', time: schedule.asr },
    { key: 'maghrib', time: schedule.maghrib },
    { key: 'isha', time: schedule.isha },
  ];
  const activeIdx = prayers.findIndex((p) => p.key === activeOrNextKey);

  const handleToggleLockNotif = async () => {
    setStatusNotice(null);
    if (osEnabled) {
      setOsPrayerBoardEnabled(false);
      setOsEnabled(false);
      await clearPrayerBoardNotification();
      void syncPrayerNotificationsSchedule(lang);
      setStatusNotice(isAr ? 'تم إيقاف بطاقة شاشة القفل.' : 'Lock-screen card turned off.');
      return;
    }
    const res = await enableOsPrayerBoard(lang);
    if (res.ok) {
      setOsEnabled(true);
      setStatusNotice(
        isAr
          ? 'تم تفعيل بطاقة الصلوات الخمس في شريط الإشعارات وعلى شاشة القفل.'
          : '5-prayer notification card is now active on lock screen & notification shade.'
      );
    } else {
      setStatusNotice(
        isAr
          ? 'يرجى منح إذن الإشعارات من إعدادات الجهاز لظهور البطاقة على شاشة القفل.'
          : 'Please grant notification permissions in device settings to display on lock screen.'
      );
    }
  };

  const handleRefreshLockCard = async () => {
    setStatusNotice(null);
    const ok = await pushPrayerBoardNotification(lang);
    if (ok) {
      setOsEnabled(true);
      setStatusNotice(isAr ? 'تم تحديث بطاقة شاشة القفل.' : 'Lock-screen card refreshed.');
    } else {
      const res = await enableOsPrayerBoard(lang);
      if (res.ok) {
        setOsEnabled(true);
        setStatusNotice(isAr ? 'تم تفعيل وتحديث بطاقة شاشة القفل.' : 'Lock-screen card enabled & updated.');
      }
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isAr ? 'معاينة شاشة القفل والأذان' : 'Lock Screen & Adhan Preview'}
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-[30px] bg-[#FDF8F9] dark:bg-[#141314] border border-[#DBC0C3]/70 dark:border-white/14 shadow-[0_28px_70px_-14px_rgba(108,21,48,0.45)] overflow-hidden my-auto"
      >
        {/* Modal Header */}
        <div className="px-5 py-4 bg-white/85 dark:bg-[#1C1B1C]/90 border-b border-[#DBC0C3]/40 dark:border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-10 h-10 rounded-2xl bg-[#F8DCDF]/80 dark:bg-[#8A2D46]/45 text-[#6C1530] dark:text-[#FFB2BF] flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-[#1C1B1C] dark:text-[#E6E1E2] truncate">
                {isAr ? 'معاينة الشاشة الخارجية لنور' : 'Nour External Screen Preview'}
              </h3>
              <p className="text-[11px] text-[#554245] dark:text-[#DBC0C3] truncate">
                {isAr ? 'تصميم شاشة القفل وظهور الأذان فوق التطبيقات' : 'Lock-screen card & Adhan system overlay'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={isAr ? 'إغلاق المعاينة' : 'Close preview'}
            className="w-10 h-10 rounded-2xl border border-[#DBC0C3]/60 dark:border-white/14 bg-[#F7F2F3] dark:bg-[#201F20] text-[#554245] dark:text-[#DBC0C3] flex items-center justify-center hover:text-[#6C1530] shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="px-5 pt-4 flex gap-2">
          <button
            type="button"
            onClick={() => setTab('lockscreen')}
            className={`flex-1 min-h-[44px] px-3 rounded-2xl text-xs font-bold flex items-center justify-center gap-2 border transition-all ${
              tab === 'lockscreen'
                ? 'bg-[#6C1530] dark:bg-[#FFB2BF] border-[#6C1530] dark:border-[#FFB2BF] text-white dark:text-[#620C29]'
                : 'bg-white/90 dark:bg-[#1C1B1C] border-[#DBC0C3]/60 dark:border-white/12 text-[#554245] dark:text-[#DBC0C3]'
            }`}
          >
            <Lock className="w-3.5 h-3.5" />
            <span>{isAr ? 'بطاقة شاشة القفل (٥ صلوات)' : 'Lock Screen Card'}</span>
          </button>

          <button
            type="button"
            onClick={() => setTab('overlay')}
            className={`flex-1 min-h-[44px] px-3 rounded-2xl text-xs font-bold flex items-center justify-center gap-2 border transition-all ${
              tab === 'overlay'
                ? 'bg-[#6C1530] dark:bg-[#FFB2BF] border-[#6C1530] dark:border-[#FFB2BF] text-white dark:text-[#620C29]'
                : 'bg-white/90 dark:bg-[#1C1B1C] border-[#DBC0C3]/60 dark:border-white/12 text-[#554245] dark:text-[#DBC0C3]'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>{isAr ? 'شاشة الأذان الكاملة' : 'Full Adhan Overlay'}</span>
          </button>
        </div>

        {/* Live Simulated Device Canvas */}
        <div className="p-4 sm:p-5 space-y-4">
          {tab === 'lockscreen' ? (
            <>
              <div className="relative rounded-[26px] overflow-hidden border border-[#DBC0C3]/50 dark:border-white/12 p-4 sm:p-5 bg-[#20161B]">
                <img
                  src={crystalBackdropImg}
                  alt=""
                  aria-hidden="true"
                  className="absolute inset-0 w-full h-full object-cover opacity-35 blur-[2px] scale-105"
                />
                <div className="relative z-10 space-y-4">
                  {/* Simulated OS Lock Screen Clock */}
                  <div className="text-center text-white pt-1 pb-1">
                    <div className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-white/75 mb-1">
                      <Lock className="w-3 h-3" />
                      <span>{isAr ? 'شاشة القفل' : 'Lock Screen'}</span>
                    </div>
                    <p className="font-mono text-4xl font-bold tracking-tight tabular-nums">
                      {lockClockStr}
                    </p>
                    <p className="text-xs text-white/85 mt-0.5">{lockDateStr}</p>
                  </div>

                  {/* Crystal 5-Prayer External Notification Card */}
                  <div className="rounded-[22px] bg-white/95 dark:bg-[#1C1B1C]/95 backdrop-blur-xl border border-[#DBC0C3]/80 dark:border-white/15 p-3.5 sm:p-4 shadow-xl space-y-3">
                    {/* Card Header */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <img
                          src="/pwa-192x192.png"
                          alt="Nour"
                          className="w-7 h-7 rounded-xl object-cover border border-[#DBC0C3]/50 shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2] truncate">
                            {isAr ? 'نور • مواقيت الصلاة' : 'Nour • Prayer Times'}
                          </p>
                          <p className="text-[10px] text-[#554245] dark:text-[#DBC0C3] truncate">
                            {cityLabel}
                          </p>
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-[#AEEEEB]/75 dark:bg-[#00504E]/80 text-[#276866] dark:text-[#93D2CF] text-[10px] font-bold whitespace-nowrap">
                        {isAr ? 'تحديث تلقائي • دون بطارية' : 'Auto • Zero Battery'}
                      </span>
                    </div>

                    {/* Next Prayer Highlight & Native Countdown */}
                    <div className="rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/70 dark:border-white/10 px-3.5 py-2.5 flex items-center justify-between gap-2">
                      <div>
                        <p className="text-[10px] font-bold text-[#554245] dark:text-[#DBC0C3]">
                          {schedule.activePrayerNowName
                            ? isAr
                              ? 'وقت الصلاة الآن'
                              : 'Prayer Time Now'
                            : isAr
                            ? 'الصلاة القادمة'
                            : 'Next Prayer'}
                        </p>
                        <div className="flex items-baseline gap-2 mt-0.5">
                          <span className="font-quran text-lg font-bold text-[#6C1530] dark:text-[#FFB2BF]">
                            {nextLabel}
                          </span>
                          <span className="font-mono text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2] tabular-nums">
                            {nextTimeStr}
                          </span>
                        </div>
                      </div>

                      <div className="text-end">
                        <p className="text-[10px] text-[#554245] dark:text-[#DBC0C3]">
                          {isAr ? 'الوقت المتبقي' : 'Remaining'}
                        </p>
                        <p className="font-mono text-base font-bold text-[#276866] dark:text-[#93D2CF] tabular-nums mt-0.5">
                          {formatFullCountdown(
                            schedule.nextPrayerTime,
                            nowMs,
                            lang,
                            Boolean(schedule.activePrayerNowName)
                          )}
                        </p>
                      </div>
                    </div>

                    {/* Interval Progress Bar */}
                    <div className="h-1.5 w-full rounded-full bg-[#ECE7E8] dark:bg-[#2B292B] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#276866] dark:bg-[#93D2CF] transition-all duration-500"
                        style={{ width: `${progressPercent}%` }}
                      />
                    </div>

                    {/* Organized 5-Prayer Strip */}
                    <div className="grid grid-cols-5 gap-1.5 text-center">
                      {prayers.map((p, idx) => {
                        const isActive = idx === activeIdx;
                        const isPassed = activeIdx > 0 && idx < activeIdx;
                        return (
                          <div
                            key={p.key}
                            className={`rounded-xl py-2 px-1 border transition-colors ${
                              isActive
                                ? 'bg-[#6C1530] dark:bg-[#8A2D46] border-[#6C1530] text-white shadow-sm'
                                : isPassed
                                ? 'bg-[#F1EDEE] dark:bg-[#141314] border-[#E6E1E2] dark:border-white/8 text-[#887275] dark:text-[#A38B8E]'
                                : 'bg-[#F7F2F3] dark:bg-[#201F20] border-[#DBC0C3]/60 dark:border-white/10 text-[#1C1B1C] dark:text-[#E6E1E2]'
                            }`}
                          >
                            <p
                              className={`text-[10px] font-bold truncate ${
                                isActive
                                  ? 'text-[#FFD8DF]'
                                  : isPassed
                                  ? 'text-[#887275]'
                                  : 'text-[#554245] dark:text-[#DBC0C3]'
                              }`}
                            >
                              {getPrayerLabel(p.key, lang, p.time)}
                            </p>
                            <p className="font-mono text-[10px] sm:text-[11px] font-bold tabular-nums mt-0.5">
                              {fmt(p.time)}
                            </p>
                            <div className="mt-1 flex justify-center">
                              {isPassed ? (
                                <Check className="w-2.5 h-2.5 text-[#276866] dark:text-[#93D2CF]" />
                              ) : (
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${
                                    isActive
                                      ? 'bg-[#AEEEEB]'
                                      : 'bg-[#DBC0C3] dark:bg-[#554245]'
                                  }`}
                                />
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              {/* Real Device Controls */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleToggleLockNotif()}
                  className={`flex-1 min-h-[44px] px-4 rounded-2xl text-xs font-bold flex items-center justify-center gap-2 border transition-colors ${
                    osEnabled
                      ? 'bg-[#276866] dark:bg-[#93D2CF] border-[#276866] dark:border-[#93D2CF] text-white dark:text-[#003736]'
                      : 'bg-[#6C1530] dark:bg-[#FFB2BF] border-[#6C1530] dark:border-[#FFB2BF] text-white dark:text-[#620C29]'
                  }`}
                >
                  {osEnabled ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
                  <span>
                    {osEnabled
                      ? isAr
                        ? 'مُثبّتة على شاشة القفل (اضغط للإيقاف)'
                        : 'Pinned on Lock Screen (Tap to Pause)'
                      : isAr
                      ? 'تفعيل البطاقة على شاشة القفل'
                      : 'Enable Lock-Screen Card'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleRefreshLockCard()}
                  className="min-h-[44px] px-4 rounded-2xl border border-[#DBC0C3]/70 dark:border-white/14 bg-white dark:bg-[#1C1B1C] text-xs font-bold text-[#6C1530] dark:text-[#FFB2BF] flex items-center gap-1.5 hover:bg-[#F7F2F3]"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{isAr ? 'تحديث' : 'Refresh'}</span>
                </button>
              </div>
            </>
          ) : (
            <>
              {/* Full-Screen Crystal Adhan Overlay Mockup */}
              <div className="rounded-[26px] bg-gradient-to-br from-[#FDF8F9] via-[#F8ECEF] to-[#F2E4E8] dark:from-[#1C1B1C] dark:via-[#23191D] dark:to-[#141314] border border-[#DBC0C3]/80 dark:border-white/15 p-4 sm:p-5">
                <div className="rounded-[24px] bg-white/95 dark:bg-[#1C1B1C]/95 border border-[#DBC0C3]/75 dark:border-white/15 p-4 sm:p-5 space-y-4 text-center shadow-lg">
                  {/* Top Bar */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-3 py-1.5 rounded-full bg-[#AEEEEB]/75 dark:bg-[#00504E]/75 border border-[#276866]/20 text-[#276866] dark:text-[#93D2CF] text-[10px] font-bold truncate">
                      {isAr ? 'الظهور فوق التطبيقات • وقت الأذان' : 'Display Over Apps • Adhan Time'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const nextMuted = !mutedPreview;
                        setMutedPreview(nextMuted);
                        if (nextMuted && audioPlaying) {
                          stopPrayerAlertSound('manual');
                        } else if (!nextMuted && !audioPlaying) {
                          void playPrayerAlertSound(
                            getPrayerSoundMode() === 'silent' ? 'athan_makkah' : getPrayerSoundMode(),
                            activeOrNextKey
                          );
                        }
                      }}
                      className="min-h-[36px] px-3 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/70 dark:border-white/12 text-[11px] font-bold text-[#554245] dark:text-[#DBC0C3] inline-flex items-center gap-1.5"
                    >
                      {mutedPreview ? (
                        <VolumeX className="w-3.5 h-3.5 text-[#6C1530] dark:text-[#FFB2BF]" />
                      ) : (
                        <Volume2 className="w-3.5 h-3.5 text-[#276866] dark:text-[#93D2CF]" />
                      )}
                      <span>
                        {mutedPreview
                          ? isAr
                            ? 'إلغاء الكتم'
                            : 'Unmute'
                          : isAr
                          ? 'كتم الصوت'
                          : 'Mute'}
                      </span>
                    </button>
                  </div>

                  {/* Crystal Halo Mosque Icon */}
                  <div className="mx-auto w-20 h-20 rounded-full bg-[#F8DCDF] dark:bg-[#8A2D46]/45 border-2 border-[#6C1530]/25 dark:border-[#FFB2BF]/30 flex items-center justify-center shadow-inner">
                    <Sparkles className="w-9 h-9 text-[#6C1530] dark:text-[#FFB2BF]" />
                  </div>

                  {/* City & Prayer Call */}
                  <div className="space-y-1.5">
                    <span className="inline-block px-3.5 py-1 rounded-full bg-[#AEEEEB]/70 dark:bg-[#00504E]/75 text-[#276866] dark:text-[#93D2CF] text-[11px] font-bold">
                      {isAr ? `حيّ على الصلاة • ${cityLabel}` : `Come to Prayer • ${cityLabel}`}
                    </span>
                    <h4 className="font-quran text-2xl font-bold text-[#6C1530] dark:text-[#FFB2BF]">
                      {isAr ? `حان الآن موعد صلاة ${nextLabel}` : `Time for ${nextLabel} Prayer`}
                    </h4>
                    <p className="font-mono text-3xl font-bold text-[#1C1B1C] dark:text-[#E6E1E2] tabular-nums">
                      {nextTimeStr}
                    </p>
                  </div>

                  {/* Live Adhan Audio Box */}
                  <div className="rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/70 dark:border-white/10 p-3.5 space-y-2">
                    <div className="inline-flex items-center justify-center gap-2 text-xs font-bold text-[#276866] dark:text-[#93D2CF]">
                      <span className="inline-flex items-end gap-0.5 h-3.5" aria-hidden="true">
                        <span className={`w-1 rounded-full bg-[#276866] dark:bg-[#93D2CF] ${mutedPreview ? 'h-1.5 opacity-40' : 'h-2.5 animate-pulse'}`} />
                        <span className={`w-1 rounded-full bg-[#276866] dark:bg-[#93D2CF] ${mutedPreview ? 'h-1.5 opacity-40' : 'h-3.5 animate-pulse'}`} />
                        <span className={`w-1 rounded-full bg-[#276866] dark:bg-[#93D2CF] ${mutedPreview ? 'h-1.5 opacity-40' : 'h-2 animate-pulse'}`} />
                      </span>
                      <span>
                        {mutedPreview
                          ? isAr
                            ? 'الصوت مكتوم مؤقتاً'
                            : 'Audio Muted'
                          : isAr
                          ? 'أذان مباشر • صوت واضح'
                          : 'Live Adhan • Clear Audio'}
                      </span>
                    </div>
                    <p className="font-quran text-xs leading-relaxed text-[#554245] dark:text-[#DBC0C3]">
                      {isAr
                        ? '«اللَّهُمَّ رَبَّ هَذِهِ الدَّعْوَةِ التَّامَّةِ وَالصَّلَاةِ الْقَائِمَةِ آتِ مُحَمَّدًا الْوَسِيلَةَ وَالْفَضِيلَةَ»'
                        : '"O Allah, Lord of this perfect call and established prayer, grant Muhammad Al-Waseelah and Al-Fadilah."'}
                    </p>
                  </div>

                  {/* Actions */}
                  <div className="space-y-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        stopPrayerAlertSound('manual');
                        onClose();
                      }}
                      className="w-full min-h-[46px] rounded-2xl bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] text-xs font-bold shadow-md hover:opacity-95 transition-opacity"
                    >
                      {isAr ? 'إيقاف الأذان والعودة للتطبيق' : 'Stop Adhan & Return to App'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        stopPrayerAlertSound('manual');
                        setStatusNotice(
                          isAr
                            ? 'في أندرويد يُجدوَل التذكير تلقائياً بعد ٥ دقائق بالضبط عند الضغط على هذا الزر.'
                            : 'On Android, tapping this schedules an exact 5-minute snooze alarm.'
                        );
                      }}
                      className="w-full min-h-[44px] rounded-2xl bg-white dark:bg-[#141314] border border-[#DBC0C3]/80 dark:border-white/14 text-[#6C1530] dark:text-[#FFB2BF] text-xs font-bold"
                    >
                      {isAr ? 'تذكير بعد ٥ دقائق' : 'Snooze 5 Minutes'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Native Android Launch / Permission Row */}
              <div className="flex flex-wrap items-center gap-2">
                {overlayStatus.supported ? (
                  <>
                    <button
                      type="button"
                      onClick={() => void testNativeAdhanOverlayScreen(lang)}
                      className="flex-1 min-h-[44px] px-4 rounded-2xl bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] text-xs font-bold flex items-center justify-center gap-2"
                    >
                      <Layers className="w-4 h-4" />
                      <span>{isAr ? 'إطلاق الشاشة الحقيقية الآن' : 'Launch Real Overlay Now'}</span>
                    </button>
                    {(!overlayStatus.granted || !overlayStatus.canUseFullScreenIntent) && (
                      <button
                        type="button"
                        onClick={() => void requestNativeAdhanOverlayAccess()}
                        className="min-h-[44px] px-4 rounded-2xl border border-[#BA1A1A]/40 bg-[#FFDAD6]/75 dark:bg-[#93000A]/35 text-xs font-bold text-[#93000A] dark:text-[#FFDAD6]"
                      >
                        {isAr ? 'منح إذن الظهور' : 'Grant Overlay Access'}
                      </button>
                    )}
                  </>
                ) : (
                  <p className="text-[11px] text-[#554245] dark:text-[#DBC0C3] leading-relaxed">
                    {isAr
                      ? 'هذه الشاشة تظهر تلقائياً فوق التطبيقات وشاشة القفل في نسخة أندرويد حتى عند إغلاق التطبيق، مع إمكانية الكتم والتأجيل ٥ دقائق أو قلب الهاتف لإيقاف الأذان.'
                      : 'On Android APK, this screen pops up automatically over active apps and lock screen with live mute, 5-minute snooze, and flip-to-silence.'}
                  </p>
                )}
              </div>
            </>
          )}

          {statusNotice && (
            <div className="rounded-2xl bg-[#AEEEEB]/45 dark:bg-[#00504E]/55 border border-[#276866]/30 dark:border-[#93D2CF]/35 px-3.5 py-2.5 text-xs font-semibold text-[#276866] dark:text-[#93D2CF]">
              {statusNotice}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
