import { Capacitor } from '@capacitor/core';
import { stripArabicDiacritics } from './quranApi';
import { getCurrentFirebaseIdToken, sanitizeReciterPhotoUrl } from './firebase';

const FALLBACK_PRODUCTION_API = 'https://nouralqran.vercel.app';

export type ReciterCandidateSource =
  | 'claude'
  | 'cloudflare'
  | 'google'
  | 'assabile'
  | 'wikidata'
  | 'arwiki'
  | 'enwiki'
  | 'commons';

export interface AutoReciterCandidate {
  url: string;
  title: string;
  description: string;
  source: ReciterCandidateSource;
  score: number;
  sourcePageUrl?: string;
}

export interface AutoReciterBatchMatch {
  reciterId: number;
  reciterName: string;
  candidates: AutoReciterCandidate[];
  selectedUrl: string;
}

export interface AutoSearchProgress {
  processed: number;
  total: number;
  foundCount: number;
  phase: 'batch' | 'claude' | 'cloudflare' | 'google' | 'search';
}

export interface GoogleBackendStatus {
  googleConfigured: boolean;
  claudeConfigured?: boolean;
  cloudflareConfigured?: boolean;
  aiWebSearchConfigured?: boolean;
  activeEngine?: 'claude' | 'cloudflare' | 'google' | 'directory';
  googleErrorCode?: 'auth' | 'quota' | 'upstream';
  warning?: string;
}

const REJECTED_IMAGE_PATTERNS = [
  /\.svg(?:\?|$)/i,
  /\.ico(?:\?|$)/i,
  /\.gif(?:\?|$)/i,
  /flag_of/i,
  /%d8%b9%d9%84%d9%85_/i, // علم_
  /coat_of_arms/i,
  /emblem/i,
  /locator_map/i,
  /location_map/i,
  /_map\.(?:png|jpe?g)/i,
  /commons-logo/i,
  /wikipedia-logo/i,
  /ambox/i,
  /crystal_/i,
  /nuvola_/i,
  /wikinews/i,
  /wiktionary/i,
  /fileicon-/i,
  /replace_this_image/i,
  /default[-_]avatar/i,
  /no[-_]?image/i,
  /placeholder/i,
  /(?:^|[/_-])(logo|brand|watermark|banner|header|og-default|share-default)(?:[._/-]|$)/i,
];

const QURAN_PERSON_KEYWORDS = [
  'قارئ',
  'مقرئ',
  'قرآن',
  'القرآن',
  'تلاوة',
  'مصحف',
  'تجويد',
  'إمام',
  'امام',
  'خطيب',
  'المسجد الحرام',
  'المسجد النبوي',
  'الحرم',
  'داعية',
  'شيخ',
  'أزهر',
  'الأزهر',
  'مؤذن',
  'أذان',
  'quran',
  'qari',
  'reciter',
  'recitation',
  'imam',
  'sheikh',
  'shaykh',
  'islamic scholar',
  'grand mosque',
  'haram',
  'al-azhar',
];

const NON_PERSON_NEGATIVE_KEYWORDS = [
  'قبيلة',
  'محافظة',
  'مدينة',
  'قرية',
  'ولاية',
  'نادي',
  'فيلم',
  'مسلسل',
  'شركة',
  'عائلة',
  'tribe',
  'football',
  'soccer',
  'basketball',
  'politician',
  'company',
  'province',
  'governorate',
  'film',
  'album',
];

function getApiBaseUrl(): string {
  const custom = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
  if (custom) return custom;

  if (Capacitor.isNativePlatform()) {
    return FALLBACK_PRODUCTION_API;
  }

  if (typeof window !== 'undefined' && window.location) {
    const { protocol, origin } = window.location;
    if (protocol === 'http:' || protocol === 'https:') {
      return origin;
    }
  }

  return FALLBACK_PRODUCTION_API;
}

export function isAcceptableCandidateImageUrl(rawUrl: string): boolean {
  const safe = sanitizeReciterPhotoUrl(rawUrl);
  if (!safe || !safe.startsWith('https://')) return false;
  if (REJECTED_IMAGE_PATTERNS.some((re) => re.test(safe))) return false;
  return true;
}

export function normalizeMatchText(raw: string): string {
  return stripArabicDiacritics(raw || '')
    .toLowerCase()
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(
      /عبد(?=(?:الله|الرحمن|الباسط|العزيز|المحسن|الولي|الرشيد|الباري|المجيد|الحميد|القادر|الكريم|الجليل|الحليم|الهادي|الغني|الصمد|المطلب|السلام|الرزاق|الفتاح|الودود|الغفار|التواب))/g,
      'عبد '
    )
    .replace(/['"`’.,·()\-_/[\]:]/g, ' ')
    .replace(/\b(الشيخ|القارئ|الدكتور|بن|ابن|ابو|أبو|sheikh|shaykh|qari|bin|al|el|abd|abdul)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function cleanWikipediaTitleQuery(rawName: string): string {
  return (rawName || '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[-–—|]/g, ' ')
    .replace(/\b(الشيخ|القارئ|د\.)\b/g, ' ')
    .replace(
      /عبد(?=(?:الله|الرحمن|الباسط|العزيز|المحسن|الولي|الرشيد|الباري|المجيد|الحميد|القادر|الكريم|الجليل|الحليم|الهادي|الغني|الصمد|المطلب|السلام|الرزاق|الفتاح|الودود|الغفار|التواب))/g,
      'عبد '
    )
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenizeClean(raw: string): string[] {
  return normalizeMatchText(raw)
    .split(' ')
    .filter((tok) => tok.length >= 2);
}

function scoreCandidatePage(
  reciterAr: string,
  reciterEn: string,
  pageTitle: string,
  pageDesc: string,
  pageExtract: string,
  source: ReciterCandidateSource
): number {
  const targetTokensAr = tokenizeClean(reciterAr);
  const targetTokensEn = tokenizeClean(reciterEn);
  const targetTokens =
    source === 'enwiki' && targetTokensEn.length > 0
      ? targetTokensEn
      : targetTokensAr.length > 0
      ? targetTokensAr
      : targetTokensEn;

  const normTitle = normalizeMatchText(pageTitle);
  const titleTokens = normTitle.split(' ').filter((t) => t.length >= 2);

  if (targetTokens.length === 0 || titleTokens.length === 0) return 0;

  let matchedCount = 0;
  for (const tok of targetTokens) {
    if (
      titleTokens.some(
        (tt) => tt === tok || (tok.length >= 4 && tt.includes(tok)) || (tt.length >= 4 && tok.includes(tt))
      )
    ) {
      matchedCount += 1;
    }
  }

  const requiredMatches = targetTokens.length >= 2 ? 2 : 1;
  if (matchedCount < requiredMatches) {
    return 0;
  }

  const combinedText = stripArabicDiacritics(`${pageTitle} ${pageDesc} ${pageExtract}`).toLowerCase();
  const hasQuranCue = QURAN_PERSON_KEYWORDS.some((kw) =>
    combinedText.includes(stripArabicDiacritics(kw).toLowerCase())
  );
  const hasNegativeCue = NON_PERSON_NEGATIVE_KEYWORDS.some((kw) =>
    combinedText.includes(stripArabicDiacritics(kw).toLowerCase())
  );

  if (hasNegativeCue && !hasQuranCue) {
    return 0;
  }

  let score = matchedCount * 25;
  if (matchedCount === targetTokens.length) score += 20;
  if (hasQuranCue) score += 35;
  if (source === 'arwiki') score += 5;
  return score;
}

interface WikiApiPage {
  pageid?: number;
  title?: string;
  description?: string;
  extract?: string;
  thumbnail?: { source?: string; width?: number; height?: number };
  imageinfo?: Array<{ thumburl?: string; url?: string; mime?: string; width?: number; height?: number }>;
}

interface WikiNormalizedEntry {
  from: string;
  to: string;
}

interface WikiApiResponse {
  query?: {
    normalized?: WikiNormalizedEntry[];
    redirects?: WikiNormalizedEntry[];
    pages?: Record<string, WikiApiPage> | WikiApiPage[];
  };
}

function delay(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve();
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

async function fetchJsonWithRetry(url: string, signal?: AbortSignal): Promise<WikiApiResponse | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    if (signal?.aborted) return null;
    try {
      const res = await fetch(url, { signal });
      if (res.status === 429 || res.status === 503) {
        await delay(900 * (attempt + 1), signal);
        continue;
      }
      if (!res.ok) return null;
      const text = await res.text();
      if (!text.trim().startsWith('{')) {
        await delay(700, signal);
        continue;
      }
      return JSON.parse(text) as WikiApiResponse;
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return null;
      if (attempt === 0) await delay(350, signal);
    }
  }
  return null;
}

function extractPagesList(data: WikiApiResponse | null): WikiApiPage[] {
  const rawPages = data?.query?.pages;
  if (!rawPages) return [];
  return Array.isArray(rawPages) ? rawPages : Object.values(rawPages);
}

function resolveFinalTitle(
  startTitle: string,
  normalized?: WikiNormalizedEntry[],
  redirects?: WikiNormalizedEntry[]
): string {
  let curr = startTitle;
  const normHit = normalized?.find((n) => n.from === curr);
  if (normHit) curr = normHit.to;
  for (let i = 0; i < 4; i++) {
    const redHit = redirects?.find((r) => r.from === curr);
    if (!redHit) break;
    curr = redHit.to;
  }
  return curr;
}

async function fetchWikiBatchByTitles(
  langCode: 'ar' | 'en',
  titles: string[],
  signal?: AbortSignal
): Promise<Map<string, WikiApiPage>> {
  const result = new Map<string, WikiApiPage>();
  const cleanTitles = Array.from(new Set(titles.map((t) => t.trim()).filter(Boolean)));
  if (cleanTitles.length === 0) return result;

  const url =
    `https://${langCode}.wikipedia.org/w/api.php?action=query&redirects=1` +
    `&titles=${encodeURIComponent(cleanTitles.join('|'))}` +
    `&prop=pageimages|description|extracts&exintro=1&explaintext=1&exchars=180` +
    `&piprop=thumbnail&pithumbsize=320&format=json&origin=*`;

  const data = await fetchJsonWithRetry(url, signal);
  if (!data) return result;

  const pages = extractPagesList(data);
  const pageByTitle = new Map<string, WikiApiPage>();
  for (const p of pages) {
    if (p.title && p.pageid && p.thumbnail?.source && isAcceptableCandidateImageUrl(p.thumbnail.source)) {
      pageByTitle.set(p.title, p);
    }
  }

  for (const original of cleanTitles) {
    const finalTitle = resolveFinalTitle(original, data.query?.normalized, data.query?.redirects);
    const hit = pageByTitle.get(finalTitle) || pageByTitle.get(original);
    if (hit) {
      result.set(original, hit);
    }
  }
  return result;
}

async function searchWikipediaCandidates(
  langCode: 'ar' | 'en',
  queryText: string,
  reciterAr: string,
  reciterEn: string,
  limit = 4,
  signal?: AbortSignal
): Promise<AutoReciterCandidate[]> {
  const q = queryText.trim();
  if (!q) return [];
  const url =
    `https://${langCode}.wikipedia.org/w/api.php?action=query&generator=search` +
    `&gsrsearch=${encodeURIComponent(q)}&gsrlimit=${limit}` +
    `&prop=pageimages|description|extracts&exintro=1&explaintext=1&exchars=180` +
    `&piprop=thumbnail&pithumbsize=320&format=json&origin=*`;

  const data = await fetchJsonWithRetry(url, signal);
  const pages = extractPagesList(data);
  const sourceTag = langCode === 'ar' ? 'arwiki' : 'enwiki';
  const candidates: AutoReciterCandidate[] = [];

  for (const p of pages) {
    const thumb = p.thumbnail?.source || '';
    if (!thumb || !isAcceptableCandidateImageUrl(thumb)) continue;
    const score = scoreCandidatePage(
      reciterAr,
      reciterEn,
      p.title || '',
      p.description || '',
      p.extract || '',
      sourceTag
    );
    if (score >= 45) {
      candidates.push({
        url: thumb,
        title: p.title || '',
        description: p.description || p.extract || '',
        source: sourceTag,
        score,
      });
    }
  }

  return candidates;
}

async function searchWikimediaCommonsCandidates(
  queryText: string,
  reciterAr: string,
  reciterEn: string,
  limit = 4,
  signal?: AbortSignal
): Promise<AutoReciterCandidate[]> {
  const q = queryText.trim();
  if (!q) return [];
  const url =
    `https://commons.wikimedia.org/w/api.php?action=query&generator=search` +
    `&gsrsearch=${encodeURIComponent(`${q} filetype:bitmap`)}&gsrnamespace=6&gsrlimit=${limit}` +
    `&prop=imageinfo&iiprop=url|mime|dimensions&iiurlwidth=320&format=json&origin=*`;

  const data = await fetchJsonWithRetry(url, signal);
  const pages = extractPagesList(data);
  const candidates: AutoReciterCandidate[] = [];

  for (const p of pages) {
    const info = p.imageinfo?.[0];
    if (!info) continue;
    if (!/^image\/(jpeg|jpg|png|webp)$/i.test(info.mime || '')) continue;
    const imgUrl = info.thumburl || info.url || '';
    if (!imgUrl || !isAcceptableCandidateImageUrl(imgUrl)) continue;
    if (info.width && info.height && info.width / info.height > 2.2) continue;

    const cleanFileTitle = (p.title || '')
      .replace(/^File:/i, '')
      .replace(/\.[a-z0-9]+$/i, '')
      .replace(/_/g, ' ');
    const score = scoreCandidatePage(reciterAr, reciterEn, cleanFileTitle, '', '', 'commons');
    if (score >= 45) {
      candidates.push({
        url: imgUrl,
        title: cleanFileTitle,
        description: 'Wikimedia Commons',
        source: 'commons',
        score,
      });
    }
  }

  return candidates;
}

interface GooglePhotoSearchApiResponse {
  googleConfigured?: boolean;
  claudeConfigured?: boolean;
  cloudflareConfigured?: boolean;
  aiWebSearchConfigured?: boolean;
  activeEngine?: 'claude' | 'cloudflare' | 'google' | 'directory';
  googleErrorCode?: 'auth' | 'quota' | 'upstream';
  warning?: string;
  error?: string;
  results?: Array<{
    reciterId: number;
    candidates: Array<{
      url: string;
      title?: string;
      description?: string;
      source?: ReciterCandidateSource;
      score?: number;
      sourcePageUrl?: string;
    }>;
  }>;
}

async function callGooglePhotoSearchApi(
  mode: 'single' | 'batch',
  items: Array<{ id: number; nameAr: string; nameEn?: string; customQuery?: string }>,
  signal?: AbortSignal
): Promise<{
  ok: boolean;
  googleConfigured: boolean;
  claudeConfigured: boolean;
  cloudflareConfigured: boolean;
  aiWebSearchConfigured: boolean;
  activeEngine: 'claude' | 'cloudflare' | 'google' | 'directory';
  googleErrorCode?: 'auth' | 'quota' | 'upstream';
  warning?: string;
  resultsById: Map<number, AutoReciterCandidate[]>;
}> {
  const resultsById = new Map<number, AutoReciterCandidate[]>();
  const endpoint = `${getApiBaseUrl()}/api/admin/reciter-photo-search`;

  const doPost = async (forceRefresh: boolean) => {
    const token = await getCurrentFirebaseIdToken(forceRefresh);
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    return fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({ mode, items }),
      signal,
    });
  };

  try {
    let res = await doPost(false);
    if (res.status === 401) {
      res = await doPost(true);
    }

    const text = await res.text().catch(() => '');
    let payload: GooglePhotoSearchApiResponse | null = null;
    try {
      payload = text ? (JSON.parse(text) as GooglePhotoSearchApiResponse) : null;
    } catch {
      payload = null;
    }

    if (!res.ok || !payload || !Array.isArray(payload.results)) {
      return {
        ok: false,
        googleConfigured: false,
        claudeConfigured: false,
        cloudflareConfigured: false,
        aiWebSearchConfigured: false,
        activeEngine: 'directory',
        warning: payload?.error || `HTTP ${res.status}`,
        resultsById,
      };
    }

    for (const entry of payload.results) {
      if (!entry || typeof entry.reciterId !== 'number') continue;
      const validCands: AutoReciterCandidate[] = [];
      for (const cand of entry.candidates || []) {
        if (!cand?.url || !isAcceptableCandidateImageUrl(cand.url)) continue;
        const src: ReciterCandidateSource =
          cand.source === 'claude' ||
          cand.source === 'cloudflare' ||
          cand.source === 'google' ||
          cand.source === 'assabile' ||
          cand.source === 'wikidata' ||
          cand.source === 'arwiki' ||
          cand.source === 'enwiki' ||
          cand.source === 'commons'
            ? cand.source
            : 'google';
        const rawScore = typeof cand.score === 'number' && Number.isFinite(cand.score) ? cand.score : 75;
        const sourceBoost =
          src === 'claude' || src === 'google'
            ? 25
            : src === 'cloudflare' || src === 'assabile'
            ? 22
            : 10;
        validCands.push({
          url: cand.url,
          title: (cand.title || '').trim() || 'Reciter Portrait',
          description: (cand.description || '').trim(),
          source: src,
          score: rawScore + sourceBoost,
          sourcePageUrl:
            typeof cand.sourcePageUrl === 'string' && cand.sourcePageUrl.startsWith('https://')
              ? cand.sourcePageUrl
              : undefined,
        });
      }
      if (validCands.length > 0) {
        resultsById.set(entry.reciterId, validCands);
      }
    }

    const claudeReady = Boolean(payload.claudeConfigured);
    const cfReady = Boolean(payload.cloudflareConfigured);
    const googleReady = Boolean(payload.googleConfigured);
    const aiReady = Boolean(payload.aiWebSearchConfigured ?? (claudeReady || cfReady || googleReady));
    const activeEngine: 'claude' | 'cloudflare' | 'google' | 'directory' =
      payload.activeEngine ||
      (claudeReady ? 'claude' : cfReady ? 'cloudflare' : googleReady ? 'google' : 'directory');

    return {
      ok: true,
      googleConfigured: googleReady,
      claudeConfigured: claudeReady,
      cloudflareConfigured: cfReady,
      aiWebSearchConfigured: aiReady,
      activeEngine,
      googleErrorCode: payload.googleErrorCode,
      warning: payload.warning,
      resultsById,
    };
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') {
      return {
        ok: false,
        googleConfigured: false,
        claudeConfigured: false,
        cloudflareConfigured: false,
        aiWebSearchConfigured: false,
        activeEngine: 'directory',
        resultsById,
      };
    }
    return {
      ok: false,
      googleConfigured: false,
      claudeConfigured: false,
      cloudflareConfigured: false,
      aiWebSearchConfigured: false,
      activeEngine: 'directory',
      warning: err instanceof Error ? err.message : 'Network error',
      resultsById,
    };
  }
}

function dedupeCandidates(list: AutoReciterCandidate[]): AutoReciterCandidate[] {
  const seen = new Set<string>();
  return [...list]
    .sort((a, b) => b.score - a.score)
    .filter((item) => {
      if (seen.has(item.url)) return false;
      seen.add(item.url);
      return true;
    });
}

export async function searchCandidatesForSingleReciter(
  reciterAr: string,
  reciterEn?: string,
  customSearchQuery?: string,
  signal?: AbortSignal,
  reciterId = 1
): Promise<{ candidates: AutoReciterCandidate[]; backendStatus: GoogleBackendStatus }> {
  const cleanAr = cleanWikipediaTitleQuery(reciterAr);
  const cleanEn = cleanWikipediaTitleQuery(reciterEn || '');
  const manualQ = (customSearchQuery || '').trim();

  const googlePromise = callGooglePhotoSearchApi(
    'single',
    [
      {
        id: reciterId,
        nameAr: cleanAr || reciterAr,
        nameEn: cleanEn || reciterEn || '',
        customQuery: manualQ || undefined,
      },
    ],
    signal
  );

  if (manualQ) {
    const [googleRes, arRes, enRes, comRes] = await Promise.all([
      googlePromise,
      searchWikipediaCandidates('ar', manualQ, manualQ, manualQ, 4, signal),
      searchWikipediaCandidates('en', manualQ, manualQ, manualQ, 4, signal),
      searchWikimediaCommonsCandidates(manualQ, manualQ, manualQ, 4, signal),
    ]);

    const googleHits = googleRes.resultsById.get(reciterId) || [];
    const merged = dedupeCandidates([...googleHits, ...arRes, ...enRes, ...comRes]);
    if (merged.length > 0) {
      return {
        candidates: merged.slice(0, 6),
        backendStatus: {
          googleConfigured: googleRes.googleConfigured,
          claudeConfigured: googleRes.claudeConfigured,
          cloudflareConfigured: googleRes.cloudflareConfigured,
          aiWebSearchConfigured: googleRes.aiWebSearchConfigured,
          activeEngine: googleRes.activeEngine,
          googleErrorCode: googleRes.googleErrorCode,
          warning: googleRes.warning,
        },
      };
    }

    const rawArUrl =
      `https://ar.wikipedia.org/w/api.php?action=query&generator=search` +
      `&gsrsearch=${encodeURIComponent(manualQ)}&gsrlimit=4` +
      `&prop=pageimages|description&piprop=thumbnail&pithumbsize=320&format=json&origin=*`;
    const rawData = await fetchJsonWithRetry(rawArUrl, signal);
    const fallback: AutoReciterCandidate[] = [];
    for (const p of extractPagesList(rawData)) {
      const thumb = p.thumbnail?.source || '';
      if (thumb && isAcceptableCandidateImageUrl(thumb)) {
        fallback.push({
          url: thumb,
          title: p.title || manualQ,
          description: p.description || '',
          source: 'arwiki',
          score: 40,
        });
      }
    }
    return {
      candidates: dedupeCandidates(fallback).slice(0, 6),
      backendStatus: {
        googleConfigured: googleRes.googleConfigured,
        claudeConfigured: googleRes.claudeConfigured,
        cloudflareConfigured: googleRes.cloudflareConfigured,
        aiWebSearchConfigured: googleRes.aiWebSearchConfigured,
        activeEngine: googleRes.activeEngine,
        googleErrorCode: googleRes.googleErrorCode,
        warning: googleRes.warning,
      },
    };
  }

  const wikiQueries: Promise<AutoReciterCandidate[]>[] = [];
  if (cleanAr) {
    wikiQueries.push(searchWikipediaCandidates('ar', `${cleanAr} قارئ`, cleanAr, cleanEn, 3, signal));
    wikiQueries.push(searchWikipediaCandidates('ar', cleanAr, cleanAr, cleanEn, 3, signal));
  }
  if (cleanEn) {
    wikiQueries.push(searchWikipediaCandidates('en', `${cleanEn} quran`, cleanAr, cleanEn, 3, signal));
    wikiQueries.push(searchWikimediaCommonsCandidates(cleanEn, cleanAr, cleanEn, 3, signal));
  } else if (cleanAr) {
    wikiQueries.push(searchWikimediaCommonsCandidates(cleanAr, cleanAr, cleanEn, 3, signal));
  }

  const [googleRes, ...wikiBatches] = await Promise.all([googlePromise, ...wikiQueries]);
  const googleHits = googleRes.resultsById.get(reciterId) || [];
  const merged = dedupeCandidates([...googleHits, ...wikiBatches.flat()]);

  return {
    candidates: merged.slice(0, 6),
    backendStatus: {
      googleConfigured: googleRes.googleConfigured,
      claudeConfigured: googleRes.claudeConfigured,
      cloudflareConfigured: googleRes.cloudflareConfigured,
      aiWebSearchConfigured: googleRes.aiWebSearchConfigured,
      activeEngine: googleRes.activeEngine,
      googleErrorCode: googleRes.googleErrorCode,
      warning: googleRes.warning,
    },
  };
}

export async function autoSearchMissingReciterPhotos(
  reciters: Array<{ id: number; nameAr: string; nameEn?: string }>,
  options: {
    signal?: AbortSignal;
    onProgress?: (progress: AutoSearchProgress) => void;
    onBackendStatus?: (status: GoogleBackendStatus) => void;
    runDeepSearch?: boolean;
  } = {}
): Promise<AutoReciterBatchMatch[]> {
  const { signal, onProgress, onBackendStatus, runDeepSearch = true } = options;
  const total = reciters.length;
  if (total === 0) return [];

  const matchesById = new Map<number, AutoReciterBatchMatch>();
  const BATCH_SIZE = 25;
  let processed = 0;

  // Phase 1: Ultra-fast batched exact-title lookup on Arabic & English Wikipedia (25 reciters/request)
  for (let i = 0; i < total; i += BATCH_SIZE) {
    if (signal?.aborted) break;
    const slice = reciters.slice(i, i + BATCH_SIZE);
    const arTitlePairs = slice.map((r) => {
      const fullClean = cleanWikipediaTitleQuery(r.nameAr);
      const parts = fullClean.split(' ').filter(Boolean);
      const shortClean = parts.length >= 3 ? `${parts[0]} ${parts[parts.length - 1]}` : '';
      return { fullClean, shortClean };
    });
    const arTitles = arTitlePairs.flatMap((p) => [p.fullClean, p.shortClean]).filter(Boolean);
    const enTitles = slice.map((r) => cleanWikipediaTitleQuery(r.nameEn || '')).filter(Boolean);

    const [arMap, enMap] = await Promise.all([
      fetchWikiBatchByTitles('ar', arTitles, signal),
      enTitles.length > 0
        ? fetchWikiBatchByTitles('en', enTitles, signal)
        : Promise.resolve(new Map<string, WikiApiPage>()),
    ]);

    for (let sIdx = 0; sIdx < slice.length; sIdx++) {
      const rec = slice[sIdx];
      const { fullClean, shortClean } = arTitlePairs[sIdx];
      const cleanEn = cleanWikipediaTitleQuery(rec.nameEn || '');
      const candidates: AutoReciterCandidate[] = [];

      const arHit = arMap.get(fullClean) || (shortClean ? arMap.get(shortClean) : undefined);
      if (arHit?.thumbnail?.source) {
        const s = scoreCandidatePage(
          rec.nameAr,
          rec.nameEn || '',
          arHit.title || fullClean,
          arHit.description || '',
          arHit.extract || '',
          'arwiki'
        );
        if (s >= 50) {
          candidates.push({
            url: arHit.thumbnail.source,
            title: arHit.title || fullClean,
            description: arHit.description || '',
            source: 'arwiki',
            score: s,
          });
        }
      }

      const enHit = cleanEn ? enMap.get(cleanEn) : undefined;
      if (enHit?.thumbnail?.source) {
        const s = scoreCandidatePage(
          rec.nameAr,
          rec.nameEn || '',
          enHit.title || cleanEn,
          enHit.description || '',
          enHit.extract || '',
          'enwiki'
        );
        if (s >= 50) {
          candidates.push({
            url: enHit.thumbnail.source,
            title: enHit.title || cleanEn,
            description: enHit.description || '',
            source: 'enwiki',
            score: s,
          });
        }
      }

      const deduped = dedupeCandidates(candidates);
      if (deduped.length > 0) {
        matchesById.set(rec.id, {
          reciterId: rec.id,
          reciterName: rec.nameAr,
          candidates: deduped,
          selectedUrl: deduped[0].url,
        });
      }
    }

    processed = Math.min(total, i + slice.length);
    onProgress?.({
      processed: runDeepSearch ? Math.round(processed * 0.25) : processed,
      total,
      foundCount: matchesById.size,
      phase: 'batch',
    });

    if (i + BATCH_SIZE < total) {
      await delay(150, signal);
    }
  }

  // Phase 2: Claude AI / Cloudflare Workers AI / Google Search + Assabile Verified Directory + Wikidata
  if (runDeepSearch && !signal?.aborted) {
    const remaining = reciters.filter((r) => !matchesById.has(r.id));
    const SERVER_CHUNK = 5;
    let backendNotified = false;
    let backendReachable = true;
    let activeEngine: 'claude' | 'cloudflare' | 'google' | 'directory' = 'directory';

    for (let idx = 0; idx < remaining.length; idx += SERVER_CHUNK) {
      if (signal?.aborted) break;
      const chunk = remaining.slice(idx, idx + SERVER_CHUNK);

      if (backendReachable) {
        const apiRes = await callGooglePhotoSearchApi(
          'batch',
          chunk.map((r) => ({
            id: r.id,
            nameAr: cleanWikipediaTitleQuery(r.nameAr) || r.nameAr,
            nameEn: cleanWikipediaTitleQuery(r.nameEn || ''),
          })),
          signal
        );

        activeEngine = apiRes.activeEngine;

        if (!backendNotified) {
          backendNotified = true;
          onBackendStatus?.({
            googleConfigured: apiRes.ok && apiRes.googleConfigured,
            claudeConfigured: apiRes.ok && apiRes.claudeConfigured,
            cloudflareConfigured: apiRes.ok && apiRes.cloudflareConfigured,
            aiWebSearchConfigured: apiRes.ok && apiRes.aiWebSearchConfigured,
            activeEngine: apiRes.activeEngine,
            googleErrorCode: apiRes.googleErrorCode,
            warning: apiRes.warning,
          });
          if (!apiRes.ok) {
            // Only disable server batch calls when HTTP/network fails; keep running for Assabile + Wikidata!
            backendReachable = false;
          }
        }

        for (const rec of chunk) {
          const gCands = apiRes.resultsById.get(rec.id) || [];
          if (gCands.length > 0) {
            const deduped = dedupeCandidates(gCands);
            matchesById.set(rec.id, {
              reciterId: rec.id,
              reciterName: rec.nameAr,
              candidates: deduped,
              selectedUrl: deduped[0].url,
            });
          }
        }
      }

      // Wikipedia/Commons fallback for entries still unmatched after server directory/AI chunk
      const stillMissing = chunk.filter((r) => !matchesById.has(r.id));
      if (stillMissing.length > 0 && !signal?.aborted) {
        await Promise.all(
          stillMissing.map(async (rec) => {
            const cleanAr = cleanWikipediaTitleQuery(rec.nameAr);
            const cleanEn = cleanWikipediaTitleQuery(rec.nameEn || '');
            let cands = await searchWikipediaCandidates('ar', `${cleanAr} قارئ`, cleanAr, cleanEn, 3, signal);
            if (cands.length === 0 && cleanEn) {
              cands = await searchWikipediaCandidates('en', `${cleanEn} quran`, cleanAr, cleanEn, 3, signal);
            }
            if (cands.length === 0 && (cleanEn || cleanAr)) {
              cands = await searchWikimediaCommonsCandidates(cleanEn || cleanAr, cleanAr, cleanEn, 3, signal);
            }
            const deduped = dedupeCandidates(cands);
            if (deduped.length > 0) {
              matchesById.set(rec.id, {
                reciterId: rec.id,
                reciterName: rec.nameAr,
                candidates: deduped,
                selectedUrl: deduped[0].url,
              });
            }
          })
        );
      }

      const doneInPhase = Math.min(remaining.length, idx + chunk.length);
      const deepProgress = Math.round(total * 0.25 + (doneInPhase / Math.max(1, remaining.length)) * total * 0.75);
      onProgress?.({
        processed: Math.min(total, deepProgress),
        total,
        foundCount: matchesById.size,
        phase:
          activeEngine === 'claude'
            ? 'claude'
            : activeEngine === 'cloudflare'
            ? 'cloudflare'
            : activeEngine === 'google'
            ? 'google'
            : 'search',
      });

      if (idx + SERVER_CHUNK < remaining.length) {
        await delay(180, signal);
      }
    }
  }

  return reciters
    .map((r) => matchesById.get(r.id))
    .filter((item): item is AutoReciterBatchMatch => Boolean(item));
}
