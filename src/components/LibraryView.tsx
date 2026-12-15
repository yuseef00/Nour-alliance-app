import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  Download,
  FolderDown,
  HardDrive,
  Headphones,
  Heart,
  Mic,
  Pause,
  Play,
  Radio,
  Search,
  Sparkles,
  Star,
  Target,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import {
  AppTab,
  AudioTrack,
  Chapter,
  CustomIconRecord,
  FavoriteRadio,
  Language,
  LastListenedInfo,
  MemorizationItem,
  NavIconsConfig,
  RadioStation,
  Reciter,
  VerseBookmark,
} from '../types/nour';
import { formatNumber, t } from '../i18n/translations';
import {
  clearCachedMushafPages,
  downloadMushafRangeOffline,
  fetchVerseByKey,
  getCachedMushafPagesCount,
  isBuiltInQuranReady,
  stripArabicDiacritics,
} from '../services/quranApi';
import {
  clearAllOfflineAudio,
  downloadSurahToDevice,
  fetchReciters,
  getOfflineAudioTotalBytes,
  getOfflineTracksMeta,
  OFFLINE_UPDATED_EVENT,
  OfflineTrackMeta,
  removeOfflineAudio,
} from '../services/mp3QuranApi';
import { resolveAppIconSlot } from '../services/firebase';
import { ReciterAvatar } from './ReciterAvatar';
import { CrystalSlotIcon } from './CrystalSymbolIcon';
import type { WorshipSectionTab } from './WorshipView';
import crystalBackdropImg from '../assets/images/crystal_player_backdrop_1796480054499.jpg';

type LibrarySubTab = 'overview' | 'saved' | 'offline';

interface LibraryViewProps {
  lang: Language;
  chapters: Chapter[];
  activeTrack: AudioTrack | null;
  isPlaying: boolean;
  lastListened: LastListenedInfo | null;
  bookmarks?: VerseBookmark[];
  memorizationItems?: MemorizationItem[];
  favoriteRadios?: FavoriteRadio[];
  favoriteReciterIds?: number[];
  navIcons?: NavIconsConfig;
  customIcons?: CustomIconRecord[];
  onPlayTrack: (track: AudioTrack) => void;
  onTogglePlayPause: () => void;
  onOpenMushafPage: (page: number) => void;
  onNavigateTab: (tab: AppTab, targetPath?: string) => void;
  onOpenWorshipSection?: (section: WorshipSectionTab) => void;
  onRemoveBookmark?: (verseKey: string) => void;
  onToggleFavoriteRadio?: (radio: RadioStation) => void;
  onToggleFavoriteReciter?: (reciterId: number) => void;
  onOpenReciter?: (reciterId: number) => void;
  onRequireAuthForUsage?: (titleAr: string, titleEn: string, descAr: string, descEn: string) => boolean;
}

function formatBytes(bytes: number, lang: Language): string {
  if (!bytes || bytes <= 0) return lang === 'ar' ? 'محفوظ' : 'Saved';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const LibraryView: React.FC<LibraryViewProps> = React.memo(({
  lang,
  chapters,
  activeTrack,
  isPlaying,
  lastListened,
  bookmarks = [],
  memorizationItems = [],
  favoriteRadios = [],
  favoriteReciterIds = [],
  navIcons,
  customIcons,
  onPlayTrack,
  onTogglePlayPause,
  onOpenMushafPage,
  onNavigateTab,
  onOpenWorshipSection,
  onRemoveBookmark,
  onToggleFavoriteRadio,
  onToggleFavoriteReciter,
  onOpenReciter,
  onRequireAuthForUsage,
}) => {
  const copy = t(lang);
  const libraryHeaderIcon = resolveAppIconSlot(navIcons, customIcons, 'library', '');
  const [subTab, setSubTab] = useState<LibrarySubTab>('overview');

  // Offline Mushaf & Audio state
  const [cachedPagesCount, setCachedPagesCount] = useState(0);
  const [offlineTracks, setOfflineTracks] = useState<OfflineTrackMeta[]>(() => getOfflineTracksMeta());
  const [totalBytes, setTotalBytes] = useState(() => getOfflineAudioTotalBytes());
  const [downloadingPack, setDownloadingPack] = useState<'full' | 'juz30' | null>(null);
  const [downloadProgress, setDownloadProgress] = useState({ done: 0, total: 0 });
  const [audioFilter, setAudioFilter] = useState<'all' | 'surah' | 'ayah'>('all');
  const [audioSearch, setAudioSearch] = useState('');
  const [resolvedLastVerseText, setResolvedLastVerseText] = useState<string>('');
  const [recitersCatalog, setRecitersCatalog] = useState<Reciter[]>([]);
  const [builtInOfflineReady, setBuiltInOfflineReady] = useState(true);
  const [exportingAudioUrl, setExportingAudioUrl] = useState<string | null>(null);
  const [exportAudioNotice, setExportAudioNotice] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const refreshOfflineState = async () => {
    const [pages, ready] = await Promise.all([
      getCachedMushafPagesCount(),
      isBuiltInQuranReady(),
    ]);
    setCachedPagesCount(pages);
    setBuiltInOfflineReady(ready);
    setOfflineTracks(getOfflineTracksMeta());
    setTotalBytes(getOfflineAudioTotalBytes());
  };

  useEffect(() => {
    void refreshOfflineState();
    const onOfflineChange = () => {
      setOfflineTracks(getOfflineTracksMeta());
      setTotalBytes(getOfflineAudioTotalBytes());
    };
    window.addEventListener(OFFLINE_UPDATED_EVENT, onOfflineChange);
    return () => {
      window.removeEventListener(OFFLINE_UPDATED_EVENT, onOfflineChange);
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (favoriteReciterIds.length === 0) return;
    fetchReciters(lang).then(setRecitersCatalog).catch(() => {});
  }, [lang, favoriteReciterIds.length]);

  useEffect(() => {
    if (!lastListened?.verseKey) {
      setResolvedLastVerseText('');
      return;
    }
    if (lastListened.verseText) {
      setResolvedLastVerseText(lastListened.verseText);
      return;
    }
    let cancelled = false;
    fetchVerseByKey(lastListened.verseKey)
      .then((v) => {
        if (!cancelled && v?.text_uthmani) {
          setResolvedLastVerseText(v.text_uthmani);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [lastListened?.verseKey, lastListened?.verseText]);

  const handleDownloadPack = async (pack: 'full' | 'juz30') => {
    if (downloadingPack) return;
    if (
      onRequireAuthForUsage &&
      !onRequireAuthForUsage(
        'تنزيل حزمة المصحف بدون إنترنت',
        'Download Offline Mushaf Pack',
        'سجّل الدخول بحسابك لتحميل صفحات المصحف والتلاوات للاستخدام بدون إنترنت.',
        'Sign in to download Mushaf packs for offline usage.'
      )
    ) {
      return;
    }
    const start = pack === 'juz30' ? 582 : 1;
    const end = 604;
    const controller = new AbortController();
    abortRef.current = controller;
    setDownloadingPack(pack);
    setDownloadProgress({ done: 0, total: end - start + 1 });

    try {
      await downloadMushafRangeOffline(
        start,
        end,
        (done, tot) => setDownloadProgress({ done, total: tot }),
        controller.signal
      );
      await refreshOfflineState();
    } finally {
      setDownloadingPack(null);
      abortRef.current = null;
    }
  };

  const surahCount = useMemo(
    () => offlineTracks.filter((tItem) => (tItem.kind || (tItem.verseKey ? 'ayah' : 'surah')) === 'surah').length,
    [offlineTracks]
  );
  const ayahCount = useMemo(
    () => offlineTracks.filter((tItem) => (tItem.kind || (tItem.verseKey ? 'ayah' : 'surah')) === 'ayah').length,
    [offlineTracks]
  );

  const filteredAudio = useMemo(() => {
    const q = stripArabicDiacritics(audioSearch).toLowerCase().trim();
    return offlineTracks.filter((item) => {
      const kind = item.kind || (item.verseKey ? 'ayah' : 'surah');
      if (audioFilter !== 'all' && kind !== audioFilter) return false;
      if (!q) return true;
      const hay = stripArabicDiacritics(
        `${item.title} ${item.subtitle} ${item.verseText || ''} ${item.verseKey || ''}`
      ).toLowerCase();
      return hay.includes(q);
    });
  }, [offlineTracks, audioFilter, audioSearch]);

  const favoriteRecitersList = useMemo(
    () =>
      favoriteReciterIds.map((id) => {
        const found = recitersCatalog.find((r) => r.id === id);
        return {
          id,
          name: found?.name || (lang === 'ar' ? `قارئ رقم ${id}` : `Reciter #${id}`),
          riwaya: found?.moshaf[0]?.name || '',
        };
      }),
    [favoriteReciterIds, recitersCatalog, lang]
  );

  const mushafPct = Math.min(100, Math.round((cachedPagesCount / 604) * 100));
  const savedTotal = favoriteRecitersList.length + favoriteRadios.length + bookmarks.length + memorizationItems.length;

  const playOfflineItem = (tr: OfflineTrackMeta) => {
    const kind = tr.kind || (tr.verseKey ? 'ayah' : 'surah');
    if (activeTrack?.url === tr.url) {
      onTogglePlayPause();
      return;
    }
    onPlayTrack({
      id: `offline_${tr.url}`,
      type: kind,
      title: tr.title,
      subtitle: tr.subtitle,
      url: tr.url,
      surahNumber: tr.surahNumber,
      ayahNumber: tr.ayahNumber,
      verseKey: tr.verseKey,
      verseText: tr.verseText,
      pageNumber: tr.pageNumber,
      reciterId: tr.reciterId,
      reciterName: tr.reciterName || tr.subtitle,
    });
  };

  const playButtonText =
    activeTrack?.url === lastListened?.url && isPlaying
      ? lang === 'ar'
        ? 'إيقاف مؤقت'
        : 'Pause'
      : lang === 'ar'
      ? 'استئناف الاستماع'
      : 'Resume Listening';

  return (
    <div className="relative isolate space-y-5 pb-4">
      {/* Atmospheric Crystal Backdrop */}
      <div className="fixed inset-0 -z-10 pointer-events-none overflow-hidden" aria-hidden="true">
        <img
          src={crystalBackdropImg}
          alt=""
          className="w-full h-full object-cover opacity-30 dark:opacity-20 blur-md scale-105"
        />
        <div className="absolute inset-0 bg-[#FDF8F9]/75 dark:bg-[#141314]/84 backdrop-blur-[2px]" />
        <div className="absolute -top-24 -end-20 w-72 h-72 rounded-full bg-[#6C1530]/12 dark:bg-[#FFB2BF]/10 blur-3xl" />
        <div className="absolute bottom-12 -start-20 w-72 h-72 rounded-full bg-[#276866]/14 dark:bg-[#93D2CF]/10 blur-3xl" />
      </div>

      {/* Header & Crystal Stats Summary */}
      <div className="flex flex-col gap-3.5 px-1">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h1 className="font-quran text-2xl sm:text-3xl font-bold text-[#1C1B1C] dark:text-[#E6E1E2] truncate">
              {lang === 'ar' ? 'المكتبة والتنزيلات' : 'Library & Offline Vault'}
            </h1>
            <p className="text-xs sm:text-sm text-[#554245] dark:text-[#DBC0C3] tabular-nums">
              {formatNumber(cachedPagesCount, lang)} / {formatNumber(604, lang)} {copy.page}
              <span aria-hidden="true" className="mx-1.5">•</span>
              {formatNumber(offlineTracks.length, lang)} {lang === 'ar' ? 'مقطع محفوظ' : 'offline tracks'}
              <span aria-hidden="true" className="mx-1.5">•</span>
              {formatNumber(savedTotal, lang)} {lang === 'ar' ? 'مفضلة وعلامة' : 'saved'}
            </p>
          </div>

          {!libraryHeaderIcon.hidden && (
            <div className="w-12 h-12 rounded-2xl bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-md border border-white/90 dark:border-white/12 shadow-sm flex items-center justify-center shrink-0 text-[#6C1530] dark:text-[#FFB2BF]">
              <CrystalSlotIcon iconKey="library" filled className="text-[24px]" />
            </div>
          )}
        </div>

        {/* 3-Tab Crystal Segmented Navigation */}
        <nav
          aria-label={lang === 'ar' ? 'تبويبات المكتبة' : 'Library Tabs'}
          className="grid grid-cols-3 gap-1.5 p-1.5 rounded-full bg-white/80 dark:bg-[#1C1B1C]/82 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-sm"
        >
          {(
            [
              { id: 'overview', label: lang === 'ar' ? 'الأقسام' : 'Overview' },
              {
                id: 'saved',
                label:
                  lang === 'ar'
                    ? `المفضلة (${formatNumber(savedTotal, lang)})`
                    : `Saved (${savedTotal})`,
              },
              {
                id: 'offline',
                label:
                  lang === 'ar'
                    ? `التنزيلات (${formatNumber(offlineTracks.length, lang)})`
                    : `Offline (${offlineTracks.length})`,
              },
            ] as const
          ).map((tab) => {
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`min-h-[42px] px-2.5 py-2 rounded-full text-xs font-bold transition-all truncate whitespace-nowrap ${
                  active
                    ? 'bg-[#6C1530] text-white dark:bg-[#FFB2BF] dark:text-[#620C29] shadow-[0_6px_16px_-4px_rgba(108,21,48,0.35)]'
                    : 'text-[#554245] dark:text-[#DBC0C3] hover:text-[#1C1B1C] dark:hover:text-[#E6E1E2]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>
      </div>

      {/* TAB 1: OVERVIEW (Crystal Grouped List + Last Recitation Card) */}
      {subTab === 'overview' && (
        <div className="space-y-5">
          <nav
            aria-label={lang === 'ar' ? 'أقسام المكتبة' : 'Library Sections'}
            className="rounded-[28px] bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.12)] dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.5)] divide-y divide-[#DBC0C3]/40 dark:divide-[#554245]/40 overflow-hidden"
          >
            {[
              {
                id: 'reciters',
                label: lang === 'ar' ? 'القراء والإذاعات المفضلة' : 'Favorite Reciters & Radios',
                count: favoriteRecitersList.length + favoriteRadios.length,
                tone: 'rose' as const,
                Icon: Headphones,
                action: () => setSubTab('saved'),
              },
              {
                id: 'bookmarks',
                label: lang === 'ar' ? 'العلامات والملاحظات والحفظ' : 'Bookmarks, Notes & Memorization',
                count: bookmarks.length + memorizationItems.length,
                tone: 'teal' as const,
                Icon: Bookmark,
                action: () => setSubTab('saved'),
              },
              {
                id: 'downloads',
                label: lang === 'ar' ? 'التنزيلات الصوتية (بدون إنترنت)' : 'Offline Audio Downloads',
                count: offlineTracks.length,
                tone: 'rose' as const,
                Icon: Download,
                action: () => setSubTab('offline'),
              },
              {
                id: 'mushaf_offline',
                label: lang === 'ar' ? 'المصحف الشريف بدون إنترنت' : 'Offline Quran Mushaf',
                count: cachedPagesCount,
                tone: 'teal' as const,
                Icon: BookOpen,
                action: () => setSubTab('offline'),
              },
              {
                id: 'adhkar',
                label: lang === 'ar' ? 'الأذكار والرقية والسبحة' : 'Adhkar, Ruqyah & Tasbih',
                tone: 'rose' as const,
                Icon: Sparkles,
                action: () =>
                  onOpenWorshipSection ? onOpenWorshipSection('adhkar') : onNavigateTab('worship', '/adhkar'),
              },
              {
                id: 'prayer',
                label: lang === 'ar' ? 'مواقيت الصلاة والأذان' : 'Prayer Times & Athan',
                tone: 'teal' as const,
                Icon: Clock,
                action: () =>
                  onOpenWorshipSection ? onOpenWorshipSection('prayer') : onNavigateTab('worship', '/prayer-times'),
              },
              {
                id: 'qibla',
                label: lang === 'ar' ? 'اتجاه القبلة' : 'Qibla Direction',
                tone: 'rose' as const,
                Icon: Compass,
                action: () =>
                  onOpenWorshipSection ? onOpenWorshipSection('qibla') : onNavigateTab('worship', '/prayer-times'),
              },
            ].map((row) => {
              const rowSlotKey: Record<string, string> = {
                reciters: 'listen',
                bookmarks: 'library',
                downloads: 'downloads',
                mushaf_offline: 'quran',
                adhkar: 'adhkar',
                prayer: 'prayerTimes',
                qibla: 'qibla',
              };
              const slot = resolveAppIconSlot(navIcons, customIcons, rowSlotKey[row.id] || row.id, '');
              const isTeal = row.tone === 'teal';
              return (
                <button
                  key={row.id}
                  type="button"
                  onClick={row.action}
                  className="w-full min-h-[58px] px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-start hover:bg-white/95 dark:hover:bg-[#2B292B]/65 transition-colors"
                >
                  <span className="flex items-center gap-3 min-w-0">
                    {!slot.hidden && (
                      <span
                        className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                          isTeal
                            ? 'bg-[#AEEEEB]/75 dark:bg-[#00504E] text-[#2E6E6C] dark:text-[#93D2CF]'
                            : 'bg-[#F8DCDF]/75 dark:bg-[#8A2D46]/40 text-[#6C1530] dark:text-[#FFB2BF]'
                        }`}
                      >
                        <CrystalSlotIcon iconKey={row.id} className="text-[19px]" />
                      </span>
                    )}
                    <span className="text-sm sm:text-[15px] font-bold text-[#1C1B1C] dark:text-[#E6E1E2] truncate">
                      {row.label}
                    </span>
                  </span>
                  <span className="flex items-center gap-2 shrink-0 text-xs text-[#554245] dark:text-[#DBC0C3]">
                    {typeof row.count === 'number' && row.count > 0 && (
                      <span className="px-2.5 py-0.5 rounded-full bg-[#F8DCDF]/75 dark:bg-[#8A2D46]/45 text-[#6C1530] dark:text-[#FFB2BF] font-bold tabular-nums">
                        {formatNumber(row.count, lang)}
                      </span>
                    )}
                    {lang === 'ar' ? (
                      <ChevronLeft className="w-4 h-4 opacity-70" />
                    ) : (
                      <ChevronRight className="w-4 h-4 opacity-70" />
                    )}
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Last Recitation Crystal Card */}
          <article className="rounded-[28px] bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.12)] dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.5)] p-4 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                {lastListened ? (
                  <ReciterAvatar
                    name={lastListened.reciterName || lastListened.subtitle}
                    reciterId={lastListened.reciterId}
                    size="md"
                    active
                  />
                ) : (
                  <span className="w-12 h-12 rounded-full bg-[#AEEEEB]/75 dark:bg-[#00504E] text-[#2E6E6C] dark:text-[#93D2CF] flex items-center justify-center shrink-0">
                    <Headphones className="w-5 h-5" />
                  </span>
                )}
                <div className="min-w-0 space-y-0.5">
                  <p className="text-xs font-bold text-[#276866] dark:text-[#93D2CF] flex items-center gap-1.5">
                    <Headphones className="w-3.5 h-3.5" />
                    <span>
                      {lastListened?.type === 'ayah'
                        ? lang === 'ar'
                          ? 'آخر آية مستمع لها'
                          : 'Last Listened Verse'
                        : lang === 'ar'
                        ? 'آخر تلاوة مستمع لها'
                        : 'Last Listened Recitation'}
                    </span>
                  </p>
                  <h2 className="text-base sm:text-lg font-bold text-[#1C1B1C] dark:text-[#E6E1E2] truncate">
                    {lastListened ? lastListened.title : lang === 'ar' ? 'ابدأ الاستماع للقرآن الكريم' : 'Start Listening'}
                  </h2>
                  {lastListened && (
                    <p className="text-xs text-[#554245] dark:text-[#DBC0C3] truncate">
                      {lastListened.reciterName || lastListened.subtitle}
                      {lastListened.verseKey ? ` · ${lastListened.verseKey}` : ''}
                      {lastListened.pageNumber ? ` · ${copy.page} ${formatNumber(lastListened.pageNumber, lang)}` : ''}
                    </p>
                  )}
                </div>
              </div>

              {lastListened ? (
                <button
                  type="button"
                  onClick={() => {
                    if (activeTrack?.url === lastListened.url) {
                      onTogglePlayPause();
                    } else {
                      onPlayTrack({
                        id: lastListened.trackId,
                        type: lastListened.type,
                        title: lastListened.title,
                        subtitle: lastListened.subtitle,
                        url: lastListened.url,
                        reciterId: lastListened.reciterId,
                        reciterName: lastListened.reciterName,
                        surahNumber: lastListened.surahNumber,
                        ayahNumber: lastListened.ayahNumber,
                        verseKey: lastListened.verseKey,
                        verseText: resolvedLastVerseText || lastListened.verseText,
                        pageNumber: lastListened.pageNumber,
                        moshafServer: lastListened.moshafServer,
                      });
                    }
                  }}
                  aria-label={playButtonText}
                  className="w-11 h-11 rounded-full bg-[#6C1530] hover:bg-[#8A2D46] text-white dark:bg-[#FFB2BF] dark:hover:bg-[#FFA8B9] dark:text-[#620C29] shadow-[0_10px_24px_-6px_rgba(108,21,48,0.34)] flex items-center justify-center shrink-0 active:scale-95 transition-all"
                >
                  {activeTrack?.url === lastListened.url && isPlaying ? (
                    <Pause className="w-4 h-4" />
                  ) : (
                    <Play className="w-4 h-4 fill-current" />
                  )}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onNavigateTab('listen', '/recitations')}
                  className="min-h-[42px] px-4 rounded-full bg-[#6C1530] hover:bg-[#8A2D46] text-white dark:bg-[#FFB2BF] dark:text-[#620C29] text-xs font-bold inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap"
                >
                  <Headphones className="w-3.5 h-3.5" />
                  <span>{lang === 'ar' ? 'تصفح القراء' : 'Browse Reciters'}</span>
                </button>
              )}
            </div>

            {lastListened && (resolvedLastVerseText || lastListened.pageNumber || lastListened.surahNumber) && (
              <div className="space-y-3 pt-1">
                {resolvedLastVerseText && (
                  <div className="rounded-2xl bg-[#F7F2F3]/85 dark:bg-[#201F20]/88 border border-[#DBC0C3]/45 dark:border-white/10 p-3.5">
                    <p className="font-quran text-lg sm:text-xl leading-[2.05] text-[#1C1B1C] dark:text-[#E6E1E2]" dir="rtl">
                      {resolvedLastVerseText}
                    </p>
                  </div>
                )}

                {(lastListened.pageNumber || lastListened.surahNumber) && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const targetPage =
                          lastListened.pageNumber ||
                          chapters.find((c) => c.id === lastListened.surahNumber)?.pages[0] ||
                          1;
                        onOpenMushafPage(targetPage);
                      }}
                      className="min-h-[40px] px-4 rounded-full bg-[#AEEEEB]/75 dark:bg-[#00504E] text-[#2E6E6C] dark:text-[#93D2CF] text-xs font-bold flex items-center gap-1.5 hover:brightness-95 transition-all whitespace-nowrap"
                    >
                      <BookOpen className="w-4 h-4" />
                      <span>{lang === 'ar' ? 'فتح في المصحف' : 'Open in Mushaf'}</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </article>
        </div>
      )}

      {/* TAB 2: SAVED & FAVORITES */}
      {subTab === 'saved' && (
        <div className="space-y-5">
          {/* Favorites Section: Favorite Reciters & Favorite Live Radios */}
          <section className="rounded-[28px] bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.12)] dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.5)] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-10 h-10 rounded-full bg-[#F8DCDF]/75 dark:bg-[#8A2D46]/40 text-[#6C1530] dark:text-[#FFB2BF] flex items-center justify-center shrink-0">
                  <Star className="w-4 h-4" />
                </span>
                <div>
                  <h2 className="text-base font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">{copy.favorites}</h2>
                  <p className="text-xs text-[#554245] dark:text-[#DBC0C3]">
                    {lang === 'ar' ? 'القراء والإذاعات المفضلة لديك' : 'Your favorite reciters and live radio stations'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('listen', '/recitations')}
                className="min-h-[40px] px-4 rounded-full border border-[#DBC0C3]/75 dark:border-[#554245]/75 bg-white/80 dark:bg-[#2B292B]/80 text-xs font-bold text-[#6C1530] dark:text-[#FFB2BF] hover:border-[#6C1530] dark:hover:border-[#FFB2BF] whitespace-nowrap"
              >
                {lang === 'ar' ? 'تصفح القراء' : 'Browse Reciters'}
              </button>
            </div>

            {favoriteRecitersList.length === 0 && favoriteRadios.length === 0 ? (
              <div className="rounded-2xl bg-[#F7F2F3]/85 dark:bg-[#201F20]/85 border border-[#DBC0C3]/40 dark:border-white/10 p-6 flex flex-col items-center text-center gap-2.5">
                <span className="w-11 h-11 rounded-full bg-[#F8DCDF]/75 dark:bg-[#8A2D46]/40 text-[#6C1530] dark:text-[#FFB2BF] flex items-center justify-center">
                  <Star className="w-5 h-5" />
                </span>
                <p className="text-sm font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                  {lang === 'ar' ? 'لا توجد عناصر في المفضلة بعد' : 'No favorites yet'}
                </p>
                <p className="text-xs text-[#554245] dark:text-[#DBC0C3]">
                  {lang === 'ar'
                    ? 'احفظ القراء أو الإذاعات المفضلة لديك لتظهر هنا وتصل إليها بسرعة.'
                    : 'Add a reciter or radio station to favorites so it appears here.'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {favoriteRecitersList.map((rec) => (
                  <div
                    key={`fav_rec_${rec.id}`}
                    className="rounded-2xl card-lift border border-white/90 dark:border-white/10 bg-white/88 dark:bg-[#201F20]/88 p-3.5 flex items-center justify-between gap-3 shadow-xs"
                  >
                    <button
                      type="button"
                      onClick={() => (onOpenReciter ? onOpenReciter(rec.id) : onNavigateTab('listen', '/recitations'))}
                      className="flex items-center gap-3 min-w-0 flex-1 text-start"
                    >
                      <ReciterAvatar name={rec.name} reciterId={rec.id} size="md" />
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#1C1B1C] dark:text-[#E6E1E2] truncate">{rec.name}</p>
                        <p className="text-xs text-[#554245] dark:text-[#DBC0C3] truncate">
                          {rec.riwaya || (lang === 'ar' ? 'قارئ مفضل' : 'Favorite Reciter')}
                        </p>
                      </div>
                    </button>
                    {onToggleFavoriteReciter && (
                      <button
                        type="button"
                        onClick={() => onToggleFavoriteReciter(rec.id)}
                        aria-label={lang === 'ar' ? 'إزالة من المفضلة' : 'Remove favorite reciter'}
                        className="w-11 h-11 rounded-full flex items-center justify-center hover:bg-[#F8DCDF]/60 dark:hover:bg-white/10"
                      >
                        <Star className="w-4 h-4 fill-[#6C1530] text-[#6C1530] dark:fill-[#FFB2BF] dark:text-[#FFB2BF]" />
                      </button>
                    )}
                  </div>
                ))}

                {favoriteRadios.map((rad) => {
                  const isThis = activeTrack?.url === rad.url;
                  return (
                    <div
                      key={rad.id}
                      className={`rounded-2xl card-lift border p-3.5 flex items-center justify-between gap-3 transition-all ${
                        isThis
                          ? 'border-[#6C1530]/45 dark:border-[#FFB2BF]/45 bg-[#F8DCDF]/40 dark:bg-[#8A2D46]/25'
                          : 'border-white/90 dark:border-white/10 bg-white/88 dark:bg-[#201F20]/88'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          if (isThis) onTogglePlayPause();
                          else
                            onPlayTrack({
                              id: `radio_${rad.radioId}`,
                              type: 'radio',
                              title: rad.name,
                              subtitle: copy.radios,
                              url: rad.url,
                            });
                        }}
                        className="flex items-center gap-3 min-w-0 flex-1 text-start"
                      >
                        <span className="w-11 h-11 rounded-full bg-[#AEEEEB]/75 dark:bg-[#00504E] text-[#2E6E6C] dark:text-[#93D2CF] flex items-center justify-center shrink-0">
                          {isThis && isPlaying ? <Pause className="w-4 h-4" /> : <Radio className="w-4 h-4" />}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#1C1B1C] dark:text-[#E6E1E2] truncate">{rad.name}</p>
                          <p className="text-xs text-[#276866] dark:text-[#93D2CF]">
                            {lang === 'ar' ? 'إذاعة مباشرة' : 'Live Radio'}
                          </p>
                        </div>
                      </button>
                      {onToggleFavoriteRadio && (
                        <button
                          type="button"
                          onClick={() => onToggleFavoriteRadio({ id: rad.radioId, name: rad.name, url: rad.url })}
                          aria-label={lang === 'ar' ? 'إزالة الإذاعة من المفضلة' : 'Remove favorite radio'}
                          className="w-11 h-11 rounded-full flex items-center justify-center hover:bg-[#F8DCDF]/60 dark:hover:bg-white/10"
                        >
                          <Heart className="w-4 h-4 fill-[#6C1530] text-[#6C1530] dark:fill-[#FFB2BF] dark:text-[#FFB2BF]" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Bookmarks & Memorization */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <section
              id="library-bookmarks-section"
              className="lg:col-span-7 rounded-[28px] bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.12)] dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.5)] p-5 sm:p-6 space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="w-10 h-10 rounded-full bg-[#AEEEEB]/75 dark:bg-[#00504E] text-[#2E6E6C] dark:text-[#93D2CF] flex items-center justify-center shrink-0">
                    <Bookmark className="w-4 h-4" />
                  </span>
                  <div>
                    <h2 className="text-base font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">{lang === 'ar' ? 'العلامات والملاحظات' : 'Bookmarks & Notes'}</h2>
                    <p className="text-xs text-[#554245] dark:text-[#DBC0C3]">
                      {lang === 'ar' ? 'العلامات المرجعية وملاحظاتك على الآيات' : 'Saved verse bookmarks and study notes'}
                    </p>
                  </div>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-[#F8DCDF]/75 dark:bg-[#8A2D46]/45 text-xs font-bold text-[#6C1530] dark:text-[#FFB2BF] tabular-nums">
                  {formatNumber(bookmarks.length, lang)}
                </span>
              </div>

              {bookmarks.length === 0 ? (
                <div className="rounded-2xl bg-[#F7F2F3]/85 dark:bg-[#201F20]/85 border border-[#DBC0C3]/40 dark:border-white/10 p-6 flex flex-col items-center text-center gap-2.5">
                  <span className="w-11 h-11 rounded-full bg-[#F8DCDF]/75 dark:bg-[#8A2D46]/40 text-[#6C1530] dark:text-[#FFB2BF] flex items-center justify-center">
                    <Bookmark className="w-5 h-5" />
                  </span>
                  <p className="text-xs sm:text-sm font-semibold text-[#554245] dark:text-[#DBC0C3]">
                    {lang === 'ar' ? 'لا توجد عناصر محفوظة بعد' : 'No saved items yet'}
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('quran', '/quran')}
                    className="min-h-[40px] px-5 rounded-full bg-[#6C1530] hover:bg-[#8A2D46] text-white dark:bg-[#FFB2BF] dark:text-[#620C29] text-xs font-bold"
                  >
                    {lang === 'ar' ? 'فتح المصحف' : 'Open Mushaf'}
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5 max-h-72 overflow-y-auto">
                  {bookmarks.map((bm) => {
                    const ch = chapters.find((c) => c.id === bm.surahNumber);
                    return (
                      <div
                        key={bm.id}
                        className="rounded-2xl border border-white/90 dark:border-white/10 bg-white/88 dark:bg-[#201F20]/88 p-3.5 flex items-start justify-between gap-3"
                      >
                        <button
                          type="button"
                          onClick={() => onOpenMushafPage(bm.pageNumber)}
                          className="flex-1 min-w-0 text-start space-y-1"
                        >
                          <p className="text-sm font-bold text-[#6C1530] dark:text-[#FFB2BF]">
                            {ch ? (lang === 'ar' ? `سورة ${ch.name_arabic}` : ch.name_simple) : bm.surahNumber} ·{' '}
                            {copy.ayah} {formatNumber(bm.ayahNumber, lang)} ({copy.page} {formatNumber(bm.pageNumber, lang)})
                          </p>
                          {bm.note && <p className="text-xs text-[#554245] dark:text-[#DBC0C3]">{bm.note}</p>}
                        </button>
                        {onRemoveBookmark && (
                          <button
                            type="button"
                            onClick={() => onRemoveBookmark(bm.verseKey)}
                            aria-label={lang === 'ar' ? 'حذف العلامة' : 'Delete bookmark'}
                            className="w-10 h-10 rounded-full flex items-center justify-center text-[#BA1A1A] dark:text-[#FFB4AB] hover:bg-[#FFDAD6]/60 dark:hover:bg-[#93000A]/30 shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="lg:col-span-5 rounded-[28px] bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.12)] dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.5)] p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="w-10 h-10 rounded-full bg-[#F8DCDF]/75 dark:bg-[#8A2D46]/40 text-[#6C1530] dark:text-[#FFB2BF] flex items-center justify-center shrink-0">
                    <Target className="w-4 h-4" />
                  </span>
                  <div>
                    <h2 className="text-base font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">{copy.memorization}</h2>
                    <p className="text-xs text-[#554245] dark:text-[#DBC0C3]">
                      {lang === 'ar' ? 'مقاطع الحفظ المجدولة للمراجعة' : 'Scheduled memorization ranges'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab('home', '/')}
                  className="text-xs font-bold text-[#6C1530] dark:text-[#FFB2BF] hover:underline"
                >
                  {lang === 'ar' ? 'إدارة' : 'Manage'}
                </button>
              </div>

              {memorizationItems.length === 0 ? (
                <div className="rounded-2xl bg-[#F7F2F3]/85 dark:bg-[#201F20]/85 border border-[#DBC0C3]/40 dark:border-white/10 p-6 flex flex-col items-center text-center gap-2.5">
                  <p className="text-xs sm:text-sm text-[#554245] dark:text-[#DBC0C3]">
                    {lang === 'ar' ? 'لا توجد عناصر محفوظة بعد' : 'No saved items yet'}
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('home', '/')}
                    className="min-h-[40px] px-4 rounded-full border border-[#DBC0C3]/75 dark:border-[#554245]/75 bg-white/80 dark:bg-[#2B292B]/80 text-xs font-bold text-[#6C1530] dark:text-[#FFB2BF]"
                  >
                    {copy.addMemorization}
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5 max-h-72 overflow-y-auto">
                  {memorizationItems.map((item) => {
                    const ch = chapters.find((c) => c.id === item.surahNumber);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onOpenMushafPage(ch?.pages[0] || 1)}
                        className="w-full rounded-2xl border border-white/90 dark:border-white/10 bg-white/88 dark:bg-[#201F20]/88 p-3.5 text-start flex items-center justify-between gap-2 hover:border-[#6C1530]/40 dark:hover:border-[#FFB2BF]/40"
                      >
                        <div>
                          <p className="text-sm font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                            {ch ? (lang === 'ar' ? `سورة ${ch.name_arabic}` : ch.name_simple) : item.surahNumber}
                          </p>
                          <p className="text-xs text-[#554245] dark:text-[#DBC0C3] tabular-nums">
                            {copy.ayah} {formatNumber(item.startAyah, lang)}–{formatNumber(item.endAyah, lang)}
                          </p>
                        </div>
                        <span className="text-xs font-bold text-[#276866] dark:text-[#93D2CF] tabular-nums">
                          {item.nextReviewDate}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* TAB 3: OFFLINE VAULT */}
      {subTab === 'offline' && (
        <div className="space-y-5">
          {/* Compact Offline Storage Summary Strip */}
          <section className="rounded-[28px] bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.12)] dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.5)] p-4 sm:p-5 grid grid-cols-3 gap-3 text-center">
            <div className="space-y-0.5">
              <p className="text-base sm:text-lg font-extrabold text-[#6C1530] dark:text-[#FFB2BF] tabular-nums">
                {formatNumber(cachedPagesCount, lang)} / {formatNumber(604, lang)}
              </p>
              <p className="text-[11px] text-[#554245] dark:text-[#DBC0C3]">
                {lang === 'ar' ? 'صفحات المصحف' : 'Mushaf Pages'}
              </p>
            </div>
            <div className="space-y-0.5 border-x border-[#DBC0C3]/45 dark:border-[#554245]/45">
              <p className="text-base sm:text-lg font-extrabold text-[#1C1B1C] dark:text-[#E6E1E2] tabular-nums">
                {formatNumber(offlineTracks.length, lang)}
              </p>
              <p className="text-[11px] text-[#554245] dark:text-[#DBC0C3]">
                {lang === 'ar' ? 'تلاوة محفوظة' : 'Audio Tracks'}
              </p>
            </div>
            <div className="space-y-0.5">
              <p className="text-base sm:text-lg font-extrabold text-[#276866] dark:text-[#93D2CF] tabular-nums">
                {totalBytes > 0 ? formatBytes(totalBytes, lang) : builtInOfflineReady ? (lang === 'ar' ? 'جاهز' : 'Ready') : '0 KB'}
              </p>
              <p className="text-[11px] text-[#554245] dark:text-[#DBC0C3]">
                {lang === 'ar' ? 'حجم الصوتيات' : 'Audio Size'}
              </p>
            </div>
          </section>

          {/* Offline Mushaf Section */}
          <section className="rounded-[28px] bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.12)] dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.5)] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-full bg-[#AEEEEB]/75 dark:bg-[#00504E] text-[#2E6E6C] dark:text-[#93D2CF] flex items-center justify-center shrink-0">
                  <BookOpen className="w-5 h-5" />
                </span>
                <div>
                  <h2 className="text-base font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                    {lang === 'ar' ? 'المصحف الشريف بدون إنترنت' : 'Offline Quran Mushaf'}
                  </h2>
                  <p className="text-xs text-[#554245] dark:text-[#DBC0C3]">
                    {builtInOfflineReady
                      ? lang === 'ar'
                        ? 'جميع صفحات المصحف (٦٠٤ صفحة) مدمجة داخل التطبيق وتعمل فوراً دون إنترنت، ويمكنك تخزين ألوان التجويد اختيارياً.'
                        : 'All 604 Mushaf pages are bundled inside the app offline. Optionally cache Tajweed colors below.'
                      : lang === 'ar'
                      ? 'احفظ صفحات مصحف المدينة بالكامل أو جزء عمّ على جهازك للقراءة في أي وقت.'
                      : 'Cache full 604 Mushaf pages or Juz 30 locally for offline reading.'}
                  </p>
                </div>
              </div>

              <span className="text-sm font-extrabold text-[#6C1530] dark:text-[#FFB2BF] tabular-nums">
                {formatNumber(cachedPagesCount, lang)} / {formatNumber(604, lang)} {copy.page} ({formatNumber(mushafPct, lang)}%)
              </span>
            </div>

            <progress
              value={mushafPct}
              max={100}
              aria-label={lang === 'ar' ? 'تقدم تخزين المصحف' : 'Mushaf offline cache progress'}
              className="crystal-download-progress w-full h-2 rounded-full overflow-hidden block"
            />

            {downloadingPack ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs font-semibold text-[#6C1530] dark:text-[#FFB2BF] tabular-nums">
                  {lang === 'ar'
                    ? `جارٍ التنزيل: ${formatNumber(downloadProgress.done, lang)} / ${formatNumber(downloadProgress.total, lang)} صفحة...`
                    : `Downloading ${downloadProgress.done} / ${downloadProgress.total} pages...`}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    abortRef.current?.abort();
                    setDownloadingPack(null);
                  }}
                  className="min-h-[42px] px-4 rounded-full border border-[#BA1A1A]/35 dark:border-[#FFB4AB]/35 text-[#BA1A1A] dark:text-[#FFB4AB] text-xs font-bold flex items-center gap-1.5"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>{lang === 'ar' ? 'إيقاف' : 'Cancel'}</span>
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onNavigateTab('quran', '/quran')}
                  className="min-h-[44px] px-5 rounded-full bg-[#AEEEEB]/85 dark:bg-[#00504E] text-[#2E6E6C] dark:text-[#93D2CF] text-xs font-bold flex items-center gap-2 hover:brightness-95 whitespace-nowrap"
                >
                  <BookOpen className="w-4 h-4" />
                  <span>{lang === 'ar' ? 'فتح المصحف' : 'Open Mushaf'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleDownloadPack('juz30')}
                  className="min-h-[44px] px-4 rounded-full border border-[#DBC0C3]/75 dark:border-[#554245]/75 bg-white/80 dark:bg-[#2B292B]/80 text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2] flex items-center gap-2 hover:border-[#6C1530] dark:hover:border-[#FFB2BF] whitespace-nowrap"
                >
                  <Download className="w-4 h-4 text-[#6C1530] dark:text-[#FFB2BF]" />
                  <span>{lang === 'ar' ? 'تخزين تجويد جزء عمّ' : 'Cache Tajweed Juz 30'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleDownloadPack('full')}
                  className="min-h-[44px] px-5 rounded-full bg-[#6C1530] hover:bg-[#8A2D46] text-white dark:bg-[#FFB2BF] dark:hover:bg-[#FFA8B9] dark:text-[#620C29] text-xs font-bold flex items-center gap-2 shadow-[0_10px_24px_-6px_rgba(108,21,48,0.34)] whitespace-nowrap"
                >
                  <HardDrive className="w-4 h-4" />
                  <span>{lang === 'ar' ? 'تخزين ألوان التجويد كاملة' : 'Cache Full Tajweed'}</span>
                </button>
                {cachedPagesCount > 0 && !builtInOfflineReady && (
                  <button
                    type="button"
                    onClick={async () => {
                      await clearCachedMushafPages();
                      await refreshOfflineState();
                    }}
                    className="min-h-[44px] px-4 rounded-full border border-[#BA1A1A]/30 text-[#BA1A1A] dark:text-[#FFB4AB] text-xs font-semibold hover:bg-[#FFDAD6]/40 whitespace-nowrap"
                  >
                    {lang === 'ar' ? 'مسح صفحات المصحف' : 'Clear Pages'}
                  </button>
                )}
              </div>
            )}
          </section>

          {/* Downloaded Surahs & Ayahs Vault */}
          <section
            id="offline-audio-vault"
            className="rounded-[28px] bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.12)] dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.5)] p-5 sm:p-6 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-full bg-[#F8DCDF]/75 dark:bg-[#8A2D46]/40 text-[#6C1530] dark:text-[#FFB2BF] flex items-center justify-center shrink-0">
                  <WifiOff className="w-5 h-5" />
                </span>
                <div>
                  <h2 className="text-base font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                    {lang === 'ar' ? 'التلاوات المحفوظة بدون إنترنت' : 'Downloaded Surahs & Ayahs'}
                  </h2>
                  <p className="text-xs text-[#554245] dark:text-[#DBC0C3] tabular-nums">
                    {formatNumber(surahCount, lang)} {copy.surah} · {formatNumber(ayahCount, lang)} {copy.ayah}
                    {totalBytes > 0 ? ` · ${formatBytes(totalBytes, lang)}` : ''}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex p-1 rounded-full bg-[#F1EDEE]/90 dark:bg-[#141314]/85 border border-[#DBC0C3]/55 dark:border-[#554245]/60">
                  {(
                    [
                      { id: 'all', label: lang === 'ar' ? `الكل (${formatNumber(offlineTracks.length, lang)})` : `All (${offlineTracks.length})` },
                      { id: 'surah', label: lang === 'ar' ? `السور (${formatNumber(surahCount, lang)})` : `Surahs (${surahCount})` },
                      { id: 'ayah', label: lang === 'ar' ? `الآيات (${formatNumber(ayahCount, lang)})` : `Ayahs (${ayahCount})` },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setAudioFilter(tab.id)}
                      className={`min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors whitespace-nowrap ${
                        audioFilter === tab.id
                          ? 'bg-[#6C1530] text-white dark:bg-[#FFB2BF] dark:text-[#620C29]'
                          : 'text-[#554245] dark:text-[#DBC0C3]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {offlineTracks.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void clearAllOfflineAudio()}
                    className="min-h-[42px] px-3.5 rounded-full border border-[#BA1A1A]/30 text-[#BA1A1A] dark:text-[#FFB4AB] text-xs font-semibold hover:bg-[#FFDAD6]/40 whitespace-nowrap"
                  >
                    {lang === 'ar' ? 'مسح الصوتيات' : 'Clear Audio'}
                  </button>
                )}
              </div>
            </div>

            {offlineTracks.length > 0 && (
              <div className="relative max-w-md">
                <Search className="w-4 h-4 text-[#554245] dark:text-[#DBC0C3] absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
                <input
                  type="text"
                  value={audioSearch}
                  onChange={(e) => setAudioSearch(e.target.value)}
                  placeholder={
                    lang === 'ar' ? 'ابحث في التنزيلات بالآية أو السورة أو القارئ...' : 'Search downloaded Surahs or Ayahs...'
                  }
                  className="w-full min-h-[44px] ps-10 pe-4 rounded-full bg-white/92 dark:bg-[#141314]/85 border border-[#DBC0C3]/70 dark:border-[#554245]/75 text-xs text-[#1C1B1C] dark:text-[#E6E1E2] placeholder:text-[#554245]/75 dark:placeholder:text-[#DBC0C3]/65 focus:outline-none focus:border-[#6C1530] dark:focus:border-[#FFB2BF]"
                />
              </div>
            )}

            {filteredAudio.length === 0 ? (
              <div className="rounded-2xl bg-[#F7F2F3]/85 dark:bg-[#201F20]/85 border border-[#DBC0C3]/40 dark:border-white/10 p-8 flex flex-col items-center text-center gap-3">
                <span className="w-12 h-12 rounded-full bg-[#F8DCDF]/75 dark:bg-[#8A2D46]/40 text-[#6C1530] dark:text-[#FFB2BF] flex items-center justify-center">
                  <Download className="w-5 h-5" />
                </span>
                <p className="text-sm font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                  {offlineTracks.length === 0
                    ? lang === 'ar'
                      ? 'لا توجد تنزيلات صوتية بعد'
                      : 'No offline downloads yet'
                    : lang === 'ar'
                    ? 'لا توجد نتائج مطابقة في التنزيلات.'
                    : 'No downloaded items match your filter.'}
                </p>
                <p className="text-xs text-[#554245] dark:text-[#DBC0C3] max-w-md">
                  {offlineTracks.length === 0
                    ? lang === 'ar'
                      ? 'يمكنك تنزيل أي سورة أو آية من قسم «استماع» لتشغيلها دون إنترنت.'
                      : 'Download any Surah or Ayah from Recitations to play offline.'
                    : lang === 'ar'
                    ? 'جرّب تغيير كلمة البحث أو تصفية النوع.'
                    : 'Try adjusting your search or filter.'}
                </p>
                <div className="flex flex-wrap justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onNavigateTab('listen', '/recitations')}
                    className="min-h-[44px] px-5 rounded-full bg-[#6C1530] hover:bg-[#8A2D46] text-white dark:bg-[#FFB2BF] dark:text-[#620C29] text-xs font-bold whitespace-nowrap"
                  >
                    {lang === 'ar' ? 'الذهاب إلى التلاوات' : 'Go to Recitations'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('quran', '/quran')}
                    className="min-h-[44px] px-5 rounded-full border border-[#DBC0C3]/75 dark:border-[#554245]/75 bg-white/80 dark:bg-[#2B292B]/80 text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2] whitespace-nowrap"
                  >
                    {lang === 'ar' ? 'الذهاب إلى المصحف' : 'Go to Mushaf'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {exportAudioNotice && (
                  <div
                    role="status"
                    className="rounded-2xl px-4 py-2.5 text-xs font-semibold flex items-center justify-between gap-2 bg-[#AEEEEB]/75 dark:bg-[#00504E]/75 border border-[#276866]/25 text-[#1C4D4B] dark:text-[#AEEEEB]"
                  >
                    <span>{exportAudioNotice}</span>
                    <button
                      type="button"
                      onClick={() => setExportAudioNotice(null)}
                      aria-label={lang === 'ar' ? 'إغلاق التنبيه' : 'Dismiss'}
                      className="w-7 h-7 rounded-full hover:bg-black/10 flex items-center justify-center shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredAudio.map((item) => {
                  const kind = item.kind || (item.verseKey ? 'ayah' : 'surah');
                  const active = activeTrack?.url === item.url;
                  return (
                    <div
                      key={item.url}
                      className={`rounded-2xl card-lift border p-4 flex flex-col justify-between gap-3 transition-colors ${
                        active
                          ? 'border-[#6C1530]/45 dark:border-[#FFB2BF]/45 bg-[#F8DCDF]/40 dark:bg-[#8A2D46]/25'
                          : 'border-white/90 dark:border-white/10 bg-white/88 dark:bg-[#201F20]/88'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <ReciterAvatar
                            name={item.reciterName || item.subtitle}
                            reciterId={item.reciterId}
                            size="md"
                            active={active}
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-[#1C1B1C] dark:text-[#E6E1E2] truncate">{item.title}</p>
                            <p className="text-xs text-[#554245] dark:text-[#DBC0C3] truncate">
                              {item.reciterName || item.subtitle} · {kind === 'ayah' ? copy.ayah : copy.surah}
                              {item.sizeBytes ? ` · ${formatBytes(item.sizeBytes, lang)}` : ''}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => playOfflineItem(item)}
                            aria-label={active && isPlaying ? (lang === 'ar' ? 'إيقاف مؤقت' : 'Pause') : lang === 'ar' ? 'تشغيل' : 'Play'}
                            className="w-11 h-11 rounded-full bg-[#6C1530] hover:bg-[#8A2D46] text-white dark:bg-[#FFB2BF] dark:text-[#620C29] flex items-center justify-center shadow-[0_8px_20px_-6px_rgba(108,21,48,0.34)]"
                          >
                            {active && isPlaying ? (
                              <Pause className="w-4 h-4" />
                            ) : (
                              <Play className="w-4 h-4 fill-current" />
                            )}
                          </button>
                          {(item.pageNumber || item.surahNumber) && (
                            <button
                              type="button"
                              onClick={() => {
                                const targetPage =
                                  item.pageNumber ||
                                  chapters.find((c) => c.id === item.surahNumber)?.pages[0] ||
                                  1;
                                onOpenMushafPage(targetPage);
                              }}
                              aria-label={lang === 'ar' ? 'فتح في المصحف' : 'Open in Mushaf'}
                              className="w-11 h-11 rounded-full border border-[#DBC0C3]/75 dark:border-[#554245]/75 bg-white/80 dark:bg-[#2B292B]/80 flex items-center justify-center hover:border-[#6C1530] dark:hover:border-[#FFB2BF] text-[#6C1530] dark:text-[#FFB2BF]"
                            >
                              <BookOpen className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={exportingAudioUrl === item.url}
                            onClick={async () => {
                              if (
                                onRequireAuthForUsage &&
                                !onRequireAuthForUsage(
                                  'تنزيل السورة للجهاز',
                                  'Download Audio MP3',
                                  'سجّل الدخول بحسابك لتنزيل ملفات التلاوة الصوتية على جهازك.',
                                  'Sign in to download audio files to your device.'
                                )
                              ) {
                                return;
                              }
                              setExportingAudioUrl(item.url);
                              setExportAudioNotice(null);
                              try {
                                const res = await downloadSurahToDevice({
                                  url: item.url,
                                  title: item.title,
                                  reciterName: item.reciterName || item.subtitle,
                                  surahNumber: item.surahNumber,
                                });
                                setExportAudioNotice(
                                  res.mode === 'native'
                                    ? lang === 'ar'
                                      ? `بدأ تنزيل «${item.title}» إلى مجلد التنزيلات (${res.folder || 'Downloads/Nour'}) في هاتفك.`
                                      : `Downloading "${item.title}" to phone (${res.folder || 'Downloads/Nour'}).`
                                    : lang === 'ar'
                                    ? `تم تنزيل «${item.title}» بصيغة MP3 على جهازك.`
                                    : `Saved "${item.title}" MP3 to your device.`
                                );
                              } catch {
                                setExportAudioNotice(
                                  lang === 'ar'
                                    ? `تعذر تنزيل «${item.title}» إلى الهاتف حالياً.`
                                    : `Unable to download "${item.title}" to phone.`
                                );
                              } finally {
                                setExportingAudioUrl(null);
                              }
                            }}
                            title={lang === 'ar' ? 'تنزيل مباشرة للهاتف (MP3)' : 'Download MP3 to phone'}
                            aria-label={lang === 'ar' ? `تنزيل ${item.title} للهاتف` : `Download ${item.title} to phone`}
                            className="w-11 h-11 rounded-full border border-[#276866]/35 dark:border-[#93D2CF]/35 bg-[#AEEEEB]/45 dark:bg-[#00504E]/55 flex items-center justify-center text-[#2E6E6C] dark:text-[#93D2CF] hover:brightness-95 disabled:opacity-60"
                          >
                            <FolderDown className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void removeOfflineAudio(item.url)}
                            aria-label={lang === 'ar' ? 'حذف من المكتبة' : 'Delete from library'}
                            className="w-11 h-11 rounded-full flex items-center justify-center text-[#BA1A1A] dark:text-[#FFB4AB] hover:bg-[#FFDAD6]/60 dark:hover:bg-[#93000A]/30"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {item.verseText && (
                        <p
                          className="font-quran text-lg leading-[1.95] px-3 py-2 rounded-xl bg-[#F7F2F3]/85 dark:bg-[#141314]/80 border border-[#DBC0C3]/40 dark:border-white/10 text-[#1C1B1C] dark:text-[#E6E1E2]"
                          dir="rtl"
                        >
                          {item.verseText}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
});
