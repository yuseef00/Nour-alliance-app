import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calendar,
  Clock,
  Compass,
  Download,
  Eye,
  EyeOff,
  Flame,
  Loader2,
  MapPin,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Repeat,
  Search,
  Share2,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import {
  AppDownloadConfig,
  AppTab,
  Chapter,
  CustomIconRecord,
  Language,
  LastListenedInfo,
  MemorizationItem,
  NavIconsConfig,
  Reciter,
  SeasonalEffectType,
  UserProfile,
  Verse,
} from '../types/nour';
import { fetchReciters } from '../services/mp3QuranApi';
import { formatNumber, t } from '../i18n/translations';
import {
  fetchVerseOfTheDay,
  fetchVersesByChapter,
  fetchVersesByPage,
  getVersesByPageSync,
  searchQuranGlobal,
  SearchHit,
} from '../services/quranApi';
import {
  calculatePrayerSchedule,
  detectHighAccuracyGps,
  loadSavedLocation,
  LOCATION_UPDATED_EVENT,
  reverseGeocodeCoords,
  SavedLocation,
  saveUserLocation,
} from '../services/worshipService';
import { formatFullCountdown, getPrayerLabel } from '../services/prayerNotificationService';
import { isAppDownloadAvailable, resolveAppIconSlot } from '../services/firebase';
import { readUserScoped, writeUserScoped } from '../utils/userStorage';
import { shareNourApp } from '../utils/shareApp';
import { ReciterAvatar } from './ReciterAvatar';
import { CrystalSlotIcon } from './CrystalSymbolIcon';
import { SeasonalSearchTrim } from './SeasonalEffects';
import assistantEmblemUrl from '../assets/images/crystal_assistant_icon_1796505104077.jpg';
import openingMihrabUrl from '../assets/images/nour_opening_mihrab_1796313688079.jpg';

interface HomeViewProps {
  lang: Language;
  profile: UserProfile;
  chapters: Chapter[];
  memorizationItems: MemorizationItem[];
  lastListened: LastListenedInfo | null;
  onOpenMushafPage: (page: number) => void;
  onNavigateTab: (tab: AppTab, targetPath?: string) => void;
  onUpdateKhatma: (targetDays: number, logPages?: number) => void;
  onAddMemorization: (surahNumber: number, startAyah: number, endAyah: number) => void;
  onReviewMemorization: (item: MemorizationItem, rating: 'hard' | 'good' | 'easy') => void;
  onResumeLastListened: (info: LastListenedInfo) => void;
  onOpenReciter?: (reciterId: number) => void;
  onOpenRadios?: () => void;
  onOpenWorshipSection?: (section: 'prayer' | 'adhkar' | 'ruqyah') => void;
  onOpenQibla?: () => void;
  onOpenAiAssistant?: () => void;
  appDownloadConfig?: AppDownloadConfig;
  downloadingApp?: boolean;
  downloadAppProgress?: number;
  downloadAppError?: string | null;
  onDownloadApp?: () => void;
  navIcons?: NavIconsConfig;
  customIcons?: CustomIconRecord[];
  seasonalEffect?: SeasonalEffectType;
  isActive?: boolean;
}

const WELCOME_DISMISSED_KEY = 'nour_welcome_dismissed_v1';

export const HomeView: React.FC<HomeViewProps> = React.memo(({
  lang,
  profile,
  chapters,
  memorizationItems,
  lastListened,
  onOpenMushafPage,
  onNavigateTab,
  onUpdateKhatma,
  onAddMemorization,
  onReviewMemorization,
  onResumeLastListened,
  onOpenReciter,
  onOpenRadios,
  onOpenWorshipSection,
  onOpenQibla,
  onOpenAiAssistant,
  appDownloadConfig,
  downloadingApp = false,
  downloadAppProgress = 0,
  downloadAppError = null,
  onDownloadApp,
  navIcons,
  customIcons,
  seasonalEffect = 'none',
  isActive = true,
}) => {
  const copy = t(lang);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [featuredReciters, setFeaturedReciters] = useState<Reciter[]>([]);
  const [trackerTab, setTrackerTab] = useState<'khatma' | 'memorization' | 'weekly'>('khatma');
  const [welcomeDismissed, setWelcomeDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(WELCOME_DISMISSED_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [votd, setVotd] = useState<{
    verseKey: string;
    text: string;
    pageNumber: number;
    surahNumber: number;
  } | null>(null);
  const [searchText, setSearchText] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [searchResults, setSearchResults] = useState<SearchHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchHistory, setSearchHistory] = useState<string[]>(() =>
    readUserScoped<string[]>(profile.uid, 'search_history', [])
  );

  // Memorization interactive panel state
  const [memOpen, setMemOpen] = useState(false);
  const [memSurah, setMemSurah] = useState(112);
  const [memStart, setMemStart] = useState(1);
  const [memEnd, setMemEnd] = useState(4);
  const [memVerses, setMemVerses] = useState<Verse[]>([]);
  const [hideVerses, setHideVerses] = useState(false);
  const [repeatCount, setRepeatCount] = useState(0);
  const [activeReview, setActiveReview] = useState<MemorizationItem | null>(null);

  const [savedLocation, setSavedLocation] = useState<SavedLocation>(() => loadSavedLocation());
  const [locatingHome, setLocatingHome] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);

  useEffect(() => {
    setSearchHistory(readUserScoped<string[]>(profile.uid, 'search_history', []));
    setSearchText('');
    setSearchResults([]);
  }, [profile.uid]);

  useEffect(() => {
    if (!isActive) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [isActive]);

  useEffect(() => {
    const onLocUpdated = () => setSavedLocation(loadSavedLocation());
    window.addEventListener(LOCATION_UPDATED_EVENT, onLocUpdated);
    return () => window.removeEventListener(LOCATION_UPDATED_EVENT, onLocUpdated);
  }, []);

  useEffect(() => {
    fetchVerseOfTheDay()
      .then(setVotd)
      .catch(() => {});
  }, []);

  const [readingVerse, setReadingVerse] = useState<Verse | null>(() => {
    const syncList = getVersesByPageSync(profile.lastReadPage || 1);
    if (!syncList?.length) return null;
    const targetKey = `${profile.lastReadSurah}:${profile.lastReadAyah}`;
    return syncList.find((v) => v.verse_key === targetKey) || syncList[0];
  });

  useEffect(() => {
    const safePage = Math.max(1, Math.min(604, profile.lastReadPage || 1));
    const targetKey = `${profile.lastReadSurah}:${profile.lastReadAyah}`;
    const pickVerse = (list: Verse[]) =>
      list.find((v) => v.verse_key === targetKey) || list[0] || null;

    const syncList = getVersesByPageSync(safePage);
    if (syncList?.length) {
      setReadingVerse(pickVerse(syncList));
      return;
    }

    let cancelled = false;
    void fetchVersesByPage(safePage)
      .then((list) => {
        if (!cancelled && list.length > 0) {
          setReadingVerse(pickVerse(list));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [profile.lastReadPage, profile.lastReadSurah, profile.lastReadAyah]);

  useEffect(() => {
    let cancelled = false;
    fetchReciters(lang)
      .then((list) => {
        if (cancelled) return;
        const priorityKeys = [
          'المعيقلي',
          'العفاسي',
          'عبدالباسط',
          'عبد الباسط',
          'المنشاوي',
          'الحصري',
          'السديس',
          'الدوسري',
          'الغامدي',
          'فارس عباد',
          'العجمي',
          'Muaiqly',
          'Alafasy',
          'Basit',
          'Minshawi',
          'Husary',
          'Sudais',
          'Dosari',
          'Ghamdi',
          'Abbad',
        ];
        const picks: Reciter[] = [];
        const seen = new Set<number>();
        for (const kw of priorityKeys) {
          const found = list.find(
            (r) => !seen.has(r.id) && r.name.toLowerCase().includes(kw.toLowerCase())
          );
          if (found) {
            seen.add(found.id);
            picks.push(found);
          }
          if (picks.length >= 10) break;
        }
        for (const r of list) {
          if (picks.length >= 10) break;
          if (!seen.has(r.id)) {
            seen.add(r.id);
            picks.push(r);
          }
        }
        setFeaturedReciters(picks);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [lang]);

  useEffect(() => {
    if (!memOpen) return;
    fetchVersesByChapter(memSurah, 1, 50)
      .then((res) => {
        const subset = res.verses.filter(
          (v) => v.verse_number >= memStart && v.verse_number <= memEnd
        );
        setMemVerses(subset);
      })
      .catch(() => {});
  }, [memOpen, memSurah, memStart, memEnd]);

  const dismissWelcome = () => {
    setWelcomeDismissed(true);
    try {
      localStorage.setItem(WELCOME_DISMISSED_KEY, '1');
    } catch {
      // ignore
    }
  };

  const handleQuickDetectLocation = async () => {
    if (locatingHome) return;
    setLocatingHome(true);
    setLocationError(null);
    try {
      const fix = await detectHighAccuracyGps();
      const geo = await reverseGeocodeCoords(fix.lat, fix.lng, lang);
      const next: SavedLocation = {
        labelAr: geo.labelAr,
        labelEn: geo.labelEn,
        lat: fix.lat,
        lng: fix.lng,
        method: geo.method,
        source: 'gps',
        accuracyMeters: fix.accuracy,
        updatedAt: new Date().toISOString(),
      };
      saveUserLocation(next);
      setSavedLocation(next);
    } catch {
      setLocationError(
        lang === 'ar'
          ? 'تعذر تحديد الموقع عبر GPS. تأكد من السماح بالوصول أو اضبط المدينة.'
          : 'Unable to detect GPS location. Check permission or select a city.'
      );
    } finally {
      setLocatingHome(false);
    }
  };

  const prayerInfo = useMemo(() => {
    return calculatePrayerSchedule(
      savedLocation.lat,
      savedLocation.lng,
      savedLocation.method,
      new Date(nowMs)
    );
  }, [savedLocation, Math.floor(nowMs / 1000)]);

  const hijriToday = useMemo(() => {
    try {
      return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA-u-ca-islamic' : 'en-US-u-ca-islamic', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
      }).format(new Date(nowMs));
    } catch {
      return '';
    }
  }, [lang, Math.floor(nowMs / 86400000)]);

  const currentChapter = chapters.find((c) => c.id === profile.lastReadSurah);
  const dailyPortion = Math.max(1, Math.ceil(604 / Math.max(1, profile.khatmaTargetDays)));
  const remainingPages = Math.max(0, 604 - profile.khatmaCurrentPage);
  const daysRemaining = Math.ceil(remainingPages / dailyPortion);
  const khatmaPct = Math.min(100, Math.round((profile.khatmaCurrentPage / 604) * 100));
  const khatmaWirdEnd = Math.min(604, profile.khatmaCurrentPage + dailyPortion - 1);

  const runSearch = async (queryVal: string) => {
    const q = queryVal.trim();
    if (!q) {
      setSearchResults([]);
      return;
    }
    setSearching(true);
    try {
      const hits = await searchQuranGlobal(q, lang);
      setSearchResults(hits);
      const nextHist = [q, ...searchHistory.filter((h) => h !== q)].slice(0, 6);
      setSearchHistory(nextHist);
      writeUserScoped(profile.uid, 'search_history', nextHist);
    } finally {
      setSearching(false);
    }
  };

  const hour = new Date(nowMs).getHours();
  const greeting = hour < 15 ? copy.greetingMorning : copy.greetingEvening;
  const prayerLabelMap: Record<string, string> = {
    fajr: getPrayerLabel('fajr', lang, prayerInfo.fajr),
    sunrise: getPrayerLabel('sunrise', lang, prayerInfo.sunrise),
    dhuhr: getPrayerLabel('dhuhr', lang, prayerInfo.dhuhr),
    asr: getPrayerLabel('asr', lang, prayerInfo.asr),
    maghrib: getPrayerLabel('maghrib', lang, prayerInfo.maghrib),
    isha: getPrayerLabel('isha', lang, prayerInfo.isha),
  };

  const handleLinkNav = (e: React.MouseEvent<HTMLAnchorElement>, tab: AppTab, path?: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigateTab(tab, path);
  };

  const showNewUserWelcome =
    !welcomeDismissed &&
    profile.lastReadPage <= 1 &&
    profile.streakDays === 0 &&
    !lastListened;

  const isPrayerDue = Boolean(prayerInfo.activePrayerNowName);
  const activePrayerCountdown = isPrayerDue
    ? lang === 'ar'
      ? `حان وقت ${prayerLabelMap[prayerInfo.activePrayerNowName!]}`
      : `${prayerLabelMap[prayerInfo.activePrayerNowName!]} now`
    : formatFullCountdown(prayerInfo.nextPrayerTime, nowMs, lang, false);

  const nextPrayerTimeLabel = prayerInfo.nextPrayerTime.toLocaleTimeString(
    lang === 'ar' ? 'ar-SA' : 'en-US',
    { hour: '2-digit', minute: '2-digit' }
  );

  const quickDestinations = [
    {
      id: 'tafsir',
      title: lang === 'ar' ? 'التفسير الميسر' : 'Quran Tafsir',
      meta: lang === 'ar' ? 'السعدي والميسر' : 'Verse Explanations',
      Icon: BookOpen,
      action: () => onNavigateTab('quran', '/tafsir'),
    },
    {
      id: 'radios',
      title: lang === 'ar' ? 'إذاعات القرآن' : 'Live Radios',
      meta: lang === 'ar' ? 'بث حي ٢٤/٧' : '24/7 Live Streams',
      Icon: Radio,
      action: () => (onOpenRadios ? onOpenRadios() : onNavigateTab('listen', '/recitations')),
    },
    {
      id: 'ruqyah',
      title: lang === 'ar' ? 'الرقية والأذكار' : 'Adhkar & Ruqyah',
      meta: lang === 'ar' ? 'حصن المسلم' : 'Daily Fortress',
      Icon: Sparkles,
      action: () =>
        onOpenWorshipSection ? onOpenWorshipSection('ruqyah') : onNavigateTab('worship', '/adhkar'),
    },
    {
      id: 'library',
      title: lang === 'ar' ? 'المكتبة والتنزيلات' : 'Library & Offline',
      meta: lang === 'ar' ? 'المفضلة والحفظ' : 'Saved & Offline',
      Icon: BookOpen,
      action: () => onNavigateTab('library', '/library'),
    },
    {
      id: 'qibla',
      title: lang === 'ar' ? 'اتجاه القبلة' : 'Qibla Compass',
      meta: lang === 'ar' ? 'بوصلة ذكية' : 'Live Direction',
      Icon: Compass,
      action: () => (onOpenQibla ? onOpenQibla() : onNavigateTab('worship', '/prayer-times')),
    },
    ...(onOpenAiAssistant
      ? [
          {
            id: 'ai_assistant',
            title: lang === 'ar' ? 'مساعد نور الذكي' : 'Nour Assistant',
            meta: profile.isGuest
              ? lang === 'ar'
                ? 'لأصحاب الحسابات فقط'
                : 'Account Required'
              : lang === 'ar'
              ? 'تطبيق نور · أحلام · ديني'
              : 'Nour · Dreams · Q&A',
            Icon: Sparkles,
            action: () => onOpenAiAssistant(),
          },
        ]
      : []),
    {
      id: 'baqarah',
      title: lang === 'ar' ? 'سورة البقرة' : 'Al-Baqarah',
      meta: lang === 'ar' ? 'صفحة ٢' : 'Page 2',
      Icon: BookOpen,
      action: () => onOpenMushafPage(2),
    },
    {
      id: 'kahf',
      title: lang === 'ar' ? 'سورة الكهف' : 'Al-Kahf',
      meta: lang === 'ar' ? 'صفحة ٢٩٣' : 'Page 293',
      Icon: BookOpen,
      action: () => onOpenMushafPage(293),
    },
    {
      id: 'yasin',
      title: lang === 'ar' ? 'سورة يس' : 'Surah Yasin',
      meta: lang === 'ar' ? 'صفحة ٤٤٠' : 'Page 440',
      Icon: BookOpen,
      action: () => onOpenMushafPage(440),
    },
    {
      id: 'mulk',
      title: lang === 'ar' ? 'سورة الملك' : 'Al-Mulk',
      meta: lang === 'ar' ? 'صفحة ٥٦٢' : 'Page 562',
      Icon: BookOpen,
      action: () => onOpenMushafPage(562),
    },
  ];

  return (
    <div className="space-y-5">
      {/* 1. Crystal Compact Header & Search Bar */}
      <header className="space-y-3.5 px-0.5">
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <p className="text-xs font-semibold text-[#554245] dark:text-[#DBC0C3] truncate">
              {greeting}، {profile.displayName}
              {hijriToday ? ` · ${hijriToday}` : ''}
            </p>
            <h1 className="font-quran text-2xl sm:text-3xl font-bold text-[#1C1B1C] dark:text-[#E6E1E2] truncate">
              {lang === 'ar' ? 'الرئيسية' : 'Home'}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#AEEEEB] dark:bg-[#00504E] text-[#2E6E6C] dark:text-[#93D2CF] text-xs font-bold shadow-xs tabular-nums">
              <Flame className="w-4 h-4 fill-current" />
              <span>
                {formatNumber(profile.streakDays, lang)} {copy.streakDays}
              </span>
            </span>
          </div>
        </div>

        {/* Frosted Pill Quran Search */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runSearch(searchText);
          }}
          className="flex items-center gap-2"
        >
          <div className="relative flex-1">
            <SeasonalSearchTrim effect={seasonalEffect} />
            <Search className="w-4 h-4 text-[#554245] dark:text-[#DBC0C3] absolute top-1/2 -translate-y-1/2 start-4 pointer-events-none" />
            <input
              type="text"
              value={searchText}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => window.setTimeout(() => setSearchFocused(false), 180)}
              onChange={(e) => {
                const v = e.target.value;
                setSearchText(v);
                if (!v.trim()) setSearchResults([]);
              }}
              placeholder={copy.searchPlaceholder}
              className="w-full min-h-[48px] ps-11 pe-10 rounded-full bg-white/86 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_8px_24px_-8px_rgba(108,21,48,0.1)] text-sm text-[#1C1B1C] dark:text-[#E6E1E2] placeholder:text-[#887275] focus:outline-none focus:border-[#6C1530]/45 dark:focus:border-[#FFB2BF]/45"
            />
            {searchText && (
              <button
                type="button"
                aria-label={lang === 'ar' ? 'مسح البحث' : 'Clear search'}
                onClick={() => {
                  setSearchText('');
                  setSearchResults([]);
                }}
                className="w-8 h-8 rounded-full flex items-center justify-center absolute top-1/2 -translate-y-1/2 end-2 text-[#554245] dark:text-[#DBC0C3] hover:bg-[#F8DCDF]/60"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <button
            type="submit"
            disabled={searching}
            className="min-h-[48px] px-5 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] text-xs font-bold hover:brightness-105 shadow-[0_12px_24px_-8px_rgba(108,21,48,0.35)] whitespace-nowrap shrink-0 transition-all"
          >
            {searching ? <RefreshCw className="w-4 h-4 animate-spin" /> : lang === 'ar' ? 'بحث' : 'Search'}
          </button>
        </form>

        {searchFocused && searchResults.length === 0 && searchHistory.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#554245] dark:text-[#DBC0C3] px-2">
            <span>{copy.recentSearches}:</span>
            {searchHistory.map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => {
                  setSearchText(h);
                  void runSearch(h);
                }}
                className="px-2.5 py-0.5 rounded-full bg-white/75 dark:bg-white/10 border border-[#DBC0C3]/40 dark:border-white/10 hover:text-[#6C1530] dark:hover:text-[#FFB2BF]"
              >
                {h}
              </button>
            ))}
          </div>
        )}

        {searchResults.length > 0 && (
          <div className="rounded-[24px] bg-white/92 dark:bg-[#1C1B1C]/92 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.16)] p-3 max-h-64 overflow-y-auto divide-y divide-[#DBC0C3]/35 dark:divide-white/10">
            {searchResults.map((hit) => {
              const surahId = Number(hit.verse_key.split(':')[0]);
              const ch = chapters.find((c) => c.id === surahId);
              return (
                <button
                  key={hit.verse_key}
                  type="button"
                  onClick={() => {
                    if (ch) onOpenMushafPage(ch.pages[0]);
                  }}
                  className="w-full py-2.5 px-2.5 text-start hover:bg-[#F8DCDF]/45 dark:hover:bg-white/8 rounded-2xl flex items-start justify-between gap-3 transition-colors"
                >
                  <p className="font-quran text-lg leading-relaxed">{hit.text}</p>
                  <span className="text-xs font-bold text-[#6C1530] dark:text-[#FFB2BF] shrink-0 tabular-nums">
                    {ch?.name_arabic || surahId} · {hit.verse_key}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </header>

      {/* Distinctive Crystal Welcome Card for First-Time Users */}
      {showNewUserWelcome && (
        <section className="rounded-[28px] bg-white/86 dark:bg-[#1C1B1C]/88 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.14)] overflow-hidden grid grid-cols-1 md:grid-cols-12 items-stretch">
          <div className="relative md:col-span-4 min-h-[156px] bg-[#6C1530] overflow-hidden">
            <img
              src={openingMihrabUrl}
              alt={lang === 'ar' ? 'رحاب تطبيق نور للقرآن الكريم' : 'Nour Quran Sanctuary'}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#6C1530]/90 via-[#6C1530]/35 to-transparent" />
            <p className="font-quran text-lg font-bold text-white absolute bottom-3 start-4 end-4">
              {lang === 'ar' ? 'بدايةٌ هادئة بنور القرآن' : 'A Serene Start in Light'}
            </p>
          </div>
          <div className="md:col-span-8 p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1.5 max-w-xl">
                <p className="text-xs font-bold text-[#276866] dark:text-[#93D2CF]">
                  {lang === 'ar' ? 'مرحباً بك في نور' : 'Welcome to Nour'}
                </p>
                <p className="text-sm font-semibold leading-relaxed text-[#1C1B1C] dark:text-[#E6E1E2]">
                  {lang === 'ar'
                    ? 'اقرأ مصحف المدينة، استمع لأعذب التلاوات، وتابع أذكارك ومواقيت الصلاة مع رفيق نور الذكي في مكان واحد.'
                    : 'Read the Madina Mushaf, listen to recitations, and follow prayers with Nour Companion in one tranquil sanctuary.'}
                </p>
              </div>
              <button
                type="button"
                onClick={dismissWelcome}
                aria-label={lang === 'ar' ? 'إغلاق' : 'Dismiss'}
                className="w-10 h-10 rounded-full border border-[#DBC0C3]/45 dark:border-white/12 flex items-center justify-center text-[#554245] dark:text-[#DBC0C3] hover:bg-[#F8DCDF]/45 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  dismissWelcome();
                  onOpenMushafPage(1);
                }}
                className="min-h-[44px] px-5 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] text-xs font-bold whitespace-nowrap hover:brightness-105 transition-all inline-flex items-center gap-2 shadow-sm"
              >
                <BookOpen className="w-4 h-4" />
                <span>{lang === 'ar' ? 'ابدأ القراءة الآن' : 'Start Reading Now'}</span>
              </button>
              {onOpenAiAssistant && (
                <button
                  type="button"
                  onClick={() => {
                    dismissWelcome();
                    onOpenAiAssistant();
                  }}
                  className="min-h-[44px] px-4 rounded-full bg-[#AEEEEB] dark:bg-[#00504E] text-[#2E6E6C] dark:text-[#93D2CF] text-xs font-bold whitespace-nowrap hover:brightness-105 transition-all inline-flex items-center gap-2"
                >
                  <CrystalSlotIcon iconKey="assistant" className="text-[18px]" />
                  <span>{lang === 'ar' ? 'جرّب رفيق نور' : 'Meet Nour Companion'}</span>
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {/* 2. Slim Crystal Next Prayer & GPS Pill */}
      <section className="rounded-full bg-white/86 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_12px_30px_-10px_rgba(108,21,48,0.1)] px-3.5 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() =>
            onOpenWorshipSection ? onOpenWorshipSection('prayer') : onNavigateTab('worship', '/prayer-times')
          }
          className="flex items-center gap-2.5 text-start min-w-0 flex-1 hover:opacity-85 transition-opacity min-h-[38px]"
        >
          <span className="w-8 h-8 rounded-full bg-[#F8DCDF] dark:bg-[#8A2D46]/45 flex items-center justify-center shrink-0 text-[#6C1530] dark:text-[#FFB2BF]">
            <CrystalSlotIcon iconKey="worship" className="text-[18px]" />
          </span>
          <span className="text-xs sm:text-sm font-bold text-[#1C1B1C] dark:text-[#E6E1E2] truncate">
            {lang === 'ar'
              ? `صلاة ${prayerLabelMap[prayerInfo.nextPrayerName]} ${nextPrayerTimeLabel}`
              : `${prayerLabelMap[prayerInfo.nextPrayerName]} ${nextPrayerTimeLabel}`}
          </span>
          <span className="text-xs font-mono font-bold text-[#6C1530] dark:text-[#FFB2BF] tabular-nums shrink-0">
            · {activePrayerCountdown}
          </span>
        </button>

        <button
          type="button"
          onClick={() => void handleQuickDetectLocation()}
          disabled={locatingHome}
          title={lang === 'ar' ? 'تحديث الموقع بدقة GPS' : 'Update location via GPS'}
          className="min-h-[36px] px-3 rounded-full bg-[#F7F2F3] dark:bg-white/8 text-[11px] font-bold text-[#276866] dark:text-[#93D2CF] hover:bg-[#AEEEEB]/55 dark:hover:bg-[#00504E]/55 flex items-center gap-1.5 shrink-0 transition-colors"
        >
          {locatingHome ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <MapPin className="w-3.5 h-3.5" />
          )}
          <span className="max-w-[130px] truncate">
            {lang === 'ar' ? savedLocation.labelAr : savedLocation.labelEn}
          </span>
          {savedLocation.source === 'gps' && (
            <span className="text-[10px] font-bold shrink-0">· GPS</span>
          )}
        </button>
      </section>

      {!Capacitor.isNativePlatform() &&
        appDownloadConfig &&
        isAppDownloadAvailable(appDownloadConfig) &&
        onDownloadApp && (
          <section className="rounded-[28px] bg-[#276866] dark:bg-[#00504E] text-white border border-white/20 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-[0_20px_50px_-14px_rgba(39,104,102,0.35)]">
            <div className="flex items-start gap-3 min-w-0">
              {(() => {
                const appDlIcon = resolveAppIconSlot(navIcons, customIcons, 'appDownload', '');
                if (appDlIcon.hidden) return null;
                return (
                  <div className="w-11 h-11 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0 text-[#AEEEEB]">
                    <CrystalSlotIcon iconKey="appDownload" className="text-[22px]" />
                  </div>
                );
              })()}
              <div className="space-y-1 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-bold">
                    {lang === 'ar' ? 'تطبيق نور للأندرويد' : 'Nour Android App'}
                  </h2>
                  <span className="text-[11px] font-bold text-[#AEEEEB] tabular-nums">
                    v{appDownloadConfig.versionLabel}
                  </span>
                </div>
                <p className="text-xs text-white/85 leading-relaxed">
                  {lang === 'ar' ? appDownloadConfig.notesAr : appDownloadConfig.notesEn}
                </p>
                {downloadAppError && (
                  <p className="text-[11px] text-[#FFA8B9] font-semibold">{downloadAppError}</p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={downloadingApp}
                onClick={onDownloadApp}
                className="min-h-[44px] px-5 rounded-full bg-white text-[#276866] text-xs font-bold flex items-center justify-center gap-2 hover:brightness-105 transition-all shrink-0 disabled:opacity-70 shadow-sm"
              >
                {downloadingApp ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                <span>
                  {downloadingApp
                    ? lang === 'ar'
                      ? 'جاري فتح الرابط...'
                      : 'Opening Link...'
                    : lang === 'ar'
                    ? 'تحميل التطبيق الآن'
                    : 'Download App'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => void shareNourApp(lang, appDownloadConfig)}
                className="min-h-[44px] px-4 rounded-full bg-white/15 border border-white/25 text-white text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-white/25 transition-colors shrink-0"
              >
                <Share2 className="w-4 h-4 text-[#AEEEEB]" />
                <span>{lang === 'ar' ? 'مشاركة التطبيق' : 'Share App'}</span>
              </button>
            </div>
          </section>
        )}

      {locationError && (
        <div
          role="alert"
          className="rounded-2xl bg-[#FFDAD6]/80 dark:bg-[#93000A]/35 border border-[#BA1A1A]/25 px-3.5 py-2.5 flex items-center justify-between gap-2 text-[11px]"
        >
          <span className="flex items-center gap-1.5 text-[#93000A] dark:text-[#FFDAD6] font-semibold">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{locationError}</span>
          </span>
          <button
            type="button"
            onClick={() => void handleQuickDetectLocation()}
            className="font-bold text-[#6C1530] dark:text-[#FFB2BF] underline shrink-0 whitespace-nowrap"
          >
            {lang === 'ar' ? 'إعادة المحاولة' : 'Retry'}
          </button>
        </div>
      )}

      {/* 3. Primary Fold: Continue Reading Crystal Hero + Last Listened & Verse of the Day */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="relative overflow-hidden lg:col-span-7 rounded-[28px] bg-white/94 dark:bg-[#1C1B1C]/92 backdrop-blur-xl card-lift border border-[#6C1530]/20 dark:border-[#FFB2BF]/25 shadow-[0_24px_50px_-14px_rgba(108,21,48,0.16)] dark:shadow-[0_24px_50px_-12px_rgba(0,0,0,0.58)] p-5 sm:p-7 flex flex-col justify-between gap-4">
          {/* Top specular edge & diagonal crystal sheen */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-[#6C1530]/25 dark:via-white/30 to-transparent"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#6C1530]/[0.05] via-transparent to-[#276866]/[0.06] dark:from-[#8A2D46]/[0.16] dark:via-transparent dark:to-[#00504E]/[0.14]"
          />

          {/* Slow rotating octagonal geometric watermark */}
          <svg
            viewBox="0 0 120 120"
            aria-hidden="true"
            className="octagon-orbit w-44 h-44 text-[#6C1530]/[0.07] dark:text-[#FFB2BF]/[0.09] absolute -top-10 -end-10 pointer-events-none"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.2"
          >
            <polygon points="60,6 98,22 114,60 98,98 60,114 22,98 6,60 22,22" />
            <polygon points="60,18 89,31 102,60 89,89 60,102 31,89 18,60 31,31" />
            <circle cx="60" cy="60" r="22" />
          </svg>

          <div className="relative z-10 flex items-start justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <div className="flex items-center gap-2">
                <span className="inline-block w-1.5 h-4 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF]" aria-hidden="true" />
                <p className="text-xs font-bold text-[#6C1530] dark:text-[#FFB2BF]">
                  {copy.continueReading}
                </p>
              </div>
              <h2 className="font-quran text-3xl sm:text-4xl font-bold text-[#1C1B1C] dark:text-[#E6E1E2] text-balance leading-snug">
                {currentChapter
                  ? lang === 'ar'
                    ? `سورة ${currentChapter.name_arabic}`
                    : `Surah ${currentChapter.name_simple}`
                  : lang === 'ar'
                  ? 'سورة الفاتحة'
                  : 'Surah Al-Fatihah'}
              </h2>
              <p className="text-xs sm:text-sm text-[#554245] dark:text-[#DBC0C3] tabular-nums">
                {copy.page} {formatNumber(profile.lastReadPage, lang)} · {copy.ayah}{' '}
                {formatNumber(profile.lastReadAyah, lang)} ·{' '}
                {lang === 'ar'
                  ? `الجزء ${formatNumber(Math.min(30, Math.ceil(profile.lastReadPage / 20)), lang)}`
                  : `Juz ${Math.min(30, Math.ceil(profile.lastReadPage / 20))}`}
              </p>
            </div>

            {/* Luminous Crystal Progress Ring */}
            <div className="relative w-16 h-16 sm:w-[70px] sm:h-[70px] shrink-0 flex items-center justify-center">
              <svg
                className="w-full h-full -rotate-90 drop-shadow-[0_0_8px_rgba(108,21,48,0.18)] dark:drop-shadow-[0_0_8px_rgba(255,178,191,0.28)]"
                viewBox="0 0 64 64"
                aria-hidden="true"
              >
                <circle
                  cx="32"
                  cy="32"
                  r="26"
                  fill="none"
                  className="stroke-[#DBC0C3]/45 dark:stroke-[#554245]/45"
                  strokeWidth="5"
                />
                <circle
                  cx="32"
                  cy="32"
                  r="26"
                  fill="none"
                  className="stroke-[#6C1530] dark:stroke-[#FFB2BF] transition-[stroke-dashoffset] duration-700 ease-out"
                  strokeWidth="5"
                  strokeDasharray={2 * Math.PI * 26}
                  strokeDashoffset={2 * Math.PI * 26 * (1 - khatmaPct / 100)}
                  strokeLinecap="round"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
                <span className="text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2] tabular-nums">
                  {formatNumber(khatmaPct, lang)}%
                </span>
                <span className="text-[9px] text-[#554245] dark:text-[#DBC0C3] mt-0.5">
                  {lang === 'ar' ? 'الختمة' : 'Khatma'}
                </span>
              </div>
            </div>
          </div>

          {/* Live Current Ayah Snippet */}
          {readingVerse && (
            <button
              type="button"
              onClick={() => onOpenMushafPage(profile.lastReadPage)}
              className="relative z-10 w-full text-start rounded-2xl bg-[#F7F2F3]/85 dark:bg-[#201F20]/80 border border-[#DBC0C3]/65 dark:border-[#554245]/50 px-4 py-3 hover:border-[#6C1530]/40 dark:hover:border-[#FFB2BF]/45 transition-colors group"
            >
              <p
                className="font-quran text-lg sm:text-xl leading-[2] text-[#1C1B1C] dark:text-[#E6E1E2] line-clamp-2 group-hover:text-[#6C1530] dark:group-hover:text-[#FFB2BF] transition-colors"
                dir="rtl"
              >
                ﴿{readingVerse.text_uthmani}﴾
              </p>
              <p className="mt-1 text-[11px] font-medium text-[#276866] dark:text-[#93D2CF] tabular-nums flex items-center justify-between gap-2">
                <span>
                  {lang === 'ar'
                    ? `آية ${formatNumber(readingVerse.verse_number, lang)}`
                    : `Ayah ${readingVerse.verse_number}`}
                </span>
                <span className="opacity-80 group-hover:opacity-100">
                  {lang === 'ar' ? 'فتح الصفحة في المصحف ←' : 'Open Mushaf →'}
                </span>
              </p>
            </button>
          )}

          <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#DBC0C3]/50 dark:border-[#554245]/45">
            <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => onOpenMushafPage(profile.lastReadPage)}
                className="min-h-[46px] flex-1 sm:flex-initial px-5 rounded-full bg-[#6C1530] text-white dark:bg-[#FFB2BF] dark:text-[#620C29] text-xs sm:text-sm font-bold flex items-center justify-center gap-2 hover:brightness-105 transition-all shadow-[0_8px_20px_-6px_rgba(108,21,48,0.45)] dark:shadow-[0_8px_20px_-6px_rgba(255,178,191,0.35)] whitespace-nowrap"
              >
                <BookOpen className="w-4 h-4 shrink-0" />
                <span>{lang === 'ar' ? 'ابدأ القراءة' : 'Start Reading'}</span>
                {lang === 'ar' ? <ArrowLeft className="w-4 h-4 shrink-0" /> : <ArrowRight className="w-4 h-4 shrink-0" />}
              </button>

              <button
                type="button"
                onClick={() => onOpenMushafPage(Math.max(1, profile.khatmaCurrentPage))}
                className="min-h-[46px] px-4 rounded-full bg-[#AEEEEB]/60 hover:bg-[#AEEEEB]/85 text-[#276866] border border-[#276866]/20 dark:bg-[#2B292B]/85 dark:hover:bg-[#363435] dark:text-[#93D2CF] dark:border-[#554245]/60 text-xs font-bold flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                <Calendar className="w-4 h-4 shrink-0" />
                <span>
                  {lang === 'ar'
                    ? `ورد اليوم (ص ${formatNumber(profile.khatmaCurrentPage, lang)})`
                    : `Daily Wird (p. ${profile.khatmaCurrentPage})`}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Paired Secondary Crystal Card: Last Listened + Verse of the Day */}
        <div className="lg:col-span-5 rounded-[28px] bg-white/86 dark:bg-[#1C1B1C]/88 backdrop-blur-xl card-lift border border-white/90 dark:border-white/12 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.12)] p-5 sm:p-6 flex flex-col justify-between gap-4">
          {lastListened && (
            <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#DBC0C3]/40 dark:border-white/10">
              <div className="flex items-center gap-3 min-w-0">
                <ReciterAvatar
                  name={lastListened.reciterName || lastListened.subtitle}
                  reciterId={lastListened.reciterId}
                  size="md"
                  active
                />
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-[#276866] dark:text-[#93D2CF]">
                    {lang === 'ar' ? 'آخر استماع' : 'Last Listened'}
                  </p>
                  <p className="text-sm font-bold text-[#1C1B1C] dark:text-[#E6E1E2] truncate">{lastListened.title}</p>
                  <p className="text-xs text-[#554245] dark:text-[#DBC0C3] truncate">
                    {lastListened.reciterName || lastListened.subtitle}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onResumeLastListened(lastListened)}
                aria-label={lang === 'ar' ? 'متابعة الاستماع' : 'Resume'}
                className="w-11 h-11 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] flex items-center justify-center shrink-0 hover:brightness-105 shadow-md transition-all"
              >
                <Play className="w-4 h-4 fill-current" />
              </button>
            </div>
          )}

          <div className="space-y-2 flex-1 flex flex-col justify-center">
            <p className="text-xs font-bold text-[#276866] dark:text-[#93D2CF]">{copy.verseOfTheDay}</p>
            {votd ? (
              <button
                type="button"
                onClick={() => onOpenMushafPage(votd.pageNumber)}
                className="text-start space-y-2 group w-full"
              >
                <p className="font-quran text-xl leading-[2.05] text-[#1C1B1C] dark:text-[#E6E1E2] group-hover:text-[#6C1530] dark:group-hover:text-[#FFB2BF] transition-colors">
                  {votd.text}
                </p>
                <p className="text-[11px] text-[#554245] dark:text-[#DBC0C3] tabular-nums">
                  {votd.verseKey} · {copy.page} {formatNumber(votd.pageNumber, lang)}
                </p>
              </button>
            ) : (
              <div className="flex items-center gap-2 text-xs text-[#554245] dark:text-[#DBC0C3]">
                <Loader2 className="w-4 h-4 animate-spin text-[#6C1530] dark:text-[#FFB2BF] shrink-0" />
                <span>{lang === 'ar' ? 'جارٍ تحميل آية اليوم...' : 'Loading verse of the day...'}</span>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 4. Top Reciters Carousel */}
      {featuredReciters.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-base font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
              {lang === 'ar' ? 'أشهر القراء' : 'Top Reciters'}
            </h2>
            <a
              href="/recitations"
              onClick={(e) => handleLinkNav(e, 'listen', '/recitations')}
              className="text-xs font-bold text-[#6C1530] dark:text-[#FFB2BF] hover:underline"
            >
              {lang === 'ar' ? 'عرض الكل ←' : 'View All →'}
            </a>
          </div>
          <div className="flex items-start gap-3.5 overflow-x-auto pb-1 px-1 no-scrollbar">
            {featuredReciters.map((rec) => {
              const shortName = rec.name.replace(/^(الشيخ|القارئ)\s+/, '').trim();
              return (
                <button
                  key={rec.id}
                  type="button"
                  onClick={() =>
                    onOpenReciter
                      ? onOpenReciter(rec.id)
                      : onNavigateTab('listen', '/recitations')
                  }
                  className="flex flex-col items-center gap-1.5 w-20 shrink-0 group text-center"
                >
                  <ReciterAvatar
                    name={rec.name}
                    reciterId={rec.id}
                    size="lg"
                    className="group-hover:scale-105 group-hover:border-[#6C1530] dark:group-hover:border-[#FFB2BF]"
                  />
                  <span className="text-[11px] font-semibold leading-snug line-clamp-2 text-[#1C1B1C] dark:text-[#E6E1E2] group-hover:text-[#6C1530] dark:group-hover:text-[#FFB2BF]">
                    {shortName}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* 5. Crystal Quick Access & Selected Surahs Row */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-base font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
            {lang === 'ar' ? 'وصول سريع وسور مختارة' : 'Quick Access & Surahs'}
          </h2>
          <a
            href="/quran"
            onClick={(e) => handleLinkNav(e, 'quran', '/quran')}
            className="text-xs font-bold text-[#6C1530] dark:text-[#FFB2BF] hover:underline"
          >
            {lang === 'ar' ? 'فهرس السور ←' : 'All Surahs →'}
          </a>
        </div>
        <div className="flex items-stretch gap-2.5 overflow-x-auto pb-1 px-1 no-scrollbar lg:grid lg:grid-cols-4 lg:overflow-visible">
          {quickDestinations.map((item, idx) => {
            const iconKeyMap: Record<string, string> = {
              tafsir: 'tafsir',
              radios: 'radios',
              ruqyah: 'adhkar',
              library: 'library',
              qibla: 'qibla',
              ai_assistant: 'assistant',
              baqarah: 'quran',
              kahf: 'quran',
              yasin: 'quran',
              mulk: 'quran',
            };
            const slot = resolveAppIconSlot(
              navIcons,
              customIcons,
              iconKeyMap[item.id] || item.id,
              item.id === 'ai_assistant' ? assistantEmblemUrl : ''
            );
            const isTealTile = idx % 2 === 1;
            return (
              <button
                key={item.id}
                type="button"
                onClick={item.action}
                className="min-w-[162px] lg:min-w-0 min-h-[74px] rounded-[24px] bg-white/86 dark:bg-[#1C1B1C]/86 backdrop-blur-xl card-lift border border-white/90 dark:border-white/12 shadow-[0_12px_30px_-12px_rgba(108,21,48,0.1)] px-3.5 py-3 flex items-center gap-3 text-start hover:border-[#6C1530]/40 dark:hover:border-[#FFB2BF]/40 transition-colors shrink-0"
              >
                {!slot.hidden && (
                  <span
                    className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 overflow-hidden ${
                      isTealTile
                        ? 'bg-[#AEEEEB] dark:bg-[#00504E]/65 text-[#2E6E6C] dark:text-[#93D2CF]'
                        : 'bg-[#F8DCDF] dark:bg-[#8A2D46]/55 text-[#6C1530] dark:text-[#FFB2BF]'
                    }`}
                  >
                    {item.id === 'ai_assistant' ? (
                      <img
                        src={slot.src || assistantEmblemUrl}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <CrystalSlotIcon iconKey={item.id} className="text-[21px]" />
                    )}
                  </span>
                )}
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-bold text-[#1C1B1C] dark:text-[#E6E1E2] truncate">{item.title}</p>
                  <p className="text-[11px] text-[#554245] dark:text-[#DBC0C3] truncate">{item.meta}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 6. Unified Crystal Daily Tracker Card (Khatma / Memorization / Weekly Activity) */}
      <section className="rounded-[28px] bg-white/86 dark:bg-[#1C1B1C]/88 backdrop-blur-xl card-lift border border-white/90 dark:border-white/12 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.12)] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <h2 className="text-base font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
              {lang === 'ar' ? 'متابعة الختمة والنشاط' : 'Khatma, Memorization & Activity'}
            </h2>
            <span className="px-2.5 py-0.5 rounded-full bg-[#AEEEEB] dark:bg-[#00504E] text-[#2E6E6C] dark:text-[#93D2CF] text-[11px] font-bold">
              {lang === 'ar' ? `خطة ${formatNumber(profile.khatmaTargetDays, lang)} يوم` : `${profile.khatmaTargetDays}d Plan`}
            </span>
          </div>
          <div className="flex p-1 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/35 dark:border-white/10">
            {(
              [
                { id: 'khatma', label: copy.khatmaPlan },
                { id: 'memorization', label: copy.memorization },
                { id: 'weekly', label: copy.weeklyActivity },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTrackerTab(tab.id)}
                className={`min-h-[36px] px-3.5 py-1 rounded-full text-xs font-bold transition-all whitespace-nowrap ${
                  trackerTab === tab.id
                    ? 'bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] shadow-xs'
                    : 'text-[#554245] dark:text-[#DBC0C3] hover:text-[#6C1530] dark:hover:text-[#FFB2BF]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {trackerTab === 'khatma' && (
          <div className="space-y-4">
            <progress
              value={khatmaPct}
              max={100}
              className="crystal-download-progress w-full h-2.5 rounded-full overflow-hidden block"
            />

            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="p-3 rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20]">
                <p className="text-lg font-bold text-[#6C1530] dark:text-[#FFB2BF] tabular-nums">{formatNumber(dailyPortion, lang)}</p>
                <p className="text-[11px] text-[#554245] dark:text-[#DBC0C3]">{copy.pagesPerDay}</p>
              </div>
              <div className="p-3 rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20] flex flex-col items-center">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onUpdateKhatma(profile.khatmaTargetDays, -1)}
                    disabled={profile.khatmaCurrentPage <= 1}
                    aria-label={lang === 'ar' ? 'إنقاص صفحة' : 'Previous page'}
                    className="w-7 h-7 rounded-full border border-[#DBC0C3]/55 dark:border-white/15 text-sm font-bold disabled:opacity-35 hover:bg-[#F8DCDF]/60"
                  >
                    -
                  </button>
                  <p className="text-lg font-bold text-[#1C1B1C] dark:text-[#E6E1E2] tabular-nums">{formatNumber(profile.khatmaCurrentPage, lang)}</p>
                  <button
                    type="button"
                    onClick={() => onUpdateKhatma(profile.khatmaTargetDays, 1)}
                    disabled={profile.khatmaCurrentPage >= 604}
                    aria-label={lang === 'ar' ? 'زيادة صفحة' : 'Next page'}
                    className="w-7 h-7 rounded-full border border-[#DBC0C3]/55 dark:border-white/15 text-sm font-bold disabled:opacity-35 hover:bg-[#F8DCDF]/60"
                  >
                    +
                  </button>
                </div>
                <p className="text-[11px] text-[#554245] dark:text-[#DBC0C3]">{copy.page}</p>
              </div>
              <div className="p-3 rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20]">
                <p className="text-lg font-bold text-[#276866] dark:text-[#93D2CF] tabular-nums">{formatNumber(daysRemaining, lang)}</p>
                <p className="text-[11px] text-[#554245] dark:text-[#DBC0C3]">{copy.daysRemaining}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#DBC0C3]/35 dark:border-white/10">
              <div className="flex flex-wrap items-center gap-1.5">
                {[15, 30, 60, 90].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => onUpdateKhatma(d)}
                    className={`min-h-[36px] px-3.5 rounded-full text-xs font-bold transition-colors whitespace-nowrap ${
                      profile.khatmaTargetDays === d
                        ? 'bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29]'
                        : 'bg-[#F7F2F3] dark:bg-[#201F20] text-[#554245] dark:text-[#DBC0C3] hover:bg-[#F8DCDF]/55'
                    }`}
                  >
                    {formatNumber(d, lang)} {lang === 'ar' ? 'يوم' : 'd'}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenMushafPage(Math.max(1, profile.khatmaCurrentPage))}
                  className="min-h-[42px] px-4 rounded-full border border-[#DBC0C3]/55 dark:border-white/15 bg-white/80 dark:bg-white/5 text-xs font-bold hover:bg-[#F8DCDF]/45 whitespace-nowrap"
                >
                  {lang === 'ar' ? `ص ${formatNumber(profile.khatmaCurrentPage, lang)}–${formatNumber(khatmaWirdEnd, lang)}` : `p. ${profile.khatmaCurrentPage}–${khatmaWirdEnd}`}
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateKhatma(profile.khatmaTargetDays, dailyPortion)}
                  className="min-h-[42px] px-5 rounded-full bg-[#276866] dark:bg-[#93D2CF] text-white dark:text-[#003736] text-xs font-bold hover:brightness-105 transition-all whitespace-nowrap shadow-sm"
                >
                  {copy.logTodayPages} (+{formatNumber(dailyPortion, lang)})
                </button>
              </div>
            </div>
          </div>
        )}

        {trackerTab === 'memorization' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-[#554245] dark:text-[#DBC0C3] tabular-nums">
                {copy.reviewDue}: {formatNumber(memorizationItems.length, lang)}
              </p>
              <button
                type="button"
                onClick={() => setMemOpen(!memOpen)}
                className="min-h-[40px] px-4 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] text-xs font-bold flex items-center gap-1.5 hover:brightness-105 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{memOpen ? (lang === 'ar' ? 'إغلاق' : 'Close') : copy.addMemorization}</span>
              </button>
            </div>

            {memOpen ? (
              <div className="space-y-3 p-4 rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20]">
                <div className="grid grid-cols-3 gap-2">
                  <select
                    value={memSurah}
                    onChange={(e) => setMemSurah(Number(e.target.value))}
                    aria-label={lang === 'ar' ? 'اختر السورة للحفظ' : 'Select surah for memorization'}
                    className="col-span-3 sm:col-span-1 min-h-[42px] px-2.5 rounded-xl bg-white dark:bg-[#1C1B1C] border border-[#DBC0C3]/50 dark:border-white/12 text-xs"
                  >
                    {chapters.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.id}. {lang === 'ar' ? c.name_arabic : c.name_simple}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    value={memStart}
                    onChange={(e) => setMemStart(Math.max(1, Number(e.target.value)))}
                    aria-label={lang === 'ar' ? 'من آية' : 'From Ayah'}
                    className="min-h-[42px] px-3 rounded-xl bg-white dark:bg-[#1C1B1C] border border-[#DBC0C3]/50 dark:border-white/12 text-xs tabular-nums"
                  />
                  <input
                    type="number"
                    min={memStart}
                    value={memEnd}
                    onChange={(e) => setMemEnd(Math.max(memStart, Number(e.target.value)))}
                    aria-label={lang === 'ar' ? 'إلى آية' : 'To Ayah'}
                    className="min-h-[42px] px-3 rounded-xl bg-white dark:bg-[#1C1B1C] border border-[#DBC0C3]/50 dark:border-white/12 text-xs tabular-nums"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setHideVerses(!hideVerses)}
                    className="min-h-[38px] px-3 rounded-full border border-[#DBC0C3]/55 dark:border-white/15 bg-white/80 dark:bg-white/5 text-xs font-semibold flex items-center gap-1.5"
                  >
                    {hideVerses ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    <span>{hideVerses ? copy.showVerses : copy.hideVerses}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRepeatCount((c) => c + 1)}
                    className="min-h-[38px] px-3 rounded-full border border-[#276866]/35 dark:border-[#93D2CF]/35 text-xs font-semibold text-[#276866] dark:text-[#93D2CF] flex items-center gap-1.5 tabular-nums"
                  >
                    <Repeat className="w-3.5 h-3.5" />
                    <span>
                      {copy.repeat}: {formatNumber(repeatCount, lang)}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onAddMemorization(memSurah, memStart, memEnd);
                      setMemOpen(false);
                    }}
                    className="min-h-[38px] px-4 rounded-full bg-[#276866] dark:bg-[#93D2CF] text-white dark:text-[#003736] text-xs font-bold"
                  >
                    {lang === 'ar' ? 'حفظ في الجدول' : 'Save Schedule'}
                  </button>
                </div>

                <div className="space-y-2 max-h-40 overflow-y-auto pt-1" dir="rtl">
                  {memVerses.map((v) => (
                    <p
                      key={v.verse_key}
                      onClick={() => setHideVerses(false)}
                      className={`font-quran text-lg leading-loose px-2 py-1 rounded-lg transition-all cursor-pointer ${
                        hideVerses ? 'blur-sm select-none bg-[#6C1530]/10 dark:bg-[#FFB2BF]/10' : ''
                      }`}
                    >
                      {v.text_uthmani} ({v.verse_number})
                    </p>
                  ))}
                </div>
              </div>
            ) : memorizationItems.length === 0 ? (
              <p className="text-xs text-[#554245] dark:text-[#DBC0C3] py-4 text-center">
                {lang === 'ar'
                  ? 'أضف نطاق آيات لبدء خطة الحفظ بالتكرار المتباعد.'
                  : 'Add a verse range to start spaced-repetition memorization.'}
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-52 overflow-y-auto">
                {memorizationItems.map((item) => {
                  const ch = chapters.find((c) => c.id === item.surahNumber);
                  const isReviewing = activeReview?.id === item.id;
                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-[#DBC0C3]/40 dark:border-white/10 bg-[#F7F2F3] dark:bg-[#201F20] p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold">
                          {ch ? (lang === 'ar' ? ch.name_arabic : ch.name_simple) : item.surahNumber} ·{' '}
                          {item.startAyah}-{item.endAyah}
                        </span>
                        <button
                          type="button"
                          onClick={() => setActiveReview(isReviewing ? null : item)}
                          className="text-[#6C1530] dark:text-[#FFB2BF] font-semibold"
                        >
                          {item.nextReviewDate}
                        </button>
                      </div>
                      <div className="flex gap-2">
                        {(['hard', 'good', 'easy'] as const).map((rating) => (
                          <button
                            key={rating}
                            type="button"
                            onClick={() => onReviewMemorization(item, rating)}
                            className="min-h-[34px] flex-1 py-1 rounded-full border border-[#DBC0C3]/55 dark:border-white/12 bg-white/80 dark:bg-white/5 text-xs font-semibold hover:bg-[#6C1530] hover:text-white dark:hover:bg-[#FFB2BF] dark:hover:text-[#620C29] transition-colors"
                          >
                            {copy[rating]}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {trackerTab === 'weekly' && (
          <div className="flex flex-wrap items-center justify-between gap-5 pt-1">
            <div className="space-y-1 min-w-[160px]">
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-bold text-[#6C1530] dark:text-[#FFB2BF] tabular-nums">
                  {formatNumber(profile.weeklyPages.reduce((s, n) => s + n, 0), lang)}
                </span>
                <span className="text-xs text-[#554245] dark:text-[#DBC0C3]">
                  {copy.page} ·{' '}
                  {lang === 'ar'
                    ? `الجزء ${formatNumber(Math.min(30, Math.ceil(profile.lastReadPage / 20)), lang)} من ٣٠`
                    : `Juz ${Math.min(30, Math.ceil(profile.lastReadPage / 20))} of 30`}
                </span>
              </div>
            </div>

            <div className="flex items-end gap-2 sm:gap-3 h-20 flex-1 max-w-md justify-end">
              {profile.weeklyPages.map((val, idx) => {
                const maxW = Math.max(8, ...profile.weeklyPages);
                const hPct = Math.max(15, Math.round((val / maxW) * 100));
                const dayShort = (lang === 'ar' ? ['س', 'ح', 'ن', 'ث', 'ر', 'خ', 'ج'] : ['S', 'M', 'T', 'W', 'T', 'F', 'S'])[idx];
                return (
                  <div key={idx} className="flex flex-col items-center gap-1.5 h-full justify-end flex-1 max-w-[36px]">
                    <div className="w-5 sm:w-6 flex-1 rounded-full bg-[#F8DCDF]/65 dark:bg-white/10 p-0.5 flex items-end overflow-hidden">
                      <div
                        className="w-full rounded-full bg-gradient-to-t from-[#6C1530] to-[#276866] dark:from-[#FFB2BF] dark:to-[#93D2CF] transition-all duration-300"
                        style={{ height: `${hPct}%` }}
                      />
                    </div>
                    <span className="text-[11px] font-bold text-[#554245] dark:text-[#DBC0C3]">
                      {dayShort}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
});

