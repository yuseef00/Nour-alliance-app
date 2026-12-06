import { Capacitor } from '@capacitor/core';
import { Language, Moshaf, RadioStation, Reciter, SurahAudioMeta } from '../types/nour';
import { registerRecitersDirectory } from './reciterPortraits';
import { downloadNativeAudioToDevice } from './nourNativeBridge';

const MP3QURAN_BASE = 'https://www.mp3quran.net/api/v3';
const CACHE_NAME = 'nour-offline-audio-v1';

function readTimedCache<T>(key: string, maxAgeMs: number, allowStale = false): T | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { ts: number; data: T };
    if (allowStale || Date.now() - parsed.ts < maxAgeMs) {
      return parsed.data;
    }
    return null;
  } catch {
    return null;
  }
}

function writeTimedCache<T>(key: string, data: T): void {
  try {
    localStorage.setItem(key, JSON.stringify({ ts: Date.now(), data }));
  } catch {
    // ignore quota error
  }
}

export async function fetchReciters(lang: Language): Promise<Reciter[]> {
  const apiLang = lang === 'ar' ? 'ar' : 'eng';
  const cacheKey = `nour_reciters_${apiLang}`;
  const fresh = readTimedCache<Reciter[]>(cacheKey, 86400000);
  if (fresh && fresh.length > 0) {
    registerRecitersDirectory(fresh);
    return fresh;
  }

  try {
    const res = await fetch(`${MP3QURAN_BASE}/reciters?language=${apiLang}`);
    if (!res.ok) throw new Error('Failed to load reciters');
    const json = await res.json();
    const reciters = (json.reciters || []) as Reciter[];
    writeTimedCache(cacheKey, reciters);
    registerRecitersDirectory(reciters);
    return reciters;
  } catch (err) {
    const stale = readTimedCache<Reciter[]>(cacheKey, 86400000, true);
    if (stale && stale.length > 0) {
      registerRecitersDirectory(stale);
      return stale;
    }
    throw err;
  }
}

export async function fetchRadios(lang: Language): Promise<RadioStation[]> {
  const apiLang = lang === 'ar' ? 'ar' : 'eng';
  const cacheKey = `nour_radios_${apiLang}`;
  const fresh = readTimedCache<RadioStation[]>(cacheKey, 86400000);
  if (fresh && fresh.length > 0) return fresh;

  try {
    const res = await fetch(`${MP3QURAN_BASE}/radios?language=${apiLang}`);
    if (!res.ok) throw new Error('Failed to load Quran radio stations');
    const json = await res.json();
    const radios = (json.radios || []) as RadioStation[];
    writeTimedCache(cacheKey, radios);
    return radios;
  } catch (err) {
    const stale = readTimedCache<RadioStation[]>(cacheKey, 86400000, true);
    if (stale && stale.length > 0) return stale;
    throw err;
  }
}

export async function fetchSuwar(lang: Language): Promise<SurahAudioMeta[]> {
  const apiLang = lang === 'ar' ? 'ar' : 'eng';
  const cacheKey = `nour_suwar_${apiLang}`;
  const fresh = readTimedCache<SurahAudioMeta[]>(cacheKey, 86400000 * 7);
  if (fresh && fresh.length > 0) return fresh;

  try {
    const res = await fetch(`${MP3QURAN_BASE}/suwar?language=${apiLang}`);
    if (!res.ok) throw new Error('Failed to load surah audio metadata');
    const json = await res.json();
    const suwar = (json.suwar || []) as SurahAudioMeta[];
    writeTimedCache(cacheKey, suwar);
    return suwar;
  } catch (err) {
    const stale = readTimedCache<SurahAudioMeta[]>(cacheKey, 86400000, true);
    if (stale && stale.length > 0) return stale;
    throw err;
  }
}

export function buildSurahAudioUrl(moshaf: Moshaf, surahNumber: number): string {
  const base = moshaf.server.endsWith('/') ? moshaf.server : `${moshaf.server}/`;
  const padded = String(surahNumber).padStart(3, '0');
  return `${base}${padded}.mp3`;
}

export interface OfflineTrackMeta {
  url: string;
  title: string;
  subtitle: string;
  savedAt: string;
  kind?: 'surah' | 'ayah';
  surahNumber?: number;
  ayahNumber?: number;
  verseKey?: string;
  verseText?: string;
  pageNumber?: number;
  reciterId?: number;
  reciterName?: string;
  sizeBytes?: number;
}

const OFFLINE_META_KEY = 'nour_offline_audio_meta_v1';
export const OFFLINE_UPDATED_EVENT = 'nour_offline_updated';

function emitOfflineUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(OFFLINE_UPDATED_EVENT));
  }
}

export function getOfflineTracksMeta(): OfflineTrackMeta[] {
  try {
    const raw = localStorage.getItem(OFFLINE_META_KEY);
    return raw ? (JSON.parse(raw) as OfflineTrackMeta[]) : [];
  } catch {
    return [];
  }
}

export function getOfflineAudioTotalBytes(): number {
  return getOfflineTracksMeta().reduce((sum, item) => sum + (item.sizeBytes || 0), 0);
}

export type RadioCategory = 'all' | 'quran' | 'haramain' | 'murattal' | 'mujawwad' | 'riwayat';

export function categorizeRadio(station: RadioStation): Exclude<RadioCategory, 'all'> {
  const name = station.name || '';
  if (/الحرم|مكة|المدينة|مسجد النبوي|haram|makkah|madinah/i.test(name)) return 'haramain';
  if (/مجود|تجويد|mujawwad/i.test(name)) return 'mujawwad';
  if (/مرتل|murattal/i.test(name)) return 'murattal';
  if (/ورش|قالون|الدوري|شعبة|السوسي|قنبل|البزي|خلف|رويس|روح|warsh|qaloon|douri/i.test(name)) {
    return 'riwayat';
  }
  return 'quran';
}

export function extractRadioReciterHint(stationName: string): string | null {
  const cleaned = (stationName || '')
    .replace(/^إذاعة\s+(الشيخ|القارئ)?/i, '')
    .replace(/^تلاوات\s+(الشيخ|القارئ)?/i, '')
    .trim();
  if (!cleaned || /عامة|القرآن الكريم|الحرم|مباشر|فتاوى|تفسير|المختصر/i.test(cleaned)) {
    return null;
  }
  return cleaned;
}

export async function saveAudioOffline(
  meta: OfflineTrackMeta,
  onProgress?: (pct: number) => void,
  signal?: AbortSignal
): Promise<void> {
  let measuredBytes = meta.sizeBytes || 0;
  onProgress?.(5);
  if ('caches' in window) {
    const cache = await caches.open(CACHE_NAME);
    const response = await fetch(meta.url, { signal });
    if (!response.ok) throw new Error('Could not download audio file');

    const totalHeader = Number(response.headers.get('content-length') || '0');
    const contentType = response.headers.get('content-type') || 'audio/mpeg';

    if (response.body && typeof response.body.getReader === 'function') {
      const reader = response.body.getReader();
      const chunks: BlobPart[] = [];
      let received = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(new Uint8Array(value));
          received += value.byteLength;
          if (totalHeader > 0) {
            onProgress?.(Math.min(99, Math.max(5, Math.round((received / totalHeader) * 100))));
          } else {
            onProgress?.(Math.min(95, 15 + Math.round((received / (1024 * 1024)) * 12)));
          }
        }
      }

      measuredBytes = received;
      const blob = new Blob(chunks, { type: contentType });
      const cacheResponse = new Response(blob, {
        status: response.status,
        statusText: response.statusText,
        headers: {
          'Content-Type': contentType,
          'Content-Length': String(received),
        },
      });
      await cache.put(meta.url, cacheResponse);
    } else {
      try {
        const cloned = response.clone();
        const buf = await cloned.arrayBuffer();
        measuredBytes = buf.byteLength;
      } catch {
        // ignore byte length read error on opaque responses
      }
      await cache.put(meta.url, response);
    }
  }
  onProgress?.(100);
  const enriched: OfflineTrackMeta = {
    ...meta,
    kind: meta.kind || (meta.verseKey ? 'ayah' : 'surah'),
    sizeBytes: measuredBytes || undefined,
  };
  const existing = getOfflineTracksMeta().filter((item) => item.url !== meta.url);
  localStorage.setItem(OFFLINE_META_KEY, JSON.stringify([enriched, ...existing]));
  emitOfflineUpdated();
}

export async function removeOfflineAudio(url: string): Promise<void> {
  if ('caches' in window) {
    const cache = await caches.open(CACHE_NAME);
    await cache.delete(url);
  }
  const updated = getOfflineTracksMeta().filter((item) => item.url !== url);
  localStorage.setItem(OFFLINE_META_KEY, JSON.stringify(updated));
  emitOfflineUpdated();
}

export async function clearAllOfflineAudio(): Promise<void> {
  if ('caches' in window) {
    try {
      await caches.delete(CACHE_NAME);
    } catch {
      // ignore
    }
  }
  localStorage.setItem(OFFLINE_META_KEY, JSON.stringify([]));
  emitOfflineUpdated();
}

export async function resolveAudioPlaybackUrl(url: string): Promise<string> {
  if ('caches' in window) {
    try {
      const cache = await caches.open(CACHE_NAME);
      const match = await cache.match(url);
      if (match) {
        const blob = await match.blob();
        return URL.createObjectURL(blob);
      }
    } catch {
      // fallback to streaming URL
    }
  }
  return url;
}

export function buildSurahDownloadFileName(
  title: string,
  reciterName?: string,
  surahNumber?: number
): string {
  const cleanTitle = (title || (surahNumber ? `Surah-${surahNumber}` : 'Surah'))
    .replace(/[\\/:*?"<>|\x00-\x1f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const cleanReciter = (reciterName || '')
    .replace(/[\\/:*?"<>|\x00-\x1f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const base = cleanReciter ? `${cleanTitle} - ${cleanReciter}` : cleanTitle;
  const trimmed = base.slice(0, 110).trim() || 'nour-surah';
  return trimmed.toLowerCase().endsWith('.mp3') ? trimmed : `${trimmed}.mp3`;
}

function triggerBrowserFileDownload(blobOrUrl: Blob | string, fileName: string): void {
  const href = typeof blobOrUrl === 'string' ? blobOrUrl : URL.createObjectURL(blobOrUrl);
  const link = document.createElement('a');
  link.href = href;
  link.download = fileName;
  link.rel = 'noopener noreferrer';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  if (typeof blobOrUrl !== 'string') {
    window.setTimeout(() => {
      try {
        URL.revokeObjectURL(href);
      } catch {
        // ignore revoke cleanup error
      }
    }, 60_000);
  }
}

async function readResponseBlobWithProgress(
  response: Response,
  onProgress?: (pct: number) => void
): Promise<Blob> {
  const totalHeader = Number(response.headers.get('content-length') || '0');
  const contentType = response.headers.get('content-type') || 'audio/mpeg';
  if (response.body && typeof response.body.getReader === 'function') {
    const reader = response.body.getReader();
    const chunks: BlobPart[] = [];
    let received = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(new Uint8Array(value));
        received += value.byteLength;
        if (totalHeader > 0) {
          onProgress?.(Math.min(99, Math.max(5, Math.round((received / totalHeader) * 100))));
        } else {
          onProgress?.(Math.min(95, 15 + Math.round((received / (1024 * 1024)) * 12)));
        }
      }
    }
    return new Blob(chunks, { type: contentType.startsWith('audio/') ? contentType : 'audio/mpeg' });
  }
  return await response.blob();
}

export async function downloadSurahToDevice(options: {
  url: string;
  title: string;
  reciterName?: string;
  surahNumber?: number;
  onProgress?: (pct: number) => void;
  signal?: AbortSignal;
}): Promise<{ mode: 'native' | 'web'; fileName: string; folder?: string }> {
  const { url, title, reciterName, surahNumber, onProgress, signal } = options;
  const fileName = buildSurahDownloadFileName(title, reciterName, surahNumber);

  // Native Android APK: enqueue directly into Android DownloadManager (saves to Downloads/Nour/)
  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
    onProgress?.(25);
    const nativeRes = await downloadNativeAudioToDevice({
      url,
      fileName,
      title,
      subtitle: reciterName || 'نور — القرآن الكريم',
    });
    if (nativeRes.queued) {
      onProgress?.(100);
      return {
        mode: 'native',
        fileName: nativeRes.fileName || fileName,
        folder: nativeRes.folder || 'Downloads/Nour',
      };
    }
  }

  // Instant export if Surah is already saved in app's offline Cache Storage
  onProgress?.(5);
  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(url);
      if (cached) {
        const cachedBlob = await cached.blob();
        if (cachedBlob.size > 0) {
          triggerBrowserFileDownload(cachedBlob, fileName);
          onProgress?.(100);
          return { mode: 'web', fileName };
        }
      }
    } catch {
      // continue to network fetch
    }
  }

  // Web direct fetch with progress -> triggers browser Save/Downloads
  try {
    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error('Direct download failed');
    const blob = await readResponseBlobWithProgress(res, onProgress);
    triggerBrowserFileDownload(blob, fileName);
    onProgress?.(100);
    return { mode: 'web', fileName };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    // CORS fallback via same-origin server proxy (works on web deployment)
    if (!Capacitor.isNativePlatform()) {
      const proxyUrl = `/api/download-audio?url=${encodeURIComponent(url)}&filename=${encodeURIComponent(fileName)}`;
      const proxyRes = await fetch(proxyUrl, { signal });
      if (!proxyRes.ok) throw new Error('Could not download audio file');
      const blob = await readResponseBlobWithProgress(proxyRes, onProgress);
      triggerBrowserFileDownload(blob, fileName);
      onProgress?.(100);
      return { mode: 'web', fileName };
    }
    throw err;
  }
}
