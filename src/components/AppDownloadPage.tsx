import React from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Download, Globe, Loader2, ShieldCheck, Smartphone } from 'lucide-react';
import { AppDownloadConfig, CustomIconRecord, Language, NavIconsConfig } from '../types/nour';
import { formatApkSizeMb, isAppDownloadAvailable, resolveAppIconSlot } from '../services/firebase';
import { AppBackdrop } from './AppBackdrop';

const SPLASH_EMBLEM = '/src/assets/images/nour_logo.png';

interface AppDownloadPageProps {
  lang: Language;
  appDownloadConfig: AppDownloadConfig;
  downloadingApp: boolean;
  downloadAppProgress: number;
  downloadAppError: string | null;
  navIcons?: NavIconsConfig;
  customIcons?: CustomIconRecord[];
  onDownloadApp: () => void;
  onEnterWebApp: () => void;
}

export const AppDownloadPage: React.FC<AppDownloadPageProps> = ({
  lang,
  appDownloadConfig,
  downloadingApp,
  downloadAppProgress,
  downloadAppError,
  navIcons,
  customIcons,
  onDownloadApp,
  onEnterWebApp,
}) => {
  const logoSlot = resolveAppIconSlot(navIcons, customIcons, 'appLogo', SPLASH_EMBLEM);
  const available = isAppDownloadAvailable(appDownloadConfig);

  return (
    <div className="relative min-h-dvh bg-[#f7f3ea] dark:bg-[#0b1411] text-[#17211d] dark:text-[#ede7da] geometric-pattern flex flex-col">
      <AppBackdrop />

      <header className="relative z-10 w-full max-w-4xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onEnterWebApp}
          className="min-h-[42px] px-4 rounded-full border border-[#0f6b4f]/20 dark:border-[#c9a44c]/25 crystal-card text-xs font-bold flex items-center gap-2 hover:border-[#0f6b4f] transition-colors"
        >
          {lang === 'ar' ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
          <span>{lang === 'ar' ? 'فتح تطبيق نور على الويب' : 'Open Nour Web App'}</span>
        </button>
      </header>

      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-xl crystal-card mushaf-frame rounded-3xl border border-[#0f6b4f]/20 dark:border-[#c9a44c]/30 p-6 sm:p-8 space-y-6 shadow-xl text-center">
          {!logoSlot.hidden && (
            <div className="w-24 h-24 mx-auto rounded-full overflow-hidden border-2 border-[#c9a44c]/75 bg-[#fdfaf3] p-2 shadow-md flex items-center justify-center">
              <img
                src={logoSlot.src || SPLASH_EMBLEM}
                alt={lang === 'ar' ? 'شعار تطبيق نور' : 'Nour App Logo'}
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain"
              />
            </div>
          )}

          <div className="space-y-2">
            <h1 className="text-2xl font-bold text-[#0f6b4f] dark:text-[#c9a44c]">
              {lang === 'ar' ? 'تحميل تطبيق نور للقرآن الكريم (APK)' : 'Download Nour Quran App (APK)'}
            </h1>
            <p className="text-xs sm:text-sm text-[#5c6862] dark:text-[#98a69f] leading-relaxed">
              {lang === 'ar' ? appDownloadConfig.notesAr : appDownloadConfig.notesEn}
            </p>
          </div>

          <div className="rounded-2xl bg-[#f7f3ea]/80 dark:bg-[#0b1411]/80 border border-[#0f6b4f]/15 p-4 grid grid-cols-3 gap-2 text-xs">
            <div>
              <p className="text-[11px] text-[#5c6862] dark:text-[#98a69f]">
                {lang === 'ar' ? 'الإصدار' : 'Version'}
              </p>
              <p className="font-bold tabular-nums">v{appDownloadConfig.versionLabel}</p>
            </div>
            <div>
              <p className="text-[11px] text-[#5c6862] dark:text-[#98a69f]">
                {lang === 'ar' ? 'الحزمة' : 'Package'}
              </p>
              <p className="font-mono text-[11px] font-bold truncate" dir="ltr">
                com.nourquran.app
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#5c6862] dark:text-[#98a69f]">
                {lang === 'ar' ? 'الحجم / الملف' : 'File'}
              </p>
              <p className="font-bold tabular-nums truncate">
                {appDownloadConfig.sourceType === 'file' && appDownloadConfig.fileSizeBytes > 0
                  ? formatApkSizeMb(appDownloadConfig.fileSizeBytes)
                  : appDownloadConfig.fileName || 'Nour-Quran.apk'}
              </p>
            </div>
          </div>

          {available ? (
            <div className="space-y-3">
              <button
                type="button"
                disabled={downloadingApp}
                onClick={onDownloadApp}
                className="w-full min-h-[50px] px-6 rounded-full bg-[#0f6b4f] text-white text-sm font-bold flex items-center justify-center gap-2.5 hover:bg-[#0a4e39] disabled:opacity-70 transition-colors shadow-md"
              >
                {downloadingApp ? (
                  <Loader2 className="w-5 h-5 text-[#c9a44c] animate-spin" />
                ) : (
                  <Download className="w-5 h-5 text-[#c9a44c]" />
                )}
                <span>
                  {downloadingApp
                    ? lang === 'ar'
                      ? `جاري تجهيز التحميل (${downloadAppProgress}%)`
                      : `Preparing Download (${downloadAppProgress}%)`
                    : lang === 'ar'
                    ? `تحميل ملف التطبيق (${appDownloadConfig.fileName || 'Nour-Quran.apk'})`
                    : `Download App (${appDownloadConfig.fileName || 'Nour-Quran.apk'})`}
                </span>
              </button>

              {downloadingApp && appDownloadConfig.sourceType === 'file' && (
                <div className="w-full h-2 rounded-full bg-[#0f6b4f]/15 overflow-hidden">
                  <div
                    className="h-full bg-[#c9a44c] transition-all duration-200"
                    style={{ width: `${downloadAppProgress}%` }}
                  />
                </div>
              )}

              {downloadAppError && (
                <p className="text-xs font-semibold text-red-600 dark:text-red-400">{downloadAppError}</p>
              )}
            </div>
          ) : (
            <div className="rounded-2xl border border-[#c9a44c]/35 bg-[#c9a44c]/10 p-4 text-xs space-y-2">
              <div className="flex items-center justify-center gap-2 font-bold text-[#0f6b4f] dark:text-[#c9a44c]">
                <Smartphone className="w-4 h-4" />
                <span>
                  {lang === 'ar'
                    ? 'ملف الأندرويد المباشر قيد التحديث حالياً — يمكنك استخدام تطبيق الويب فوراً'
                    : 'Direct APK package is currently being updated — use the full Web App right now'}
                </span>
              </div>
            </div>
          )}

          <div className="pt-2 border-t border-[#0f6b4f]/12 flex flex-wrap items-center justify-center gap-4 text-[11px] text-[#5c6862] dark:text-[#98a69f]">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#0f6b4f] dark:text-[#c9a44c]" />
              <span>{lang === 'ar' ? 'ملف رسمي موثوق · yuseef.tel' : 'Official Release · yuseef.tel'}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-[#0f6b4f] dark:text-[#c9a44c]" />
              <span>{lang === 'ar' ? 'يعمل بدون إنترنت بالكامل' : 'Works 100% Offline'}</span>
            </span>
            <button
              type="button"
              onClick={onEnterWebApp}
              className="inline-flex items-center gap-1 text-[#0f6b4f] dark:text-[#c9a44c] font-bold hover:underline"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{lang === 'ar' ? 'تصفح المصحف عبر الويب' : 'Use Web Version'}</span>
            </button>
          </div>
        </div>
      </main>
    </div>
  );
};
