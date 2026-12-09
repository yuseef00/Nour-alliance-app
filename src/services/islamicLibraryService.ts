import {
  IslamicLibraryBundle,
  RifqAdhkarCategory,
  RifqAdhkarItem,
  RifqAdhkarLangCode,
  RifqHadithItem,
  RifqNameOfAllah,
  RifqWhyEntry,
  RifqWorshipData,
} from '../types/nour';
import { idbGet, idbSet } from './offlineDb';

const RIFQ_API_BASE = 'https://api.rifqapp.online/v1';
const BUNDLE_URL = '/data/islamic-library.json';
const IDB_BUNDLE_KEY = 'islamic_library_bundle_v1';
const IDB_LAST_SYNC_KEY = 'islamic_library_last_sync_v1';
const IDB_ADHKAR_LANG_PREFIX = 'islamic_adhkar_lang_v1_';
const AUTO_REFRESH_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000; // Refresh from live API at most once every 7 days

export const ISLAMIC_LIBRARY_UPDATED_EVENT = 'nour-islamic-library-updated';

export const ADHKAR_LANGUAGE_OPTIONS: { code: RifqAdhkarLangCode; labelAr: string; labelEn: string }[] = [
  { code: 'ar', labelAr: 'العربية', labelEn: 'Arabic' },
  { code: 'en', labelAr: 'English', labelEn: 'English' },
  { code: 'fr', labelAr: 'Français', labelEn: 'French' },
  { code: 'tr', labelAr: 'Türkçe', labelEn: 'Turkish' },
  { code: 'ur', labelAr: 'اردو', labelEn: 'Urdu' },
  { code: 'id', labelAr: 'Bahasa Indonesia', labelEn: 'Indonesian' },
  { code: 'ms', labelAr: 'Bahasa Melayu', labelEn: 'Malay' },
  { code: 'de', labelAr: 'Deutsch', labelEn: 'German' },
  { code: 'bn', labelAr: 'বাংলা', labelEn: 'Bengali' },
];

export const HADITH_CATEGORY_LABELS: Record<string, { ar: string; en: string }> = {
  hadith_intention: { ar: 'النية والإخلاص', en: 'Intention' },
  hadith_faith: { ar: 'الإيمان والعقيدة', en: 'Faith' },
  hadith_character: { ar: 'حسن الخلق', en: 'Character' },
  hadith_piety: { ar: 'التقوى والورع', en: 'Piety' },
  hadith_truth: { ar: 'الصدق والأمانة', en: 'Truthfulness' },
  hadith_mercy: { ar: 'الرحمة والرفق', en: 'Mercy' },
  hadith_knowledge: { ar: 'طلب العلم', en: 'Knowledge' },
  hadith_patience: { ar: 'الصبر والاحتساب', en: 'Patience' },
  hadith_remembrance: { ar: 'الذكر والدعاء', en: 'Remembrance' },
  hadith_brotherhood: { ar: 'الأخوة وحقوق المسلم', en: 'Brotherhood' },
};

let memoryBundle: IslamicLibraryBundle | null = null;
let loadPromise: Promise<IslamicLibraryBundle> | null = null;
let warmInFlight: Promise<void> | null = null;
const adhkarLangMemory = new Map<RifqAdhkarLangCode, RifqAdhkarItem[]>();

const EMPTY_WORSHIP: RifqWorshipData = {
  prayerSteps: [],
  wuduSteps: [],
  wuduFaqs: [],
  wuduMistakes: [],
  wuduQuizzes: [],
  wuduRulings: [],
};

const EMPTY_BUNDLE: IslamicLibraryBundle = {
  version: 1,
  syncedAt: '',
  source: RIFQ_API_BASE,
  adhkarCategories: [],
  adhkarAr: [],
  adhkarEn: [],
  hadiths: [],
  namesOfAllah: [],
  whyEntries: [],
  worshipGuides: EMPTY_WORSHIP,
};

function notifyLibraryUpdated(bundle: IslamicLibraryBundle): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<IslamicLibraryBundle>(ISLAMIC_LIBRARY_UPDATED_EVENT, { detail: bundle }));
}

function isValidBundle(candidate: unknown): candidate is IslamicLibraryBundle {
  if (!candidate || typeof candidate !== 'object') return false;
  const b = candidate as Partial<IslamicLibraryBundle>;
  return (
    Array.isArray(b.adhkarCategories) &&
    b.adhkarCategories.length > 0 &&
    Array.isArray(b.namesOfAllah) &&
    b.namesOfAllah.length > 0 &&
    Array.isArray(b.hadiths) &&
    b.hadiths.length > 0
  );
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 12000): Promise<T> {
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as T;
  } finally {
    window.clearTimeout(timer);
  }
}

async function loadBundledSnapshot(): Promise<IslamicLibraryBundle | null> {
  try {
    const data = await fetchJsonWithTimeout<IslamicLibraryBundle>(BUNDLE_URL, 15000);
    return isValidBundle(data) ? data : null;
  } catch {
    return null;
  }
}

async function fetchLiveBundleFromRifq(): Promise<IslamicLibraryBundle | null> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
  try {
    const [catsRes, adhArRes, adhEnRes, hadRes, namesRes, whyRes, worshipRes] = await Promise.all([
      fetchJsonWithTimeout<{ data?: RifqAdhkarCategory[] }>(`${RIFQ_API_BASE}/adhkar/categories`),
      fetchJsonWithTimeout<{ data?: RifqAdhkarItem[] }>(`${RIFQ_API_BASE}/adhkar?lang=ar`),
      fetchJsonWithTimeout<{ data?: RifqAdhkarItem[] }>(`${RIFQ_API_BASE}/adhkar?lang=en`),
      fetchJsonWithTimeout<{ data?: RifqHadithItem[] }>(`${RIFQ_API_BASE}/hadith?page=1&limit=100`),
      fetchJsonWithTimeout<{ data?: RifqNameOfAllah[] }>(`${RIFQ_API_BASE}/names`),
      fetchJsonWithTimeout<{ data?: RifqWhyEntry[] }>(`${RIFQ_API_BASE}/why?page=1&limit=100`),
      fetchJsonWithTimeout<{ data?: RifqWorshipData }>(`${RIFQ_API_BASE}/worship`),
    ]);

    const next: IslamicLibraryBundle = {
      version: 1,
      syncedAt: new Date().toISOString(),
      source: RIFQ_API_BASE,
      adhkarCategories: catsRes.data || [],
      adhkarAr: adhArRes.data || [],
      adhkarEn: adhEnRes.data || [],
      hadiths: hadRes.data || [],
      namesOfAllah: namesRes.data || [],
      whyEntries: whyRes.data || [],
      worshipGuides: worshipRes.data || EMPTY_WORSHIP,
    };

    return isValidBundle(next) ? next : null;
  } catch {
    return null;
  }
}

async function persistBundleToIdb(bundle: IslamicLibraryBundle, markSyncedNow: boolean): Promise<void> {
  memoryBundle = bundle;
  if (bundle.adhkarAr.length > 0) adhkarLangMemory.set('ar', bundle.adhkarAr);
  if (bundle.adhkarEn.length > 0) adhkarLangMemory.set('en', bundle.adhkarEn);

  await idbSet(IDB_BUNDLE_KEY, bundle);
  if (bundle.adhkarAr.length > 0) await idbSet(`${IDB_ADHKAR_LANG_PREFIX}ar`, bundle.adhkarAr);
  if (bundle.adhkarEn.length > 0) await idbSet(`${IDB_ADHKAR_LANG_PREFIX}en`, bundle.adhkarEn);
  if (markSyncedNow) {
    await idbSet(IDB_LAST_SYNC_KEY, Date.now());
  }
  notifyLibraryUpdated(bundle);
}

/**
 * Loads the Islamic library immediately from memory or IndexedDB,
 * falling back to the bundled local snapshot (/data/islamic-library.json)
 * and saving it automatically into IndexedDB for instant offline use.
 */
export async function loadIslamicLibrary(): Promise<IslamicLibraryBundle> {
  if (memoryBundle && isValidBundle(memoryBundle)) return memoryBundle;
  if (loadPromise) return loadPromise;

  loadPromise = (async () => {
    const fromIdb = await idbGet<IslamicLibraryBundle>(IDB_BUNDLE_KEY);
    if (isValidBundle(fromIdb)) {
      memoryBundle = fromIdb;
      if (fromIdb.adhkarAr.length > 0) adhkarLangMemory.set('ar', fromIdb.adhkarAr);
      if (fromIdb.adhkarEn.length > 0) adhkarLangMemory.set('en', fromIdb.adhkarEn);
      return fromIdb;
    }

    const fromSnapshot = await loadBundledSnapshot();
    if (fromSnapshot) {
      await persistBundleToIdb(fromSnapshot, false);
      return fromSnapshot;
    }

    const fromLive = await fetchLiveBundleFromRifq();
    if (fromLive) {
      await persistBundleToIdb(fromLive, true);
      return fromLive;
    }

    return EMPTY_BUNDLE;
  })().finally(() => {
    loadPromise = null;
  });

  return loadPromise;
}

/**
 * Runs automatically when the app opens:
 * 1) Ensures IndexedDB has the entire library saved right away (offline-first).
 * 2) If online and never live-synced or older than 7 days, silently updates IndexedDB from api.rifqapp.online/v1.
 */
export function warmIslamicLibraryOnLaunch(): Promise<void> {
  if (warmInFlight) return warmInFlight;

  warmInFlight = (async () => {
    try {
      await loadIslamicLibrary();
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

      const lastSyncMs = (await idbGet<number>(IDB_LAST_SYNC_KEY)) || 0;
      const isStale = !lastSyncMs || Date.now() - lastSyncMs > AUTO_REFRESH_INTERVAL_MS;
      if (!isStale) return;

      const live = await fetchLiveBundleFromRifq();
      if (live) {
        await persistBundleToIdb(live, true);
      }
    } catch {
      // Offline / network errors are safely ignored since bundled snapshot is already persisted
    }
  })().finally(() => {
    warmInFlight = null;
  });

  return warmInFlight;
}

/**
 * Forces a fresh sync from https://api.rifqapp.online/v1 and saves it to IndexedDB.
 */
export async function refreshIslamicLibraryFromApi(): Promise<{ ok: boolean; bundle: IslamicLibraryBundle }> {
  const live = await fetchLiveBundleFromRifq();
  if (live) {
    await persistBundleToIdb(live, true);
    return { ok: true, bundle: live };
  }
  const current = await loadIslamicLibrary();
  return { ok: false, bundle: current };
}

/**
 * Returns Adhkar items in any of the 9 supported Rifq languages,
 * checking memory -> IndexedDB -> live API (and caching to IndexedDB).
 */
export async function getAdhkarItemsByLang(langCode: RifqAdhkarLangCode): Promise<RifqAdhkarItem[]> {
  const mem = adhkarLangMemory.get(langCode);
  if (mem && mem.length > 0) return mem;

  const fromIdb = await idbGet<RifqAdhkarItem[]>(`${IDB_ADHKAR_LANG_PREFIX}${langCode}`);
  if (Array.isArray(fromIdb) && fromIdb.length > 0) {
    adhkarLangMemory.set(langCode, fromIdb);
    return fromIdb;
  }

  const bundle = await loadIslamicLibrary();
  if (langCode === 'ar' && bundle.adhkarAr.length > 0) return bundle.adhkarAr;
  if (langCode === 'en' && bundle.adhkarEn.length > 0) return bundle.adhkarEn;

  try {
    const res = await fetchJsonWithTimeout<{ data?: RifqAdhkarItem[] }>(
      `${RIFQ_API_BASE}/adhkar?lang=${encodeURIComponent(langCode)}`
    );
    const items = Array.isArray(res.data) ? res.data : [];
    if (items.length > 0) {
      adhkarLangMemory.set(langCode, items);
      await idbSet(`${IDB_ADHKAR_LANG_PREFIX}${langCode}`, items);
      return items;
    }
  } catch {
    // Fallback to Arabic/English offline copy
  }

  return langCode === 'ar' ? bundle.adhkarAr : bundle.adhkarEn;
}

export async function getIslamicLibraryLastSync(): Promise<number> {
  return (await idbGet<number>(IDB_LAST_SYNC_KEY)) || 0;
}
