import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  Clock,
  Compass,
  HeartHandshake,
  Layers,
  Loader2,
  MapPin,
  Navigation,
  RotateCcw,
  Search,
  Sparkles,
  Square,
  Volume2,
} from 'lucide-react';
import { CustomIconRecord, Language, NavIconsConfig, PrayerRemoteConfig } from '../types/nour';
import { formatNumber, t } from '../i18n/translations';
import { resolveAppIconSlot } from '../services/firebase';
import {
  checkNativeAdhanOverlayStatus,
  clearPrayerBoardNotification,
  enableOsPrayerBoard,
  formatFullCountdown,
  getActivePrayerRemoteConfig,
  getActivePrepOffsets,
  getCurrentPrePrayerReadiness,
  getPrayerBackgroundSupportInfo,
  getPrayerLabel,
  isAdhanOverlayEnabled,
  isBackgroundKeepAliveEnabled,
  isOsPrayerBoardEnabled,
  isPrayerAudioPlaying,
  isPrePrayerReminderEnabled,
  isPrePrayerVoiceEnabled,
  playPrePrayerVoiceAlert,
  PRAYER_AUDIO_EVENT,
  PRAYER_BG_STATUS_EVENT,
  PRAYER_PREP_SETTING_CHANGED_EVENT,
  PRAYER_REMOTE_CONFIG_EVENT,
  PrePrayerReminderDetail,
  requestNativeAdhanOverlayAccess,
  setAdhanOverlayEnabled,
  setBackgroundKeepAliveEnabled,
  setOsPrayerBoardEnabled,
  setPrePrayerReminderEnabled,
  setPrePrayerVoiceEnabled,
  stopPrayerAlertSound,
  syncPrayerNotificationsSchedule,
  testNativeAdhanOverlayScreen,
  testPrayerNotificationSound,
  testPrePrayerReminder,
} from '../services/prayerNotificationService';
import { AthanSoundManager } from './AthanSoundManager';
import {
  ADHKAR_LIST,
  CALCULATION_METHOD_LABELS,
  calculatePrayerSchedule,
  CITY_PRESETS,
  CITY_REGION_LABELS,
  CityRegionKey,
  detectHighAccuracyGps,
  GeocodedPlace,
  loadSavedLocation,
  LOCATION_UPDATED_EVENT,
  PrayerMethodKey,
  reverseGeocodeCoords,
  SavedLocation,
  searchLocationsByQuery,
  saveUserLocation,
} from '../services/worshipService';
import { readUserScoped, writeUserScoped } from '../utils/userStorage';

export type WorshipSectionTab = 'prayer' | 'adhkar' | 'tasbih' | 'qibla';

interface WorshipViewProps {
  uid: string;
  lang: Language;
  initialSection?: WorshipSectionTab | null;
  onClearInitialSection?: () => void;
  initialAdhkarTab?: 'morning' | 'evening' | 'ruqyah' | null;
  onClearInitialAdhkarTab?: () => void;
  navIcons?: NavIconsConfig;
  customIcons?: CustomIconRecord[];
}

const TASBIH_PHRASES = [
  { id: 'subhan', ar: 'سُبْحَانَ اللَّهِ', en: 'SubhanAllah' },
  { id: 'hamd', ar: 'الْحَمْدُ لِلَّهِ', en: 'Alhamdulillah' },
  { id: 'akbar', ar: 'اللَّهُ أَكْبَرُ', en: 'Allahu Akbar' },
  { id: 'tahlil', ar: 'لَا إِلَٰهَ إِلَّا اللَّهُ', en: 'La ilaha illallah' },
  { id: 'istighfar', ar: 'أَسْتَغْفِرُ اللَّهَ', en: 'Astaghfirullah' },
  { id: 'salawat', ar: 'اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ', en: 'Allahumma Salli ala Muhammad' },
];

interface TasbihPersisted {
  count: number;
  goal: 33 | 100;
  phraseIdx: number;
}

export const WorshipView: React.FC<WorshipViewProps> = ({
  uid,
  lang,
  initialSection = null,
  onClearInitialSection,
  initialAdhkarTab = null,
  onClearInitialAdhkarTab,
  navIcons,
  customIcons,
}) => {
  const copy = t(lang);
  const [activeSection, setActiveSection] = useState<WorshipSectionTab>(
    initialSection || (initialAdhkarTab ? 'adhkar' : 'prayer')
  );
  const [location, setLocation] = useState<SavedLocation>(() => loadSavedLocation());
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [placeQuery, setPlaceQuery] = useState('');
  const [searchingPlace, setSearchingPlace] = useState(false);
  const [placeResults, setPlaceResults] = useState<GeocodedPlace[]>([]);
  const [adhkarTab, setAdhkarTab] = useState<'morning' | 'evening' | 'ruqyah'>(
    initialAdhkarTab || 'morning'
  );
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [heading, setHeading] = useState<number>(0);
  const [compassActive, setCompassActive] = useState(false);

  const [counts, setCounts] = useState<Record<string, number>>(() =>
    readUserScoped<Record<string, number>>(uid, 'adhkar_counts', {})
  );
  const [tasbihState, setTasbihState] = useState<TasbihPersisted>(() =>
    readUserScoped<TasbihPersisted>(uid, 'tasbih_state', { count: 0, goal: 33, phraseIdx: 0 })
  );
  const [beadPulse, setBeadPulse] = useState(false);

  const [osNotifEnabled, setOsNotifEnabled] = useState(() => isOsPrayerBoardEnabled());
  const [prepReminderOn, setPrepReminderOn] = useState(() => isPrePrayerReminderEnabled());
  const [prepVoiceOn, setPrepVoiceOn] = useState(() => isPrePrayerVoiceEnabled());
  const [remotePrayerCfg, setRemotePrayerCfg] = useState<PrayerRemoteConfig | null>(() =>
    getActivePrayerRemoteConfig()
  );
  const [prepPreview, setPrepPreview] = useState<PrePrayerReminderDetail | null>(null);
  const [notifFeedback, setNotifFeedback] = useState<string | null>(null);
  const [audioPlaying, setAudioPlaying] = useState(() => isPrayerAudioPlaying());
  const [keepAliveOn, setKeepAliveOn] = useState(() => isBackgroundKeepAliveEnabled());
  const [bgInfo, setBgInfo] = useState(() => getPrayerBackgroundSupportInfo());
  const [overlayOn, setOverlayOn] = useState(() => isAdhanOverlayEnabled());
  const [overlayPerm, setOverlayPerm] = useState<{
    supported: boolean;
    granted: boolean;
    canUseFullScreenIntent: boolean;
  }>({ supported: false, granted: false, canUseFullScreenIntent: true });

  useEffect(() => {
    if (initialSection) {
      setActiveSection(initialSection);
      onClearInitialSection?.();
    }
  }, [initialSection, onClearInitialSection]);

  useEffect(() => {
    if (initialAdhkarTab) {
      setActiveSection('adhkar');
      setAdhkarTab(initialAdhkarTab);
      onClearInitialAdhkarTab?.();
    }
  }, [initialAdhkarTab, onClearInitialAdhkarTab]);

  useEffect(() => {
    const onOrientation = (e: DeviceOrientationEvent) => {
      const iosHeading = (e as unknown as { webkitCompassHeading?: number }).webkitCompassHeading;
      if (typeof iosHeading === 'number' && Number.isFinite(iosHeading)) {
        setHeading(iosHeading);
        setCompassActive(true);
      } else if (typeof e.alpha === 'number') {
        setHeading((360 - e.alpha + 360) % 360);
        setCompassActive(true);
      }
    };
    window.addEventListener('deviceorientation', onOrientation);
    return () => window.removeEventListener('deviceorientation', onOrientation);
  }, []);

  const enableCompass = async () => {
    const DOE = DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (typeof DOE?.requestPermission === 'function') {
      try {
        const perm = await DOE.requestPermission();
        if (perm === 'granted') setCompassActive(true);
      } catch {
        // ignore permission failure
      }
    } else {
      setCompassActive(true);
    }
  };

  // Sync per-account worship counters cleanly on account switch
  useEffect(() => {
    setCounts(readUserScoped<Record<string, number>>(uid, 'adhkar_counts', {}));
    setTasbihState(readUserScoped<TasbihPersisted>(uid, 'tasbih_state', { count: 0, goal: 33, phraseIdx: 0 }));
  }, [uid]);

  useEffect(() => {
    writeUserScoped(uid, 'adhkar_counts', counts);
  }, [uid, counts]);

  useEffect(() => {
    writeUserScoped(uid, 'tasbih_state', tasbihState);
  }, [uid, tasbihState]);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const onAudioState = (e: Event) => {
      const playing = (e as CustomEvent<{ playing?: boolean }>).detail?.playing;
      setAudioPlaying(typeof playing === 'boolean' ? playing : isPrayerAudioPlaying());
    };
    const onBgStatus = () => {
      setKeepAliveOn(isBackgroundKeepAliveEnabled());
      setBgInfo(getPrayerBackgroundSupportInfo());
    };
    const onPrepSettingChanged = () => {
      setPrepReminderOn(isPrePrayerReminderEnabled());
      setPrepVoiceOn(isPrePrayerVoiceEnabled());
    };
    const onRemoteConfigSynced = (e: Event) => {
      const cfg = (e as CustomEvent<PrayerRemoteConfig>).detail || getActivePrayerRemoteConfig();
      setRemotePrayerCfg(cfg);
      setPrepReminderOn(isPrePrayerReminderEnabled());
      setPrepVoiceOn(isPrePrayerVoiceEnabled());
    };
    window.addEventListener(PRAYER_AUDIO_EVENT, onAudioState);
    window.addEventListener(PRAYER_BG_STATUS_EVENT, onBgStatus);
    window.addEventListener(PRAYER_PREP_SETTING_CHANGED_EVENT, onPrepSettingChanged);
    window.addEventListener(PRAYER_REMOTE_CONFIG_EVENT, onRemoteConfigSynced);
    return () => {
      window.removeEventListener(PRAYER_AUDIO_EVENT, onAudioState);
      window.removeEventListener(PRAYER_BG_STATUS_EVENT, onBgStatus);
      window.removeEventListener(PRAYER_PREP_SETTING_CHANGED_EVENT, onPrepSettingChanged);
      window.removeEventListener(PRAYER_REMOTE_CONFIG_EVENT, onRemoteConfigSynced);
    };
  }, []);

  useEffect(() => {
    const onLocUpdated = () => setLocation(loadSavedLocation());
    window.addEventListener(LOCATION_UPDATED_EVENT, onLocUpdated);
    return () => window.removeEventListener(LOCATION_UPDATED_EVENT, onLocUpdated);
  }, []);

  useEffect(() => {
    let mounted = true;
    const refreshOverlayStatus = async () => {
      const status = await checkNativeAdhanOverlayStatus();
      if (mounted) {
        setOverlayPerm(status);
      }
    };
    void refreshOverlayStatus();
    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        void refreshOverlayStatus();
      }
    };
    window.addEventListener('focus', refreshOverlayStatus);
    document.addEventListener('visibilitychange', onFocusOrVisible);
    return () => {
      mounted = false;
      window.removeEventListener('focus', refreshOverlayStatus);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, []);

  const applyLocation = (next: SavedLocation) => {
    setLocation(next);
    saveUserLocation(next);
    setLocationError(null);
    void syncPrayerNotificationsSchedule(lang);
  };

  const schedule = useMemo(() => {
    return calculatePrayerSchedule(location.lat, location.lng, location.method, new Date(nowMs));
  }, [location, Math.floor(nowMs / 1000)]);

  const livePrepReminder = useMemo(() => {
    return getCurrentPrePrayerReadiness(lang, nowMs);
  }, [lang, Math.floor(nowMs / 15000), prepReminderOn, location]);

  const activePrepPreview = prepPreview || livePrepReminder;

  const requestLocation = async () => {
    setLocating(true);
    setLocationError(null);
    try {
      const fix = await detectHighAccuracyGps();
      const geo = await reverseGeocodeCoords(fix.lat, fix.lng, lang);
      applyLocation({
        labelAr: geo.labelAr,
        labelEn: geo.labelEn,
        lat: fix.lat,
        lng: fix.lng,
        method: geo.method,
        source: 'gps',
        accuracyMeters: fix.accuracy,
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      if (code === 'UNSUPPORTED') {
        setLocationError(
          lang === 'ar'
            ? 'تحديد الموقع الجغرافي غير متاح على هذا الجهاز. يمكنك البحث عن مدينتك أدناه.'
            : 'Geolocation is unavailable on this device. Search your city below.'
        );
      } else if (code === 'PERMISSION_DENIED') {
        setLocationError(
          lang === 'ar'
            ? 'تم رفض إذن الموقع. فعّل إذن الموقع من إعدادات الجهاز أو ابحث عن مدينتك يدوياً.'
            : 'Location permission was denied. Enable it in device settings or search your city manually.'
        );
      } else if (code === 'TIMEOUT') {
        setLocationError(
          lang === 'ar'
            ? 'انتهت مهلة إشارة GPS. تأكد من تفعيل خدمة الموقع وحاول مجدداً أو ابحث عن مدينتك.'
            : 'GPS timed out. Ensure location services are enabled or search your city manually.'
        );
      } else {
        setLocationError(
          lang === 'ar'
            ? 'تعذر قراءة إحداثيات GPS حالياً. يمكنك البحث عن مدينتك بالاسم.'
            : 'Unable to determine GPS position right now. Try searching your city by name.'
        );
      }
    } finally {
      setLocating(false);
    }
  };

  const handleSearchPlace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!placeQuery.trim()) return;
    setSearchingPlace(true);
    setLocationError(null);
    try {
      const hits = await searchLocationsByQuery(placeQuery, lang);
      setPlaceResults(hits);
      if (hits.length === 0) {
        setLocationError(lang === 'ar' ? 'لم يتم العثور على نتائج مطابقة.' : 'No matching locations found.');
      }
    } catch {
      setLocationError(
        lang === 'ar'
          ? 'تعذر البحث عن المدينة (تحقق من الاتصال بالإنترنت).'
          : 'Could not search locations (check your internet connection).'
      );
    } finally {
      setSearchingPlace(false);
    }
  };

  const handleTasbihTap = () => {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(14);
    }
    setBeadPulse(true);
    window.setTimeout(() => setBeadPulse(false), 140);
    setTasbihState((prev) => ({ ...prev, count: prev.count + 1 }));
  };

  const formatTime = (date: Date) =>
    date.toLocaleTimeString(lang === 'ar' ? 'ar-SA' : 'en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });

  const hijriDate = useMemo(() => {
    try {
      return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA-u-ca-islamic' : 'en-US-u-ca-islamic', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(new Date(nowMs));
    } catch {
      return '';
    }
  }, [lang, Math.floor(nowMs / 86400000)]);

  const prayerRows = [
    { key: 'fajr', label: lang === 'ar' ? 'الفجر' : 'Fajr', time: schedule.fajr },
    { key: 'sunrise', label: lang === 'ar' ? 'الشروق' : 'Sunrise', time: schedule.sunrise },
    { key: 'dhuhr', label: lang === 'ar' ? 'الظهر' : 'Dhuhr', time: schedule.dhuhr },
    { key: 'asr', label: lang === 'ar' ? 'العصر' : 'Asr', time: schedule.asr },
    { key: 'maghrib', label: lang === 'ar' ? 'المغرب' : 'Maghrib', time: schedule.maghrib },
    { key: 'isha', label: lang === 'ar' ? 'العشاء' : 'Isha', time: schedule.isha },
  ];

  const visibleAdhkar = ADHKAR_LIST.filter((a) => a.category === adhkarTab);
  const completedAdhkarCount = visibleAdhkar.filter((a) => (counts[a.id] || 0) >= a.targetCount).length;

  const currentPhrase = TASBIH_PHRASES[tasbihState.phraseIdx] || TASBIH_PHRASES[0];
  const tasbihCycleCount = tasbihState.count % tasbihState.goal;
  const tasbihRounds = Math.floor(tasbihState.count / tasbihState.goal);
  const activeBeads = Math.round(((tasbihCycleCount === 0 && tasbihState.count > 0 ? tasbihState.goal : tasbihCycleCount) / tasbihState.goal) * 33);

  const qiblaRelative = (schedule.qiblaBearing - heading + 360) % 360;

  return (
    <div className="space-y-5">
      {/* Page Title & Clean 4-Tab Segmented Navigation */}
      <div className="flex flex-col gap-3 px-1">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0f6b4f] dark:text-[#c9a44c]">
            {lang === 'ar' ? 'العبادات ومواقيت الصلاة' : 'Worship, Prayer & Adhkar'}
          </h1>
          <p className="text-xs text-[#5c6862] dark:text-[#98a69f]">
            {hijriDate || (lang === 'ar' ? 'أوقات الصلاة والأذكار والمسبحة والقبلة في مكان واحد' : 'Prayer schedule, adhkar, tasbih & qibla')}
          </p>
        </div>

        <nav
          aria-label={lang === 'ar' ? 'أقسام العبادات' : 'Worship Sections'}
          className="grid grid-cols-4 gap-1.5 p-1 rounded-2xl crystal-card border border-[#0f6b4f]/15 dark:border-[#c9a44c]/20"
        >
          {(
            [
              { id: 'prayer', targetKey: 'prayerTimes', label: lang === 'ar' ? 'الصلاة' : 'Prayer', Icon: Clock },
              { id: 'adhkar', targetKey: 'adhkar', label: lang === 'ar' ? 'الأذكار' : 'Adhkar', Icon: HeartHandshake },
              { id: 'tasbih', targetKey: 'tasbih', label: lang === 'ar' ? 'المسبحة' : 'Tasbih', Icon: Sparkles },
              { id: 'qibla', targetKey: 'qibla', label: lang === 'ar' ? 'القبلة' : 'Qibla', Icon: Compass },
            ] as const
          ).map((tab) => {
            const TabIcon = tab.Icon;
            const active = activeSection === tab.id;
            const slot = resolveAppIconSlot(
              navIcons,
              customIcons,
              tab.targetKey,
              tab.id === 'tasbih' ? '' : undefined
            );
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSection(tab.id)}
                className={`min-h-[44px] px-2 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#0f6b4f] text-white shadow-xs'
                    : 'text-[#5c6862] dark:text-[#98a69f] hover:bg-[#0f6b4f]/8'
                }`}
              >
                {!slot.hidden &&
                  (slot.src ? (
                    <img src={slot.src} alt="" referrerPolicy="no-referrer" className="w-4 h-4 object-contain shrink-0" />
                  ) : (
                    <TabIcon className="w-3.5 h-3.5 shrink-0" />
                  ))}
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* 1. Prayer Times Tab */}
      {activeSection === 'prayer' && (
        <section className="rounded-3xl crystal-card border border-[#0f6b4f]/15 dark:border-[#c9a44c]/20 p-5 sm:p-6 space-y-4">
          <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <h2 className="text-lg font-bold">{copy.prayerTimes}</h2>
                <p className="text-xs text-[#0f6b4f] dark:text-[#c9a44c] font-semibold flex flex-wrap items-center gap-1.5 tabular-nums">
                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                  <span>{lang === 'ar' ? location.labelAr : location.labelEn}</span>
                  {location.source === 'gps' && typeof location.accuracyMeters === 'number' && (
                    <span className="text-[#5c6862] dark:text-[#98a69f]">
                      · {lang === 'ar' ? `GPS ±${formatNumber(location.accuracyMeters, lang)} م` : `GPS ±${location.accuracyMeters}m`}
                    </span>
                  )}
                  {location.source === 'auto_ip' && (
                    <span className="text-[#5c6862] dark:text-[#98a69f]">
                      · {lang === 'ar' ? 'تحديد تلقائي' : 'Auto-detected'}
                    </span>
                  )}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <select
                  value={
                    location.source === 'preset'
                      ? CITY_PRESETS.find(
                          (c) => Math.abs(c.lat - location.lat) < 0.01 && Math.abs(c.lng - location.lng) < 0.01
                        )?.id || 'custom'
                      : 'custom'
                  }
                  onChange={(e) => {
                    const found = CITY_PRESETS.find((c) => c.id === e.target.value);
                    if (found) {
                      applyLocation({
                        labelAr: `${found.nameAr}، ${found.countryAr}`,
                        labelEn: `${found.nameEn}, ${found.countryEn}`,
                        lat: found.lat,
                        lng: found.lng,
                        method: found.method,
                        source: 'preset',
                        updatedAt: new Date().toISOString(),
                      });
                    }
                  }}
                  className="min-h-[38px] max-w-[210px] px-3 rounded-full bg-[#f7f3ea] dark:bg-[#0b1411] border border-[#0f6b4f]/20 text-xs font-semibold"
                >
                  {location.source !== 'preset' && (
                    <option value="custom">{lang === 'ar' ? location.labelAr : location.labelEn}</option>
                  )}
                  {(Object.keys(CITY_REGION_LABELS) as CityRegionKey[]).map((regionKey) => (
                    <optgroup
                      key={regionKey}
                      label={lang === 'ar' ? CITY_REGION_LABELS[regionKey].ar : CITY_REGION_LABELS[regionKey].en}
                    >
                      {CITY_PRESETS.filter((c) => c.region === regionKey).map((c) => (
                        <option key={c.id} value={c.id}>
                          {lang === 'ar' ? `${c.countryAr} — ${c.nameAr}` : `${c.countryEn} — ${c.nameEn}`}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setSearchOpen((s) => !s)}
                  aria-label={lang === 'ar' ? 'بحث عن مدينة' : 'Search city'}
                  className="w-9 h-9 rounded-full border border-[#0f6b4f]/25 flex items-center justify-center hover:bg-[#0f6b4f]/10"
                >
                  <Search className="w-4 h-4 text-[#0f6b4f] dark:text-[#c9a44c]" />
                </button>
                <button
                  type="button"
                  disabled={locating}
                  onClick={() => void requestLocation()}
                  className="min-h-[38px] px-3.5 rounded-full bg-[#0f6b4f] text-white text-xs font-semibold flex items-center gap-1.5 hover:bg-[#0a4e39] disabled:opacity-65"
                >
                  {locating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <MapPin className="w-3.5 h-3.5" />}
                  <span>{locating ? '...' : lang === 'ar' ? 'GPS' : 'GPS'}</span>
                </button>
              </div>
            </div>

            {searchOpen && (
              <div className="rounded-2xl bg-[#f7f3ea]/80 dark:bg-[#0b1411]/80 border border-[#0f6b4f]/15 p-3.5 space-y-2.5">
                <form onSubmit={handleSearchPlace} className="flex gap-2">
                  <input
                    type="text"
                    value={placeQuery}
                    onChange={(e) => setPlaceQuery(e.target.value)}
                    placeholder={lang === 'ar' ? 'ابحث باسم المدينة أو الحي...' : 'Search city or neighborhood...'}
                    className="flex-1 min-h-[40px] px-3.5 rounded-full bg-white/80 dark:bg-[#13201b] border border-[#0f6b4f]/20 text-xs focus:outline-none focus:border-[#0f6b4f]"
                  />
                  <button
                    type="submit"
                    disabled={searchingPlace}
                    className="min-h-[40px] px-4 rounded-full bg-[#0f6b4f] text-white text-xs font-semibold disabled:opacity-60"
                  >
                    {searchingPlace ? '...' : lang === 'ar' ? 'بحث' : 'Search'}
                  </button>
                </form>

                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-[#5c6862] dark:text-[#98a69f]">
                    {lang === 'ar' ? 'طريقة الحساب:' : 'Method:'}
                  </span>
                  <select
                    value={location.method}
                    onChange={(e) =>
                      applyLocation({
                        ...location,
                        method: e.target.value as PrayerMethodKey,
                        updatedAt: new Date().toISOString(),
                      })
                    }
                    className="min-h-[34px] px-3 rounded-full bg-white/80 dark:bg-[#13201b] border border-[#0f6b4f]/20 text-[11px] font-semibold"
                  >
                    {(Object.keys(CALCULATION_METHOD_LABELS) as PrayerMethodKey[]).map((key) => (
                      <option key={key} value={key}>
                        {lang === 'ar' ? CALCULATION_METHOD_LABELS[key].ar : CALCULATION_METHOD_LABELS[key].en}
                      </option>
                    ))}
                  </select>
                </div>

                {placeResults.length > 0 && (
                  <div className="divide-y divide-[#0f6b4f]/10 max-h-44 overflow-y-auto">
                    {placeResults.map((place, idx) => (
                      <button
                        key={`${place.lat}_${place.lng}_${idx}`}
                        type="button"
                        onClick={() => {
                          applyLocation({
                            labelAr: place.labelAr,
                            labelEn: place.labelEn,
                            lat: place.lat,
                            lng: place.lng,
                            method: place.method,
                            source: 'search',
                            updatedAt: new Date().toISOString(),
                          });
                          setSearchOpen(false);
                          setPlaceResults([]);
                        }}
                        className="w-full py-2 px-2 text-start text-xs hover:bg-[#0f6b4f]/10 rounded-xl flex items-center justify-between gap-2"
                      >
                        <span className="font-semibold truncate">{lang === 'ar' ? place.labelAr : place.labelEn}</span>
                        <span className="text-[10px] font-mono text-[#5c6862] tabular-nums shrink-0">
                          {place.lat.toFixed(2)}°, {place.lng.toFixed(2)}°
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {locationError && (
              <div
                role="alert"
                className="rounded-xl bg-amber-500/12 border border-amber-500/35 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-300 flex flex-wrap items-center justify-between gap-2"
              >
                <span>{locationError}</span>
                <button
                  type="button"
                  disabled={locating}
                  onClick={() => void requestLocation()}
                  className="min-h-[34px] px-3.5 rounded-full bg-[#0f6b4f] text-white text-xs font-semibold hover:bg-[#0a4e39] disabled:opacity-60"
                >
                  {lang === 'ar' ? 'إعادة المحاولة' : 'Retry'}
                </button>
              </div>
            )}

            <div className="rounded-2xl hero-emerald-surface text-[#f7f3ea] px-5 py-4 flex flex-wrap items-center justify-between gap-3 border border-[#c9a44c]/35">
              <div className="space-y-0.5">
                <p className="text-[11px] text-[#c9a44c] font-semibold">
                  {schedule.activePrayerNowName
                    ? lang === 'ar'
                      ? 'وقت الصلاة الآن'
                      : 'Prayer Time Now'
                    : copy.nextPrayer}
                </p>
                <p className="text-xl font-bold">
                  {schedule.activePrayerNowName
                    ? getPrayerLabel(schedule.activePrayerNowName, lang)
                    : prayerRows.find((r) => r.key === schedule.nextPrayerName)?.label}
                </p>
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={async () => {
                    setNotifFeedback(null);
                    if (osNotifEnabled) {
                      setOsPrayerBoardEnabled(false);
                      setOsNotifEnabled(false);
                      await clearPrayerBoardNotification();
                      void syncPrayerNotificationsSchedule(lang);
                    } else {
                      const res = await enableOsPrayerBoard(lang);
                      if (res.ok) setOsNotifEnabled(true);
                      else {
                        setNotifFeedback(
                          lang === 'ar'
                            ? 'اسمح بإذن الإشعارات من إعدادات الجهاز ليظهر شريط الصلاة في لوحة الإشعارات.'
                            : 'Allow notification permissions in device settings to show prayer times in your notification shade.'
                        );
                      }
                    }
                  }}
                  className={`min-h-[36px] px-3 rounded-full border text-[11px] font-bold flex items-center gap-1.5 transition-colors ${
                    osNotifEnabled
                      ? 'bg-[#c9a44c] border-[#c9a44c] text-[#17211d]'
                      : 'bg-white/12 border-white/25 text-white hover:bg-white/20'
                  }`}
                >
                  {osNotifEnabled ? <Bell className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5" />}
                  <span>{osNotifEnabled ? (lang === 'ar' ? 'الإشعارات مفعلة' : 'Alerts On') : lang === 'ar' ? 'تنبيه الإشعارات' : 'Notifications'}</span>
                </button>
                <span className="font-mono font-bold text-base tabular-nums text-[#c9a44c]">
                  {formatFullCountdown(
                    schedule.nextPrayerTime,
                    nowMs,
                    lang,
                    Boolean(schedule.activePrayerNowName)
                  )}
                </span>
              </div>
            </div>

            {notifFeedback && (
              <div className="rounded-xl bg-amber-500/12 border border-amber-500/35 px-3.5 py-2 text-xs text-amber-800 dark:text-amber-300">
                {notifFeedback}
              </div>
            )}

            {remotePrayerCfg?.enabled &&
              remotePrayerCfg.announcementEnabled &&
              (remotePrayerCfg.announcementAr.trim() || remotePrayerCfg.announcementEn.trim()) && (
                <div className="rounded-2xl border border-[#c9a44c]/55 bg-[#c9a44c]/12 px-4 py-3 flex items-start gap-2.5 text-xs">
                  <Sparkles className="w-4 h-4 text-[#0f6b4f] dark:text-[#c9a44c] shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <p className="font-bold text-[#0f6b4f] dark:text-[#c9a44c]">
                      {lang === 'ar' ? 'توجيه وتنبيه الصلاة' : 'Prayer Readiness Notice'}
                    </p>
                    <p className="text-[#17211d] dark:text-[#ede7da] leading-relaxed">
                      {lang === 'ar'
                        ? remotePrayerCfg.announcementAr.trim() || remotePrayerCfg.announcementEn.trim()
                        : remotePrayerCfg.announcementEn.trim() || remotePrayerCfg.announcementAr.trim()}
                    </p>
                  </div>
                </div>
              )}

            {/* Organized Prayer Readiness & Sound Controls */}
            <div className="rounded-2xl bg-[#f7f3ea]/80 dark:bg-[#0b1411]/80 border border-[#0f6b4f]/15 px-3.5 py-3.5 space-y-3.5">
              {/* Pre-Prayer Readiness Reminders (30m & 19m before Prayer) */}
              <div className="space-y-2.5 pb-3 border-b border-[#0f6b4f]/10">
                {(() => {
                  const offsets = getActivePrepOffsets();
                  const firstOffset = offsets[0] ?? 30;
                  const secondOffset = offsets[1] ?? offsets[0] ?? 19;
                  return (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="space-y-0.5">
                          <p className="text-xs font-bold text-[#0f6b4f] dark:text-[#c9a44c]">
                            {lang === 'ar'
                              ? `تذكير الاستعداد للصلاة (قبل ${formatNumber(firstOffset, lang)} و${formatNumber(secondOffset, lang)} دقيقة)`
                              : `Pre-Prayer Readiness Alerts (${firstOffset} & ${secondOffset} min before)`}
                          </p>
                          <p className="text-[11px] text-[#5c6862] dark:text-[#98a69f]">
                            {lang === 'ar'
                              ? 'ينبّهك بصوت «تجهزوا للصلاة يا عباد الله» وعبارة «اقتربت الصلاة» مع الدعاء المأثور.'
                              : 'Speaks "Prepare for prayer" and notifies you with the prayer name and dua.'}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              const next = !prepVoiceOn;
                              setPrePrayerVoiceEnabled(next);
                              setPrepVoiceOn(next);
                              void syncPrayerNotificationsSchedule(lang);
                            }}
                            className={`min-h-[34px] px-3 rounded-full text-[11px] font-bold border transition-colors whitespace-nowrap ${
                              prepVoiceOn
                                ? 'bg-[#c9a44c]/20 border-[#c9a44c]/60 text-[#0f6b4f] dark:text-[#e6c773]'
                                : 'bg-white/90 dark:bg-[#13201b] border-[#0f6b4f]/20 text-[#5c6862] dark:text-[#98a69f]'
                            }`}
                          >
                            {prepVoiceOn
                              ? lang === 'ar'
                                ? 'صوت المنبه البشري ✓'
                                : 'Spoken Alert ✓'
                              : lang === 'ar'
                              ? 'بلا صوت بشري'
                              : 'Voice Off'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const next = !prepReminderOn;
                              setPrePrayerReminderEnabled(next);
                              setPrepReminderOn(next);
                              void syncPrayerNotificationsSchedule(lang);
                            }}
                            className={`min-h-[34px] px-3.5 rounded-full text-xs font-bold border transition-colors whitespace-nowrap ${
                              prepReminderOn
                                ? 'bg-[#0f6b4f] border-[#0f6b4f] text-white'
                                : 'bg-white/90 dark:bg-[#13201b] border-[#0f6b4f]/25 text-[#5c6862] dark:text-[#98a69f]'
                            }`}
                          >
                            {prepReminderOn
                              ? lang === 'ar'
                                ? 'مفعّل'
                                : 'Enabled'
                              : lang === 'ar'
                              ? 'متوقف'
                              : 'Paused'}
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            const detail = await testPrePrayerReminder(lang, firstOffset);
                            setPrepPreview(detail);
                          }}
                          className="min-h-[32px] px-3 rounded-full border border-[#0f6b4f]/25 bg-white/90 dark:bg-[#13201b] text-[11px] font-bold text-[#0f6b4f] dark:text-[#c9a44c] hover:border-[#0f6b4f] transition-colors"
                        >
                          {lang === 'ar'
                            ? `تجربة تنبيه ${formatNumber(firstOffset, lang)} دقيقة`
                            : `Preview ${firstOffset}m Alert`}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const detail = await testPrePrayerReminder(lang, secondOffset);
                            setPrepPreview(detail);
                          }}
                          className="min-h-[32px] px-3 rounded-full border border-[#c9a44c]/45 bg-[#c9a44c]/12 text-[11px] font-bold text-[#0f6b4f] dark:text-[#e6c773] hover:bg-[#c9a44c]/22 transition-colors"
                        >
                          {lang === 'ar'
                            ? `تجربة تنبيه ${formatNumber(secondOffset, lang)} دقيقة`
                            : `Preview ${secondOffset}m Alert`}
                        </button>
                        <button
                          type="button"
                          onClick={() => void playPrePrayerVoiceAlert(lang)}
                          className="min-h-[32px] px-3 rounded-full bg-[#0f6b4f]/10 border border-[#0f6b4f]/25 text-[11px] font-bold text-[#0f6b4f] dark:text-[#34d399] inline-flex items-center gap-1.5 hover:bg-[#0f6b4f]/18 transition-colors"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>{lang === 'ar' ? 'سماع: تجهزوا للصلاة' : 'Hear Readiness Voice'}</span>
                        </button>
                      </div>
                    </>
                  );
                })()}

                {activePrepPreview && (
                  <div className="rounded-xl border border-[#c9a44c]/45 bg-white/90 dark:bg-[#13201b] px-3.5 py-2.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-[#0f6b4f] dark:text-[#c9a44c]">
                        {activePrepPreview.headline}
                      </p>
                      {prepPreview && (
                        <button
                          type="button"
                          onClick={() => setPrepPreview(null)}
                          className="text-[10px] font-semibold text-[#5c6862] hover:text-[#0f6b4f]"
                        >
                          {lang === 'ar' ? 'إخفاء' : 'Hide'}
                        </button>
                      )}
                    </div>
                    <p className="text-xs font-semibold text-[#17211d] dark:text-[#ede7da] leading-relaxed">
                      {lang === 'ar' ? `الدعاء: «${activePrepPreview.dua}»` : `Dua: "${activePrepPreview.dua}"`}
                    </p>
                  </div>
                )}
              </div>

              <AthanSoundManager lang={lang} />

              <div className="pt-2 border-t border-[#0f6b4f]/10 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[#5c6862] dark:text-[#98a69f]">
                  {lang === 'ar' ? 'اختبار إشعار الأذان الكامل' : 'Test Full Alert & Sound'}
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    setNotifFeedback(null);
                    if (audioPlaying) {
                      stopPrayerAlertSound();
                      return;
                    }
                    const res = await testPrayerNotificationSound(lang);
                    if (res.osNotified) setOsNotifEnabled(true);
                  }}
                  className={`min-h-[34px] px-3.5 rounded-full text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                    audioPlaying
                      ? 'bg-red-600 text-white'
                      : 'bg-[#0f6b4f] text-white hover:bg-[#0a4e39]'
                  }`}
                >
                  {audioPlaying ? (
                    <Square className="w-3 h-3 fill-current" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {audioPlaying
                      ? lang === 'ar'
                        ? 'إيقاف الأذان'
                        : 'Stop Sound'
                      : lang === 'ar'
                      ? 'تجربة الإشعار بالصوت'
                      : 'Test Alert Sound'}
                  </span>
                </button>
              </div>

              {overlayPerm.supported && (
                <div className="pt-2.5 border-t border-[#0f6b4f]/10 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <p className="text-xs font-bold text-[#0f6b4f] dark:text-[#c9a44c] flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {lang === 'ar'
                            ? 'الظهور فوق التطبيقات الأخرى عند الأذان'
                            : 'Display Over Other Apps on Adhan'}
                        </span>
                      </p>
                      <p className="text-[11px] text-[#5c6862] dark:text-[#98a69f]">
                        {lang === 'ar'
                          ? 'تفتح نافذة أذان كاملة فوق أي تطبيق مفتوح وشاشة القفل مع زر الإيقاف أو قلب الهاتف.'
                          : 'Opens a full-screen Adhan card over active apps and lockscreen with quick silence controls.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const next = !overlayOn;
                        setAdhanOverlayEnabled(next);
                        setOverlayOn(next);
                        void syncPrayerNotificationsSchedule(lang);
                      }}
                      className={`min-h-[34px] px-3.5 rounded-full text-xs font-bold border transition-colors whitespace-nowrap ${
                        overlayOn
                          ? 'bg-[#0f6b4f] border-[#0f6b4f] text-white'
                          : 'bg-white/90 dark:bg-[#13201b] border-[#0f6b4f]/25 text-[#5c6862] dark:text-[#98a69f]'
                      }`}
                    >
                      {overlayOn
                        ? lang === 'ar'
                          ? 'مفعّل'
                          : 'Enabled'
                        : lang === 'ar'
                        ? 'متوقف'
                        : 'Paused'}
                    </button>
                  </div>

                  {overlayOn && (!overlayPerm.granted || !overlayPerm.canUseFullScreenIntent) && (
                    <div className="rounded-xl border border-amber-500/35 bg-amber-500/12 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-amber-800 dark:text-amber-300">
                      <span>
                        {!overlayPerm.granted
                          ? lang === 'ar'
                            ? 'يرجى منح تطبيق نور إذن «الظهور فوق التطبيقات الأخرى» ليظهر الأذان تلقائياً فوق الشاشة.'
                            : 'Grant "Display over other apps" permission so Adhan pops up automatically.'
                          : lang === 'ar'
                          ? 'يرجى تفعيل إذن «إشعارات ملء الشاشة» لظهور الأذان على شاشة القفل.'
                          : 'Enable "Full-screen intents" permission for lockscreen Adhan display.'}
                      </span>
                      <button
                        type="button"
                        onClick={() => void requestNativeAdhanOverlayAccess()}
                        className="min-h-[30px] px-3 rounded-full bg-[#0f6b4f] text-white font-bold hover:bg-[#0a4e39] whitespace-nowrap"
                      >
                        {lang === 'ar' ? 'تفعيل الإذن من الإعدادات' : 'Grant Permission'}
                      </button>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void testNativeAdhanOverlayScreen(lang)}
                      className="min-h-[32px] px-3 rounded-full border border-[#c9a44c]/55 bg-[#c9a44c]/15 text-[11px] font-bold text-[#0f6b4f] dark:text-[#e6c773] hover:bg-[#c9a44c]/25 transition-colors inline-flex items-center gap-1.5"
                    >
                      <Layers className="w-3.5 h-3.5" />
                      <span>{lang === 'ar' ? 'تجربة شاشة الأذان' : 'Test Adhan Overlay'}</span>
                    </button>
                    {overlayPerm.granted && overlayPerm.canUseFullScreenIntent && (
                      <span className="text-[11px] font-semibold text-[#0f6b4f] dark:text-[#34d399]">
                        {lang === 'ar' ? '✓ إذن الظهور فوق التطبيقات مفعّل' : '✓ Overlay permission granted'}
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Background & Lockscreen Athan Scheduling Row */}
              <div className="pt-2 border-t border-[#0f6b4f]/10 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="text-[#5c6862] dark:text-[#98a69f] leading-relaxed">
                  {bgInfo.isNative ? (
                    <span className="font-semibold text-[#0f6b4f] dark:text-[#34d399]">
                      {lang === 'ar'
                        ? `منبّه أندرويد التلقائي نشط: تم جدولة ${formatNumber(bgInfo.scheduledCount, lang)} تنبيه وأذان للعمل حتى عند إغلاق التطبيق`
                        : `Native Android Alarms Active: ${bgInfo.scheduledCount} prayers & reminders scheduled offline`}
                    </span>
                  ) : (
                    <span>
                      {lang === 'ar'
                        ? `جدولة الخلفية (${formatNumber(bgInfo.scheduledCount, lang)} مواعيد): تعمل الإشعارات بالخلفية، ولتشغيل الأذان الصوتي أثناء قفل الشاشة فعّل وضع الإبقاء نشطاً.`
                        : `Background sync (${bgInfo.scheduledCount} scheduled): enables OS notifications and lockscreen Athan keep-alive.`}
                    </span>
                  )}
                </div>

                {!bgInfo.isNative && (
                  <button
                    type="button"
                    onClick={async () => {
                      const next = !keepAliveOn;
                      const active = await setBackgroundKeepAliveEnabled(next, lang);
                      setKeepAliveOn(active);
                      void syncPrayerNotificationsSchedule(lang);
                    }}
                    className={`min-h-[30px] px-3 rounded-full font-bold transition-colors border whitespace-nowrap ${
                      keepAliveOn
                        ? 'bg-[#0f6b4f] border-[#0f6b4f] text-white'
                        : 'bg-white/90 dark:bg-[#13201b] border-[#0f6b4f]/25 text-[#0f6b4f] dark:text-[#c9a44c]'
                    }`}
                  >
                    {keepAliveOn
                      ? lang === 'ar'
                        ? 'البقاء نشطاً بالخلفية: مفعّل'
                        : 'Background Keep-Alive: On'
                      : lang === 'ar'
                      ? 'تشغيل بالخلفية وقفل الشاشة'
                      : 'Enable Background Mode'}
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-1">
            {prayerRows.map((p) => {
              const isNext = schedule.nextPrayerName === p.key;
              return (
                <div
                  key={p.key}
                  className={`rounded-2xl border p-3.5 transition-colors relative ${
                    isNext
                      ? 'bg-[#0f6b4f] border-[#0f6b4f] text-white shadow-sm'
                      : 'bg-[#f7f3ea]/75 dark:bg-[#0b1411]/75 border-[#0f6b4f]/12 dark:border-[#c9a44c]/15'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className={`text-xs font-bold ${isNext ? 'text-[#f4e6c2]' : 'text-[#5c6862] dark:text-[#98a69f]'}`}>
                      {p.label}
                    </p>
                    {isNext && <span className="w-2 h-2 rounded-full bg-[#c9a44c] shrink-0" aria-hidden="true" />}
                  </div>
                  <p className="font-mono text-lg font-bold tabular-nums mt-1.5">{formatTime(p.time)}</p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 3. Digital Tasbih Tab */}
      {activeSection === 'tasbih' && (
        <section className="rounded-3xl crystal-card border border-[#0f6b4f]/15 dark:border-[#c9a44c]/25 p-5 sm:p-6 flex flex-col justify-between gap-5 max-w-2xl mx-auto">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-full bg-[#c9a44c]/20 flex items-center justify-center">
                <Sparkles className="w-4 h-4 text-[#c9a44c]" />
              </span>
              <div>
                <h2 className="text-lg font-bold">{lang === 'ar' ? 'المسبحة الإلكترونية' : 'Digital Tasbih'}</h2>
                <p className="text-xs text-[#5c6862] dark:text-[#98a69f] tabular-nums">
                  {lang === 'ar' ? 'الدورات' : 'Rounds'}: {formatNumber(tasbihRounds, lang)} ·{' '}
                  {lang === 'ar' ? 'الإجمالي' : 'Total'}: {formatNumber(tasbihState.count, lang)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex p-1 rounded-full bg-[#f7f3ea] dark:bg-[#0b1411] border border-[#0f6b4f]/10">
                {([33, 100] as const).map((goal) => (
                  <button
                    key={goal}
                    type="button"
                    onClick={() => setTasbihState((p) => ({ ...p, goal }))}
                    className={`px-3 py-1 rounded-full text-xs font-bold tabular-nums transition-colors ${
                      tasbihState.goal === goal ? 'bg-[#0f6b4f] text-white' : 'text-[#5c6862]'
                    }`}
                  >
                    {formatNumber(goal, lang)}
                  </button>
                ))}
              </div>
              <button
                type="button"
                aria-label="Reset Tasbih"
                onClick={() => setTasbihState((p) => ({ ...p, count: 0 }))}
                className="w-9 h-9 rounded-full border border-[#0f6b4f]/20 flex items-center justify-center hover:bg-[#0f6b4f]/10"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Tactile Bead Ring + Center Crystal Counter */}
          <div className="flex flex-col items-center justify-center py-1">
            <div className="relative w-64 h-64 flex items-center justify-center">
              <svg viewBox="0 0 260 260" className="w-full h-full pointer-events-none" aria-hidden="true">
                <defs>
                  <radialGradient id="beadGold" cx="35%" cy="30%" r="70%">
                    <stop offset="0%" stopColor="#f5dfa0" />
                    <stop offset="55%" stopColor="#c9a44c" />
                    <stop offset="100%" stopColor="#856318" />
                  </radialGradient>
                  <radialGradient id="beadEmerald" cx="35%" cy="30%" r="70%">
                    <stop offset="0%" stopColor="#34d399" />
                    <stop offset="65%" stopColor="#0f6b4f" />
                    <stop offset="100%" stopColor="#073b2b" />
                  </radialGradient>
                </defs>

                {/* String track behind beads */}
                <circle cx="130" cy="130" r="108" fill="none" stroke="#c9a44c" strokeOpacity="0.28" strokeWidth="2.5" />

                {/* 33 Interactive-Look Beads arranged evenly around ring */}
                {Array.from({ length: 33 }).map((_, idx) => {
                  const angle = ((idx / 33) * 360 - 90) * (Math.PI / 180);
                  const bx = 130 + 108 * Math.cos(angle);
                  const by = 130 + 108 * Math.sin(angle);
                  const lit = idx < activeBeads;
                  const isDivider = idx % 11 === 0;
                  return (
                    <circle
                      key={idx}
                      cx={bx}
                      cy={by}
                      r={isDivider ? 6.5 : 4.8}
                      fill={lit ? (isDivider ? 'url(#beadGold)' : 'url(#beadEmerald)') : '#d6cfc0'}
                      fillOpacity={lit ? 1 : 0.45}
                      stroke={lit ? '#fdfaf3' : 'transparent'}
                      strokeWidth={lit ? 1.2 : 0}
                    />
                  );
                })}
              </svg>

              <button
                type="button"
                onClick={handleTasbihTap}
                className={`absolute w-40 h-40 rounded-full hero-emerald-surface text-[#f7f3ea] border-2 border-[#c9a44c]/75 shadow-xl flex flex-col items-center justify-center gap-1 transition-transform ${
                  beadPulse ? 'scale-95' : 'hover:scale-[1.02] active:scale-95'
                }`}
              >
                <span className="font-quran text-base sm:text-lg text-[#f1d589] px-3 text-center leading-tight line-clamp-2">
                  {currentPhrase.ar}
                </span>
                <span className="text-4xl font-extrabold font-mono tabular-nums tracking-tight">
                  {formatNumber(tasbihCycleCount, lang)}
                </span>
                <span className="text-[11px] text-[#f7f3ea]/75 tabular-nums">
                  {lang === 'ar' ? `من ${formatNumber(tasbihState.goal, lang)} · اضغط للتسبيح` : `of ${tasbihState.goal} · Tap`}
                </span>
              </button>
            </div>
          </div>

          {/* Dhikr Phrase Selector Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {TASBIH_PHRASES.map((p, idx) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setTasbihState((prev) => ({ ...prev, phraseIdx: idx }))}
                className={`min-h-[42px] px-3 py-2 rounded-2xl border text-xs font-bold transition-colors text-center ${
                  tasbihState.phraseIdx === idx
                    ? 'bg-[#0f6b4f] border-[#0f6b4f] text-white shadow-xs'
                    : 'bg-[#f7f3ea]/80 dark:bg-[#0b1411]/80 border-[#0f6b4f]/15 hover:border-[#c9a44c]'
                }`}
              >
                {lang === 'ar' ? p.ar : p.en}
              </button>
            ))}
          </div>
        </section>
      )}

      {/* 2. Daily Adhkar & Ruqyah Tab */}
      {activeSection === 'adhkar' && (
        <section
          id="adhkar-section"
          className="rounded-3xl crystal-card border border-[#0f6b4f]/15 dark:border-[#c9a44c]/20 p-5 sm:p-6 space-y-4"
        >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">{copy.adhkar}</h2>
            <p className="text-xs text-[#5c6862] dark:text-[#98a69f] tabular-nums">
              {lang === 'ar'
                ? `أُنجز ${formatNumber(completedAdhkarCount, lang)} من أصل ${formatNumber(visibleAdhkar.length, lang)}`
                : `Completed ${completedAdhkarCount} of ${visibleAdhkar.length}`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex p-1 rounded-full bg-[#f7f3ea] dark:bg-[#0b1411]">
              <button
                type="button"
                onClick={() => setAdhkarTab('morning')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap ${
                  adhkarTab === 'morning' ? 'bg-[#0f6b4f] text-white' : 'text-[#5c6862] dark:text-[#98a69f]'
                }`}
              >
                {copy.morningAdhkar}
              </button>
              <button
                type="button"
                onClick={() => setAdhkarTab('evening')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap ${
                  adhkarTab === 'evening' ? 'bg-[#0f6b4f] text-white' : 'text-[#5c6862] dark:text-[#98a69f]'
                }`}
              >
                {copy.eveningAdhkar}
              </button>
              <button
                type="button"
                onClick={() => setAdhkarTab('ruqyah')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap ${
                  adhkarTab === 'ruqyah' ? 'bg-[#0f6b4f] text-white' : 'text-[#5c6862] dark:text-[#98a69f]'
                }`}
              >
                {lang === 'ar' ? 'الرقية الشرعية' : 'Ruqyah'}
              </button>
            </div>
            <button
              type="button"
              aria-label="Reset counters"
              onClick={() => setCounts({})}
              className="w-10 h-10 rounded-full border border-[#0f6b4f]/20 flex items-center justify-center hover:bg-[#0f6b4f]/10"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Overall Adhkar Completion Progress Bar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-[#5c6862] dark:text-[#98a69f] tabular-nums">
            <span>{lang === 'ar' ? 'نسبة الإنجاز اليومي' : 'Daily Completion'}</span>
            <span className="text-[#0f6b4f] dark:text-[#c9a44c] font-bold">
              {formatNumber(
                visibleAdhkar.length > 0
                  ? Math.round((completedAdhkarCount / visibleAdhkar.length) * 100)
                  : 0,
                lang
              )}%
            </span>
          </div>
          <div className="h-2 rounded-full bg-[#0f6b4f]/12 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-l from-[#0f6b4f] to-[#c9a44c] transition-all duration-300"
              style={{
                width: `${
                  visibleAdhkar.length > 0
                    ? Math.round((completedAdhkarCount / visibleAdhkar.length) * 100)
                    : 0
                }%`,
              }}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {visibleAdhkar.map((item) => {
            const current = counts[item.id] || 0;
            const completed = current >= item.targetCount;
            const ratio = Math.min(1, current / item.targetCount);
            const circumference = 2 * Math.PI * 14;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
                    navigator.vibrate(10);
                  }
                  setCounts((prev) => ({
                    ...prev,
                    [item.id]: Math.min(item.targetCount, (prev[item.id] || 0) + 1),
                  }));
                }}
                className={`text-start rounded-2xl card-lift border p-4 sm:p-5 space-y-3 transition-all active:scale-[0.99] flex flex-col justify-between ${
                  completed
                    ? 'border-[#0f6b4f] bg-[#0f6b4f]/10'
                    : 'border-[#0f6b4f]/12 bg-[#f7f3ea]/80 dark:bg-[#0b1411]/80 hover:border-[#0f6b4f]/40'
                }`}
              >
                <div className="space-y-2">
                  <p className="font-quran text-xl sm:text-2xl leading-[1.95]">{item.arabic}</p>
                  {lang === 'en' && <p className="text-xs text-[#5c6862] dark:text-[#98a69f]">{item.translation}</p>}
                </div>
                <div className="flex items-center justify-between text-xs pt-2.5 border-t border-[#0f6b4f]/10 w-full">
                  <span className="text-[#5c6862] dark:text-[#98a69f] font-semibold">{item.reference}</span>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-[#0f6b4f] dark:text-[#c9a44c] tabular-nums">
                      {formatNumber(current, lang)} / {formatNumber(item.targetCount, lang)}
                    </span>
                    <svg className="w-8 h-8 -rotate-90" viewBox="0 0 36 36">
                      <circle cx="18" cy="18" r="14" fill="none" stroke="currentColor" strokeOpacity="0.15" strokeWidth="3" />
                      <circle
                        cx="18"
                        cy="18"
                        r="14"
                        fill="none"
                        stroke="#0f6b4f"
                        strokeWidth="3"
                        strokeDasharray={circumference}
                        strokeDashoffset={circumference * (1 - ratio)}
                        strokeLinecap="round"
                      />
                    </svg>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
        </section>
      )}

      {/* 4. Qibla Compass Tab */}
      {activeSection === 'qibla' && (
        <section
          id="qibla-compass-section"
          className="rounded-3xl crystal-card border-2 border-[#c9a44c]/35 dark:border-[#c9a44c]/35 p-5 sm:p-7 flex flex-col items-center justify-between gap-5 max-w-2xl mx-auto shadow-md"
        >
          <div className="w-full flex items-center justify-between gap-2 pb-3 border-b border-[#0f6b4f]/10">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-full bg-[#0f6b4f]/12 flex items-center justify-center">
                <Compass className="w-5 h-5 text-[#0f6b4f] dark:text-[#c9a44c]" />
              </span>
              <div>
                <h2 className="text-base font-bold">{copy.qiblaCompass}</h2>
                <p className="text-xs text-[#5c6862] dark:text-[#98a69f]">
                  {lang === 'ar' ? location.labelAr : location.labelEn}
                </p>
              </div>
            </div>
            <div className="text-end tabular-nums px-3 py-1.5 rounded-2xl bg-[#f7f3ea] dark:bg-[#0b1411] border border-[#c9a44c]/35">
              <p className="text-lg font-extrabold text-[#0f6b4f] dark:text-[#c9a44c]">
                {schedule.qiblaBearing.toFixed(1)}°
              </p>
              <p className="text-[11px] text-[#5c6862] dark:text-[#98a69f]">
                {lang === 'ar' ? 'زاوية القبلة' : 'Qibla Bearing'}
              </p>
            </div>
          </div>

          <div className="relative w-60 h-60 flex items-center justify-center my-1">
            <svg viewBox="0 0 240 240" className="w-full h-full drop-shadow-sm" aria-hidden="true">
              <defs>
                <radialGradient id="compassFaceWorship" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#fdfaf3" stopOpacity="0.98" />
                  <stop offset="82%" stopColor="#f3ebd8" stopOpacity="0.95" />
                  <stop offset="100%" stopColor="#e5d8bc" stopOpacity="0.95" />
                </radialGradient>
                <linearGradient id="kaabaGoldWorship" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#d8b55f" />
                  <stop offset="100%" stopColor="#a77d28" />
                </linearGradient>
              </defs>

              <circle cx="120" cy="120" r="114" fill="url(#compassFaceWorship)" stroke="#c9a44c" strokeWidth="3.5" />
              <circle cx="120" cy="120" r="102" fill="none" stroke="#0f6b4f" strokeOpacity="0.18" strokeWidth="1.5" />
              <circle cx="120" cy="120" r="76" fill="none" stroke="#0f6b4f" strokeOpacity="0.12" strokeDasharray="3 4" />

              {Array.from({ length: 36 }).map((_, idx) => {
                const deg = idx * 10;
                const major = idx % 3 === 0;
                return (
                  <line
                    key={deg}
                    x1="120"
                    y1={major ? 14 : 18}
                    x2="120"
                    y2={major ? 25 : 23}
                    stroke={major ? '#0f6b4f' : '#5c6862'}
                    strokeOpacity={major ? 0.7 : 0.35}
                    strokeWidth={major ? 2 : 1.2}
                    transform={`rotate(${deg} 120 120)`}
                  />
                );
              })}

              <text x="120" y="40" textAnchor="middle" fill="#b91c1c" fontSize="12" fontWeight="800">N</text>
              <text x="120" y="208" textAnchor="middle" fill="#5c6862" fontSize="11" fontWeight="700">S</text>
              <text x="204" y="124" textAnchor="middle" fill="#5c6862" fontSize="11" fontWeight="700">E</text>
              <text x="36" y="124" textAnchor="middle" fill="#5c6862" fontSize="11" fontWeight="700">W</text>

              <g
                style={{
                  transform: `rotate(${qiblaRelative}deg)`,
                  transformOrigin: '120px 120px',
                  transition: 'transform 280ms ease-out',
                }}
              >
                <polygon points="114,120 126,120 120,182" fill="#5c6862" fillOpacity="0.32" />
                <polygon points="111,120 129,120 120,42" fill="#0f6b4f" />
                <rect x="112" y="34" width="16" height="16" rx="3" fill="#17211d" stroke="url(#kaabaGoldWorship)" strokeWidth="2" />
                <line x1="113" y1="39" x2="127" y2="39" stroke="#d8b55f" strokeWidth="1.8" />
                <circle cx="120" cy="120" r="10" fill="url(#kaabaGoldWorship)" stroke="#ffffff" strokeWidth="2.5" />
                <circle cx="120" cy="120" r="3.5" fill="#0f6b4f" />
              </g>
            </svg>
          </div>

          {locationError && (
            <div className="w-full rounded-xl bg-amber-500/12 border border-amber-500/30 px-3 py-2 flex items-center justify-between gap-2 text-xs text-amber-800 dark:text-amber-300">
              <span>{locationError}</span>
              <button
                type="button"
                onClick={() => void requestLocation()}
                className="font-bold underline shrink-0"
              >
                {lang === 'ar' ? 'إعادة المحاولة' : 'Retry'}
              </button>
            </div>
          )}

          <div className="w-full flex flex-wrap items-center justify-center gap-2">
            <select
              value={
                location.source === 'preset'
                  ? CITY_PRESETS.find(
                      (c) => Math.abs(c.lat - location.lat) < 0.01 && Math.abs(c.lng - location.lng) < 0.01
                    )?.id || 'custom'
                  : 'custom'
              }
              aria-label={lang === 'ar' ? 'اختر المدينة للقبلة' : 'Select city for Qibla'}
              onChange={(e) => {
                const found = CITY_PRESETS.find((c) => c.id === e.target.value);
                if (found) {
                  applyLocation({
                    labelAr: `${found.nameAr}، ${found.countryAr}`,
                    labelEn: `${found.nameEn}, ${found.countryEn}`,
                    lat: found.lat,
                    lng: found.lng,
                    method: found.method,
                    source: 'preset',
                    updatedAt: new Date().toISOString(),
                  });
                }
              }}
              className="min-h-[42px] max-w-[220px] px-3 rounded-full bg-[#f7f3ea] dark:bg-[#0b1411] border border-[#0f6b4f]/20 text-xs font-semibold"
            >
              {location.source !== 'preset' && (
                <option value="custom">{lang === 'ar' ? location.labelAr : location.labelEn}</option>
              )}
              {(Object.keys(CITY_REGION_LABELS) as CityRegionKey[]).map((regionKey) => (
                <optgroup
                  key={regionKey}
                  label={lang === 'ar' ? CITY_REGION_LABELS[regionKey].ar : CITY_REGION_LABELS[regionKey].en}
                >
                  {CITY_PRESETS.filter((c) => c.region === regionKey).map((c) => (
                    <option key={c.id} value={c.id}>
                      {lang === 'ar' ? `${c.countryAr} — ${c.nameAr}` : `${c.countryEn} — ${c.nameEn}`}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>

            <button
              type="button"
              disabled={locating}
              onClick={() => void requestLocation()}
              className="min-h-[42px] px-4 rounded-full bg-[#0f6b4f] text-white text-xs font-semibold flex items-center gap-1.5 hover:bg-[#0a4e39] whitespace-nowrap"
            >
              {locating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <MapPin className="w-3.5 h-3.5" />}
              <span>{lang === 'ar' ? 'تحديد GPS' : 'GPS'}</span>
            </button>

            {!compassActive && (
              <button
                type="button"
                onClick={enableCompass}
                className="min-h-[42px] px-4 rounded-full border border-[#0f6b4f]/25 text-xs font-semibold flex items-center gap-1.5 hover:bg-[#0f6b4f]/10 whitespace-nowrap"
              >
                <Navigation className="w-3.5 h-3.5 text-[#0f6b4f] dark:text-[#c9a44c]" />
                <span>{lang === 'ar' ? 'معايرة حية' : 'Calibrate'}</span>
              </button>
            )}
          </div>
        </section>
      )}
    </div>
  );
};
