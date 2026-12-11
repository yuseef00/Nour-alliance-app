import dns from 'node:dns/promises';
import net from 'node:net';

export interface ServerFirebaseConfig {
  projectId: string;
  apiKey: string;
  firestoreDatabaseId: string;
}

export interface VerifiedAdminCaller {
  uid: string;
  email: string;
  emailVerified: boolean;
  isRootAdmin: boolean;
}

export interface ReciterSearchInputItem {
  id: number;
  nameAr: string;
  nameEn?: string;
  customQuery?: string;
}

export type ServerCandidateSource =
  | 'claude'
  | 'cloudflare'
  | 'google'
  | 'assabile'
  | 'wikidata'
  | 'arwiki'
  | 'enwiki'
  | 'commons';

export interface ServerReciterCandidate {
  url: string;
  title: string;
  description: string;
  source: ServerCandidateSource;
  score: number;
  sourcePageUrl?: string;
}

export interface ServerReciterSearchResult {
  reciterId: number;
  candidates: ServerReciterCandidate[];
}

export interface BatchSearchExecutionResult {
  googleConfigured: boolean;
  claudeConfigured: boolean;
  cloudflareConfigured: boolean;
  aiWebSearchConfigured: boolean;
  activeEngine: 'claude' | 'cloudflare' | 'google' | 'directory';
  googleErrorCode?: 'auth' | 'quota' | 'upstream';
  results: ServerReciterSearchResult[];
  warning?: string;
}

const ROOT_ADMIN_EMAIL = 'ywsfkrt300@gmail.com';
const FETCH_USER_AGENT = 'Mozilla/5.0 (compatible; NourQuranAdminBot/1.0; +https://nouralqran.vercel.app)';
const MAX_HTML_BYTES = 260 * 1024;
const MAX_REDIRECT_HOPS = 5;

const BLOCKED_PAGE_DOMAINS = [
  'shutterstock.com',
  'gettyimages.com',
  'gettyimages.ae',
  'istockphoto.com',
  'alamy.com',
  'dreamstime.com',
  '123rf.com',
  'depositphotos.com',
  'vectorstock.com',
  'freepik.com',
  'pinterest.com',
  'pinterest.at',
  'tiktok.com',
  'fbsbx.com',
  'lookaside.fbsbx.com',
  'lookaside.instagram.com',
  'gstatic.com',
  'googleapis.com',
];

const HIGH_TRUST_QURAN_DOMAINS = [
  'assabile.com',
  'tvquran.com',
  'mp3quran.net',
  'islamweb.net',
  'mawdoo3.com',
  'wikipedia.org',
  'wikimedia.org',
  'wikidata.org',
  'youtube.com',
  'yt3.googleusercontent.com',
  'yt3.ggpht.com',
  'soundcloud.com',
  'i1.sndcdn.com',
  'archive.org',
  'alquran.cloud',
  'quran.com',
  'almrsal.com',
  'aljazeera.net',
  'alarabiya.net',
  'youm7.com',
  'elbalad.news',
  'sabq.org',
  'okaz.com.sa',
  'al-madina.com',
];

const REJECTED_IMAGE_PATTERNS = [
  /\.svg(?:\?|$)/i,
  /\.ico(?:\?|$)/i,
  /\.gif(?:\?|$)/i,
  /favicon/i,
  /sprite/i,
  /flag_of/i,
  /%d8%b9%d9%84%d9%85_/i,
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
  /islamweb[_-]?logo/i,
  /mawdoo3[_-]?logo/i,
  /assabile[_-]?logo/i,
  /tvquran[_-]?logo/i,
  /youtube_social/i,
  /1x1\./i,
];

const QURAN_PERSON_KEYWORDS = [
  'قارئ',
  'مقرئ',
  'قرآن',
  'القرآن',
  'تلاوة',
  'تلاوات',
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
  'حفص',
  'ورش',
  'quran',
  'qari',
  'reciter',
  'recitation',
  'imam',
  'sheikh',
  'shaykh',
  'surah',
  'tilawat',
  'assabile',
  'tvquran',
  'mp3quran',
];

const NEGATIVE_PERSON_KEYWORDS = [
  'لاعب كرة',
  'كرة قدم',
  'نادي',
  'مسلسل',
  'فيلم',
  'مطرب',
  'مغني',
  'ممثل',
  'سياسي',
  'قبيلة',
  'محافظة',
  'footballer',
  'soccer',
  'basketball',
  'actor',
  'actress',
  'singer',
  'politician',
  'album',
  'province',
];

function resolveAnthropicApiKey(): string {
  return (
    (process.env.ANTHROPIC_API_KEY || '').trim() ||
    (process.env.CLAUDE_API_KEY || '').trim()
  );
}

export function isClaudeSearchConfigured(): boolean {
  return Boolean(resolveAnthropicApiKey());
}

const DEFAULT_CF_SEARCH_MODEL = '@cf/google/gemma-4-26b-a4b-it';
const FALLBACK_CF_SEARCH_MODEL = '@cf/meta/llama-3.1-8b-instruct';
const CF_ACCOUNT_ID_REGEX = /^[a-f0-9]{32}$/i;
const CF_MODEL_REGEX = /^(?:@cf|@hf)\/[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+$/;

interface CloudflareWorkersConfig {
  accountId: string;
  apiToken: string;
  modelId: string;
}

function resolveCloudflareConfig(): CloudflareWorkersConfig | null {
  const accountId = (process.env.CLOUDFLARE_ACCOUNT_ID || '').trim();
  const apiToken = (process.env.CLOUDFLARE_API_TOKEN || '').trim();
  if (!accountId || !apiToken || !CF_ACCOUNT_ID_REGEX.test(accountId)) {
    return null;
  }
  const rawModel = (process.env.CLOUDFLARE_AI_MODEL || DEFAULT_CF_SEARCH_MODEL).trim();
  const modelId = CF_MODEL_REGEX.test(rawModel) ? rawModel : DEFAULT_CF_SEARCH_MODEL;
  return { accountId, apiToken, modelId };
}

export function isCloudflareSearchConfigured(): boolean {
  return Boolean(resolveCloudflareConfig());
}

function stripArabicDiacritics(input: string): string {
  return (input || '')
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
    .replace(/\u0640/g, '');
}

function normalizeMatchText(raw: string): string {
  return stripArabicDiacritics(raw || '')
    .toLowerCase()
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(
      /عبد(?=(?:الله|الرحمن|الباسط|العزيز|المحسن|الولي|الرشيد|الباري|المجيد|الحميد|القادر|الكريم|الجليل|الحليم|الهادي|الغني|الصمد|المطلب|السلام|الرزاق|الفتاح|الودود|الغفار|التواب|السميع|البصير|اللطيف|الشكور|المجيب))/g,
      'عبد '
    )
    .replace(/['"`’.,·()\-_/[\]:|]/g, ' ')
    .replace(/\b(الشيخ|القارئ|المقرئ|الدكتور|بن|ابن|ابو|أبو|sheikh|shaykh|qari|bin|al|el|abd|abdul)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanQueryText(raw: string): string {
  return (raw || '')
    .replace(/[\x00-\x1F\x7F]/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[-–—|]/g, ' ')
    .replace(/\b(الشيخ|القارئ|د\.)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 140);
}

function tokenizeClean(raw: string): string[] {
  return normalizeMatchText(raw)
    .split(' ')
    .filter((tok) => tok.length >= 2);
}

function normalizeTokenComparison(tok: string): string {
  if (tok.length >= 5 && tok.startsWith('ال')) {
    return tok.slice(2);
  }
  return tok;
}

function tokensOverlap(a: string, b: string): boolean {
  if (a === b) return true;
  const na = normalizeTokenComparison(a);
  const nb = normalizeTokenComparison(b);
  if (na === nb) return true;
  if (na.length >= 4 && (nb.includes(na) || na.includes(nb))) return true;
  return false;
}

function isPrivateOrBlockedIp(ip: string): boolean {
  const clean = ip.split('%')[0].toLowerCase();
  if (!clean) return true;
  if (clean === '::1' || clean === '::' || clean.startsWith('fe80:') || clean.startsWith('fc') || clean.startsWith('fd')) {
    return true;
  }
  if (clean.startsWith('::ffff:')) {
    return isPrivateOrBlockedIp(clean.slice(7));
  }
  const v4 = clean.split('.').map((part) => Number(part));
  if (v4.length !== 4 || v4.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return net.isIP(clean) === 0;
  }
  const [a, b] = v4;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}

const safeHostCache = new Map<string, { safe: boolean; expiresAt: number }>();

async function assertSafeExternalHttpsUrl(rawUrl: string): Promise<URL | null> {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (trimmed.length > 1500) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:') return null;
  if (parsed.username || parsed.password) return null;
  if (parsed.port && parsed.port !== '443') return null;

  const host = parsed.hostname.toLowerCase().replace(/\.+$/, '');
  if (!host || host.includes(':') || host.length > 253) return null;
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localdomain') ||
    net.isIP(host) !== 0 ||
    /^(?:\d+|0x[0-9a-f]+)$/i.test(host)
  ) {
    return null;
  }

  if (BLOCKED_PAGE_DOMAINS.some((d) => host === d || host.endsWith(`.${d}`))) {
    return null;
  }

  const now = Date.now();
  const cached = safeHostCache.get(host);
  if (cached && now < cached.expiresAt) {
    return cached.safe ? parsed : null;
  }

  try {
    const records = await dns.lookup(host, { all: true, verbatim: true });
    if (!records || records.length === 0) {
      safeHostCache.set(host, { safe: false, expiresAt: now + 60_000 });
      return null;
    }
    const allSafe = records.every((rec) => !isPrivateOrBlockedIp(rec.address));
    safeHostCache.set(host, { safe: allSafe, expiresAt: now + 5 * 60_000 });
    return allSafe ? parsed : null;
  } catch {
    safeHostCache.set(host, { safe: false, expiresAt: now + 30_000 });
    return null;
  }
}

async function safeExternalFetch(
  rawUrl: string,
  options: {
    method?: 'GET' | 'HEAD';
    headers?: Record<string, string>;
    timeoutMs?: number;
  } = {}
): Promise<{ response: Response; finalUrl: string } | null> {
  const timeoutMs = options.timeoutMs ?? 4000;
  let currentUrl = rawUrl;

  for (let hop = 0; hop <= MAX_REDIRECT_HOPS; hop++) {
    const safeUrl = await assertSafeExternalHttpsUrl(currentUrl);
    if (!safeUrl) return null;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await fetch(safeUrl.toString(), {
        method: options.method || 'GET',
        headers: {
          'User-Agent': FETCH_USER_AGENT,
          ...(options.headers || {}),
        },
        redirect: 'manual',
        signal: controller.signal,
      });

      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get('location');
        await res.body?.cancel().catch(() => {});
        if (!loc) return null;
        try {
          currentUrl = new URL(loc, safeUrl).toString();
        } catch {
          return null;
        }
        continue;
      }

      return { response: res, finalUrl: safeUrl.toString() };
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  return null;
}

async function readBoundedText(res: Response, maxBytes = MAX_HTML_BYTES): Promise<string> {
  if (!res.body) return '';
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        chunks.push(value);
        if (total >= maxBytes) {
          await reader.cancel().catch(() => {});
          break;
        }
      }
    }
  } catch {
    // Return partial buffer on aborted stream
  }
  return Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf-8');
}

function isAcceptableCandidateUrl(rawUrl: string): boolean {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed.startsWith('https://') || trimmed.length > 1200) return false;
  if (REJECTED_IMAGE_PATTERNS.some((re) => re.test(trimmed))) return false;
  try {
    const u = new URL(trimmed);
    const host = u.hostname.toLowerCase();
    if (BLOCKED_PAGE_DOMAINS.some((d) => host === d || host.endsWith(`.${d}`))) return false;
  } catch {
    return false;
  }
  return true;
}

function decodeHtmlEntities(raw: string): string {
  return (raw || '')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_m, d) => {
      const code = Number(d);
      return Number.isFinite(code) && code > 0 && code < 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .trim();
}

function parseAttrMap(tag: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRegex = /([a-zA-Z0-9_:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
  let match: RegExpExecArray | null;
  while ((match = attrRegex.exec(tag)) !== null) {
    const key = match[1].toLowerCase();
    const val = decodeHtmlEntities(match[2] ?? match[3] ?? match[4] ?? '');
    attrs[key] = val;
  }
  return attrs;
}

function resolveImageUrl(rawSrc: string, pageUrl: string): string {
  const decoded = decodeHtmlEntities(rawSrc).replace(/^http:\/\//i, 'https://');
  if (!decoded || decoded.startsWith('data:') || decoded.startsWith('blob:')) return '';
  try {
    const abs = new URL(decoded, pageUrl);
    if (abs.protocol === 'http:') abs.protocol = 'https:';
    if (abs.protocol !== 'https:') return '';
    return abs.toString();
  } catch {
    return '';
  }
}

interface ExtractedPageImages {
  title: string;
  description: string;
  imageCandidates: Array<{ url: string; hint: string; boost: number }>;
}

function extractImagesFromHtml(html: string, pageUrl: string): ExtractedPageImages {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = decodeHtmlEntities((titleMatch?.[1] || '').replace(/\s+/g, ' ').trim());

  let description = '';
  const imageCandidates: Array<{ url: string; hint: string; boost: number }> = [];
  const seen = new Set<string>();

  const pushCandidate = (rawSrc: string, hint: string, boost: number) => {
    const resolved = resolveImageUrl(rawSrc, pageUrl);
    if (!resolved || seen.has(resolved) || !isAcceptableCandidateUrl(resolved)) return;
    seen.add(resolved);
    imageCandidates.push({ url: resolved, hint, boost });
  };

  // 1. Meta tags (og:image, twitter:image, description, og:title)
  let ogTitle = '';
  const metaMatches = html.match(/<meta\b[^>]*>/gi) || [];
  for (const tag of metaMatches) {
    const attrs = parseAttrMap(tag);
    const key = (attrs.property || attrs.name || attrs.itemprop || '').toLowerCase();
    const content = attrs.content || '';
    if (!content) continue;
    if (key === 'og:title' && !ogTitle) ogTitle = content;
    if ((key === 'description' || key === 'og:description') && !description) {
      description = content.slice(0, 240);
    }
    if (key === 'og:image:secure_url' || key === 'og:image' || key === 'og:image:url') {
      pushCandidate(content, ogTitle || title, 28);
    } else if (key === 'twitter:image' || key === 'twitter:image:src' || key === 'image') {
      pushCandidate(content, ogTitle || title, 22);
    }
  }

  // 2. JSON-LD blocks (Person / Article primary images)
  const jsonLdRegex = /<script[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let ldMatch: RegExpExecArray | null;
  while ((ldMatch = jsonLdRegex.exec(html)) !== null) {
    const rawJson = (ldMatch[1] || '').trim();
    if (!rawJson || rawJson.length > 40_000) continue;
    try {
      const parsed = JSON.parse(rawJson);
      const stack: unknown[] = Array.isArray(parsed) ? [...parsed] : [parsed];
      let guard = 0;
      while (stack.length > 0 && guard < 40) {
        guard += 1;
        const node = stack.pop();
        if (!node || typeof node !== 'object') continue;
        const rec = node as Record<string, unknown>;
        if (Array.isArray(rec['@graph'])) {
          stack.push(...rec['@graph']);
        }
        const imgVal = rec.image ?? rec.thumbnailUrl ?? rec.primaryImageOfPage;
        if (typeof imgVal === 'string') {
          pushCandidate(imgVal, String(rec.name || title), 26);
        } else if (Array.isArray(imgVal)) {
          for (const entry of imgVal.slice(0, 3)) {
            if (typeof entry === 'string') pushCandidate(entry, String(rec.name || title), 24);
            else if (entry && typeof entry === 'object' && typeof (entry as Record<string, unknown>).url === 'string') {
              pushCandidate(String((entry as Record<string, unknown>).url), String(rec.name || title), 24);
            }
          }
        } else if (imgVal && typeof imgVal === 'object') {
          const nestedUrl = (imgVal as Record<string, unknown>).url;
          if (typeof nestedUrl === 'string') {
            pushCandidate(nestedUrl, String(rec.name || title), 24);
          }
        }
      }
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  }

  // 3. High-signal <img> elements (reciter cards, infobox portraits, alt text matches)
  const imgMatches = html.match(/<img\b[^>]*>/gi) || [];
  let imgBudget = 0;
  for (const tag of imgMatches) {
    if (imgBudget >= 35) break;
    imgBudget += 1;
    const attrs = parseAttrMap(tag);
    const src = attrs.src || attrs['data-src'] || attrs['data-lazy-src'] || '';
    if (!src) continue;
    const alt = attrs.alt || attrs.title || '';
    const cls = attrs.class || '';
    const widthNum = Number(attrs.width);
    const heightNum = Number(attrs.height);
    if (Number.isFinite(widthNum) && widthNum > 0 && widthNum < 64) continue;
    if (Number.isFinite(heightNum) && heightNum > 0 && heightNum < 64) continue;

    const signalHint = `${alt} ${cls} ${src}`.toLowerCase();
    const looksLikePortrait =
      /reciter|qari|reader|sheikh|cheikh|imam|avatar|portrait|photo|wp-post-image|thumb|infobox|cheikhs|readers/i.test(
        signalHint
      ) || alt.trim().length >= 4;
    if (looksLikePortrait) {
      pushCandidate(src, alt || ogTitle || title, alt ? 16 : 8);
    }
  }

  return {
    title: ogTitle || title,
    description,
    imageCandidates,
  };
}

function scoreImageCandidate(
  input: ReciterSearchInputItem,
  pageTitle: string,
  pageDesc: string,
  imageHint: string,
  sourceUrl: string,
  imageUrl: string,
  baseBoost: number
): number {
  const targetTokens = Array.from(
    new Set([
      ...tokenizeClean(input.nameAr),
      ...tokenizeClean(input.nameEn || ''),
      ...(input.customQuery ? tokenizeClean(input.customQuery) : []),
    ])
  );
  const titleNorm = normalizeMatchText(`${pageTitle} ${imageHint}`);
  const titleTokens = titleNorm.split(' ').filter((t) => t.length >= 2);
  const urlLower = `${sourceUrl} ${imageUrl}`.toLowerCase();

  let overlap = 0;
  for (const tok of targetTokens) {
    if (
      titleTokens.some(
        (tt) => tt === tok || (tok.length >= 4 && tt.includes(tok)) || (tt.length >= 4 && tok.includes(tt))
      ) ||
      (tok.length >= 4 && urlLower.includes(tok))
    ) {
      overlap += 1;
    }
  }

  const combinedText = stripArabicDiacritics(`${pageTitle} ${pageDesc} ${imageHint} ${urlLower}`).toLowerCase();
  const hasQuranCue = QURAN_PERSON_KEYWORDS.some((kw) =>
    combinedText.includes(stripArabicDiacritics(kw).toLowerCase())
  );
  const hasNegativeCue = NEGATIVE_PERSON_KEYWORDS.some((kw) =>
    combinedText.includes(stripArabicDiacritics(kw).toLowerCase())
  );

  if (hasNegativeCue && !hasQuranCue) return 0;
  if (overlap === 0 && !input.customQuery) return 0;
  if (targetTokens.length >= 2 && overlap < 2 && !hasQuranCue) return 0;

  let hostBoost = 0;
  try {
    const pageHost = new URL(sourceUrl || imageUrl).hostname.toLowerCase();
    const imgHost = new URL(imageUrl).hostname.toLowerCase();
    if (
      HIGH_TRUST_QURAN_DOMAINS.some(
        (d) => pageHost === d || pageHost.endsWith(`.${d}`) || imgHost === d || imgHost.endsWith(`.${d}`)
      )
    ) {
      hostBoost += 22;
    }
    if (imgHost.includes('yt3.googleusercontent.com') || imgHost.includes('yt3.ggpht.com')) {
      hostBoost += 14;
    }
    if (imgHost.includes('upload.wikimedia.org')) {
      hostBoost += 18;
    }
  } catch {
    // Ignore malformed host
  }

  const score =
    overlap * 24 +
    (hasQuranCue ? 32 : 0) +
    hostBoost +
    baseBoost;
  return score;
}

async function verifyLiveImageUrl(rawUrl: string): Promise<{ ok: boolean; finalUrl: string }> {
  const safeCheck = await assertSafeExternalHttpsUrl(rawUrl);
  if (!safeCheck) return { ok: false, finalUrl: rawUrl };

  const headRes = await safeExternalFetch(rawUrl, {
    method: 'HEAD',
    headers: { Accept: 'image/webp,image/png,image/jpeg,image/*;q=0.8' },
    timeoutMs: 3200,
  });

  if (headRes) {
    const { response, finalUrl } = headRes;
    await response.body?.cancel().catch(() => {});
    if (response.ok) {
      const ct = (response.headers.get('content-type') || '').toLowerCase();
      const cl = Number(response.headers.get('content-length') || '0');
      if (
        /^image\/(?:jpeg|jpg|png|webp|avif)\b/i.test(ct) &&
        (!Number.isFinite(cl) || cl === 0 || cl >= 1500) &&
        isAcceptableCandidateUrl(finalUrl)
      ) {
        return { ok: true, finalUrl };
      }
    }
  }

  // Some CDNs block HEAD or omit Content-Type — verify with ranged GET bytes 0..4095
  const getRes = await safeExternalFetch(rawUrl, {
    method: 'GET',
    headers: {
      Accept: 'image/webp,image/png,image/jpeg,image/*;q=0.8',
      Range: 'bytes=0-4095',
    },
    timeoutMs: 3500,
  });
  if (!getRes) return { ok: false, finalUrl: rawUrl };

  const { response, finalUrl } = getRes;
  if (!response.ok || !isAcceptableCandidateUrl(finalUrl)) {
    await response.body?.cancel().catch(() => {});
    return { ok: false, finalUrl };
  }

  const ct = (response.headers.get('content-type') || '').toLowerCase();
  if (/text\/html|application\/json|image\/svg/i.test(ct)) {
    await response.body?.cancel().catch(() => {});
    return { ok: false, finalUrl };
  }

  const reader = response.body?.getReader();
  let firstChunk = new Uint8Array(0);
  if (reader) {
    try {
      const { value } = await reader.read();
      if (value) firstChunk = value;
    } catch {
      // Ignore read interruption
    } finally {
      await reader.cancel().catch(() => {});
    }
  }

  const hasValidMagic =
    (firstChunk.length >= 3 && firstChunk[0] === 0xff && firstChunk[1] === 0xd8 && firstChunk[2] === 0xff) || // JPEG
    (firstChunk.length >= 4 &&
      firstChunk[0] === 0x89 &&
      firstChunk[1] === 0x50 &&
      firstChunk[2] === 0x4e &&
      firstChunk[3] === 0x47) || // PNG
    (firstChunk.length >= 12 &&
      firstChunk[0] === 0x52 &&
      firstChunk[1] === 0x49 &&
      firstChunk[2] === 0x46 &&
      firstChunk[3] === 0x46 &&
      firstChunk[8] === 0x57 &&
      firstChunk[9] === 0x45 &&
      firstChunk[10] === 0x42 &&
      firstChunk[11] === 0x50); // WEBP

  if (hasValidMagic || (/^image\/(?:jpeg|jpg|png|webp|avif)\b/i.test(ct) && firstChunk.length >= 256)) {
    return { ok: true, finalUrl };
  }

  return { ok: false, finalUrl };
}

interface AiWebSearchSuggestion {
  wikiTitleAr?: string;
  wikiTitleEn?: string;
  altNames?: string[];
  pageUrls: string[];
  directImageUrls: string[];
  summary?: string;
  errorKind?: 'auth' | 'quota' | 'upstream';
  errorDetail?: string;
}

const CLAUDE_WEB_SEARCH_MODEL = 'claude-sonnet-4-20250514';

async function runClaudeWebSearch(
  apiKey: string,
  input: ReciterSearchInputItem
): Promise<AiWebSearchSuggestion> {
  const cleanAr = cleanQueryText(input.nameAr);
  const cleanEn = cleanQueryText(input.nameEn || '');
  const manual = cleanQueryText(input.customQuery || '');

  const queryLabel = manual
    ? `"${manual}" قارئ قرآن`
    : cleanEn
    ? `"${cleanAr}" OR "${cleanEn}" قارئ القرآن الكريم`
    : `"${cleanAr}" قارئ القرآن الكريم`;

  const prompt = [
    `Use web_search to find the real Muslim Quran reciter (قارئ القرآن): ${queryLabel}.`,
    'Find official biographical pages, Islamic audio portal pages (Assabile, TVQuran, MP3Quran, Islamweb, Mawdoo3, Wikipedia AR/EN, Wikimedia Commons, or official YouTube channel), and any direct verified HTTPS portrait image URLs belonging specifically to THIS reciter.',
    'STRICT RULE: Never invent or guess any URL. Include ONLY exact HTTPS URLs directly returned in web_search results.',
    'Return ONLY a compact JSON object with keys:',
    '{"wikiTitleAr":"exact Arabic Wikipedia title if found or empty string","wikiTitleEn":"exact English Wikipedia title if found or empty string","summary":"short 1-line bio in Arabic or English","pageUrls":["https://..."],"directImageUrls":["https://..."]}',
  ].join('\n');

  const pageUrls: string[] = [];
  const directImageUrls: string[] = [];
  let wikiTitleAr = '';
  let wikiTitleEn = '';
  let summary = '';

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 14_000);

  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model: CLAUDE_WEB_SEARCH_MODEL,
        max_tokens: 700,
        tools: [
          {
            type: 'web_search_20250305',
            name: 'web_search',
            max_uses: 3,
          },
        ],
        messages: [{ role: 'user', content: prompt }],
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => `HTTP ${res.status}`);
      if (res.status === 401 || res.status === 403) {
        return {
          pageUrls: [],
          directImageUrls: [],
          errorKind: 'auth',
          errorDetail: 'Claude API key (ANTHROPIC_API_KEY) is invalid or unauthorized.',
        };
      }
      if (res.status === 429) {
        return {
          pageUrls: [],
          directImageUrls: [],
          errorKind: 'quota',
          errorDetail: 'Claude API rate limit or quota reached temporarily.',
        };
      }
      return {
        pageUrls: [],
        directImageUrls: [],
        errorKind: 'upstream',
        errorDetail: `Claude API HTTP ${res.status}: ${errText.slice(0, 120)}`,
      };
    }

    const json = (await res.json().catch(() => null)) as {
      content?: Array<{
        type?: string;
        text?: string;
        citations?: Array<{ url?: string }>;
        content?: Array<{ type?: string; url?: string }>;
      }>;
    } | null;

    const textParts: string[] = [];
    for (const block of json?.content || []) {
      if (block.type === 'text' && typeof block.text === 'string') {
        textParts.push(block.text);
        for (const cit of block.citations || []) {
          if (typeof cit?.url === 'string' && cit.url.startsWith('https://')) {
            pageUrls.push(cit.url);
          }
        }
      } else if (block.type === 'web_search_tool_result' && Array.isArray(block.content)) {
        for (const item of block.content) {
          if (typeof item?.url === 'string' && item.url.startsWith('https://')) {
            pageUrls.push(item.url);
          }
        }
      }
    }

    const rawText = textParts.join('\n').trim();
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      try {
        const parsed = JSON.parse(jsonMatch[0]) as {
          wikiTitleAr?: unknown;
          wikiTitleEn?: unknown;
          summary?: unknown;
          pageUrls?: unknown;
          directImageUrls?: unknown;
        };
        if (typeof parsed.wikiTitleAr === 'string') wikiTitleAr = parsed.wikiTitleAr.trim().slice(0, 120);
        if (typeof parsed.wikiTitleEn === 'string') wikiTitleEn = parsed.wikiTitleEn.trim().slice(0, 120);
        if (typeof parsed.summary === 'string') summary = parsed.summary.trim().slice(0, 200);
        if (Array.isArray(parsed.pageUrls)) {
          for (const u of parsed.pageUrls) {
            if (typeof u === 'string' && u.startsWith('https://')) pageUrls.push(u);
          }
        }
        if (Array.isArray(parsed.directImageUrls)) {
          for (const u of parsed.directImageUrls) {
            if (typeof u === 'string' && u.startsWith('https://')) directImageUrls.push(u);
          }
        }
      } catch {
        // Fallback to regex URL extraction below
      }
    }

    const fallbackUrls = rawText.match(/https:\/\/[^\s"'<>)\]]+/g) || [];
    for (const rawU of fallbackUrls) {
      const cleanU = rawU.replace(/[.,;]+$/, '');
      if (/\.(?:jpe?g|png|webp)(?:\?|$)/i.test(cleanU)) {
        directImageUrls.push(cleanU);
      } else {
        pageUrls.push(cleanU);
      }
    }
  } catch (err) {
    return {
      pageUrls: [],
      directImageUrls: [],
      errorKind: 'upstream',
      errorDetail: err instanceof Error ? err.message.slice(0, 140) : 'Claude request error',
    };
  } finally {
    clearTimeout(timer);
  }

  return {
    wikiTitleAr,
    wikiTitleEn,
    summary,
    pageUrls: Array.from(new Set(pageUrls)).slice(0, 10),
    directImageUrls: Array.from(new Set(directImageUrls)).slice(0, 6),
  };
}

async function runCloudflareWebSearchIfAvailable(
  cfCfg: CloudflareWorkersConfig,
  query: string
): Promise<string[]> {
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(
    cfCfg.accountId
  )}/ai/websearch/`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfCfg.apiToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ query, limit: 5 }),
      signal: controller.signal,
    });
    if (!res.ok) return [];
    const json = (await res.json().catch(() => null)) as {
      result?: unknown;
      results?: unknown;
    } | null;
    const rawItems = Array.isArray(json?.results)
      ? json.results
      : Array.isArray(json?.result)
      ? json.result
      : Array.isArray((json?.result as { results?: unknown } | undefined)?.results)
      ? (json?.result as { results?: unknown[] }).results
      : [];
    const urls: string[] = [];
    for (const item of rawItems || []) {
      if (item && typeof item === 'object') {
        const u = (item as { url?: unknown }).url;
        if (typeof u === 'string' && u.startsWith('https://')) {
          urls.push(u);
        }
      }
    }
    return Array.from(new Set(urls)).slice(0, 6);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function callCloudflareWorkersAiJson(
  cfCfg: CloudflareWorkersConfig,
  modelId: string,
  prompt: string
): Promise<{ status: number; text: string; errorMsg?: string }> {
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(
    cfCfg.accountId
  )}/ai/run/${modelId}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 11_000);
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfCfg.apiToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messages: [
          {
            role: 'system',
            content:
              'You are an Islamic scholar encyclopedia disambiguation assistant. Output strictly a single compact JSON object and nothing else. Never fabricate URLs.',
          },
          { role: 'user', content: prompt },
        ],
        max_tokens: 380,
        temperature: 0.1,
      }),
      signal: controller.signal,
    });
    const json = (await res.json().catch(() => ({}))) as {
      success?: boolean;
      errors?: { message?: string }[];
      result?: {
        response?: string;
        choices?: { message?: { content?: string } }[];
      };
      choices?: { message?: { content?: string } }[];
    };
    if (!res.ok || json.success === false) {
      return {
        status: res.status,
        text: '',
        errorMsg: json.errors?.[0]?.message || `Cloudflare HTTP ${res.status}`,
      };
    }
    const text = (
      json.result?.response ??
      json.result?.choices?.[0]?.message?.content ??
      json.choices?.[0]?.message?.content ??
      ''
    ).trim();
    return { status: res.status, text };
  } catch (err) {
    return {
      status: 502,
      text: '',
      errorMsg: err instanceof Error ? err.message.slice(0, 140) : 'Cloudflare connection error',
    };
  } finally {
    clearTimeout(timer);
  }
}

async function runCloudflareWorkersAiSearch(
  cfCfg: CloudflareWorkersConfig,
  input: ReciterSearchInputItem
): Promise<AiWebSearchSuggestion> {
  const cleanAr = cleanQueryText(input.nameAr);
  const cleanEn = cleanQueryText(input.nameEn || '');
  const manual = cleanQueryText(input.customQuery || '');
  const displayTarget = manual || (cleanEn ? `${cleanAr} (${cleanEn})` : cleanAr);

  const aiPrompt = [
    `Identify the Muslim Quran reciter (قارئ القرآن): "${displayTarget}".`,
    'Provide ONLY verified encyclopedia titles and name spellings used for this reciter on Arabic/English Wikipedia, Wikidata, or Assabile.',
    'Do NOT invent or guess any URLs.',
    'Return ONLY JSON with keys:',
    '{"wikiTitleAr":"exact Arabic Wikipedia article title if well-known or empty string","wikiTitleEn":"exact English Wikipedia article title if well-known or empty string","altNames":["up to 3 common Arabic or English full/short spellings"],"summary":"short 1-line bio in Arabic or English"}',
  ].join('\n');

  const webQuery = manual
    ? `"${manual}" قارئ القرآن`
    : cleanEn
    ? `"${cleanAr}" OR "${cleanEn}" قارئ القرآن`
    : `"${cleanAr}" قارئ القرآن`;

  const [webSearchUrls, primaryAi] = await Promise.all([
    runCloudflareWebSearchIfAvailable(cfCfg, webQuery),
    callCloudflareWorkersAiJson(cfCfg, cfCfg.modelId, aiPrompt),
  ]);

  let aiRes = primaryAi;
  if (!aiRes.text && aiRes.status >= 400 && aiRes.status !== 401 && aiRes.status !== 403 && cfCfg.modelId !== FALLBACK_CF_SEARCH_MODEL) {
    aiRes = await callCloudflareWorkersAiJson(cfCfg, FALLBACK_CF_SEARCH_MODEL, aiPrompt);
  }

  if (!aiRes.text && webSearchUrls.length === 0) {
    if (aiRes.status === 401 || aiRes.status === 403) {
      return {
        pageUrls: [],
        directImageUrls: [],
        errorKind: 'auth',
        errorDetail: 'Cloudflare Workers AI credentials (CLOUDFLARE_ACCOUNT_ID / CLOUDFLARE_API_TOKEN) are invalid.',
      };
    }
    if (aiRes.status === 429) {
      return {
        pageUrls: [],
        directImageUrls: [],
        errorKind: 'quota',
        errorDetail: 'Cloudflare Workers AI rate limit reached temporarily.',
      };
    }
    return {
      pageUrls: [],
      directImageUrls: [],
      errorKind: 'upstream',
      errorDetail: aiRes.errorMsg || 'Cloudflare Workers AI request failed.',
    };
  }

  let wikiTitleAr = '';
  let wikiTitleEn = '';
  let summary = '';
  const altNames: string[] = [];

  const jsonMatch = aiRes.text.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[0]) as {
        wikiTitleAr?: unknown;
        wikiTitleEn?: unknown;
        altNames?: unknown;
        summary?: unknown;
      };
      if (typeof parsed.wikiTitleAr === 'string') wikiTitleAr = parsed.wikiTitleAr.trim().slice(0, 120);
      if (typeof parsed.wikiTitleEn === 'string') wikiTitleEn = parsed.wikiTitleEn.trim().slice(0, 120);
      if (typeof parsed.summary === 'string') summary = parsed.summary.trim().slice(0, 200);
      if (Array.isArray(parsed.altNames)) {
        for (const n of parsed.altNames) {
          if (typeof n === 'string') {
            const cleanAlt = cleanQueryText(n);
            if (cleanAlt && cleanAlt.length >= 3) altNames.push(cleanAlt);
          }
        }
      }
    } catch {
      // Ignore malformed JSON from LLM
    }
  }

  return {
    wikiTitleAr,
    wikiTitleEn,
    altNames: Array.from(new Set(altNames)).slice(0, 4),
    summary,
    pageUrls: webSearchUrls,
    directImageUrls: [],
  };
}

interface AssabileDirectoryEntry {
  slug: string;
  nameAr: string;
  nameEn: string;
  tokens: string[];
  imageUrl: string;
  profileUrl: string;
}

let assabileCache: { entries: AssabileDirectoryEntry[]; expiresAt: number } | null = null;
let assabileInFlight: Promise<AssabileDirectoryEntry[]> | null = null;

async function getAssabileDirectory(): Promise<AssabileDirectoryEntry[]> {
  const now = Date.now();
  if (assabileCache && now < assabileCache.expiresAt) {
    return assabileCache.entries;
  }
  if (assabileInFlight) {
    return assabileInFlight;
  }

  assabileInFlight = (async () => {
    const bySlug = new Map<string, AssabileDirectoryEntry>();
    const pages = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

    for (let i = 0; i < pages.length; i += 5) {
      const slice = pages.slice(i, i + 5);
      await Promise.all(
        slice.map(async (pageNum) => {
          const fetched = await safeExternalFetch(`https://ar.assabile.com/quran?page=${pageNum}`, {
            method: 'GET',
            headers: { Accept: 'text/html', 'Accept-Language': 'ar,en;q=0.9' },
            timeoutMs: 4200,
          });
          if (!fetched || !fetched.response.ok) {
            await fetched?.response.body?.cancel().catch(() => {});
            return;
          }
          const html = await readBoundedText(fetched.response, 420 * 1024);
          const trackRegex = /data-track='([^']+)'/g;
          let m: RegExpExecArray | null;
          while ((m = trackRegex.exec(html)) !== null) {
            try {
              const rawJson = decodeHtmlEntities(m[1]);
              const track = JSON.parse(rawJson) as {
                subtitle?: string;
                cover?: string;
                url?: string;
              };
              const cover = (track.cover || '').trim();
              const portraitMatch = cover.match(/^\/media\/portraits\/(\d+)-\d+\.(webp|jpe?g|png)$/i);
              if (!portraitMatch) continue;

              const reciterPath = (track.url || '').trim();
              const slug = reciterPath.split('/').filter(Boolean)[0] || `p-${portraitMatch[1]}`;
              if (bySlug.has(slug)) continue;

              const rawSub = (track.subtitle || '').split(',')[0].trim();
              if (!rawSub) continue;

              const nameEn = slug.replace(/-/g, ' ');
              const tokens = Array.from(
                new Set([...tokenizeClean(rawSub), ...tokenizeClean(nameEn)])
              );
              if (tokens.length === 0) continue;

              bySlug.set(slug, {
                slug,
                nameAr: rawSub,
                nameEn,
                tokens,
                imageUrl: `https://ar.assabile.com/media/portraits/${portraitMatch[1]}-200.${portraitMatch[2].toLowerCase()}`,
                profileUrl: `https://ar.assabile.com/${slug}`,
              });
            } catch {
              // Skip malformed track JSON
            }
          }
        })
      );
    }

    const entries = Array.from(bySlug.values());
    if (entries.length > 0) {
      assabileCache = {
        entries,
        expiresAt: Date.now() + 30 * 60_000,
      };
    }
    return entries;
  })();

  try {
    return await assabileInFlight;
  } finally {
    assabileInFlight = null;
  }
}

async function searchAssabilePortrait(
  input: ReciterSearchInputItem
): Promise<ServerReciterCandidate[]> {
  const directory = await getAssabileDirectory();
  if (directory.length === 0) return [];

  const targetTokens = Array.from(
    new Set([
      ...tokenizeClean(input.customQuery || ''),
      ...tokenizeClean(input.nameAr),
      ...tokenizeClean(input.nameEn || ''),
    ])
  );
  if (targetTokens.length === 0) return [];

  const requiredMatches = targetTokens.length >= 2 ? 2 : 1;
  const scored: ServerReciterCandidate[] = [];

  for (const entry of directory) {
    let matched = 0;
    for (const tok of targetTokens) {
      if (entry.tokens.some((et) => tokensOverlap(tok, et))) {
        matched += 1;
      }
    }
    if (matched < requiredMatches) continue;

    // Prefer tighter token match (full name ratio)
    const arTokens = tokenizeClean(input.nameAr);
    let arMatched = 0;
    for (const tok of arTokens) {
      if (entry.tokens.some((et) => tokensOverlap(tok, et))) {
        arMatched += 1;
      }
    }
    if (arTokens.length >= 2 && arMatched < 2 && !input.customQuery) {
      // Avoid accidental cross-language single-word match unless English also overlaps 2+
      const enTokens = tokenizeClean(input.nameEn || '');
      let enMatched = 0;
      for (const tok of enTokens) {
        if (entry.tokens.some((et) => tokensOverlap(tok, et))) {
          enMatched += 1;
        }
      }
      if (enTokens.length < 2 || enMatched < 2) continue;
    }

    const ratioBonus = Math.round((matched / Math.max(targetTokens.length, entry.tokens.length)) * 30);
    const score = matched * 28 + ratioBonus + 30;
    scored.push({
      url: entry.imageUrl,
      title: entry.nameAr,
      description: 'السبيل — Assabile',
      source: 'assabile',
      score,
      sourcePageUrl: entry.profileUrl,
    });
  }

  return scored.sort((a, b) => b.score - a.score).slice(0, 3);
}

async function searchWikidataPortrait(
  input: ReciterSearchInputItem
): Promise<ServerReciterCandidate[]> {
  const searchTerms = Array.from(
    new Set([
      cleanQueryText(input.customQuery || ''),
      cleanQueryText(input.nameEn || ''),
      cleanQueryText(input.nameAr),
    ].filter(Boolean))
  ).slice(0, 2);

  const candidates: ServerReciterCandidate[] = [];

  for (const term of searchTerms) {
    const lang = /[a-zA-Z]/.test(term) ? 'en' : 'ar';
    const searchUrl =
      `https://www.wikidata.org/w/api.php?action=wbsearchentities` +
      `&search=${encodeURIComponent(term)}&language=${lang}&uselang=${lang}&type=item&limit=4&format=json`;
    const fetched = await safeExternalFetch(searchUrl, { timeoutMs: 3200 });
    if (!fetched || !fetched.response.ok) continue;

    const searchJson = (await fetched.response.json().catch(() => null)) as {
      search?: Array<{ id?: string; label?: string; description?: string }>;
    } | null;

    const hits = (searchJson?.search || []).filter((h) => h.id && /^Q\d+$/.test(h.id));
    if (hits.length === 0) continue;

    const ids = hits.map((h) => h.id!).join('|');
    const entUrl = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(
      ids
    )}&props=claims|labels|descriptions&languages=ar|en&format=json`;
    const entFetched = await safeExternalFetch(entUrl, { timeoutMs: 3200 });
    if (!entFetched || !entFetched.response.ok) continue;

    const entJson = (await entFetched.response.json().catch(() => null)) as {
      entities?: Record<
        string,
        {
          labels?: Record<string, { value?: string }>;
          descriptions?: Record<string, { value?: string }>;
          claims?: {
            P18?: Array<{ mainsnak?: { datavalue?: { value?: string } } }>;
          };
        }
      >;
    } | null;

    for (const hit of hits) {
      const entity = entJson?.entities?.[hit.id!];
      const fileName = entity?.claims?.P18?.[0]?.mainsnak?.datavalue?.value;
      if (!fileName || typeof fileName !== 'string') continue;

      const imgUrl = `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(
        fileName.replace(/ /g, '_')
      )}?width=420`;
      if (!isAcceptableCandidateUrl(imgUrl)) continue;

      const labelAr = entity?.labels?.ar?.value || hit.label || term;
      const labelEn = entity?.labels?.en?.value || '';
      const desc = entity?.descriptions?.ar?.value || entity?.descriptions?.en?.value || hit.description || '';
      const combinedTitle = `${labelAr} ${labelEn}`.trim();

      const score = scoreImageCandidate(
        input,
        combinedTitle,
        desc,
        fileName,
        `https://www.wikidata.org/wiki/${hit.id}`,
        imgUrl,
        18
      );
      if (score >= 45) {
        candidates.push({
          url: imgUrl,
          title: labelAr || labelEn,
          description: desc || 'Wikidata',
          source: 'wikidata',
          score,
          sourcePageUrl: `https://www.wikidata.org/wiki/${hit.id}`,
        });
      }
    }
  }

  return candidates;
}

async function fetchWikipediaSummaryByExactTitle(
  langCode: 'ar' | 'en',
  title: string,
  input: ReciterSearchInputItem
): Promise<ServerReciterCandidate | null> {
  const cleanTitle = title.trim();
  if (!cleanTitle) return null;

  const url =
    `https://${langCode}.wikipedia.org/w/api.php?action=query&redirects=1` +
    `&titles=${encodeURIComponent(cleanTitle)}` +
    `&prop=pageimages|description|extracts&exintro=1&explaintext=1&exchars=180` +
    `&piprop=thumbnail&pithumbsize=360&format=json`;
  const fetched = await safeExternalFetch(url, { timeoutMs: 3200 });
  if (!fetched || !fetched.response.ok) return null;

  const data = (await fetched.response.json().catch(() => null)) as {
    query?: {
      pages?: Record<
        string,
        {
          pageid?: number;
          title?: string;
          description?: string;
          extract?: string;
          thumbnail?: { source?: string };
        }
      >;
    };
  } | null;

  const pages = data?.query?.pages ? Object.values(data.query.pages) : [];
  for (const p of pages) {
    const thumb = p.thumbnail?.source || '';
    if (!p.pageid || !thumb || !isAcceptableCandidateUrl(thumb)) continue;
    const score = scoreImageCandidate(
      input,
      p.title || cleanTitle,
      `${p.description || ''} ${p.extract || ''}`,
      p.title || '',
      `https://${langCode}.wikipedia.org/wiki/${encodeURIComponent(p.title || cleanTitle)}`,
      thumb,
      20
    );
    if (score >= 45) {
      return {
        url: thumb,
        title: p.title || cleanTitle,
        description: p.description || '',
        source: langCode === 'ar' ? 'arwiki' : 'enwiki',
        score,
        sourcePageUrl: `https://${langCode}.wikipedia.org/wiki/${encodeURIComponent(p.title || cleanTitle)}`,
      };
    }
  }
  return null;
}

function rankPageUrlPriority(urlStr: string): number {
  const low = urlStr.toLowerCase();
  if (low.includes('vertexaisearch.cloud.google.com/grounding-api-redirect')) return 20;
  if (HIGH_TRUST_QURAN_DOMAINS.some((d) => low.includes(d))) return 100;
  if (low.includes('wikipedia.org')) return 90;
  return 40;
}

async function inspectGroundedPage(
  pageUrl: string,
  input: ReciterSearchInputItem,
  summaryFallback: string,
  aiSource: 'claude' | 'cloudflare' | 'google' = 'google'
): Promise<ServerReciterCandidate[]> {
  const fetched = await safeExternalFetch(pageUrl, {
    method: 'GET',
    headers: {
      Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'ar,en-US;q=0.9,en;q=0.8',
    },
    timeoutMs: 3600,
  });
  if (!fetched) return [];

  const { response, finalUrl } = fetched;
  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    return [];
  }

  const ct = (response.headers.get('content-type') || '').toLowerCase();
  if (/^image\/(?:jpeg|jpg|png|webp|avif)\b/i.test(ct)) {
    await response.body?.cancel().catch(() => {});
    if (isAcceptableCandidateUrl(finalUrl)) {
      return [
        {
          url: finalUrl,
          title: cleanQueryText(input.customQuery || input.nameAr),
          description:
            summaryFallback ||
            (aiSource === 'claude'
              ? 'Claude Web Search'
              : aiSource === 'cloudflare'
              ? 'Cloudflare Workers AI'
              : 'Google Search'),
          source: aiSource,
          score: 75,
          sourcePageUrl: finalUrl,
        },
      ];
    }
    return [];
  }

  if (!ct.includes('text/html') && !ct.includes('application/xhtml')) {
    await response.body?.cancel().catch(() => {});
    return [];
  }

  const html = await readBoundedText(response, MAX_HTML_BYTES);
  if (!html) return [];

  const extracted = extractImagesFromHtml(html, finalUrl);
  const scored: ServerReciterCandidate[] = [];

  for (const img of extracted.imageCandidates) {
    const score = scoreImageCandidate(
      input,
      extracted.title,
      extracted.description || summaryFallback,
      img.hint,
      finalUrl,
      img.url,
      img.boost
    );
    if (score >= 42) {
      let hostLabel =
        aiSource === 'claude' ? 'Claude' : aiSource === 'cloudflare' ? 'Cloudflare' : 'Google';
      try {
        hostLabel = new URL(finalUrl).hostname.replace(/^www\./, '');
      } catch {
        hostLabel =
          aiSource === 'claude' ? 'Claude' : aiSource === 'cloudflare' ? 'Cloudflare' : 'Google';
      }
      scored.push({
        url: img.url,
        title: extracted.title || cleanQueryText(input.nameAr),
        description: extracted.description || summaryFallback || hostLabel,
        source: aiSource,
        score,
        sourcePageUrl: finalUrl,
      });
    }
  }

  return scored.sort((a, b) => b.score - a.score).slice(0, 3);
}

async function searchSingleReciterMultiSource(
  options: {
    claudeKey: string;
    cloudflareCfg: CloudflareWorkersConfig | null;
  },
  input: ReciterSearchInputItem
): Promise<{
  candidates: ServerReciterCandidate[];
  usedAiEngine?: 'claude' | 'cloudflare';
  errorKind?: 'auth' | 'quota' | 'upstream';
  errorDetail?: string;
}> {
  const candidates: ServerReciterCandidate[] = [];

  const aiSource: 'claude' | 'cloudflare' = options.claudeKey ? 'claude' : 'cloudflare';

  const aiTask: Promise<AiWebSearchSuggestion> = options.claudeKey
    ? runClaudeWebSearch(options.claudeKey, input)
    : options.cloudflareCfg
    ? runCloudflareWorkersAiSearch(options.cloudflareCfg, input)
    : Promise.resolve({ pageUrls: [], directImageUrls: [] });

  const [aiSuggestion, assabileHits, wikidataHits] = await Promise.all([
    aiTask,
    searchAssabilePortrait(input),
    searchWikidataPortrait(input),
  ]);

  candidates.push(...assabileHits, ...wikidataHits);

  const extraTasks: Promise<void>[] = [];

  if (aiSuggestion.wikiTitleAr) {
    extraTasks.push(
      fetchWikipediaSummaryByExactTitle('ar', aiSuggestion.wikiTitleAr, input).then((hit) => {
        if (hit) candidates.push(hit);
      })
    );
  }
  if (aiSuggestion.wikiTitleEn) {
    extraTasks.push(
      fetchWikipediaSummaryByExactTitle('en', aiSuggestion.wikiTitleEn, input).then((hit) => {
        if (hit) candidates.push(hit);
      })
    );
  }

  // If AI suggested alternative spellings/aliases, re-query Assabile & Wikidata & Wikipedia for better coverage
  for (const altName of (aiSuggestion.altNames || []).slice(0, 3)) {
    const altInput: ReciterSearchInputItem = {
      ...input,
      customQuery: altName,
    };
    extraTasks.push(
      searchAssabilePortrait(altInput).then((hits) => {
        for (const h of hits) {
          candidates.push({
            ...h,
            source: aiSource === 'cloudflare' ? 'cloudflare' : h.source,
            description: aiSuggestion.summary || h.description,
          });
        }
      })
    );
    extraTasks.push(
      searchWikidataPortrait(altInput).then((hits) => {
        candidates.push(...hits);
      })
    );
    if (!/[a-zA-Z]/.test(altName) && altName !== aiSuggestion.wikiTitleAr) {
      extraTasks.push(
        fetchWikipediaSummaryByExactTitle('ar', altName, altInput).then((hit) => {
          if (hit) candidates.push(hit);
        })
      );
    } else if (/[a-zA-Z]/.test(altName) && altName !== aiSuggestion.wikiTitleEn) {
      extraTasks.push(
        fetchWikipediaSummaryByExactTitle('en', altName, altInput).then((hit) => {
          if (hit) candidates.push(hit);
        })
      );
    }
  }

  for (const directUrl of aiSuggestion.directImageUrls) {
    if (isAcceptableCandidateUrl(directUrl)) {
      candidates.push({
        url: directUrl,
        title: cleanQueryText(input.customQuery || input.nameAr),
        description:
          aiSuggestion.summary ||
          (aiSource === 'claude'
            ? 'Claude Web Search'
            : aiSource === 'cloudflare'
            ? 'Cloudflare Workers AI'
            : 'Google Search'),
        source: aiSource,
        score: 78,
      });
    }
  }

  const prioritizedPages = [...aiSuggestion.pageUrls]
    .sort((a, b) => rankPageUrlPriority(b) - rankPageUrlPriority(a))
    .slice(0, 6);

  for (const pageUrl of prioritizedPages) {
    extraTasks.push(
      inspectGroundedPage(pageUrl, input, aiSuggestion.summary || '', aiSource).then((pageCands) => {
        candidates.push(...pageCands);
      })
    );
  }

  await Promise.all(extraTasks);

  // Deduplicate before verification
  const dedupedMap = new Map<string, ServerReciterCandidate>();
  for (const cand of candidates.sort((a, b) => b.score - a.score)) {
    if (!dedupedMap.has(cand.url)) {
      dedupedMap.set(cand.url, cand);
    }
  }

  const topToVerify = Array.from(dedupedMap.values()).slice(0, 7);
  const verifiedList = await Promise.all(
    topToVerify.map(async (cand) => {
      const check = await verifyLiveImageUrl(cand.url);
      if (!check.ok) return null;
      return {
        ...cand,
        url: check.finalUrl,
      };
    })
  );

  const finalVerified: ServerReciterCandidate[] = [];
  const seenFinal = new Set<string>();
  for (const item of verifiedList) {
    if (!item || seenFinal.has(item.url)) continue;
    seenFinal.add(item.url);
    finalVerified.push(item);
  }

  return {
    candidates: finalVerified.sort((a, b) => b.score - a.score).slice(0, 6),
    usedAiEngine:
      !aiSuggestion.errorKind && (options.claudeKey || options.cloudflareCfg)
        ? aiSource
        : undefined,
    errorKind: aiSuggestion.errorKind,
    errorDetail: aiSuggestion.errorDetail,
  };
}

export async function verifyAdminCallerFromBearer(
  authHeader: string | undefined,
  firebaseCfg: ServerFirebaseConfig | null
): Promise<{ status: number; error?: string; caller?: VerifiedAdminCaller }> {
  if (!firebaseCfg) {
    return { status: 503, error: 'Firebase configuration missing on server' };
  }
  if (!authHeader) {
    return { status: 401, error: 'Missing Authorization header' };
  }
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const idToken = match?.[1]?.trim() || '';
  if (!idToken || idToken.length > 4096) {
    return { status: 401, error: 'Invalid Bearer token' };
  }

  let lookupRes: Response;
  try {
    lookupRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseCfg.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
  } catch {
    return { status: 502, error: 'Unable to verify Firebase authentication token' };
  }

  if (!lookupRes.ok) {
    return { status: 401, error: 'Authentication failed or expired' };
  }

  const lookupJson = (await lookupRes.json().catch(() => null)) as {
    users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
  } | null;
  const user = lookupJson?.users?.[0];
  if (!user?.localId || !/^[a-zA-Z0-9_-]{1,128}$/.test(user.localId)) {
    return { status: 401, error: 'Invalid user identity' };
  }
  if (!user.emailVerified) {
    return { status: 403, error: 'Verified email required' };
  }

  const email = (user.email || '').trim().toLowerCase();
  if (email === ROOT_ADMIN_EMAIL.toLowerCase()) {
    return {
      status: 200,
      caller: {
        uid: user.localId,
        email,
        emailVerified: true,
        isRootAdmin: true,
      },
    };
  }

  // Verify membership in Firestore /admins/{uid} using caller's ID token
  const adminDocUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseCfg.projectId
  )}/databases/${encodeURIComponent(
    firebaseCfg.firestoreDatabaseId
  )}/documents/admins/${encodeURIComponent(user.localId)}`;

  try {
    const adminRes = await fetch(adminDocUrl, {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (adminRes.ok) {
      return {
        status: 200,
        caller: {
          uid: user.localId,
          email,
          emailVerified: true,
          isRootAdmin: false,
        },
      };
    }
  } catch {
    // Reject below if check failed
  }

  return { status: 403, error: 'Admin privileges required' };
}

export function sanitizeReciterSearchItems(rawItems: unknown, maxItems: number): ReciterSearchInputItem[] {
  if (!Array.isArray(rawItems)) return [];
  const cleaned: ReciterSearchInputItem[] = [];
  for (const entry of rawItems.slice(0, maxItems)) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const id = Number(obj.id);
    const nameAr = cleanQueryText(typeof obj.nameAr === 'string' ? obj.nameAr : '');
    const nameEn = cleanQueryText(typeof obj.nameEn === 'string' ? obj.nameEn : '');
    const customQuery = cleanQueryText(typeof obj.customQuery === 'string' ? obj.customQuery : '');
    if (!Number.isInteger(id) || id < 1 || id > 100000) continue;
    if (!nameAr && !nameEn && !customQuery) continue;
    cleaned.push({ id, nameAr: nameAr || nameEn || customQuery, nameEn, customQuery });
  }
  return cleaned;
}

export async function executeBatchGoogleReciterSearch(
  items: ReciterSearchInputItem[]
): Promise<BatchSearchExecutionResult> {
  const claudeKey = resolveAnthropicApiKey();
  const cloudflareCfg = claudeKey ? null : resolveCloudflareConfig();

  let claudeConfigured = Boolean(claudeKey);
  let cloudflareConfigured = Boolean(cloudflareCfg);
  let googleErrorCode: 'auth' | 'quota' | 'upstream' | undefined;
  let warning: string | undefined;

  // Warm Assabile directory cache once before processing batch
  await getAssabileDirectory().catch(() => []);

  const results: ServerReciterSearchResult[] = [];
  const CONCURRENCY = claudeConfigured || cloudflareConfigured ? 2 : 4;
  let disableAiForRest = false;

  for (let i = 0; i < items.length; i += CONCURRENCY) {
    const chunk = items.slice(i, i + CONCURRENCY);
    const chunkResults = await Promise.all(
      chunk.map(async (item) => {
        const res = await searchSingleReciterMultiSource(
          {
            claudeKey: disableAiForRest ? '' : claudeKey,
            cloudflareCfg: disableAiForRest ? null : cloudflareCfg,
          },
          item
        );
        if (res.errorKind && !googleErrorCode) {
          googleErrorCode = res.errorKind;
          warning = res.errorDetail;
          if (res.errorKind === 'auth' || res.errorKind === 'quota') {
            claudeConfigured = false;
            cloudflareConfigured = false;
            disableAiForRest = true;
          }
        }
        return {
          reciterId: item.id,
          candidates: res.candidates,
        };
      })
    );
    results.push(...chunkResults);
  }

  const activeEngine: 'claude' | 'cloudflare' | 'directory' = claudeConfigured
    ? 'claude'
    : cloudflareConfigured
    ? 'cloudflare'
    : 'directory';

  return {
    googleConfigured: false,
    claudeConfigured,
    cloudflareConfigured,
    aiWebSearchConfigured: claudeConfigured || cloudflareConfigured,
    activeEngine,
    googleErrorCode,
    results,
    warning,
  };
}
