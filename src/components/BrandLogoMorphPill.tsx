import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppLogoScale, Language } from '../types/nour';
import { getAppLogoSizeClass } from '../services/firebase';

interface BrandLogoMorphPillProps {
  lang: Language;
  appName: string;
  logoSrc: string;
  logoHidden: boolean;
  logoScale?: AppLogoScale;
  paused?: boolean;
  onPress?: () => void;
}

export const BrandLogoMorphPill: React.FC<BrandLogoMorphPillProps> = ({
  lang,
  appName,
  logoSrc,
  logoHidden,
  logoScale,
  paused = false,
  onPress,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [displayText, setDisplayText] = useState(appName);
  const timerRef = useRef<number | null>(null);

  const clearSequenceTimer = useCallback(() => {
    if (timerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const runSequence = useCallback(() => {
    clearSequenceTimer();
    setCollapsed(false);
    setDisplayText('\u00A0');

    const hour = new Date().getHours();
    const greeting =
      lang === 'ar'
        ? hour < 12
          ? 'صباح الخير'
          : 'مساء الخير'
        : hour < 12
        ? 'Good Morning'
        : 'Good Evening';

    let charIndex = 0;

    const eraseNext = () => {
      if (charIndex > 0) {
        charIndex -= 1;
        setDisplayText(greeting.slice(0, charIndex) || '\u00A0');
        timerRef.current = window.setTimeout(eraseNext, 55);
      } else if (!logoHidden) {
        setCollapsed(true);
      } else {
        setDisplayText(appName);
      }
    };

    const typeNext = () => {
      if (charIndex < greeting.length) {
        charIndex += 1;
        setDisplayText(greeting.slice(0, charIndex));
        timerRef.current = window.setTimeout(typeNext, 95);
      } else {
        timerRef.current = window.setTimeout(eraseNext, 4200);
      }
    };

    timerRef.current = window.setTimeout(typeNext, 350);
  }, [appName, clearSequenceTimer, lang, logoHidden]);

  useEffect(() => {
    setDisplayText(appName);
    setCollapsed(false);
  }, [appName, lang]);

  useEffect(() => {
    if (paused) {
      clearSequenceTimer();
      return;
    }
    clearSequenceTimer();
    timerRef.current = window.setTimeout(() => {
      runSequence();
    }, 450);

    return () => {
      clearSequenceTimer();
    };
  }, [clearSequenceTimer, paused, runSequence]);

  const isCollapsedLogoOnly = collapsed && !logoHidden;

  return (
    <button
      id="brand-logo-pill"
      type="button"
      onClick={() => {
        runSequence();
        onPress?.();
      }}
      aria-label={appName}
      className={`inline-flex items-center rounded-full bg-white/86 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_8px_24px_-8px_rgba(108,21,48,0.12)] cursor-pointer active:scale-95 transition-all duration-500 ease-out min-w-0 ${
        isCollapsedLogoOnly ? 'gap-0 px-1.5 py-1.5' : 'gap-2 px-3 py-1.5'
      }`}
    >
      {!logoHidden && (
        <img
          src={logoSrc}
          alt={lang === 'ar' ? 'شعار نور للقرآن الكريم' : 'Nour Quran Companion Logo'}
          referrerPolicy="no-referrer"
          className={`${getAppLogoSizeClass(
            logoScale,
            'headerMobile'
          )} rounded-full object-contain shrink-0 transition-transform duration-500 ease-out ${
            isCollapsedLogoOnly ? 'scale-125' : 'scale-100'
          }`}
        />
      )}
      <span
        className={`font-quran text-lg font-bold text-[#6C1530] dark:text-[#FFB2BF] leading-none inline-block overflow-hidden whitespace-nowrap transition-all duration-300 ${
          isCollapsedLogoOnly ? 'max-w-0 opacity-0' : 'max-w-[9rem] opacity-100'
        }`}
      >
        {displayText}
      </span>
    </button>
  );
};
