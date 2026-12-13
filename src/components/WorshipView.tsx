import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  BookOpen,
  Clock,
  Compass,
  Layers,
  Loader2,
  Lock,
  MapPin,
  Navigation,
  RotateCcw,
  Search,
  Smartphone,
  Sparkles,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import {
  CustomIconRecord,
  IslamicLibraryBundle,
  Language,
  NavIconsConfig,
  PrayerRemoteConfig,
  RifqAdhkarItem,
  RifqAdhkarKind,
  RifqAdhkarLangCode,
} from '../types/nour';
import { formatNumber, t } from '../i18n/translations';
import { resolveAppIconSlot } from '../services/firebase';
import {
  ADHKAR_LANGUAGE_OPTIONS,
  getAdhkarItemsByLang,
  getIslamicLibraryLastSync,
  ISLAMIC_LIBRARY_UPDATED_EVENT,
  loadIslamicLibrary,
  refreshIslamicLibraryFromApi,
} from '../services/islamicLibraryService';
import { stripArabicDiacritics } from '../services/quranApi';
import { CrystalSlotIcon } from './CrystalSymbolIcon';
import { IslamicLibrarySection } from './IslamicLibrarySection';
import { CircularTasbih, TasbihGoal } from './CircularTasbih';
import { LockScreenPreviewModal, LockScreenPreviewTab } from './LockScreenPreviewModal';
import {
  checkNativeAdhanOverlayStatus,
  clearPrayerBoardNotification,
  enableOsPrayerBoard,
  formatFullCountdown,
  getActivePrayerRemoteConfig,
  getActivePrepOffsets,
  getAllPrayerSoundOptions,
  getCurrentPrePrayerReadiness,
  getPrayerBackgroundSupportInfo,
  getPrayerLabel,
  getPrayerSoundMode,
  isAdhanOverlayEnabled,
  isBackgroundKeepAliveEnabled,
  isFlipToSilenceEnabled,
  isOsPrayerBoardEnabled,
  isPrayerAudioPlaying,
  isPrePrayerReminderEnabled,
  isPrePrayerVoiceEnabled,
  playPrePrayerVoiceAlert,
  PRAYER_AUDIO_EVENT,
  PRAYER_BG_STATUS_EVENT,
  PRAYER_FLIP_SETTING_CHANGED_EVENT,
  PRAYER_PREP_SETTING_CHANGED_EVENT,
  PRAYER_REMOTE_CONFIG_EVENT,
  PRAYER_SOUND_CHANGED_EVENT,
  PrePrayerReminderDetail,
  requestNativeAdhanOverlayAccess,
  setAdhanOverlayEnabled,
  setBackgroundKeepAliveEnabled,
  setFlipToSilenceEnabled,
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

export type WorshipSectionTab = 'prayer' | 'adhkar' | 'tasbih' | 'qibla' | 'knowledge';

interface WorshipViewProps {
  uid: string;
  lang: Language;
  initialSection?: WorshipSectionTab | null;
  onClearInitialSection?: () => void;
  initialAdhkarTab?: 'morning' | 'evening' | 'ruqyah' | null;
  onClearInitialAdhkarTab?: () => void;
  onOpenSurahAyah?: (surahNumber: number, ayahNumber: number) => void;
  navIcons?: NavIconsConfig;
  customIcons?: CustomIconRecord[];
  isActive?: boolean;
}

interface TasbihPersisted {
  count: number;
  cycleCount?: number;
  goal: TasbihGoal;
  phraseIdx: number;
}

export const WorshipView: React.FC<WorshipViewProps> = React.memo(({
  uid,
  lang,
  initialSection = null,
  onClearInitialSection,
  initialAdhkarTab = null,
  onClearInitialAdhkarTab,
  onOpenSurahAyah,
  navIcons,
  customIcons,
  isActive = true,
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
  const [adhkarTab, setAdhkarTab] = useState<string>(initialAdhkarTab || 'morning');
  const [adhkarKindFilter, setAdhkarKindFilter] = useState<'all' | RifqAdhkarKind>('all');
  const [adhkarQuery, setAdhkarQuery] = useState('');
  const [adhkarLang, setAdhkarLang] = useState<RifqAdhkarLangCode>(lang === 'en' ? 'en' : 'ar');
  const [adhkarLangItems, setAdhkarLangItems] = useState<RifqAdhkarItem[] | null>(null);
  const [loadingAdhkarLang, setLoadingAdhkarLang] = useState(false);
  const [islamicBundle, setIslamicBundle] = useState<IslamicLibraryBundle | null>(null);
  const [loadingLibrary, setLoadingLibrary] = useState(true);
  const [refreshingLibrary, setRefreshingLibrary] = useState(false);
  const [librarySyncMs, setLibrarySyncMs] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [heading, setHeading] = useState<number>(0);
  const [compassActive, setCompassActive] = useState(false);

  const [counts, setCounts] = useState<Record<string, number>>(() =>
    readUserScoped<Record<string, number>>(uid, 'adhkar_counts', {})
  );
  const [tasbihState, setTasbihState] = useState<TasbihPersisted>(() =>
    readUserScoped<TasbihPersisted>(uid, 'tasbih_state', { count: 0, cycleCount: 0, goal: 33, phraseIdx: 0 })
  );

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
  const [flipEnabled, setFlipEnabledState] = useState(() => isFlipToSilenceEnabled());
  const [inspectedPrayerKey, setInspectedPrayerKey] = useState<
    'fajr' | 'sunrise' | 'dhuhr' | 'asr' | 'maghrib' | 'isha' | null
  >(null);
  const [soundModeTick, setSoundModeTick] = useState(0);
  const [lockPreviewOpen, setLockPreviewOpen] = useState(false);
  const [lockPreviewTab, setLockPreviewTab] = useState<LockScreenPreviewTab>('lockscreen');

  useEffect(() => {
    const onSoundChanged = () => setSoundModeTick((n) => n + 1);
    window.addEventListener(PRAYER_SOUND_CHANGED_EVENT, onSoundChanged);
    return () => window.removeEventListener(PRAYER_SOUND_CHANGED_EVENT, onSoundChanged);
  }, []);

  useEffect(() => {
    if (initialSection) {
      setActiveSection(initialSection);
      onClearInitialSection?.();
    }
  }, [initialSection, onClearInitialSection]);

  useEffect(() => {
    if (initialAdhkarTab) {
      setActiveSection('adhkar');
      setAdhkarKindFilter('all');
      setAdhkarTab(initialAdhkarTab);
      onClearInitialAdhkarTab?.();
    }
  }, [initialAdhkarTab, onClearInitialAdhkarTab]);

  useEffect(() => {
    let mounted = true;
    loadIslamicLibrary()
      .then((data) => {
        if (mounted) setIslamicBundle(data);
      })
      .finally(() => {
        if (mounted) setLoadingLibrary(false);
      });
    getIslamicLibraryLastSync().then((ms) => {
      if (mounted) setLibrarySyncMs(ms);
    });
    const onUpdated = (e: Event) => {
      const next = (e as CustomEvent<IslamicLibraryBundle>).detail;
      if (mounted && next) {
        setIslamicBundle(next);
        setLibrarySyncMs(Date.now());
      }
    };
    window.addEventListener(ISLAMIC_LIBRARY_UPDATED_EVENT, onUpdated);
    return () => {
      mounted = false;
      window.removeEventListener(ISLAMIC_LIBRARY_UPDATED_EVENT, onUpdated);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (adhkarLang === 'ar' && islamicBundle?.adhkarAr.length) {
      setAdhkarLangItems(islamicBundle.adhkarAr);
      return;
    }
    if (adhkarLang === 'en' && islamicBundle?.adhkarEn.length) {
      setAdhkarLangItems(islamicBundle.adhkarEn);
      return;
    }
    setLoadingAdhkarLang(true);
    getAdhkarItemsByLang(adhkarLang)
      .then((items) => {
        if (!cancelled) setAdhkarLangItems(items);
      })
      .finally(() => {
        if (!cancelled) setLoadingAdhkarLang(false);
      });
    return () => {
      cancelled = true;
    };
  }, [adhkarLang, islamicBundle]);

  const handleRefreshLibraryNow = async () => {
    if (refreshingLibrary) return;
    setRefreshingLibrary(true);
    try {
      const res = await refreshIslamicLibraryFromApi();
      setIslamicBundle(res.bundle);
      if (res.ok) setLibrarySyncMs(Date.now());
    } finally {
      setRefreshingLibrary(false);
    }
  };

  useEffect(() => {
    if (!isActive || activeSection !== 'qibla') return;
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
  }, [isActive, activeSection]);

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
    if (!isActive) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [isActive]);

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
    const onFlipChanged = () => {
      setFlipEnabledState(isFlipToSilenceEnabled());
    };
    window.addEventListener(PRAYER_AUDIO_EVENT, onAudioState);
    window.addEventListener(PRAYER_BG_STATUS_EVENT, onBgStatus);
    window.addEventListener(PRAYER_PREP_SETTING_CHANGED_EVENT, onPrepSettingChanged);
    window.addEventListener(PRAYER_REMOTE_CONFIG_EVENT, onRemoteConfigSynced);
    window.addEventListener(PRAYER_FLIP_SETTING_CHANGED_EVENT, onFlipChanged);
    return () => {
      window.removeEventListener(PRAYER_AUDIO_EVENT, onAudioState);
      window.removeEventListener(PRAYER_BG_STATUS_EVENT, onBgStatus);
      window.removeEventListener(PRAYER_PREP_SETTING_CHANGED_EVENT, onPrepSettingChanged);
      window.removeEventListener(PRAYER_REMOTE_CONFIG_EVENT, onRemoteConfigSynced);
      window.removeEventListener(PRAYER_FLIP_SETTING_CHANGED_EVENT, onFlipChanged);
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

  const resolvedCycleCount =
    typeof tasbihState.cycleCount === 'number'
      ? Math.min(tasbihState.goal, Math.max(0, tasbihState.cycleCount))
      : tasbihState.count % tasbihState.goal;

  const handleTasbihAdvance = () => {
    setTasbihState((prev) => {
      const currentCycle =
        typeof prev.cycleCount === 'number' ? prev.cycleCount : prev.count % prev.goal;
      const nextCycle = currentCycle >= prev.goal ? 1 : currentCycle + 1;
      return {
        ...prev,
        count: prev.count + 1,
        cycleCount: nextCycle,
      };
    });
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
    { key: 'fajr', label: getPrayerLabel('fajr', lang, schedule.fajr), time: schedule.fajr },
    { key: 'sunrise', label: getPrayerLabel('sunrise', lang, schedule.sunrise), time: schedule.sunrise },
    { key: 'dhuhr', label: getPrayerLabel('dhuhr', lang, schedule.dhuhr), time: schedule.dhuhr },
    { key: 'asr', label: getPrayerLabel('asr', lang, schedule.asr), time: schedule.asr },
    { key: 'maghrib', label: getPrayerLabel('maghrib', lang, schedule.maghrib), time: schedule.maghrib },
    { key: 'isha', label: getPrayerLabel('isha', lang, schedule.isha), time: schedule.isha },
  ];

  const adhkarCategories = useMemo(() => {
    const all = islamicBundle?.adhkarCategories || [];
    if (adhkarKindFilter === 'all') return all;
    return all.filter((c) => c.kind === adhkarKindFilter);
  }, [islamicBundle?.adhkarCategories, adhkarKindFilter]);

  const activeCategoryMeta = useMemo(
    () => (islamicBundle?.adhkarCategories || []).find((c) => c.id === adhkarTab) || null,
    [islamicBundle?.adhkarCategories, adhkarTab]
  );

  const visibleAdhkar = useMemo(() => {
    const sourceItems: {
      id: string;
      arabic: string;
      translation: string;
      reference: string;
      targetCount: number;
      source?: string;
    }[] =
      adhkarLangItems && adhkarLangItems.length > 0
        ? adhkarLangItems
            .filter((item) => (adhkarQuery.trim() ? true : item.categoryId === adhkarTab))
            .map((item) => ({
              id: item.id,
              arabic: item.textAr,
              translation: item.translation,
              reference: item.source || item.reference,
              targetCount: Math.max(1, item.repeatCount || 1),
              source: item.reference,
            }))
        : ADHKAR_LIST.filter((a) => (adhkarTab === 'morning' || adhkarTab === 'evening' || adhkarTab === 'ruqyah' ? a.category === adhkarTab : a.category === 'morning')).map((a) => ({
            id: a.id,
            arabic: a.arabic,
            translation: a.translation,
            reference: a.reference,
            targetCount: a.targetCount,
          }));

    const q = stripArabicDiacritics(adhkarQuery || '').toLowerCase().trim();
    if (!q) return sourceItems;
    return sourceItems.filter((item) =>
      stripArabicDiacritics(`${item.arabic} ${item.translation} ${item.reference}`)
        .toLowerCase()
        .includes(q)
    );
  }, [adhkarLangItems, adhkarTab, adhkarQuery]);

  const completedAdhkarCount = visibleAdhkar.filter((a) => (counts[a.id] || 0) >= a.targetCount).length;

  const qiblaRelative = (schedule.qiblaBearing - heading + 360) % 360;
  const adhkarPct =
    visibleAdhkar.length > 0 ? Math.round((completedAdhkarCount / visibleAdhkar.length) * 100) : 0;
  const prepOffsets = getActivePrepOffsets();
  const firstPrepOffset = prepOffsets[0] ?? 30;
  const secondPrepOffset = prepOffsets[1] ?? prepOffsets[0] ?? 19;
  const nextPrayerDisplayLabel = schedule.activePrayerNowName
    ? getPrayerLabel(schedule.activePrayerNowName, lang)
    : prayerRows.find((r) => r.key === schedule.nextPrayerName)?.label || '';
  const nextPrayerTimeLabel = formatTime(schedule.nextPrayerTime);
  const inspectedPrayerRow = inspectedPrayerKey
    ? prayerRows.find((r) => r.key === inspectedPrayerKey) || null
    : null;
  const heroPrayerLabel = inspectedPrayerRow ? inspectedPrayerRow.label : nextPrayerDisplayLabel;
  const heroPrayerTimeLabel = inspectedPrayerRow
    ? formatTime(inspectedPrayerRow.time)
    : nextPrayerTimeLabel;
  const heroCountdownText = inspectedPrayerRow
    ? inspectedPrayerRow.time.getTime() > nowMs
      ? formatFullCountdown(inspectedPrayerRow.time, nowMs, lang, false)
      : lang === 'ar'
      ? 'مضى وقتها اليوم'
      : 'Passed today'
    : formatFullCountdown(
        schedule.nextPrayerTime,
        nowMs,
        lang,
        Boolean(schedule.activePrayerNowName)
      );

  const selectedAdhanLabel = useMemo(() => {
    void soundModeTick;
    const mode = getPrayerSoundMode();
    const matched = getAllPrayerSoundOptions().find((opt) => opt.id === mode);
    if (!matched) return lang === 'ar' ? 'الأذان المختار' : 'Selected Voice';
    return lang === 'ar' ? matched.labelAr : matched.labelEn;
  }, [lang, soundModeTick]);

  const handleToggleOsNotifications = async () => {
    setNotifFeedback(null);
    if (osNotifEnabled) {
      setOsPrayerBoardEnabled(false);
      setOsNotifEnabled(false);
      await clearPrayerBoardNotification();
      void syncPrayerNotificationsSchedule(lang);
      return;
    }
    const res = await enableOsPrayerBoard(lang);
    if (res.ok) {
      setOsNotifEnabled(true);
    } else {
      setNotifFeedback(
        lang === 'ar'
          ? 'اسمح بإذن الإشعارات من إعدادات الجهاز ليظهر شريط الصلاة في لوحة الإشعارات.'
          : 'Allow notification permissions in device settings to show prayer times in your notification shade.'
      );
    }
  };

  return (
    <div className="relative isolate space-y-5 pb-4">
      {/* Page Header & 5-Tab Crystal Segmented Navigation */}
      <div className="flex flex-col gap-3.5 px-1">
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold text-[#6C1530] dark:text-[#FFB2BF] leading-tight">
              {lang === 'ar' ? 'العبادات ومواقيت الصلاة' : 'Worship, Prayer & Adhkar'}
            </h1>
            <p className="text-xs font-medium text-[#554245] dark:text-[#DBC0C3] truncate">
              {hijriDate
                ? `${hijriDate} · ${lang === 'ar' ? location.labelAr : location.labelEn}`
                : lang === 'ar'
                ? 'أوقات الصلاة والأذكار والمسبحة والقبلة في مكان واحد'
                : 'Prayer schedule, adhkar, tasbih & qibla'}
            </p>
          </div>
          <span className="w-11 h-11 rounded-2xl bg-white/85 dark:bg-[#1C1B1C]/88 border border-[#DBC0C3]/60 dark:border-white/12 shadow-[0_12px_26px_-10px_rgba(108,21,48,0.16)] flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5 text-[#6C1530] dark:text-[#FFB2BF]" />
          </span>
        </div>

        <nav
          aria-label={lang === 'ar' ? 'أقسام العبادات' : 'Worship Sections'}
          className="flex items-center gap-1.5 overflow-x-auto sm:grid sm:grid-cols-5 p-1.5 rounded-full bg-white/85 dark:bg-[#1C1B1C]/88 backdrop-blur-xl border border-[#DBC0C3]/60 dark:border-white/12 shadow-[0_12px_30px_-10px_rgba(108,21,48,0.1)]"
        >
          {(
            [
              { id: 'prayer', targetKey: 'prayerTimes', label: lang === 'ar' ? 'الصلاة' : 'Prayer' },
              { id: 'adhkar', targetKey: 'adhkar', label: lang === 'ar' ? 'الأذكار' : 'Adhkar' },
              { id: 'tasbih', targetKey: 'tasbih', label: lang === 'ar' ? 'المسبحة' : 'Tasbih' },
              { id: 'qibla', targetKey: 'qibla', label: lang === 'ar' ? 'القبلة' : 'Qibla' },
              { id: 'knowledge', targetKey: 'tafsir', label: lang === 'ar' ? 'الموسوعة' : 'Library' },
            ] as const
          ).map((tab) => {
            const active = activeSection === tab.id;
            const slot = resolveAppIconSlot(navIcons, customIcons, tab.targetKey, '');
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSection(tab.id)}
                className={`min-h-[44px] px-3.5 sm:px-2 py-2 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 transition-all whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] shadow-[0_8px_18px_-6px_rgba(108,21,48,0.38)]'
                    : 'text-[#554245] dark:text-[#DBC0C3] hover:bg-[#F8DCDF]/45 dark:hover:bg-white/6'
                }`}
              >
                {tab.id === 'knowledge' ? (
                  <BookOpen className="w-4 h-4 shrink-0" />
                ) : (
                  !slot.hidden && (
                    <CrystalSlotIcon
                      iconKey={tab.id === 'prayer' ? 'worship' : tab.targetKey}
                      filled={active}
                      className="text-[17px]"
                    />
                  )
                )}
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* 1. Prayer Times Tab (Elevated 3-Card Crystal Experience) */}
      {activeSection === 'prayer' && (
        <div className="space-y-5">
          {/* Card 1: Location Bar + Next Prayer Crystal Hero + Interactive 6-Prayer Strip */}
          <section className="rounded-[28px] bg-white/90 dark:bg-[#1C1B1C]/90 backdrop-blur-xl border border-[#DBC0C3]/55 dark:border-white/12 shadow-[0_20px_50px_-14px_rgba(108,21,48,0.12)] dark:shadow-[0_20px_50px_-14px_rgba(0,0,0,0.5)] p-4 sm:p-6 space-y-4">
            {/* Location & Method Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-[#6C1530] dark:text-[#FFB2BF] tabular-nums min-w-0">
                <MapPin className="w-4 h-4 shrink-0" />
                <span className="truncate">{lang === 'ar' ? location.labelAr : location.labelEn}</span>
                {location.source === 'gps' && typeof location.accuracyMeters === 'number' && (
                  <span className="text-[#554245] dark:text-[#DBC0C3] font-medium">
                    · {lang === 'ar' ? `GPS ±${formatNumber(location.accuracyMeters, lang)} م` : `GPS ±${location.accuracyMeters}m`}
                  </span>
                )}
                {location.source === 'auto_ip' && (
                  <span className="text-[#554245] dark:text-[#DBC0C3] font-medium">
                    · {lang === 'ar' ? 'تحديد تلقائي' : 'Auto-detected'}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={
                    location.source === 'preset'
                      ? CITY_PRESETS.find(
                          (c) => Math.abs(c.lat - location.lat) < 0.01 && Math.abs(c.lng - location.lng) < 0.01
                        )?.id || 'custom'
                      : 'custom'
                  }
                  aria-label={lang === 'ar' ? 'اختيار المدينة' : 'Select city'}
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
                  className="min-h-[42px] max-w-[200px] px-3.5 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/65 dark:border-white/12 text-xs font-semibold text-[#1C1B1C] dark:text-[#E6E1E2]"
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
                  className={`min-h-[42px] min-w-[42px] rounded-full border flex items-center justify-center transition-colors ${
                    searchOpen
                      ? 'bg-[#F8DCDF] dark:bg-[#8A2D46]/55 border-[#6C1530]/40 dark:border-[#FFB2BF]/40 text-[#6C1530] dark:text-[#FFB2BF]'
                      : 'bg-[#F7F2F3] dark:bg-[#201F20] border-[#DBC0C3]/65 dark:border-white/12 text-[#6C1530] dark:text-[#FFB2BF] hover:bg-[#F8DCDF]/60 dark:hover:bg-white/10'
                  }`}
                >
                  <Search className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  disabled={locating}
                  onClick={() => void requestLocation()}
                  className="min-h-[42px] px-4 rounded-full bg-[#276866] dark:bg-[#93D2CF] text-white dark:text-[#003736] text-xs font-bold flex items-center gap-1.5 hover:opacity-90 disabled:opacity-65 transition-all whitespace-nowrap"
                >
                  {locating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <MapPin className="w-3.5 h-3.5" />}
                  <span>{locating ? '...' : lang === 'ar' ? 'تحديث الموقع' : 'GPS'}</span>
                </button>
              </div>
            </div>

            {searchOpen && (
              <div className="rounded-2xl bg-[#F7F2F3]/95 dark:bg-[#201F20]/95 border border-[#DBC0C3]/55 dark:border-white/10 p-3.5 space-y-3">
                <form onSubmit={handleSearchPlace} className="flex gap-2">
                  <input
                    type="text"
                    value={placeQuery}
                    onChange={(e) => setPlaceQuery(e.target.value)}
                    placeholder={lang === 'ar' ? 'ابحث باسم المدينة أو الحي...' : 'Search city or neighborhood...'}
                    className="flex-1 min-h-[44px] px-4 rounded-full bg-white/95 dark:bg-[#141314] border border-[#DBC0C3]/65 dark:border-white/14 text-xs text-[#1C1B1C] dark:text-[#E6E1E2] focus:outline-none focus:border-[#6C1530] dark:focus:border-[#FFB2BF]"
                  />
                  <button
                    type="submit"
                    disabled={searchingPlace}
                    className="min-h-[44px] px-5 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] text-xs font-bold disabled:opacity-60 whitespace-nowrap"
                  >
                    {searchingPlace ? '...' : lang === 'ar' ? 'بحث' : 'Search'}
                  </button>
                </form>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-[#554245] dark:text-[#DBC0C3] font-medium">
                    {lang === 'ar' ? 'طريقة الحساب الفلكي:' : 'Calculation Method:'}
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
                    className="min-h-[38px] px-3.5 rounded-full bg-white/95 dark:bg-[#141314] border border-[#DBC0C3]/65 dark:border-white/14 text-xs font-semibold text-[#1C1B1C] dark:text-[#E6E1E2]"
                  >
                    {(Object.keys(CALCULATION_METHOD_LABELS) as PrayerMethodKey[]).map((key) => (
                      <option key={key} value={key}>
                        {lang === 'ar' ? CALCULATION_METHOD_LABELS[key].ar : CALCULATION_METHOD_LABELS[key].en}
                      </option>
                    ))}
                  </select>
                </div>

                {placeResults.length > 0 && (
                  <div className="divide-y divide-[#DBC0C3]/40 dark:divide-white/10 max-h-44 overflow-y-auto">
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
                        className="w-full py-2.5 px-2.5 text-start text-xs hover:bg-[#F8DCDF]/45 dark:hover:bg-white/10 rounded-xl flex items-center justify-between gap-2"
                      >
                        <span className="font-semibold text-[#1C1B1C] dark:text-[#E6E1E2] truncate">
                          {lang === 'ar' ? place.labelAr : place.labelEn}
                        </span>
                        <span className="text-[11px] font-mono text-[#554245] dark:text-[#DBC0C3] tabular-nums shrink-0">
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
                className="rounded-2xl bg-[#FFDAD6]/80 dark:bg-[#93000A]/35 border border-[#BA1A1A]/30 px-4 py-3 text-xs text-[#93000A] dark:text-[#FFDAD6] flex flex-wrap items-center justify-between gap-2"
              >
                <span>{locationError}</span>
                <button
                  type="button"
                  disabled={locating}
                  onClick={() => void requestLocation()}
                  className="min-h-[36px] px-4 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] text-xs font-bold disabled:opacity-60 whitespace-nowrap"
                >
                  {lang === 'ar' ? 'إعادة المحاولة' : 'Retry'}
                </button>
              </div>
            )}

            {/* Burgundy Crystal Hero Banner */}
            <div className="hero-emerald-surface rounded-[24px] text-white p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-[#FFA8B9]">
                      {inspectedPrayerRow
                        ? lang === 'ar'
                          ? 'عرض وقت الصلاة المختارة'
                          : 'Selected Prayer Time'
                        : schedule.activePrayerNowName
                        ? lang === 'ar'
                          ? 'وقت الصلاة الآن'
                          : 'Prayer Time Now'
                        : copy.nextPrayer}
                    </span>
                    {inspectedPrayerRow && (
                      <button
                        type="button"
                        onClick={() => setInspectedPrayerKey(null)}
                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/15 hover:bg-white/25 text-[11px] font-bold text-white transition-colors"
                      >
                        <X className="w-3 h-3" />
                        <span>{lang === 'ar' ? 'العودة للصلاة القادمة' : 'Live Next'}</span>
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-baseline gap-3">
                    <h2 className="font-quran text-3xl sm:text-4xl font-bold leading-tight text-white">
                      {heroPrayerLabel}
                    </h2>
                    <span className="font-mono text-lg sm:text-xl font-bold text-[#AEEEEB] tabular-nums">
                      {heroPrayerTimeLabel}
                    </span>
                  </div>
                </div>

                {/* Live Countdown & Circular Lock / Bell Quick Triggers */}
                <div className="flex items-center gap-2.5 ms-auto">
                  <div className="text-end me-1">
                    <p className="text-[11px] text-[#FFA8B9] font-medium">
                      {lang === 'ar' ? 'المتبقي' : 'Remaining'}
                    </p>
                    <p className="font-mono text-xl sm:text-2xl font-bold tabular-nums text-white leading-tight">
                      {heroCountdownText}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setLockPreviewTab('lockscreen');
                      setLockPreviewOpen(true);
                    }}
                    aria-label={lang === 'ar' ? 'معاينة شاشة القفل' : 'Lock Screen Preview'}
                    title={lang === 'ar' ? 'معاينة شاشة القفل' : 'Lock Screen Preview'}
                    className="min-h-[44px] min-w-[44px] rounded-full bg-white/16 hover:bg-white/25 border border-white/25 text-white flex items-center justify-center transition-colors shrink-0"
                  >
                    <Lock className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleToggleOsNotifications()}
                    aria-label={
                      osNotifEnabled
                        ? lang === 'ar'
                          ? 'إيقاف تنبيه شريط الإشعارات'
                          : 'Turn off prayer shade alerts'
                        : lang === 'ar'
                        ? 'تفعيل تنبيه شريط الإشعارات'
                        : 'Enable prayer shade alerts'
                    }
                    title={
                      osNotifEnabled
                        ? lang === 'ar'
                          ? 'بطاقة الإشعارات مفعلة'
                          : 'Notification board active'
                        : lang === 'ar'
                        ? 'تفعيل بطاقة الإشعارات'
                        : 'Enable notification board'
                    }
                    className={`min-h-[44px] min-w-[44px] rounded-full border flex items-center justify-center transition-colors shrink-0 ${
                      osNotifEnabled
                        ? 'bg-[#AEEEEB] border-[#AEEEEB] text-[#003736]'
                        : 'bg-white/16 hover:bg-white/25 border-white/25 text-white'
                    }`}
                  >
                    {osNotifEnabled ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Hero Bottom Quick Actions */}
              <div className="pt-3.5 border-t border-white/18 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    setNotifFeedback(null);
                    if (audioPlaying) {
                      stopPrayerAlertSound('manual');
                      return;
                    }
                    const res = await testPrayerNotificationSound(lang);
                    if (res.osNotified) setOsNotifEnabled(true);
                  }}
                  className={`min-h-[42px] px-4 rounded-full text-xs font-bold flex items-center gap-1.5 transition-all whitespace-nowrap ${
                    audioPlaying
                      ? 'bg-[#FFDAD6] text-[#93000A]'
                      : 'bg-white text-[#6C1530] hover:bg-[#F8DCDF]'
                  }`}
                >
                  {audioPlaying ? <Square className="w-3.5 h-3.5 fill-current" /> : <Volume2 className="w-4 h-4" />}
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
                  onClick={() => void handleToggleOsNotifications()}
                  className={`min-h-[42px] px-4 rounded-full border text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                    osNotifEnabled
                      ? 'bg-[#AEEEEB] border-[#AEEEEB] text-[#003736]'
                      : 'bg-white/14 border-white/25 text-white hover:bg-white/22'
                  }`}
                >
                  {osNotifEnabled ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
                  <span>
                    {osNotifEnabled
                      ? lang === 'ar'
                        ? 'مثبّت بالإشعارات'
                        : 'Pinned in Notifications'
                      : lang === 'ar'
                      ? 'تثبيت بالإشعارات'
                      : 'Pin in Notifications'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setLockPreviewTab('lockscreen');
                    setLockPreviewOpen(true);
                  }}
                  className="min-h-[42px] px-4 rounded-full bg-white/12 border border-white/20 text-white hover:bg-white/20 text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>{lang === 'ar' ? 'معاينة شاشة القفل' : 'Lock Screen Preview'}</span>
                </button>
              </div>
            </div>

            {notifFeedback && (
              <div className="rounded-2xl bg-[#FFDAD6]/80 dark:bg-[#93000A]/35 border border-[#BA1A1A]/30 px-4 py-2.5 text-xs text-[#93000A] dark:text-[#FFDAD6]">
                {notifFeedback}
              </div>
            )}

            {remotePrayerCfg?.enabled &&
              remotePrayerCfg.announcementEnabled &&
              (remotePrayerCfg.announcementAr.trim() || remotePrayerCfg.announcementEn.trim()) && (
                <div className="rounded-2xl border border-[#276866]/25 dark:border-[#93D2CF]/30 bg-[#AEEEEB]/30 dark:bg-[#00504E]/35 px-4 py-3 flex items-start gap-2.5 text-xs">
                  <Sparkles className="w-4 h-4 text-[#276866] dark:text-[#93D2CF] shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <p className="font-bold text-[#276866] dark:text-[#93D2CF]">
                      {lang === 'ar' ? 'توجيه وتنبيه الصلاة' : 'Prayer Readiness Notice'}
                    </p>
                    <p className="text-[#1C1B1C] dark:text-[#E6E1E2] leading-relaxed">
                      {lang === 'ar'
                        ? remotePrayerCfg.announcementAr.trim() || remotePrayerCfg.announcementEn.trim()
                        : remotePrayerCfg.announcementEn.trim() || remotePrayerCfg.announcementAr.trim()}
                    </p>
                  </div>
                </div>
              )}

            {/* Interactive 6-Slot Prayer Times Strip */}
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
              {prayerRows.map((p) => {
                const isNext = schedule.nextPrayerName === p.key;
                const isInspected = inspectedPrayerKey === p.key;
                return (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() =>
                      setInspectedPrayerKey((prev) => (prev === p.key ? null : (p.key as typeof inspectedPrayerKey)))
                    }
                    aria-pressed={isInspected}
                    className={`min-h-[76px] rounded-2xl px-2.5 py-3 text-center transition-all border flex flex-col items-center justify-center gap-1 ${
                      isInspected
                        ? 'bg-[#6C1530] dark:bg-[#8A2D46] border-[#6C1530] dark:border-[#FFB2BF] text-white shadow-sm'
                        : isNext
                        ? 'bg-[#F8DCDF]/85 dark:bg-[#8A2D46]/45 border-[#6C1530]/35 dark:border-[#FFB2BF]/40 text-[#6C1530] dark:text-[#FFB2BF] shadow-xs'
                        : 'bg-[#F7F2F3]/90 dark:bg-[#201F20]/90 border-[#DBC0C3]/45 dark:border-white/10 text-[#1C1B1C] dark:text-[#E6E1E2] hover:border-[#6C1530]/40 dark:hover:border-[#FFB2BF]/35'
                    }`}
                  >
                    <p
                      className={`text-xs font-bold flex items-center justify-center gap-1 ${
                        isInspected
                          ? 'text-[#FFD8DF]'
                          : isNext
                          ? 'text-[#6C1530] dark:text-[#FFB2BF]'
                          : 'text-[#554245] dark:text-[#DBC0C3]'
                      }`}
                    >
                      <span>{p.label}</span>
                      {isNext && !isInspected && (
                        <span
                          className="w-1.5 h-1.5 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] shrink-0"
                          aria-hidden="true"
                        />
                      )}
                    </p>
                    <p className="font-mono text-sm sm:text-base font-bold tabular-nums">
                      {formatTime(p.time)}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Cards 2 & 3 Balanced Desktop 2-Column Split */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
            {/* Card 2: Adhan Voice Selector & Live Audio Preview */}
            <section className="rounded-[28px] bg-white/90 dark:bg-[#1C1B1C]/90 backdrop-blur-xl border border-[#DBC0C3]/55 dark:border-white/12 shadow-[0_20px_50px_-14px_rgba(108,21,48,0.12)] dark:shadow-[0_20px_50px_-14px_rgba(0,0,0,0.5)] p-5 sm:p-6 flex flex-col justify-between gap-4">
              <AthanSoundManager lang={lang} showFlipToggle={false} />

              <div className="pt-3.5 border-t border-[#DBC0C3]/40 dark:border-white/10 flex flex-wrap items-center justify-between gap-2.5">
                <span className="text-xs font-semibold text-[#554245] dark:text-[#DBC0C3]">
                  {lang === 'ar' ? `صوت الأذان النشط: ${selectedAdhanLabel}` : `Active Voice: ${selectedAdhanLabel}`}
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    setNotifFeedback(null);
                    if (audioPlaying) {
                      stopPrayerAlertSound('manual');
                      return;
                    }
                    const res = await testPrayerNotificationSound(lang);
                    if (res.osNotified) setOsNotifEnabled(true);
                  }}
                  className={`min-h-[40px] px-4 rounded-full text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                    audioPlaying
                      ? 'bg-[#BA1A1A] text-white dark:bg-[#FFB4AB] dark:text-[#690005]'
                      : 'bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] hover:opacity-90'
                  }`}
                >
                  {audioPlaying ? (
                    <Square className="w-3.5 h-3.5 fill-current" />
                  ) : (
                    <Volume2 className="w-4 h-4" />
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
            </section>

            {/* Card 3: Smart Flip Silence, Background Keep-Alive, Pre-Prayer Readiness & Overlay */}
            <section className="rounded-[28px] bg-white/90 dark:bg-[#1C1B1C]/90 backdrop-blur-xl border border-[#DBC0C3]/55 dark:border-white/12 shadow-[0_20px_50px_-14px_rgba(108,21,48,0.12)] dark:shadow-[0_20px_50px_-14px_rgba(0,0,0,0.5)] p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-11 h-11 rounded-2xl bg-[#AEEEEB]/75 dark:bg-[#00504E]/60 text-[#2E6E6C] dark:text-[#93D2CF] flex items-center justify-center shrink-0">
                    {prepReminderOn ? <Bell className="w-5 h-5" /> : <BellOff className="w-5 h-5" />}
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-sm sm:text-base font-bold text-[#1C1B1C] dark:text-[#E6E1E2] truncate">
                      {lang === 'ar' ? 'تنبيهات الأذان الذكية والاستعداد' : 'Smart Silence & Readiness'}
                    </h2>
                    <p className="text-xs font-medium text-[#554245] dark:text-[#DBC0C3] truncate tabular-nums">
                      {lang === 'ar'
                        ? `مجدول بالخلفية (${formatNumber(bgInfo.scheduledCount, lang)})`
                        : `Scheduled in background (${bgInfo.scheduledCount})`}
                    </p>
                  </div>
                </div>
              </div>

              {/* Flip-to-Silence Control Row */}
              <div className="rounded-2xl bg-[#F7F2F3]/95 dark:bg-[#201F20]/95 border border-[#DBC0C3]/50 dark:border-white/10 p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <span className="w-10 h-10 rounded-xl bg-[#F8DCDF]/80 dark:bg-[#8A2D46]/45 text-[#6C1530] dark:text-[#FFB2BF] flex items-center justify-center shrink-0">
                    <Smartphone className="w-5 h-5" />
                  </span>
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-xs sm:text-sm font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                      {lang === 'ar' ? 'إيقاف الأذان عند قلب الهاتف' : 'Flip-to-Silence Adhan'}
                    </p>
                    <p className="text-[11px] text-[#554245] dark:text-[#DBC0C3] leading-relaxed">
                      {lang === 'ar'
                        ? 'إيقاف صوت الأذان تلقائياً بمجرد قلب الهاتف على وجهه.'
                        : 'Automatically silence Adhan audio when phone is placed face-down.'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={flipEnabled}
                  onClick={() => {
                    const next = !flipEnabled;
                    setFlipToSilenceEnabled(next);
                    setFlipEnabledState(next);
                  }}
                  className={`min-h-[42px] px-4 rounded-full text-xs font-bold transition-colors border whitespace-nowrap shrink-0 ${
                    flipEnabled
                      ? 'bg-[#276866] dark:bg-[#93D2CF] border-[#276866] dark:border-[#93D2CF] text-white dark:text-[#003736]'
                      : 'bg-white dark:bg-[#141314] border-[#DBC0C3]/75 dark:border-white/14 text-[#554245] dark:text-[#DBC0C3]'
                  }`}
                >
                  {flipEnabled ? (lang === 'ar' ? 'مفعّل' : 'Enabled') : lang === 'ar' ? 'معطّل' : 'Off'}
                </button>
              </div>

              {/* Background Keep-Alive Control Row */}
              <div className="rounded-2xl bg-[#F7F2F3]/95 dark:bg-[#201F20]/95 border border-[#DBC0C3]/50 dark:border-white/10 p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5 min-w-0 flex-1">
                  <p className="text-xs font-bold text-[#276866] dark:text-[#93D2CF] tabular-nums">
                    {bgInfo.isNative
                      ? lang === 'ar'
                        ? `منبّه أندرويد التلقائي نشط (${formatNumber(bgInfo.scheduledCount, lang)} مواعيد)`
                        : `Native Android Alarms Active (${bgInfo.scheduledCount} scheduled)`
                      : lang === 'ar'
                      ? `البقاء نشطاً بالخلفية (${formatNumber(bgInfo.scheduledCount, lang)} مجدول)`
                      : `Background Keep-Alive (${bgInfo.scheduledCount} scheduled)`}
                  </p>
                  <p className="text-[11px] text-[#554245] dark:text-[#DBC0C3] leading-relaxed">
                    {bgInfo.isNative
                      ? lang === 'ar'
                        ? 'يعمل الأذان والتنبيه في الموعد بدقة حتى عند إغلاق التطبيق.'
                        : 'Alarms and Adhan run offline with zero missed prayers.'
                      : lang === 'ar'
                      ? 'يحافظ على تشغيل الأذان الصوتي بدقة أثناء قفل الشاشة.'
                      : 'Keeps scheduled audio alerts reliable while your screen is locked.'}
                  </p>
                </div>

                {!bgInfo.isNative && (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={keepAliveOn}
                    onClick={async () => {
                      const next = !keepAliveOn;
                      const active = await setBackgroundKeepAliveEnabled(next, lang);
                      setKeepAliveOn(active);
                      void syncPrayerNotificationsSchedule(lang);
                    }}
                    className={`min-h-[42px] px-4 rounded-full text-xs font-bold transition-colors border whitespace-nowrap shrink-0 ${
                      keepAliveOn
                        ? 'bg-[#6C1530] dark:bg-[#FFB2BF] border-[#6C1530] dark:border-[#FFB2BF] text-white dark:text-[#620C29]'
                        : 'bg-white dark:bg-[#141314] border-[#DBC0C3]/75 dark:border-white/14 text-[#6C1530] dark:text-[#FFB2BF]'
                    }`}
                  >
                    {keepAliveOn
                      ? lang === 'ar'
                        ? 'مفعّل بالخلفية'
                        : 'Keep-Alive On'
                      : lang === 'ar'
                      ? 'تفعيل البقاء نشطاً'
                      : 'Enable Keep-Alive'}
                  </button>
                )}
              </div>

              {/* Pre-Prayer Readiness Alerts Row */}
              <div className="rounded-2xl bg-[#F7F2F3]/95 dark:bg-[#201F20]/95 border border-[#DBC0C3]/50 dark:border-white/10 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="space-y-0.5 min-w-0 flex-1">
                    <p className="text-xs font-bold text-[#6C1530] dark:text-[#FFB2BF] tabular-nums">
                      {lang === 'ar'
                        ? `تذكير الاستعداد للصلاة (${formatNumber(firstPrepOffset, lang)} و${formatNumber(secondPrepOffset, lang)} د)`
                        : `Pre-Prayer Readiness (${firstPrepOffset} & ${secondPrepOffset}m)`}
                    </p>
                    <p className="text-[11px] text-[#554245] dark:text-[#DBC0C3] leading-relaxed">
                      {lang === 'ar'
                        ? 'تنبيه «تجهزوا للصلاة» قبل دخول الوقت مع الدعاء المأثور.'
                        : 'Reminds you ahead of prayer time with spoken prompt and dua.'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const next = !prepVoiceOn;
                        setPrePrayerVoiceEnabled(next);
                        setPrepVoiceOn(next);
                        void syncPrayerNotificationsSchedule(lang);
                      }}
                      className={`min-h-[38px] px-3 rounded-full text-[11px] font-bold border transition-colors whitespace-nowrap ${
                        prepVoiceOn
                          ? 'bg-[#AEEEEB]/75 dark:bg-[#00504E]/75 border-[#276866]/35 dark:border-[#93D2CF]/40 text-[#2E6E6C] dark:text-[#93D2CF]'
                          : 'bg-white dark:bg-[#141314] border-[#DBC0C3]/65 dark:border-white/12 text-[#554245] dark:text-[#DBC0C3]'
                      }`}
                    >
                      {prepVoiceOn
                        ? lang === 'ar'
                          ? 'صوت بشري ✓'
                          : 'Voice ✓'
                        : lang === 'ar'
                        ? 'بلا صوت'
                        : 'Voice Off'}
                    </button>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={prepReminderOn}
                      onClick={() => {
                        const next = !prepReminderOn;
                        setPrePrayerReminderEnabled(next);
                        setPrepReminderOn(next);
                        void syncPrayerNotificationsSchedule(lang);
                      }}
                      className={`min-h-[38px] px-3.5 rounded-full text-xs font-bold border transition-colors whitespace-nowrap ${
                        prepReminderOn
                          ? 'bg-[#6C1530] dark:bg-[#FFB2BF] border-[#6C1530] dark:border-[#FFB2BF] text-white dark:text-[#620C29]'
                          : 'bg-white dark:bg-[#141314] border-[#DBC0C3]/65 dark:border-white/12 text-[#554245] dark:text-[#DBC0C3]'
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
                      const detail = await testPrePrayerReminder(lang, firstPrepOffset);
                      setPrepPreview(detail);
                    }}
                    className="min-h-[38px] px-3.5 rounded-full border border-[#DBC0C3]/70 dark:border-white/15 bg-white dark:bg-[#141314] text-[11px] font-bold text-[#6C1530] dark:text-[#FFB2BF] hover:border-[#6C1530] transition-colors whitespace-nowrap"
                  >
                    {lang === 'ar'
                      ? `تجربة ${formatNumber(firstPrepOffset, lang)} د`
                      : `Preview ${firstPrepOffset}m`}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const detail = await testPrePrayerReminder(lang, secondPrepOffset);
                      setPrepPreview(detail);
                    }}
                    className="min-h-[38px] px-3.5 rounded-full border border-[#DBC0C3]/70 dark:border-white/15 bg-white dark:bg-[#141314] text-[11px] font-bold text-[#6C1530] dark:text-[#FFB2BF] hover:border-[#6C1530] transition-colors whitespace-nowrap"
                  >
                    {lang === 'ar'
                      ? `تجربة ${formatNumber(secondPrepOffset, lang)} د`
                      : `Preview ${secondPrepOffset}m`}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void playPrePrayerVoiceAlert(
                        lang,
                        undefined,
                        undefined,
                        activePrepPreview?.prayerKey || schedule.nextPrayerName,
                        undefined,
                        schedule.nextPrayerTime
                      )
                    }
                    className="min-h-[38px] px-3.5 rounded-full bg-[#AEEEEB]/75 dark:bg-[#00504E]/65 border border-[#276866]/25 dark:border-[#93D2CF]/30 text-[11px] font-bold text-[#2E6E6C] dark:text-[#93D2CF] inline-flex items-center gap-1.5 hover:opacity-90 transition-all whitespace-nowrap"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>{lang === 'ar' ? 'تجهزوا للصلاة' : 'Hear Prompt'}</span>
                  </button>
                </div>

                {activePrepPreview && (
                  <div className="rounded-xl border border-[#276866]/25 dark:border-[#93D2CF]/30 bg-white dark:bg-[#141314] px-3.5 py-2.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-[#6C1530] dark:text-[#FFB2BF]">
                        {activePrepPreview.headline}
                      </p>
                      {prepPreview && (
                        <button
                          type="button"
                          onClick={() => setPrepPreview(null)}
                          className="text-[11px] font-semibold text-[#554245] dark:text-[#DBC0C3] hover:text-[#6C1530]"
                        >
                          {lang === 'ar' ? 'إخفاء' : 'Hide'}
                        </button>
                      )}
                    </div>
                    <p className="text-xs font-semibold text-[#1C1B1C] dark:text-[#E6E1E2] leading-relaxed">
                      {lang === 'ar' ? `الدعاء: «${activePrepPreview.dua}»` : `Dua: "${activePrepPreview.dua}"`}
                    </p>
                  </div>
                )}
              </div>

              {/* Android Overlay & Full-Screen Preview Bar */}
              <div className="rounded-2xl bg-[#F7F2F3]/95 dark:bg-[#201F20]/95 border border-[#DBC0C3]/50 dark:border-white/10 p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-0.5 min-w-0 flex-1">
                    <p className="text-xs font-bold text-[#6C1530] dark:text-[#FFB2BF] flex items-center gap-1.5">
                      <Layers className="w-4 h-4 shrink-0" />
                      <span>
                        {lang === 'ar'
                          ? 'شاشة الأذان الكاملة فوق التطبيقات'
                          : 'Full-Screen Adhan Overlay'}
                      </span>
                    </p>
                    <p className="text-[11px] text-[#554245] dark:text-[#DBC0C3]">
                      {overlayPerm.supported
                        ? lang === 'ar'
                          ? 'تفتح نافذة أذان كاملة فوق التطبيقات وشاشة القفل عند دخول الوقت.'
                          : 'Displays a full-screen Adhan card over apps and lockscreen.'
                        : lang === 'ar'
                        ? 'عاين تصميم بطاقة شاشة القفل وشاشة الأذان الكاملة لتطبيق نور.'
                        : 'Preview the Lock-Screen card and Full-Screen Adhan overlay.'}
                    </p>
                  </div>

                  {overlayPerm.supported && (
                    <button
                      type="button"
                      role="switch"
                      aria-checked={overlayOn}
                      onClick={() => {
                        const next = !overlayOn;
                        setAdhanOverlayEnabled(next);
                        setOverlayOn(next);
                        void syncPrayerNotificationsSchedule(lang);
                      }}
                      className={`min-h-[38px] px-3.5 rounded-full text-xs font-bold border transition-colors whitespace-nowrap ${
                        overlayOn
                          ? 'bg-[#6C1530] dark:bg-[#FFB2BF] border-[#6C1530] dark:border-[#FFB2BF] text-white dark:text-[#620C29]'
                          : 'bg-white dark:bg-[#141314] border-[#DBC0C3]/65 dark:border-white/12 text-[#554245] dark:text-[#DBC0C3]'
                      }`}
                    >
                      {overlayOn ? (lang === 'ar' ? 'مفعّل' : 'Enabled') : lang === 'ar' ? 'متوقف' : 'Paused'}
                    </button>
                  )}
                </div>

                {overlayPerm.supported && overlayOn && (!overlayPerm.granted || !overlayPerm.canUseFullScreenIntent) && (
                  <div className="rounded-xl border border-[#BA1A1A]/30 bg-[#FFDAD6]/75 dark:bg-[#93000A]/35 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#93000A] dark:text-[#FFDAD6]">
                    <span>
                      {!overlayPerm.granted
                        ? lang === 'ar'
                          ? 'يرجى منح إذن «الظهور فوق التطبيقات الأخرى» ليظهر الأذان تلقائياً.'
                          : 'Grant "Display over other apps" permission for automatic Adhan overlay.'
                        : lang === 'ar'
                        ? 'يرجى تفعيل إذن «إشعارات ملء الشاشة» لظهور الأذان على شاشة القفل.'
                        : 'Enable "Full-screen intents" permission for lockscreen Adhan display.'}
                    </span>
                    <button
                      type="button"
                      onClick={() => void requestNativeAdhanOverlayAccess()}
                      className="min-h-[34px] px-3 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] font-bold whitespace-nowrap"
                    >
                      {lang === 'ar' ? 'تفعيل الإذن' : 'Grant Permission'}
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  {overlayPerm.supported && (
                    <button
                      type="button"
                      onClick={() => void testNativeAdhanOverlayScreen(lang)}
                      className="min-h-[38px] px-3.5 rounded-full bg-[#AEEEEB]/75 dark:bg-[#00504E]/65 border border-[#276866]/25 dark:border-[#93D2CF]/30 text-[11px] font-bold text-[#2E6E6C] dark:text-[#93D2CF] hover:opacity-90 transition-all inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Layers className="w-3.5 h-3.5" />
                      <span>{lang === 'ar' ? 'تجربة شاشة الأذان' : 'Test Adhan Overlay'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setLockPreviewTab('overlay');
                      setLockPreviewOpen(true);
                    }}
                    className="min-h-[38px] px-4 rounded-full bg-white dark:bg-[#141314] border border-[#DBC0C3]/75 dark:border-white/14 text-[11px] font-bold text-[#6C1530] dark:text-[#FFB2BF] inline-flex items-center gap-1.5 hover:border-[#6C1530] transition-colors whitespace-nowrap"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>{lang === 'ar' ? 'معاينة شاشة الأذان والقفل' : 'Preview Overlay & Lock'}</span>
                  </button>

                  {overlayPerm.supported && overlayPerm.granted && overlayPerm.canUseFullScreenIntent && (
                    <span className="text-[11px] font-semibold text-[#276866] dark:text-[#93D2CF]">
                      {lang === 'ar' ? '✓ الإذن مفعّل' : '✓ Permission active'}
                    </span>
                  )}
                </div>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* 3. Circular 3D Bead Ring Tasbih Tab */}
      {activeSection === 'tasbih' && (
        <CircularTasbih
          lang={lang}
          cycleCount={resolvedCycleCount}
          totalCount={tasbihState.count}
          goal={tasbihState.goal}
          phraseIdx={tasbihState.phraseIdx}
          onAdvanceBead={handleTasbihAdvance}
          onResetCycle={() => setTasbihState((prev) => ({ ...prev, cycleCount: 0 }))}
          onResetTotal={() => setTasbihState((prev) => ({ ...prev, count: 0, cycleCount: 0 }))}
          onChangeGoal={(goal) =>
            setTasbihState((prev) => ({
              ...prev,
              goal,
              cycleCount:
                (typeof prev.cycleCount === 'number' ? prev.cycleCount : prev.count % prev.goal) > goal
                  ? 0
                  : typeof prev.cycleCount === 'number'
                  ? prev.cycleCount
                  : prev.count % prev.goal,
            }))
          }
          onSelectPhrase={(phraseIdx) => setTasbihState((prev) => ({ ...prev, phraseIdx }))}
        />
      )}

      {/* 2. Expanded Daily Adhkar & Hisn al-Muslim Tab (34 Categories · 9 Languages · Saved Offline) */}
      {activeSection === 'adhkar' && (
        <section
          id="adhkar-section"
          className="rounded-[28px] bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.12)] dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.5)] p-5 sm:p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                {activeCategoryMeta
                  ? lang === 'ar'
                    ? activeCategoryMeta.nameAr
                    : activeCategoryMeta.nameEn
                  : copy.adhkar}
              </h2>
              <p className="text-xs text-[#554245] dark:text-[#DBC0C3] tabular-nums">
                {activeCategoryMeta
                  ? `${lang === 'ar' ? activeCategoryMeta.descriptionAr : activeCategoryMeta.descriptionEn} · `
                  : ''}
                {lang === 'ar'
                  ? `أُنجز ${formatNumber(completedAdhkarCount, lang)} من ${formatNumber(visibleAdhkar.length, lang)}`
                  : `Completed ${completedAdhkarCount} of ${visibleAdhkar.length}`}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={adhkarLang}
                aria-label={lang === 'ar' ? 'لغة الترجمة للأذكار' : 'Adhkar translation language'}
                onChange={(e) => setAdhkarLang(e.target.value as RifqAdhkarLangCode)}
                className="min-h-[40px] px-3 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/60 dark:border-white/12 text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2]"
              >
                {ADHKAR_LANGUAGE_OPTIONS.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {lang === 'ar' ? opt.labelAr : opt.labelEn}
                  </option>
                ))}
              </select>

              <button
                type="button"
                aria-label="Reset counters"
                onClick={() => setCounts({})}
                className="w-10 h-10 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/60 dark:border-white/12 flex items-center justify-center text-[#554245] dark:text-[#DBC0C3] hover:text-[#6C1530] dark:hover:text-[#FFB2BF]"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Search & Kind Groups */}
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#887275] absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={adhkarQuery}
                onChange={(e) => setAdhkarQuery(e.target.value)}
                placeholder={lang === 'ar' ? 'ابحث في جميع الأذكار والأدعية...' : 'Search across all adhkar & duas...'}
                className="w-full min-h-[42px] ps-10 pe-4 rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/55 dark:border-white/12 text-xs sm:text-sm text-[#1C1B1C] dark:text-[#E6E1E2] placeholder:text-[#887275] focus:outline-none focus:border-[#6C1530]"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {(
                [
                  { id: 'all', label: lang === 'ar' ? `الكل (${formatNumber(islamicBundle?.adhkarCategories.length || 34, lang)})` : 'All' },
                  { id: 'hisn', label: lang === 'ar' ? 'حصن المسلم' : 'Hisn al-Muslim' },
                  { id: 'dua_group', label: lang === 'ar' ? 'الأدعية' : 'Duas' },
                  { id: 'outside_hisn', label: lang === 'ar' ? 'الرقية والفرج' : 'Ruqyah & Relief' },
                  { id: 'hadith', label: lang === 'ar' ? 'جوامع الكلم' : 'Hadith' },
                  { id: 'guidance_group', label: lang === 'ar' ? 'آداب وسنن' : 'Etiquette' },
                ] as const
              ).map((k) => (
                <button
                  key={k.id}
                  type="button"
                  onClick={() => {
                    setAdhkarKindFilter(k.id);
                    if (k.id !== 'all') {
                      const first = (islamicBundle?.adhkarCategories || []).find((c) => c.kind === k.id);
                      if (first) setAdhkarTab(first.id);
                    }
                  }}
                  className={`min-h-[40px] px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                    adhkarKindFilter === k.id
                      ? 'bg-[#276866] dark:bg-[#93D2CF] text-white dark:text-[#003736]'
                      : 'bg-[#F7F2F3] dark:bg-[#201F20] text-[#554245] dark:text-[#DBC0C3]'
                  }`}
                >
                  {k.label}
                </button>
              ))}
            </div>
          </div>

          {/* 34 Categories Horizontal Scroll Picker */}
          {!adhkarQuery.trim() && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {(adhkarCategories.length > 0
                ? adhkarCategories
                : [
                    { id: 'morning', nameAr: 'أذكار الصباح', nameEn: 'Morning' },
                    { id: 'evening', nameAr: 'أذكار المساء', nameEn: 'Evening' },
                    { id: 'ruqyah', nameAr: 'الرقية الشرعية', nameEn: 'Ruqyah' },
                  ]
              ).map((cat) => {
                const active = adhkarTab === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setAdhkarTab(cat.id)}
                    className={`min-h-[40px] px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                      active
                        ? 'bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29]'
                        : 'bg-[#F7F2F3] dark:bg-[#201F20] text-[#554245] dark:text-[#DBC0C3] hover:text-[#1C1B1C] dark:hover:text-[#E6E1E2]'
                    }`}
                  >
                    {lang === 'ar' ? cat.nameAr : cat.nameEn}
                  </button>
                );
              })}
            </div>
          )}

          {/* Overall Adhkar Completion Progress Bar */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-semibold text-[#554245] dark:text-[#DBC0C3] tabular-nums">
              <span>{lang === 'ar' ? 'نسبة الإنجاز في هذا القسم' : 'Section Completion'}</span>
              <span className="text-[#6C1530] dark:text-[#FFB2BF] font-bold">
                {formatNumber(adhkarPct, lang)}%
              </span>
            </div>
            <progress
              value={adhkarPct}
              max={100}
              aria-label={lang === 'ar' ? 'نسبة الإنجاز اليومي' : 'Daily Completion'}
              className="crystal-download-progress w-full h-2.5 rounded-full overflow-hidden block"
            />
          </div>

          {loadingAdhkarLang && (
            <p className="text-xs font-semibold text-[#554245] dark:text-[#DBC0C3] flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>{lang === 'ar' ? 'جارٍ تحميل اللغة وحفظها محلياً...' : 'Caching selected language offline...'}</span>
            </p>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {visibleAdhkar.map((item) => {
              const current = counts[item.id] || 0;
              const completed = current >= item.targetCount;
              const ratio = Math.min(1, current / item.targetCount);
              const circumference = 2 * Math.PI * 14;
              const showTranslation = adhkarLang !== 'ar' && item.translation && item.translation !== item.arabic;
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
                      ? 'border-[#276866]/55 dark:border-[#93D2CF]/50 bg-[#AEEEEB]/35 dark:bg-[#00504E]/45'
                      : 'border-[#DBC0C3]/45 dark:border-white/10 bg-[#F7F2F3]/85 dark:bg-[#201F20]/88 hover:border-[#6C1530]/45'
                  }`}
                >
                  <div className="space-y-2">
                    <p className="font-quran text-xl sm:text-2xl leading-[1.95] text-[#1C1B1C] dark:text-[#E6E1E2]">
                      {item.arabic}
                    </p>
                    {showTranslation && (
                      <p className="text-xs leading-relaxed text-[#554245] dark:text-[#DBC0C3]">
                        {item.translation}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs pt-2.5 border-t border-[#DBC0C3]/35 dark:border-white/10 w-full">
                    <span className="text-[#554245] dark:text-[#DBC0C3] font-semibold truncate">
                      {item.reference}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`font-bold tabular-nums ${
                          completed
                            ? 'text-[#276866] dark:text-[#93D2CF]'
                            : 'text-[#6C1530] dark:text-[#FFB2BF]'
                        }`}
                      >
                        {formatNumber(current, lang)} / {formatNumber(item.targetCount, lang)}
                      </span>
                      <svg
                        className={`w-8 h-8 -rotate-90 ${
                          completed
                            ? 'text-[#276866] dark:text-[#93D2CF]'
                            : 'text-[#6C1530] dark:text-[#FFB2BF]'
                        }`}
                        viewBox="0 0 36 36"
                      >
                        <circle cx="18" cy="18" r="14" fill="none" stroke="currentColor" strokeOpacity="0.18" strokeWidth="3" />
                        <circle
                          cx="18"
                          cy="18"
                          r="14"
                          fill="none"
                          stroke="currentColor"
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

      {/* 5. Islamic Knowledge, 99 Names, Hadiths, Worship Guides & Why Encyclopedia */}
      {activeSection === 'knowledge' && (
        <IslamicLibrarySection
          lang={lang}
          bundle={islamicBundle}
          loading={loadingLibrary}
          refreshing={refreshingLibrary}
          lastSyncMs={librarySyncMs}
          onRefreshNow={() => void handleRefreshLibraryNow()}
          onOpenSurahAyah={onOpenSurahAyah}
        />
      )}

      {/* 4. Qibla Compass Tab */}
      {activeSection === 'qibla' && (
        <section
          id="qibla-compass-section"
          className="rounded-[28px] bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.14)] dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.5)] p-5 sm:p-7 flex flex-col items-center justify-between gap-5 max-w-2xl mx-auto"
        >
          <div className="w-full flex items-center justify-between gap-2 pb-3 border-b border-[#DBC0C3]/35 dark:border-white/10">
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-2xl bg-[#F8DCDF]/80 dark:bg-[#8A2D46]/45 flex items-center justify-center">
                <Compass className="w-5 h-5 text-[#6C1530] dark:text-[#FFB2BF]" />
              </span>
              <div>
                <h2 className="text-base font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">{copy.qiblaCompass}</h2>
                <p className="text-xs text-[#554245] dark:text-[#DBC0C3]">
                  {lang === 'ar' ? location.labelAr : location.labelEn}
                </p>
              </div>
            </div>
            <div className="text-end tabular-nums px-3.5 py-1.5 rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/55 dark:border-white/12">
              <p className="text-lg font-extrabold text-[#6C1530] dark:text-[#FFB2BF]">
                {schedule.qiblaBearing.toFixed(1)}°
              </p>
              <p className="text-[11px] text-[#554245] dark:text-[#DBC0C3]">
                {lang === 'ar' ? 'زاوية القبلة' : 'Qibla Bearing'}
              </p>
            </div>
          </div>

          <div className="relative w-60 h-60 flex items-center justify-center my-1">
            <svg viewBox="0 0 240 240" className="w-full h-full drop-shadow-sm" aria-hidden="true">
              <defs>
                <radialGradient id="compassFaceCrystal" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#FDF8F9" stopOpacity="0.98" />
                  <stop offset="82%" stopColor="#F7F2F3" stopOpacity="0.95" />
                  <stop offset="100%" stopColor="#ECE7E8" stopOpacity="0.95" />
                </radialGradient>
                <linearGradient id="kaabaCrystalTeal" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#93D2CF" />
                  <stop offset="100%" stopColor="#276866" />
                </linearGradient>
              </defs>

              <circle cx="120" cy="120" r="114" fill="url(#compassFaceCrystal)" stroke="#DBC0C3" strokeWidth="3.5" />
              <circle cx="120" cy="120" r="102" fill="none" stroke="#6C1530" strokeOpacity="0.18" strokeWidth="1.5" />
              <circle cx="120" cy="120" r="76" fill="none" stroke="#276866" strokeOpacity="0.2" strokeDasharray="3 4" />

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
                    stroke={major ? '#6C1530' : '#887275'}
                    strokeOpacity={major ? 0.72 : 0.38}
                    strokeWidth={major ? 2 : 1.2}
                    transform={`rotate(${deg} 120 120)`}
                  />
                );
              })}

              <text x="120" y="40" textAnchor="middle" fill="#BA1A1A" fontSize="12" fontWeight="800">N</text>
              <text x="120" y="208" textAnchor="middle" fill="#554245" fontSize="11" fontWeight="700">S</text>
              <text x="204" y="124" textAnchor="middle" fill="#554245" fontSize="11" fontWeight="700">E</text>
              <text x="36" y="124" textAnchor="middle" fill="#554245" fontSize="11" fontWeight="700">W</text>

              <g transform={`rotate(${qiblaRelative} 120 120)`}>
                <polygon points="114,120 126,120 120,182" fill="#887275" fillOpacity="0.34" />
                <polygon points="111,120 129,120 120,42" fill="#6C1530" />
                <rect x="112" y="34" width="16" height="16" rx="3" fill="#1C1B1C" stroke="url(#kaabaCrystalTeal)" strokeWidth="2" />
                <line x1="113" y1="39" x2="127" y2="39" stroke="#AEEEEB" strokeWidth="1.8" />
                <circle cx="120" cy="120" r="10" fill="url(#kaabaCrystalTeal)" stroke="#ffffff" strokeWidth="2.5" />
                <circle cx="120" cy="120" r="3.5" fill="#6C1530" />
              </g>
            </svg>
          </div>

          {locationError && (
            <div className="w-full rounded-2xl bg-[#FFDAD6]/75 dark:bg-[#93000A]/35 border border-[#BA1A1A]/30 px-3 py-2 flex items-center justify-between gap-2 text-xs text-[#93000A] dark:text-[#FFDAD6]">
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
              className="min-h-[42px] max-w-[220px] px-3 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/60 dark:border-white/12 text-xs font-semibold text-[#1C1B1C] dark:text-[#E6E1E2]"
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
              className="min-h-[42px] px-4 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] text-xs font-bold flex items-center gap-1.5 hover:opacity-90 whitespace-nowrap"
            >
              {locating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <MapPin className="w-3.5 h-3.5" />}
              <span>{lang === 'ar' ? 'تحديد GPS' : 'GPS'}</span>
            </button>

            {!compassActive && (
              <button
                type="button"
                onClick={enableCompass}
                className="min-h-[42px] px-4 rounded-full bg-[#AEEEEB]/75 dark:bg-[#00504E]/65 border border-[#276866]/25 dark:border-[#93D2CF]/30 text-xs font-bold text-[#2E6E6C] dark:text-[#93D2CF] flex items-center gap-1.5 hover:opacity-90 whitespace-nowrap"
              >
                <Navigation className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'معايرة حية' : 'Calibrate'}</span>
              </button>
            )}
          </div>
        </section>
      )}

      <LockScreenPreviewModal
        open={lockPreviewOpen}
        initialTab={lockPreviewTab}
        lang={lang}
        onClose={() => setLockPreviewOpen(false)}
      />
    </div>
  );
});
