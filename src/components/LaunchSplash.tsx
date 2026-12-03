import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowLeft, ArrowRight, BookOpen } from 'lucide-react';
import { CustomIconRecord, Language, NavIconsConfig } from '../types/nour';
import { resolveAppIconSlot } from '../services/firebase';
import openingMihrabUrl from '../assets/images/nour_opening_mihrab_1796313688079.jpg';

const SPLASH_EMBLEM = '/src/assets/images/nour_logo.png';
const SPLASH_DURATION_MS = 3000;

interface LaunchSplashProps {
  lang: Language;
  navIcons?: NavIconsConfig;
  customIcons?: CustomIconRecord[];
  onFinish: () => void;
  onEnterMushaf?: () => void;
}

export const LaunchSplash: React.FC<LaunchSplashProps> = ({
  lang,
  navIcons,
  customIcons,
  onFinish,
  onEnterMushaf,
}) => {
  const logoSlot = resolveAppIconSlot(navIcons, customIcons, 'appLogo', SPLASH_EMBLEM);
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
      className="fixed inset-0 z-[100] flex flex-col items-center justify-between px-4 sm:px-8 py-7 sm:py-10 pt-safe pb-safe select-none overflow-hidden bg-[#052318] text-[#f7f3ea]"
    >
      {/* Architectural Mihrab Sanctuary Photo + Measured Emerald Scrim */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {!backdropFailed && (
          <motion.img
            src={openingMihrabUrl}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setBackdropFailed(true)}
            initial={{ scale: 1.07, opacity: 0.45 }}
            animate={{ scale: 1, opacity: 0.52 }}
            transition={{ duration: 2.8, ease: [0.16, 1, 0.3, 1] }}
            className="w-full h-full object-cover object-center"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-[#041d14]/92 via-[#093e2c]/82 to-[#041b13]/96" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_38%,rgba(201,164,76,0.22)_0%,transparent_58%)]" />
      </div>

      {/* Top Basmalah & Hijri Chronology */}
      <motion.header
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 w-full max-w-2xl flex flex-col items-center gap-1.5 pt-2 text-center"
      >
        <p className="font-quran text-xl sm:text-2xl text-[#f4e6c2] tracking-wide">
          بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ
        </p>
        {hijriDate && (
          <p className="text-[11px] sm:text-xs font-medium text-[#c9a44c]/90">
            {hijriDate}
          </p>
        )}
      </motion.header>

      {/* Center Architectural Sanctuary Arch Frame */}
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 w-full max-w-xl mx-auto rounded-t-[110px] rounded-b-3xl border border-[#c9a44c]/45 bg-[#06291d]/72 backdrop-blur-md px-6 sm:px-10 py-8 sm:py-10 text-center shadow-2xl"
      >
        {/* Inner Arch Hairline */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-2.5 rounded-t-[100px] rounded-b-2xl border border-[#c9a44c]/22"
        />

        <div className="relative z-10 flex flex-col items-center">
          {/* Emblem Medallion */}
          {!logoSlot.hidden && (
            <motion.div
              initial={{ opacity: 0, scale: 0.88 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.6, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
              className="relative mb-5 w-28 h-28 sm:w-32 sm:h-32 rounded-full border border-[#c9a44c]/55 bg-[#0a3c2b]/85 p-3 flex items-center justify-center shadow-[0_0_38px_rgba(201,164,76,0.24)]"
            >
              {!logoFailed && logoSlot.src ? (
                <img
                  src={logoSlot.src}
                  alt={isAr ? 'شعار نور للقرآن الكريم' : 'Nour Quran Companion Logo'}
                  referrerPolicy="no-referrer"
                  onError={() => setLogoFailed(true)}
                  className="w-full h-full object-contain drop-shadow-[0_0_16px_rgba(253,250,243,0.35)]"
                />
              ) : (
                <span className="font-quran text-4xl font-bold text-[#f7f3ea]">نور</span>
              )}
            </motion.div>
          )}

          {/* Brand Wordmark & Dynamic Spiritual Greeting */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.14, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-1.5"
          >
            <h1 className="font-quran text-5xl sm:text-6xl font-bold tracking-tight text-[#f7f3ea] leading-none">
              {isAr ? 'نور' : 'Nour'}
            </h1>
            <p className="text-sm sm:text-base font-semibold text-[#e8c872]">
              {timeGreeting}
            </p>
          </motion.div>

          {/* Ornamental Gold Divider */}
          <motion.div
            initial={{ opacity: 0, scaleX: 0.55 }}
            animate={{ opacity: 1, scaleX: 1 }}
            transition={{ duration: 0.55, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="my-5 flex items-center gap-3 w-48"
            aria-hidden="true"
          >
            <span className="flex-1 h-px bg-gradient-to-l from-[#c9a44c]/70 to-transparent" />
            <span className="w-2 h-2 rotate-45 border border-[#c9a44c] bg-[#c9a44c]/35" />
            <span className="flex-1 h-px bg-gradient-to-r from-[#c9a44c]/70 to-transparent" />
          </motion.div>

          {/* Featured Quranic Verse of Light */}
          <motion.blockquote
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-2 max-w-md"
          >
            <p className="font-quran text-xl sm:text-2xl leading-[1.85] text-[#fdfaf3] text-balance">
              ﴿قَدْ جَاءَكُم مِّنَ اللَّهِ نُورٌ وَكِتَابٌ مُّبِينٌ﴾
            </p>
            <footer className="text-xs text-[#f4e6c2]/75">
              {isAr ? 'سورة المائدة · الآية ١٥' : 'Surah Al-Ma’idah · Verse 15'}
            </footer>
          </motion.blockquote>

          {/* Quiet Typographic Summary of App Pillars */}
          <p className="mt-5 text-[11px] sm:text-xs text-[#d6e4dd]/80 flex flex-wrap items-center justify-center gap-2">
            <span>{isAr ? 'مصحف المدينة' : 'Madina Mushaf'}</span>
            <span aria-hidden="true" className="text-[#c9a44c]">·</span>
            <span>{isAr ? 'تلاوات خاشعة' : 'Recitations'}</span>
            <span aria-hidden="true" className="text-[#c9a44c]">·</span>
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
          className="w-44 h-1 rounded-full bg-[#f7f3ea]/15 overflow-hidden"
        >
          <motion.div
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: SPLASH_DURATION_MS / 1000 - 0.2, ease: 'linear' }}
            className={`h-full w-full rounded-full bg-gradient-to-r from-[#c9a44c] via-[#f0d88b] to-[#c9a44c] ${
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
            className="min-h-[46px] px-7 rounded-full bg-[#c9a44c] text-[#17211d] hover:brightness-105 active:scale-[0.98] text-sm font-bold inline-flex items-center gap-2 shadow-lg transition-all cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>{isAr ? 'ابدأ رحلتك في نور' : 'Enter Nour'}</span>
            {isAr ? <ArrowLeft className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
          </button>

          {onEnterMushaf && (
            <button
              type="button"
              onClick={enterDirectlyToMushaf}
              className="min-h-[46px] px-5 rounded-full border border-[#c9a44c]/55 bg-[#06291d]/75 hover:bg-[#0b3e2c] active:scale-[0.98] text-xs sm:text-sm font-semibold text-[#f7f3ea] inline-flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              <BookOpen className="w-4 h-4 text-[#c9a44c]" />
              <span>{isAr ? 'افتح المصحف' : 'Open Mushaf'}</span>
            </button>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
};
