import { Chapter, Language, TafsirSlug, Verse } from '../types/nour';
import { idbClearWithPrefix, idbCountWithPrefix, idbGet, idbSet } from './offlineDb';

const QURAN_API_BASE = 'https://api.quran.com/api/v4';
const CACHE_PREFIX = 'nour_quran_cache_v1_';

let bundledPagesPromise: Promise<Record<string, Verse[]> | null> | null = null;
let bundledPagesSnapshot: Record<string, Verse[]> | null = null;
const pageMemoryCache = new Map<number, Verse[]>();
const tajweedEnrichInFlight = new Map<number, Promise<Verse[] | null>>();
const bundledChaptersPromises: Partial<Record<Language, Promise<Chapter[] | null>>> = {};

async function loadBundledMushafPages(): Promise<Record<string, Verse[]> | null> {
  if (bundledPagesSnapshot) return bundledPagesSnapshot;
  if (!bundledPagesPromise) {
    bundledPagesPromise = fetch('/data/mushaf-pages.json')
      .then((res) => (res.ok ? (res.json() as Promise<Record<string, Verse[]>>) : null))
      .then((data) => {
        if (data) bundledPagesSnapshot = data;
        return data;
      })
      .catch(() => null);
  }
  return bundledPagesPromise;
}

export function warmBundledMushafPages(): Promise<Record<string, Verse[]> | null> {
  return loadBundledMushafPages();
}

export function hasTajweedMarkup(verses: Verse[] | null | undefined): boolean {
  return Boolean(verses && verses.length > 0 && verses.some((v) => Boolean(v.text_uthmani_tajweed)));
}

async function loadBundledChapters(lang: Language): Promise<Chapter[] | null> {
  if (!bundledChaptersPromises[lang]) {
    bundledChaptersPromises[lang] = fetch(`/data/chapters-${lang}.json`)
      .then((res) => (res.ok ? (res.json() as Promise<Chapter[]>) : null))
      .catch(() => null);
  }
  return bundledChaptersPromises[lang] || null;
}

export async function isBuiltInQuranReady(): Promise<boolean> {
  const pages = await loadBundledMushafPages();
  return Boolean(pages && Object.keys(pages).length >= 604);
}

function readLocalCache<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeLocalCache<T>(key: string, value: T): void {
  try {
    localStorage.setItem(CACHE_PREFIX + key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors (IndexedDB holds full offline library)
  }
}

async function readCache<T>(key: string): Promise<T | null> {
  const fromIdb = await idbGet<T>(key);
  if (fromIdb !== null) return fromIdb;
  const fromLs = readLocalCache<T>(key);
  if (fromLs !== null) {
    void idbSet(key, fromLs);
  }
  return fromLs;
}

async function writeCache<T>(key: string, value: T, mirrorToLocal = false): Promise<void> {
  await idbSet(key, value);
  if (mirrorToLocal) {
    writeLocalCache(key, value);
  }
}

export function stripArabicDiacritics(input: string): string {
  return input
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .trim();
}

export async function fetchChapters(lang: Language): Promise<Chapter[]> {
  const cacheKey = `chapters_${lang}`;
  const cached = await readCache<Chapter[]>(cacheKey);
  if (cached && cached.length === 114) return cached;

  const bundled = await loadBundledChapters(lang);
  if (bundled && bundled.length === 114) {
    await writeCache(cacheKey, bundled, true);
    return bundled;
  }

  const res = await fetch(`${QURAN_API_BASE}/chapters?language=${lang}`);
  if (!res.ok) throw new Error('Failed to load Quran chapters');
  const json = await res.json();
  const chapters = (json.chapters || []) as Chapter[];
  await writeCache(cacheKey, chapters, true);
  return chapters;
}

export function getVersesByPageSync(page: number): Verse[] | null {
  const safePage = Math.max(1, Math.min(604, page));
  const mem = pageMemoryCache.get(safePage);
  if (mem && mem.length > 0) return mem;

  const bundled = bundledPagesSnapshot?.[String(safePage)];
  if (bundled && bundled.length > 0) {
    pageMemoryCache.set(safePage, bundled);
    return bundled;
  }

  const ls = readLocalCache<Verse[]>(`page_${safePage}`);
  if (ls && ls.length > 0) {
    pageMemoryCache.set(safePage, ls);
    return ls;
  }

  return null;
}

export async function enrichPageTajweedInBackground(page: number): Promise<Verse[] | null> {
  const safePage = Math.max(1, Math.min(604, page));
  const mem = pageMemoryCache.get(safePage);
  if (hasTajweedMarkup(mem)) return mem!;

  const cacheKey = `page_${safePage}`;
  const existingCached = await readCache<Verse[]>(cacheKey);
  if (hasTajweedMarkup(existingCached)) {
    pageMemoryCache.set(safePage, existingCached!);
    return existingCached!;
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return null;
  }

  const pending = tajweedEnrichInFlight.get(safePage);
  if (pending) return pending;

  const request = (async () => {
    try {
      const url = `${QURAN_API_BASE}/verses/by_page/${safePage}?fields=text_uthmani,text_uthmani_tajweed,verse_key,page_number,juz_number,hizb_number,rub_el_hizb_number&per_page=50`;
      const res = await fetch(url);
      if (!res.ok) return null;
      const json = await res.json();
      const verses = (json.verses || []) as Verse[];
      if (verses.length > 0) {
        pageMemoryCache.set(safePage, verses);
        void writeCache(cacheKey, verses, safePage <= 5);
        return verses;
      }
      return null;
    } catch {
      return null;
    } finally {
      tajweedEnrichInFlight.delete(safePage);
    }
  })();

  tajweedEnrichInFlight.set(safePage, request);
  return request;
}

export async function fetchVersesByPage(page: number): Promise<Verse[]> {
  const safePage = Math.max(1, Math.min(604, page));
  const mem = pageMemoryCache.get(safePage);
  if (mem && mem.length > 0) return mem;

  const cacheKey = `page_${safePage}`;
  const cached = await readCache<Verse[]>(cacheKey);
  if (cached && cached.length > 0) {
    pageMemoryCache.set(safePage, cached);
    return cached;
  }

  const pages = await loadBundledMushafPages();
  const bundled = pages?.[String(safePage)];
  if (bundled && bundled.length > 0) {
    pageMemoryCache.set(safePage, bundled);
    return bundled;
  }

  if (typeof navigator === 'undefined' || navigator.onLine) {
    try {
      const url = `${QURAN_API_BASE}/verses/by_page/${safePage}?fields=text_uthmani,text_uthmani_tajweed,verse_key,page_number,juz_number,hizb_number,rub_el_hizb_number&per_page=50`;
      const res = await fetch(url);
      if (!res.ok) throw new Error('Failed to load Mushaf page');
      const json = await res.json();
      const verses = (json.verses || []) as Verse[];
      if (verses.length > 0) {
        pageMemoryCache.set(safePage, verses);
        void writeCache(cacheKey, verses, safePage <= 5);
        return verses;
      }
    } catch {
      // Fallback handled below
    }
  }

  throw new Error('Failed to load Mushaf page');
}

export function prefetchMushafPagesAround(centerPage: number): void {
  const offsets = [0, 1, -1, 2, 3, -2];
  void loadBundledMushafPages().then((pages) => {
    for (const offset of offsets) {
      const target = centerPage + offset;
      if (target < 1 || target > 604) continue;
      if (!pageMemoryCache.has(target) && pages?.[String(target)]?.length) {
        pageMemoryCache.set(target, pages[String(target)]);
      }
      if (Math.abs(offset) <= 2) {
        void enrichPageTajweedInBackground(target);
      }
    }
  });
}

export async function getCachedMushafPagesCount(): Promise<number> {
  const idbCount = await idbCountWithPrefix('page_');
  if (idbCount > 0) return Math.min(604, idbCount);
  let lsCount = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(`${CACHE_PREFIX}page_`)) lsCount++;
    }
  } catch {
    // ignore
  }
  if (lsCount > 0) return Math.min(604, lsCount);
  const builtIn = await isBuiltInQuranReady();
  return builtIn ? 604 : 0;
}

export async function clearCachedMushafPages(): Promise<void> {
  await idbClearWithPrefix('page_');
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(`${CACHE_PREFIX}page_`)) keys.push(k);
    }
    keys.forEach((k) => localStorage.removeItem(k));
  } catch {
    // ignore
  }
}

export async function downloadMushafRangeOffline(
  startPage: number,
  endPage: number,
  onProgress?: (completed: number, total: number) => void,
  signal?: AbortSignal
): Promise<{ downloaded: number; total: number }> {
  const from = Math.max(1, Math.min(604, startPage));
  const to = Math.max(from, Math.min(604, endPage));
  const pages: number[] = [];
  for (let p = from; p <= to; p++) {
    pages.push(p);
  }

  let completed = 0;
  const total = pages.length;
  const concurrency = 4;
  let cursor = 0;

  const worker = async () => {
    while (cursor < pages.length) {
      if (signal?.aborted) return;
      const pageNum = pages[cursor++];
      try {
        await fetchVersesByPage(pageNum);
      } catch {
        // Skip failed page cleanly so remaining pages continue
      } finally {
        completed++;
        onProgress?.(completed, total);
      }
    }
  };

  await Promise.all(Array.from({ length: Math.min(concurrency, total) }, () => worker()));
  return { downloaded: completed, total };
}

const chapterVersesMemoryCache = new Map<number, Verse[]>();

export async function fetchAllChapterVersesFromBundle(chapterId: number): Promise<Verse[]> {
  const safeId = Math.max(1, Math.min(114, chapterId));
  const mem = chapterVersesMemoryCache.get(safeId);
  if (mem && mem.length > 0) return mem;

  const pages = await loadBundledMushafPages();
  if (pages) {
    const allSurahVerses: Verse[] = [];
    const prefix = `${safeId}:`;
    for (let p = 1; p <= 604; p++) {
      const list = pages[String(p)];
      if (!list) continue;
      for (const v of list) {
        if (v.verse_key.startsWith(prefix)) allSurahVerses.push(v);
      }
    }
    if (allSurahVerses.length > 0) {
      allSurahVerses.sort((a, b) => a.verse_number - b.verse_number);
      chapterVersesMemoryCache.set(safeId, allSurahVerses);
      return allSurahVerses;
    }
  }

  const fallback = await fetchVersesByChapter(safeId, 1, 300);
  if (fallback.verses.length > 0) {
    chapterVersesMemoryCache.set(safeId, fallback.verses);
  }
  return fallback.verses;
}

export async function fetchVersesByChapter(chapterId: number, page = 1, perPage = 50): Promise<{ verses: Verse[]; totalPages: number }> {
  const cacheKey = `chapter_${chapterId}_p${page}_pp${perPage}`;
  const cached = await readCache<{ verses: Verse[]; totalPages: number }>(cacheKey);
  if (cached && cached.verses.length > 0) return cached;

  const fromBundled = async (): Promise<{ verses: Verse[]; totalPages: number } | null> => {
    const pages = await loadBundledMushafPages();
    if (!pages) return null;
    const allSurahVerses: Verse[] = [];
    const prefix = `${chapterId}:`;
    for (let p = 1; p <= 604; p++) {
      const list = pages[String(p)];
      if (!list) continue;
      for (const v of list) {
        if (v.verse_key.startsWith(prefix)) allSurahVerses.push(v);
      }
    }
    if (allSurahVerses.length === 0) return null;
    allSurahVerses.sort((a, b) => a.verse_number - b.verse_number);
    const totalPages = Math.max(1, Math.ceil(allSurahVerses.length / perPage));
    const slice = allSurahVerses.slice((page - 1) * perPage, page * perPage);
    return { verses: slice, totalPages };
  };

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    const offline = await fromBundled();
    if (offline) return offline;
  }

  try {
    const url = `${QURAN_API_BASE}/verses/by_chapter/${chapterId}?fields=text_uthmani,text_uthmani_tajweed,verse_key,page_number,juz_number,hizb_number,rub_el_hizb_number&page=${page}&per_page=${perPage}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('Failed to load Surah verses');
    const json = await res.json();
    const payload = {
      verses: (json.verses || []) as Verse[],
      totalPages: json.pagination?.total_pages || 1,
    };
    await writeCache(cacheKey, payload);
    return payload;
  } catch {
    const fallback = await fromBundled();
    if (fallback) return fallback;
    throw new Error('Failed to load Surah verses');
  }
}

export async function fetchTafsirByAyah(verseKey: string, slug: TafsirSlug): Promise<{ text: string; resourceName: string }> {
  const resourceId = slug === 'saadi' ? 91 : 16;
  const cacheKey = `tafsir_${resourceId}_${verseKey}`;
  const cached = await readCache<{ text: string; resourceName: string }>(cacheKey);
  if (cached) return cached;

  const res = await fetch(`${QURAN_API_BASE}/tafsirs/${resourceId}/by_ayah/${encodeURIComponent(verseKey)}`);
  if (!res.ok) throw new Error('Failed to load Tafsir');
  const json = await res.json();
  const rawHtml = String(json.tafsir?.text || '');
  const cleanText = decodeAndStripHtml(rawHtml);
  const result = {
    text: cleanText,
    resourceName: slug === 'saadi' ? 'تفسير السعدي' : 'التفسير الميسر',
  };
  await writeCache(cacheKey, result);
  return result;
}

export async function fetchAyahAudioUrl(verseKey: string, recitationId = 7): Promise<string> {
  const res = await fetch(`${QURAN_API_BASE}/recitations/${recitationId}/by_ayah/${encodeURIComponent(verseKey)}`);
  if (!res.ok) throw new Error('Failed to load ayah audio');
  const json = await res.json();
  const relative = json.audio_files?.[0]?.url;
  if (!relative) throw new Error('Audio not available for this verse');
  return relative.startsWith('http') ? relative : `https://verses.quran.com/${relative}`;
}

export interface QdcReciter {
  id: number;
  reciter_name: string;
  translated_name?: { name?: string };
  style?: string;
}

export async function fetchQdcReciters(): Promise<QdcReciter[]> {
  const cacheKey = 'qdc_reciters_ar';
  const cached = await readCache<QdcReciter[]>(cacheKey);
  if (cached && cached.length > 0) return cached;

  try {
    const res = await fetch(`${QURAN_API_BASE}/resources/recitations?language=ar`);
    if (!res.ok) throw new Error('Failed to load QDC reciters');
    const json = await res.json();
    const list = (json.recitations || []) as QdcReciter[];
    await writeCache(cacheKey, list, true);
    return list;
  } catch {
    return [
      { id: 7, reciter_name: 'Mishari Rashid al-`Afasy', translated_name: { name: 'مشاري راشد العفاسي' } },
      { id: 2, reciter_name: 'AbdulBaset AbdulSamad', translated_name: { name: 'عبدالباسط عبدالصمد' } },
      { id: 3, reciter_name: 'Abdur-Rahman as-Sudais', translated_name: { name: 'عبدالرحمن السديس' } },
      { id: 4, reciter_name: 'Abu Bakr al-Shatri', translated_name: { name: 'أبو بكر الشاطري' } },
      { id: 5, reciter_name: 'Hani ar-Rifai', translated_name: { name: 'هاني الرفاعي' } },
      { id: 6, reciter_name: 'Mahmoud Khalil Al-Husary', translated_name: { name: 'محمود خليل الحصري' } },
      { id: 9, reciter_name: 'Mohamed Siddiq al-Minshawi', translated_name: { name: 'محمد صديق المنشاوي' } },
      { id: 10, reciter_name: 'Sa`ud ash-Shuraym', translated_name: { name: 'سعود الشريم' } },
    ];
  }
}

const RECITER_KEYWORD_TO_QDC_ID: Array<{ keywords: string[]; qdcId: number }> = [
  { keywords: ['العفاسي', 'alafasy', 'afasy'], qdcId: 7 },
  { keywords: ['عبدالباسط', 'عبد الباسط', 'abdulbaset', 'basit'], qdcId: 2 },
  { keywords: ['السديس', 'sudais'], qdcId: 3 },
  { keywords: ['الشاطري', 'shatri'], qdcId: 4 },
  { keywords: ['الرفاعي', 'rifai'], qdcId: 5 },
  { keywords: ['الحصري', 'husary'], qdcId: 6 },
  { keywords: ['المنشاوي', 'minshawi'], qdcId: 9 },
  { keywords: ['الشريم', 'shuraym', 'shuraim'], qdcId: 10 },
  { keywords: ['الطبلاوي', 'tablawi'], qdcId: 11 },
  { keywords: ['العجمي', 'ajamy', 'ajmi'], qdcId: 1 },
];

export function matchReciterToQdcId(reciterName: string, qdcList?: QdcReciter[]): number | null {
  const norm = stripArabicDiacritics(reciterName).toLowerCase();
  for (const rule of RECITER_KEYWORD_TO_QDC_ID) {
    if (rule.keywords.some((kw) => norm.includes(stripArabicDiacritics(kw).toLowerCase()))) {
      return rule.qdcId;
    }
  }
  if (qdcList && qdcList.length > 0) {
    const tokens = norm.split(/\s+/).filter((w) => w.length >= 4);
    for (const q of qdcList) {
      const target = stripArabicDiacritics(
        `${q.reciter_name} ${q.translated_name?.name || ''}`
      ).toLowerCase();
      if (tokens.some((tok) => target.includes(tok))) {
        return q.id;
      }
    }
  }
  return null;
}

export async function fetchChapterAyahAudioUrls(
  recitationId: number,
  chapterId: number
): Promise<Record<string, string>> {
  const cacheKey = `rec_audio_${recitationId}_ch_${chapterId}`;
  const cached = await readCache<Record<string, string>>(cacheKey);
  if (cached && Object.keys(cached).length > 0) return cached;

  const map: Record<string, string> = {};
  let page = 1;
  let totalPages = 1;
  while (page <= totalPages && page <= 6) {
    const res = await fetch(
      `${QURAN_API_BASE}/recitations/${recitationId}/by_chapter/${chapterId}?per_page=100&page=${page}`
    );
    if (!res.ok) break;
    const json = await res.json();
    const files = (json.audio_files || []) as Array<{ verse_key: string; url: string }>;
    for (const f of files) {
      if (f.verse_key && f.url) {
        map[f.verse_key] = f.url.startsWith('http') ? f.url : `https://verses.quran.com/${f.url}`;
      }
    }
    totalPages = Number(json.pagination?.total_pages || 1);
    page++;
  }
  if (Object.keys(map).length > 0) {
    await writeCache(cacheKey, map);
  }
  return map;
}

async function findVerseInBundle(verseKey: string): Promise<Verse | null> {
  const pages = await loadBundledMushafPages();
  if (!pages) return null;
  for (let p = 1; p <= 604; p++) {
    const list = pages[String(p)];
    if (!list) continue;
    const hit = list.find((v) => v.verse_key === verseKey);
    if (hit) return hit;
  }
  return null;
}

export async function fetchVerseByKey(verseKey: string): Promise<Verse | null> {
  const cacheKey = `vkey_${verseKey}`;
  const cached = await readCache<Verse>(cacheKey);
  if (cached) return cached;

  const bundledHit = await findVerseInBundle(verseKey);
  if (bundledHit) return bundledHit;

  try {
    const res = await fetch(
      `${QURAN_API_BASE}/verses/by_key/${encodeURIComponent(verseKey)}?fields=text_uthmani,verse_key,page_number,juz_number,hizb_number,rub_el_hizb_number`
    );
    if (!res.ok) return null;
    const json = await res.json();
    const v = json.verse as Verse | undefined;
    if (v) await writeCache(cacheKey, v);
    return v || null;
  } catch {
    return null;
  }
}

export async function fetchVersePageNumber(verseKey: string): Promise<number | null> {
  const cacheKey = `vpage_${verseKey}`;
  const cached = await readCache<number>(cacheKey);
  if (typeof cached === 'number' && cached >= 1 && cached <= 604) return cached;

  const bundledHit = await findVerseInBundle(verseKey);
  if (bundledHit?.page_number) return bundledHit.page_number;

  try {
    const res = await fetch(`${QURAN_API_BASE}/verses/by_key/${encodeURIComponent(verseKey)}?fields=page_number`);
    if (!res.ok) return null;
    const json = await res.json();
    const pageNum = Number(json.verse?.page_number);
    if (Number.isFinite(pageNum) && pageNum >= 1 && pageNum <= 604) {
      await writeCache(cacheKey, pageNum);
      return pageNum;
    }
    return null;
  } catch {
    return null;
  }
}

export interface SearchHit {
  verse_key: string;
  text: string;
  highlighted?: string;
}

async function searchCachedPagesOffline(normalizedQuery: string): Promise<SearchHit[]> {
  if (!normalizedQuery) return [];
  const hits: SearchHit[] = [];
  const bundled = await loadBundledMushafPages();
  for (let p = 1; p <= 604; p++) {
    const verses = bundled?.[String(p)] || (await readCache<Verse[]>(`page_${p}`));
    if (!verses) continue;
    for (const v of verses) {
      const clean = stripArabicDiacritics(v.text_uthmani || '');
      if (clean.includes(normalizedQuery)) {
        hits.push({
          verse_key: v.verse_key,
          text: v.text_uthmani,
        });
        if (hits.length >= 25) return hits;
      }
    }
  }
  return hits;
}

export async function searchQuranGlobal(queryText: string, lang: Language): Promise<SearchHit[]> {
  const trimmed = queryText.trim();
  if (!trimmed) return [];
  const normalized = stripArabicDiacritics(trimmed);

  try {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return searchCachedPagesOffline(normalized);
    }
    const url = `${QURAN_API_BASE}/search?q=${encodeURIComponent(normalized)}&size=25&page=1&language=${lang}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('Search request failed');
    const json = await res.json();
    const results = json.search?.results || [];
    return results.map((r: { verse_key: string; text: string }) => ({
      verse_key: r.verse_key,
      text: decodeAndStripHtml(r.text || ''),
    }));
  } catch {
    // Offline fallback: search built-in 604-page Mushaf data & local cache
    return searchCachedPagesOffline(normalized);
  }
}

const DAILY_VERSE_KEYS = [
  '2:286',
  '94:5',
  '13:28',
  '3:139',
  '2:152',
  '65:3',
  '39:53',
  '29:69',
  '16:97',
  '20:114',
  '55:13',
  '24:35',
  '17:82',
  '31:17',
];

const FALLBACK_DAILY_VERSE = {
  verseKey: '2:286',
  text: 'لَا يُكَلِّفُ اللَّهُ نَفْسًا إِلَّا وُسْعَهَا ۚ لَهَا مَا كَسَبَتْ وَعَلَيْهَا مَا اكْتَسَبَتْ',
  pageNumber: 49,
  surahNumber: 2,
};

export async function fetchVerseOfTheDay(): Promise<{ verseKey: string; text: string; pageNumber: number; surahNumber: number }> {
  const now = new Date();
  const dayIndex = Math.floor(now.getTime() / 86400000) % DAILY_VERSE_KEYS.length;
  const verseKey = DAILY_VERSE_KEYS[dayIndex];
  const cacheKey = `votd_${verseKey}`;
  const cached = await readCache<{ verseKey: string; text: string; pageNumber: number; surahNumber: number }>(cacheKey);
  if (cached) return cached;

  const bundledHit = await findVerseInBundle(verseKey);
  if (bundledHit) {
    const surahNumber = Number(verseKey.split(':')[0]);
    const data = {
      verseKey,
      text: bundledHit.text_uthmani,
      pageNumber: bundledHit.page_number,
      surahNumber,
    };
    await writeCache(cacheKey, data, true);
    return data;
  }

  try {
    const res = await fetch(`${QURAN_API_BASE}/verses/by_key/${encodeURIComponent(verseKey)}?fields=text_uthmani,page_number`);
    if (!res.ok) throw new Error('Failed to fetch verse of the day');
    const json = await res.json();
    const verse = json.verse;
    const surahNumber = Number(verseKey.split(':')[0]);
    const data = {
      verseKey,
      text: String(verse?.text_uthmani || ''),
      pageNumber: Number(verse?.page_number || 1),
      surahNumber,
    };
    await writeCache(cacheKey, data, true);
    return data;
  } catch {
    for (const k of DAILY_VERSE_KEYS) {
      const anyCached = await readCache<{ verseKey: string; text: string; pageNumber: number; surahNumber: number }>(`votd_${k}`);
      if (anyCached) return anyCached;
    }
    return FALLBACK_DAILY_VERSE;
  }
}

export interface TajweedSegment {
  text: string;
  ruleClass?: string;
}

const tajweedSegmentCache = new Map<string, TajweedSegment[]>();

/**
 * Safely parses Quran.com API v4 `text_uthmani_tajweed` HTML markup into pure text tokens
 * without injecting raw HTML into the DOM. Results are memoized per verse markup.
 */
export function parseTajweedSegments(markup: string): TajweedSegment[] {
  if (!markup) return [];
  const cached = tajweedSegmentCache.get(markup);
  if (cached) return cached;

  const doc = new DOMParser().parseFromString(`<div>${markup}</div>`, 'text/html');
  const container = doc.body.firstElementChild;
  if (!container) return [{ text: markup }];

  const segments: TajweedSegment[] = [];
  const walk = (node: ChildNode, currentClass?: string) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const value = node.textContent || '';
      if (value) segments.push({ text: value, ruleClass: currentClass });
      return;
    }
    if (node.nodeType === Node.ELEMENT_NODE) {
      const el = node as HTMLElement;
      const cls = el.getAttribute('class') || currentClass;
      if (cls === 'end') return;
      el.childNodes.forEach((child) => walk(child, cls));
    }
  };
  container.childNodes.forEach((child) => walk(child));

  if (tajweedSegmentCache.size > 2500) {
    tajweedSegmentCache.clear();
  }
  tajweedSegmentCache.set(markup, segments);
  return segments;
}

export function decodeAndStripHtml(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
}
