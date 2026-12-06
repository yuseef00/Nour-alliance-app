import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowLeft, ArrowRight, BookOpen } from 'lucide-react';
import { AppLogoScale, CustomIconRecord, Language, NavIconsConfig } from '../types/nour';
import { getAppLogoSizeClass, resolveAppIconSlot } from '../services/firebase';
import crystalBackdropUrl from '../assets/images/crystal_player_backdrop_1796480054499.jpg';
const nourLogoUrl = '/assets/aistudio/1000510656_59c81d11.png';

const SPLASH_DURATION_MS = 3000;

interface LaunchSplashProps {
  lang: Language;
  logoScale?: AppLogoScale;
  navIcons?: NavIconsConfig;
  customIcons?: CustomIconRecord[];
  onFinish: () => void;
  onEnterMushaf?: () => void;
}

export const LaunchSplash: React.FC<LaunchSplashProps> = ({
  lang,
  logoScale,
  navIcons,
  customIcons,
  onFinish,
  onEnterMushaf,
}) => {
  const logoSlot = resolveAppIconSlot(navIcons, customIcons, 'appLogo', nourLogoUrl);
  const isAr = lang === 'ar';
  const [logoFailed, setLogoFailed] = useState(false);
  const [backdropFailed, setBackdropFailed] = useState(false);
  const dismissedRef = useRef(false);

  const hijriDate = useMemo(() => {
    try {
      return new Intl.DateTimeFormat(isAr ? 'ar-SA-u-ca-islamic' : 'en-US-u-ca-islamic', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(new Date());
    } catch {
      return '';
    }
  }, [isAr]);

  const timeGreeting = useMemo(() => {
    const hour = new Date().getHours();
    if (isAr) {
      return hour < 12
        ? 'بدايةٌ مباركة بنور القرآن والذكر'
        : hour < 17
        ? 'سكينةُ ظهيرةٍ وطمأنينةٌ بذكر الله'
        : 'مساءٌ عامرٌ بالطمأنينة والتلاوة';
    }
    return hour < 12
      ? 'A blessed morning with Quran and light'
      : hour < 17
      ? 'A serene afternoon in remembrance'
      : 'A tranquil evening with the Book of Allah';
  }, [isAr]);

  const dismiss = useCallback(() => {
    if (dismissedRef.current) return;
    dismissedRef.current = true;
    onFinish();
  }, [onFinish]);

  const enterDirectlyToMushaf = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      if (dismissedRef.current) return;
      dismissedRef.current = true;
      onFinish();
      onEnterMushaf?.();
    },
    [onFinish, onEnterMushaf]
  );

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const duration = prefersReduced ? 1000 : SPLASH_DURATION_MS;
    const timer = window.setTimeout(dismiss, duration);
    return () => window.clearTimeout(timer);
  }, [dismiss]);

  return (
    <motion.div
      dir={isAr ? 'rtl' : 'ltr'}
      initial={{ opacity: 1 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.4, ease: [0.16, 1, 0.3, 1] } }}
      onClick={dismiss}
      className="fixed inset-0 z-[100] flex flex-col items-center justify-between px-4 sm:px-8 py-7 sm:py-10 pt-safe pb-safe select-none overflow-hidden bg-[#FDF8F9] dark:bg-[#141314] text-[#1C1B1C] dark:text-[#E6E1E2]"
    >
      {/* Atmospheric Crystal Backdrop & Soft Rose / Teal Radial Glows */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {!backdropFailed && (
          <motion.img
            src={crystalBackdropUrl}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setBackdropFailed(true)}
            initial={{ scale: 1.07, opacity: 0.3 }}
            animate={{ scale: 1, opacity: 0.42 }}
            transition={{ duration: 2.8, ease: [0.16, 1, 0.3, 1] }}
            className="w-full h-full object-cover object-center opacity-35 dark:opacity-25"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-[#FDF8F9]/92 via-[#FDF8F9]/75 to-[#F7F2F3]/95 dark:from-[#141314]/92 dark:via-[#141314]/82 dark:to-[#141314]/96" />
        <div className="absolute -top-24 -end-20 w-80 h-80 rounded-full bg-[#6C1530]/12 dark:bg-[#FFB2BF]/14 blur-3xl" />
        <div className="absolute -bottom-24 -start-20 w-80 h-80 rounded-full bg-[#276866]/14 dark:bg-[#93D2CF]/14 blur-3xl" />
      </div>

      {/* Top Basmala & Hijri Chronology Pill */}
      <motion.header
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 w-full max-w-2xl flex flex-col items-center gap-2 pt-2 text-center"
      >
        <p className="font-quran text-2xl sm:text-3xl font-bold text-[#6C1530] dark:text-[#FFB2BF] tracking-wide">
          بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ
        </p>
        {hijriDate && (
          <span className="px-4 py-1 rounded-full bg-white/85 dark:bg-[#1C1B1C]/85 backdrop-blur-md border border-[#DBC0C3]/55 dark:border-white/12 text-[11px] sm:text-xs font-bold text-[#276866] dark:text-[#93D2CF] shadow-xs">
            {hijriDate}
          </span>
        )}
      </motion.header>

      {/* Center Elevated Crystal Identity Card */}
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 w-full max-w-xl mx-auto crystal-card rounded-[2rem] border border-white/95 dark:border-white/12 px-6 sm:px-10 py-8 sm:py-10 text-center shadow-[0_24px_64px_-16px_rgba(108,21,48,0.18)] dark:shadow-[0_24px_64px_-16px_rgba(0,0,0,0.68)]"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-2.5 rounded-[1.5rem] border border-[#DBC0C3]/40 dark:border-white/10"
        />

        <div className="relative z-10 flex flex-col items-center">
          {/* Crystal Emblem Medallion */}
          {!logoSlot.hidden && (
            <motion.div
              initial={{ opacity: 0, scale: 0.88 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.6, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
              className={`relative mb-5 ${getAppLogoSizeClass(logoScale, 'splash')} rounded-full border-4 border-white dark:border-[#2A2829] bg-gradient-to-br from-[#F8DCDF] via-white to-[#AEEEEB]/55 dark:from-[#8A2D46]/45 dark:via-[#1C1B1C] dark:to-[#00504E]/45 p-3.5 flex items-center justify-center shadow-[0_16px_40px_-10px_rgba(108,21,48,0.28)]`}
            >
              {!logoFailed && logoSlot.src ? (
                <img
                  src={logoSlot.src}
                  alt={isAr ? 'شعار نور للقرآن الكريم' : 'Nour Quran Companion Logo'}
                  referrerPolicy="no-referrer"
                  onError={() => setLogoFailed(true)}
                  className="w-full h-full object-contain drop-shadow-[0_6px_14px_rgba(108,21,48,0.18)]"
                />
              ) : (
                <span className="font-quran text-4xl font-bold text-[#6C1530] dark:text-[#FFB2BF]">نور</span>
              )}
            </motion.div>
          )}

          {/* Brand Wordmark & Dynamic Spiritual Greeting */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.14, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-2"
          >
            <h1 className="font-quran text-5xl sm:text-6xl font-bold tracking-tight text-[#6C1530] dark:text-[#FFB2BF] leading-none">
              {isAr ? 'نور' : 'Nour'}
            </h1>
            <p className="text-sm sm:text-base font-bold text-[#276866] dark:text-[#93D2CF]">
              {timeGreeting}
            </p>
          </motion.div>

          {/* Crystal Rose-Teal Divider */}
          <motion.div
            initial={{ opacity: 0, scaleX: 0.55 }}
            animate={{ opacity: 1, scaleX: 1 }}
            transition={{ duration: 0.55, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="my-5 flex items-center gap-3 w-48"
            aria-hidden="true"
          >
            <span className="flex-1 h-px bg-gradient-to-l from-[#6C1530]/45 dark:from-[#FFB2BF]/45 to-transparent" />
            <span className="w-2.5 h-2.5 rotate-45 rounded-[2px] border border-[#6C1530]/55 dark:border-[#FFB2BF]/55 bg-[#F8DCDF] dark:bg-[#8A2D46]" />
            <span className="flex-1 h-px bg-gradient-to-r from-[#276866]/45 dark:from-[#93D2CF]/45 to-transparent" />
          </motion.div>

          {/* Featured Quranic Verse inside Soft Frosted Well */}
          <motion.blockquote
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-md rounded-2xl bg-[#F7F2F3]/85 dark:bg-[#201F20]/85 border border-[#DBC0C3]/45 dark:border-white/10 px-4 py-4 space-y-2"
          >
            <p className="font-quran text-xl sm:text-2xl leading-[1.85] text-[#1C1B1C] dark:text-[#E6E1E2] text-balance">
              ﴿قَدْ جَاءَكُم مِّنَ اللَّهِ نُورٌ وَكِتَابٌ مُّبِينٌ﴾
            </p>
            <footer className="text-xs font-semibold text-[#554245] dark:text-[#DBC0C3]">
              {isAr ? 'سورة المائدة · الآية ١٥' : 'Surah Al-Ma’idah · Verse 15'}
            </footer>
          </motion.blockquote>

          {/* Quiet Typographic Summary of App Pillars */}
          <p className="mt-5 text-[11px] sm:text-xs font-semibold text-[#554245] dark:text-[#DBC0C3] flex flex-wrap items-center justify-center gap-2">
            <span>{isAr ? 'مصحف المدينة' : 'Madina Mushaf'}</span>
            <span aria-hidden="true" className="text-[#6C1530] dark:text-[#FFB2BF]">•</span>
            <span>{isAr ? 'تلاوات خاشعة' : 'Recitations'}</span>
            <span aria-hidden="true" className="text-[#276866] dark:text-[#93D2CF]">•</span>
            <span>{isAr ? 'مواقيت الصلاة والأذان' : 'Prayer & Adhan'}</span>
          </p>
        </div>
      </motion.div>

      {/* Bottom Entry Actions & Progress Track */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, delay: 0.28, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 w-full max-w-sm flex flex-col items-center gap-3.5 pb-1"
      >
        <div
          aria-hidden="true"
          className="w-44 h-1.5 rounded-full bg-[#6C1530]/12 dark:bg-white/12 overflow-hidden"
        >
          <motion.div
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: SPLASH_DURATION_MS / 1000 - 0.2, ease: 'linear' }}
            className={`h-full w-full rounded-full bg-gradient-to-r from-[#6C1530] to-[#276866] dark:from-[#FFB2BF] dark:to-[#93D2CF] ${
              isAr ? 'origin-right' : 'origin-left'
            }`}
          />
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              dismiss();
            }}
            className="min-h-[48px] px-7 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] hover:brightness-105 active:scale-[0.98] text-sm font-bold inline-flex items-center gap-2 shadow-[0_14px_30px_-8px_rgba(108,21,48,0.42)] transition-all cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>{isAr ? 'ابدأ رحلتك في نور' : 'Enter Nour'}</span>
            {isAr ? <ArrowLeft className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
          </button>

          {onEnterMushaf && (
            <button
              type="button"
              onClick={enterDirectlyToMushaf}
              className="min-h-[48px] px-5 rounded-full border border-[#DBC0C3]/65 dark:border-white/15 bg-white/85 dark:bg-[#1C1B1C]/85 backdrop-blur-md hover:bg-[#F8DCDF]/55 dark:hover:bg-white/10 active:scale-[0.98] text-xs sm:text-sm font-bold text-[#276866] dark:text-[#93D2CF] inline-flex items-center gap-2 shadow-xs transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              <BookOpen className="w-4 h-4" />
              <span>{isAr ? 'افتح المصحف' : 'Open Mushaf'}</span>
            </button>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
};
