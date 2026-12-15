import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Download,
  FolderDown,
  Headphones,
  Heart,
  ListMusic,
  Loader2,
  Pause,
  Play,
  Radio,
  RefreshCw,
  Search,
  Shuffle,
  SlidersHorizontal,
  Star,
  X,
} from 'lucide-react';
import {
  AudioTrack,
  Chapter,
  FavoriteRadio,
  Language,
  LastListenedInfo,
  Moshaf,
  RadioStation,
  Reciter,
  Verse,
} from '../types/nour';
import { formatNumber, t } from '../i18n/translations';
import {
  fetchAyahAudioUrl,
  fetchChapterAyahAudioUrls,
  fetchQdcReciters,
  fetchVersesByChapter,
  matchReciterToQdcId,
  QdcReciter,
  stripArabicDiacritics,
} from '../services/quranApi';
import {
  buildSurahAudioUrl,
  categorizeRadio,
  downloadSurahToDevice,
  extractRadioReciterHint,
  fetchRadios,
  fetchReciters,
  getOfflineTracksMeta,
  OFFLINE_UPDATED_EVENT,
  OfflineTrackMeta,
  RadioCategory,
  removeOfflineAudio,
  saveAudioOffline,
} from '../services/mp3QuranApi';
import { applyReciterDocumentMeta, applyRouteDocumentMeta } from '../utils/seoRoutes';
import { readUserScoped, writeUserScoped } from '../utils/userStorage';
import { ReciterAvatar } from './ReciterAvatar';
import crystalBackdropImg from '../assets/images/crystal_player_backdrop_1796480054499.jpg';

interface ListenViewProps {
  uid: string;
  lang: Language;
  chapters: Chapter[];
  activeTrack: AudioTrack | null;
  isPlaying: boolean;
  favoriteRadios: FavoriteRadio[];
  favoriteReciterIds?: number[];
  defaultReciterId: number;
  lastListened?: LastListenedInfo | null;
  audioError?: string | null;
  initialOpenReciterId?: number | null;
  initialSubTab?: 'reciters' | 'radios' | null;
  onPlayTrack: (track: AudioTrack) => void;
  onTogglePlayPause: () => void;
  onToggleFavoriteRadio: (radio: RadioStation) => void;
  onToggleFavoriteReciter?: (reciterId: number) => void;
  onSelectDefaultReciter: (reciterId: number) => void;
  onOpenMushafPage?: (page: number) => void;
  onResumeLastListened?: (info: LastListenedInfo) => void;
  onSetPlaybackQueue?: (tracks: AudioTrack[]) => void;
  onRetryAudio?: () => void;
  onClearInitialReciter?: () => void;
  onClearInitialSubTab?: () => void;
  onRequireAuthForUsage?: (titleAr: string, titleEn: string, descAr: string, descEn: string) => boolean;
  isActive?: boolean;
}

const FEATURED_KEYWORDS = [
  'العفاسي',
  'الحصري',
  'المنشاوي',
  'عبدالباسط',
  'المعيقلي',
  'السديس',
  'الدوسري',
  'الشريم',
  'Alafasy',
  'Husary',
  'Minshawi',
  'Basit',
  'Sudais',
  'Muaiqly',
];

const PRIORITY_RIWAYAT_AR = ['حفص عن عاصم', 'ورش عن نافع', 'قالون عن نافع', 'الدوري'];

const QUICK_SURAH_JUMPS = [
  { id: 1, ar: 'الفاتحة', en: 'Al-Fatihah' },
  { id: 2, ar: 'البقرة', en: 'Al-Baqarah' },
  { id: 18, ar: 'الكهف', en: 'Al-Kahf' },
  { id: 36, ar: 'يس', en: 'Ya-Sin' },
  { id: 55, ar: 'الرحمن', en: 'Ar-Rahman' },
  { id: 56, ar: 'الواقعة', en: 'Al-Waqiah' },
  { id: 67, ar: 'الملك', en: 'Al-Mulk' },
];

const BATCH_SIZE = 24;

function normalizeSearch(value: string): string {
  return stripArabicDiacritics(value).toLowerCase().replace(/\s+/g, ' ').trim();
}

function getRecitationTypeLabel(moshaf: Moshaf, lang: Language): string {
  const n = moshaf.name || '';
  if (/مجود|تجويد|mujawwad/i.test(n) || moshaf.moshaf_type === 2) {
    return lang === 'ar' ? 'مجود' : 'Mujawwad';
  }
  if (/معلم|تحفيظ|teacher|muallim/i.test(n)) {
    return lang === 'ar' ? 'مصحف معلم' : 'Teacher';
  }
  return lang === 'ar' ? 'مرتل' : 'Murattal';
}

function extractRiwayaName(moshafName: string): string {
  return moshafName.split('-')[0].trim();
}

export const ListenView: React.FC<ListenViewProps> = React.memo(({
  uid,
  lang,
  chapters,
  activeTrack,
  isPlaying,
  favoriteRadios,
  favoriteReciterIds: favoriteReciterIdsProp,
  defaultReciterId,
  lastListened = null,
  audioError = null,
  initialOpenReciterId = null,
  initialSubTab = null,
  onPlayTrack,
  onTogglePlayPause,
  onToggleFavoriteRadio,
  onToggleFavoriteReciter,
  onSelectDefaultReciter,
  onOpenMushafPage,
  onResumeLastListened,
  onSetPlaybackQueue,
  onRetryAudio,
  onClearInitialReciter,
  onClearInitialSubTab,
  onRequireAuthForUsage,
  isActive = true,
}) => {
  const copy = t(lang);
  const [subTab, setSubTab] = useState<'reciters' | 'radios'>(initialSubTab || 'reciters');
  const [reciters, setReciters] = useState<Reciter[]>([]);
  const [radios, setRadios] = useState<RadioStation[]>([]);
  const [qdcReciters, setQdcReciters] = useState<QdcReciter[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [surahQuery, setSurahQuery] = useState('');
  const [riwayaFilter, setRiwayaFilter] = useState('all');
  const [letterFilter, setLetterFilter] = useState('all');
  const [radioCategory, setRadioCategory] = useState<RadioCategory>('all');
  const [favRecitersOnly, setFavRecitersOnly] = useState(false);
  const [favRadiosOnly, setFavRadiosOnly] = useState(false);
  const [offlineSurahsOnly, setOfflineSurahsOnly] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [visibleRecitersCount, setVisibleRecitersCount] = useState(BATCH_SIZE);

  // Synced favorite reciters (props preferred, local fallback if standalone)
  const [localFavReciters, setLocalFavReciters] = useState<number[]>(() =>
    readUserScoped<number[]>(uid, 'fav_reciters', [])
  );
  const favoriteReciterIds = favoriteReciterIdsProp ?? localFavReciters;

  // Unified Single Reciter Profile state
  const [enteredProfile, setEnteredProfile] = useState(false);
  const [selectedReciter, setSelectedReciter] = useState<Reciter | null>(null);
  const [selectedMoshafIdx, setSelectedMoshafIdx] = useState(0);
  const [profileSection, setProfileSection] = useState<'surahs' | 'ayahs'>('surahs');
  const [playAllMenuOpen, setPlayAllMenuOpen] = useState(false);

  // Verses inside Reciter Profile
  const [ayahSurahId, setAyahSurahId] = useState<number>(1);
  const [ayahSearch, setAyahSearch] = useState('');
  const [profileVerses, setProfileVerses] = useState<Verse[]>([]);
  const [ayahAudioMap, setAyahAudioMap] = useState<Record<string, string>>({});
  const [loadingAyahs, setLoadingAyahs] = useState(false);

  const [offlineList, setOfflineList] = useState<OfflineTrackMeta[]>(() => getOfflineTracksMeta());
  const [progressMap, setProgressMap] = useState<Record<string, number>>({});
  const [downloadErrorMap, setDownloadErrorMap] = useState<Record<string, string>>({});
  const [deviceDownloadMap, setDeviceDownloadMap] = useState<Record<string, number>>({});
  const [deviceNotice, setDeviceNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Debounce main search input by 250ms for smooth fast filtering
  useEffect(() => {
    const id = window.setTimeout(() => {
      setSearchQuery(searchInput);
      setVisibleRecitersCount(BATCH_SIZE);
    }, 250);
    return () => window.clearTimeout(id);
  }, [searchInput]);

  useEffect(() => {
    setVisibleRecitersCount(BATCH_SIZE);
  }, [riwayaFilter, letterFilter, favRecitersOnly, subTab]);

  useEffect(() => {
    if (!favoriteReciterIdsProp) {
      setLocalFavReciters(readUserScoped<number[]>(uid, 'fav_reciters', []));
    }
  }, [uid, favoriteReciterIdsProp]);

  useEffect(() => {
    if (!favoriteReciterIdsProp) {
      writeUserScoped(uid, 'fav_reciters', localFavReciters);
    }
  }, [uid, localFavReciters, favoriteReciterIdsProp]);

  useEffect(() => {
    const syncOffline = () => setOfflineList(getOfflineTracksMeta());
    window.addEventListener(OFFLINE_UPDATED_EVENT, syncOffline);
    return () => window.removeEventListener(OFFLINE_UPDATED_EVENT, syncOffline);
  }, []);

  const loadAudioCatalog = useCallback(() => {
    setLoading(true);
    setLoadError(null);
    return Promise.all([fetchReciters(lang), fetchRadios(lang), fetchQdcReciters().catch(() => [])])
      .then(([recData, radData, qdcData]) => {
        setReciters(recData);
        setRadios(radData);
        setQdcReciters(qdcData);
        const def = recData.find((r) => r.id === defaultReciterId) || recData[0] || null;
        setSelectedReciter((prev) => prev || def);
      })
      .catch(() => {
        setLoadError(
          lang === 'ar'
            ? 'تعذر تحميل قائمة القراء والإذاعات حاليًا. تحقق من الاتصال وأعد المحاولة.'
            : 'Unable to load reciters and live radios. Check connection and try again.'
        );
      })
      .finally(() => {
        setLoading(false);
      });
  }, [lang, defaultReciterId]);

  useEffect(() => {
    void loadAudioCatalog();
  }, [loadAudioCatalog]);

  useEffect(() => {
    if (initialSubTab) {
      setSubTab(initialSubTab);
      setEnteredProfile(false);
      onClearInitialSubTab?.();
    }
  }, [initialSubTab, onClearInitialSubTab]);

  // Allow opening a specific reciter directly (e.g. from Library Favorites or Home Top Reciters)
  useEffect(() => {
    if (!initialOpenReciterId || reciters.length === 0) return;
    const match = reciters.find((r) => r.id === initialOpenReciterId);
    if (match) {
      setSubTab('reciters');
      setSelectedReciter(match);
      setSelectedMoshafIdx(0);
      setEnteredProfile(true);
      onClearInitialReciter?.();
    }
  }, [initialOpenReciterId, reciters, onClearInitialReciter]);

  // Dynamic Document Metadata on Reciter Profile
  const selectedMoshaf = selectedReciter?.moshaf[selectedMoshafIdx] || selectedReciter?.moshaf[0] || null;
  useEffect(() => {
    if (isActive && enteredProfile && selectedReciter && selectedMoshaf) {
      applyReciterDocumentMeta(selectedReciter.name, selectedMoshaf.name, lang);
      return () => applyRouteDocumentMeta('/recitations', false, false);
    }
  }, [isActive, enteredProfile, selectedReciter, selectedMoshaf, lang]);

  const matchedQdcId = useMemo(() => {
    if (!selectedReciter) return null;
    return matchReciterToQdcId(selectedReciter.name, qdcReciters);
  }, [selectedReciter, qdcReciters]);

  // Load Surah Ayahs & Audio URLs when viewing Ayahs inside Reciter Profile
  useEffect(() => {
    if (!enteredProfile || profileSection !== 'ayahs' || !selectedReciter) return;
    let cancelled = false;
    setLoadingAyahs(true);
    const recitationId = matchedQdcId || 7;

    Promise.all([
      fetchVersesByChapter(ayahSurahId, 1, 100),
      fetchChapterAyahAudioUrls(recitationId, ayahSurahId).catch(() => ({})),
    ])
      .then(([verseRes, audioMap]) => {
        if (cancelled) return;
        setProfileVerses(verseRes.verses || []);
        setAyahAudioMap(audioMap);
      })
      .finally(() => {
        if (!cancelled) setLoadingAyahs(false);
      });

    return () => {
      cancelled = true;
    };
  }, [enteredProfile, profileSection, selectedReciter, ayahSurahId, matchedQdcId]);

  const favReciterSet = useMemo(() => new Set(favoriteReciterIds), [favoriteReciterIds]);
  const favIds = useMemo(() => new Set(favoriteRadios.map((f) => f.radioId)), [favoriteRadios]);
  const offlineUrls = useMemo(() => new Set(offlineList.map((o) => o.url)), [offlineList]);

  const toggleFavoriteReciter = (id: number) => {
    if (onToggleFavoriteReciter) {
      onToggleFavoriteReciter(id);
    } else {
      setLocalFavReciters((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [id, ...prev]));
    }
  };

  const openReciterProfile = (rec: Reciter) => {
    setSelectedReciter(rec);
    setSelectedMoshafIdx(0);
    setEnteredProfile(true);
    setPlayAllMenuOpen(false);
    onSelectDefaultReciter(rec.id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const buildTrackFromReciter = (rec: Reciter, moshaf: Moshaf, surahId: number): AudioTrack => {
    const ch = chapters.find((c) => c.id === surahId);
    const title = ch
      ? lang === 'ar'
        ? `سورة ${ch.name_arabic}`
        : `Surah ${ch.name_simple}`
      : `Surah ${surahId}`;
    return {
      id: `${rec.id}_${surahId}`,
      type: 'surah',
      title,
      subtitle: `${rec.name} · ${extractRiwayaName(moshaf.name)}`,
      url: buildSurahAudioUrl(moshaf, surahId),
      surahNumber: surahId,
      reciterId: rec.id,
      reciterName: rec.name,
      pageNumber: ch?.pages[0],
      moshafServer: moshaf.server,
    };
  };

  const handlePlaySurahWithQueue = (rec: Reciter, moshaf: Moshaf, startSurahId: number, surahList?: number[]) => {
    const ids =
      surahList && surahList.length > 0
        ? surahList
        : moshaf.surah_list
            ?.split(',')
            .map((s) => Number(s.trim()))
            .filter(Boolean) || chapters.map((c) => c.id);

    const ordered = ids.includes(startSurahId)
      ? [startSurahId, ...ids.filter((id) => id > startSurahId)]
      : [startSurahId, ...ids];

    const queueTracks = ordered.slice(0, 114).map((sid) => buildTrackFromReciter(rec, moshaf, sid));
    onSetPlaybackQueue?.(queueTracks);
    const first = queueTracks[0] || buildTrackFromReciter(rec, moshaf, startSurahId);
    if (activeTrack?.url === first.url) {
      onTogglePlayPause();
    } else {
      onPlayTrack(first);
    }
  };

  const featuredReciters = useMemo(() => {
    const picks: Reciter[] = [];
    for (const kw of FEATURED_KEYWORDS) {
      const found = reciters.find((r) => r.name.includes(kw) && !picks.some((p) => p.id === r.id));
      if (found) picks.push(found);
      if (picks.length >= 10) break;
    }
    return picks;
  }, [reciters]);

  const riwayaOptions = useMemo(() => {
    const found = new Set<string>();
    reciters.forEach((r) =>
      r.moshaf.forEach((m) => {
        const clean = extractRiwayaName(m.name);
        if (clean) found.add(clean);
      })
    );
    const prioritized = PRIORITY_RIWAYAT_AR.filter((p) =>
      Array.from(found).some((f) => f.includes(p.split(' ')[0]))
    );
    const others = Array.from(found).filter((f) => !prioritized.includes(f));
    return [...prioritized, ...others].slice(0, 16);
  }, [reciters]);

  const letterOptions = useMemo(() => {
    const set = new Set<string>();
    reciters.forEach((r) => {
      const ch = normalizeSearch(r.letter || r.name.charAt(0)).charAt(0).toUpperCase();
      if (ch) set.add(ch);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, lang));
  }, [reciters, lang]);

  // Detect if search query matches any Surah (so user can find Surah directly from search)
  const matchingSurahs = useMemo(() => {
    const q = normalizeSearch(searchQuery);
    if (!q) return [];
    const cleanQ = q.replace(/^سوره\s+/, '').replace(/^سورة\s+/, '').replace(/^surah\s+/, '');
    return chapters
      .filter((ch) => {
        if (String(ch.id) === cleanQ) return true;
        return (
          normalizeSearch(ch.name_arabic).includes(cleanQ) ||
          normalizeSearch(ch.name_simple).includes(cleanQ)
        );
      })
      .slice(0, 4);
  }, [searchQuery, chapters]);

  const filteredReciters = useMemo(() => {
    const q = normalizeSearch(searchQuery);
    const list = reciters.filter((r) => {
      if (favRecitersOnly && !favReciterSet.has(r.id)) return false;
      if (riwayaFilter !== 'all') {
        const keyWord = riwayaFilter.split(' ')[0];
        if (!r.moshaf.some((m) => m.name.includes(riwayaFilter) || m.name.includes(keyWord))) return false;
      }
      if (letterFilter !== 'all') {
        const rLetter = normalizeSearch(r.letter || r.name.charAt(0)).charAt(0).toUpperCase();
        if (rLetter !== letterFilter) return false;
      }
      if (!q) return true;
      const recNorm = normalizeSearch(r.name);
      const moshafMatches = r.moshaf.some(
        (m) =>
          normalizeSearch(m.name).includes(q) ||
          normalizeSearch(getRecitationTypeLabel(m, lang)).includes(q)
      );
      if (recNorm.includes(q) || moshafMatches) return true;
      // Match reciter if they recite the searched surah
      if (matchingSurahs.length > 0) {
        return matchingSurahs.some((s) =>
          r.moshaf.some((m) => !m.surah_list || m.surah_list.split(',').includes(String(s.id)))
        );
      }
      return false;
    });

    return [...list].sort((a, b) => {
      const aFav = favReciterSet.has(a.id) ? 0 : 1;
      const bFav = favReciterSet.has(b.id) ? 0 : 1;
      if (aFav !== bFav) return aFav - bFav;
      if (q) {
        const aStarts = normalizeSearch(a.name).startsWith(q) ? 0 : 1;
        const bStarts = normalizeSearch(b.name).startsWith(q) ? 0 : 1;
        if (aStarts !== bStarts) return aStarts - bStarts;
      }
      return 0;
    });
  }, [reciters, searchQuery, riwayaFilter, letterFilter, favRecitersOnly, favReciterSet, lang, matchingSurahs]);

  const filteredRadios = useMemo(() => {
    const q = normalizeSearch(searchQuery);
    const list = radios.filter((r) => {
      if (favRadiosOnly && !favIds.has(r.id)) return false;
      if (radioCategory !== 'all' && categorizeRadio(r) !== radioCategory) return false;
      if (!q) return true;
      return normalizeSearch(r.name).includes(q);
    });
    return [...list].sort((a, b) => {
      const aFav = favIds.has(a.id) ? 0 : 1;
      const bFav = favIds.has(b.id) ? 0 : 1;
      return aFav - bFav;
    });
  }, [radios, searchQuery, favRadiosOnly, favIds, radioCategory]);

  const availableSurahIds = useMemo(() => {
    if (!selectedMoshaf?.surah_list) return chapters.map((c) => c.id);
    return selectedMoshaf.surah_list
      .split(',')
      .map((s) => Number(s.trim()))
      .filter(Boolean);
  }, [selectedMoshaf, chapters]);

  const filteredSurahIds = useMemo(() => {
    const q = normalizeSearch(surahQuery);
    return availableSurahIds.filter((surahId) => {
      if (offlineSurahsOnly && selectedMoshaf) {
        const url = buildSurahAudioUrl(selectedMoshaf, surahId);
        if (!offlineUrls.has(url)) return false;
      }
      if (!q) return true;
      if (String(surahId) === q || String(surahId).padStart(3, '0') === q) return true;
      const ch = chapters.find((c) => c.id === surahId);
      if (!ch) return false;
      const arNorm = normalizeSearch(ch.name_arabic);
      const enNorm = normalizeSearch(ch.name_simple);
      const cleanQ = q.replace(/^سوره\s+/, '').replace(/^سورة\s+/, '').replace(/^surah\s+/, '');
      return arNorm.includes(cleanQ) || `سوره ${arNorm}`.includes(q) || enNorm.includes(cleanQ);
    });
  }, [availableSurahIds, surahQuery, offlineSurahsOnly, selectedMoshaf, offlineUrls, chapters]);

  const filteredProfileVerses = useMemo(() => {
    const q = normalizeSearch(ayahSearch);
    if (!q) return profileVerses;
    return profileVerses.filter((v) => {
      if (String(v.verse_number) === q) return true;
      return normalizeSearch(v.text_uthmani).includes(q);
    });
  }, [profileVerses, ayahSearch]);

  const handleDownloadSurah = async (url: string, title: string, surahId: number) => {
    if (!selectedReciter) return;
    if (
      onRequireAuthForUsage &&
      !onRequireAuthForUsage(
        'حفظ السور للاستماع بدون إنترنت',
        'Save Surah Offline',
        'سجّل الدخول بحسابك لحفظ التلاوات والسور وتشغيلها بدون إنترنت.',
        'Sign in to save Surahs for offline playback.'
      )
    ) {
      return;
    }
    setDownloadErrorMap((prev) => {
      const next = { ...prev };
      delete next[url];
      return next;
    });
    setProgressMap((prev) => ({ ...prev, [url]: 5 }));
    try {
      const ch = chapters.find((c) => c.id === surahId);
      await saveAudioOffline(
        {
          url,
          title,
          subtitle: selectedReciter.name,
          savedAt: new Date().toISOString(),
          kind: 'surah',
          surahNumber: surahId,
          pageNumber: ch?.pages[0],
          reciterId: selectedReciter.id,
          reciterName: selectedReciter.name,
        },
        (pct) => setProgressMap((prev) => ({ ...prev, [url]: pct }))
      );
    } catch {
      setDownloadErrorMap((prev) => ({
        ...prev,
        [url]: lang === 'ar' ? 'فشل التنزيل — أعد المحاولة' : 'Download failed — Retry',
      }));
    } finally {
      setProgressMap((prev) => {
        const next = { ...prev };
        delete next[url];
        return next;
      });
    }
  };

  const handleDownloadSurahToDevice = async (url: string, title: string, surahId: number) => {
    if (!selectedReciter) return;
    if (
      onRequireAuthForUsage &&
      !onRequireAuthForUsage(
        'تنزيل السورة للجهاز',
        'Download Surah MP3',
        'سجّل الدخول بحسابك لتنزيل ملفات التلاوة الصوتية إلى جهازك.',
        'Sign in to download audio files to your device.'
      )
    ) {
      return;
    }
    setDeviceNotice(null);
    setDeviceDownloadMap((prev) => ({ ...prev, [url]: 5 }));
    try {
      const res = await downloadSurahToDevice({
        url,
        title,
        reciterName: selectedReciter.name,
        surahNumber: surahId,
        onProgress: (pct) => setDeviceDownloadMap((prev) => ({ ...prev, [url]: pct })),
      });
      setDeviceNotice({
        type: 'ok',
        text:
          res.mode === 'native'
            ? lang === 'ar'
              ? `بدأ تنزيل «${title}» مباشرة إلى مجلد التنزيلات (${res.folder || 'Downloads/Nour'}) في هاتفك.`
              : `Downloading "${title}" directly to your phone (${res.folder || 'Downloads/Nour'}).`
            : lang === 'ar'
            ? `تم تنزيل «${title}» بصيغة MP3 على جهازك.`
            : `Downloaded "${title}" MP3 directly to your device.`,
      });
    } catch {
      setDeviceNotice({
        type: 'err',
        text:
          lang === 'ar'
            ? `تعذر تنزيل «${title}» إلى الهاتف. تحقق من الاتصال وأعد المحاولة.`
            : `Unable to download "${title}" to your device. Check connection and retry.`,
      });
    } finally {
      setDeviceDownloadMap((prev) => {
        const next = { ...prev };
        delete next[url];
        return next;
      });
    }
  };

  const handlePlayVerseInProfile = async (verse: Verse) => {
    if (!selectedReciter) return;
    const recitationId = matchedQdcId || 7;
    const url = ayahAudioMap[verse.verse_key] || (await fetchAyahAudioUrl(verse.verse_key, recitationId));
    if (activeTrack?.url === url) {
      onTogglePlayPause();
      return;
    }
    const surahId = Number(verse.verse_key.split(':')[0]);
    const ch = chapters.find((c) => c.id === surahId);
    const reciterLabel = matchedQdcId
      ? selectedReciter.name
      : `${selectedReciter.name} · ${lang === 'ar' ? 'تلاوة آية' : 'Verse Audio'}`;

    onPlayTrack({
      id: `ayah_${recitationId}_${verse.verse_key}`,
      type: 'ayah',
      title: `${ch ? (lang === 'ar' ? `سورة ${ch.name_arabic}` : ch.name_simple) : surahId} · ${copy.ayah} ${formatNumber(verse.verse_number, lang)}`,
      subtitle: reciterLabel,
      url,
      surahNumber: surahId,
      ayahNumber: verse.verse_number,
      verseKey: verse.verse_key,
      verseText: verse.text_uthmani,
      pageNumber: verse.page_number,
      reciterId: selectedReciter.id,
      qdcReciterId: recitationId,
      reciterName: selectedReciter.name,
    });
  };

  const handleDownloadVerseInProfile = async (verse: Verse) => {
    if (!selectedReciter) return;
    if (
      onRequireAuthForUsage &&
      !onRequireAuthForUsage(
        'حفظ تلاوة الآية بدون إنترنت',
        'Save Verse Audio Offline',
        'سجّل الدخول بحسابك لحفظ تلاوات الآيات على جهازك.',
        'Sign in to save verse audio offline.'
      )
    ) {
      return;
    }
    const recitationId = matchedQdcId || 7;
    const url = ayahAudioMap[verse.verse_key] || (await fetchAyahAudioUrl(verse.verse_key, recitationId));
    setProgressMap((prev) => ({ ...prev, [url]: 5 }));
    try {
      const surahId = Number(verse.verse_key.split(':')[0]);
      const ch = chapters.find((c) => c.id === surahId);
      await saveAudioOffline(
        {
          url,
          title: `${ch ? (lang === 'ar' ? `سورة ${ch.name_arabic}` : ch.name_simple) : surahId} · ${copy.ayah} ${formatNumber(verse.verse_number, lang)}`,
          subtitle: selectedReciter.name,
          savedAt: new Date().toISOString(),
          kind: 'ayah',
          surahNumber: surahId,
          ayahNumber: verse.verse_number,
          verseKey: verse.verse_key,
          verseText: verse.text_uthmani,
          pageNumber: verse.page_number,
          reciterId: selectedReciter.id,
          reciterName: selectedReciter.name,
        },
        (pct) => setProgressMap((prev) => ({ ...prev, [url]: pct }))
      );
    } catch {
      setDownloadErrorMap((prev) => ({
        ...prev,
        [url]: lang === 'ar' ? 'فشل التنزيل — أعد المحاولة' : 'Download failed — Retry',
      }));
    } finally {
      setProgressMap((prev) => {
        const next = { ...prev };
        delete next[url];
        return next;
      });
    }
  };

  const crystalBackdropLayer = (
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
  );

  // Unified Single Reciter Profile View
  if (enteredProfile && selectedReciter && selectedMoshaf) {
    const isFav = favReciterSet.has(selectedReciter.id);
    const activeChapter = chapters.find((c) => c.id === ayahSurahId);
    const savedOfflineSurahs = availableSurahIds.filter((sid) =>
      offlineUrls.has(buildSurahAudioUrl(selectedMoshaf, sid))
    );
    const reciterLastSurah =
      lastListened?.reciterId === selectedReciter.id && lastListened.surahNumber
        ? lastListened.surahNumber
        : readUserScoped<number>(uid, `reciter_last_${selectedReciter.id}`, 0);

    return (
      <div className="relative isolate space-y-5 pb-4">
        {crystalBackdropLayer}

        <div className="rounded-[28px] bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.12)] dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.5)] p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setEnteredProfile(false)}
              className="min-h-[44px] px-4 rounded-full bg-white/85 dark:bg-[#2B292B]/90 border border-[#DBC0C3]/70 dark:border-[#554245]/70 text-[#1C1B1C] dark:text-[#E6E1E2] text-xs font-bold flex items-center gap-2 hover:border-[#6C1530] dark:hover:border-[#FFB2BF] transition-colors whitespace-nowrap"
            >
              {lang === 'ar' ? <ArrowRight className="w-4 h-4 text-[#6C1530] dark:text-[#FFB2BF]" /> : <ArrowLeft className="w-4 h-4 text-[#6C1530] dark:text-[#FFB2BF]" />}
              <span>{lang === 'ar' ? 'جميع القراء' : 'All Reciters'}</span>
            </button>

            <div className="flex flex-wrap items-center gap-2">
              {reciterLastSurah > 0 && (
                <button
                  type="button"
                  onClick={() => handlePlaySurahWithQueue(selectedReciter, selectedMoshaf, reciterLastSurah, availableSurahIds)}
                  className="min-h-[44px] px-4 rounded-full bg-[#AEEEEB]/85 dark:bg-[#00504E] text-[#2E6E6C] dark:text-[#93D2CF] border border-[#276866]/20 dark:border-[#93D2CF]/25 text-xs font-bold flex items-center gap-1.5 hover:brightness-95 transition-all whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>{lang === 'ar' ? 'متابعة آخر استماع' : 'Resume Last Position'}</span>
                </button>
              )}

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setPlayAllMenuOpen((v) => !v)}
                  className="min-h-[44px] px-4 rounded-full bg-[#6C1530] hover:bg-[#8A2D46] text-white dark:bg-[#FFB2BF] dark:hover:bg-[#FFA8B9] dark:text-[#620C29] text-xs font-bold flex items-center gap-1.5 shadow-[0_10px_24px_-6px_rgba(108,21,48,0.34)] dark:shadow-[0_10px_24px_-6px_rgba(255,178,191,0.22)] transition-all whitespace-nowrap"
                >
                  <ListMusic className="w-4 h-4" />
                  <span>{lang === 'ar' ? 'تشغيل جميع السور' : 'Play All Surahs'}</span>
                </button>
                {playAllMenuOpen && (
                  <div className="absolute end-0 top-12 z-30 w-56 rounded-2xl bg-white/95 dark:bg-[#201F20]/96 backdrop-blur-2xl border border-[#DBC0C3]/65 dark:border-white/15 shadow-2xl p-1.5 space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        setPlayAllMenuOpen(false);
                        handlePlaySurahWithQueue(selectedReciter, selectedMoshaf, availableSurahIds[0] || 1, availableSurahIds);
                      }}
                      className="w-full min-h-[40px] px-3 rounded-xl text-start text-xs font-semibold text-[#1C1B1C] dark:text-[#E6E1E2] hover:bg-[#F8DCDF]/60 dark:hover:bg-[#8A2D46]/30 transition-colors"
                    >
                      {lang === 'ar' ? 'من البداية' : 'From Beginning'}
                    </button>
                    {reciterLastSurah > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setPlayAllMenuOpen(false);
                          handlePlaySurahWithQueue(selectedReciter, selectedMoshaf, reciterLastSurah, availableSurahIds);
                        }}
                        className="w-full min-h-[40px] px-3 rounded-xl text-start text-xs font-semibold text-[#1C1B1C] dark:text-[#E6E1E2] hover:bg-[#F8DCDF]/60 dark:hover:bg-[#8A2D46]/30 transition-colors"
                      >
                        {lang === 'ar' ? 'متابعة من آخر موضع' : 'From Last Position'}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={savedOfflineSurahs.length === 0}
                      onClick={() => {
                        setPlayAllMenuOpen(false);
                        if (savedOfflineSurahs.length > 0) {
                          handlePlaySurahWithQueue(selectedReciter, selectedMoshaf, savedOfflineSurahs[0], savedOfflineSurahs);
                        }
                      }}
                      className="w-full min-h-[40px] px-3 rounded-xl text-start text-xs font-semibold text-[#1C1B1C] dark:text-[#E6E1E2] hover:bg-[#F8DCDF]/60 dark:hover:bg-[#8A2D46]/30 disabled:opacity-40 transition-colors"
                    >
                      {lang === 'ar'
                        ? `السور المحفوظة فقط (${formatNumber(savedOfflineSurahs.length, lang)})`
                        : `Saved Surahs Only (${savedOfflineSurahs.length})`}
                    </button>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => toggleFavoriteReciter(selectedReciter.id)}
                className={`min-h-[44px] px-4 rounded-full border text-xs font-bold flex items-center gap-2 transition-colors whitespace-nowrap ${
                  isFav
                    ? 'bg-[#F8DCDF]/75 dark:bg-[#8A2D46]/45 border-[#6C1530]/40 dark:border-[#FFB2BF]/50 text-[#6C1530] dark:text-[#FFB2BF]'
                    : 'bg-white/80 dark:bg-[#2B292B]/85 border-[#DBC0C3]/70 dark:border-[#554245]/70 text-[#554245] dark:text-[#DBC0C3] hover:border-[#6C1530] dark:hover:border-[#FFB2BF]'
                }`}
              >
                <Star className={`w-4 h-4 ${isFav ? 'fill-[#6C1530] text-[#6C1530] dark:fill-[#FFB2BF] dark:text-[#FFB2BF]' : ''}`} />
                <span>{isFav ? (lang === 'ar' ? 'في المفضلة' : 'Favorited') : lang === 'ar' ? 'المفضلة' : 'Favorite'}</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-[#DBC0C3]/45 dark:border-[#554245]/45">
            <div className="flex items-center gap-4 min-w-0">
              <ReciterAvatar name={selectedReciter.name} reciterId={selectedReciter.id} size="xl" active />
              <div className="min-w-0 space-y-1">
                <h1 className="font-quran text-2xl sm:text-3xl font-bold text-[#6C1530] dark:text-[#FFB2BF] truncate">
                  {selectedReciter.name}
                </h1>
                <p className="text-xs font-medium text-[#554245] dark:text-[#DBC0C3]">
                  {selectedMoshaf.name} · {getRecitationTypeLabel(selectedMoshaf, lang)} · {formatNumber(availableSurahIds.length, lang)} {copy.surah}
                </p>
                {selectedReciter.moshaf.length > 1 && (
                  <select
                    value={selectedMoshafIdx}
                    onChange={(e) => setSelectedMoshafIdx(Number(e.target.value))}
                    aria-label={lang === 'ar' ? 'اختر الرواية' : 'Select Riwaya'}
                    className="mt-1 min-h-[40px] px-3.5 rounded-full bg-[#F1EDEE]/90 dark:bg-[#141314]/85 border border-[#DBC0C3]/70 dark:border-[#554245]/70 text-xs font-semibold text-[#1C1B1C] dark:text-[#E6E1E2] focus:outline-none focus:border-[#6C1530] dark:focus:border-[#FFB2BF]"
                  >
                    {selectedReciter.moshaf.map((m, idx) => (
                      <option key={m.id} value={idx}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            <div className="flex p-1 rounded-full bg-[#F1EDEE]/90 dark:bg-[#141314]/85 border border-[#DBC0C3]/55 dark:border-[#554245]/60">
              <button
                type="button"
                onClick={() => setProfileSection('surahs')}
                className={`min-h-[40px] px-4 rounded-full text-xs font-bold transition-all whitespace-nowrap ${
                  profileSection === 'surahs'
                    ? 'bg-[#6C1530] text-white dark:bg-[#FFB2BF] dark:text-[#620C29] shadow-xs'
                    : 'text-[#554245] dark:text-[#DBC0C3]'
                }`}
              >
                {lang === 'ar' ? `السور الكاملة (${formatNumber(availableSurahIds.length, lang)})` : `Full Surahs (${availableSurahIds.length})`}
              </button>
              <button
                type="button"
                onClick={() => setProfileSection('ayahs')}
                className={`min-h-[40px] px-4 rounded-full text-xs font-bold transition-all whitespace-nowrap ${
                  profileSection === 'ayahs'
                    ? 'bg-[#6C1530] text-white dark:bg-[#FFB2BF] dark:text-[#620C29] shadow-xs'
                    : 'text-[#554245] dark:text-[#DBC0C3]'
                }`}
              >
                {lang === 'ar' ? 'الآيات المقروءة' : 'Recited Verses'}
              </button>
            </div>
          </div>
        </div>

        {/* Section A: Full Surahs inside Unified Reciter Profile */}
        {profileSection === 'surahs' ? (
          <div className="rounded-[28px] bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.12)] dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.5)] p-5 space-y-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-[#554245] dark:text-[#DBC0C3] absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
                <input
                  type="text"
                  value={surahQuery}
                  onChange={(e) => setSurahQuery(e.target.value)}
                  placeholder={lang === 'ar' ? 'ابحث في سور القارئ بالاسم أو الرقم...' : 'Filter surahs...'}
                  className="w-full min-h-[44px] ps-10 pe-9 rounded-full bg-white/90 dark:bg-[#141314]/85 border border-[#DBC0C3]/65 dark:border-[#554245]/75 text-xs text-[#1C1B1C] dark:text-[#E6E1E2] placeholder:text-[#554245]/75 dark:placeholder:text-[#DBC0C3]/65 focus:outline-none focus:border-[#6C1530] dark:focus:border-[#FFB2BF]"
                />
                {surahQuery && (
                  <button
                    type="button"
                    onClick={() => setSurahQuery('')}
                    aria-label={lang === 'ar' ? 'مسح البحث' : 'Clear search'}
                    className="w-8 h-8 rounded-full flex items-center justify-center absolute top-1/2 -translate-y-1/2 end-1.5 text-[#554245] dark:text-[#DBC0C3] hover:bg-[#F8DCDF]/60 dark:hover:bg-white/10"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => setOfflineSurahsOnly((v) => !v)}
                className={`min-h-[44px] px-4 rounded-full border text-xs font-bold flex items-center gap-1.5 transition-all whitespace-nowrap ${
                  offlineSurahsOnly
                    ? 'bg-[#276866] border-[#276866] text-white dark:bg-[#93D2CF] dark:border-[#93D2CF] dark:text-[#003736]'
                    : 'bg-white/85 dark:bg-[#201F20]/90 border-[#DBC0C3]/70 dark:border-[#554245]/70 text-[#554245] dark:text-[#DBC0C3]'
                }`}
              >
                <Download className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'المحفوظة فقط' : 'Saved Only'}</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
              {QUICK_SURAH_JUMPS.map((item) => {
                const label = lang === 'ar' ? item.ar : item.en;
                const active = surahQuery === label;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSurahQuery((p) => (p === label ? '' : label))}
                    className={`min-h-[38px] px-3.5 py-1 rounded-full text-xs font-semibold border whitespace-nowrap shrink-0 transition-all ${
                      active
                        ? 'bg-[#6C1530] border-[#6C1530] text-white dark:bg-[#FFB2BF] dark:border-[#FFB2BF] dark:text-[#620C29]'
                        : 'bg-white/80 dark:bg-[#201F20]/85 border-[#DBC0C3]/65 dark:border-[#554245]/65 text-[#554245] dark:text-[#DBC0C3] hover:border-[#6C1530]/45 dark:hover:border-[#FFB2BF]/45'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            {deviceNotice && (
              <div
                role="status"
                className={`rounded-2xl px-4 py-2.5 text-xs font-semibold flex items-center justify-between gap-2 border ${
                  deviceNotice.type === 'ok'
                    ? 'bg-[#AEEEEB]/75 dark:bg-[#00504E]/75 border-[#276866]/25 text-[#1C4D4B] dark:text-[#AEEEEB]'
                    : 'bg-[#FFDAD6] dark:bg-[#93000A]/80 border-[#BA1A1A]/30 text-[#93000A] dark:text-[#FFDAD6]'
                }`}
              >
                <span>{deviceNotice.text}</span>
                <button
                  type="button"
                  onClick={() => setDeviceNotice(null)}
                  aria-label={lang === 'ar' ? 'إغلاق التنبيه' : 'Dismiss'}
                  className="w-7 h-7 rounded-full hover:bg-black/10 flex items-center justify-center shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredSurahIds.map((surahId) => {
                const ch = chapters.find((c) => c.id === surahId);
                const url = buildSurahAudioUrl(selectedMoshaf, surahId);
                const isThisTrack = activeTrack?.url === url;
                const isSaved = offlineUrls.has(url);
                const dlPct = progressMap[url];
                const devicePct = deviceDownloadMap[url];
                const dlErr = downloadErrorMap[url];
                const title = ch
                  ? lang === 'ar'
                    ? `سورة ${ch.name_arabic}`
                    : `Surah ${ch.name_simple}`
                  : `Surah ${surahId}`;

                return (
                  <div
                    key={surahId}
                    className={`rounded-2xl card-lift backdrop-blur-lg border p-3 space-y-1.5 transition-all ${
                      isThisTrack
                        ? 'border-[#6C1530]/45 dark:border-[#FFB2BF]/45 bg-[#F8DCDF]/45 dark:bg-[#8A2D46]/28 ring-2 ring-[#6C1530]/18 dark:ring-[#FFB2BF]/22'
                        : 'border-white/90 dark:border-white/10 bg-white/88 dark:bg-[#201F20]/88 shadow-[0_10px_28px_-12px_rgba(108,21,48,0.10)] dark:shadow-[0_12px_28px_-12px_rgba(0,0,0,0.45)] hover:border-[#6C1530]/35 dark:hover:border-[#FFB2BF]/35'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handlePlaySurahWithQueue(selectedReciter, selectedMoshaf, surahId, availableSurahIds)}
                        className="flex items-center gap-3 text-start flex-1 min-w-0 min-h-[44px]"
                      >
                        <span className="w-11 h-11 rounded-full bg-[#6C1530] hover:bg-[#8A2D46] text-white dark:bg-[#FFB2BF] dark:text-[#620C29] flex items-center justify-center shadow-[0_8px_20px_-6px_rgba(108,21,48,0.34)] shrink-0">
                          {isThisTrack && isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
                        </span>
                        <div className="min-w-0">
                          <p className="font-bold text-sm text-[#1C1B1C] dark:text-[#E6E1E2] truncate">{title}</p>
                          <p className="text-[11px] text-[#554245] dark:text-[#DBC0C3] tabular-nums">
                            {String(surahId).padStart(3, '0')}
                            {ch ? ` · ${formatNumber(ch.verses_count, lang)} ${copy.ayah}` : ''}
                          </p>
                        </div>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          title={lang === 'ar' ? 'تنزيل السورة مباشرة للهاتف (MP3)' : 'Download Surah to phone (MP3)'}
                          aria-label={lang === 'ar' ? `تنزيل ${title} مباشرة للهاتف` : `Download ${title} to phone`}
                          disabled={typeof devicePct === 'number'}
                          onClick={() => void handleDownloadSurahToDevice(url, title, surahId)}
                          className="min-w-[40px] h-10 px-2 rounded-full flex items-center justify-center gap-1 text-[#276866] dark:text-[#93D2CF] hover:bg-[#AEEEEB]/55 dark:hover:bg-[#00504E]/55 disabled:opacity-60 transition-colors shrink-0"
                        >
                          {typeof devicePct === 'number' ? (
                            <span className="text-[11px] font-bold tabular-nums">{devicePct}%</span>
                          ) : (
                            <FolderDown className="w-4 h-4" />
                          )}
                        </button>

                        {isSaved ? (
                          <button
                            type="button"
                            title={copy.downloaded}
                            aria-label={lang === 'ar' ? `حذف تنزيل ${title}` : `Remove ${title}`}
                            onClick={() => void removeOfflineAudio(url)}
                            className="w-10 h-10 rounded-full flex items-center justify-center bg-[#AEEEEB]/75 dark:bg-[#00504E] text-[#2E6E6C] dark:text-[#93D2CF] shrink-0"
                          >
                            <Check className="w-4 h-4" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            title={copy.downloadOffline}
                            aria-label={lang === 'ar' ? `حفظ ${title} للاستماع بدون نت` : `Save ${title} offline`}
                            disabled={typeof dlPct === 'number'}
                            onClick={() => void handleDownloadSurah(url, title, surahId)}
                            className="min-w-[40px] h-10 px-2 rounded-full flex items-center justify-center gap-1 text-[#554245] dark:text-[#DBC0C3] hover:bg-[#F8DCDF]/60 dark:hover:bg-white/10 hover:text-[#6C1530] dark:hover:text-[#FFB2BF] shrink-0"
                          >
                            {typeof dlPct === 'number' ? (
                              <span className="text-[11px] font-bold text-[#6C1530] dark:text-[#FFB2BF] tabular-nums">
                                {dlPct}%
                              </span>
                            ) : (
                              <Download className="w-4 h-4" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    {typeof devicePct === 'number' && (
                      <div className="space-y-1 pt-1">
                        <progress
                          value={devicePct}
                          max={100}
                          aria-label={lang === 'ar' ? 'تقدم تنزيل السورة للهاتف' : 'Phone download progress'}
                          className="crystal-download-progress w-full h-1.5 rounded-full overflow-hidden block"
                        />
                        <p className="text-[11px] text-[#276866] dark:text-[#93D2CF] font-semibold tabular-nums">
                          {lang === 'ar' ? `جارٍ تنزيل السورة للهاتف: ${formatNumber(devicePct, lang)}%` : `Saving to phone: ${devicePct}%`}
                        </p>
                      </div>
                    )}

                    {typeof dlPct === 'number' && (
                      <div className="space-y-1 pt-1">
                        <progress
                          value={dlPct}
                          max={100}
                          aria-label={lang === 'ar' ? 'تقدم التنزيل' : 'Download progress'}
                          className="crystal-download-progress w-full h-1.5 rounded-full overflow-hidden block"
                        />
                        <p className="text-[11px] text-[#6C1530] dark:text-[#FFB2BF] font-semibold tabular-nums">
                          {lang === 'ar' ? `جارٍ الحفظ بدون نت: ${formatNumber(dlPct, lang)}%` : `Saving offline: ${dlPct}%`}
                        </p>
                      </div>
                    )}

                    {dlErr && (
                      <button
                        type="button"
                        onClick={() => void handleDownloadSurah(url, title, surahId)}
                        className="text-[11px] font-semibold text-[#BA1A1A] dark:text-[#FFB4AB] underline"
                      >
                        {dlErr}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          /* Section B: Ayahs Recited by This Reciter */
          <div className="rounded-[28px] bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.12)] dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.5)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 flex-1">
                <select
                  value={ayahSurahId}
                  onChange={(e) => setAyahSurahId(Number(e.target.value))}
                  aria-label={lang === 'ar' ? 'اختر السورة للآيات' : 'Select surah for verses'}
                  className="min-h-[44px] px-4 rounded-full bg-white/90 dark:bg-[#141314]/85 border border-[#DBC0C3]/70 dark:border-[#554245]/75 text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2] focus:outline-none focus:border-[#6C1530] dark:focus:border-[#FFB2BF]"
                >
                  {availableSurahIds.map((id) => {
                    const ch = chapters.find((c) => c.id === id);
                    return (
                      <option key={id} value={id}>
                        {formatNumber(id, lang)}. {ch ? (lang === 'ar' ? ch.name_arabic : ch.name_simple) : id}
                      </option>
                    );
                  })}
                </select>

                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-4 h-4 text-[#554245] dark:text-[#DBC0C3] absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
                  <input
                    type="text"
                    value={ayahSearch}
                    onChange={(e) => setAyahSearch(e.target.value)}
                    placeholder={
                      lang === 'ar' ? 'ابحث عن رقم الآية أو كلماتها...' : 'Search verse number or words...'
                    }
                    className="w-full min-h-[44px] ps-10 pe-4 rounded-full bg-white/90 dark:bg-[#141314]/85 border border-[#DBC0C3]/65 dark:border-[#554245]/75 text-xs text-[#1C1B1C] dark:text-[#E6E1E2] placeholder:text-[#554245]/75 dark:placeholder:text-[#DBC0C3]/65 focus:outline-none focus:border-[#6C1530] dark:focus:border-[#FFB2BF]"
                  />
                </div>
              </div>

              <span className="text-xs font-semibold text-[#276866] dark:text-[#93D2CF]">
                {matchedQdcId
                  ? lang === 'ar'
                    ? `تلاوة آية بآية بصوت ${selectedReciter.name}`
                    : `Verse-by-verse audio by ${selectedReciter.name}`
                  : lang === 'ar'
                  ? `آيات ${activeChapter ? `سورة ${activeChapter.name_arabic}` : ''} · تحميل فوري للمكتبة`
                  : 'Instant verse playback & library save'}
              </span>
            </div>

            {loadingAyahs ? (
              <div className="py-16 flex flex-col items-center justify-center gap-3 text-xs text-[#554245] dark:text-[#DBC0C3]">
                <Loader2 className="w-8 h-8 animate-spin text-[#6C1530] dark:text-[#FFB2BF]" />
                <span>{lang === 'ar' ? 'جارٍ تحميل آيات السورة...' : 'Loading verses...'}</span>
              </div>
            ) : (
              <div className="space-y-3" dir="rtl">
                {filteredProfileVerses.map((v) => {
                  const vUrl = ayahAudioMap[v.verse_key];
                  const isThisVerse =
                    activeTrack?.verseKey === v.verse_key &&
                    (!vUrl || activeTrack?.url === vUrl);
                  const isSaved = Boolean(vUrl && offlineUrls.has(vUrl));
                  const dlPct = vUrl ? progressMap[vUrl] : undefined;

                  return (
                    <div
                      key={v.verse_key}
                      className={`rounded-2xl card-lift backdrop-blur-lg border p-4 space-y-3 transition-all ${
                        isThisVerse
                          ? 'border-[#6C1530]/45 dark:border-[#FFB2BF]/45 bg-[#F8DCDF]/40 dark:bg-[#8A2D46]/25 ring-2 ring-[#6C1530]/18 dark:ring-[#FFB2BF]/22'
                          : 'border-white/90 dark:border-white/10 bg-white/88 dark:bg-[#201F20]/88'
                      }`}
                    >
                      <p className="font-quran text-xl sm:text-2xl leading-[2.1] text-[#1C1B1C] dark:text-[#E6E1E2]">{v.text_uthmani}</p>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#DBC0C3]/40 dark:border-[#554245]/40">
                        <span className="text-xs font-bold text-[#6C1530] dark:text-[#FFB2BF] tabular-nums">
                          {activeChapter?.name_arabic || v.verse_key} · {copy.ayah}{' '}
                          {formatNumber(v.verse_number, lang)}
                        </span>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handlePlayVerseInProfile(v)}
                            className="min-h-[40px] px-4 rounded-full bg-[#6C1530] hover:bg-[#8A2D46] text-white dark:bg-[#FFB2BF] dark:hover:bg-[#FFA8B9] dark:text-[#620C29] text-xs font-bold flex items-center gap-1.5"
                          >
                            {isThisVerse && isPlaying ? (
                              <Pause className="w-3.5 h-3.5" />
                            ) : (
                              <Play className="w-3.5 h-3.5 fill-current" />
                            )}
                            <span>{lang === 'ar' ? 'استماع' : 'Play'}</span>
                          </button>

                          {isSaved && vUrl ? (
                            <button
                              type="button"
                              onClick={() => void removeOfflineAudio(vUrl)}
                              className="min-h-[40px] px-3.5 rounded-full bg-[#AEEEEB]/80 dark:bg-[#00504E] text-[#2E6E6C] dark:text-[#93D2CF] text-xs font-bold flex items-center gap-1.5"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>{lang === 'ar' ? 'في المكتبة' : 'In Library'}</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={typeof dlPct === 'number'}
                              onClick={() => void handleDownloadVerseInProfile(v)}
                              className="min-h-[40px] px-3.5 rounded-full border border-[#DBC0C3]/70 dark:border-[#554245]/75 bg-white/80 dark:bg-[#2B292B]/80 text-xs font-semibold text-[#1C1B1C] dark:text-[#E6E1E2] flex items-center gap-1.5 hover:border-[#6C1530] dark:hover:border-[#FFB2BF]"
                            >
                              {typeof dlPct === 'number' ? (
                                <span>{dlPct}%</span>
                              ) : (
                                <Download className="w-3.5 h-3.5 text-[#6C1530] dark:text-[#FFB2BF]" />
                              )}
                              <span>{lang === 'ar' ? 'حفظ للمكتبة' : 'Save'}</span>
                            </button>
                          )}

                          {onOpenMushafPage && (
                            <button
                              type="button"
                              onClick={() => onOpenMushafPage(v.page_number)}
                              aria-label={lang === 'ar' ? 'فتح في المصحف' : 'Open in Mushaf'}
                              className="w-10 h-10 rounded-full border border-[#DBC0C3]/70 dark:border-[#554245]/75 bg-white/80 dark:bg-[#2B292B]/80 flex items-center justify-center hover:border-[#6C1530] dark:hover:border-[#FFB2BF] text-[#6C1530] dark:text-[#FFB2BF]"
                            >
                              <BookOpen className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="relative isolate space-y-5 pb-4">
      {crystalBackdropLayer}

      {/* Page Title Hero */}
      <header className="flex flex-wrap items-end justify-between gap-3 px-1">
        <div className="space-y-1">
          <h1 className="font-quran text-2xl sm:text-3xl font-bold text-[#6C1530] dark:text-[#FFB2BF] leading-tight">
            {lang === 'ar' ? 'الاستماع إلى القرآن الكريم' : 'Listen to the Holy Quran'}
          </h1>
          <p className="text-xs sm:text-sm text-[#554245] dark:text-[#DBC0C3]">
            {lang === 'ar'
              ? 'اختر قارئك، ابحث بالاسم أو السورة أو الرواية، أو استمع للإذاعات المباشرة'
              : 'Browse reciters by name, surah, or riwaya, or tune into live Quran radio'}
          </p>
        </div>
      </header>

      {/* Continue Listening Crystal Card */}
      {lastListened && onResumeLastListened && (
        <section className="rounded-[28px] bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.12)] dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.5)] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 transition-transform duration-200 hover:-translate-y-0.5">
          <div className="flex items-center gap-3.5 min-w-0 flex-1">
            <ReciterAvatar
              name={lastListened.reciterName || lastListened.subtitle}
              reciterId={lastListened.reciterId}
              size="lg"
              active
            />
            <div className="min-w-0 space-y-0.5">
              <p className="text-[11px] font-bold text-[#276866] dark:text-[#93D2CF] flex items-center gap-1.5">
                <Headphones className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'تابع الاستماع' : 'Continue Listening'}</span>
              </p>
              <h2 className="text-base sm:text-lg font-bold text-[#1C1B1C] dark:text-[#E6E1E2] truncate">
                {lastListened.title}
              </h2>
              <p className="text-xs text-[#554245] dark:text-[#DBC0C3] truncate">
                {lastListened.reciterName || lastListened.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onResumeLastListened(lastListened)}
              className="min-h-[44px] px-5 rounded-full bg-[#6C1530] hover:bg-[#8A2D46] text-white dark:bg-[#FFB2BF] dark:hover:bg-[#FFA8B9] dark:text-[#620C29] text-xs font-bold flex items-center gap-2 shadow-[0_12px_28px_-6px_rgba(108,21,48,0.35)] dark:shadow-[0_12px_28px_-6px_rgba(255,178,191,0.22)] active:scale-95 transition-all whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>{lang === 'ar' ? 'استئناف' : 'Resume'}</span>
            </button>
          </div>
        </section>
      )}

      {audioError && onRetryAudio && (
        <div
          role="alert"
          className="rounded-2xl bg-[#FFDAD6]/85 dark:bg-[#93000A]/35 backdrop-blur-lg border border-[#BA1A1A]/30 dark:border-[#FFB4AB]/30 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
        >
          <span className="flex items-center gap-2 text-[#93000A] dark:text-[#FFDAD6] font-semibold">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{audioError}</span>
          </span>
          <button
            type="button"
            onClick={onRetryAudio}
            className="min-h-[38px] px-4 rounded-full bg-[#6C1530] text-white dark:bg-[#FFB2BF] dark:text-[#620C29] font-bold flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{lang === 'ar' ? 'إعادة المحاولة' : 'Retry'}</span>
          </button>
        </div>
      )}

      {/* Main Search + Tabs + Collapsible Filter Crystal Card */}
      <div className="rounded-[28px] bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.12)] dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.5)] p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="grid grid-cols-2 p-1 rounded-full bg-[#F1EDEE]/90 dark:bg-[#141314]/85 border border-[#DBC0C3]/55 dark:border-[#554245]/60 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setSubTab('reciters')}
              className={`min-h-[42px] px-4 rounded-full text-xs font-bold transition-all whitespace-nowrap ${
                subTab === 'reciters'
                  ? 'bg-[#6C1530] text-white dark:bg-[#FFB2BF] dark:text-[#620C29] shadow-[0_6px_16px_-4px_rgba(108,21,48,0.35)]'
                  : 'text-[#554245] dark:text-[#DBC0C3]'
              }`}
            >
              {copy.reciters}
              {!loading && reciters.length > 0 ? ` (${formatNumber(reciters.length, lang)})` : ''}
            </button>
            <button
              type="button"
              onClick={() => setSubTab('radios')}
              className={`min-h-[42px] px-4 rounded-full text-xs font-bold transition-all whitespace-nowrap ${
                subTab === 'radios'
                  ? 'bg-[#6C1530] text-white dark:bg-[#FFB2BF] dark:text-[#620C29] shadow-[0_6px_16px_-4px_rgba(108,21,48,0.35)]'
                  : 'text-[#554245] dark:text-[#DBC0C3]'
              }`}
            >
              {lang === 'ar' ? 'الإذاعات المباشرة' : copy.radios}
              {!loading && radios.length > 0 ? ` (${formatNumber(radios.length, lang)})` : ''}
            </button>
          </div>

          <div className="flex items-center gap-2 flex-1 w-full sm:w-auto max-w-2xl">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-[#554245] dark:text-[#DBC0C3] absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder={
                  subTab === 'reciters'
                    ? lang === 'ar'
                      ? 'ابحث عن قارئ أو سورة أو رواية...'
                      : 'Search reciter, surah, or riwaya...'
                    : lang === 'ar'
                    ? 'ابحث عن اسم الإذاعة...'
                    : 'Search radio station...'
                }
                className="w-full min-h-[44px] ps-10 pe-9 rounded-full bg-white/92 dark:bg-[#141314]/85 border border-[#DBC0C3]/70 dark:border-[#554245]/75 text-xs text-[#1C1B1C] dark:text-[#E6E1E2] placeholder:text-[#554245]/75 dark:placeholder:text-[#DBC0C3]/65 focus:outline-none focus:border-[#6C1530] dark:focus:border-[#FFB2BF]"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput('');
                    setSearchQuery('');
                  }}
                  aria-label={lang === 'ar' ? 'مسح البحث' : 'Clear search'}
                  className="w-8 h-8 rounded-full flex items-center justify-center absolute top-1/2 -translate-y-1/2 end-1.5 text-[#554245] dark:text-[#DBC0C3] hover:bg-[#F8DCDF]/60 dark:hover:bg-white/10"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {(() => {
              const activeFilterCount =
                subTab === 'reciters'
                  ? (riwayaFilter !== 'all' ? 1 : 0) + (letterFilter !== 'all' ? 1 : 0) + (favRecitersOnly ? 1 : 0)
                  : (radioCategory !== 'all' ? 1 : 0) + (favRadiosOnly ? 1 : 0);
              return (
                <button
                  type="button"
                  onClick={() => setFiltersOpen((o) => !o)}
                  aria-expanded={filtersOpen}
                  aria-label={lang === 'ar' ? 'تصفية' : 'Filter'}
                  className={`min-h-[44px] px-3.5 rounded-full border text-xs font-bold flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 ${
                    filtersOpen || activeFilterCount > 0
                      ? 'bg-[#AEEEEB]/85 dark:bg-[#00504E] border-[#276866]/45 dark:border-[#93D2CF]/45 text-[#2E6E6C] dark:text-[#93D2CF]'
                      : 'bg-white/90 dark:bg-[#2B292B]/90 border-[#DBC0C3]/70 dark:border-[#554245]/70 text-[#276866] dark:text-[#93D2CF] hover:border-[#6C1530]/45 dark:hover:border-[#FFB2BF]/45'
                  }`}
                >
                  <SlidersHorizontal className="w-4 h-4" />
                  <span>{lang === 'ar' ? 'تصفية' : 'Filter'}</span>
                  {activeFilterCount > 0 && (
                    <span className="w-5 h-5 rounded-full bg-[#6C1530] text-white dark:bg-[#FFB2BF] dark:text-[#620C29] text-[10px] font-bold flex items-center justify-center tabular-nums">
                      {formatNumber(activeFilterCount, lang)}
                    </span>
                  )}
                </button>
              );
            })()}

            <button
              type="button"
              disabled={subTab === 'reciters' ? reciters.length === 0 : filteredRadios.length === 0}
              onClick={() => {
                if (subTab === 'reciters') {
                  const pool = filteredReciters.length > 0 ? filteredReciters : reciters;
                  const rec = pool[Math.floor(Math.random() * pool.length)];
                  const moshaf = rec?.moshaf[0];
                  if (!rec || !moshaf) return;
                  const sList = moshaf.surah_list
                    ? moshaf.surah_list.split(',').map((s) => Number(s.trim())).filter(Boolean)
                    : chapters.map((c) => c.id);
                  const pickedSurah = sList[Math.floor(Math.random() * sList.length)] || 1;
                  handlePlaySurahWithQueue(rec, moshaf, pickedSurah, sList);
                } else {
                  const pool = filteredRadios.length > 0 ? filteredRadios : radios;
                  const picked = pool[Math.floor(Math.random() * pool.length)];
                  if (!picked) return;
                  const reciterHint = extractRadioReciterHint(picked.name);
                  onPlayTrack({
                    id: `radio_${picked.id}`,
                    type: 'radio',
                    title: picked.name,
                    subtitle: reciterHint || (lang === 'ar' ? 'إذاعة القرآن المباشرة' : copy.radios),
                    url: picked.url,
                  });
                }
              }}
              aria-label={lang === 'ar' ? 'تشغيل عشوائي' : 'Shuffle'}
              className="w-11 h-11 sm:w-auto sm:px-4 rounded-full bg-white/90 dark:bg-[#2B292B]/90 border border-[#DBC0C3]/70 dark:border-[#554245]/70 text-[#6C1530] dark:text-[#FFB2BF] text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-[#F8DCDF]/60 dark:hover:bg-[#8A2D46]/35 active:scale-95 transition-all whitespace-nowrap disabled:opacity-50 shrink-0"
            >
              <Shuffle className="w-4 h-4" />
              <span className="hidden sm:inline">{lang === 'ar' ? 'عشوائي' : 'Shuffle'}</span>
            </button>
          </div>
        </div>

        {/* Direct Surah Play Matches when user searches by Surah name */}
        {subTab === 'reciters' && matchingSurahs.length > 0 && (selectedReciter || reciters[0]) && (
          <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-[#DBC0C3]/45 dark:border-[#554245]/45">
            <span className="text-xs font-bold text-[#6C1530] dark:text-[#FFB2BF]">
              {lang === 'ar' ? 'تشغيل سريع للسورة:' : 'Quick Play Surah:'}
            </span>
            {matchingSurahs.map((ch) => {
              const targetRec = selectedReciter || reciters[0];
              const targetMoshaf = targetRec.moshaf[0];
              if (!targetMoshaf) return null;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => handlePlaySurahWithQueue(targetRec, targetMoshaf, ch.id)}
                  className="min-h-[38px] px-3.5 rounded-full bg-[#6C1530] hover:bg-[#8A2D46] text-white dark:bg-[#FFB2BF] dark:text-[#620C29] text-xs font-bold flex items-center gap-1.5 transition-all whitespace-nowrap"
                >
                  <Play className="w-3 h-3 fill-current" />
                  <span>
                    {lang === 'ar' ? `سورة ${ch.name_arabic}` : ch.name_simple} ({targetRec.name.split(' ').slice(0, 2).join(' ')})
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Collapsible Filters Drawer for Reciters */}
        {filtersOpen && !loading && subTab === 'reciters' && (
          <div className="pt-3 border-t border-[#DBC0C3]/45 dark:border-[#554245]/45 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setFavRecitersOnly((v) => !v)}
                className={`min-h-[40px] px-3.5 rounded-full border text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  favRecitersOnly
                    ? 'bg-[#6C1530] border-[#6C1530] text-white dark:bg-[#FFB2BF] dark:border-[#FFB2BF] dark:text-[#620C29]'
                    : 'bg-white/85 dark:bg-[#201F20]/85 border-[#DBC0C3]/70 dark:border-[#554245]/70 text-[#554245] dark:text-[#DBC0C3] hover:border-[#6C1530] dark:hover:border-[#FFB2BF]'
                }`}
              >
                <Star className={`w-3.5 h-3.5 ${favRecitersOnly ? 'fill-current' : 'text-[#6C1530] dark:text-[#FFB2BF]'}`} />
                <span>
                  {lang === 'ar' ? 'المفضلون' : 'Favorites'} ({formatNumber(favoriteReciterIds.length, lang)})
                </span>
              </button>

              <select
                value={riwayaFilter}
                onChange={(e) => setRiwayaFilter(e.target.value)}
                aria-label={lang === 'ar' ? 'تصفية حسب الرواية' : 'Filter by Riwaya'}
                className="min-h-[40px] px-4 rounded-full bg-white/90 dark:bg-[#141314]/85 border border-[#DBC0C3]/70 dark:border-[#554245]/75 text-xs font-semibold text-[#1C1B1C] dark:text-[#E6E1E2] flex-1 sm:flex-initial focus:outline-none focus:border-[#6C1530] dark:focus:border-[#FFB2BF]"
              >
                <option value="all">{copy.allRiwayat}</option>
                {riwayaOptions.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            {letterOptions.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
                <button
                  type="button"
                  onClick={() => setLetterFilter('all')}
                  className={`min-h-[36px] px-3 rounded-full text-xs font-bold shrink-0 transition-all whitespace-nowrap ${
                    letterFilter === 'all'
                      ? 'bg-[#6C1530] text-white dark:bg-[#FFB2BF] dark:text-[#620C29]'
                      : 'bg-white/85 dark:bg-[#201F20]/85 border border-[#DBC0C3]/65 dark:border-[#554245]/65 text-[#554245] dark:text-[#DBC0C3]'
                  }`}
                >
                  {lang === 'ar' ? 'كل الحروف' : 'All'}
                </button>
                {letterOptions.map((ltr) => {
                  const active = letterFilter === ltr;
                  return (
                    <button
                      key={ltr}
                      type="button"
                      onClick={() => setLetterFilter((prev) => (prev === ltr ? 'all' : ltr))}
                      className={`min-w-[36px] h-9 px-2 rounded-full text-xs font-bold shrink-0 transition-all ${
                        active
                          ? 'bg-[#6C1530] text-white dark:bg-[#FFB2BF] dark:text-[#620C29]'
                          : 'bg-white/85 dark:bg-[#201F20]/85 border border-[#DBC0C3]/65 dark:border-[#554245]/65 text-[#554245] dark:text-[#DBC0C3] hover:border-[#6C1530]/45 dark:hover:border-[#FFB2BF]/45'
                      }`}
                    >
                      {ltr}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Collapsible Filters Drawer for Radios */}
        {filtersOpen && !loading && subTab === 'radios' && (
          <div className="pt-3 border-t border-[#DBC0C3]/45 dark:border-[#554245]/45 space-y-2.5">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
              <button
                type="button"
                onClick={() => setFavRadiosOnly((v) => !v)}
                className={`min-h-[38px] px-3.5 rounded-full border text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                  favRadiosOnly
                    ? 'bg-[#6C1530] border-[#6C1530] text-white dark:bg-[#FFB2BF] dark:border-[#FFB2BF] dark:text-[#620C29]'
                    : 'bg-white/85 dark:bg-[#201F20]/85 border-[#DBC0C3]/70 dark:border-[#554245]/70 text-[#554245] dark:text-[#DBC0C3] hover:border-[#6C1530] dark:hover:border-[#FFB2BF]'
                }`}
              >
                <Heart className={`w-3.5 h-3.5 ${favRadiosOnly ? 'fill-current' : 'text-[#6C1530] dark:text-[#FFB2BF]'}`} />
                <span>
                  {lang === 'ar' ? 'المفضلة' : 'Favorites'} ({formatNumber(favoriteRadios.length, lang)})
                </span>
              </button>
              {(
                [
                  { id: 'all', label: lang === 'ar' ? 'الكل' : 'All' },
                  { id: 'quran', label: lang === 'ar' ? 'إذاعات القرآن' : 'Quran' },
                  { id: 'haramain', label: lang === 'ar' ? 'الحرمين' : 'Haramain' },
                  { id: 'murattal', label: lang === 'ar' ? 'مرتلة' : 'Murattal' },
                  { id: 'mujawwad', label: lang === 'ar' ? 'مجودة' : 'Mujawwad' },
                  { id: 'riwayat', label: lang === 'ar' ? 'روايات' : 'Riwayat' },
                ] as const
              ).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setRadioCategory(cat.id)}
                  className={`min-h-[38px] px-3.5 rounded-full text-xs font-bold shrink-0 whitespace-nowrap transition-all ${
                    radioCategory === cat.id
                      ? 'bg-[#6C1530] text-white dark:bg-[#FFB2BF] dark:text-[#620C29]'
                      : 'bg-white/85 dark:bg-[#201F20]/85 border border-[#DBC0C3]/65 dark:border-[#554245]/65 text-[#554245] dark:text-[#DBC0C3]'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Featured Reciters Quick Strip with Crystal Chips */}
      {!loading && !loadError && subTab === 'reciters' && featuredReciters.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-xs sm:text-sm font-bold text-[#554245] dark:text-[#DBC0C3] px-1">
            {lang === 'ar' ? 'قراء مقترحون' : 'Featured Reciters'}
          </h2>
          <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pb-1">
            {featuredReciters.map((rec) => {
              const active = selectedReciter?.id === rec.id;
              return (
                <button
                  key={rec.id}
                  type="button"
                  onClick={() => openReciterProfile(rec)}
                  className={`min-h-[46px] ps-1.5 pe-4 py-1.5 rounded-full border text-xs font-semibold whitespace-nowrap shrink-0 flex items-center gap-2.5 transition-all backdrop-blur-md ${
                    active
                      ? 'bg-[#6C1530] border-[#6C1530] text-white dark:bg-[#FFB2BF] dark:border-[#FFB2BF] dark:text-[#620C29] shadow-[0_8px_20px_-6px_rgba(108,21,48,0.35)]'
                      : 'bg-white/85 dark:bg-[#1C1B1C]/86 border-white/90 dark:border-white/12 text-[#1C1B1C] dark:text-[#E6E1E2] shadow-sm hover:border-[#6C1530]/40 dark:hover:border-[#FFB2BF]/40'
                  }`}
                >
                  <ReciterAvatar name={rec.name} reciterId={rec.id} size="sm" active={active} />
                  <span>{rec.name}</span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {loading ? (
        <div className="space-y-4">
          <p className="text-xs font-semibold text-center text-[#554245] dark:text-[#DBC0C3]">
            {subTab === 'reciters'
              ? lang === 'ar'
                ? 'جارٍ تحميل القراء...'
                : 'Loading reciters...'
              : lang === 'ar'
              ? 'جارٍ تحميل الإذاعات...'
              : 'Loading radios...'}
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="h-20 rounded-2xl bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 p-3.5 flex items-center gap-3 animate-pulse"
              >
                <div className="w-12 h-12 rounded-full bg-[#6C1530]/12 dark:bg-[#FFB2BF]/12 shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 bg-[#6C1530]/14 dark:bg-[#FFB2BF]/14 rounded w-2/3" />
                  <div className="h-2.5 bg-[#6C1530]/10 dark:bg-[#FFB2BF]/10 rounded w-1/2" />
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : loadError ? (
        <div className="rounded-[28px] bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-[#BA1A1A]/30 dark:border-[#FFB4AB]/30 p-8 text-center space-y-3">
          <AlertCircle className="w-9 h-9 text-[#BA1A1A] dark:text-[#FFB4AB] mx-auto" />
          <h2 className="text-base font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
            {subTab === 'reciters'
              ? lang === 'ar'
                ? 'تعذر تحميل قائمة القراء'
                : 'Unable to load reciters list'
              : lang === 'ar'
              ? 'تعذر تحميل الإذاعات'
              : 'Unable to load live radios'}
          </h2>
          <p className="text-xs text-[#554245] dark:text-[#DBC0C3]">{loadError}</p>
          <button
            type="button"
            onClick={() => void loadAudioCatalog()}
            className="min-h-[44px] px-6 rounded-full bg-[#6C1530] hover:bg-[#8A2D46] text-white dark:bg-[#FFB2BF] dark:text-[#620C29] text-xs font-bold inline-flex items-center gap-2"
          >
            <RefreshCw className="w-4 h-4" />
            <span>{lang === 'ar' ? 'إعادة المحاولة' : 'Retry'}</span>
          </button>
        </div>
      ) : subTab === 'reciters' ? (
        <div className="space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs font-semibold text-[#554245] dark:text-[#DBC0C3]">
            <span>
              {lang === 'ar'
                ? `جميع القراء · ${formatNumber(filteredReciters.length, lang)} قارئ`
                : `All Reciters · ${filteredReciters.length} available`}
            </span>
            {(searchQuery || riwayaFilter !== 'all' || letterFilter !== 'all' || favRecitersOnly) && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setSearchQuery('');
                  setRiwayaFilter('all');
                  setLetterFilter('all');
                  setFavRecitersOnly(false);
                }}
                className="text-[#6C1530] dark:text-[#FFB2BF] font-bold hover:underline"
              >
                {lang === 'ar' ? 'إعادة ضبط الفلاتر' : 'Reset filters'}
              </button>
            )}
          </div>

          {filteredReciters.length === 0 ? (
            <div className="rounded-[28px] bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 py-12 text-center space-y-2">
              <p className="text-sm font-semibold text-[#554245] dark:text-[#DBC0C3]">
                {lang === 'ar' ? 'لا يوجد قارئ مطابق لبحثك الحالي.' : 'No matching reciters found.'}
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {filteredReciters.slice(0, visibleRecitersCount).map((reciter) => {
                  const primaryMoshaf = reciter.moshaf[0];
                  const active = selectedReciter?.id === reciter.id;
                  const isFav = favReciterSet.has(reciter.id);
                  const isThisPlayingReciter = activeTrack?.reciterId === reciter.id && isPlaying;
                  return (
                    <div
                      key={reciter.id}
                      className={`p-3.5 rounded-2xl card-lift backdrop-blur-xl border flex items-center justify-between gap-2.5 transition-all ${
                        active || isThisPlayingReciter
                          ? 'border-[#6C1530]/45 dark:border-[#FFB2BF]/45 bg-[#F8DCDF]/45 dark:bg-[#8A2D46]/28 ring-2 ring-[#6C1530]/18 dark:ring-[#FFB2BF]/22 shadow-[0_14px_34px_-10px_rgba(108,21,48,0.18)]'
                          : 'border-white/90 dark:border-white/12 bg-white/85 dark:bg-[#1C1B1C]/86 shadow-[0_14px_34px_-12px_rgba(108,21,48,0.10)] dark:shadow-[0_14px_34px_-12px_rgba(0,0,0,0.45)] hover:border-[#6C1530]/35 dark:hover:border-[#FFB2BF]/35'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => openReciterProfile(reciter)}
                        className="flex-1 min-w-0 min-h-[52px] text-start flex items-center gap-3.5"
                      >
                        <ReciterAvatar name={reciter.name} reciterId={reciter.id} size="md" active={active} />
                        <div className="min-w-0 space-y-0.5">
                          <p className="font-bold text-sm sm:text-[15px] text-[#1C1B1C] dark:text-[#E6E1E2] truncate">
                            {reciter.name}
                          </p>
                          <p className="text-xs text-[#554245] dark:text-[#DBC0C3] truncate">
                            {primaryMoshaf ? extractRiwayaName(primaryMoshaf.name) : ''} ·{' '}
                            {primaryMoshaf ? getRecitationTypeLabel(primaryMoshaf, lang) : ''} ·{' '}
                            {formatNumber(primaryMoshaf?.surah_total || 114, lang)} {copy.surah}
                          </p>
                        </div>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        {primaryMoshaf && (
                          <button
                            type="button"
                            onClick={() => {
                              const startSurah = matchingSurahs[0]?.id || 1;
                              handlePlaySurahWithQueue(reciter, primaryMoshaf, startSurah);
                            }}
                            aria-label={lang === 'ar' ? `تشغيل تلاوة ${reciter.name}` : `Play ${reciter.name}`}
                            className="w-11 h-11 rounded-full bg-[#6C1530] hover:bg-[#8A2D46] text-white dark:bg-[#FFB2BF] dark:hover:bg-[#FFA8B9] dark:text-[#620C29] flex items-center justify-center shadow-[0_10px_22px_-6px_rgba(108,21,48,0.36)] active:scale-95 transition-all"
                          >
                            {isThisPlayingReciter ? (
                              <Pause className="w-4 h-4" />
                            ) : (
                              <Play className="w-4 h-4 fill-current" />
                            )}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => toggleFavoriteReciter(reciter.id)}
                          aria-label={lang === 'ar' ? `تفضيل ${reciter.name}` : `Favorite ${reciter.name}`}
                          className="w-11 h-11 rounded-full flex items-center justify-center hover:bg-[#F8DCDF]/60 dark:hover:bg-white/10 transition-colors"
                        >
                          <Star
                            className={`w-4 h-4 ${
                              isFav
                                ? 'fill-[#6C1530] text-[#6C1530] dark:fill-[#FFB2BF] dark:text-[#FFB2BF]'
                                : 'text-[#887275] dark:text-[#A38B8E]'
                            }`}
                          />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {filteredReciters.length > visibleRecitersCount && (
                <div className="pt-2 flex justify-center">
                  <button
                    type="button"
                    onClick={() => setVisibleRecitersCount((c) => c + BATCH_SIZE)}
                    className="min-h-[44px] px-6 rounded-full bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-lg border border-[#DBC0C3]/75 dark:border-[#554245]/75 text-xs font-bold text-[#6C1530] dark:text-[#FFB2BF] hover:border-[#6C1530] dark:hover:border-[#FFB2BF] shadow-sm transition-all"
                  >
                    {lang === 'ar'
                      ? `عرض المزيد (${formatNumber(filteredReciters.length - visibleRecitersCount, lang)})`
                      : `Show More (${filteredReciters.length - visibleRecitersCount})`}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      ) : (
        /* Live Radios Tab */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {filteredRadios.length === 0 ? (
            <div className="col-span-full rounded-[28px] bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 p-12 text-center space-y-2">
              <p className="text-sm font-semibold text-[#554245] dark:text-[#DBC0C3]">
                {lang === 'ar' ? 'لا توجد إذاعات مطابقة للبحث' : 'No matching radio stations found'}
              </p>
            </div>
          ) : (
            filteredRadios.map((radio) => {
              const isThis = activeTrack?.url === radio.url;
              const isFav = favIds.has(radio.id);
              const reciterHint = extractRadioReciterHint(radio.name);
              const hasThisError = isThis && Boolean(audioError);

              return (
                <div
                  key={radio.id}
                  className={`rounded-2xl card-lift backdrop-blur-xl border p-4 flex items-center justify-between gap-2.5 transition-all ${
                    isThis
                      ? 'border-[#6C1530]/45 dark:border-[#FFB2BF]/45 bg-[#F8DCDF]/45 dark:bg-[#8A2D46]/28 ring-2 ring-[#6C1530]/18 dark:ring-[#FFB2BF]/22 shadow-[0_14px_34px_-10px_rgba(108,21,48,0.18)]'
                      : 'border-white/90 dark:border-white/12 bg-white/85 dark:bg-[#1C1B1C]/86 shadow-[0_14px_34px_-12px_rgba(108,21,48,0.10)] dark:shadow-[0_14px_34px_-12px_rgba(0,0,0,0.45)] hover:border-[#6C1530]/35 dark:hover:border-[#FFB2BF]/35'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (isThis) onTogglePlayPause();
                      else
                        onPlayTrack({
                          id: `radio_${radio.id}`,
                          type: 'radio',
                          title: radio.name,
                          subtitle: reciterHint || (lang === 'ar' ? 'إذاعة القرآن المباشرة' : copy.radios),
                          reciterName: reciterHint || undefined,
                          url: radio.url,
                        });
                    }}
                    className="flex items-center gap-3 text-start flex-1 min-w-0 min-h-[52px]"
                  >
                    {reciterHint ? (
                      <div className="relative shrink-0">
                        <ReciterAvatar
                          name={reciterHint}
                          size="md"
                          active={isThis && isPlaying}
                        />
                        {isThis && isPlaying && (
                          <span className="absolute -bottom-0.5 -end-0.5 w-4 h-4 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] flex items-center justify-center shadow-xs">
                            <Pause className="w-2.5 h-2.5" />
                          </span>
                        )}
                      </div>
                    ) : (
                      <span className="w-11 h-11 rounded-full bg-[#AEEEEB]/75 dark:bg-[#00504E] text-[#2E6E6C] dark:text-[#93D2CF] flex items-center justify-center shrink-0">
                        {isThis && isPlaying ? <Pause className="w-4 h-4" /> : <Radio className="w-4 h-4" />}
                      </span>
                    )}
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="text-sm font-bold text-[#1C1B1C] dark:text-[#E6E1E2] truncate">{radio.name}</p>
                      <div className="flex items-center gap-2 text-[11px] text-[#554245] dark:text-[#DBC0C3]">
                        <span
                          className={`font-semibold ${
                            hasThisError
                              ? 'text-[#BA1A1A] dark:text-[#FFB4AB]'
                              : isThis && isPlaying
                              ? 'text-[#276866] dark:text-[#93D2CF]'
                              : ''
                          }`}
                        >
                          {hasThisError
                            ? lang === 'ar'
                              ? 'غير متاح حاليًا'
                              : 'Unavailable'
                            : isThis && isPlaying
                            ? lang === 'ar'
                              ? 'مباشر الآن'
                              : 'Live now'
                            : lang === 'ar'
                            ? 'بث حي مباشر 24/7'
                            : 'Live 24/7'}
                        </span>
                        {reciterHint && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="truncate">{reciterHint}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    {hasThisError && onRetryAudio && (
                      <button
                        type="button"
                        onClick={onRetryAudio}
                        aria-label={lang === 'ar' ? 'إعادة الاتصال بالإذاعة' : 'Reconnect station'}
                        className="w-10 h-10 rounded-full bg-[#6C1530] text-white dark:bg-[#FFB2BF] dark:text-[#620C29] flex items-center justify-center"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label={lang === 'ar' ? `تفضيل ${radio.name}` : `Favorite ${radio.name}`}
                      onClick={() => onToggleFavoriteRadio(radio)}
                      className="w-11 h-11 rounded-full flex items-center justify-center hover:bg-[#F8DCDF]/60 dark:hover:bg-white/10 shrink-0 transition-colors"
                    >
                      <Heart
                        className={`w-4 h-4 ${
                          isFav
                            ? 'fill-[#6C1530] text-[#6C1530] dark:fill-[#FFB2BF] dark:text-[#FFB2BF]'
                            : 'text-[#887275] dark:text-[#A38B8E]'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
});
