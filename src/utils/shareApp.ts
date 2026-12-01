import { AppDownloadConfig, Language } from '../types/nour';
import { isAppDownloadAvailable, sanitizeAppDownloadUrl } from '../services/firebase';

const SITE_ORIGIN = 'https://nouralqran.vercel.app';

export const NOUR_SHARE_FEEDBACK_EVENT = 'nour_share_feedback';

export function resolveSharedAppFileUrl(appDownloadConfig?: AppDownloadConfig): string {
  if (appDownloadConfig && isAppDownloadAvailable(appDownloadConfig)) {
    if (appDownloadConfig.sourceType === 'link') {
      const safe = sanitizeAppDownloadUrl(appDownloadConfig.downloadUrl);
      if (safe) {
        return safe.startsWith('/') ? `${SITE_ORIGIN}${safe}` : safe;
      }
    }
    // When APK is stored in website chunks or direct download route
    return `${SITE_ORIGIN}/download`;
  }
  return `${SITE_ORIGIN}/download`;
}

export async function shareNourApp(
  lang: Language,
  appDownloadConfig?: AppDownloadConfig
): Promise<'shared' | 'copied' | 'cancelled'> {
  const title = lang === 'ar' ? 'نور — رفيق القرآن الكريم' : 'Nour — Quran Companion';
  const fileUrl = resolveSharedAppFileUrl(appDownloadConfig);
  const text =
    lang === 'ar'
      ? `حمّل تطبيق نور للقرآن الكريم مباشرة من الموقع الرسمي (مصحف المدينة، التفسير، التلاوات، مواقيت الصلاة والأذكار):\n${fileUrl}`
      : `Download Nour Quran Companion directly from the official site (Madina Mushaf, Tafsir, Recitations, Prayer Times & Adhkar):\n${fileUrl}`;

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text, url: fileUrl });
      return 'shared';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'cancelled';
      }
    }
  }

  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(`${title}\n${text}`);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent(NOUR_SHARE_FEEDBACK_EVENT, {
            detail: { url: fileUrl },
          })
        );
      }
      return 'copied';
    }
  } catch {
    // fallback failed
  }

  return 'cancelled';
}
