import React, { useEffect, useMemo, useState } from 'react';
import {
  AudioLines,
  Bell,
  BellOff,
  BookOpen,
  ChevronDown,
  Clock,
  Compass,
  HeartHandshake,
  Layers,
  Loader2,
  Lock,
  MapPin,
  Navigation,
  RotateCcw,
  Search,
  Sparkles,
  Square,
  Volume2,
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
import crystalBackdropImg from '../assets/images/crystal_player_backdrop_1796480054499.jpg';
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
  isOsPrayerBoardEnabled,
  isPrayerAudioPlaying,
  isPrePrayerReminderEnabled,
  isPrePrayerVoiceEnabled,
  playPrePrayerVoiceAlert,
  PRAYER_AUDIO_EVENT,
  PRAYER_BG_STATUS_EVENT,
  PRAYER_PREP_SETTING_CHANGED_EVENT,
  PRAYER_REMOTE_CONFIG_EVENT,
  PRAYER_SOUND_CHANGED_EVENT,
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
  const [prayerAccordionOpen, setPrayerAccordionOpen] = useState(true);
  const [prepAccordionOpen, setPrepAccordionOpen] = useState(false);
  const [adhanAccordionOpen, setAdhanAccordionOpen] = useState(false);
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
  const selectedAdhanLabel = useMemo(() => {
    void soundModeTick;
    const mode = getPrayerSoundMode();
    const matched = getAllPrayerSoundOptions().find((opt) => opt.id === mode);
    if (!matched) return lang === 'ar' ? 'الأذان المختار' : 'Selected Voice';
    return lang === 'ar' ? matched.labelAr : matched.labelEn;
  }, [lang, soundModeTick]);

  return (
    <div className="relative isolate space-y-5 pb-4">
      {/* Atmospheric Crystal Backdrop */}
      <div className="fixed inset-0 -z-10 pointer-events-none overflow-hidden" aria-hidden="true">
        <img
          src={crystalBackdropImg}
          alt=""
          className="w-full h-full object-cover opacity-32 dark:opacity-18 scale-105"
        />
        <div className="absolute inset-0 bg-[#FDF8F9]/75 dark:bg-[#141314]/84 backdrop-blur-[2px]" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_15%_18%,rgba(108,21,48,0.08),transparent_42%),radial-gradient(circle_at_85%_82%,rgba(39,104,102,0.08),transparent_45%)] dark:bg-[radial-gradient(circle_at_15%_18%,rgba(255,178,191,0.08),transparent_42%),radial-gradient(circle_at_85%_82%,rgba(147,210,207,0.07),transparent_45%)]" />
      </div>

      {/* Page Header & 4-Tab Crystal Pill Segmented Navigation */}
      <div className="flex flex-col gap-3.5 px-1">
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h1 className="text-xl sm:text-2xl font-bold text-[#6C1530] dark:text-[#FFB2BF]">
              {lang === 'ar' ? 'العبادات ومواقيت الصلاة' : 'Worship, Prayer & Adhkar'}
            </h1>
            <p className="text-xs font-medium text-[#554245] dark:text-[#DBC0C3]">
              {hijriDate || (lang === 'ar' ? 'أوقات الصلاة والأذكار والمسبحة والقبلة في مكان واحد' : 'Prayer schedule, adhkar, tasbih & qibla')}
            </p>
          </div>
          <span className="w-11 h-11 rounded-2xl bg-white/80 dark:bg-[#1C1B1C]/85 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_12px_26px_-10px_rgba(108,21,48,0.16)] flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5 text-[#6C1530] dark:text-[#FFB2BF]" />
          </span>
        </div>

        <nav
          aria-label={lang === 'ar' ? 'أقسام العبادات' : 'Worship Sections'}
          className="flex items-center gap-1.5 overflow-x-auto sm:grid sm:grid-cols-5 p-1.5 rounded-full bg-white/80 dark:bg-[#1C1B1C]/82 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_12px_30px_-10px_rgba(108,21,48,0.1)]"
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
            const slot = resolveAppIconSlot(
              navIcons,
              customIcons,
              tab.targetKey,
              ''
            );
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSection(tab.id)}
                className={`min-h-[42px] px-3 sm:px-2 py-2 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 transition-all whitespace-nowrap shrink-0 ${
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

      {/* 1. Prayer Times Tab (3 Crystal Accordions) */}
      {activeSection === 'prayer' && (
        <div className="space-y-4">
          {/* Accordion 1: Prayer Times */}
          <section className="rounded-[28px] bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.12)] dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.5)] overflow-hidden transition-all">
            <button
              type="button"
              onClick={() => setPrayerAccordionOpen((o) => !o)}
              aria-expanded={prayerAccordionOpen}
              className="w-full p-5 sm:p-6 flex items-center justify-between gap-3 text-start hover:bg-[#F8DCDF]/20 dark:hover:bg-white/5 transition-colors"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="w-11 h-11 rounded-2xl bg-[#F8DCDF]/75 dark:bg-[#8A2D46]/45 text-[#6C1530] dark:text-[#FFB2BF] flex items-center justify-center shrink-0">
                  <Clock className="w-5 h-5" />
                </span>
                <div className="min-w-0 space-y-0.5">
                  <h2 className="text-base sm:text-lg font-bold text-[#1C1B1C] dark:text-[#E6E1E2] truncate">
                    {copy.prayerTimes}
                  </h2>
                  <p className="text-xs font-medium text-[#554245] dark:text-[#DBC0C3] truncate tabular-nums">
                    {lang === 'ar' ? location.labelAr : location.labelEn} · {nextPrayerDisplayLabel} {nextPrayerTimeLabel}
                  </p>
                </div>
              </div>
              <ChevronDown
                className={`w-5 h-5 text-[#554245] dark:text-[#DBC0C3] shrink-0 transition-transform duration-300 ${
                  prayerAccordionOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {prayerAccordionOpen && (
              <div className="px-5 sm:px-6 pb-6 pt-3 border-t border-[#DBC0C3]/35 dark:border-white/10 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-[#6C1530] dark:text-[#FFB2BF] font-bold flex flex-wrap items-center gap-1.5 tabular-nums">
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                    <span>{lang === 'ar' ? location.labelAr : location.labelEn}</span>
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
                  </p>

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
                      className="min-h-[38px] max-w-[210px] px-3 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/60 dark:border-white/12 text-xs font-semibold text-[#1C1B1C] dark:text-[#E6E1E2]"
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
                      className="w-9 h-9 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/60 dark:border-white/12 flex items-center justify-center hover:bg-[#F8DCDF]/60 dark:hover:bg-white/10 transition-colors"
                    >
                      <Search className="w-4 h-4 text-[#6C1530] dark:text-[#FFB2BF]" />
                    </button>
                    <button
                      type="button"
                      disabled={locating}
                      onClick={() => void requestLocation()}
                      className="min-h-[38px] px-3.5 rounded-full bg-[#276866] dark:bg-[#93D2CF] text-white dark:text-[#003736] text-xs font-bold flex items-center gap-1.5 hover:opacity-90 disabled:opacity-65 transition-all"
                    >
                      {locating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <MapPin className="w-3.5 h-3.5" />}
                      <span>{locating ? '...' : lang === 'ar' ? 'تحديث الموقع' : 'GPS'}</span>
                    </button>
                  </div>
                </div>

                {searchOpen && (
                  <div className="rounded-2xl bg-[#F7F2F3]/90 dark:bg-[#201F20]/90 border border-[#DBC0C3]/50 dark:border-white/10 p-3.5 space-y-2.5">
                    <form onSubmit={handleSearchPlace} className="flex gap-2">
                      <input
                        type="text"
                        value={placeQuery}
                        onChange={(e) => setPlaceQuery(e.target.value)}
                        placeholder={lang === 'ar' ? 'ابحث باسم المدينة أو الحي...' : 'Search city or neighborhood...'}
                        className="flex-1 min-h-[40px] px-3.5 rounded-full bg-white/90 dark:bg-[#141314] border border-[#DBC0C3]/60 dark:border-white/12 text-xs text-[#1C1B1C] dark:text-[#E6E1E2] focus:outline-none focus:border-[#6C1530] dark:focus:border-[#FFB2BF]"
                      />
                      <button
                        type="submit"
                        disabled={searchingPlace}
                        className="min-h-[40px] px-4 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] text-xs font-bold disabled:opacity-60"
                      >
                        {searchingPlace ? '...' : lang === 'ar' ? 'بحث' : 'Search'}
                      </button>
                    </form>

                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-[#554245] dark:text-[#DBC0C3]">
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
                        className="min-h-[34px] px-3 rounded-full bg-white/90 dark:bg-[#141314] border border-[#DBC0C3]/60 dark:border-white/12 text-[11px] font-semibold text-[#1C1B1C] dark:text-[#E6E1E2]"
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
                            className="w-full py-2 px-2 text-start text-xs hover:bg-[#F8DCDF]/45 dark:hover:bg-white/10 rounded-xl flex items-center justify-between gap-2"
                          >
                            <span className="font-semibold text-[#1C1B1C] dark:text-[#E6E1E2] truncate">
                              {lang === 'ar' ? place.labelAr : place.labelEn}
                            </span>
                            <span className="text-[10px] font-mono text-[#554245] dark:text-[#DBC0C3] tabular-nums shrink-0">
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
                    className="rounded-2xl bg-[#FFDAD6]/75 dark:bg-[#93000A]/35 border border-[#BA1A1A]/30 px-3.5 py-2.5 text-xs text-[#93000A] dark:text-[#FFDAD6] flex flex-wrap items-center justify-between gap-2"
                  >
                    <span>{locationError}</span>
                    <button
                      type="button"
                      disabled={locating}
                      onClick={() => void requestLocation()}
                      className="min-h-[34px] px-3.5 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] text-xs font-bold disabled:opacity-60"
                    >
                      {lang === 'ar' ? 'إعادة المحاولة' : 'Retry'}
                    </button>
                  </div>
                )}

                {/* Highlighted Next Prayer Crystal Banner */}
                <div className="rounded-[24px] bg-[#6C1530] dark:bg-[#8A2D46] text-white px-5 py-4 flex flex-wrap items-center justify-between gap-3 shadow-[0_14px_32px_-8px_rgba(108,21,48,0.35)]">
                  <div className="space-y-0.5">
                    <p className="text-[11px] font-semibold text-[#FFA8B9]">
                      {schedule.activePrayerNowName
                        ? lang === 'ar'
                          ? 'وقت الصلاة الآن'
                          : 'Prayer Time Now'
                        : copy.nextPrayer}
                    </p>
                    <p className="font-quran text-2xl sm:text-3xl font-bold leading-tight">
                      {nextPrayerDisplayLabel}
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
                      className={`min-h-[36px] px-3.5 rounded-full border text-[11px] font-bold flex items-center gap-1.5 transition-colors ${
                        osNotifEnabled
                          ? 'bg-[#AEEEEB] border-[#AEEEEB] text-[#003736]'
                          : 'bg-white/15 border-white/25 text-white hover:bg-white/22'
                      }`}
                    >
                      {osNotifEnabled ? <Bell className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5" />}
                      <span>
                        {osNotifEnabled
                          ? lang === 'ar'
                            ? 'الإشعارات مفعلة'
                            : 'Alerts On'
                          : lang === 'ar'
                          ? 'تنبيه الإشعارات'
                          : 'Notifications'}
                      </span>
                    </button>
                    <span className="font-mono font-bold text-base sm:text-lg tabular-nums text-white">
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
                  <div className="rounded-2xl bg-[#FFDAD6]/75 dark:bg-[#93000A]/35 border border-[#BA1A1A]/30 px-3.5 py-2 text-xs text-[#93000A] dark:text-[#FFDAD6]">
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

                {/* 6-Slot Prayer Times Grid */}
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5 pt-1">
                  {prayerRows.map((p) => {
                    const isNext = schedule.nextPrayerName === p.key;
                    return (
                      <div
                        key={p.key}
                        className={`rounded-2xl px-2.5 py-3 text-center transition-all border ${
                          isNext
                            ? 'bg-[#F8DCDF]/80 dark:bg-[#8A2D46]/45 border-[#6C1530]/25 dark:border-[#FFB2BF]/30 text-[#6C1530] dark:text-[#FFB2BF] shadow-xs'
                            : 'bg-[#F7F2F3]/85 dark:bg-[#201F20]/88 border-[#DBC0C3]/35 dark:border-white/8 text-[#1C1B1C] dark:text-[#E6E1E2]'
                        }`}
                      >
                        <p
                          className={`text-[11px] font-bold flex items-center justify-center gap-1 ${
                            isNext ? 'text-[#6C1530] dark:text-[#FFB2BF]' : 'text-[#554245] dark:text-[#DBC0C3]'
                          }`}
                        >
                          <span>{p.label}</span>
                          {isNext && (
                            <span
                              className="w-1.5 h-1.5 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] shrink-0"
                              aria-hidden="true"
                            />
                          )}
                        </p>
                        <p className="font-mono text-sm sm:text-base font-bold tabular-nums mt-1">
                          {formatTime(p.time)}
                        </p>
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#DBC0C3]/35 dark:border-white/10">
                  <p className="text-[11px] text-[#554245] dark:text-[#DBC0C3]">
                    {lang === 'ar'
                      ? 'عرض الصلوات الخمس والعداد التنازلي مباشرة على شاشة القفل'
                      : 'Show all 5 prayers and live countdown on your lock screen'}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setLockPreviewTab('lockscreen');
                      setLockPreviewOpen(true);
                    }}
                    className="min-h-[38px] px-3.5 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/70 dark:border-white/12 text-[11px] font-bold text-[#6C1530] dark:text-[#FFB2BF] inline-flex items-center gap-1.5 hover:bg-[#F8DCDF]/55 dark:hover:bg-white/10 transition-colors"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>{lang === 'ar' ? 'معاينة شاشة القفل' : 'Lock Screen Preview'}</span>
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Accordion 2: Pre-Prayer Readiness, Android Overlay & Background Alerts */}
          <section className="rounded-[28px] bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.12)] dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.5)] overflow-hidden transition-all">
            <button
              type="button"
              onClick={() => setPrepAccordionOpen((o) => !o)}
              aria-expanded={prepAccordionOpen}
              className="w-full p-5 sm:p-6 flex items-center justify-between gap-3 text-start hover:bg-[#AEEEEB]/18 dark:hover:bg-white/5 transition-colors"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="w-11 h-11 rounded-2xl bg-[#AEEEEB]/75 dark:bg-[#00504E]/60 text-[#2E6E6C] dark:text-[#93D2CF] flex items-center justify-center shrink-0">
                  {prepReminderOn ? <Bell className="w-5 h-5" /> : <BellOff className="w-5 h-5" />}
                </span>
                <div className="min-w-0 space-y-0.5">
                  <h2 className="text-base sm:text-lg font-bold text-[#1C1B1C] dark:text-[#E6E1E2] truncate">
                    {lang === 'ar' ? 'تذكير الاستعداد للصلاة' : 'Pre-Prayer Readiness'}
                  </h2>
                  <p className="text-xs font-medium text-[#554245] dark:text-[#DBC0C3] truncate tabular-nums">
                    {prepReminderOn
                      ? lang === 'ar'
                        ? `مفعّل • قبل ${formatNumber(firstPrepOffset, lang)} و ${formatNumber(secondPrepOffset, lang)} دقيقة`
                        : `Active • ${firstPrepOffset} & ${secondPrepOffset} min before`
                      : lang === 'ar'
                      ? 'متوقف • اضغط لضبط التنبيهات'
                      : 'Paused • Tap to configure'}
                  </p>
                </div>
              </div>
              <ChevronDown
                className={`w-5 h-5 text-[#554245] dark:text-[#DBC0C3] shrink-0 transition-transform duration-300 ${
                  prepAccordionOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {prepAccordionOpen && (
              <div className="px-5 sm:px-6 pb-6 pt-3 border-t border-[#DBC0C3]/35 dark:border-white/10 space-y-4">
                <div className="rounded-2xl bg-[#F7F2F3]/85 dark:bg-[#201F20]/88 border border-[#DBC0C3]/40 dark:border-white/10 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="space-y-0.5 max-w-md">
                      <p className="text-xs font-bold text-[#6C1530] dark:text-[#FFB2BF]">
                        {lang === 'ar'
                          ? `تذكير الاستعداد للصلاة (قبل ${formatNumber(firstPrepOffset, lang)} و${formatNumber(secondPrepOffset, lang)} دقيقة)`
                          : `Pre-Prayer Readiness Alerts (${firstPrepOffset} & ${secondPrepOffset} min before)`}
                      </p>
                      <p className="text-[11px] text-[#554245] dark:text-[#DBC0C3] leading-relaxed">
                        {lang === 'ar'
                          ? 'ينبّهك بصوت «تجهزوا للصلاة يا عباد الله» وعبارة «اقتربت الصلاة» مع الدعاء المأثور.'
                          : 'Speaks "Prepare for prayer" and notifies you with the prayer name and dua.'}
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
                        className={`min-h-[34px] px-3 rounded-full text-[11px] font-bold border transition-colors whitespace-nowrap ${
                          prepVoiceOn
                            ? 'bg-[#AEEEEB]/75 dark:bg-[#00504E]/75 border-[#276866]/35 dark:border-[#93D2CF]/40 text-[#2E6E6C] dark:text-[#93D2CF]'
                            : 'bg-white/90 dark:bg-[#141314] border-[#DBC0C3]/60 dark:border-white/12 text-[#554245] dark:text-[#DBC0C3]'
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
                            ? 'bg-[#6C1530] dark:bg-[#FFB2BF] border-[#6C1530] dark:border-[#FFB2BF] text-white dark:text-[#620C29]'
                            : 'bg-white/90 dark:bg-[#141314] border-[#DBC0C3]/60 dark:border-white/12 text-[#554245] dark:text-[#DBC0C3]'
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
                      className="min-h-[34px] px-3.5 rounded-full border border-[#DBC0C3]/60 dark:border-white/15 bg-white/90 dark:bg-[#141314] text-[11px] font-bold text-[#6C1530] dark:text-[#FFB2BF] hover:border-[#6C1530] transition-colors"
                    >
                      {lang === 'ar'
                        ? `تجربة تنبيه ${formatNumber(firstPrepOffset, lang)} دقيقة`
                        : `Preview ${firstPrepOffset}m Alert`}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const detail = await testPrePrayerReminder(lang, secondPrepOffset);
                        setPrepPreview(detail);
                      }}
                      className="min-h-[34px] px-3.5 rounded-full border border-[#DBC0C3]/60 dark:border-white/15 bg-white/90 dark:bg-[#141314] text-[11px] font-bold text-[#6C1530] dark:text-[#FFB2BF] hover:border-[#6C1530] transition-colors"
                    >
                      {lang === 'ar'
                        ? `تجربة تنبيه ${formatNumber(secondPrepOffset, lang)} دقيقة`
                        : `Preview ${secondPrepOffset}m Alert`}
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
                      className="min-h-[34px] px-3.5 rounded-full bg-[#AEEEEB]/70 dark:bg-[#00504E]/65 border border-[#276866]/25 dark:border-[#93D2CF]/30 text-[11px] font-bold text-[#2E6E6C] dark:text-[#93D2CF] inline-flex items-center gap-1.5 hover:opacity-90 transition-all"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>{lang === 'ar' ? 'سماع: تجهزوا للصلاة' : 'Hear Readiness Voice'}</span>
                    </button>
                  </div>

                  {activePrepPreview && (
                    <div className="rounded-xl border border-[#276866]/25 dark:border-[#93D2CF]/30 bg-white/90 dark:bg-[#141314] px-3.5 py-2.5 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold text-[#6C1530] dark:text-[#FFB2BF]">
                          {activePrepPreview.headline}
                        </p>
                        {prepPreview && (
                          <button
                            type="button"
                            onClick={() => setPrepPreview(null)}
                            className="text-[10px] font-semibold text-[#554245] dark:text-[#DBC0C3] hover:text-[#6C1530]"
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

                {overlayPerm.supported && (
                  <div className="rounded-2xl bg-[#F7F2F3]/85 dark:bg-[#201F20]/88 border border-[#DBC0C3]/40 dark:border-white/10 p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="space-y-0.5">
                        <p className="text-xs font-bold text-[#6C1530] dark:text-[#FFB2BF] flex items-center gap-1.5">
                          <Layers className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {lang === 'ar'
                              ? 'الظهور فوق التطبيقات الأخرى عند الأذان'
                              : 'Display Over Other Apps on Adhan'}
                          </span>
                        </p>
                        <p className="text-[11px] text-[#554245] dark:text-[#DBC0C3]">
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
                            ? 'bg-[#6C1530] dark:bg-[#FFB2BF] border-[#6C1530] dark:border-[#FFB2BF] text-white dark:text-[#620C29]'
                            : 'bg-white/90 dark:bg-[#141314] border-[#DBC0C3]/60 dark:border-white/12 text-[#554245] dark:text-[#DBC0C3]'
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
                      <div className="rounded-xl border border-[#BA1A1A]/30 bg-[#FFDAD6]/75 dark:bg-[#93000A]/35 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#93000A] dark:text-[#FFDAD6]">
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
                          className="min-h-[30px] px-3 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] font-bold whitespace-nowrap"
                        >
                          {lang === 'ar' ? 'تفعيل الإذن من الإعدادات' : 'Grant Permission'}
                        </button>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void testNativeAdhanOverlayScreen(lang)}
                        className="min-h-[36px] px-3.5 rounded-full bg-[#AEEEEB]/70 dark:bg-[#00504E]/65 border border-[#276866]/25 dark:border-[#93D2CF]/30 text-[11px] font-bold text-[#2E6E6C] dark:text-[#93D2CF] hover:opacity-90 transition-all inline-flex items-center gap-1.5"
                      >
                        <Layers className="w-3.5 h-3.5" />
                        <span>{lang === 'ar' ? 'تجربة شاشة الأذان' : 'Test Adhan Overlay'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setLockPreviewTab('overlay');
                          setLockPreviewOpen(true);
                        }}
                        className="min-h-[36px] px-3.5 rounded-full bg-white/90 dark:bg-[#141314] border border-[#DBC0C3]/70 dark:border-white/12 text-[11px] font-bold text-[#6C1530] dark:text-[#FFB2BF] inline-flex items-center gap-1.5 hover:border-[#6C1530] transition-colors"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        <span>{lang === 'ar' ? 'معاينة التصميم' : 'Preview Design'}</span>
                      </button>
                      {overlayPerm.granted && overlayPerm.canUseFullScreenIntent && (
                        <span className="text-[11px] font-semibold text-[#276866] dark:text-[#93D2CF]">
                          {lang === 'ar' ? '✓ إذن الظهور فوق التطبيقات مفعّل' : '✓ Overlay permission granted'}
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {/* Background & Lockscreen Athan Scheduling Row */}
                <div className="rounded-2xl bg-[#F7F2F3]/85 dark:bg-[#201F20]/88 border border-[#DBC0C3]/40 dark:border-white/10 p-3.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="text-[#554245] dark:text-[#DBC0C3] leading-relaxed">
                    {bgInfo.isNative ? (
                      <span className="font-semibold text-[#276866] dark:text-[#93D2CF]">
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
                      className={`min-h-[32px] px-3.5 rounded-full font-bold transition-colors border whitespace-nowrap ${
                        keepAliveOn
                          ? 'bg-[#6C1530] dark:bg-[#FFB2BF] border-[#6C1530] dark:border-[#FFB2BF] text-white dark:text-[#620C29]'
                          : 'bg-white/90 dark:bg-[#141314] border-[#DBC0C3]/60 dark:border-white/12 text-[#6C1530] dark:text-[#FFB2BF]'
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
            )}
          </section>

          {/* Accordion 3: Athan Voices & Alert Sound Test */}
          <section className="rounded-[28px] bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.12)] dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.5)] overflow-hidden transition-all">
            <button
              type="button"
              onClick={() => setAdhanAccordionOpen((o) => !o)}
              aria-expanded={adhanAccordionOpen}
              className="w-full p-5 sm:p-6 flex items-center justify-between gap-3 text-start hover:bg-[#F8DCDF]/20 dark:hover:bg-white/5 transition-colors"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="w-11 h-11 rounded-2xl bg-[#F8DCDF]/75 dark:bg-[#8A2D46]/45 text-[#6C1530] dark:text-[#FFB2BF] flex items-center justify-center shrink-0">
                  <AudioLines className="w-5 h-5" />
                </span>
                <div className="min-w-0 space-y-0.5">
                  <h2 className="text-base sm:text-lg font-bold text-[#1C1B1C] dark:text-[#E6E1E2] truncate">
                    {lang === 'ar' ? 'أصوات الأذان والتنبيه' : 'Athan & Alert Voices'}
                  </h2>
                  <p className="text-xs font-medium text-[#554245] dark:text-[#DBC0C3] truncate">
                    {selectedAdhanLabel}
                  </p>
                </div>
              </div>
              <ChevronDown
                className={`w-5 h-5 text-[#554245] dark:text-[#DBC0C3] shrink-0 transition-transform duration-300 ${
                  adhanAccordionOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {adhanAccordionOpen && (
              <div className="px-5 sm:px-6 pb-6 pt-3 border-t border-[#DBC0C3]/35 dark:border-white/10 space-y-4">
                <AthanSoundManager lang={lang} />

                <div className="pt-3 border-t border-[#DBC0C3]/35 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#554245] dark:text-[#DBC0C3]">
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
                    className={`min-h-[36px] px-4 rounded-full text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                      audioPlaying
                        ? 'bg-[#BA1A1A] text-white'
                        : 'bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] hover:opacity-90'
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
              </div>
            )}
          </section>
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
