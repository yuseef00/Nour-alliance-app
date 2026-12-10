import { stripArabicDiacritics } from './quranApi';

export type PortraitStyle = 'haramain' | 'azhar' | 'gulf' | 'classical';

const PORTRAIT_ASSETS: Record<PortraitStyle, string> = {
  haramain: '/src/assets/images/qari_portrait_haramain_1795681428036.jpg',
  azhar: '/src/assets/images/qari_portrait_azhar_1795681428950.jpg',
  gulf: '/src/assets/images/qari_portrait_gulf_1795681429242.jpg',
  classical: '/src/assets/images/qari_portrait_classical_1795681429065.jpg',
};

const AZHAR_KEYWORDS = [
  'الحصري',
  'المنشاوي',
  'عبدالباسط',
  'عبد الباسط',
  'الطبلاوي',
  'البنا',
  'اسماعيل',
  'شعيشع',
  'غلوش',
  'نعينع',
  'الشحات',
  'حجاج',
  'جبر',
  'جليل',
  'البهتيمي',
  'husary',
  'minshawi',
  'basit',
  'tablawi',
  'banna',
];

const HARAMAIN_KEYWORDS = [
  'السديس',
  'الشريم',
  'المعيقلي',
  'الحذيفي',
  'الجهني',
  'بليلة',
  'الدوسري',
  'القطامي',
  'الغامدي',
  'المحيسني',
  'المغامسي',
  'بصفر',
  'ايوب',
  'الأحمد',
  'المطرود',
  'sudais',
  'shuraim',
  'shuraym',
  'muaiqly',
  'dosari',
  'hudhaify',
  'ghamdi',
  'qatami',
  'ayyub',
];

const GULF_KEYWORDS = [
  'العفاسي',
  'العجمي',
  'البراك',
  'العتيبي',
  'الخشتي',
  'الشاطري',
  'الرفاعي',
  'الزهراني',
  'الحمد',
  'لحيدان',
  'alafasy',
  'ajmi',
  'shatri',
  'rifai',
  'luhaidan',
];

const ALL_STYLES: PortraitStyle[] = ['haramain', 'azhar', 'gulf', 'classical'];

export function getReciterPortraitStyle(reciterName: string, reciterId?: number): PortraitStyle {
  const norm = stripArabicDiacritics(reciterName || '').toLowerCase();
  if (AZHAR_KEYWORDS.some((kw) => norm.includes(stripArabicDiacritics(kw).toLowerCase()))) {
    return 'azhar';
  }
  if (HARAMAIN_KEYWORDS.some((kw) => norm.includes(stripArabicDiacritics(kw).toLowerCase()))) {
    return 'haramain';
  }
  if (GULF_KEYWORDS.some((kw) => norm.includes(stripArabicDiacritics(kw).toLowerCase()))) {
    return 'gulf';
  }
  if (typeof reciterId === 'number' && reciterId > 0) {
    return ALL_STYLES[reciterId % ALL_STYLES.length];
  }
  let hash = 0;
  for (let i = 0; i < norm.length; i++) {
    hash = (hash * 31 + norm.charCodeAt(i)) >>> 0;
  }
  return ALL_STYLES[hash % ALL_STYLES.length];
}

export const RECITER_PORTRAITS_UPDATED_EVENT = 'nour:reciter-portraits-updated';
const CUSTOM_PORTRAITS_STORAGE_KEY = 'nour_custom_reciter_portraits_v1';
const RECITER_NAME_ID_MAP_KEY = 'nour_reciter_name_id_map_v1';

export function normalizeReciterLookupName(name: string): string {
  return stripArabicDiacritics(name || '')
    .toLowerCase()
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[ـ.,·|()\-_/]/g, ' ')
    .replace(/\b(الشيخ|القارئ|الدكتور|د|sheikh|shaykh|qari|imam)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

let customPortraitsMap: Record<number, string> = (() => {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(CUSTOM_PORTRAITS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, string>;
    const clean: Record<number, string> = {};
    Object.entries(parsed).forEach(([k, v]) => {
      const id = Number(k);
      if (Number.isInteger(id) && id >= 1 && typeof v === 'string' && v.length >= 8) {
        clean[id] = v;
      }
    });
    return clean;
  } catch {
    return {};
  }
})();

let reciterNameToIdMap: Record<string, number> = (() => {
  if (typeof window === 'undefined') return {};
  const map: Record<string, number> = {};
  try {
    const raw = localStorage.getItem(RECITER_NAME_ID_MAP_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, number>;
      Object.entries(parsed).forEach(([k, v]) => {
        if (k && Number.isInteger(v) && v >= 1) {
          map[k] = v;
        }
      });
    }
    // Seed from any cached MP3Quran reciter lists already on disk
    for (const cacheKey of ['nour_reciters_ar', 'nour_reciters_eng']) {
      const cachedRaw = localStorage.getItem(cacheKey);
      if (!cachedRaw) continue;
      const parsed = JSON.parse(cachedRaw) as { data?: Array<{ id?: number; name?: string }> };
      parsed?.data?.forEach((rec) => {
        if (typeof rec?.id === 'number' && rec.id >= 1 && rec.name) {
          const norm = normalizeReciterLookupName(rec.name);
          if (norm) map[norm] = rec.id;
        }
      });
    }
  } catch {
    // ignore cache parse errors
  }
  return map;
})();

function notifyReciterPortraitsUpdated(): void {
  if (typeof window === 'undefined') return;
  const emit = () => window.dispatchEvent(new CustomEvent(RECITER_PORTRAITS_UPDATED_EVENT));
  if (typeof queueMicrotask === 'function') {
    queueMicrotask(emit);
  } else {
    window.setTimeout(emit, 0);
  }
}

export function registerRecitersDirectory(reciters: Array<{ id: number; name: string }>): void {
  if (!Array.isArray(reciters) || reciters.length === 0) return;
  let changed = false;
  for (const rec of reciters) {
    if (!Number.isInteger(rec.id) || rec.id < 1 || !rec.name) continue;
    const norm = normalizeReciterLookupName(rec.name);
    if (norm && reciterNameToIdMap[norm] !== rec.id) {
      reciterNameToIdMap[norm] = rec.id;
      changed = true;
    }
  }
  if (changed && typeof window !== 'undefined') {
    try {
      localStorage.setItem(RECITER_NAME_ID_MAP_KEY, JSON.stringify(reciterNameToIdMap));
    } catch {
      // ignore storage quota errors
    }
    notifyReciterPortraitsUpdated();
  }
}

export function resolveReciterIdByName(reciterName?: string): number | undefined {
  const norm = normalizeReciterLookupName(reciterName || '');
  if (!norm || norm.length < 3) return undefined;

  if (reciterNameToIdMap[norm]) {
    return reciterNameToIdMap[norm];
  }

  const tokens = norm.split(' ').filter((tok) => tok.length >= 3);
  if (tokens.length === 0) return undefined;

  let bestCustomId: number | undefined;
  let bestCustomScore = 0;
  let bestDirId: number | undefined;
  let bestDirScore = 0;

  for (const [entryName, entryId] of Object.entries(reciterNameToIdMap)) {
    const hasCustom = Boolean(customPortraitsMap[entryId]);
    let score = 0;
    if (entryName.includes(norm) || norm.includes(entryName)) {
      score = 100;
    } else {
      const entryTokens = entryName.split(' ');
      const overlap = tokens.filter((tok) =>
        entryTokens.some((et) => et === tok || et.includes(tok) || tok.includes(et))
      ).length;
      if (overlap >= Math.min(2, tokens.length)) {
        score = overlap * 20;
      }
    }
    if (score > 0) {
      if (hasCustom && score > bestCustomScore) {
        bestCustomScore = score;
        bestCustomId = entryId;
      }
      if (score > bestDirScore) {
        bestDirScore = score;
        bestDirId = entryId;
      }
    }
  }

  return bestCustomId || bestDirId;
}

export function setCustomReciterPortraitsMap(nextMap: Record<number, string>): void {
  customPortraitsMap = { ...nextMap };
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(CUSTOM_PORTRAITS_STORAGE_KEY, JSON.stringify(customPortraitsMap));
    } catch {
      // Ignore storage quota errors cleanly
    }
    notifyReciterPortraitsUpdated();
  }
}

export function getCustomReciterPortraitsMap(): Record<number, string> {
  return customPortraitsMap;
}

export function getCustomReciterPortraitUrl(reciterId?: number, reciterName?: string): string | null {
  if (typeof reciterId === 'number' && Number.isInteger(reciterId) && customPortraitsMap[reciterId]) {
    return customPortraitsMap[reciterId];
  }
  if (reciterName) {
    const resolvedId = resolveReciterIdByName(reciterName);
    if (resolvedId && customPortraitsMap[resolvedId]) {
      return customPortraitsMap[resolvedId];
    }
  }
  return null;
}

export function getReciterPortraitUrl(reciterName: string, reciterId?: number): string {
  const custom = getCustomReciterPortraitUrl(reciterId, reciterName);
  if (custom) return custom;
  const resolvedId = reciterId || resolveReciterIdByName(reciterName);
  const style = getReciterPortraitStyle(reciterName, resolvedId);
  return PORTRAIT_ASSETS[style];
}

export function getReciterInitials(reciterName: string): string {
  const cleaned = (reciterName || '').replace(/^(الشيخ|القارئ|sheikh)\s+/i, '').trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'ق';
  if (parts.length === 1) return parts[0].slice(0, 2);
  return `${parts[0].charAt(0)}${parts[1].charAt(0)}`;
}
