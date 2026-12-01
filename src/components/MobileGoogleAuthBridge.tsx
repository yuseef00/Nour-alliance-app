import React, { useEffect, useState } from 'react';
import { getRedirectResult, signInWithPopup, signInWithRedirect } from 'firebase/auth';
import { ArrowRight, CheckCircle2, ExternalLink, Loader2, ShieldCheck } from 'lucide-react';
import { Language } from '../types/nour';
import {
  auth,
  extractGoogleOAuthRedirectUrl,
  googleProvider,
  mapFirebaseAuthError,
} from '../services/firebase';
import { GoogleBrandIcon } from './GoogleBrandIcon';

const SPLASH_EMBLEM = '/src/assets/images/nour_logo.png';

function buildAndroidIntentUrl(deepLink: string): string {
  const withoutScheme = deepLink.replace(/^nourapp:\/\//i, '');
  return `intent://${withoutScheme}#Intent;scheme=nourapp;package=com.nourquran.app;end`;
}

export const MobileGoogleAuthBridge: React.FC = () => {
  const [lang] = useState<Language>(() => {
    if (typeof window === 'undefined') return 'ar';
    const paramLang = new URLSearchParams(window.location.search).get('lang');
    if (paramLang === 'en') return 'en';
    if (paramLang === 'ar') return 'ar';
    return localStorage.getItem('nour_lang') === 'en' ? 'en' : 'ar';
  });

  const [busy, setBusy] = useState(true);
  const [deepLinkUrl, setDeepLinkUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await getRedirectResult(auth);
        if (cancelled) return;
        if (res) {
          const link = extractGoogleOAuthRedirectUrl(res);
          if (link) {
            setDeepLinkUrl(link);
            window.location.href = link;
            return;
          }
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(mapFirebaseAuthError(err, lang));
        }
      } finally {
        if (!cancelled) {
          setBusy(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [lang]);

  const handleStartGoogleSignIn = async () => {
    setErrorMsg(null);
    setBusy(true);
    try {
      auth.languageCode = lang === 'en' ? 'en' : 'ar';
      googleProvider.setCustomParameters({ prompt: 'select_account' });
      const cred = await signInWithPopup(auth, googleProvider);
      const link = extractGoogleOAuthRedirectUrl(cred);
      if (!link) {
        setErrorMsg(
          lang === 'ar'
            ? 'تعذر استخراج بيانات الدخول من Google. حاول مجدداً.'
            : 'Could not extract Google sign-in credentials. Please try again.'
        );
        return;
      }
      setDeepLinkUrl(link);
      window.location.href = link;
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      const msg = err instanceof Error ? err.message : String(err);
      if (code === 'auth/cancelled-popup-request' || msg.includes('cancelled-popup-request')) {
        return;
      }
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment' ||
        code === 'auth/internal-error' ||
        msg.includes('popup-blocked')
      ) {
        await signInWithRedirect(auth, googleProvider);
        return;
      }
      setErrorMsg(mapFirebaseAuthError(err, lang));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f7f3ea] dark:bg-[#0b1411] text-[#17211d] dark:text-[#ede7da] geometric-pattern flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl mushaf-frame crystal-card border border-[#c9a44c]/55 p-6 sm:p-8 text-center space-y-5 shadow-2xl">
        <div className="w-20 h-20 mx-auto rounded-full bg-[#fdfaf3] border-2 border-[#c9a44c]/70 p-2 flex items-center justify-center shadow-md">
          <img
            src={SPLASH_EMBLEM}
            alt={lang === 'ar' ? 'شعار نور' : 'Nour emblem'}
            className="w-full h-full object-contain"
          />
        </div>

        <div className="space-y-2">
          <h1 className="font-quran text-3xl font-bold text-[#0f6b4f] dark:text-[#c9a44c]">
            {lang === 'ar' ? 'نور — تسجيل الدخول الآمن' : 'Nour — Secure Sign-In'}
          </h1>
          <p className="text-xs sm:text-sm text-[#5c6862] dark:text-[#98a69f] leading-relaxed">
            {deepLinkUrl
              ? lang === 'ar'
                ? 'تم التحقق من حساب Google بنجاح! اضغط على الزر أدناه للعودة الفورية إلى تطبيق نور إذا لم يفتح تلقائياً.'
                : 'Google sign-in verified! Tap the button below to return to the Nour app if it does not open automatically.'
              : lang === 'ar'
              ? 'أكمل تسجيل الدخول بحساب Google عبر المتصفح الآمن ثم سنعيدك تلقائياً إلى تطبيق نور.'
              : 'Complete Google sign-in in your secure browser and you will be returned to the Nour app automatically.'}
          </p>
        </div>

        {errorMsg && (
          <div className="rounded-2xl bg-red-500/10 border border-red-500/30 px-4 py-3 text-xs font-medium text-red-700 dark:text-red-300 text-start">
            {errorMsg}
          </div>
        )}

        {deepLinkUrl ? (
          <div className="space-y-2.5">
            <div className="rounded-2xl bg-[#0f6b4f]/10 border border-[#0f6b4f]/25 px-4 py-3 text-xs font-semibold text-[#0f6b4f] dark:text-[#34d399] flex items-center justify-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{lang === 'ar' ? 'تم تسجيل الدخول بنجاح' : 'Signed in successfully'}</span>
            </div>
            <a
              href={buildAndroidIntentUrl(deepLinkUrl)}
              className="w-full min-h-[48px] px-5 rounded-full bg-[#0f6b4f] text-white text-sm font-bold flex items-center justify-center gap-2 hover:bg-[#0a4e39] shadow-md transition-colors"
            >
              <ExternalLink className="w-4 h-4 text-[#c9a44c]" />
              <span>{lang === 'ar' ? 'العودة إلى تطبيق نور الآن' : 'Return to Nour App Now'}</span>
            </a>
            <a
              href={deepLinkUrl}
              className="w-full min-h-[40px] rounded-full border border-[#0f6b4f]/25 text-xs font-semibold text-[#0f6b4f] dark:text-[#c9a44c] flex items-center justify-center gap-1.5 hover:bg-[#0f6b4f]/10 transition-colors"
            >
              <span>{lang === 'ar' ? 'فتح التطبيق مباشرة (رابط بديل)' : 'Open App Directly (Alternate Link)'}</span>
            </a>
            <button
              type="button"
              onClick={() => void handleStartGoogleSignIn()}
              className="w-full min-h-[38px] rounded-full text-xs font-semibold text-[#5c6862] dark:text-[#98a69f] hover:text-[#0f6b4f]"
            >
              {lang === 'ar' ? 'استخدام حساب Google آخر' : 'Use another Google account'}
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleStartGoogleSignIn()}
              className="w-full min-h-[48px] px-5 rounded-full bg-[#0f6b4f] text-white text-sm font-bold flex items-center justify-center gap-2.5 hover:bg-[#0a4e39] disabled:opacity-65 shadow-md transition-colors"
            >
              {busy ? (
                <Loader2 className="w-4 h-4 animate-spin text-[#c9a44c]" />
              ) : (
                <GoogleBrandIcon className="w-4 h-4 bg-white rounded-full p-0.5" />
              )}
              <span>
                {busy
                  ? lang === 'ar'
                    ? 'جاري الاتصال بـ Google...'
                    : 'Connecting to Google...'
                  : lang === 'ar'
                  ? 'المتابعة عبر حساب Google'
                  : 'Continue with Google'}
              </span>
            </button>

            <a
              href={buildAndroidIntentUrl('nourapp://auth')}
              className="w-full min-h-[40px] rounded-full border border-[#0f6b4f]/20 text-xs font-semibold text-[#0f6b4f] dark:text-[#c9a44c] flex items-center justify-center gap-1.5 hover:bg-[#0f6b4f]/10 transition-colors"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              <span>{lang === 'ar' ? 'الرجوع إلى تطبيق نور' : 'Back to Nour App'}</span>
            </a>
          </div>
        )}

        <div className="pt-2 flex items-center justify-center gap-1.5 text-[11px] text-[#5c6862] dark:text-[#98a69f]">
          <ShieldCheck className="w-3.5 h-3.5 text-[#c9a44c]" />
          <span>{lang === 'ar' ? 'ربط مشفّر عبر حساب Google الرسمي' : 'Encrypted Google OAuth handoff'}</span>
        </div>
      </div>
    </div>
  );
};
