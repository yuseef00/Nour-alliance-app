import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  BellRing,
  ChevronDown,
  ChevronUp,
  Layers,
  Lock,
  MapPin,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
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
  formatShortCountdown,
  getNotificationPermissionState,
  getPrayerBackgroundSupportInfo,
  getPrayerLabel,
  getPrayerSoundMode,
  isAdhanOverlayEnabled,
  isBackgroundKeepAliveEnabled,
  isOsPrayerBoardEnabled,
  isPrayerAudioPlaying,
  PRAYER_AUDIO_EVENT,
  PRAYER_BG_STATUS_EVENT,
  PRAYER_SOUND_CHANGED_EVENT,
  PrayerSoundMode,
  pushPrayerBoardNotification,
  requestNativeAdhanOverlayAccess,
  setBackgroundKeepAliveEnabled,
  setOsPrayerBoardEnabled,
  stopPrayerAlertSound,
  syncPrayerNotificationsSchedule,
  testPrayerNotificationSound,
} from '../services/prayerNotificationService';
import { AthanSoundManager } from './AthanSoundManager';
import { LockScreenPreviewModal } from './LockScreenPreviewModal';

interface PrayerNotificationBoardProps {
  lang: Language;
  visible: boolean;
  onHide: () => void;
  onOpenWorship: () => void;
}

export const PrayerNotificationBoard: React.FC<PrayerNotificationBoardProps> = React.memo(({
  lang,
  visible,
  onHide,
  onOpenWorship,
}) => {
  const [location, setLocation] = useState<SavedLocation>(() => loadSavedLocation());
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [expanded, setExpanded] = useState(true);
  const [osEnabled, setOsEnabled] = useState(() => isOsPrayerBoardEnabled());
  const [soundMode, setSoundModeState] = useState<PrayerSoundMode>(() => getPrayerSoundMode());
  const [audioPlaying, setAudioPlaying] = useState(() => isPrayerAudioPlaying());
  const [keepAliveOn, setKeepAliveOn] = useState(() => isBackgroundKeepAliveEnabled());
  const [bgInfo, setBgInfo] = useState(() => getPrayerBackgroundSupportInfo());
  const [permNotice, setPermNotice] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [overlayStatus, setOverlayStatus] = useState<{
    supported: boolean;
    granted: boolean;
    canUseFullScreenIntent: boolean;
  }>({ supported: false, granted: false, canUseFullScreenIntent: true });

  useEffect(() => {
    let mounted = true;
    const refresh = async () => {
      const next = await checkNativeAdhanOverlayStatus();
      if (mounted) setOverlayStatus(next);
    };
    void refresh();
    const onVis = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      mounted = false;
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  useEffect(() => {
    if (!visible) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [visible]);

  useEffect(() => {
    const onAudioState = (e: Event) => {
      const playing = (e as CustomEvent<{ playing?: boolean }>).detail?.playing;
      setAudioPlaying(typeof playing === 'boolean' ? playing : isPrayerAudioPlaying());
    };
    const onSoundChanged = () => {
      setSoundModeState(getPrayerSoundMode());
    };
    const onBgStatus = () => {
      setKeepAliveOn(isBackgroundKeepAliveEnabled());
      setBgInfo(getPrayerBackgroundSupportInfo());
    };
    window.addEventListener(PRAYER_AUDIO_EVENT, onAudioState);
    window.addEventListener(PRAYER_SOUND_CHANGED_EVENT, onSoundChanged);
    window.addEventListener(PRAYER_BG_STATUS_EVENT, onBgStatus);
    return () => {
      window.removeEventListener(PRAYER_AUDIO_EVENT, onAudioState);
      window.removeEventListener(PRAYER_SOUND_CHANGED_EVENT, onSoundChanged);
      window.removeEventListener(PRAYER_BG_STATUS_EVENT, onBgStatus);
    };
  }, []);

  useEffect(() => {
    const onLocUpdate = () => {
      setLocation(loadSavedLocation());
      void syncPrayerNotificationsSchedule(lang);
      if (isOsPrayerBoardEnabled() && getNotificationPermissionState() === 'granted') {
        void pushPrayerBoardNotification(lang);
      }
    };
    window.addEventListener(LOCATION_UPDATED_EVENT, onLocUpdate);
    return () => window.removeEventListener(LOCATION_UPDATED_EVENT, onLocUpdate);
  }, [lang]);

  const schedule = useMemo(() => {
    return calculatePrayerSchedule(location.lat, location.lng, location.method, new Date(nowMs));
  }, [location, Math.floor(nowMs / 1000)]);

  if (!visible) return null;

  const fmt = (d: Date) =>
    d.toLocaleTimeString(lang === 'ar' ? 'ar-SA' : 'en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });

  const nextLabel = getPrayerLabel(schedule.nextPrayerName, lang, schedule.nextPrayerTime);
  const activeNowLabel = schedule.activePrayerNowName
    ? getPrayerLabel(schedule.activePrayerNowName, lang, new Date(nowMs))
    : null;
  const remaining = formatShortCountdown(
    schedule.nextPrayerTime,
    nowMs,
    lang,
    Boolean(schedule.activePrayerNowName)
  );

  const items = [
    { key: 'fajr', label: getPrayerLabel('fajr', lang, schedule.fajr), time: schedule.fajr },
    { key: 'dhuhr', label: getPrayerLabel('dhuhr', lang, schedule.dhuhr), time: schedule.dhuhr },
    { key: 'asr', label: getPrayerLabel('asr', lang, schedule.asr), time: schedule.asr },
    { key: 'maghrib', label: getPrayerLabel('maghrib', lang, schedule.maghrib), time: schedule.maghrib },
    { key: 'isha', label: getPrayerLabel('isha', lang, schedule.isha), time: schedule.isha },
  ];

  const handleToggleOsBoard = async () => {
    setPermNotice(null);
    if (osEnabled) {
      setOsPrayerBoardEnabled(false);
      setOsEnabled(false);
      await clearPrayerBoardNotification();
      void syncPrayerNotificationsSchedule(lang);
      return;
    }

    const res = await enableOsPrayerBoard(lang);
    if (res.ok) {
      setOsEnabled(true);
      setSoundModeState(getPrayerSoundMode());
    } else if (res.permission === 'denied') {
      setPermNotice(
        lang === 'ar'
          ? 'الإشعارات محظورة حالياً. فعّل إذن الإشعارات من إعدادات التطبيق في جهازك ليظهر شريط الصلاة ويصدر صوت الأذان.'
          : 'Notifications are blocked. Enable notification permissions in your device app settings to show the prayer bar and play Athan alerts.'
      );
    } else if (res.permission === 'unsupported') {
      setPermNotice(
        lang === 'ar'
          ? 'إشعارات النظام غير متاحة على هذا الجهاز حالياً، وسيعمل صوت الأذان وتنبيهات الصلاة داخل التطبيق.'
          : 'System notifications are unavailable on this device right now; live prayer sound alerts will play inside the app.'
      );
    }
  };

  const handleToggleKeepAlive = async () => {
    const next = !keepAliveOn;
    const active = await setBackgroundKeepAliveEnabled(next, lang);
    setKeepAliveOn(active);
    void syncPrayerNotificationsSchedule(lang);
  };

  const handleTestSound = async () => {
    setPermNotice(null);
    if (audioPlaying) {
      stopPrayerAlertSound();
      return;
    }
    const res = await testPrayerNotificationSound(lang);
    if (res.osNotified) {
      setOsEnabled(true);
    }
  };

  return (
    <section
      aria-label={lang === 'ar' ? 'لوحة إشعارات أوقات الصلاة' : 'Prayer Times Notification Board'}
      className="rounded-3xl crystal-card border border-[#0f6b4f]/20 dark:border-[#c9a44c]/25 overflow-hidden"
    >
      {/* Notification Header Bar */}
      <div className="px-4 py-3 bg-gradient-to-l from-[#0f6b4f]/10 via-[#0f6b4f]/6 to-transparent dark:from-[#0f6b4f]/28 dark:via-[#0f6b4f]/14 dark:to-transparent flex flex-wrap items-center justify-between gap-2.5 border-b border-[#0f6b4f]/10 dark:border-[#c9a44c]/15">
        <button
          type="button"
          onClick={onOpenWorship}
          className="flex items-center gap-3 min-w-0 text-start group"
        >
          <span className="w-9 h-9 rounded-2xl bg-[#0f6b4f] text-[#c9a44c] flex items-center justify-center shrink-0">
            <BellRing className="w-4 h-4" />
          </span>
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
              <span className="font-bold text-[#0f6b4f] dark:text-[#c9a44c]">
                {activeNowLabel
                  ? lang === 'ar'
                    ? `حان وقت صلاة ${activeNowLabel}`
                    : `Now: ${activeNowLabel}`
                  : lang === 'ar'
                  ? `الصلاة القادمة: ${nextLabel}`
                  : `Next: ${nextLabel}`}
              </span>
              {!activeNowLabel && (
                <span className="font-mono text-xs font-bold tabular-nums">{fmt(schedule.nextPrayerTime)}</span>
              )}
              <span className="text-[#5c6862] dark:text-[#98a69f]" aria-hidden="true">·</span>
              <span className="font-mono text-xs font-bold text-[#0f6b4f] dark:text-[#34d399] tabular-nums">
                {remaining}
              </span>
            </div>
            <p className="text-[11px] text-[#5c6862] dark:text-[#98a69f] flex items-center gap-1.5 truncate">
              <MapPin className="w-3 h-3 text-[#0f6b4f] dark:text-[#c9a44c] shrink-0" />
              <span className="truncate">{lang === 'ar' ? location.labelAr : location.labelEn}</span>
              {(location.source === 'gps' || location.source === 'auto_ip') && (
                <span className="text-[10px] text-[#0f6b4f] dark:text-[#c9a44c] font-semibold shrink-0">
                  · {location.source === 'gps' ? 'GPS' : lang === 'ar' ? 'تلقائي' : 'Auto'}
                </span>
              )}
            </p>
          </div>
        </button>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Quick Sound Test / Stop Athan Button */}
          <button
            type="button"
            onClick={() => void handleTestSound()}
            title={
              audioPlaying
                ? lang === 'ar'
                  ? 'إيقاف صوت الأذان'
                  : 'Stop Athan sound'
                : lang === 'ar'
                ? 'تجربة صوت الإشعار والأذان'
                : 'Test prayer alert sound'
            }
            className={`min-h-[38px] px-3 rounded-xl text-[11px] font-bold flex items-center gap-1.5 transition-colors border ${
              audioPlaying
                ? 'bg-red-600 border-red-600 text-white'
                : soundMode !== 'silent'
                ? 'bg-[#c9a44c]/16 border-[#c9a44c]/50 text-[#7c5c16] dark:text-[#e5c16a] hover:bg-[#c9a44c]/26'
                : 'bg-[#f7f3ea]/90 dark:bg-[#0b1411]/90 border-[#0f6b4f]/20 text-[#5c6862] dark:text-[#98a69f]'
            }`}
          >
            {audioPlaying ? (
              <Square className="w-3 h-3 fill-current" />
            ) : soundMode === 'silent' ? (
              <VolumeX className="w-3.5 h-3.5" />
            ) : (
              <Volume2 className="w-3.5 h-3.5" />
            )}
            <span>
              {audioPlaying
                ? lang === 'ar'
                  ? 'إيقاف الصوت'
                  : 'Stop Sound'
                : lang === 'ar'
                ? 'تجربة الصوت'
                : 'Test Sound'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => void handleToggleOsBoard()}
            className={`min-h-[38px] px-3 rounded-xl text-[11px] font-bold flex items-center gap-1.5 transition-colors border ${
              osEnabled
                ? 'bg-[#0f6b4f] border-[#0f6b4f] text-white'
                : 'bg-[#f7f3ea]/90 dark:bg-[#0b1411]/90 border-[#0f6b4f]/20 text-[#0f6b4f] dark:text-[#c9a44c] hover:border-[#0f6b4f]'
            }`}
          >
            {osEnabled ? <Bell className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5" />}
            <span>
              {osEnabled
                ? lang === 'ar'
                  ? 'مُثبّت بالإشعارات'
                  : 'Pinned'
                : lang === 'ar'
                ? 'تثبيت بالإشعارات'
                : 'Pin Alert'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            title={lang === 'ar' ? 'معاينة شاشة القفل' : 'Preview lock screen'}
            className="min-h-[38px] px-2.5 rounded-xl text-[11px] font-bold flex items-center gap-1.5 transition-colors border bg-[#f7f3ea]/90 dark:bg-[#0b1411]/90 border-[#0f6b4f]/20 text-[#0f6b4f] dark:text-[#c9a44c] hover:border-[#0f6b4f]"
          >
            <Lock className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{lang === 'ar' ? 'شاشة القفل' : 'Lock Screen'}</span>
          </button>

          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            aria-label={expanded ? 'Collapse' : 'Expand'}
            className="w-9 h-9 rounded-xl border border-[#0f6b4f]/15 flex items-center justify-center hover:bg-[#0f6b4f]/10"
          >
            {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onHide}
            aria-label={lang === 'ar' ? 'إخفاء اللوحة' : 'Hide board'}
            className="w-9 h-9 rounded-xl border border-[#0f6b4f]/15 flex items-center justify-center hover:bg-red-500/10 hover:text-red-600"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 5 Prayers Strip + Sound Selector */}
      {expanded && (
        <div className="p-3.5 space-y-3">
          <div className="grid grid-cols-5 rounded-2xl overflow-hidden border border-[#0f6b4f]/12 dark:border-[#c9a44c]/18 bg-[#f7f3ea]/65 dark:bg-[#0b1411]/65 divide-x rtl:divide-x-reverse divide-[#0f6b4f]/10 dark:divide-[#c9a44c]/12 text-center">
            {items.map((p) => {
              const isNext = schedule.nextPrayerName === p.key;
              return (
                <div
                  key={p.key}
                  className={`py-2.5 px-1 transition-colors relative ${
                    isNext
                      ? 'bg-[#0f6b4f] text-white'
                      : 'text-[#17211d] dark:text-[#ede7da]'
                  }`}
                >
                  {isNext && (
                    <span
                      aria-hidden="true"
                      className="absolute top-1.5 end-1.5 w-1.5 h-1.5 rounded-full bg-[#c9a44c]"
                    />
                  )}
                  <p className={`text-[10px] font-bold truncate ${isNext ? 'text-[#f4e6c2]' : 'text-[#5c6862] dark:text-[#98a69f]'}`}>
                    {p.label}
                  </p>
                  <p className="font-mono text-[11px] sm:text-xs font-bold tabular-nums mt-0.5">
                    {fmt(p.time)}
                  </p>
                </div>
              );
            })}
          </div>

          <div className="pt-2.5 border-t border-[#0f6b4f]/10 dark:border-[#c9a44c]/15">
            <AthanSoundManager lang={lang} compact />
          </div>

          {/* Compact Background Scheduling & Keep-Alive Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#0f6b4f]/10 dark:border-[#c9a44c]/15 text-[11px]">
            <span className="text-[#5c6862] dark:text-[#98a69f]">
              {bgInfo.isNative
                ? lang === 'ar'
                  ? `منبّه أندرويد المجدول: ${bgInfo.scheduledCount} أذاناً تلقائياً بالخلفية`
                  : `Native Android Alarms: ${bgInfo.scheduledCount} scheduled`
                : bgInfo.scheduledCount > 0
                ? lang === 'ar'
                  ? `مجدول بالخلفية (${bgInfo.scheduledCount}) · فعّل البقاء نشطاً وقت قفل الشاشة`
                  : `Background synced (${bgInfo.scheduledCount}) · Keep alive on lockscreen`
                : lang === 'ar'
                ? 'فعّل الإشعارات أو الصوت لجدولة الأذان تلقائياً'
                : 'Enable alerts or sound to schedule Athan automatically'}
            </span>
            {bgInfo.isNative &&
              isAdhanOverlayEnabled() &&
              overlayStatus.supported &&
              (!overlayStatus.granted || !overlayStatus.canUseFullScreenIntent) && (
                <button
                  type="button"
                  onClick={() => void requestNativeAdhanOverlayAccess()}
                  className="min-h-[30px] px-3 rounded-xl font-bold bg-amber-500/15 border border-amber-500/40 text-amber-800 dark:text-amber-300 inline-flex items-center gap-1.5 hover:bg-amber-500/25"
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>{lang === 'ar' ? 'إذن الظهور فوق التطبيقات' : 'Enable Adhan Overlay'}</span>
                </button>
              )}

            {!bgInfo.isNative && (
              <button
                type="button"
                onClick={() => void handleToggleKeepAlive()}
                className={`min-h-[32px] px-3 rounded-xl font-bold transition-colors border ${
                  keepAliveOn
                    ? 'bg-[#0f6b4f] border-[#0f6b4f] text-white'
                    : 'bg-[#f7f3ea] dark:bg-[#0b1411] border-[#0f6b4f]/20 text-[#0f6b4f] dark:text-[#c9a44c]'
                }`}
              >
                {keepAliveOn
                  ? lang === 'ar'
                    ? 'إبقاء الخلفية نشطاً: مفعّل'
                    : 'Background Keep-Alive: On'
                  : lang === 'ar'
                  ? 'تفعيل البقاء نشطاً بالخلفية'
                  : 'Enable Keep-Alive'}
              </button>
            )}
          </div>
        </div>
      )}

      {permNotice && (
        <div className="px-4 py-2.5 bg-amber-500/12 border-t border-amber-500/25 text-[11px] text-amber-800 dark:text-amber-300">
          {permNotice}
        </div>
      )}

      <LockScreenPreviewModal
        open={previewOpen}
        initialTab="lockscreen"
        lang={lang}
        onClose={() => setPreviewOpen(false)}
      />
    </section>
  );
});
