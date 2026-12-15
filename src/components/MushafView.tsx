import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Compass,
  FolderDown,
  Headphones,
  LayoutGrid,
  List,
  Loader2,
  LocateFixed,
  Maximize2,
  Minimize2,
  Minus,
  Moon,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Sun,
} from 'lucide-react';
import {
  Chapter,
  CustomIconRecord,
  HighlightColor,
  Language,
  MushafViewMode,
  NavIconsConfig,
  TafsirSlug,
  ThemeMode,
  Verse,
  VerseBookmark,
} from '../types/nour';
import { formatNumber, t } from '../i18n/translations';
import {
  enrichPageTajweedInBackground,
  fetchTafsirByAyah,
  fetchVersesByPage,
  getVersesByPageSync,
  hasTajweedMarkup,
  parseTajweedSegments,
  prefetchMushafPagesAround,
  warmBundledMushafPages,
} from '../services/quranApi';
import { resolveAppIconSlot } from '../services/firebase';
import { ReciterAvatar } from './ReciterAvatar';
import { VerseSheet } from './VerseSheet';
import { CrystalSlotIcon } from './CrystalSymbolIcon';

interface MushafViewProps {
  lang: Language;
  theme?: ThemeMode;
  chapters: Chapter[];
  currentPage: number;
  bookmarks: VerseBookmark[];
  activePlayingVerseKey?: string | null;
  initialTafsirMode?: boolean;
  activeReciterId?: number;
  activeReciterName?: string;
  navIcons?: NavIconsConfig;
  customIcons?: CustomIconRecord[];
  onToggleTheme?: () => void;
  onChangePage: (page: number, firstSurah?: number, firstAyah?: number) => void;
  onTrackReadingAyah?: (page: number, surahNumber: number, ayahNumber: number) => void;
  onSaveBookmark: (verse: Verse, color: HighlightColor, note: string) => void;
  onPlayFromVerse: (verse: Verse) => void;
  onPlaySurahFromMushaf: (surahId: number) => void;
  onDownloadSurahFromMushaf?: (surahId: number) => Promise<string | null> | void;
  onRequireAuthForUsage?: (titleAr: string, titleEn: string, descAr: string, descEn: string) => boolean;
}

const JUZ_START_PAGES = [
  1, 22, 42, 62, 82, 102, 121, 142, 162, 182, 201, 222, 242, 262, 282, 302, 322, 342, 362, 382,
  402, 422, 442, 462, 482, 502, 522, 542, 562, 582,
];

function highlightBgClass(color?: HighlightColor): string {
  switch (color) {
    case 'gold':
      return 'bg-[#c9a44c]/22 dark:bg-[#c9a44c]/20 rounded-md';
    case 'emerald':
      return 'bg-[#276866]/18 dark:bg-[#93D2CF]/18 rounded-md';
    case 'sky':
      return 'bg-sky-500/16 rounded-md';
    case 'rose':
      return 'bg-[#F8DCDF]/80 dark:bg-[#8A2D46]/35 rounded-md';
    default:
      return '';
  }
}

const MUSHAF_FONT_SIZE_KEY = 'nour_mushaf_font_size_v1';
const MUSHAF_PAPER_KEY = 'nour_mushaf_paper_v1';
const MUSHAF_SWIPE_DIR_KEY = 'nour_mushaf_swipe_dir_v1';
type MushafPaperTone = 'warm' | 'ivory' | 'sepia';
type MushafSwipeMode = 'book' | 'carousel';

const VerseTextContent = React.memo(function VerseTextContent({
  textUthmani,
  textTajweed,
  tajweedEnabled,
}: {
  textUthmani: string;
  textTajweed?: string;
  tajweedEnabled: boolean;
}) {
  const segments = useMemo(() => {
    if (!tajweedEnabled || !textTajweed) return null;
    return parseTajweedSegments(textTajweed);
  }, [tajweedEnabled, textTajweed]);

  if (segments) {
    return (
      <>
        {segments.map((seg, i) => (
          <span key={i} className={seg.ruleClass ? `taj-${seg.ruleClass}` : undefined}>
            {seg.text}
          </span>
        ))}
      </>
    );
  }
  return <>{textUthmani}</>;
});

function getSavedSwipeMode(): MushafSwipeMode {
  try {
    const val = localStorage.getItem(MUSHAF_SWIPE_DIR_KEY);
    if (val === 'book' || val === 'carousel') return val;
  } catch {
    // ignore
  }
  return 'book';
}

function getSavedPaperTone(): MushafPaperTone {
  try {
    const val = localStorage.getItem(MUSHAF_PAPER_KEY);
    if (val === 'warm' || val === 'ivory' || val === 'sepia') return val;
  } catch {
    // ignore
  }
  return 'warm';
}

function getResponsiveMushafFontSize(): number {
  if (typeof window === 'undefined') return 25;
  try {
    const saved = Number(localStorage.getItem(MUSHAF_FONT_SIZE_KEY));
    if (Number.isFinite(saved) && saved >= 16 && saved <= 44) return saved;
  } catch {
    // ignore storage errors
  }
  const w = window.innerWidth;
  if (w < 365) return 20;
  if (w < 430) return 22;
  if (w < 640) return 24;
  if (w < 1024) return 26;
  return 28;
}

export const MushafView: React.FC<MushafViewProps> = React.memo(({
  lang,
  theme = 'light',
  chapters,
  currentPage,
  bookmarks,
  activePlayingVerseKey,
  initialTafsirMode = false,
  activeReciterId,
  activeReciterName,
  navIcons,
  customIcons,
  onToggleTheme,
  onChangePage,
  onTrackReadingAyah,
  onSaveBookmark,
  onPlayFromVerse,
  onPlaySurahFromMushaf,
  onDownloadSurahFromMushaf,
  onRequireAuthForUsage,
}) => {
  const tafsirIconSlot = resolveAppIconSlot(navIcons, customIcons, 'tafsir', '');
  const copy = t(lang);
  const initialSyncVerses = getVersesByPageSync(currentPage);
  const [verses, setVerses] = useState<Verse[]>(() => initialSyncVerses || []);
  const [loading, setLoading] = useState(() => !initialSyncVerses);
  const [error, setError] = useState<string | null>(null);
  const [retryPageTick, setRetryPageTick] = useState(0);
  const [viewMode, setViewMode] = useState<MushafViewMode>('page');
  const [tajweed, setTajweed] = useState(true);
  const [fontSize, setFontSize] = useState<number>(() => getResponsiveMushafFontSize());
  const [lineSpacing, setLineSpacing] = useState<2.15 | 2.38 | 2.7>(2.38);
  const [jumpOpen, setJumpOpen] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [jumpTab, setJumpTab] = useState<'surah' | 'juz' | 'page'>('surah');
  const [surahFilter, setSurahFilter] = useState('');
  const [surahCategoryFilter, setSurahCategoryFilter] = useState<'all' | 'makkah' | 'madinah' | 'long' | 'short' | 'bookmarked'>('all');
  const [surahSortMode, setSurahSortMode] = useState<'mushaf' | 'alpha' | 'longest' | 'shortest'>('mushaf');
  const [surahIndexLayout, setSurahIndexLayout] = useState<'list' | 'cards'>('list');
  const [selectedVerse, setSelectedVerse] = useState<Verse | null>(null);
  const [pageInput, setPageInput] = useState(String(currentPage));
  const [inlinePageJumpOpen, setInlinePageJumpOpen] = useState(false);
  const [paperTone, setPaperTone] = useState<MushafPaperTone>(() => getSavedPaperTone());
  const [swipeMode, setSwipeMode] = useState<MushafSwipeMode>(() => getSavedSwipeMode());
  const [focusMode, setFocusMode] = useState(false);
  const [pageBookmarkFeedback, setPageBookmarkFeedback] = useState(false);
  const [downloadingSurahId, setDownloadingSurahId] = useState<number | null>(null);
  const [surahDownloadNotice, setSurahDownloadNotice] = useState<{ surahId: number; text: string } | null>(null);
  const [trackedVerseKey, setTrackedVerseKey] = useState<string>(() => initialSyncVerses?.[0]?.verse_key || '');
  const [autoScrollTrack, setAutoScrollTrack] = useState(true);
  const [pageEnterAnim, setPageEnterAnim] = useState<'' | 'mushaf-enter-from-left' | 'mushaf-enter-from-right'>('');
  const [swipePreview, setSwipePreview] = useState<{
    targetPage: number;
    isNext: boolean;
    edge: 'left' | 'right';
    ready: boolean;
  } | null>(null);
  const verseNodesRef = useRef<Map<string, HTMLElement>>(new Map());
  const mushafLeafRef = useRef<HTMLElement | null>(null);
  const prevPageRef = useRef<number>(currentPage);
  const pendingFlipDirRef = useRef<'next' | 'prev' | null>(null);
  const userScrolledPageRef = useRef(false);
  const suppressTapAfterSwipeRef = useRef(false);
  const touchSessionRef = useRef<{
    x: number;
    y: number;
    startTime: number;
    lastDx: number;
    lock: 'pending' | 'horizontal' | 'vertical';
  } | null>(null);

  const updateSwipeMode = (mode: MushafSwipeMode) => {
    setSwipeMode(mode);
    try {
      localStorage.setItem(MUSHAF_SWIPE_DIR_KEY, mode);
    } catch {
      // ignore
    }
  };

  const updatePaperTone = (tone: MushafPaperTone) => {
    setPaperTone(tone);
    try {
      localStorage.setItem(MUSHAF_PAPER_KEY, tone);
    } catch {
      // ignore
    }
  };

  const updateFontSize = (next: number) => {
    const clamped = Math.min(44, Math.max(16, next));
    setFontSize(clamped);
    try {
      localStorage.setItem(MUSHAF_FONT_SIZE_KEY, String(clamped));
    } catch {
      // ignore storage errors
    }
  };

  // Dedicated Tafsir Study Panel state (opened when visiting /tafsir or toggling Tafsir)
  const [tafsirOpen, setTafsirOpen] = useState(initialTafsirMode);
  const [tafsirSlug, setTafsirSlug] = useState<TafsirSlug>('muyassar');
  const [tafsirVerseKey, setTafsirVerseKey] = useState<string>('');
  const [tafsirContent, setTafsirContent] = useState<{ text: string; resourceName: string } | null>(null);
  const [loadingTafsir, setLoadingTafsir] = useState(false);
  const [tafsirError, setTafsirError] = useState(false);
  const [tafsirRetryTick, setTafsirRetryTick] = useState(0);

  // Remember initial reading page of this session for quick "Return to Saved Position"
  const [anchorSavedPage] = useState<number>(currentPage);

  useEffect(() => {
    if (initialTafsirMode) {
      setTafsirOpen(true);
    }
  }, [initialTafsirMode]);

  useEffect(() => {
    void warmBundledMushafPages();
  }, []);

  const scrollToMushafTop = () => {
    if (typeof window === 'undefined') return;
    const leaf = mushafLeafRef.current;
    if (!leaf) {
      window.scrollTo({ top: 0, behavior: 'auto' });
      return;
    }
    const rect = leaf.getBoundingClientRect();
    const clearance = focusMode ? 68 : window.innerWidth >= 1024 ? 16 : 72;
    const targetY = Math.max(0, window.scrollY + rect.top - clearance);
    window.scrollTo({ top: targetY, behavior: 'auto' });
  };

  const requestPageTurn = (targetPage: number, direction?: 'next' | 'prev') => {
    const safeTarget = Math.max(1, Math.min(604, targetPage));
    if (safeTarget === currentPage) return;
    pendingFlipDirRef.current = direction || (safeTarget > currentPage ? 'next' : 'prev');
    onChangePage(safeTarget);
  };

  useEffect(() => {
    setPageInput(String(currentPage));
    userScrolledPageRef.current = false;
    verseNodesRef.current.clear();

    const pageChanged = prevPageRef.current !== currentPage;
    if (pageChanged) {
      const dir =
        pendingFlipDirRef.current || (currentPage > prevPageRef.current ? 'next' : 'prev');
      pendingFlipDirRef.current = null;
      prevPageRef.current = currentPage;

      const enterClass =
        lang === 'ar'
          ? dir === 'next'
            ? 'mushaf-enter-from-left'
            : 'mushaf-enter-from-right'
          : dir === 'next'
          ? 'mushaf-enter-from-right'
          : 'mushaf-enter-from-left';
      setPageEnterAnim(enterClass);
      requestAnimationFrame(() => {
        scrollToMushafTop();
      });
    }

    let cancelled = false;
    const applyLoadedVerses = (data: Verse[]) => {
      if (cancelled || data.length === 0) return;
      setVerses(data);
      setLoading(false);
      setError(null);
      const firstVerse = data[0];
      const surahNum = Number(firstVerse.verse_key.split(':')[0]);
      const activeOnThisPage =
        activePlayingVerseKey && data.some((v) => v.verse_key === activePlayingVerseKey)
          ? activePlayingVerseKey
          : firstVerse.verse_key;
      setTrackedVerseKey(activeOnThisPage);
      setTafsirVerseKey((prev) =>
        data.some((v) => v.verse_key === prev) ? prev : firstVerse.verse_key
      );
      const activeObj = data.find((v) => v.verse_key === activeOnThisPage) || firstVerse;
      onTrackReadingAyah?.(
        currentPage,
        Number(activeObj.verse_key.split(':')[0]) || surahNum,
        activeObj.verse_number
      );
    };

    const syncVerses = getVersesByPageSync(currentPage);
    if (syncVerses && syncVerses.length > 0) {
      applyLoadedVerses(syncVerses);
      prefetchMushafPagesAround(currentPage);
      if (!hasTajweedMarkup(syncVerses)) {
        void enrichPageTajweedInBackground(currentPage).then((enriched) => {
          if (!cancelled && enriched && enriched.length > 0) {
            setVerses(enriched);
          }
        });
      }
      return () => {
        cancelled = true;
      };
    }

    setError(null);
    setLoading((prev) => prev || verses.length === 0);

    fetchVersesByPage(currentPage)
      .then((data) => {
        if (cancelled) return;
        applyLoadedVerses(data);
        prefetchMushafPagesAround(currentPage);
        if (!hasTajweedMarkup(data)) {
          void enrichPageTajweedInBackground(currentPage).then((enriched) => {
            if (!cancelled && enriched && enriched.length > 0) {
              setVerses(enriched);
            }
          });
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setLoading(false);
          if (typeof navigator !== 'undefined' && !navigator.onLine) {
            setError(
              lang === 'ar'
                ? 'هذه الصفحة غير محفوظة محلياً بعد. يمكنك تحميل المصحف كاملاً من «المكتبة» عند عودة الاتصال.'
                : 'This page is not cached offline yet. Download the full Mushaf from Library when online.'
            );
          } else {
            setError(
              lang === 'ar'
                ? 'تعذر تحميل صفحة المصحف حالياً. تحقق من الاتصال وأعد المحاولة.'
                : err instanceof Error
                ? err.message
                : 'Failed to load page'
            );
          }
        }
      });

    return () => {
      cancelled = true;
    };
  }, [currentPage, retryPageTick]);

  useEffect(() => {
    if (!pageEnterAnim) return;
    const timer = window.setTimeout(() => setPageEnterAnim(''), 230);
    return () => window.clearTimeout(timer);
  }, [pageEnterAnim]);

  // Fetch Tafsir whenever Dedicated Tafsir Panel is open
  useEffect(() => {
    if (!tafsirOpen || !tafsirVerseKey) return;
    let cancelled = false;
    setLoadingTafsir(true);
    setTafsirError(false);
    fetchTafsirByAyah(tafsirVerseKey, tafsirSlug)
      .then((res) => {
        if (!cancelled) {
          setTafsirContent({
            text: res.text,
            resourceName:
              res.resourceName || (tafsirSlug === 'saadi' ? copy.tafsirSaadi : copy.tafsirMuyassar),
          });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setTafsirError(true);
          setTafsirContent(null);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingTafsir(false);
      });
    return () => {
      cancelled = true;
    };
  }, [tafsirOpen, tafsirVerseKey, tafsirSlug, tafsirRetryTick, copy.tafsirSaadi, copy.tafsirMuyassar]);

  // Keep tracker & scroll synced during active verse-by-verse playback
  useEffect(() => {
    if (!activePlayingVerseKey) return;
    setTrackedVerseKey(activePlayingVerseKey);
    setTafsirVerseKey(activePlayingVerseKey);
    const node = verseNodesRef.current.get(activePlayingVerseKey);
    if (node) {
      node.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activePlayingVerseKey, verses]);

  // Automatic scroll-following reading tracker (only activates after user scrolls so reading always begins at the first verse)
  useEffect(() => {
    if (!autoScrollTrack || loading || verses.length === 0) return;

    const markScrolled = () => {
      userScrolledPageRef.current = true;
    };
    window.addEventListener('scroll', markScrolled, { passive: true });
    window.addEventListener('wheel', markScrolled, { passive: true });
    window.addEventListener('touchmove', markScrolled, { passive: true });

    if (typeof IntersectionObserver === 'undefined') {
      return () => {
        window.removeEventListener('scroll', markScrolled);
        window.removeEventListener('wheel', markScrolled);
        window.removeEventListener('touchmove', markScrolled);
      };
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (!userScrolledPageRef.current || activePlayingVerseKey) return;
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        const topKey = visible[0]?.target.getAttribute('data-verse-key');
        if (!topKey) return;
        const verse = verses.find((v) => v.verse_key === topKey);
        if (!verse) return;
        setTrackedVerseKey(verse.verse_key);
        setTafsirVerseKey(verse.verse_key);
        const surahNum = Number(verse.verse_key.split(':')[0]);
        onTrackReadingAyah?.(currentPage, surahNum, verse.verse_number);
      },
      {
        rootMargin: '-18% 0px -56% 0px',
        threshold: 0.1,
      }
    );

    verseNodesRef.current.forEach((node) => observer.observe(node));

    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', markScrolled);
      window.removeEventListener('wheel', markScrolled);
      window.removeEventListener('touchmove', markScrolled);
    };
  }, [autoScrollTrack, loading, verses, viewMode, currentPage, activePlayingVerseKey, onTrackReadingAyah]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (jumpOpen || selectedVerse) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }
      if (e.key === 'ArrowLeft') {
        const next = lang === 'ar' ? currentPage + 1 : currentPage - 1;
        if (next >= 1 && next <= 604) onChangePage(next);
      } else if (e.key === 'ArrowRight') {
        const next = lang === 'ar' ? currentPage - 1 : currentPage + 1;
        if (next >= 1 && next <= 604) onChangePage(next);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentPage, jumpOpen, selectedVerse, lang, onChangePage]);

  const bookmarkMap = useMemo(() => {
    const map = new Map<string, VerseBookmark>();
    bookmarks.forEach((b) => map.set(b.verseKey, b));
    return map;
  }, [bookmarks]);

  const chapterMap = useMemo(() => {
    const map = new Map<number, Chapter>();
    chapters.forEach((c) => map.set(c.id, c));
    return map;
  }, [chapters]);

  const primarySurahId = verses[0] ? Number(verses[0].verse_key.split(':')[0]) : 1;
  const primaryChapter = chapterMap.get(primarySurahId);
  const currentJuz = verses[0]?.juz_number || 1;
  const currentHizb = verses[0]?.hizb_number || 1;
  const mushafProgressPct = Math.min(100, Math.max(1, Math.round((currentPage / 604) * 100)));
  const isFirstVerseBookmarked = Boolean(verses[0] && bookmarkMap.has(verses[0].verse_key));

  const bookmarkedSurahIds = useMemo(() => {
    const ids = new Set<number>();
    bookmarks.forEach((b) => ids.add(b.surahNumber));
    return ids;
  }, [bookmarks]);

  const filteredChapters = useMemo(() => {
    const q = surahFilter.trim().toLowerCase();
    const list = chapters.filter((c) => {
      if (surahCategoryFilter === 'makkah' && c.revelation_place !== 'makkah') return false;
      if (surahCategoryFilter === 'madinah' && c.revelation_place !== 'madinah') return false;
      if (surahCategoryFilter === 'long' && c.verses_count < 100) return false;
      if (surahCategoryFilter === 'short' && c.id < 93) return false;
      if (surahCategoryFilter === 'bookmarked' && !bookmarkedSurahIds.has(c.id)) return false;
      if (!q) return true;
      return (
        c.name_arabic.includes(q) ||
        c.name_simple.toLowerCase().includes(q) ||
        String(c.id) === q
      );
    });

    if (surahSortMode === 'alpha') {
      return [...list].sort((a, b) =>
        (lang === 'ar' ? a.name_arabic : a.name_simple).localeCompare(
          lang === 'ar' ? b.name_arabic : b.name_simple,
          lang
        )
      );
    }
    if (surahSortMode === 'longest') {
      return [...list].sort((a, b) => b.verses_count - a.verses_count);
    }
    if (surahSortMode === 'shortest') {
      return [...list].sort((a, b) => a.verses_count - b.verses_count);
    }
    return list;
  }, [chapters, surahFilter, surahCategoryFilter, surahSortMode, bookmarkedSurahIds, lang]);

  const renderVerseContent = (v: Verse) => (
    <VerseTextContent
      textUthmani={v.text_uthmani}
      textTajweed={v.text_uthmani_tajweed}
      tajweedEnabled={tajweed}
    />
  );

  const handleBookmarkCurrentPage = () => {
    if (!verses[0]) return;
    onSaveBookmark(
      verses[0],
      'gold',
      lang === 'ar' ? `علامة صفحة ${currentPage}` : `Page ${currentPage} bookmark`
    );
    setPageBookmarkFeedback(true);
    window.setTimeout(() => setPageBookmarkFeedback(false), 1800);
  };

  const trackedVerseIndex = Math.max(
    0,
    verses.findIndex((v) => v.verse_key === (activePlayingVerseKey || trackedVerseKey))
  );
  const activeTrackedVerse = verses[trackedVerseIndex] || verses[0] || null;
  const activeTrackedSurah = activeTrackedVerse
    ? chapterMap.get(Number(activeTrackedVerse.verse_key.split(':')[0]))
    : primaryChapter;
  const activeTafsirVerse = verses.find((v) => v.verse_key === tafsirVerseKey) || activeTrackedVerse;

  const setVerseRef = (verseKey: string) => (el: HTMLElement | null) => {
    if (el) {
      verseNodesRef.current.set(verseKey, el);
    } else {
      verseNodesRef.current.delete(verseKey);
    }
  };

  const handleSelectTrackedVerse = (verse: Verse, shouldScroll = true) => {
    setTrackedVerseKey(verse.verse_key);
    setTafsirVerseKey(verse.verse_key);
    const surahNum = Number(verse.verse_key.split(':')[0]);
    onTrackReadingAyah?.(currentPage, surahNum, verse.verse_number);
    if (shouldScroll) {
      verseNodesRef.current.get(verse.verse_key)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const handleStepTrackedVerse = (delta: -1 | 1) => {
    if (verses.length === 0) return;
    const nextIdx = trackedVerseIndex + delta;
    if (nextIdx >= 0 && nextIdx < verses.length) {
      handleSelectTrackedVerse(verses[nextIdx], true);
      return;
    }
    if (delta === -1 && currentPage > 1) {
      onChangePage(currentPage - 1);
    } else if (delta === 1 && currentPage < 604) {
      onChangePage(currentPage + 1);
    }
  };

  const handleRestartFromFirstVerse = () => {
    if (!verses[0]) return;
    userScrolledPageRef.current = false;
    handleSelectTrackedVerse(verses[0], true);
  };

  const paperSurfaceClass =
    paperTone === 'ivory'
      ? 'bg-[#FDF8F9]/95 dark:bg-[#161516]/95 backdrop-blur-xl'
      : paperTone === 'sepia'
      ? 'bg-[#F6EDE1]/95 dark:bg-[#1E1A16]/95 backdrop-blur-xl'
      : 'bg-white/90 dark:bg-[#1C1B1C]/92 backdrop-blur-xl';

  const selectedVerseIndex = selectedVerse
    ? verses.findIndex((v) => v.verse_key === selectedVerse.verse_key)
    : -1;

  const resolveSwipeTarget = (dx: number) => {
    const swipingRight = dx > 0;
    const isNext =
      lang === 'ar'
        ? swipeMode === 'book'
          ? swipingRight
          : !swipingRight
        : !swipingRight;
    const targetPage = isNext ? currentPage + 1 : currentPage - 1;
    const edge: 'left' | 'right' = swipingRight ? 'left' : 'right';
    return { isNext, targetPage, edge };
  };

  const handleArticleTouchStart = (e: React.TouchEvent<HTMLElement>) => {
    if (jumpOpen || selectedVerse || e.touches.length !== 1) return;
    const touch = e.touches[0];
    if (!touch) return;
    touchSessionRef.current = {
      x: touch.clientX,
      y: touch.clientY,
      startTime: Date.now(),
      lastDx: 0,
      lock: 'pending',
    };
    if (mushafLeafRef.current) {
      mushafLeafRef.current.style.transition = 'none';
    }
  };

  const handleArticleTouchMove = (e: React.TouchEvent<HTMLElement>) => {
    const session = touchSessionRef.current;
    if (!session || e.touches.length !== 1) return;
    const touch = e.touches[0];
    if (!touch) return;

    const dx = touch.clientX - session.x;
    const dy = touch.clientY - session.y;

    if (session.lock === 'pending') {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
        session.lock = 'vertical';
        return;
      }
      if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        session.lock = 'horizontal';
      } else {
        return;
      }
    }

    if (session.lock !== 'horizontal') return;
    session.lastDx = dx;

    const { isNext, targetPage, edge } = resolveSwipeTarget(dx);
    const outOfBounds = targetPage < 1 || targetPage > 604;
    const resistance = outOfBounds ? 0.24 : 0.78;
    const visualDx = Math.max(-135, Math.min(135, dx * resistance));

    if (mushafLeafRef.current) {
      mushafLeafRef.current.style.transform = `translate3d(${visualDx}px, 0, 0)`;
    }

    const ready = !outOfBounds && Math.abs(dx) >= 48;
    if (!outOfBounds) {
      setSwipePreview((prev) =>
        prev &&
        prev.targetPage === targetPage &&
        prev.isNext === isNext &&
        prev.edge === edge &&
        prev.ready === ready
          ? prev
          : { targetPage, isNext, edge, ready }
      );
    } else if (swipePreview) {
      setSwipePreview(null);
    }
  };

  const resetTouchDragVisuals = () => {
    if (mushafLeafRef.current) {
      mushafLeafRef.current.style.transition = '';
      mushafLeafRef.current.style.transform = '';
    }
    setSwipePreview(null);
  };

  const handleArticleTouchEnd = (e: React.TouchEvent<HTMLElement>) => {
    const session = touchSessionRef.current;
    touchSessionRef.current = null;
    resetTouchDragVisuals();

    if (!session || jumpOpen || selectedVerse || session.lock !== 'horizontal') return;
    const touch = e.changedTouches[0];
    const dx = touch ? touch.clientX - session.x : session.lastDx;
    const elapsed = Math.max(1, Date.now() - session.startTime);
    const velocity = Math.abs(dx) / elapsed;

    suppressTapAfterSwipeRef.current = true;
    window.setTimeout(() => {
      suppressTapAfterSwipeRef.current = false;
    }, 140);

    if (Math.abs(dx) >= 48 || (Math.abs(dx) >= 24 && velocity >= 0.34)) {
      const { isNext, targetPage } = resolveSwipeTarget(dx);
      if (targetPage >= 1 && targetPage <= 604) {
        requestPageTurn(targetPage, isNext ? 'next' : 'prev');
      }
    }
  };

  return (
    <div className="space-y-4">
      {!focusMode ? (
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <h1 className="font-quran text-2xl sm:text-3xl font-bold text-[#6C1530] dark:text-[#FFB2BF]">
            {tafsirOpen
              ? lang === 'ar'
                ? 'التفسير والقرآن الكريم'
                : 'Quran & Tafsir'
              : lang === 'ar'
              ? 'القرآن الكريم — مصحف المدينة'
              : 'The Holy Quran — Madina Mushaf'}
          </h1>

          <div className="flex items-center gap-2">
            {anchorSavedPage !== currentPage && (
              <button
                type="button"
                onClick={() => onChangePage(anchorSavedPage)}
                className="min-h-[38px] px-3.5 rounded-full bg-[#AEEEEB] dark:bg-[#00504E] border border-[#276866]/20 dark:border-[#93D2CF]/20 text-[#2E6E6C] dark:text-[#93D2CF] text-xs font-bold flex items-center gap-1.5 hover:brightness-95 transition-all"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>
                  {lang === 'ar'
                    ? `متابعة القراءة (ص ${formatNumber(anchorSavedPage, lang)})`
                    : `Resume (p. ${anchorSavedPage})`}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setFocusMode(true)}
              title={lang === 'ar' ? 'وضع القراءة الهادئة' : 'Calm Focus Mode'}
              className="min-h-[38px] px-3.5 rounded-full border border-white/85 dark:border-white/15 crystal-card text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2] flex items-center gap-1.5 hover:border-[#6C1530]/40 dark:hover:border-[#FFB2BF]/40 transition-colors"
            >
              <Maximize2 className="w-3.5 h-3.5 text-[#6C1530] dark:text-[#FFB2BF]" />
              <span className="hidden sm:inline">{lang === 'ar' ? 'قراءة هادئة' : 'Focus'}</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="sticky top-16 lg:top-3 z-20 flex items-center justify-between gap-2 rounded-full crystal-card border border-white/85 dark:border-white/15 px-3 py-1.5 shadow-[0_14px_32px_rgba(108,21,48,0.12)]">
          <button
            type="button"
            onClick={() => setFocusMode(false)}
            className="min-h-[36px] px-3.5 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] text-xs font-bold flex items-center gap-1.5 shadow-xs"
          >
            <Minimize2 className="w-3.5 h-3.5" />
            <span>{lang === 'ar' ? 'إنهاء الهدوء' : 'Exit Focus'}</span>
          </button>
          <span className="text-xs font-bold text-[#6C1530] dark:text-[#FFB2BF] tabular-nums">
            {primaryChapter ? (lang === 'ar' ? `سورة ${primaryChapter.name_arabic}` : primaryChapter.name_simple) : ''}{' '}
            · {copy.page} {formatNumber(currentPage, lang)}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => requestPageTurn(currentPage - 1, 'prev')}
              aria-label={lang === 'ar' ? 'السابقة' : 'Previous'}
              className="w-9 h-9 rounded-full bg-white/85 dark:bg-[#201F20] border border-[#DBC0C3]/60 dark:border-white/15 text-[#1C1B1C] dark:text-[#E6E1E2] flex items-center justify-center disabled:opacity-35"
            >
              {lang === 'ar' ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>
            <button
              type="button"
              disabled={currentPage >= 604}
              onClick={() => requestPageTurn(currentPage + 1, 'next')}
              aria-label={lang === 'ar' ? 'التالية' : 'Next'}
              className="w-9 h-9 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] flex items-center justify-center disabled:opacity-35"
            >
              {lang === 'ar' ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
            </button>
          </div>
        </div>
      )}

      {/* Pure Sacred Crystal Madina Mushaf Leaf */}
      <article
        ref={mushafLeafRef}
        onTouchStart={handleArticleTouchStart}
        onTouchMove={handleArticleTouchMove}
        onTouchEnd={handleArticleTouchEnd}
        onTouchCancel={() => {
          touchSessionRef.current = null;
          resetTouchDragVisuals();
        }}
        className={`touch-pan-y rounded-[28px] sm:rounded-[34px] mushaf-frame border border-[#DBC0C3]/65 dark:border-white/15 p-2 sm:p-4 shadow-[0_24px_60px_-14px_rgba(108,21,48,0.14)] dark:shadow-[0_24px_60px_-14px_rgba(0,0,0,0.5)] relative ${pageEnterAnim} ${
          tajweed ? 'tajweed-enabled' : ''
        } ${paperSurfaceClass}`}
      >
        {swipePreview && (
          <div
            aria-live="polite"
            className={`pointer-events-none fixed top-1/2 -translate-y-1/2 z-30 px-3.5 py-2 rounded-full shadow-lg border text-xs font-bold flex items-center gap-1.5 transition-all backdrop-blur-md ${
              swipePreview.edge === 'left' ? 'left-3' : 'right-3'
            } ${
              swipePreview.ready
                ? 'bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] border-[#8A2D46] dark:border-[#FFB2BF] scale-105'
                : 'bg-white/95 dark:bg-[#1C1B1C]/95 text-[#6C1530] dark:text-[#FFB2BF] border-[#DBC0C3]/70 dark:border-white/15'
            }`}
          >
            <span>
              {swipePreview.isNext
                ? lang === 'ar'
                  ? `الصفحة التالية · ${formatNumber(swipePreview.targetPage, lang)}`
                  : `Next · ${swipePreview.targetPage}`
                : lang === 'ar'
                ? `الصفحة السابقة · ${formatNumber(swipePreview.targetPage, lang)}`
                : `Prev · ${swipePreview.targetPage}`}
            </span>
          </div>
        )}
        <div className="rounded-[22px] sm:rounded-[26px] border border-[#DBC0C3]/45 dark:border-white/10 px-3 py-4 sm:px-9 sm:py-7 space-y-4 sm:space-y-5 relative overflow-hidden">
          {/* Subtle Geometric Corner Ornaments */}
          <svg
            aria-hidden="true"
            viewBox="0 0 28 28"
            className="w-5 h-5 absolute top-2.5 start-2.5 text-[#6C1530]/28 dark:text-[#FFB2BF]/30 pointer-events-none"
          >
            <path d="M2 16V2h14M2 8h6V2" fill="none" stroke="currentColor" strokeWidth="1.5" />
          </svg>
          <svg
            aria-hidden="true"
            viewBox="0 0 28 28"
            className="w-5 h-5 absolute top-2.5 end-2.5 text-[#6C1530]/28 dark:text-[#FFB2BF]/30 pointer-events-none -scale-x-100"
          >
            <path d="M2 16V2h14M2 8h6V2" fill="none" stroke="currentColor" strokeWidth="1.5" />
          </svg>

          {/* Top Madina Running Header Inside the Mushaf Leaf */}
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#DBC0C3]/40 dark:border-white/10 text-xs font-bold text-[#6C1530] dark:text-[#FFB2BF]">
            <button
              type="button"
              onClick={() => setJumpOpen(true)}
              className="hover:underline flex items-center gap-1.5 text-start min-h-[36px]"
            >
              <Compass className="w-3.5 h-3.5 shrink-0" />
              <span>
                {primaryChapter
                  ? lang === 'ar'
                    ? `سورة ${primaryChapter.name_arabic}`
                    : primaryChapter.name_simple
                  : copy.jumpTo}
              </span>
            </button>

            <span className="font-quran text-base sm:text-lg text-[#276866] dark:text-[#93D2CF] tabular-nums">
              {copy.juz} {formatNumber(currentJuz, lang)}
              <span aria-hidden="true" className="mx-1.5 opacity-50">·</span>
              {lang === 'ar' ? 'الحزب' : 'Hizb'} {formatNumber(currentHizb, lang)}
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setJumpTab('page');
                  setJumpOpen(true);
                }}
                className="tabular-nums text-[#554245] dark:text-[#DBC0C3] hover:text-[#6C1530] dark:hover:text-[#FFB2BF] underline-offset-4 hover:underline"
              >
                {copy.page} {formatNumber(currentPage, lang)}
              </button>
              <button
                type="button"
                onClick={handleBookmarkCurrentPage}
                aria-label={lang === 'ar' ? 'حفظ علامة لهذه الصفحة' : 'Bookmark this page'}
                className={`w-9 h-9 rounded-full flex items-center justify-center border transition-colors ${
                  isFirstVerseBookmarked || pageBookmarkFeedback
                    ? 'bg-[#F8DCDF] dark:bg-[#8A2D46]/45 border-[#6C1530]/40 dark:border-[#FFB2BF]/45 text-[#6C1530] dark:text-[#FFB2BF]'
                    : 'border-[#DBC0C3]/60 dark:border-white/15 text-[#554245] dark:text-[#DBC0C3] hover:bg-[#F7F2F3] dark:hover:bg-white/10'
                }`}
              >
                <Bookmark className={`w-4 h-4 ${isFirstVerseBookmarked || pageBookmarkFeedback ? 'fill-current' : ''}`} />
              </button>
            </div>
          </div>

          {/* Compact Single-Line Verse Tracker Strip */}
          {!focusMode && !loading && !error && verses.length > 0 && activeTrackedVerse && (
            <div className="rounded-2xl bg-[#F7F2F3]/90 dark:bg-[#201F20]/90 border border-[#DBC0C3]/45 dark:border-white/10 px-3 py-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <LocateFixed className="w-3.5 h-3.5 text-[#6C1530] dark:text-[#FFB2BF] shrink-0" />
                <p className="text-xs font-semibold text-[#1C1B1C] dark:text-[#E6E1E2] tabular-nums truncate">
                  {activeTrackedSurah
                    ? lang === 'ar'
                      ? `سورة ${activeTrackedSurah.name_arabic}`
                      : activeTrackedSurah.name_simple
                    : ''}
                  {' · '}
                  {copy.ayah} {formatNumber(activeTrackedVerse.verse_number, lang)}
                  {activePlayingVerseKey ? (
                    <span className="text-[11px] font-bold text-[#276866] dark:text-[#93D2CF]">
                      {' · '}
                      {lang === 'ar' ? 'تلاوة' : 'Audio'}
                    </span>
                  ) : null}
                </p>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => handleStepTrackedVerse(-1)}
                  disabled={currentPage <= 1 && trackedVerseIndex <= 0}
                  aria-label={lang === 'ar' ? 'الآية السابقة' : 'Previous verse'}
                  className="w-8 h-8 rounded-full border border-[#DBC0C3]/60 dark:border-white/15 bg-white/80 dark:bg-[#1C1B1C] text-[#1C1B1C] dark:text-[#E6E1E2] flex items-center justify-center hover:bg-[#F8DCDF]/55 dark:hover:bg-white/10 disabled:opacity-35"
                >
                  {lang === 'ar' ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => handleStepTrackedVerse(1)}
                  disabled={currentPage >= 604 && trackedVerseIndex >= verses.length - 1}
                  aria-label={lang === 'ar' ? 'الآية التالية' : 'Next verse'}
                  className="w-8 h-8 rounded-full border border-[#DBC0C3]/60 dark:border-white/15 bg-white/80 dark:bg-[#1C1B1C] text-[#1C1B1C] dark:text-[#E6E1E2] flex items-center justify-center hover:bg-[#F8DCDF]/55 dark:hover:bg-white/10 disabled:opacity-35"
                >
                  {lang === 'ar' ? <ChevronLeft className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={handleRestartFromFirstVerse}
                  title={lang === 'ar' ? 'من أول الآية' : 'First Verse'}
                  aria-label={lang === 'ar' ? 'من أول الآية' : 'First Verse'}
                  className="w-8 h-8 rounded-full border border-[#6C1530]/20 dark:border-[#FFB2BF]/25 bg-[#F8DCDF]/65 dark:bg-[#8A2D46]/30 text-[#6C1530] dark:text-[#FFB2BF] flex items-center justify-center hover:brightness-95"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const startVerse = verses[0] || activeTrackedVerse;
                    if (startVerse) {
                      handleSelectTrackedVerse(startVerse, true);
                      onPlayFromVerse(startVerse);
                    }
                  }}
                  aria-label={lang === 'ar' ? 'تتبع صوتي من الأول' : 'Play From First'}
                  className="min-h-[32px] px-2.5 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] text-[11px] font-bold flex items-center gap-1 hover:brightness-105 whitespace-nowrap shadow-xs"
                >
                  <Play className="w-3 h-3 fill-current" />
                  <span className="hidden sm:inline">{lang === 'ar' ? 'استماع' : 'Listen'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAutoScrollTrack((prev) => !prev)}
                  aria-pressed={autoScrollTrack}
                  title={lang === 'ar' ? 'تتبع تلقائي' : 'Auto Track'}
                  className={`min-h-[32px] px-2.5 rounded-full border text-[11px] font-bold transition-colors whitespace-nowrap ${
                    autoScrollTrack
                      ? 'border-[#276866]/25 dark:border-[#93D2CF]/25 bg-[#AEEEEB] dark:bg-[#00504E] text-[#2E6E6C] dark:text-[#93D2CF]'
                      : 'border-[#DBC0C3]/50 dark:border-white/15 bg-white/75 dark:bg-white/5 text-[#554245] dark:text-[#DBC0C3]'
                  }`}
                >
                  {lang === 'ar' ? 'تلقائي' : 'Auto'}
                </button>
              </div>
            </div>
          )}

          {loading ? (
            <div className="py-28 flex flex-col items-center justify-center gap-3 text-sm text-[#554245] dark:text-[#DBC0C3]">
              <div className="w-12 h-12 rounded-full border-4 border-[#6C1530]/15 border-t-[#6C1530] dark:border-[#FFB2BF]/20 dark:border-t-[#FFB2BF] animate-spin" />
              <span>{lang === 'ar' ? 'جارٍ فتح صفحة المصحف...' : 'Opening Mushaf page...'}</span>
            </div>
          ) : error ? (
            <div className="py-20 text-center space-y-3" role="alert">
              <p className="text-sm text-[#BA1A1A] dark:text-[#FFB4AB]">{error}</p>
              <button
                type="button"
                onClick={() => setRetryPageTick((n) => n + 1)}
                className="min-h-[42px] px-5 py-2.5 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] text-xs font-bold inline-flex items-center gap-2 hover:brightness-105"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'إعادة المحاولة' : 'Retry'}</span>
              </button>
            </div>
          ) : viewMode === 'page' ? (
            <div className="max-w-3xl mx-auto py-1 space-y-5 sm:space-y-6" dir="rtl">
              <div
                className="font-quran text-justify tracking-normal text-[#1C1B1C] dark:text-[#E6E1E2]"
                style={{ fontSize: `${fontSize}px`, lineHeight: lineSpacing, overflowWrap: 'anywhere' }}
              >
                {verses.map((v, idx) => {
                  const surahId = Number(v.verse_key.split(':')[0]);
                  const ch = chapterMap.get(surahId);
                  const isFirstVerseOfSurah = v.verse_number === 1;
                  const bm = bookmarkMap.get(v.verse_key);
                  const isPlaying = activePlayingVerseKey === v.verse_key;
                  const isTracked = !isPlaying && activeTrackedVerse?.verse_key === v.verse_key;
                  return (
                    <React.Fragment key={v.verse_key}>
                      {isFirstVerseOfSurah && (
                        <div className={`my-5 ${idx === 0 ? 'mt-0' : ''}`}>
                          <div className="rounded-2xl surah-ornate-banner py-3 px-5 flex flex-wrap items-center justify-between gap-3">
                            <span className="font-quran text-xl sm:text-2xl font-bold text-[#6C1530] dark:text-[#FFB2BF]">
                              سورة {ch?.name_arabic || surahId}
                            </span>
                            <div className="flex items-center gap-2.5">
                              {ch && (
                                <span className="font-ui text-[11px] font-medium text-[#554245] dark:text-[#DBC0C3]">
                                  {ch.revelation_place === 'makkah' ? 'مكية' : 'مدنية'} ·{' '}
                                  {ch.verses_count.toLocaleString('ar-EG')} آية
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  handleSelectTrackedVerse(v, true);
                                  onPlayFromVerse(v);
                                }}
                                aria-label={lang === 'ar' ? 'تشغيل متتبع من أول آية' : 'Play tracked from Ayah 1'}
                                title={lang === 'ar' ? 'تلاوة متتبعة من أول آية' : 'Tracked recitation from Ayah 1'}
                                className="h-9 px-3 rounded-full bg-[#AEEEEB] dark:bg-[#00504E] text-[#2E6E6C] dark:text-[#93D2CF] font-ui text-[11px] font-bold flex items-center gap-1 hover:brightness-95 transition-all"
                              >
                                <Play className="w-3.5 h-3.5 fill-current" />
                                <span>{lang === 'ar' ? 'من آية ١' : 'Ayah 1'}</span>
                              </button>
                              {onDownloadSurahFromMushaf && (
                                <button
                                  type="button"
                                  disabled={downloadingSurahId === surahId}
                                  onClick={async () => {
                                    setDownloadingSurahId(surahId);
                                    setSurahDownloadNotice(null);
                                    try {
                                      const msg = await onDownloadSurahFromMushaf(surahId);
                                      if (typeof msg === 'string' && msg) {
                                        setSurahDownloadNotice({ surahId, text: msg });
                                      }
                                    } finally {
                                      setDownloadingSurahId(null);
                                    }
                                  }}
                                  aria-label={lang === 'ar' ? 'تنزيل السورة مباشرة للهاتف' : 'Download Surah to phone'}
                                  title={lang === 'ar' ? 'تنزيل السورة مباشرة للهاتف (MP3)' : 'Download Surah to phone (MP3)'}
                                  className="w-9 h-9 rounded-full bg-[#AEEEEB]/75 dark:bg-[#00504E]/80 text-[#2E6E6C] dark:text-[#93D2CF] flex items-center justify-center hover:brightness-95 disabled:opacity-60 transition-all"
                                >
                                  {downloadingSurahId === surahId ? (
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                  ) : (
                                    <FolderDown className="w-4 h-4" />
                                  )}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onPlaySurahFromMushaf(surahId)}
                                aria-label={lang === 'ar' ? 'استماع للسورة كاملة' : 'Listen full Surah'}
                                title={activeReciterName || (lang === 'ar' ? 'استماع للسورة كاملة' : 'Listen full Surah')}
                                className="w-9 h-9 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] flex items-center justify-center hover:brightness-105 transition-all overflow-hidden p-0.5"
                              >
                                {activeReciterId || activeReciterName ? (
                                  <ReciterAvatar
                                    name={activeReciterName || ''}
                                    reciterId={activeReciterId}
                                    size="xs"
                                    className="w-8 h-8 border-white/65"
                                  />
                                ) : (
                                  <Headphones className="w-4 h-4" />
                                )}
                              </button>
                            </div>
                          </div>
                          {surahDownloadNotice?.surahId === surahId && (
                            <p className="mt-1.5 text-center font-ui text-[11px] font-semibold text-[#276866] dark:text-[#93D2CF]">
                              {surahDownloadNotice.text}
                            </p>
                          )}
                          {ch?.bismillah_pre && (
                            <p className="font-quran text-center text-xl sm:text-2xl my-3 text-[#1C1B1C] dark:text-[#E6E1E2]">
                              بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ
                            </p>
                          )}
                        </div>
                      )}
                      <span
                        ref={setVerseRef(v.verse_key)}
                        data-verse-key={v.verse_key}
                        role="button"
                        tabIndex={0}
                        onClick={() => {
                          if (suppressTapAfterSwipeRef.current) return;
                          handleSelectTrackedVerse(v, false);
                          setSelectedVerse(v);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            handleSelectTrackedVerse(v, false);
                            setSelectedVerse(v);
                          }
                        }}
                        className={`cursor-pointer px-1 transition-colors hover:bg-[#F8DCDF]/50 dark:hover:bg-[#8A2D46]/25 ${highlightBgClass(
                          bm?.highlightColor
                        )} ${
                          isPlaying
                            ? 'ring-2 ring-[#276866] dark:ring-[#93D2CF] rounded-md bg-[#AEEEEB]/35 dark:bg-[#00504E]/45'
                            : isTracked
                            ? 'bg-[#F8DCDF]/60 dark:bg-[#8A2D46]/35 ring-1 ring-[#6C1530]/35 dark:ring-[#FFB2BF]/40 rounded-md underline decoration-[#6C1530]/45 dark:decoration-[#FFB2BF]/45 decoration-2 underline-offset-8'
                            : ''
                        }`}
                      >
                        {renderVerseContent(v)}
                        <span
                          className={`ayah-rosette text-[0.58em] font-bold ${
                            isPlaying
                              ? 'text-[#276866] dark:text-[#93D2CF]'
                              : 'text-[#6C1530] dark:text-[#FFB2BF]'
                          }`}
                        >
                          <svg
                            viewBox="0 0 36 36"
                            aria-hidden="true"
                            className="w-full h-full pointer-events-none"
                          >
                            <polygon
                              points="18,2 22.8,6.2 29.2,6.8 29.8,13.2 34,18 29.8,22.8 29.2,29.2 22.8,29.8 18,34 13.2,29.8 6.8,29.2 6.2,22.8 2,18 6.2,13.2 6.8,6.8 13.2,6.2"
                              fill={
                                isPlaying
                                  ? 'rgba(39, 104, 102, 0.16)'
                                  : isTracked
                                  ? 'rgba(108, 21, 48, 0.14)'
                                  : 'rgba(248, 220, 223, 0.45)'
                              }
                              stroke={isPlaying ? '#276866' : isTracked ? '#6C1530' : '#887275'}
                              strokeWidth="1.6"
                            />
                            <circle
                              cx="18"
                              cy="18"
                              r="11"
                              fill="none"
                              stroke={isPlaying ? '#276866' : isTracked ? '#6C1530' : '#887275'}
                              strokeOpacity="0.45"
                              strokeWidth="0.9"
                            />
                          </svg>
                          <span className="absolute inset-0 flex items-center justify-center text-[0.72em] font-bold leading-none">
                            {v.verse_number.toLocaleString('ar-EG')}
                          </span>
                        </span>
                      </span>{' '}
                    </React.Fragment>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-3" dir="rtl">
              {verses.map((v) => {
                const surahId = Number(v.verse_key.split(':')[0]);
                const ch = chapterMap.get(surahId);
                const bm = bookmarkMap.get(v.verse_key);
                const isPlaying = activePlayingVerseKey === v.verse_key;
                const isTracked = !isPlaying && activeTrackedVerse?.verse_key === v.verse_key;
                return (
                  <div
                    key={v.verse_key}
                    ref={setVerseRef(v.verse_key)}
                    data-verse-key={v.verse_key}
                    onClick={() => {
                      if (suppressTapAfterSwipeRef.current) return;
                      handleSelectTrackedVerse(v, false);
                      setSelectedVerse(v);
                    }}
                    className={`cursor-pointer rounded-2xl border p-4 sm:p-5 transition-colors hover:border-[#6C1530]/40 dark:hover:border-[#FFB2BF]/40 ${highlightBgClass(
                      bm?.highlightColor
                    )} ${
                      isPlaying
                        ? 'ring-2 ring-[#276866] dark:ring-[#93D2CF] border-[#276866] dark:border-[#93D2CF] bg-[#AEEEEB]/25 dark:bg-[#00504E]/35'
                        : isTracked
                        ? 'ring-1 ring-[#6C1530]/45 dark:ring-[#FFB2BF]/45 border-[#6C1530]/45 dark:border-[#FFB2BF]/45 bg-[#F8DCDF]/45 dark:bg-[#8A2D46]/25'
                        : 'border-[#DBC0C3]/45 dark:border-white/12 bg-white/70 dark:bg-[#201F20]/70'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs text-[#554245] dark:text-[#DBC0C3] mb-2">
                      <span className="flex items-center gap-2">
                        {(isPlaying || isTracked) && (
                          <span
                            className={`w-2 h-2 rounded-full ${
                              isPlaying ? 'bg-[#276866] dark:bg-[#93D2CF]' : 'bg-[#6C1530] dark:bg-[#FFB2BF]'
                            }`}
                          />
                        )}
                        <span>
                          {ch?.name_arabic} · {copy.ayah} {v.verse_number.toLocaleString('ar-EG')}
                        </span>
                      </span>
                      {bm?.note && (
                        <span className="text-[#6C1530] dark:text-[#FFB2BF] font-semibold">★ ملاحظة</span>
                      )}
                    </div>
                    <p
                      className="font-quran text-[#1C1B1C] dark:text-[#E6E1E2]"
                      style={{ fontSize: `${fontSize}px`, lineHeight: lineSpacing - 0.1 }}
                    >
                      {renderVerseContent(v)}
                    </p>
                  </div>
                );
              })}
            </div>
          )}

          {/* Bottom Mushaf Progress + Page Turn Navigation */}
          <div className="pt-4 border-t border-[#DBC0C3]/35 dark:border-white/10 space-y-3">
            <progress
              value={mushafProgressPct}
              max={100}
              aria-label={lang === 'ar' ? 'التقدم في المصحف' : 'Mushaf reading progress'}
              className="crystal-download-progress w-full h-2 rounded-full overflow-hidden block"
            />
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => requestPageTurn(currentPage - 1, 'prev')}
                className="min-h-[44px] px-4 sm:px-5 rounded-full bg-white/85 dark:bg-[#201F20] border border-[#DBC0C3]/60 dark:border-white/15 text-[#1C1B1C] dark:text-[#E6E1E2] text-xs font-bold flex items-center gap-1.5 disabled:opacity-40 hover:bg-[#F7F2F3] dark:hover:bg-white/10 transition-colors"
              >
                {lang === 'ar' ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
                <span>{lang === 'ar' ? 'السابقة' : 'Previous'}</span>
              </button>

              {inlinePageJumpOpen ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const num = Math.max(1, Math.min(604, Number(pageInput) || 1));
                    requestPageTurn(num);
                    setInlinePageJumpOpen(false);
                  }}
                  className="flex items-center gap-1.5"
                >
                  <input
                    type="number"
                    min={1}
                    max={604}
                    autoFocus
                    value={pageInput}
                    onChange={(e) => setPageInput(e.target.value)}
                    onBlur={() => setInlinePageJumpOpen(false)}
                    className="w-16 min-h-[34px] px-2 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] border border-[#6C1530] dark:border-[#FFB2BF] text-xs font-bold text-center text-[#1C1B1C] dark:text-[#E6E1E2] tabular-nums"
                  />
                  <button
                    type="submit"
                    onMouseDown={(e) => e.preventDefault()}
                    className="min-h-[34px] px-3 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] text-[11px] font-bold"
                  >
                    {lang === 'ar' ? 'انتقال' : 'Go'}
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setPageInput(String(currentPage));
                    setInlinePageJumpOpen(true);
                  }}
                  title={lang === 'ar' ? 'اضغط للانتقال السريع لأي صفحة' : 'Tap to jump to page'}
                  className="min-h-[36px] px-3.5 rounded-full bg-[#F7F2F3]/85 dark:bg-[#201F20] hover:bg-[#F8DCDF]/60 dark:hover:bg-white/10 text-xs font-bold text-[#554245] dark:text-[#DBC0C3] tabular-nums transition-colors"
                >
                  {formatNumber(currentPage, lang)} / {formatNumber(604, lang)}
                </button>
              )}

              <button
                type="button"
                disabled={currentPage >= 604}
                onClick={() => requestPageTurn(currentPage + 1, 'next')}
                className="min-h-[44px] px-4 sm:px-5 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] text-xs font-bold flex items-center gap-1.5 disabled:opacity-40 hover:brightness-105 shadow-[0_8px_20px_rgba(108,21,48,0.22)] transition-all"
              >
                <span>{lang === 'ar' ? 'التالية' : 'Next'}</span>
                {lang === 'ar' ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>
      </article>

      {/* Tidy 4-Action Crystal Mushaf Dock */}
      {!focusMode && (
      <div className="rounded-full crystal-card border border-white/90 dark:border-white/12 p-1.5 grid grid-cols-4 gap-1.5 shadow-[0_16px_40px_rgba(108,21,48,0.1)]">
        <button
          type="button"
          onClick={() => setJumpOpen(true)}
          className="min-h-[42px] px-2 rounded-full bg-[#276866] dark:bg-[#93D2CF] text-white dark:text-[#003736] text-xs font-bold flex items-center justify-center gap-1.5 hover:brightness-105 truncate shadow-xs"
        >
          <Compass className="w-4 h-4 shrink-0" />
          <span className="truncate">{lang === 'ar' ? 'الفهرس' : 'Index'}</span>
        </button>

        <button
          type="button"
          onClick={() => setTafsirOpen((v) => !v)}
          aria-expanded={tafsirOpen}
          className={`min-h-[42px] px-2 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 transition-colors truncate ${
            tafsirOpen
              ? 'bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] shadow-xs'
              : 'bg-[#F7F2F3]/90 dark:bg-white/8 text-[#6C1530] dark:text-[#FFB2BF] hover:bg-[#F8DCDF]/65 dark:hover:bg-white/12'
          }`}
        >
          <BookOpen className="w-4 h-4 shrink-0" />
          <span className="truncate">{copy.tafsir}</span>
        </button>

        <button
          type="button"
          onClick={() => onPlaySurahFromMushaf(primarySurahId)}
          title={activeReciterName || undefined}
          className="min-h-[42px] px-2 rounded-full bg-[#F8DCDF]/70 dark:bg-[#8A2D46]/35 text-[#6C1530] dark:text-[#FFB2BF] text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-[#F8DCDF] dark:hover:bg-[#8A2D46]/50 truncate transition-colors"
        >
          {activeReciterId || activeReciterName ? (
            <ReciterAvatar
              name={activeReciterName || ''}
              reciterId={activeReciterId}
              size="xs"
              className="w-6 h-6 shrink-0"
            />
          ) : (
            <Headphones className="w-4 h-4 shrink-0" />
          )}
          <span className="truncate">{lang === 'ar' ? 'استماع' : 'Listen'}</span>
        </button>

        <button
          type="button"
          onClick={() => setControlsOpen((o) => !o)}
          aria-expanded={controlsOpen}
          className={`min-h-[42px] px-2 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 transition-colors truncate ${
            controlsOpen
              ? 'bg-[#AEEEEB] dark:bg-[#00504E] text-[#2E6E6C] dark:text-[#93D2CF]'
              : 'bg-[#F7F2F3]/90 dark:bg-white/8 text-[#554245] dark:text-[#DBC0C3] hover:bg-[#F8DCDF]/50 dark:hover:bg-white/12'
          }`}
        >
          <SlidersHorizontal className="w-4 h-4 shrink-0" />
          <span className="truncate">{lang === 'ar' ? 'العرض' : 'Display'}</span>
        </button>
      </div>
      )}

      {/* Dedicated Inline Tafsir Study Card */}
      {tafsirOpen && (
        <section
          aria-label={copy.tafsir}
          className="rounded-3xl crystal-card border border-white/90 dark:border-white/12 p-5 sm:p-6 space-y-4 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.12)]"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {!tafsirIconSlot.hidden && (
                <span className="w-10 h-10 rounded-full bg-[#F8DCDF]/80 dark:bg-[#8A2D46]/40 border border-white/80 dark:border-white/15 flex items-center justify-center shrink-0 shadow-xs text-[#6C1530] dark:text-[#FFB2BF]">
                  <CrystalSlotIcon iconKey="tafsir" filled className="text-[22px]" />
                </span>
              )}
              <div>
                <h2 className="text-base font-bold text-[#6C1530] dark:text-[#FFB2BF]">
                  {tafsirSlug === 'saadi' ? copy.tafsirSaadi : copy.tafsirMuyassar}
                </h2>
                <p className="text-xs text-[#554245] dark:text-[#DBC0C3]">
                  {lang === 'ar'
                    ? 'اختر الآية ونوع التفسير لقراءة المعنى بوضوح'
                    : 'Select any verse from this page and switch between Tafsir sources'}
                </p>
              </div>
            </div>

            <div className="flex p-1 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/40 dark:border-white/10">
              <button
                type="button"
                onClick={() => setTafsirSlug('muyassar')}
                className={`min-h-[38px] px-4 rounded-full text-xs font-bold transition-colors ${
                  tafsirSlug === 'muyassar'
                    ? 'bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29]'
                    : 'text-[#554245] dark:text-[#DBC0C3]'
                }`}
              >
                {copy.tafsirMuyassar}
              </button>
              <button
                type="button"
                onClick={() => setTafsirSlug('saadi')}
                className={`min-h-[38px] px-4 rounded-full text-xs font-bold transition-colors ${
                  tafsirSlug === 'saadi'
                    ? 'bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29]'
                    : 'text-[#554245] dark:text-[#DBC0C3]'
                }`}
              >
                {copy.tafsirSaadi}
              </button>
            </div>
          </div>

          {verses.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="tafsir-verse-select" className="text-xs font-bold text-[#554245] dark:text-[#DBC0C3]">
                {lang === 'ar' ? 'الآية:' : 'Verse:'}
              </label>
              <select
                id="tafsir-verse-select"
                value={tafsirVerseKey || verses[0]?.verse_key || ''}
                onChange={(e) => setTafsirVerseKey(e.target.value)}
                className="min-h-[40px] px-3.5 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/55 dark:border-white/12 text-xs font-semibold text-[#1C1B1C] dark:text-[#E6E1E2] max-w-full"
              >
                {verses.map((v) => {
                  const sId = Number(v.verse_key.split(':')[0]);
                  const ch = chapterMap.get(sId);
                  return (
                    <option key={v.verse_key} value={v.verse_key}>
                      {ch?.name_arabic || sId} — {copy.ayah} {formatNumber(v.verse_number, lang)}
                    </option>
                  );
                })}
              </select>
            </div>
          )}

          {activeTafsirVerse && (
            <p className="font-quran text-xl leading-[2.05] px-4 py-3 rounded-2xl bg-[#F7F2F3]/90 dark:bg-[#201F20]/90 border border-[#DBC0C3]/40 dark:border-white/10 text-[#1C1B1C] dark:text-[#E6E1E2]" dir="rtl">
              {activeTafsirVerse.text_uthmani}{' '}
              <span className="text-sm font-ui font-bold text-[#6C1530] dark:text-[#FFB2BF]">
                ({formatNumber(activeTafsirVerse.verse_number, lang)})
              </span>
            </p>
          )}

          <div className="rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/40 dark:border-white/10 p-4 sm:p-5 space-y-2 min-h-[110px]">
            <p className="text-xs font-bold text-[#276866] dark:text-[#93D2CF]">
              {tafsirContent?.resourceName || (tafsirSlug === 'saadi' ? copy.tafsirSaadi : copy.tafsirMuyassar)}
            </p>
            {loadingTafsir ? (
              <div className="flex items-center gap-2.5 text-xs text-[#554245] dark:text-[#DBC0C3] py-3">
                <Loader2 className="w-4 h-4 animate-spin text-[#6C1530] dark:text-[#FFB2BF]" />
                <span>{lang === 'ar' ? 'جارٍ تحميل التفسير...' : 'Loading Tafsir...'}</span>
              </div>
            ) : tafsirError ? (
              <div className="flex flex-wrap items-center justify-between gap-2 py-2" role="alert">
                <span className="text-xs text-[#BA1A1A] dark:text-[#FFB4AB]">
                  {lang === 'ar' ? 'تعذر تحميل التفسير حالياً.' : 'Unable to load Tafsir right now.'}
                </span>
                <button
                  type="button"
                  onClick={() => setTafsirRetryTick((n) => n + 1)}
                  className="min-h-[38px] px-4 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] text-xs font-bold hover:brightness-105"
                >
                  {lang === 'ar' ? 'إعادة المحاولة' : 'Retry'}
                </button>
              </div>
            ) : (
              <p className="text-sm sm:text-base leading-[1.95] text-[#1C1B1C] dark:text-[#E6E1E2]">
                {tafsirContent?.text || (lang === 'ar' ? 'اختر آية لعرض تفسيرها.' : 'Select a verse to read Tafsir.')}
              </p>
            )}
          </div>
        </section>
      )}

      {/* Display & Comfortable Reading Settings */}
      {controlsOpen && (
        <div className="rounded-3xl crystal-card border border-white/90 dark:border-white/12 p-4 space-y-3 shadow-[0_16px_40px_rgba(108,21,48,0.1)]">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex p-1 rounded-full bg-[#F7F2F3] dark:bg-[#201F20]">
              <button
                type="button"
                onClick={() => setViewMode('page')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors ${
                  viewMode === 'page'
                    ? 'bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29]'
                    : 'text-[#554245] dark:text-[#DBC0C3]'
                }`}
              >
                {copy.mushafPageMode}
              </button>
              <button
                type="button"
                onClick={() => setViewMode('verse')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors ${
                  viewMode === 'verse'
                    ? 'bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29]'
                    : 'text-[#554245] dark:text-[#DBC0C3]'
                }`}
              >
                {copy.mushafVerseMode}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setTajweed(!tajweed)}
                className={`min-h-[40px] px-3.5 rounded-full border text-xs font-bold flex items-center gap-1.5 transition-colors ${
                  tajweed
                    ? 'border-[#276866]/25 dark:border-[#93D2CF]/25 bg-[#AEEEEB] dark:bg-[#00504E] text-[#2E6E6C] dark:text-[#93D2CF]'
                    : 'border-[#DBC0C3]/55 dark:border-white/15 bg-white/80 dark:bg-[#201F20] text-[#554245] dark:text-[#DBC0C3]'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{copy.tajweedColors}</span>
              </button>

              <div className="flex items-center gap-1 border border-[#DBC0C3]/50 dark:border-white/12 rounded-full p-1 bg-[#F7F2F3] dark:bg-[#201F20]">
                <span className="text-[11px] font-semibold text-[#554245] dark:text-[#DBC0C3] px-2">
                  {lang === 'ar' ? 'الورق' : 'Paper'}
                </span>
                {(
                  [
                    { id: 'warm', labelAr: 'دافئ', labelEn: 'Warm' },
                    { id: 'ivory', labelAr: 'عاجي', labelEn: 'Ivory' },
                    { id: 'sepia', labelAr: 'كريمي', labelEn: 'Sepia' },
                  ] as const
                ).map((tone) => (
                  <button
                    key={tone.id}
                    type="button"
                    onClick={() => updatePaperTone(tone.id)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors ${
                      paperTone === tone.id
                        ? 'bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29]'
                        : 'text-[#554245] dark:text-[#DBC0C3]'
                    }`}
                  >
                    {lang === 'ar' ? tone.labelAr : tone.labelEn}
                  </button>
                ))}
              </div>

              {onToggleTheme && (
                <button
                  type="button"
                  onClick={onToggleTheme}
                  className="min-h-[40px] px-3.5 rounded-full border border-[#DBC0C3]/55 dark:border-white/15 bg-white/85 dark:bg-[#201F20] text-[#1C1B1C] dark:text-[#E6E1E2] text-xs font-bold flex items-center gap-1.5 hover:bg-[#F7F2F3] dark:hover:bg-white/10"
                >
                  {theme === 'light' ? (
                    <Moon className="w-3.5 h-3.5 text-[#6C1530]" />
                  ) : (
                    <Sun className="w-3.5 h-3.5 text-[#FFB2BF]" />
                  )}
                  <span>{theme === 'light' ? copy.darkMode : copy.lightMode}</span>
                </button>
              )}

              {/* Font size stepper */}
              <div className="flex items-center gap-1 border border-[#DBC0C3]/50 dark:border-white/12 rounded-full px-1.5 py-1 bg-[#F7F2F3] dark:bg-[#201F20]">
                <button
                  type="button"
                  aria-label={lang === 'ar' ? 'تصغير الخط' : 'Decrease font'}
                  onClick={() => updateFontSize(fontSize - 2)}
                  className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-[#F8DCDF]/60 dark:hover:bg-white/10"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="text-xs font-bold w-7 text-center tabular-nums text-[#1C1B1C] dark:text-[#E6E1E2]">{fontSize}</span>
                <button
                  type="button"
                  aria-label={lang === 'ar' ? 'تكبير الخط' : 'Increase font'}
                  onClick={() => updateFontSize(fontSize + 2)}
                  className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-[#F8DCDF]/60 dark:hover:bg-white/10"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Line spacing control */}
              <div className="flex items-center gap-1 border border-[#DBC0C3]/50 dark:border-white/12 rounded-full p-1 bg-[#F7F2F3] dark:bg-[#201F20]">
                <span className="text-[11px] font-semibold text-[#554245] dark:text-[#DBC0C3] px-2">
                  {lang === 'ar' ? 'التباعد' : 'Spacing'}
                </span>
                {(
                  [
                    { val: 2.15, labelAr: 'مضغوط', labelEn: 'Tight' },
                    { val: 2.38, labelAr: 'متوسط', labelEn: 'Normal' },
                    { val: 2.7, labelAr: 'مريح', labelEn: 'Wide' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.val}
                    type="button"
                    onClick={() => setLineSpacing(opt.val)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors ${
                      lineSpacing === opt.val
                        ? 'bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29]'
                        : 'text-[#554245] dark:text-[#DBC0C3]'
                    }`}
                  >
                    {lang === 'ar' ? opt.labelAr : opt.labelEn}
                  </button>
                ))}
              </div>

              {lang === 'ar' && (
                <div className="flex items-center gap-1 border border-[#DBC0C3]/50 dark:border-white/12 rounded-full p-1 bg-[#F7F2F3] dark:bg-[#201F20]">
                  <span className="text-[11px] font-semibold text-[#554245] dark:text-[#DBC0C3] px-2">
                    التقليب باللمس
                  </span>
                  {(
                    [
                      { id: 'book', label: 'يميناً للتالي (مصحف)' },
                      { id: 'carousel', label: 'يساراً للتالي' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateSwipeMode(opt.id)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors ${
                        swipeMode === opt.id
                          ? 'bg-[#276866] dark:bg-[#93D2CF] text-white dark:text-[#003736]'
                          : 'text-[#554245] dark:text-[#DBC0C3]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {tajweed && (
            <div className="pt-2 border-t border-[#DBC0C3]/35 dark:border-white/10 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] text-[#554245] dark:text-[#DBC0C3]">
              <span>
                <span className="font-bold text-[#005C26] dark:text-[#83D38F]">●</span>{' '}
                {lang === 'ar' ? 'إخفاء وغنة' : 'Ikhafa / Ghunnah'}
              </span>
              <span>
                <span className="font-bold text-[#0284c7] dark:text-[#38bdf8]">●</span>{' '}
                {lang === 'ar' ? 'قلقلة' : 'Qalqalah'}
              </span>
              <span>
                <span className="font-bold text-[#b8860b] dark:text-[#e5b84b]">●</span>{' '}
                {lang === 'ar' ? 'مد طبيعي وجائز' : 'Madd'}
              </span>
              <span>
                <span className="font-bold text-[#b91c1c] dark:text-[#f87171]">●</span>{' '}
                {lang === 'ar' ? 'مد واجب ولازم' : 'Heavy Madd'}
              </span>
              <span>
                <span className="font-bold text-[#7e22ce] dark:text-[#c084fc]">●</span>{' '}
                {lang === 'ar' ? 'إقلاب' : 'Iqlab'}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Quick Jump Modal */}
      {jumpOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={copy.jumpTo}
          className="fixed inset-0 z-50 bg-[#1C1B1C]/50 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-lg max-h-[82vh] flex flex-col rounded-3xl bg-[#FDF8F9]/96 dark:bg-[#1C1B1C]/96 backdrop-blur-2xl border border-white/90 dark:border-white/12 p-5 space-y-4 shadow-[0_24px_60px_rgba(108,21,48,0.2)]">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base text-[#1C1B1C] dark:text-[#E6E1E2] flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-full bg-[#F8DCDF] dark:bg-[#8A2D46]/40 flex items-center justify-center">
                  <BookOpen className="w-4 h-4 text-[#6C1530] dark:text-[#FFB2BF]" />
                </span>
                <span>{copy.jumpTo}</span>
              </h3>
              <button
                type="button"
                onClick={() => setJumpOpen(false)}
                className="min-h-[36px] px-4 py-1.5 rounded-full text-xs font-bold bg-[#F7F2F3] dark:bg-[#201F20] text-[#554245] dark:text-[#DBC0C3]"
              >
                {lang === 'ar' ? 'إغلاق' : 'Close'}
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1 p-1 rounded-full bg-[#F7F2F3] dark:bg-[#201F20]">
              {(['surah', 'juz', 'page'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setJumpTab(tab)}
                  className={`min-h-[38px] rounded-full text-xs font-bold transition-colors ${
                    jumpTab === tab
                      ? 'bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29]'
                      : 'text-[#554245] dark:text-[#DBC0C3]'
                  }`}
                >
                  {tab === 'surah' ? copy.surahsTab : tab === 'juz' ? copy.juzsTab : copy.pagesTab}
                </button>
              ))}
            </div>

            {jumpTab === 'surah' && (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={surahFilter}
                    onChange={(e) => setSurahFilter(e.target.value)}
                    placeholder={lang === 'ar' ? 'ابحث باسم السورة أو رقمها...' : 'Filter by surah name or number...'}
                    className="flex-1 min-w-[160px] min-h-[42px] px-4 rounded-full bg-white dark:bg-[#201F20] border border-[#DBC0C3]/55 dark:border-white/12 text-xs text-[#1C1B1C] dark:text-[#E6E1E2] focus:outline-none focus:border-[#6C1530]"
                  />
                  <select
                    value={surahSortMode}
                    onChange={(e) =>
                      setSurahSortMode(e.target.value as 'mushaf' | 'alpha' | 'longest' | 'shortest')
                    }
                    aria-label={lang === 'ar' ? 'ترتيب السور' : 'Sort surahs'}
                    className="min-h-[42px] px-3.5 rounded-full bg-white dark:bg-[#201F20] border border-[#DBC0C3]/55 dark:border-white/12 text-xs font-semibold text-[#1C1B1C] dark:text-[#E6E1E2]"
                  >
                    <option value="mushaf">{lang === 'ar' ? 'ترتيب المصحف (١–١١٤)' : 'Mushaf Order (1–114)'}</option>
                    <option value="alpha">{lang === 'ar' ? 'أبجدي (أ–ي)' : 'Alphabetical'}</option>
                    <option value="longest">{lang === 'ar' ? 'الأطول أولاً' : 'Longest First'}</option>
                    <option value="shortest">{lang === 'ar' ? 'الأقصر أولاً' : 'Shortest First'}</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => setSurahIndexLayout((m) => (m === 'list' ? 'cards' : 'list'))}
                    aria-label={lang === 'ar' ? 'تبديل طريقة العرض' : 'Toggle layout'}
                    className="w-10 h-10 rounded-full border border-[#DBC0C3]/55 dark:border-white/12 bg-white dark:bg-[#201F20] flex items-center justify-center text-[#6C1530] dark:text-[#FFB2BF]"
                  >
                    {surahIndexLayout === 'list' ? (
                      <LayoutGrid className="w-4 h-4" />
                    ) : (
                      <List className="w-4 h-4" />
                    )}
                  </button>
                </div>

                {/* Filter Chips */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  {(
                    [
                      { id: 'all', ar: `الكل (${formatNumber(chapters.length, 'ar')})`, en: `All (${chapters.length})` },
                      { id: 'makkah', ar: 'مكية', en: 'Makki' },
                      { id: 'madinah', ar: 'مدنية', en: 'Madani' },
                      { id: 'long', ar: 'السور الطوال', en: 'Long Surahs' },
                      { id: 'short', ar: 'قصار المفصل', en: 'Short Surahs' },
                      { id: 'bookmarked', ar: `المحفوظة (${formatNumber(bookmarkedSurahIds.size, 'ar')})`, en: `Bookmarked (${bookmarkedSurahIds.size})` },
                    ] as const
                  ).map((chip) => (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => setSurahCategoryFilter(chip.id)}
                      className={`min-h-[34px] px-3 rounded-full text-[11px] font-bold shrink-0 transition-colors whitespace-nowrap ${
                        surahCategoryFilter === chip.id
                          ? 'bg-[#276866] dark:bg-[#93D2CF] text-white dark:text-[#003736]'
                          : 'bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/45 dark:border-white/10 text-[#554245] dark:text-[#DBC0C3]'
                      }`}
                    >
                      {lang === 'ar' ? chip.ar : chip.en}
                    </button>
                  ))}
                </div>

                <div
                  className={
                    surahIndexLayout === 'cards'
                      ? 'overflow-y-auto grid grid-cols-2 gap-2.5 max-h-[40vh] pe-1'
                      : 'overflow-y-auto divide-y divide-[#DBC0C3]/35 dark:divide-white/10 max-h-[40vh]'
                  }
                >
                  {filteredChapters.map((c) =>
                    surahIndexLayout === 'cards' ? (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          onChangePage(c.pages[0], c.id, 1);
                          setJumpOpen(false);
                        }}
                        className="rounded-2xl border border-[#DBC0C3]/45 dark:border-white/10 bg-white dark:bg-[#201F20] p-3 text-start hover:border-[#6C1530] dark:hover:border-[#FFB2BF] transition-colors space-y-1.5"
                      >
                        <div className="flex items-center justify-between text-[11px] text-[#554245] dark:text-[#DBC0C3] tabular-nums">
                          <span className="font-bold text-[#6C1530] dark:text-[#FFB2BF]">
                            {formatNumber(c.id, lang)}
                          </span>
                          <span>
                            {c.revelation_place === 'makkah'
                              ? lang === 'ar'
                                ? 'مكية'
                                : 'Makki'
                              : lang === 'ar'
                              ? 'مدنية'
                              : 'Madani'}
                          </span>
                        </div>
                        <p className="font-quran text-xl font-bold text-[#1C1B1C] dark:text-[#E6E1E2] truncate">
                          {lang === 'ar' ? c.name_arabic : c.name_simple}
                        </p>
                        <p className="text-[11px] text-[#554245] dark:text-[#DBC0C3] tabular-nums">
                          {formatNumber(c.verses_count, lang)} {copy.ayah} · {copy.page} {formatNumber(c.pages[0], lang)}
                        </p>
                      </button>
                    ) : (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          onChangePage(c.pages[0], c.id, 1);
                          setJumpOpen(false);
                        }}
                        className="w-full py-3 px-2.5 flex items-center justify-between text-start hover:bg-[#F7F2F3] dark:hover:bg-white/5 rounded-xl transition-colors"
                      >
                        <div>
                          <p className="font-bold text-sm text-[#1C1B1C] dark:text-[#E6E1E2]">
                            {formatNumber(c.id, lang)}. {lang === 'ar' ? c.name_arabic : c.name_simple}
                          </p>
                          <p className="text-[11px] text-[#554245] dark:text-[#DBC0C3] tabular-nums">
                            {c.revelation_place === 'makkah'
                              ? lang === 'ar'
                                ? 'مكية'
                                : 'Makki'
                              : lang === 'ar'
                              ? 'مدنية'
                              : 'Madani'}{' '}
                            · {formatNumber(c.verses_count, lang)} {copy.ayah} · {copy.page} {formatNumber(c.pages[0], lang)}
                          </p>
                        </div>
                        <span className="font-quran text-lg text-[#6C1530] dark:text-[#FFB2BF]">{c.name_arabic}</span>
                      </button>
                    )
                  )}
                </div>

                {chapters.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const pool = filteredChapters.length > 0 ? filteredChapters : chapters;
                      const picked = pool[Math.floor(Math.random() * pool.length)];
                      if (picked) {
                        onChangePage(picked.pages[0], picked.id, 1);
                        onPlaySurahFromMushaf(picked.id);
                        setJumpOpen(false);
                      }
                    }}
                    className="w-full min-h-[44px] rounded-full bg-[#AEEEEB] dark:bg-[#00504E] text-[#2E6E6C] dark:text-[#93D2CF] text-xs font-bold flex items-center justify-center gap-2 hover:brightness-95 transition-all"
                  >
                    <Shuffle className="w-4 h-4" />
                    <span>{lang === 'ar' ? 'تشغيل عشوائي لكامل المصحف' : 'Shuffle Play Entire Quran'}</span>
                  </button>
                )}
              </>
            )}

            {jumpTab === 'juz' && (
              <div className="grid grid-cols-3 gap-2 overflow-y-auto max-h-[50vh]">
                {JUZ_START_PAGES.map((startPage, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => {
                      onChangePage(startPage);
                      setJumpOpen(false);
                    }}
                    className="p-3 rounded-2xl border border-[#DBC0C3]/45 dark:border-white/10 bg-white dark:bg-[#201F20] hover:border-[#6C1530] dark:hover:border-[#FFB2BF] text-center transition-colors"
                  >
                    <p className="font-bold text-xs text-[#1C1B1C] dark:text-[#E6E1E2]">
                      {copy.juz} {formatNumber(i + 1, lang)}
                    </p>
                    <p className="text-[11px] text-[#554245] dark:text-[#DBC0C3] tabular-nums">
                      {copy.page} {formatNumber(startPage, lang)}
                    </p>
                  </button>
                ))}
              </div>
            )}

            {jumpTab === 'page' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const num = Math.max(1, Math.min(604, Number(pageInput) || 1));
                  onChangePage(num);
                  setJumpOpen(false);
                }}
                className="space-y-4 py-4"
              >
                <input
                  type="number"
                  min={1}
                  max={604}
                  value={pageInput}
                  onChange={(e) => setPageInput(e.target.value)}
                  className="w-full min-h-[46px] px-4 rounded-full bg-white dark:bg-[#201F20] border border-[#DBC0C3]/55 dark:border-white/12 text-sm text-[#1C1B1C] dark:text-[#E6E1E2] tabular-nums focus:outline-none focus:border-[#6C1530]"
                />
                <button
                  type="submit"
                  className="w-full min-h-[44px] rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] text-sm font-bold"
                >
                  {lang === 'ar' ? 'انتقال إلى الصفحة' : 'Go to Page'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      <VerseSheet
        verse={selectedVerse}
        surahName={
          selectedVerse
            ? chapterMap.get(Number(selectedVerse.verse_key.split(':')[0]))?.name_arabic || ''
            : ''
        }
        lang={lang}
        existingBookmark={selectedVerse ? bookmarkMap.get(selectedVerse.verse_key) : undefined}
        activeReciterId={activeReciterId}
        activeReciterName={activeReciterName}
        navIcons={navIcons}
        customIcons={customIcons}
        canStepPrev={selectedVerseIndex > 0}
        canStepNext={selectedVerseIndex >= 0 && selectedVerseIndex < verses.length - 1}
        onStepVerse={(delta) => {
          const next = verses[selectedVerseIndex + delta];
          if (next) {
            handleSelectTrackedVerse(next, true);
            setSelectedVerse(next);
          }
        }}
        onClose={() => setSelectedVerse(null)}
        onSaveBookmark={(color, note) => {
          if (selectedVerse) {
            onSaveBookmark(selectedVerse, color, note);
            setSelectedVerse(null);
          }
        }}
        onPlayVerse={(v) => {
          onPlayFromVerse(v);
          setSelectedVerse(null);
        }}
        onRequireAuthForUsage={onRequireAuthForUsage}
      />
    </div>
  );
});
