import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Loader2,
  MailCheck,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { CustomIconRecord, Language, NavIconsConfig, ThemeMode } from '../types/nour';
import {
  applyEmailVerificationCode,
  confirmNewPassword,
  mapFirebaseAuthError,
  reloadCurrentUser,
  resendVerificationEmail,
  resetPasswordEmail,
  resolveAppIconSlot,
  verifyResetCode,
} from '../services/firebase';
import { AppBackdrop } from './AppBackdrop';

const SPLASH_EMBLEM = '/src/assets/images/nour_logo.png';

export type AuthActionPageState =
  | { kind: 'verifyEmail'; oobCode?: string; email?: string }
  | { kind: 'resetPassword'; oobCode?: string; email?: string }
  | null;

interface AuthActionPageProps {
  action: AuthActionPageState;
  lang: Language;
  theme: ThemeMode;
  navIcons?: NavIconsConfig;
  customIcons?: CustomIconRecord[];
  onToggleLang: () => void;
  onToggleTheme: () => void;
  onClose: () => void;
  onVerified: () => Promise<void>;
  onResetSuccess: (email: string) => void;
}

export const AuthActionPage: React.FC<AuthActionPageProps> = ({
  action,
  lang,
  theme,
  navIcons,
  customIcons,
  onToggleLang,
  onToggleTheme,
  onClose,
  onVerified,
  onResetSuccess,
}) => {
  const logoSlot = resolveAppIconSlot(navIcons, customIcons, 'appLogo', SPLASH_EMBLEM);

  const [status, setStatus] = useState<'loading' | 'request' | 'ready' | 'submitting' | 'success' | 'error'>('loading');
  const [targetEmail, setTargetEmail] = useState(action?.email || '');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [message, setMessage] = useState('');
  const [errorText, setErrorText] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [checkingVerify, setCheckingVerify] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const tmr = window.setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(tmr);
  }, [cooldown]);

  useEffect(() => {
    if (!action) return;
    let cancelled = false;
    setMessage('');
    setErrorText('');
    setNewPassword('');
    setConfirmPassword('');
    setTargetEmail(action.email || '');

    if (action.kind === 'verifyEmail') {
      if (action.oobCode) {
        setStatus('loading');
        applyEmailVerificationCode(action.oobCode)
          .then(async () => {
            if (cancelled) return;
            await onVerified().catch(() => {});
            if (cancelled) return;
            setStatus('success');
            setMessage(
              lang === 'ar'
                ? 'تم تأكيد بريدك الإلكتروني في تطبيق «نور» بنجاح وتفعيل المزامنة السحابية!'
                : 'Your email in Nour has been verified and cloud sync is now active!'
            );
          })
          .catch((err) => {
            if (cancelled) return;
            setStatus('error');
            setErrorText(mapFirebaseAuthError(err, lang));
          });
      } else {
        setStatus('request');
      }
    } else {
      if (action.oobCode) {
        setStatus('loading');
        verifyResetCode(action.oobCode)
          .then((email) => {
            if (cancelled) return;
            setTargetEmail(email);
            setStatus('ready');
          })
          .catch((err) => {
            if (cancelled) return;
            setStatus('error');
            setErrorText(mapFirebaseAuthError(err, lang));
          });
      } else {
        setStatus('request');
      }
    }

    return () => {
      cancelled = true;
    };
  }, [action, lang, onVerified]);

  if (!action) return null;

  const passwordStrength = (() => {
    let score = 0;
    if (newPassword.length >= 8) score++;
    if (/[A-Z0-9]/.test(newPassword)) score++;
    if (/[^A-Za-z0-9]/.test(newPassword)) score++;
    return score;
  })();

  const handleRequestPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorText('');
    setMessage('');
    const cleanEmail = targetEmail.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setErrorText(
        lang === 'ar' ? 'يرجى إدخال بريد إلكتروني صحيح.' : 'Please enter a valid email address.'
      );
      return;
    }

    setStatus('submitting');
    try {
      await resetPasswordEmail(cleanEmail, lang);
      setCooldown(60);
      setStatus('request');
      setMessage(
        lang === 'ar'
          ? `تم إرسال رابط استعادة كلمة المرور باسم «نور» إلى ${cleanEmail}. افتح الرسالة في بريدك (أو مجلد Spam) واضغط الرابط لتعيين كلمة مرور جديدة.`
          : `A Nour password recovery link has been sent to ${cleanEmail}. Open it from your inbox (or Spam folder) to set a new password.`
      );
    } catch (err) {
      setStatus('request');
      setErrorText(mapFirebaseAuthError(err, lang));
    }
  };

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (action.kind !== 'resetPassword' || !action.oobCode) return;
    setErrorText('');
    setMessage('');

    if (newPassword.length < 6) {
      setErrorText(
        lang === 'ar'
          ? 'كلمة المرور يجب أن تتكون من ٦ أحرف على الأقل.'
          : 'Password must be at least 6 characters.'
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorText(
        lang === 'ar'
          ? 'كلمتا المرور غير متطابقتين، يرجى التأكد وإعادة المحاولة.'
          : 'Passwords do not match.'
      );
      return;
    }

    setStatus('submitting');
    try {
      await confirmNewPassword(action.oobCode, newPassword);
      setStatus('success');
      setMessage(
        lang === 'ar'
          ? 'تم تحديث كلمة المرور لحسابك في «نور» بنجاح! يمكنك الآن المتابعة وتسجيل الدخول بكلمة المرور الجديدة.'
          : 'Your Nour password has been updated! You can now sign in with your new password.'
      );
      onResetSuccess(targetEmail);
    } catch (err) {
      setStatus('ready');
      setErrorText(mapFirebaseAuthError(err, lang));
    }
  };

  const handleResendVerify = async () => {
    if (cooldown > 0) return;
    setErrorText('');
    setMessage('');
    setStatus('submitting');
    try {
      const res = await resendVerificationEmail(lang);
      if (res.alreadyVerified) {
        await onVerified().catch(() => {});
        setStatus('success');
        setMessage(
          lang === 'ar'
            ? 'تم تأكيد بريدك الإلكتروني بالفعل وتفعيل المزامنة السحابية!'
            : 'Your email is already verified and cloud sync is active!'
        );
      } else {
        setCooldown(60);
        setStatus('request');
        setMessage(
          lang === 'ar'
            ? 'تم إرسال رسالة تأكيد جديدة باسم «نور». افتح بريدك الوارد أو مجلد Spam واضغط رابط التفعيل.'
            : 'A new Nour verification link has been sent. Open your inbox or Spam folder to confirm.'
        );
      }
    } catch (err) {
      setStatus('request');
      setErrorText(mapFirebaseAuthError(err, lang));
    }
  };

  const handleCheckVerifyNow = async () => {
    setErrorText('');
    setMessage('');
    setCheckingVerify(true);
    try {
      const user = await reloadCurrentUser();
      if (user?.emailVerified) {
        await onVerified().catch(() => {});
        setStatus('success');
        setMessage(
          lang === 'ar'
            ? 'تم تأكيد بريدك الإلكتروني في تطبيق «نور» بنجاح وتفعيل المزامنة السحابية!'
            : 'Your email in Nour has been verified and cloud sync is active!'
        );
      } else {
        setErrorText(
          lang === 'ar'
            ? 'لم يكتمل تأكيد البريد بعد. افتح رسالة التأكيد في بريدك ثم أعد الضغط هنا.'
            : 'Email not verified yet. Open the verification email in your inbox, then tap again.'
        );
      }
    } catch (err) {
      setErrorText(mapFirebaseAuthError(err, lang));
    } finally {
      setCheckingVerify(false);
    }
  };

  const isVerify = action.kind === 'verifyEmail';
  const pageTitle = isVerify
    ? lang === 'ar'
      ? 'تأكيد البريد الإلكتروني'
      : 'Verify Email Address'
    : action.oobCode
    ? lang === 'ar'
      ? 'تعيين كلمة مرور جديدة'
      : 'Set New Password'
    : lang === 'ar'
    ? 'استعادة كلمة المرور'
    : 'Password Recovery';

  return (
    <div className="relative min-h-dvh bg-[#f7f3ea] dark:bg-[#0b1411] text-[#17211d] dark:text-[#ede7da] geometric-pattern flex flex-col">
      <AppBackdrop />

      {/* Branded Top Bar */}
      <header className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onClose}
          className="min-h-[42px] px-4 rounded-full border border-[#0f6b4f]/20 dark:border-[#c9a44c]/25 crystal-card text-xs font-bold flex items-center gap-2 hover:border-[#0f6b4f] transition-colors"
        >
          {lang === 'ar' ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
          <span>{lang === 'ar' ? 'العودة إلى نور' : 'Back to Nour'}</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleLang}
            className="min-h-[42px] px-3.5 rounded-full border border-[#0f6b4f]/20 dark:border-[#c9a44c]/25 crystal-card text-xs font-semibold flex items-center gap-1.5 hover:border-[#0f6b4f] transition-colors"
          >
            <Globe className="w-4 h-4 text-[#0f6b4f] dark:text-[#c9a44c]" />
            <span>{lang === 'ar' ? 'English' : 'العربية'}</span>
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={lang === 'ar' ? 'تبديل المظهر' : 'Toggle theme'}
            className="w-10 h-10 rounded-full border border-[#0f6b4f]/20 dark:border-[#c9a44c]/25 crystal-card flex items-center justify-center hover:border-[#0f6b4f] transition-colors"
          >
            {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4 text-[#c9a44c]" />}
          </button>
        </div>
      </header>

      {/* Main Dedicated Full-Page Layout */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-6 sm:py-10">
        <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 gap-7 items-stretch crystal-card mushaf-frame border border-[#0f6b4f]/15 dark:border-[#c9a44c]/25 rounded-3xl p-5 sm:p-8 lg:p-10 shadow-xl">
          {/* Left Emerald Nour Identity Panel */}
          <div className="lg:col-span-5 rounded-2xl hero-emerald-surface text-[#f7f3ea] p-6 sm:p-7 flex flex-col justify-between gap-6 relative overflow-hidden border border-[#c9a44c]/45 shadow-lg">
            <div className="pointer-events-none absolute inset-2.5 rounded-xl border border-[#c9a44c]/25" aria-hidden="true" />

            <div className="relative z-10 space-y-4">
              <div className="flex items-center gap-3">
                {!logoSlot.hidden && (
                  <div className="w-12 h-12 rounded-full overflow-hidden border border-[#c9a44c]/75 bg-[#fdfaf3] p-1.5 shrink-0 flex items-center justify-center shadow-sm">
                    <img
                      src={logoSlot.src || SPLASH_EMBLEM}
                      alt={lang === 'ar' ? 'شعار نور' : 'Nour logo'}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-contain"
                    />
                  </div>
                )}
                <div>
                  <span className="font-quran text-2xl font-bold text-[#f7f3ea] block leading-none">
                    {lang === 'ar' ? 'نور' : 'Nour'}
                  </span>
                  <span className="text-[11px] text-[#c9a44c]">
                    {lang === 'ar' ? 'أمان الحساب والهوية السحابية' : 'Account Security & Cloud Sync'}
                  </span>
                </div>
              </div>

              <div className="pt-2 space-y-2">
                <div className="w-11 h-11 rounded-2xl bg-white/12 border border-[#c9a44c]/45 flex items-center justify-center">
                  {isVerify ? (
                    <MailCheck className="w-5 h-5 text-[#c9a44c]" />
                  ) : (
                    <KeyRound className="w-5 h-5 text-[#c9a44c]" />
                  )}
                </div>
                <h1 className="text-xl sm:text-2xl font-bold text-balance">{pageTitle}</h1>
                <p className="text-xs text-[#f7f3ea]/80 leading-relaxed">
                  {isVerify
                    ? lang === 'ar'
                      ? 'تأكيد بريدك الإلكتروني يحفظ ختمتك وعلاماتك المرجعية ومراجعاتك في السحابة بأمان.'
                      : 'Verifying your email unlocks secure cloud sync for your Khatma, bookmarks, and reviews.'
                    : lang === 'ar'
                    ? 'استعد الوصول إلى حسابك في تطبيق نور بكل سهولة وأمان عبر رابط موثّق ومباشر.'
                    : 'Securely recover access to your Nour account using a direct verified link.'}
                </p>
              </div>
            </div>

            <div className="relative z-10 rounded-xl bg-black/15 border border-[#c9a44c]/30 p-3.5 space-y-1.5 text-[11px]">
              <div className="flex items-center gap-2 font-bold text-[#c9a44c]">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>{lang === 'ar' ? 'حماية مشفرة لحسابات نور' : 'Encrypted Nour Account Protection'}</span>
              </div>
              <p className="text-[#f7f3ea]/75 leading-relaxed">
                {lang === 'ar'
                  ? 'إذا لم تجد الرسالة في البريد الوارد، يرجى التحقق من مجلد الرسائل غير المرغوب فيها (Spam).'
                  : 'If the message does not appear in your inbox, please check your Spam or Promotions folder.'}
              </p>
            </div>
          </div>

          {/* Right Action Area */}
          <div className="lg:col-span-7 flex flex-col justify-center space-y-5">
            {status === 'loading' && (
              <div className="py-12 flex flex-col items-center gap-3 text-center">
                <Loader2 className="w-9 h-9 text-[#0f6b4f] dark:text-[#c9a44c] animate-spin" />
                <p className="text-sm font-semibold text-[#5c6862] dark:text-[#98a69f]">
                  {lang === 'ar' ? 'جاري التحقق من الرابط الآمن...' : 'Verifying your secure link...'}
                </p>
              </div>
            )}

            {status === 'success' && (
              <div className="space-y-5">
                <div className="rounded-2xl border border-[#0f6b4f]/30 bg-[#0f6b4f]/10 p-5 flex items-start gap-3.5 text-sm font-medium text-[#0f6b4f] dark:text-[#34d399]">
                  <CheckCircle2 className="w-6 h-6 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-bold">
                      {isVerify
                        ? lang === 'ar'
                          ? 'تم التفعيل بنجاح'
                          : 'Email Verified'
                        : lang === 'ar'
                        ? 'تم تحديث كلمة المرور'
                        : 'Password Updated'}
                    </p>
                    <p className="text-xs leading-relaxed opacity-90">{message}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full min-h-[48px] rounded-full bg-[#0f6b4f] text-white text-sm font-bold hover:bg-[#0a4e39] transition-colors shadow-sm"
                >
                  {isVerify
                    ? lang === 'ar'
                      ? 'المتابعة في نور'
                      : 'Continue to Nour'
                    : lang === 'ar'
                    ? 'الانتقال لتسجيل الدخول'
                    : 'Proceed to Sign In'}
                </button>
              </div>
            )}

            {status === 'error' && (
              <div className="space-y-5">
                <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-5 flex items-start gap-3 text-xs font-medium text-red-700 dark:text-red-300">
                  <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                  <span>{errorText}</span>
                </div>
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setErrorText('');
                      setMessage('');
                      setStatus('request');
                    }}
                    className="flex-1 min-h-[46px] px-4 rounded-full bg-[#0f6b4f] text-white text-xs font-bold hover:bg-[#0a4e39] transition-colors"
                  >
                    {isVerify
                      ? lang === 'ar'
                        ? 'طلب رابط تأكيد جديد'
                        : 'Request New Link'
                      : lang === 'ar'
                      ? 'طلب رابط استعادة جديد'
                      : 'Request New Reset Link'}
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="min-h-[46px] px-5 rounded-full border border-[#0f6b4f]/25 text-xs font-bold hover:bg-[#0f6b4f]/8 transition-colors"
                  >
                    {lang === 'ar' ? 'رجوع' : 'Back'}
                  </button>
                </div>
              </div>
            )}

            {/* Request Password Reset (when opened inside app without oobCode) */}
            {(status === 'request' || (status === 'submitting' && !action.oobCode)) && !isVerify && (
              <form onSubmit={handleRequestPasswordReset} className="space-y-4">
                <div className="space-y-1">
                  <h2 className="text-lg font-bold">
                    {lang === 'ar' ? 'إرسال رابط استعادة كلمة المرور' : 'Send Password Recovery Link'}
                  </h2>
                  <p className="text-xs text-[#5c6862] dark:text-[#98a69f]">
                    {lang === 'ar'
                      ? 'أدخل البريد الإلكتروني المرتبط بحسابك في نور وسنرسل لك رابطاً آمناً لتعيين كلمة مرور جديدة.'
                      : 'Enter the email registered with your Nour account to receive a secure password reset link.'}
                  </p>
                </div>

                {errorText && (
                  <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs font-medium text-red-700 dark:text-red-300 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{errorText}</span>
                  </div>
                )}

                {message && (
                  <div className="rounded-xl border border-[#0f6b4f]/30 bg-[#0f6b4f]/10 px-4 py-3 text-xs font-medium text-[#0f6b4f] dark:text-[#34d399] flex items-start gap-2.5">
                    <MailCheck className="w-4 h-4 shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{message}</span>
                  </div>
                )}

                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold">
                    {lang === 'ar' ? 'البريد الإلكتروني' : 'Email Address'}
                  </span>
                  <input
                    type="email"
                    required
                    value={targetEmail}
                    onChange={(e) => setTargetEmail(e.target.value)}
                    placeholder="name@example.com"
                    dir="ltr"
                    className="w-full min-h-[46px] px-4 rounded-xl bg-[#f7f3ea] dark:bg-[#0b1411] border border-[#0f6b4f]/20 dark:border-[#c9a44c]/25 text-sm focus:outline-none focus:border-[#0f6b4f]"
                  />
                </label>

                <div className="flex flex-wrap gap-2.5 pt-1">
                  <button
                    type="submit"
                    disabled={status === 'submitting' || cooldown > 0}
                    className="flex-1 min-h-[46px] px-5 rounded-full bg-[#0f6b4f] text-white text-sm font-bold hover:bg-[#0a4e39] disabled:opacity-60 transition-colors flex items-center justify-center gap-2 shadow-sm"
                  >
                    {status === 'submitting' && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>
                      {cooldown > 0
                        ? lang === 'ar'
                          ? `إعادة الإرسال بعد ${cooldown} ثانية`
                          : `Resend in ${cooldown}s`
                        : message
                        ? lang === 'ar'
                          ? 'إعادة إرسال رابط الاستعادة'
                          : 'Resend Recovery Link'
                        : lang === 'ar'
                        ? 'إرسال رابط الاستعادة'
                        : 'Send Recovery Link'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="min-h-[46px] px-5 rounded-full border border-[#0f6b4f]/25 text-xs font-bold hover:bg-[#0f6b4f]/8 transition-colors"
                  >
                    {lang === 'ar' ? 'رجوع' : 'Back'}
                  </button>
                </div>
              </form>
            )}

            {/* Confirm Email Pending Screen (when opened inside app without oobCode) */}
            {(status === 'request' || (status === 'submitting' && !action.oobCode)) && isVerify && (
              <div className="space-y-4">
                <div className="space-y-1">
                  <h2 className="text-lg font-bold">
                    {lang === 'ar' ? 'خطوات تفعيل حسابك في نور' : 'Activate Your Nour Account'}
                  </h2>
                  <p className="text-xs text-[#5c6862] dark:text-[#98a69f]">
                    {targetEmail
                      ? lang === 'ar'
                        ? `تم إرسال رابط التفعيل إلى: ${targetEmail}`
                        : `Verification link target: ${targetEmail}`
                      : lang === 'ar'
                      ? 'افتح رسالة التأكيد المرسلة لبريدك الإلكتروني واضغط على رابط التفعيل، ثم اضغط «لقد أكدت بريدي».'
                      : 'Open the verification email sent to your inbox, tap the link, then press "I Have Verified".'}
                  </p>
                </div>

                <ol className="rounded-2xl bg-[#f7f3ea]/85 dark:bg-[#0b1411]/85 border border-[#0f6b4f]/12 p-4 space-y-2 text-xs text-[#5c6862] dark:text-[#98a69f]">
                  <li>
                    <strong className="text-[#0f6b4f] dark:text-[#c9a44c]">1.</strong>{' '}
                    {lang === 'ar' ? 'افتح بريدك الإلكتروني (تحقق أيضاً من مجلد Spam).' : 'Open your email inbox (check Spam too).'}
                  </li>
                  <li>
                    <strong className="text-[#0f6b4f] dark:text-[#c9a44c]">2.</strong>{' '}
                    {lang === 'ar' ? 'اضغط على رابط التأكيد داخل الرسالة.' : 'Tap the confirmation link inside the message.'}
                  </li>
                  <li>
                    <strong className="text-[#0f6b4f] dark:text-[#c9a44c]">3.</strong>{' '}
                    {lang === 'ar' ? 'عد إلى هنا واضغط «لقد أكدت بريدي الآن».' : 'Return here and tap "I Have Verified Now".'}
                  </li>
                </ol>

                {errorText && (
                  <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs font-medium text-red-700 dark:text-red-300 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{errorText}</span>
                  </div>
                )}

                {message && (
                  <div className="rounded-xl border border-[#0f6b4f]/30 bg-[#0f6b4f]/10 px-4 py-3 text-xs font-medium text-[#0f6b4f] dark:text-[#34d399] flex items-start gap-2">
                    <MailCheck className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{message}</span>
                  </div>
                )}

                <div className="flex flex-wrap gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={checkingVerify}
                    onClick={() => void handleCheckVerifyNow()}
                    className="flex-1 min-h-[46px] px-5 rounded-full bg-[#0f6b4f] text-white text-xs font-bold hover:bg-[#0a4e39] disabled:opacity-60 transition-colors flex items-center justify-center gap-2 shadow-sm"
                  >
                    <RefreshCw className={`w-4 h-4 ${checkingVerify ? 'animate-spin' : ''}`} />
                    <span>{lang === 'ar' ? 'لقد أكدت بريدي الآن' : 'I Have Verified Now'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={status === 'submitting' || cooldown > 0}
                    onClick={() => void handleResendVerify()}
                    className="min-h-[46px] px-4 rounded-full border border-[#0f6b4f]/25 text-xs font-bold hover:bg-[#0f6b4f]/8 disabled:opacity-60 transition-colors flex items-center justify-center gap-1.5"
                  >
                    {status === 'submitting' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>
                      {cooldown > 0
                        ? lang === 'ar'
                          ? `أُرسل (${cooldown}ث)`
                          : `Sent (${cooldown}s)`
                        : lang === 'ar'
                        ? 'إعادة إرسال الرابط'
                        : 'Resend Link'}
                    </span>
                  </button>
                </div>
              </div>
            )}

            {/* Complete Password Reset Form (with valid oobCode) */}
            {(status === 'ready' || (status === 'submitting' && Boolean(action.oobCode))) && action.kind === 'resetPassword' && (
              <form onSubmit={handleConfirmReset} className="space-y-4">
                {targetEmail && (
                  <p className="text-xs text-[#5c6862] dark:text-[#98a69f]">
                    {lang === 'ar' ? 'الحساب المستعاد:' : 'Account:'}{' '}
                    <span className="font-bold text-[#17211d] dark:text-[#ede7da] inline-block" dir="ltr">
                      {targetEmail}
                    </span>
                  </p>
                )}

                {errorText && (
                  <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:text-red-300 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{errorText}</span>
                  </div>
                )}

                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold">
                    {lang === 'ar' ? 'كلمة المرور الجديدة' : 'New Password'}
                  </span>
                  <div className="relative">
                    <input
                      type={showPass ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="w-full min-h-[46px] px-4 rounded-xl bg-[#f7f3ea] dark:bg-[#0b1411] border border-[#0f6b4f]/20 dark:border-[#c9a44c]/25 text-sm focus:outline-none focus:border-[#0f6b4f]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass(!showPass)}
                      aria-label="Toggle password"
                      className="absolute inset-y-1 end-1.5 w-9 h-9 my-auto rounded-full flex items-center justify-center text-[#5c6862] hover:bg-[#0f6b4f]/10"
                    >
                      {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </label>

                {newPassword.length > 0 && (
                  <div className="grid grid-cols-3 gap-1.5 h-1.5">
                    {[1, 2, 3].map((step) => (
                      <div
                        key={step}
                        className={`rounded-full ${
                          passwordStrength >= step
                            ? passwordStrength >= 3
                              ? 'bg-[#0f6b4f]'
                              : passwordStrength === 2
                              ? 'bg-[#c9a44c]'
                              : 'bg-red-500'
                            : 'bg-[#0f6b4f]/15'
                        }`}
                      />
                    ))}
                  </div>
                )}

                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold">
                    {lang === 'ar' ? 'تأكيد كلمة المرور الجديدة' : 'Confirm New Password'}
                  </span>
                  <input
                    type={showPass ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full min-h-[46px] px-4 rounded-xl bg-[#f7f3ea] dark:bg-[#0b1411] border border-[#0f6b4f]/20 dark:border-[#c9a44c]/25 text-sm focus:outline-none focus:border-[#0f6b4f]"
                  />
                </label>

                <button
                  type="submit"
                  disabled={status === 'submitting'}
                  className="w-full min-h-[48px] rounded-full bg-[#0f6b4f] text-white text-sm font-bold hover:bg-[#0a4e39] disabled:opacity-60 transition-colors flex items-center justify-center gap-2 shadow-sm"
                >
                  {status === 'submitting' && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{lang === 'ar' ? 'حفظ كلمة المرور الجديدة' : 'Save New Password'}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};
