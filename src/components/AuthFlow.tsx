import React, { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowLeft, ArrowRight, Check, Eye, EyeOff, Globe, Loader2, MailCheck, Moon, ShieldCheck, Sun } from 'lucide-react';
import { AppLogoScale, AuthStage, CustomIconRecord, Language, NavIconsConfig, ThemeMode } from '../types/nour';
import { t } from '../i18n/translations';
import {
  auth,
  getAppLogoSizeClass,
  mapFirebaseAuthError,
  resetPasswordEmail,
  resolveAppIconSlot,
  signInEmail,
  signInGoogle,
  signUpEmail,
  waitForAuthReady,
} from '../services/firebase';
import { GoogleBrandIcon } from './GoogleBrandIcon';
import crystalBackdropImg from '../assets/images/crystal_player_backdrop_1796480054499.jpg';
import nourAssistantEmblem from '../assets/images/crystal_assistant_icon_1796505104077.jpg';
const nourLogoImg = '/assets/aistudio/1000510656_59c81d11.png';
import onboardingReadImg from '../assets/images/onboarding_read_art_1795615768427.jpg';
import onboardingListenImg from '../assets/images/onboarding_listen_art_1795615769269.jpg';
import onboardingMemorizeImg from '../assets/images/onboarding_memorize_art_1795615768961.jpg';

const ONBOARDING_IMAGES = [
  onboardingReadImg,
  onboardingListenImg,
  onboardingMemorizeImg,
];

interface AuthFlowProps {
  stage: Exclude<AuthStage, 'app'>;
  lang: Language;
  theme: ThemeMode;
  initialEmail?: string;
  initialAuthMode?: 'login' | 'signup';
  initialAuthError?: string | null;
  onToggleLang: () => void;
  onToggleTheme: () => void;
  onChangeStage: (stage: AuthStage) => void;
  onOpenPrivacyPolicy?: () => void;
  onOpenPasswordResetPage?: (prefillEmail: string) => void;
  onContinueReadingWithoutAccount?: () => void;
  logoScale?: AppLogoScale;
  navIcons?: NavIconsConfig;
  customIcons?: CustomIconRecord[];
}

export const AuthFlow: React.FC<AuthFlowProps> = ({
  stage,
  lang,
  theme,
  initialEmail = '',
  initialAuthMode = 'signup',
  initialAuthError = null,
  onToggleLang,
  onToggleTheme,
  onChangeStage,
  onOpenPrivacyPolicy,
  onOpenPasswordResetPage,
  onContinueReadingWithoutAccount,
  logoScale,
  navIcons,
  customIcons,
}) => {
  const copy = t(lang);
  const isAr = lang === 'ar';
  const logoSlot = resolveAppIconSlot(navIcons, customIcons, 'appLogo', nourLogoImg);
  const assistantSlot = resolveAppIconSlot(navIcons, customIcons, 'assistant', nourAssistantEmblem);
  const brandAvatarSrc = !assistantSlot.hidden && assistantSlot.src ? assistantSlot.src : logoSlot.src || nourLogoImg;

  const [slideIdx, setSlideIdx] = useState(0);
  const [mode, setMode] = useState<'login' | 'signup' | 'forgot'>(initialAuthMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [resetCooldown, setResetCooldown] = useState(0);
  const [resetSentTo, setResetSentTo] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'info'; text: string } | null>(
    initialAuthError ? { type: 'error', text: initialAuthError } : null
  );

  useEffect(() => {
    setMode(initialAuthMode);
  }, [initialAuthMode]);

  useEffect(() => {
    if (initialAuthError) {
      setFeedback({ type: 'error', text: initialAuthError });
    }
  }, [initialAuthError]);

  useEffect(() => {
    if (initialEmail && !email) {
      setEmail(initialEmail);
    }
  }, [initialEmail, email]);

  useEffect(() => {
    if (resetCooldown <= 0) return;
    const timer = window.setTimeout(() => setResetCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [resetCooldown]);

  useEffect(() => {
    if (stage !== 'splash') return;
    let cancelled = false;
    const minDelay = new Promise<void>((resolve) => window.setTimeout(resolve, 1100));
    Promise.all([minDelay, waitForAuthReady()]).then(() => {
      if (cancelled) return;
      if (auth.currentUser) {
        onChangeStage('app');
        return;
      }
      try {
        localStorage.removeItem('nour_active_uid_v1');
      } catch {
        // ignore storage errors
      }
      const hasOnboarded = localStorage.getItem('nour_onboarded') === '1';
      onChangeStage(hasOnboarded ? 'auth' : 'onboarding');
    });
    return () => {
      cancelled = true;
    };
  }, [stage, onChangeStage]);

  const slides = [
    { title: copy.onboarding1Title, body: copy.onboarding1Body, img: ONBOARDING_IMAGES[0] },
    { title: copy.onboarding2Title, body: copy.onboarding2Body, img: ONBOARDING_IMAGES[1] },
    { title: copy.onboarding3Title, body: copy.onboarding3Body, img: ONBOARDING_IMAGES[2] },
  ];

  const passwordStrength = (() => {
    let score = 0;
    if (password.length >= 8) score++;
    if (/[A-Z0-9]/.test(password)) score++;
    if (/[^A-Za-z0-9]/.test(password)) score++;
    return score;
  })();

  const finishOnboarding = () => {
    localStorage.setItem('nour_onboarded', '1');
    setMode('signup');
    onChangeStage('auth');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setFeedback({
        type: 'error',
        text: isAr ? 'يرجى إدخال بريد إلكتروني صحيح.' : 'Please enter a valid email address.',
      });
      return;
    }

    setBusy(true);
    try {
      if (mode === 'forgot') {
        await resetPasswordEmail(cleanEmail, lang);
        setResetSentTo(cleanEmail);
        setResetCooldown(60);
        setFeedback({
          type: 'info',
          text: isAr
            ? `تم إرسال رابط استعادة كلمة المرور من «نور» إلى ${cleanEmail}. تحقق من البريد الوارد أو مجلد الرسائل غير المرغوب فيها (Spam).`
            : `A Nour password reset link has been sent to ${cleanEmail}. Check your inbox or Spam folder.`,
        });
      } else if (mode === 'signup') {
        const trimmedName = name.trim();
        if (trimmedName.length < 2) {
          setFeedback({
            type: 'error',
            text: isAr ? 'يرجى إدخال الاسم الكامل (حرفان على الأقل).' : 'Please enter your full name (at least 2 characters).',
          });
          setBusy(false);
          return;
        }
        if (password.length < 6) {
          setFeedback({
            type: 'error',
            text: isAr ? 'كلمة المرور يجب أن تتكون من ٦ أحرف على الأقل.' : 'Password must be at least 6 characters.',
          });
          setBusy(false);
          return;
        }
        if (password !== confirmPassword) {
          setFeedback({
            type: 'error',
            text: isAr ? 'كلمتا المرور غير متطابقتين، يرجى التأكد.' : 'Passwords do not match.',
          });
          setBusy(false);
          return;
        }
        if (!acceptedTerms) {
          setFeedback({
            type: 'error',
            text: isAr ? 'يرجى الموافقة على شروط الاستخدام وسياسة الخصوصية أولاً.' : 'Please accept the terms and privacy policy first.',
          });
          setBusy(false);
          return;
        }
        const res = await signUpEmail(trimmedName, cleanEmail, password, lang);
        if (res.verificationSent) {
          setFeedback({
            type: 'info',
            text: isAr
              ? 'تم إنشاء الحساب وإرسال رسالة التأكيد باسم «نور» إلى بريدك الإلكتروني.'
              : 'Account created! A Nour verification email has been sent.',
          });
        } else {
          setFeedback({
            type: 'error',
            text:
              res.verificationError ||
              (isAr
                ? 'تم إنشاء الحساب لكن تعذر إرسال رسالة التفعيل تلقائياً. يمكنك إعادة الإرسال من داخل التطبيق.'
                : 'Account created, but automatic verification email failed. You can resend it inside the app.'),
          });
        }
      } else {
        await signInEmail(cleanEmail, password, lang);
      }
    } catch (err) {
      setFeedback({ type: 'error', text: mapFirebaseAuthError(err, lang) });
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    setFeedback(null);
    setGoogleBusy(true);
    try {
      const cred = await signInGoogle(lang);
      if (Capacitor.isNativePlatform() && !cred) {
        setFeedback({
          type: 'info',
          text: isAr
            ? 'تم فتح المتصفح لإكمال تسجيل الدخول بحساب Google، ثم العودة للتطبيق.'
            : 'Your browser opened to complete Google Sign-In and return to the app.',
        });
      }
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      const msg = err instanceof Error ? err.message : String(err);
      if (code === 'auth/cancelled-popup-request' || msg.includes('cancelled-popup-request')) {
        return;
      }
      setFeedback({ type: 'error', text: mapFirebaseAuthError(err, lang) });
    } finally {
      setGoogleBusy(false);
    }
  };

  if (stage === 'splash') {
    return (
      <div className="relative min-h-screen bg-[#FDF8F9] dark:bg-[#141314] text-[#1C1B1C] dark:text-[#E6E1E2] flex flex-col items-center justify-center p-6 overflow-hidden">
        <div className="fixed inset-0 -z-10 pointer-events-none select-none overflow-hidden" aria-hidden="true">
          <img
            src={crystalBackdropImg}
            alt=""
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover opacity-35 dark:opacity-20 scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#FDF8F9]/80 via-[#FDF8F9]/75 to-[#F7F2F3]/92 dark:from-[#141314]/88 dark:via-[#141314]/84 dark:to-[#1C1B1C]/95 backdrop-blur-sm" />
        </div>
        <motion.div
          initial={{ opacity: 0, scale: 0.92 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.45 }}
          className="flex flex-col items-center text-center gap-5"
        >
          {!logoSlot.hidden && (
            <div className={`${getAppLogoSizeClass(logoScale, 'splash')} rounded-full border-4 border-white dark:border-[#2B292B] bg-gradient-to-br from-[#F8DCDF] via-white to-[#AEEEEB]/55 dark:from-[#8A2D46]/45 dark:via-[#1C1B1C] dark:to-[#00504E]/45 p-3 flex items-center justify-center shadow-[0_16px_40px_-10px_rgba(108,21,48,0.28)]`}>
              <img
                src={logoSlot.src || nourLogoImg}
                alt={isAr ? 'شعار نور للقرآن الكريم' : 'Nour Quran Companion Logo'}
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain"
              />
            </div>
          )}
          <h2 className="font-quran text-5xl font-bold tracking-tight text-[#6C1530] dark:text-[#FFB2BF]">
            {copy.appName}
          </h2>
          <p className="text-sm text-[#554245] dark:text-[#DBC0C3] max-w-xs">{copy.appTagline}</p>
          <div className="w-8 h-8 rounded-full border-2 border-[#6C1530]/20 dark:border-[#FFB2BF]/20 border-t-[#6C1530] dark:border-t-[#FFB2BF] animate-spin mt-1" />
        </motion.div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden flex flex-col justify-between px-5 py-6 pt-safe pb-safe text-[#1C1B1C] dark:text-[#E6E1E2] selection:bg-[#8A2D46] selection:text-white">
      {/* Atmospheric Crystal Backdrop */}
      <div className="fixed inset-0 -z-10 pointer-events-none select-none overflow-hidden" aria-hidden="true">
        <img
          src={crystalBackdropImg}
          alt=""
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover opacity-55 dark:opacity-25 scale-105"
        />
        <div className="absolute inset-0 bg-[#FDF8F9]/62 dark:bg-[#141314]/84 backdrop-blur-sm" />
        <div className="absolute -top-24 -start-20 w-80 h-80 rounded-full bg-[#F8DCDF]/60 dark:bg-[#8A2D46]/20 blur-3xl" />
        <div className="absolute -bottom-24 -end-20 w-96 h-96 rounded-full bg-[#AEEEEB]/45 dark:bg-[#00504E]/22 blur-3xl" />
      </div>

      {/* Top Auth Bar: Frosted Crystal Brand + Language & Theme Controls */}
      <header className="w-full max-w-5xl mx-auto flex items-center justify-between gap-3">
        <div className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-white/85 dark:bg-[#1C1B1C]/85 backdrop-blur-md border border-white/90 dark:border-white/12 shadow-sm shrink-0">
          {!logoSlot.hidden && (
            <img
              src={brandAvatarSrc}
              alt={isAr ? 'شعار نور' : 'Nour Logo'}
              referrerPolicy="no-referrer"
              className={`${getAppLogoSizeClass(logoScale, 'headerMobile')} rounded-full object-cover shrink-0`}
            />
          )}
          <span className="font-quran text-xl font-bold text-[#1C1B1C] dark:text-[#E6E1E2] leading-none whitespace-nowrap">
            {copy.appName}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleLang}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white/85 dark:bg-[#1C1B1C]/85 backdrop-blur-md border border-white/90 dark:border-white/12 text-[#1C1B1C] dark:text-[#E6E1E2] shadow-sm hover:bg-white dark:hover:bg-[#2B292B] transition-colors whitespace-nowrap shrink-0"
          >
            <Globe className="w-4 h-4 text-[#6C1530] dark:text-[#FFB2BF] shrink-0" aria-hidden="true" />
            <span className="text-xs font-medium">{isAr ? 'English' : 'العربية'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={copy.themeLabel}
            className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-white/85 dark:bg-[#1C1B1C]/85 backdrop-blur-md border border-white/90 dark:border-white/12 text-[#6C1530] dark:text-[#FFB2BF] shadow-sm hover:bg-white dark:hover:bg-[#2B292B] transition-colors shrink-0"
          >
            {theme === 'light' ? (
              <Moon className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Sun className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="my-auto py-6 flex items-center justify-center">
        {stage === 'onboarding' ? (
          <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 gap-7 items-center rounded-[2rem] bg-white/85 dark:bg-[#0F0E0F]/85 backdrop-blur-xl border border-white/95 dark:border-white/12 p-6 sm:p-9 shadow-[0_24px_60px_-15px_rgba(108,21,48,0.16)] dark:shadow-[0_24px_60px_-15px_rgba(0,0,0,0.68)]">
            <div className="lg:col-span-6">
              <div className="aspect-[4/3] w-full rounded-2xl overflow-hidden bg-[#F7F2F3] dark:bg-[#1C1B1C] border border-[#DBC0C3]/45 dark:border-white/10">
                <AnimatePresence mode="wait">
                  <motion.img
                    key={slideIdx}
                    src={slides[slideIdx].img}
                    alt={slides[slideIdx].title}
                    referrerPolicy="no-referrer"
                    initial={{ opacity: 0.35, scale: 1.02 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0.35 }}
                    transition={{ duration: 0.25 }}
                    className="w-full h-full object-cover"
                  />
                </AnimatePresence>
              </div>
            </div>

            <div className="lg:col-span-6 flex flex-col justify-between gap-6">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#276866] dark:text-[#93D2CF] tabular-nums">
                  {slideIdx + 1} / {slides.length}
                </span>
                <button
                  type="button"
                  onClick={finishOnboarding}
                  className="text-xs font-semibold text-[#554245] dark:text-[#DBC0C3] hover:text-[#6C1530] dark:hover:text-[#FFB2BF] min-h-[36px] px-2 transition-colors"
                >
                  {copy.skip}
                </button>
              </div>

              <div className="space-y-3">
                <h2 className="font-quran text-2xl sm:text-3xl font-bold leading-snug text-[#1C1B1C] dark:text-[#E6E1E2] text-balance">
                  {slides[slideIdx].title}
                </h2>
                <p className="text-sm sm:text-base text-[#554245] dark:text-[#DBC0C3] leading-relaxed">
                  {slides[slideIdx].body}
                </p>
              </div>

              <div className="flex items-center gap-2">
                {slides.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    aria-label={`Slide ${idx + 1}`}
                    onClick={() => setSlideIdx(idx)}
                    className={`h-2 rounded-full transition-all ${
                      slideIdx === idx
                        ? 'w-8 bg-[#6C1530] dark:bg-[#FFB2BF]'
                        : 'w-2.5 bg-[#6C1530]/20 dark:bg-[#FFB2BF]/25'
                    }`}
                  />
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  if (slideIdx < slides.length - 1) setSlideIdx(slideIdx + 1);
                  else finishOnboarding();
                }}
                className="w-full min-h-[48px] px-6 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] font-semibold text-sm flex items-center justify-center gap-2 shadow-[0_12px_28px_-6px_rgba(108,21,48,0.35)] hover:opacity-95 active:scale-[0.98] transition-all"
              >
                <span>{slideIdx < slides.length - 1 ? copy.next : copy.startNow}</span>
                {isAr ? <ArrowLeft className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
              </button>
              {onContinueReadingWithoutAccount && (
                <button
                  type="button"
                  onClick={() => {
                    try {
                      localStorage.setItem('nour_onboarded', '1');
                    } catch {
                      // ignore storage errors
                    }
                    onContinueReadingWithoutAccount();
                  }}
                  className="w-full min-h-[44px] px-5 rounded-full bg-[#F7F2F3] dark:bg-[#1C1B1C] border border-[#DBC0C3]/65 dark:border-white/15 text-[#276866] dark:text-[#93D2CF] font-semibold text-xs sm:text-sm hover:bg-[#AEEEEB]/30 dark:hover:bg-[#00504E]/35 transition-colors"
                >
                  {isAr ? 'قراءة القرآن بدون حساب (المصحف والتفسير)' : 'Read Quran Without an Account'}
                </button>
              )}
            </div>
          </div>
        ) : (
          <article className="w-full max-w-md lg:max-w-4xl rounded-[2rem] bg-white/85 dark:bg-[#0F0E0F]/85 backdrop-blur-xl border border-white/95 dark:border-white/12 shadow-[0_24px_60px_-15px_rgba(108,21,48,0.16)] dark:shadow-[0_24px_60px_-15px_rgba(0,0,0,0.68)] p-6 sm:p-7 lg:p-8 grid grid-cols-1 lg:grid-cols-12 gap-7 items-stretch">
            {/* Desktop Crystal Plum Sanctuary Showcase */}
            <div className="hidden lg:flex lg:col-span-5 flex-col justify-between rounded-2xl hero-emerald-surface text-white p-7 relative overflow-hidden border border-white/15">
              <div className="pointer-events-none absolute inset-2.5 rounded-xl border border-white/15" aria-hidden="true" />
              <div className="space-y-3.5 relative z-10">
                <p className="text-xs font-semibold text-[#AEEEEB]">{copy.appTagline}</p>
                <h2 className="font-quran text-3xl leading-[1.85] text-white">
                  ﴿إِنَّ هَٰذَا الْقُرْآنَ يَهْدِي لِلَّتِي هِيَ أَقْوَمُ﴾
                </h2>
                <p className="text-xs text-[#FFA8B9]">
                  {isAr ? 'سورة الإسراء · الآية ٩' : 'Surah Al-Isra · Verse 9'}
                </p>
              </div>
              <div className="rounded-xl overflow-hidden border border-white/20 aspect-[4/3] relative z-10 shadow-md">
                <img
                  src={ONBOARDING_IMAGES[0]}
                  alt={isAr ? 'مصحف القرآن الكريم — قراءة القرآن بتدبر وخشوع' : 'Holy Quran Mushaf'}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>

            {/* Crystal Auth Form Panel */}
            <div className="lg:col-span-7 flex flex-col justify-center gap-4">
              <div className="flex flex-col gap-0.5 text-start">
                <h1 className="font-quran text-[26px] sm:text-[30px] leading-[1.35] font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                  {mode === 'login'
                    ? isAr
                      ? 'أهلاً بك في نور'
                      : 'Welcome to Nour'
                    : mode === 'signup'
                    ? copy.createAccount
                    : copy.forgotPassword}
                </h1>
                <p className="text-sm text-[#554245] dark:text-[#DBC0C3]">
                  {mode === 'forgot'
                    ? isAr
                      ? 'أدخل بريدك الإلكتروني وسنرسل لك رسالة باسم «نور» لإعادة تعيين كلمة المرور.'
                      : 'Enter your email and we will send you a Nour password reset link.'
                    : isAr
                    ? 'رفيقك المتكامل للقرآن الكريم'
                    : copy.appTagline}
                </p>
              </div>

              {/* Teal Segmented Mode Switcher */}
              {mode !== 'forgot' && (
                <div
                  role="tablist"
                  aria-label={isAr ? 'وضع الحساب' : 'Account Mode'}
                  className="grid grid-cols-2 gap-1 p-1 rounded-full bg-[#F1EDEE]/85 dark:bg-[#201F20]/85 border border-[#DBC0C3]/40 dark:border-white/10"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'login'}
                    onClick={() => {
                      setMode('login');
                      setFeedback(null);
                      setResetSentTo(null);
                    }}
                    className={`min-h-[40px] py-2 px-3 rounded-full text-xs font-medium text-center transition-all whitespace-nowrap ${
                      mode === 'login'
                        ? 'bg-[#276866] dark:bg-[#93D2CF] text-white dark:text-[#003736] shadow-xs'
                        : 'text-[#554245] dark:text-[#DBC0C3] hover:text-[#1C1B1C] dark:hover:text-white'
                    }`}
                  >
                    {copy.signIn}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'signup'}
                    onClick={() => {
                      setMode('signup');
                      setFeedback(null);
                      setResetSentTo(null);
                    }}
                    className={`min-h-[40px] py-2 px-3 rounded-full text-xs font-medium text-center transition-all whitespace-nowrap ${
                      mode === 'signup'
                        ? 'bg-[#276866] dark:bg-[#93D2CF] text-white dark:text-[#003736] shadow-xs'
                        : 'text-[#554245] dark:text-[#DBC0C3] hover:text-[#1C1B1C] dark:hover:text-white'
                    }`}
                  >
                    {copy.createAccount}
                  </button>
                </div>
              )}

              {feedback && (
                <div
                  role={feedback.type === 'error' ? 'alert' : 'status'}
                  className={`rounded-2xl px-4 py-3 text-xs font-medium border space-y-2 ${
                    feedback.type === 'error'
                      ? 'bg-[#FFDAD6]/80 dark:bg-[#93000A]/40 border-[#BA1A1A]/35 text-[#BA1A1A] dark:text-[#FFB4AB]'
                      : 'bg-[#AEEEEB]/45 dark:bg-[#00504E]/45 border-[#276866]/30 text-[#276866] dark:text-[#93D2CF]'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    {feedback.type === 'info' && <MailCheck className="w-4 h-4 shrink-0 mt-0.5" />}
                    <span>{feedback.text}</span>
                  </div>
                  {feedback.type === 'error' &&
                    mode === 'signup' &&
                    (feedback.text.includes('مسجل مسبقاً') || feedback.text.includes('already registered')) && (
                      <button
                        type="button"
                        onClick={() => {
                          setMode('login');
                          setFeedback(null);
                        }}
                        className="text-xs font-bold underline text-[#6C1530] dark:text-[#FFB2BF]"
                      >
                        {isAr ? 'تسجيل الدخول بهذا البريد الآن' : 'Sign in with this email instead'}
                      </button>
                    )}
                  {feedback.type === 'error' &&
                    mode === 'login' &&
                    (feedback.text.includes('غير صحيحة') || feedback.text.includes('Incorrect')) && (
                      <button
                        type="button"
                        onClick={() => {
                          setMode('forgot');
                          setFeedback(null);
                        }}
                        className="text-xs font-bold underline text-[#6C1530] dark:text-[#FFB2BF]"
                      >
                        {isAr ? 'استعادة كلمة المرور عبر البريد' : 'Reset password via email'}
                      </button>
                    )}
                </div>
              )}

              {mode === 'signup' && (
                <div className="rounded-2xl bg-[#AEEEEB]/30 dark:bg-[#00504E]/35 border border-[#276866]/25 dark:border-[#93D2CF]/20 px-3.5 py-2.5 flex items-start gap-2.5 text-[11px] leading-relaxed text-[#2E6E6C] dark:text-[#93D2CF]">
                  <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-[#276866] dark:text-[#93D2CF]" />
                  <span>
                    {isAr
                      ? 'حسابك يفتح لك المزامنة السحابية للختمة والعلامات، المساعد الذكي «نور» (١٠ نقاط تتجدد بعد ١٧ ساعة من الاستهلاك)، والدعم المباشر.'
                      : 'Your account unlocks cloud sync, Nour Smart Assistant (10 pts · 17h cooldown), and live support.'}
                  </span>
                </div>
              )}

              {/* Auth Form */}
              <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
                {mode === 'signup' && (
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="authName"
                      className="text-sm font-semibold text-[#1C1B1C] dark:text-[#E6E1E2]"
                    >
                      {copy.fullName}
                    </label>
                    <input
                      id="authName"
                      type="text"
                      required
                      minLength={2}
                      maxLength={80}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={isAr ? 'مثال: محمد عبدالله' : 'e.g. Muhammad Ali'}
                      className="w-full min-h-[46px] px-4 py-3 rounded-2xl bg-[#F7F2F3]/90 dark:bg-[#1C1B1C]/90 border border-[#DBC0C3]/55 dark:border-white/12 text-sm text-[#1C1B1C] dark:text-[#E6E1E2] placeholder:text-[#554245]/70 dark:placeholder:text-[#DBC0C3]/55 focus:outline-none focus:border-[#6C1530] dark:focus:border-[#FFB2BF] transition-colors"
                    />
                  </div>
                )}

                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="authEmail"
                    className="text-sm font-semibold text-[#1C1B1C] dark:text-[#E6E1E2]"
                  >
                    {copy.email}
                  </label>
                  <input
                    id="authEmail"
                    type="email"
                    dir="ltr"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full min-h-[46px] px-4 py-3 rounded-2xl bg-[#F7F2F3]/90 dark:bg-[#1C1B1C]/90 border border-[#DBC0C3]/55 dark:border-white/12 text-sm text-[#1C1B1C] dark:text-[#E6E1E2] placeholder:text-[#554245]/70 dark:placeholder:text-[#DBC0C3]/55 text-left focus:outline-none focus:border-[#6C1530] dark:focus:border-[#FFB2BF] transition-colors"
                  />
                </div>

                {mode !== 'forgot' && (
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="authPassword"
                      className="text-sm font-semibold text-[#1C1B1C] dark:text-[#E6E1E2]"
                    >
                      {copy.password}
                    </label>
                    <div className="relative flex items-center">
                      <input
                        id="authPassword"
                        type={showPass ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full min-h-[46px] ps-4 pe-12 py-3 rounded-2xl bg-[#F7F2F3]/90 dark:bg-[#1C1B1C]/90 border border-[#DBC0C3]/55 dark:border-white/12 text-sm text-[#1C1B1C] dark:text-[#E6E1E2] placeholder:text-[#554245]/70 dark:placeholder:text-[#DBC0C3]/55 focus:outline-none focus:border-[#6C1530] dark:focus:border-[#FFB2BF] transition-colors"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPass(!showPass)}
                        aria-label={showPass ? (isAr ? 'إخفاء كلمة المرور' : 'Hide password') : isAr ? 'إظهار كلمة المرور' : 'Show password'}
                        className="absolute end-2 w-9 h-9 rounded-full text-[#554245] dark:text-[#DBC0C3] hover:text-[#6C1530] dark:hover:text-[#FFB2BF] inline-flex items-center justify-center transition-colors"
                      >
                        {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>

                    {mode === 'login' && (
                      <div className="flex justify-start pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            if (onOpenPasswordResetPage) {
                              onOpenPasswordResetPage(email.trim());
                            } else {
                              setMode('forgot');
                              setFeedback(null);
                              setResetSentTo(null);
                            }
                          }}
                          className="text-xs font-medium text-[#6C1530] dark:text-[#FFB2BF] hover:underline"
                        >
                          {copy.forgotPassword}
                        </button>
                      </div>
                    )}

                    {mode === 'signup' && (
                      <div className="space-y-2.5 pt-2">
                        <div className="flex flex-col gap-1">
                          <label
                            htmlFor="authConfirmPassword"
                            className="text-sm font-semibold text-[#1C1B1C] dark:text-[#E6E1E2]"
                          >
                            {isAr ? 'تأكيد كلمة المرور' : 'Confirm Password'}
                          </label>
                          <input
                            id="authConfirmPassword"
                            type={showPass ? 'text' : 'password'}
                            required
                            minLength={6}
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            placeholder="••••••••"
                            className="w-full min-h-[46px] px-4 py-3 rounded-2xl bg-[#F7F2F3]/90 dark:bg-[#1C1B1C]/90 border border-[#DBC0C3]/55 dark:border-white/12 text-sm text-[#1C1B1C] dark:text-[#E6E1E2] placeholder:text-[#554245]/70 dark:placeholder:text-[#DBC0C3]/55 focus:outline-none focus:border-[#6C1530] dark:focus:border-[#FFB2BF] transition-colors"
                          />
                        </div>

                        {(password.length > 0 || confirmPassword.length > 0) && (
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between text-[11px] text-[#554245] dark:text-[#DBC0C3]">
                              <span>{copy.passwordStrength}</span>
                              <span>{passwordStrength >= 3 ? copy.strong : passwordStrength === 2 ? copy.medium : copy.weak}</span>
                            </div>
                            <div className="grid grid-cols-3 gap-1.5 h-1.5">
                              {[1, 2, 3].map((step) => (
                                <div
                                  key={step}
                                  className={`rounded-full ${
                                    passwordStrength >= step
                                      ? passwordStrength >= 3
                                        ? 'bg-[#276866] dark:bg-[#93D2CF]'
                                        : passwordStrength === 2
                                        ? 'bg-[#8A2D46] dark:bg-[#FFA8B9]'
                                        : 'bg-[#BA1A1A] dark:bg-[#FFB4AB]'
                                      : 'bg-[#DBC0C3]/40 dark:bg-white/12'
                                  }`}
                                />
                              ))}
                            </div>
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px]">
                              <span
                                className={
                                  password.length >= 6
                                    ? 'text-[#276866] dark:text-[#93D2CF] font-semibold'
                                    : 'text-[#554245] dark:text-[#DBC0C3]'
                                }
                              >
                                {password.length >= 6 ? '✓ ' : '• '}
                                {isAr ? '٦ أحرف على الأقل' : 'At least 6 characters'}
                              </span>
                              {confirmPassword.length > 0 && (
                                <span
                                  className={
                                    password === confirmPassword
                                      ? 'text-[#276866] dark:text-[#93D2CF] font-semibold'
                                      : 'text-[#BA1A1A] dark:text-[#FFB4AB] font-semibold'
                                  }
                                >
                                  {password === confirmPassword
                                    ? isAr
                                      ? '✓ متطابقتان'
                                      : '✓ Passwords match'
                                    : isAr
                                    ? '✕ غير متطابقتين'
                                    : '✕ Do not match'}
                                </span>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {mode === 'signup' && (
                  <div className="flex items-start gap-2.5 text-xs py-1">
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={acceptedTerms}
                      onClick={() => setAcceptedTerms(!acceptedTerms)}
                      className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                        acceptedTerms
                          ? 'bg-[#6C1530] dark:bg-[#FFB2BF] border-[#6C1530] dark:border-[#FFB2BF] text-white dark:text-[#620C29]'
                          : 'border-[#DBC0C3] dark:border-white/20 bg-[#F7F2F3] dark:bg-[#1C1B1C]'
                      }`}
                    >
                      {acceptedTerms && <Check className="w-3.5 h-3.5" />}
                    </button>
                    <span className="leading-relaxed text-[#554245] dark:text-[#DBC0C3]">
                      <button
                        type="button"
                        onClick={() => setAcceptedTerms(!acceptedTerms)}
                        className="text-start"
                      >
                        {copy.acceptTerms}
                      </button>
                      {onOpenPrivacyPolicy && (
                        <>
                          {' '}
                          <button
                            type="button"
                            onClick={onOpenPrivacyPolicy}
                            className="font-bold text-[#6C1530] dark:text-[#FFB2BF] underline"
                          >
                            {isAr ? '(سياسة الخصوصية)' : '(Privacy Policy)'}
                          </button>
                        </>
                      )}
                    </span>
                  </div>
                )}

                {/* Primary Plum Submit CTA */}
                <button
                  type="submit"
                  disabled={busy || (mode === 'forgot' && resetCooldown > 0)}
                  className="w-full min-h-[48px] py-3.5 px-6 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] text-sm font-medium shadow-[0_12px_28px_-6px_rgba(108,21,48,0.35)] hover:opacity-95 active:scale-[0.98] disabled:opacity-60 transition-all flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>
                    {mode === 'login'
                      ? copy.signIn
                      : mode === 'signup'
                      ? copy.createAccount
                      : resetCooldown > 0
                      ? isAr
                        ? `إعادة الإرسال بعد ${resetCooldown} ثانية`
                        : `Resend in ${resetCooldown}s`
                      : resetSentTo
                      ? isAr
                        ? 'إعادة إرسال رابط الاستعادة'
                        : 'Resend Reset Link'
                      : copy.resetPassword}
                  </span>
                </button>
              </form>

              {mode === 'forgot' ? (
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setFeedback(null);
                    setResetSentTo(null);
                  }}
                  className="min-h-[40px] text-xs font-semibold text-[#276866] dark:text-[#93D2CF] text-center hover:underline"
                >
                  {copy.backToLogin}
                </button>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {/* Google Sign-In */}
                  <button
                    type="button"
                    disabled={busy || googleBusy}
                    onClick={handleGoogle}
                    className="w-full min-h-[48px] py-3 px-6 rounded-full bg-[#F7F2F3]/90 dark:bg-[#1C1B1C]/90 border border-[#DBC0C3]/55 dark:border-white/12 text-[#1C1B1C] dark:text-[#E6E1E2] text-sm font-medium inline-flex items-center justify-center gap-2.5 hover:bg-[#F1EDEE] dark:hover:bg-[#2B292B] active:scale-[0.98] disabled:opacity-60 transition-all whitespace-nowrap"
                  >
                    {googleBusy ? (
                      <Loader2 className="w-5 h-5 animate-spin text-[#6C1530] dark:text-[#FFB2BF] shrink-0" />
                    ) : (
                      <GoogleBrandIcon className="w-5 h-5 shrink-0" />
                    )}
                    <span>
                      {googleBusy
                        ? isAr
                          ? 'جاري تسجيل الدخول عبر Google...'
                          : 'Signing in with Google...'
                        : isAr
                        ? 'المتابعة بحساب Google'
                        : copy.continueWithGoogle}
                    </span>
                  </button>

                  {onContinueReadingWithoutAccount && (
                    <button
                      type="button"
                      onClick={onContinueReadingWithoutAccount}
                      className="w-full min-h-[44px] py-2.5 px-5 rounded-full bg-[#AEEEEB]/30 dark:bg-[#00504E]/35 border border-[#276866]/25 dark:border-[#93D2CF]/25 text-[#276866] dark:text-[#93D2CF] text-xs sm:text-sm font-semibold hover:bg-[#AEEEEB]/45 dark:hover:bg-[#00504E]/50 transition-colors"
                    >
                      {isAr ? 'قراءة القرآن بدون حساب (المصحف والتفسير فقط)' : 'Read Quran Without an Account (Reading Only)'}
                    </button>
                  )}
                </div>
              )}
            </div>
          </article>
        )}
      </main>

      <footer className="flex justify-center pt-2">
        <span className="text-xs font-medium text-[#554245] dark:text-[#DBC0C3]">
          {isAr ? 'نور — رفيق القرآن الكريم' : 'Nour — Quran Companion'}
        </span>
      </footer>
    </div>
  );
};
