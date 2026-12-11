import React, { useEffect, useRef, useState } from 'react';
import {
  Award,
  Bell,
  BookOpen,
  Bookmark,
  Check,
  CheckCircle2,
  Cloud,
  Download,
  Eye,
  EyeOff,
  Flame,
  Globe,
  HardDriveDownload,
  Info,
  KeyRound,
  Loader2,
  LogIn,
  LogOut,
  MailCheck,
  Moon,
  Pencil,
  Play,
  RefreshCw,
  Share2,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  Target,
  Trash2,
  UserCheck,
  UserPlus,
  WifiOff,
  X,
} from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { AppDownloadConfig, AudioTrack, Chapter, Language, OfficialPlatformsConfig, Reciter, ThemeMode, UserProfile, VerseBookmark } from '../types/nour';
import { formatNumber, t } from '../i18n/translations';
import {
  DEFAULT_OFFICIAL_PLATFORMS_CONFIG,
  formatApkSizeMb,
  isAppDownloadAvailable,
  mapFirebaseAuthError,
  resendVerificationEmail,
  resetPasswordEmail,
  signInEmail,
  signInGoogle,
  signUpEmail,
} from '../services/firebase';
import {
  clearCachedMushafPages,
  downloadMushafRangeOffline,
  getCachedMushafPagesCount,
  isBuiltInQuranReady,
} from '../services/quranApi';
import {
  fetchReciters,
  getOfflineTracksMeta,
  OFFLINE_UPDATED_EVENT,
  OfflineTrackMeta,
  removeOfflineAudio,
} from '../services/mp3QuranApi';
import { readUserScoped, writeUserScoped } from '../utils/userStorage';
import { shareNourApp } from '../utils/shareApp';
import { CustomIconRecord, NavIconsConfig } from '../types/nour';
import { resolveAppIconSlot } from '../services/firebase';
import { ReciterAvatar } from './ReciterAvatar';
import { GoogleBrandIcon } from './GoogleBrandIcon';
import { CrystalSlotIcon } from './CrystalSymbolIcon';
import { OfficialPlatformsSection } from './OfficialPlatformsSection';

type AvatarAccent = 'gold' | 'emerald' | 'royal' | 'rose';

const AVATAR_RING_STYLES: Record<AvatarAccent, { border: string; ring: string; dot: string; labelAr: string; labelEn: string }> = {
  gold: {
    border: 'border-[#c9a44c]',
    ring: 'ring-[#c9a44c]/25',
    dot: 'bg-[#c9a44c]',
    labelAr: 'ذهبي',
    labelEn: 'Gold',
  },
  emerald: {
    border: 'border-[#276866] dark:border-[#93D2CF]',
    ring: 'ring-[#276866]/25 dark:ring-[#93D2CF]/25',
    dot: 'bg-[#276866] dark:bg-[#93D2CF]',
    labelAr: 'زمردي',
    labelEn: 'Crystal Teal',
  },
  royal: {
    border: 'border-[#2563eb]',
    ring: 'ring-[#2563eb]/25',
    dot: 'bg-[#2563eb]',
    labelAr: 'أزرق ملكي',
    labelEn: 'Royal Blue',
  },
  rose: {
    border: 'border-[#6C1530] dark:border-[#FFB2BF]',
    ring: 'ring-[#6C1530]/25 dark:ring-[#FFB2BF]/25',
    dot: 'bg-[#6C1530] dark:bg-[#FFB2BF]',
    labelAr: 'ياقوتي',
    labelEn: 'Plum Rose',
  },
};

interface ProfileViewProps {
  lang: Language;
  theme: ThemeMode;
  profile: UserProfile;
  chapters: Chapter[];
  bookmarks: VerseBookmark[];
  flipToSilenceOn?: boolean;
  onToggleLang: () => void;
  onToggleTheme: () => void;
  onToggleFlipToSilence?: () => void;
  onUpdateDisplayName?: (name: string) => Promise<void> | void;
  onUpdateKhatma?: (targetDays: number, logPages?: number) => void;
  onSelectDefaultReciter?: (reciterId: number) => void;
  onOpenBookmarkPage: (page: number) => void;
  onRemoveBookmark: (verseKey: string) => void;
  onRefreshVerification: () => Promise<boolean>;
  onPlayTrack: (track: AudioTrack) => void;
  onOpenLibrary?: () => void;
  onSyncCloudNow?: () => Promise<boolean>;
  onOpenAdmin?: () => void;
  onOpenAdminPlatforms?: () => void;
  officialPlatforms?: OfficialPlatformsConfig;
  onLogout: () => void;
  onDeleteAccount: () => void;
  appDownloadConfig?: AppDownloadConfig;
  downloadingApp?: boolean;
  downloadAppProgress?: number;
  downloadAppError?: string | null;
  onDownloadApp?: () => void;
  navIcons?: NavIconsConfig;
  customIcons?: CustomIconRecord[];
  requestedSubTab?: { tab: 'overview' | 'settings' | 'offline'; nonce: number } | null;
  onOpenAuthActionPage?: (action: { kind: 'verifyEmail' | 'resetPassword'; email?: string }) => void;
  onOpenSupportAssistant?: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = React.memo(({
  lang,
  theme,
  profile,
  chapters,
  bookmarks,
  flipToSilenceOn = true,
  onToggleLang,
  onToggleTheme,
  onToggleFlipToSilence,
  onUpdateDisplayName,
  onUpdateKhatma,
  onSelectDefaultReciter,
  onOpenBookmarkPage,
  onRemoveBookmark,
  onRefreshVerification,
  onPlayTrack,
  onOpenLibrary,
  onSyncCloudNow,
  onOpenAdmin,
  onOpenAdminPlatforms,
  officialPlatforms,
  onLogout,
  onDeleteAccount,
  appDownloadConfig,
  downloadingApp = false,
  downloadAppProgress = 0,
  downloadAppError = null,
  onDownloadApp,
  navIcons,
  customIcons,
  requestedSubTab,
  onOpenAuthActionPage,
  onOpenSupportAssistant,
}) => {
  const copy = t(lang);
  const [profileTab, setProfileTab] = useState<'overview' | 'settings' | 'offline'>('overview');
  const [syncingCloud, setSyncingCloud] = useState(false);
  const [syncModalResult, setSyncModalResult] = useState<'success' | 'error' | null>(null);
  const [notificationsOn, setNotificationsOn] = useState<boolean>(() =>
    readUserScoped<boolean>(profile.uid, 'notif_enabled', false)
  );
  const [avatarAccent, setAvatarAccent] = useState<AvatarAccent>(() =>
    readUserScoped<AvatarAccent>(profile.uid, 'avatar_accent', 'gold')
  );
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(profile.displayName);
  const [savingName, setSavingName] = useState(false);
  const [recitersCatalog, setRecitersCatalog] = useState<Reciter[]>([]);
  const [builtInOfflineReady, setBuiltInOfflineReady] = useState(true);
  const [verifyCooldown, setVerifyCooldown] = useState(0);
  const [resendingVerify, setResendingVerify] = useState(false);
  const [checkingVerify, setCheckingVerify] = useState(false);
  const [resetCooldown, setResetCooldown] = useState(0);
  const [sendingReset, setSendingReset] = useState(false);
  const [authNotice, setAuthNotice] = useState<{ type: 'error' | 'info'; text: string } | null>(null);

  // Offline Manager State
  const [cachedPagesCount, setCachedPagesCount] = useState(0);
  const [offlineTracks, setOfflineTracks] = useState<OfflineTrackMeta[]>(() => getOfflineTracksMeta());
  const [downloadingPack, setDownloadingPack] = useState<'full' | 'juz30' | null>(null);
  const [downloadProgress, setDownloadProgress] = useState({ done: 0, total: 0 });
  const abortRef = useRef<AbortController | null>(null);

  const refreshOfflineStatus = async () => {
    const [count, ready] = await Promise.all([
      getCachedMushafPagesCount(),
      isBuiltInQuranReady(),
    ]);
    setCachedPagesCount(count);
    setBuiltInOfflineReady(ready);
    setOfflineTracks(getOfflineTracksMeta());
  };

  useEffect(() => {
    setNotificationsOn(readUserScoped<boolean>(profile.uid, 'notif_enabled', false));
    setAvatarAccent(readUserScoped<AvatarAccent>(profile.uid, 'avatar_accent', 'gold'));
    setDraftName(profile.displayName);
    setEditingName(false);
    setAuthNotice(null);
    setVerifyCooldown(0);
    setResetCooldown(0);
  }, [profile.uid, profile.displayName]);

  useEffect(() => {
    if (requestedSubTab?.tab) {
      setProfileTab(requestedSubTab.tab);
    }
  }, [requestedSubTab]);

  useEffect(() => {
    if (profileTab !== 'settings' || recitersCatalog.length > 0) return;
    let cancelled = false;
    fetchReciters(lang)
      .then((list) => {
        if (!cancelled) setRecitersCatalog(list);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [profileTab, lang, recitersCatalog.length]);

  useEffect(() => {
    if (verifyCooldown <= 0) return;
    const tmr = window.setTimeout(() => setVerifyCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(tmr);
  }, [verifyCooldown]);

  useEffect(() => {
    if (resetCooldown <= 0) return;
    const tmr = window.setTimeout(() => setResetCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(tmr);
  }, [resetCooldown]);

  useEffect(() => {
    void refreshOfflineStatus();
    const onOfflineChange = () => {
      setOfflineTracks(getOfflineTracksMeta());
    };
    window.addEventListener(OFFLINE_UPDATED_EVENT, onOfflineChange);
    return () => {
      window.removeEventListener(OFFLINE_UPDATED_EVENT, onOfflineChange);
      abortRef.current?.abort();
    };
  }, []);

  const handleDownloadPack = async (pack: 'full' | 'juz30') => {
    if (downloadingPack) return;
    const start = pack === 'juz30' ? 582 : 1;
    const end = 604;
    const total = end - start + 1;
    const controller = new AbortController();
    abortRef.current = controller;
    setDownloadingPack(pack);
    setDownloadProgress({ done: 0, total });

    try {
      await downloadMushafRangeOffline(
        start,
        end,
        (done, tot) => {
          setDownloadProgress({ done, total: tot });
        },
        controller.signal
      );
      await refreshOfflineStatus();
    } finally {
      setDownloadingPack(null);
      abortRef.current = null;
    }
  };

  const handleCancelDownload = () => {
    abortRef.current?.abort();
    setDownloadingPack(null);
  };

  const handleClearMushafCache = async () => {
    await clearCachedMushafPages();
    await refreshOfflineStatus();
  };

  const handleDeleteOfflineTrack = async (url: string) => {
    await removeOfflineAudio(url);
    setOfflineTracks(getOfflineTracksMeta());
  };

  // Guest Account Creation / Login / Forgot Password Drawer State
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authMode, setAuthMode] = useState<'signup' | 'login' | 'forgot'>('signup');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(true);
  const [busyAuth, setBusyAuth] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);

  const guestPasswordStrength = (() => {
    let score = 0;
    if (password.length >= 8) score++;
    if (/[A-Z0-9]/.test(password)) score++;
    if (/[^A-Za-z0-9]/.test(password)) score++;
    return score;
  })();

  const handleUpgradeGoogle = async () => {
    setAuthNotice(null);
    setGoogleBusy(true);
    try {
      const cred = await signInGoogle(lang);
      if (Capacitor.isNativePlatform() && !cred) {
        setAuthNotice({
          type: 'info',
          text:
            lang === 'ar'
              ? 'تم فتح المتصفح لإكمال تسجيل الدخول بحساب Google، ثم ستعود تلقائياً إلى تطبيق نور.'
              : 'Your browser has opened for Google Sign-In. Complete it there to return automatically to Nour.',
        });
      } else {
        setShowAuthModal(false);
      }
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      const msg = err instanceof Error ? err.message : String(err);
      if (code === 'auth/cancelled-popup-request' || msg.includes('cancelled-popup-request')) {
        return;
      }
      setAuthNotice({ type: 'error', text: mapFirebaseAuthError(err, lang) });
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleGuestEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthNotice(null);
    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setAuthNotice({
        type: 'error',
        text: lang === 'ar' ? 'يرجى إدخال بريد إلكتروني صحيح.' : 'Please enter a valid email address.',
      });
      return;
    }

    if (authMode === 'signup') {
      if (name.trim().length < 2) {
        setAuthNotice({
          type: 'error',
          text: lang === 'ar' ? 'يرجى إدخال الاسم الكامل (حرفان على الأقل).' : 'Please enter your full name (at least 2 characters).',
        });
        return;
      }
      if (password.length < 6) {
        setAuthNotice({
          type: 'error',
          text: lang === 'ar' ? 'كلمة المرور يجب أن تتكون من ٦ أحرف على الأقل.' : 'Password must be at least 6 characters.',
        });
        return;
      }
      if (password !== confirmPassword) {
        setAuthNotice({
          type: 'error',
          text: lang === 'ar' ? 'كلمتا المرور غير متطابقتين، يرجى التأكد.' : 'Passwords do not match.',
        });
        return;
      }
      if (!acceptedTerms) {
        setAuthNotice({
          type: 'error',
          text: lang === 'ar' ? 'يرجى الموافقة على شروط الاستخدام أولاً.' : 'Please accept the terms first.',
        });
        return;
      }
    }

    setBusyAuth(true);
    try {
      if (authMode === 'forgot') {
        await resetPasswordEmail(cleanEmail, lang);
        setResetCooldown(60);
        setAuthNotice({
          type: 'info',
          text:
            lang === 'ar'
              ? `تم إرسال رابط استعادة كلمة المرور من «نور» إلى ${cleanEmail}. تحقق من البريد الوارد أو الرسائل غير المرغوب فيها (Spam).`
              : `A Nour password reset link was sent to ${cleanEmail}. Check your inbox or Spam folder.`,
        });
        setShowAuthModal(false);
        return;
      }
      if (authMode === 'signup') {
        const res = await signUpEmail(
          name.trim(),
          cleanEmail,
          password,
          lang
        );
        if (res.verificationSent) {
          setVerifyCooldown(60);
          setAuthNotice({
            type: 'info',
            text:
              lang === 'ar'
                ? `تم إنشاء حسابك بنجاح! أرسلنا رابط التأكيد باسم «نور» إلى ${cleanEmail}.`
                : `Account created! We sent a Nour verification link to ${cleanEmail}.`,
          });
        } else {
          setAuthNotice({
            type: 'error',
            text:
              res.verificationError ||
              (lang === 'ar'
                ? 'تم إنشاء الحساب، لكن تعذر إرسال رابط التفعيل الآن. يمكنك إعادة المحاولة من الزر أدناه.'
                : 'Account created, but verification email could not be sent right now. Please retry below.'),
          });
        }
      } else {
        await signInEmail(cleanEmail, password, lang);
      }
      setShowAuthModal(false);
    } catch (err) {
      setAuthNotice({ type: 'error', text: mapFirebaseAuthError(err, lang) });
    } finally {
      setBusyAuth(false);
    }
  };

  const handleResendVerify = async () => {
    if (resendingVerify || verifyCooldown > 0) return;
    setResendingVerify(true);
    setAuthNotice(null);
    try {
      const res = await resendVerificationEmail(lang);
      if (res.alreadyVerified) {
        await onRefreshVerification();
        setAuthNotice({
          type: 'info',
          text:
            lang === 'ar'
              ? 'بريدك الإلكتروني مؤكد بالفعل! تم تفعيل المزامنة السحابية في «نور».'
              : 'Your email is already verified! Cloud sync is active in Nour.',
        });
      } else {
        setVerifyCooldown(60);
        setAuthNotice({
          type: 'info',
          text:
            lang === 'ar'
              ? `تم إرسال رابط التأكيد باسم «نور» إلى ${profile.email || 'بريدك الإلكتروني'}. تحقق من البريد الوارد أو الرسائل غير المرغوب فيها (Spam).`
              : `Verification email from Nour sent to ${profile.email || 'your email'}. Please check inbox or Spam.`,
        });
      }
    } catch (err) {
      setAuthNotice({ type: 'error', text: mapFirebaseAuthError(err, lang) });
    } finally {
      setResendingVerify(false);
    }
  };

  const handleRefreshVerify = async () => {
    setCheckingVerify(true);
    setAuthNotice(null);
    try {
      const ok = await onRefreshVerification();
      setAuthNotice({
        type: ok ? 'info' : 'error',
        text: ok
          ? lang === 'ar'
            ? 'تم تأكيد بريدك الإلكتروني وتفعيل المزامنة السحابية في «نور»!'
            : 'Email verified and cloud sync activated!'
          : lang === 'ar'
          ? 'لم يتم تأكيد البريد بعد. افتح رابط التفعيل في بريدك (وتحقق من Spam) ثم أعد المحاولة.'
          : 'Email is not verified yet. Open the verification link in your inbox (check Spam) and try again.',
      });
    } catch (err) {
      setAuthNotice({ type: 'error', text: mapFirebaseAuthError(err, lang) });
    } finally {
      setCheckingVerify(false);
    }
  };

  const handleSendProfilePasswordReset = async () => {
    if (!profile.email || sendingReset || resetCooldown > 0) return;
    setSendingReset(true);
    setAuthNotice(null);
    try {
      await resetPasswordEmail(profile.email, lang);
      setResetCooldown(60);
      setAuthNotice({
        type: 'info',
        text:
          lang === 'ar'
            ? `تم إرسال رابط إعادة تعيين كلمة المرور باسم «نور» إلى ${profile.email}. تحقق من البريد الوارد أو Spam.`
            : `Password reset email from Nour sent to ${profile.email}. Check inbox or Spam.`,
      });
    } catch (err) {
      setAuthNotice({ type: 'error', text: mapFirebaseAuthError(err, lang) });
    } finally {
      setSendingReset(false);
    }
  };

  const weekdayLabels =
    lang === 'ar'
      ? ['س', 'ح', 'ن', 'ث', 'ر', 'خ', 'ج']
      : ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

  const maxWeekly = Math.max(10, ...profile.weeklyPages);
  const totalPagesRead = profile.weeklyPages.reduce((acc, v) => acc + v, 0);
  const todayIdx = (new Date().getDay() + 1) % 7;

  const khatmaTarget = Math.max(1, profile.khatmaTargetDays || 30);
  const khatmaPage = Math.max(1, Math.min(604, profile.khatmaCurrentPage || 1));
  const khatmaPct = Math.min(100, Math.round((khatmaPage / 604) * 100));
  const khatmaDailyPortion = Math.max(1, Math.ceil(604 / khatmaTarget));
  const khatmaDaysLeft = Math.ceil(Math.max(0, 604 - khatmaPage) / khatmaDailyPortion);

  const achievements = [
    {
      id: 'first_page',
      title: lang === 'ar' ? 'البداية المباركة' : 'First Steps',
      subtitle: lang === 'ar' ? 'أول صفحة في المصحف' : 'Opened the Mushaf',
      unlocked: profile.khatmaCurrentPage >= 1,
    },
    {
      id: 'streak_3',
      title: lang === 'ar' ? 'مواظبة ٣ أيام' : '3-Day Streak',
      subtitle: lang === 'ar' ? 'قراءة متتالية' : 'Consistent reading',
      unlocked: profile.streakDays >= 3,
    },
    {
      id: 'streak_7',
      title: lang === 'ar' ? 'ورد أسبوع كامل' : '7-Day Streak',
      subtitle: lang === 'ar' ? '٧ أيام متصلة' : 'Full week habit',
      unlocked: profile.streakDays >= 7,
    },
    {
      id: 'juz_1',
      title: lang === 'ar' ? 'إتمام جزء' : 'First Juz',
      subtitle: lang === 'ar' ? 'تجاوز ٢٠ صفحة' : '20+ pages read',
      unlocked: profile.khatmaCurrentPage >= 21,
    },
    {
      id: 'khatma_half',
      title: lang === 'ar' ? 'منتصف المصحف' : 'Halfway Khatma',
      subtitle: lang === 'ar' ? 'بلوغ الصفحة ٣٠٢' : 'Reached page 302',
      unlocked: profile.khatmaCurrentPage >= 302,
    },
    {
      id: 'note_keeper_5',
      title: lang === 'ar' ? 'حافظ التدبر' : 'Reflection Keeper',
      subtitle: lang === 'ar' ? '٥ علامات وملاحظات' : '5+ saved bookmarks',
      unlocked: bookmarks.length >= 5,
    },
  ];

  const handleSaveDisplayName = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleaned = draftName.trim();
    if (!cleaned || !onUpdateDisplayName) {
      setEditingName(false);
      return;
    }
    setSavingName(true);
    try {
      await onUpdateDisplayName(cleaned);
      setEditingName(false);
    } finally {
      setSavingName(false);
    }
  };

  const handleSelectAvatarAccent = (accent: AvatarAccent) => {
    setAvatarAccent(accent);
    writeUserScoped(profile.uid, 'avatar_accent', accent);
  };

  const handleToggleNotif = async () => {
    if (!notificationsOn && 'Notification' in window) {
      await Notification.requestPermission();
    }
    const next = !notificationsOn;
    setNotificationsOn(next);
    writeUserScoped(profile.uid, 'notif_enabled', next);
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* User Identity Card + Crystal 4-Way Navigation Bar */}
      <div className="crystal-card rounded-[2rem] border border-white/90 dark:border-white/12 p-5 sm:p-6 space-y-5 shadow-[0_20px_50px_-16px_rgba(108,21,48,0.12)] dark:shadow-[0_20px_50px_-16px_rgba(0,0,0,0.62)]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0 flex-1">
            <div
              className={`w-16 h-16 sm:w-[70px] sm:h-[70px] rounded-full bg-gradient-to-br from-[#F8DCDF] to-white dark:from-[#8A2D46]/45 dark:to-[#1C1B1C] border-2 ${AVATAR_RING_STYLES[avatarAccent].border} ring-4 ${AVATAR_RING_STYLES[avatarAccent].ring} flex items-center justify-center shadow-sm overflow-hidden shrink-0 transition-all text-[#6C1530] dark:text-[#FFB2BF]`}
            >
              <CrystalSlotIcon iconKey="profile" filled className="text-[34px]" />
            </div>
            <div className="space-y-1.5 min-w-0 flex-1">
              {editingName ? (
                <form onSubmit={handleSaveDisplayName} className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    maxLength={40}
                    autoFocus
                    aria-label={lang === 'ar' ? 'الاسم المعروض' : 'Display name'}
                    className="min-h-[40px] px-3.5 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3] dark:border-white/15 text-sm font-bold focus:outline-none focus:border-[#6C1530] dark:focus:border-[#FFB2BF]"
                  />
                  <button
                    type="submit"
                    disabled={savingName || !draftName.trim()}
                    className="min-h-[40px] px-4 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] text-xs font-bold flex items-center gap-1 disabled:opacity-50"
                  >
                    {savingName ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                    <span>{lang === 'ar' ? 'حفظ' : 'Save'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDraftName(profile.displayName);
                      setEditingName(false);
                    }}
                    className="min-h-[40px] px-3.5 rounded-full border border-[#DBC0C3]/65 dark:border-white/15 text-xs font-semibold hover:bg-[#F8DCDF]/40 dark:hover:bg-white/10"
                  >
                    {lang === 'ar' ? 'إلغاء' : 'Cancel'}
                  </button>
                </form>
              ) : (
                <div className="flex items-center gap-2 min-w-0">
                  <h2 className="text-xl sm:text-2xl font-bold truncate text-[#1C1B1C] dark:text-[#E6E1E2]">{profile.displayName}</h2>
                  {onUpdateDisplayName && (
                    <button
                      type="button"
                      onClick={() => {
                        setDraftName(profile.displayName);
                        setEditingName(true);
                      }}
                      aria-label={lang === 'ar' ? 'تعديل الاسم' : 'Edit name'}
                      className="w-8 h-8 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] flex items-center justify-center text-[#6C1530] dark:text-[#FFB2BF] hover:bg-[#F8DCDF]/70 dark:hover:bg-[#8A2D46]/40 shrink-0 transition-colors"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}

              <p className="text-xs text-[#554245] dark:text-[#DBC0C3]">
                {profile.isGuest
                  ? lang === 'ar'
                    ? 'وضع الضيف · بيانات محلية مستقلة'
                    : 'Guest Mode · Isolated Local Profile'
                  : profile.email || 'Firebase Cloud Sync'}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-0.5">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#AEEEEB]/55 dark:bg-[#00504E]/55 text-[11px] font-bold text-[#2E6E6C] dark:text-[#93D2CF]">
                  {!profile.isGuest && profile.emailVerified !== false && (
                    <Cloud className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>
                    {!profile.isGuest && profile.emailVerified !== false
                      ? lang === 'ar'
                        ? 'المزامنة السحابية نشطة'
                        : 'Cloud Sync Active'
                      : lang === 'ar'
                      ? 'حساب محفوظ محلياً باستقلالية'
                      : 'Isolated local account'}
                  </span>
                </span>

                <div className="flex items-center gap-1.5" role="group" aria-label={lang === 'ar' ? 'لون إطار الحساب' : 'Profile ring color'}>
                  {(Object.keys(AVATAR_RING_STYLES) as AvatarAccent[]).map((accentKey) => {
                    const st = AVATAR_RING_STYLES[accentKey];
                    const selected = avatarAccent === accentKey;
                    return (
                      <button
                        key={accentKey}
                        type="button"
                        onClick={() => handleSelectAvatarAccent(accentKey)}
                        title={lang === 'ar' ? st.labelAr : st.labelEn}
                        aria-label={lang === 'ar' ? `لون ${st.labelAr}` : `${st.labelEn} ring`}
                        aria-pressed={selected}
                        className={`w-4 h-4 rounded-full ${st.dot} transition-transform ${
                          selected ? 'scale-125 ring-2 ring-offset-2 ring-[#6C1530]/40 dark:ring-[#FFB2BF]/60' : 'opacity-70 hover:opacity-100'
                        }`}
                      />
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {profile.isGuest && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  setShowAuthModal((v) => (authMode === 'login' ? !v : true));
                  setAuthNotice(null);
                }}
                className="min-h-[44px] px-4 rounded-full border border-[#DBC0C3] dark:border-white/15 bg-[#F7F2F3] dark:bg-[#201F20] text-[#6C1530] dark:text-[#FFB2BF] text-xs font-bold flex items-center gap-2 hover:bg-[#F8DCDF]/55 dark:hover:bg-white/10 transition-colors"
              >
                <LogIn className="w-4 h-4" />
                <span>{copy.signIn}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('signup');
                  setShowAuthModal((v) => (authMode === 'signup' ? !v : true));
                  setAuthNotice(null);
                }}
                className="min-h-[44px] px-5 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] text-xs font-bold flex items-center gap-2 hover:brightness-105 transition-all shadow-sm"
              >
                <UserPlus className="w-4 h-4" />
                <span>{copy.createAccount}</span>
              </button>
              <button
                type="button"
                onClick={handleUpgradeGoogle}
                disabled={busyAuth || googleBusy}
                className="min-h-[44px] px-4 rounded-full border border-[#DBC0C3] dark:border-white/15 bg-white dark:bg-[#1C1B1C] text-xs font-bold flex items-center gap-2 hover:border-[#6C1530] dark:hover:border-[#FFB2BF] disabled:opacity-60 transition-colors"
              >
                {googleBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[#6C1530] dark:text-[#FFB2BF]" />
                ) : (
                  <GoogleBrandIcon className="w-4 h-4" />
                )}
                <span>Google</span>
              </button>
            </div>
          )}
        </div>

        {/* Clean Rounded-Pill 3-Way Crystal Profile Tabs */}
        <div className="pt-3 border-t border-[#DBC0C3]/35 dark:border-white/10 flex flex-wrap items-center justify-between gap-2.5">
          <div className="w-full sm:w-auto flex flex-wrap p-1.5 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/40 dark:border-white/10 gap-1">
            {(
              [
                {
                  id: 'overview',
                  label: lang === 'ar' ? 'نظرة عامة' : 'Overview',
                },
                {
                  id: 'settings',
                  label: lang === 'ar' ? 'الإعدادات' : 'Settings',
                },
                {
                  id: 'offline',
                  label: lang === 'ar' ? 'دون اتصال' : 'Offline',
                },
              ] as const
            ).map((tabItem) => (
              <button
                key={tabItem.id}
                type="button"
                onClick={() => setProfileTab(tabItem.id)}
                className={`flex-1 sm:flex-initial min-h-[40px] px-4 rounded-full text-xs font-bold transition-all whitespace-nowrap ${
                  profileTab === tabItem.id
                    ? 'bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] shadow-xs'
                    : 'text-[#554245] dark:text-[#DBC0C3] hover:text-[#6C1530] dark:hover:text-[#FFB2BF]'
                }`}
              >
                {tabItem.label}
              </button>
            ))}
          </div>

          {onOpenAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="min-h-[42px] px-4 rounded-full bg-[#F8DCDF]/80 dark:bg-[#8A2D46]/35 border border-[#6C1530]/20 dark:border-[#FFB2BF]/30 text-[#6C1530] dark:text-[#FFB2BF] text-xs font-bold flex items-center gap-2 hover:bg-[#F8DCDF] dark:hover:bg-[#8A2D46]/50 transition-colors"
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>{lang === 'ar' ? 'لوحة تحكم المشرف' : 'Admin Dashboard'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Auth / Reset / Verification Notice when inline modal is closed */}
      {authNotice && !showAuthModal && (
        <div
          className={`rounded-2xl border px-4 py-3 text-xs font-medium flex items-start justify-between gap-2.5 ${
            authNotice.type === 'error'
              ? 'border-[#BA1A1A]/30 bg-[#FFDAD6]/60 dark:bg-[#93000A]/30 text-[#BA1A1A] dark:text-[#FFB4AB]'
              : 'border-[#276866]/30 bg-[#AEEEEB]/55 dark:bg-[#00504E]/50 text-[#2E6E6C] dark:text-[#93D2CF]'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {authNotice.type === 'info' && <MailCheck className="w-4 h-4 shrink-0 mt-0.5" />}
            <span>{authNotice.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setAuthNotice(null)}
            aria-label={lang === 'ar' ? 'إغلاق التنبيه' : 'Dismiss'}
            className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-black/5 shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Email Verification Prompt right at the top when signed in unverified */}
      {!profile.isGuest && profile.emailVerified === false && (
        <div className="crystal-card rounded-3xl border border-[#6C1530]/25 dark:border-[#FFB2BF]/30 bg-[#F8DCDF]/45 dark:bg-[#8A2D46]/25 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 text-xs">
          <div className="space-y-1">
            <p className="font-bold text-sm text-[#6C1530] dark:text-[#FFB2BF]">{copy.emailNotVerified}</p>
            <p className="text-xs text-[#554245] dark:text-[#DBC0C3] leading-relaxed">
              {lang === 'ar'
                ? `افتح الرسالة المرسلة باسم «نور» على ${profile.email || 'بريدك'} (وتحقق من مجلد Spam)، ثم اضغط «لقد أكدت بريدي».`
                : `Open the Nour verification email sent to ${profile.email || 'your inbox'} (check Spam), then tap "I've Verified".`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onOpenAuthActionPage && (
              <button
                type="button"
                onClick={() => onOpenAuthActionPage({ kind: 'verifyEmail', email: profile.email })}
                className="min-h-[40px] px-4 py-2 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] font-bold flex items-center gap-1.5 hover:brightness-105"
              >
                <MailCheck className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'صفحة تأكيد البريد' : 'Verification Page'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleRefreshVerify}
              disabled={checkingVerify}
              className="min-h-[40px] px-4 py-2 rounded-full border border-[#DBC0C3] dark:border-white/15 bg-white/85 dark:bg-[#1C1B1C]/85 font-semibold flex items-center gap-1.5 hover:bg-[#F8DCDF]/40 disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${checkingVerify ? 'animate-spin' : ''}`} />
              <span>{lang === 'ar' ? 'لقد أكدت بريدي' : "I've Verified"}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleResendVerify()}
              disabled={resendingVerify || verifyCooldown > 0}
              className="min-h-[40px] px-3.5 py-2 rounded-full border border-[#DBC0C3] dark:border-white/15 font-semibold flex items-center gap-1.5 hover:bg-[#F8DCDF]/40 disabled:opacity-60"
            >
              {resendingVerify && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>
                {verifyCooldown > 0
                  ? lang === 'ar'
                    ? `أُرسل (${verifyCooldown}ث)`
                    : `Sent (${verifyCooldown}s)`
                  : copy.resendVerification}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Account KPI Grid + Interactive Khatma + Instant Cloud Sync (Overview Tab) */}
      {profileTab === 'overview' && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="crystal-card card-lift rounded-3xl border border-white/90 dark:border-white/12 p-4 flex items-center gap-3 shadow-xs">
              <span className="w-11 h-11 rounded-2xl bg-[#F8DCDF] dark:bg-[#8A2D46]/40 text-[#6C1530] dark:text-[#FFB2BF] flex items-center justify-center shrink-0">
                <Flame className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <p className="text-xl font-bold text-[#6C1530] dark:text-[#FFB2BF] tabular-nums leading-tight">
                  {formatNumber(profile.streakDays, lang)}
                </p>
                <p className="text-[11px] font-semibold text-[#554245] dark:text-[#DBC0C3] truncate">{copy.streakDays}</p>
              </div>
            </div>
            <div className="crystal-card card-lift rounded-3xl border border-white/90 dark:border-white/12 p-4 flex items-center gap-3 shadow-xs">
              <span className="w-11 h-11 rounded-2xl bg-[#AEEEEB]/70 dark:bg-[#00504E]/55 text-[#276866] dark:text-[#93D2CF] flex items-center justify-center shrink-0">
                <BookOpen className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <p className="text-xl font-bold text-[#1C1B1C] dark:text-[#E6E1E2] tabular-nums leading-tight">
                  {formatNumber(totalPagesRead, lang)}
                </p>
                <p className="text-[11px] font-semibold text-[#554245] dark:text-[#DBC0C3] truncate">
                  {lang === 'ar' ? 'صفحات الأسبوع' : 'Weekly Pages'}
                </p>
              </div>
            </div>
            <div className="crystal-card card-lift rounded-3xl border border-white/90 dark:border-white/12 p-4 flex items-center gap-3 shadow-xs">
              <span className="w-11 h-11 rounded-2xl bg-[#F8DCDF] dark:bg-[#8A2D46]/40 text-[#6C1530] dark:text-[#FFB2BF] flex items-center justify-center shrink-0">
                <Target className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <p className="text-xl font-bold text-[#1C1B1C] dark:text-[#E6E1E2] tabular-nums leading-tight">
                  {formatNumber(khatmaPage, lang)}
                </p>
                <p className="text-[11px] font-semibold text-[#554245] dark:text-[#DBC0C3] truncate">
                  {lang === 'ar' ? 'صفحة الختمة' : 'Khatma Page'}
                </p>
              </div>
            </div>
            <div className="crystal-card card-lift rounded-3xl border border-white/90 dark:border-white/12 p-4 flex items-center gap-3 shadow-xs">
              <span className="w-11 h-11 rounded-2xl bg-[#AEEEEB]/70 dark:bg-[#00504E]/55 text-[#276866] dark:text-[#93D2CF] flex items-center justify-center shrink-0">
                <Bookmark className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <p className="text-xl font-bold text-[#1C1B1C] dark:text-[#E6E1E2] tabular-nums leading-tight">
                  {formatNumber(bookmarks.length, lang)}
                </p>
                <p className="text-[11px] font-semibold text-[#554245] dark:text-[#DBC0C3] truncate">{copy.savedBookmarks}</p>
              </div>
            </div>
          </div>

          {/* Interactive Khatma Progress Card */}
          <div className="crystal-card card-lift rounded-3xl border border-white/90 dark:border-white/12 p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="relative w-16 h-16 shrink-0 flex items-center justify-center text-[#6C1530] dark:text-[#FFB2BF]">
                  <svg className="w-16 h-16 -rotate-90" viewBox="0 0 64 64" aria-hidden="true">
                    <circle cx="32" cy="32" r="26" fill="none" stroke="currentColor" strokeOpacity="0.14" strokeWidth="5" />
                    <circle
                      cx="32"
                      cy="32"
                      r="26"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="5"
                      strokeDasharray={2 * Math.PI * 26}
                      strokeDashoffset={2 * Math.PI * 26 * (1 - khatmaPct / 100)}
                      strokeLinecap="round"
                    />
                  </svg>
                  <span className="absolute text-xs font-extrabold tabular-nums">
                    {formatNumber(khatmaPct, lang)}%
                  </span>
                </div>
                <div className="space-y-0.5">
                  <h3 className="text-base font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">{copy.khatmaPlan}</h3>
                  <p className="text-xs text-[#554245] dark:text-[#DBC0C3] tabular-nums">
                    {lang === 'ar'
                      ? `الصفحة ${formatNumber(khatmaPage, lang)} من ٦٠٤ · الورد اليومي ${formatNumber(khatmaDailyPortion, lang)} صفحة · متبقي ${formatNumber(khatmaDaysLeft, lang)} يوم`
                      : `Page ${khatmaPage} / 604 · ${khatmaDailyPortion} pages/day · ${khatmaDaysLeft} days left`}
                  </p>
                </div>
              </div>

              {onUpdateKhatma && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenBookmarkPage(khatmaPage)}
                    className="min-h-[42px] px-4 rounded-full border border-[#DBC0C3]/70 dark:border-white/15 bg-[#F7F2F3] dark:bg-[#201F20] text-xs font-bold hover:border-[#6C1530]/40 dark:hover:border-[#FFB2BF]/40 whitespace-nowrap transition-colors"
                  >
                    {lang === 'ar' ? 'فتح المصحف' : 'Open Mushaf'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateKhatma(khatmaTarget, khatmaDailyPortion)}
                    className="min-h-[42px] px-5 rounded-full bg-[#276866] dark:bg-[#93D2CF] text-white dark:text-[#003736] text-xs font-bold hover:brightness-105 whitespace-nowrap shadow-xs transition-all"
                  >
                    {lang === 'ar'
                      ? `تسجيل ورد اليوم (+${formatNumber(khatmaDailyPortion, lang)})`
                      : `Log Wird (+${khatmaDailyPortion})`}
                  </button>
                </div>
              )}
            </div>

            {onUpdateKhatma && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#DBC0C3]/35 dark:border-white/10">
                <span className="text-xs font-semibold text-[#554245] dark:text-[#DBC0C3]">
                  {lang === 'ar' ? 'مدة الختمة المستهدفة:' : 'Target Khatma Duration:'}
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {[15, 30, 60, 90].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => onUpdateKhatma(d)}
                      className={`min-h-[34px] px-3.5 rounded-full text-xs font-bold transition-colors whitespace-nowrap ${
                        khatmaTarget === d
                          ? 'bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29]'
                          : 'bg-[#F7F2F3] dark:bg-[#201F20] text-[#554245] dark:text-[#DBC0C3] hover:bg-[#F8DCDF]/60 dark:hover:bg-white/10'
                      }`}
                    >
                      {formatNumber(d, lang)} {lang === 'ar' ? 'يوم' : 'd'}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {!profile.isGuest && onSyncCloudNow && (
            <div className="crystal-card card-lift rounded-3xl border border-white/90 dark:border-white/12 p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="w-11 h-11 rounded-full bg-[#AEEEEB]/70 dark:bg-[#00504E]/55 text-[#276866] dark:text-[#93D2CF] flex items-center justify-center shrink-0">
                  <Cloud className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                    {lang === 'ar' ? 'المزامنة السحابية الفورية' : 'Instant Cloud Sync'}
                  </h3>
                  <p className="text-xs text-[#554245] dark:text-[#DBC0C3]">
                    {lang === 'ar'
                      ? 'مزامنة كافة المفضلة والعلامات وخطة الختمة وسجل القراءة بين جميع أجهزتك'
                      : 'Sync favorites, bookmarks, khatma plan, and reading progress across all devices'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={syncingCloud}
                onClick={async () => {
                  setSyncingCloud(true);
                  try {
                    const ok = await onSyncCloudNow();
                    setSyncModalResult(ok ? 'success' : 'error');
                  } catch {
                    setSyncModalResult('error');
                  } finally {
                    setSyncingCloud(false);
                  }
                }}
                className="min-h-[44px] px-5 rounded-full bg-[#276866] dark:bg-[#93D2CF] text-white dark:text-[#003736] text-xs font-bold flex items-center gap-2 hover:brightness-105 transition-all disabled:opacity-60 whitespace-nowrap shadow-xs"
              >
                <RefreshCw className={`w-4 h-4 ${syncingCloud ? 'animate-spin' : ''}`} />
                <span>
                  {syncingCloud
                    ? lang === 'ar'
                      ? 'جارٍ التحديث...'
                      : 'Syncing...'
                    : lang === 'ar'
                    ? 'تحديث الآن'
                    : 'Sync Now'}
                </span>
              </button>
            </div>
          )}
        </>
      )}

      {/* Sleek In-App Cloud Sync Confirmation Modal */}
      {syncModalResult && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lang === 'ar' ? 'حالة المزامنة السحابية' : 'Cloud Sync Status'}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-sm rounded-3xl crystal-card border border-white/90 dark:border-white/15 p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-3">
              <span
                className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                  syncModalResult === 'success'
                    ? 'bg-[#AEEEEB]/75 dark:bg-[#00504E]/60 text-[#276866] dark:text-[#93D2CF]'
                    : 'bg-[#F8DCDF] dark:bg-[#8A2D46]/45 text-[#6C1530] dark:text-[#FFB2BF]'
                }`}
              >
                <CheckCircle2 className="w-5 h-5" />
              </span>
              <h3 className="text-base font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                {syncModalResult === 'success'
                  ? lang === 'ar'
                    ? 'تمت المزامنة'
                    : 'Sync Complete'
                  : lang === 'ar'
                  ? 'تعذر الاتصال بالسحابة'
                  : 'Sync Unavailable'}
              </h3>
            </div>
            <p className="text-xs sm:text-sm text-[#554245] dark:text-[#DBC0C3] leading-relaxed">
              {syncModalResult === 'success'
                ? lang === 'ar'
                  ? 'تمت مزامنة كافة المفضلة والعلامات المرجعية وخطة الختمة وسجل القراءة مع السحابة بنجاح.'
                  : 'All your favorites, bookmarks, khatma plan, and reading history have been synced to the cloud.'
                : lang === 'ar'
                ? 'تأكد من تأكيد بريدك الإلكتروني ومن اتصال الجهاز بالإنترنت ثم أعد المحاولة.'
                : 'Ensure your email is verified and your device is online, then try again.'}
            </p>
            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setSyncModalResult(null)}
                className="min-h-[44px] px-6 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] text-xs font-bold hover:brightness-105 transition-all"
              >
                {lang === 'ar' ? 'حسناً' : 'OK'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Guest Account Creation / Login / Forgot Password Inline Form */}
      {profile.isGuest && showAuthModal && (
        <div className="crystal-card rounded-3xl border border-white/90 dark:border-white/15 p-6 space-y-4 shadow-lg">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                {authMode === 'signup'
                  ? lang === 'ar'
                    ? 'إنشاء حساب جديد وحفظ التقدم سحابياً'
                    : 'Create Account & Sync Progress'
                  : authMode === 'forgot'
                  ? copy.forgotPassword
                  : copy.signIn}
              </h3>
              <p className="text-xs text-[#554245] dark:text-[#DBC0C3]">
                {authMode === 'forgot'
                  ? lang === 'ar'
                    ? 'أدخل بريدك الإلكتروني لإرسال رابط استعادة كلمة المرور باسم «نور».'
                    : 'Enter your email to receive a Nour password reset link.'
                  : lang === 'ar'
                  ? 'افتح المساعد الذكي «نور» (١٠ نقاط يومياً) والمزامنة السحابية للختمة والعلامات.'
                  : 'Unlock Nour Smart Assistant (10 pts/day) and isolated cloud sync for your Khatma and bookmarks.'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex p-1 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/40 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('signup');
                    setAuthNotice(null);
                  }}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors ${
                    authMode === 'signup'
                      ? 'bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29]'
                      : 'text-[#554245] dark:text-[#DBC0C3]'
                  }`}
                >
                  {copy.createAccount}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setAuthNotice(null);
                  }}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors ${
                    authMode === 'login' || authMode === 'forgot'
                      ? 'bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29]'
                      : 'text-[#554245] dark:text-[#DBC0C3]'
                  }`}
                >
                  {copy.signIn}
                </button>
              </div>
              <button
                type="button"
                onClick={() => setShowAuthModal(false)}
                aria-label={lang === 'ar' ? 'إغلاق' : 'Close'}
                className="w-8 h-8 rounded-full border border-[#DBC0C3]/60 dark:border-white/15 flex items-center justify-center hover:bg-[#F8DCDF]/50 dark:hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {authNotice && (
            <div
              className={`rounded-2xl border px-4 py-3 text-xs font-medium space-y-2 ${
                authNotice.type === 'error'
                  ? 'border-[#BA1A1A]/30 bg-[#FFDAD6]/60 dark:bg-[#93000A]/30 text-[#BA1A1A] dark:text-[#FFB4AB]'
                  : 'border-[#276866]/30 bg-[#AEEEEB]/55 dark:bg-[#00504E]/50 text-[#2E6E6C] dark:text-[#93D2CF]'
              }`}
            >
              <div className="flex items-start gap-2.5">
                {authNotice.type === 'info' && <MailCheck className="w-4 h-4 shrink-0 mt-0.5" />}
                <span>{authNotice.text}</span>
              </div>
              {authNotice.type === 'error' && authMode === 'signup' && (authNotice.text.includes('مسجل مسبقاً') || authNotice.text.includes('already registered')) && (
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setAuthNotice(null);
                  }}
                  className="text-xs font-bold underline text-[#6C1530] dark:text-[#FFB2BF]"
                >
                  {lang === 'ar' ? 'تسجيل الدخول بهذا البريد الآن' : 'Sign in with this email instead'}
                </button>
              )}
              {authNotice.type === 'error' && authMode === 'login' && (authNotice.text.includes('غير صحيحة') || authNotice.text.includes('Incorrect')) && (
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('forgot');
                    setAuthNotice(null);
                  }}
                  className="text-xs font-bold underline text-[#6C1530] dark:text-[#FFB2BF]"
                >
                  {lang === 'ar' ? 'استعادة كلمة المرور عبر البريد' : 'Reset password via email'}
                </button>
              )}
            </div>
          )}

          <form onSubmit={handleGuestEmailAuth} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {authMode === 'signup' && (
              <label className="block space-y-1 sm:col-span-2">
                <span className="text-xs font-semibold">{copy.fullName}</span>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={lang === 'ar' ? 'مثال: محمد عبدالله' : 'e.g. Muhammad Ali'}
                  className="w-full min-h-[44px] px-4 rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/60 dark:border-white/15 text-sm focus:outline-none focus:border-[#6C1530] dark:focus:border-[#FFB2BF]"
                />
              </label>
            )}
            <label className={`block space-y-1 ${authMode === 'forgot' || authMode === 'signup' ? 'sm:col-span-2' : ''}`}>
              <span className="text-xs font-semibold">{copy.email}</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full min-h-[44px] px-4 rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/60 dark:border-white/15 text-sm focus:outline-none focus:border-[#6C1530] dark:focus:border-[#FFB2BF]"
              />
            </label>
            {authMode !== 'forgot' && (
              <label className="block space-y-1">
                <span className="text-xs font-semibold">{copy.password}</span>
                <div className="relative">
                  <input
                    type={showPass ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full min-h-[44px] px-4 rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/60 dark:border-white/15 text-sm focus:outline-none focus:border-[#6C1530] dark:focus:border-[#FFB2BF]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass(!showPass)}
                    aria-label="Toggle password"
                    className="absolute inset-y-1 end-1.5 w-8 h-8 my-auto rounded-full flex items-center justify-center text-[#554245] dark:text-[#DBC0C3] hover:bg-[#F8DCDF]/60"
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </label>
            )}
            {authMode === 'signup' && (
              <label className="block space-y-1">
                <span className="text-xs font-semibold">
                  {lang === 'ar' ? 'تأكيد كلمة المرور' : 'Confirm Password'}
                </span>
                <input
                  type={showPass ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full min-h-[44px] px-4 rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/60 dark:border-white/15 text-sm focus:outline-none focus:border-[#6C1530] dark:focus:border-[#FFB2BF]"
                />
              </label>
            )}

            {authMode === 'signup' && (password.length > 0 || confirmPassword.length > 0) && (
              <div className="sm:col-span-2 space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-[#554245] dark:text-[#DBC0C3]">
                  <span>{copy.passwordStrength}</span>
                  <span>
                    {guestPasswordStrength >= 3
                      ? copy.strong
                      : guestPasswordStrength === 2
                      ? copy.medium
                      : copy.weak}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5 h-1.5">
                  {[1, 2, 3].map((step) => (
                    <div
                      key={step}
                      className={`rounded-full ${
                        guestPasswordStrength >= step
                          ? guestPasswordStrength >= 3
                            ? 'bg-[#276866] dark:bg-[#93D2CF]'
                            : guestPasswordStrength === 2
                            ? 'bg-[#6C1530] dark:bg-[#FFB2BF]'
                            : 'bg-[#BA1A1A]'
                          : 'bg-[#DBC0C3]/35 dark:bg-white/15'
                      }`}
                    />
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px]">
                  <span className={password.length >= 6 ? 'text-[#276866] dark:text-[#93D2CF] font-semibold' : 'text-[#554245]'}>
                    {password.length >= 6 ? '✓ ' : '• '}
                    {lang === 'ar' ? '٦ أحرف على الأقل' : 'At least 6 characters'}
                  </span>
                  {confirmPassword.length > 0 && (
                    <span className={password === confirmPassword ? 'text-[#276866] dark:text-[#93D2CF] font-semibold' : 'text-[#BA1A1A] font-semibold'}>
                      {password === confirmPassword
                        ? lang === 'ar'
                          ? '✓ متطابقتان'
                          : '✓ Passwords match'
                        : lang === 'ar'
                        ? '✕ غير متطابقتين'
                        : '✕ Do not match'}
                    </span>
                  )}
                </div>
              </div>
            )}

            {authMode === 'login' && (
              <div className="sm:col-span-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    if (onOpenAuthActionPage) {
                      onOpenAuthActionPage({ kind: 'resetPassword', email: email.trim() });
                    } else {
                      setAuthMode('forgot');
                      setAuthNotice(null);
                    }
                  }}
                  className="text-xs font-bold text-[#6C1530] dark:text-[#FFB2BF] hover:underline"
                >
                  {copy.forgotPassword}
                </button>
              </div>
            )}

            {authMode === 'signup' && (
              <label className="flex items-center gap-2.5 text-xs cursor-pointer sm:col-span-2">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={acceptedTerms}
                  onClick={() => setAcceptedTerms(!acceptedTerms)}
                  className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 ${
                    acceptedTerms
                      ? 'bg-[#6C1530] dark:bg-[#FFB2BF] border-[#6C1530] dark:border-[#FFB2BF] text-white dark:text-[#620C29]'
                      : 'border-[#DBC0C3] dark:border-white/25 bg-[#F7F2F3] dark:bg-[#201F20]'
                  }`}
                >
                  {acceptedTerms && <Check className="w-3.5 h-3.5" />}
                </button>
                <span>{copy.acceptTerms}</span>
              </label>
            )}

            <div className="sm:col-span-2 flex flex-wrap items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={busyAuth || googleBusy || (authMode === 'forgot' && resetCooldown > 0)}
                className="min-h-[44px] px-6 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] text-xs font-bold hover:brightness-105 disabled:opacity-60 transition-all flex items-center gap-2"
              >
                {busyAuth && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>
                  {authMode === 'signup'
                    ? copy.createAccount
                    : authMode === 'forgot'
                    ? resetCooldown > 0
                      ? lang === 'ar'
                        ? `إعادة الإرسال (${resetCooldown}ث)`
                        : `Resend (${resetCooldown}s)`
                      : copy.resetPassword
                    : copy.signIn}
                </span>
              </button>
              {authMode === 'forgot' ? (
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setAuthNotice(null);
                  }}
                  className="min-h-[44px] px-5 rounded-full border border-[#DBC0C3] dark:border-white/15 text-xs font-semibold hover:bg-[#F8DCDF]/50"
                >
                  {copy.backToLogin}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busyAuth || googleBusy}
                  onClick={handleUpgradeGoogle}
                  className="min-h-[44px] px-5 rounded-full border border-[#DBC0C3] dark:border-white/15 bg-[#F7F2F3] dark:bg-[#201F20] text-xs font-bold hover:border-[#6C1530] dark:hover:border-[#FFB2BF] disabled:opacity-60 flex items-center gap-2"
                >
                  {googleBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#6C1530] dark:text-[#FFB2BF]" />
                  ) : (
                    <GoogleBrandIcon className="w-4 h-4" />
                  )}
                  <span>{copy.continueWithGoogle}</span>
                </button>
              )}
            </div>
          </form>
        </div>
      )}

      {/* Streak + Weekly Chart + Achievements + Bookmarks (Overview Tab) */}
      {profileTab === 'overview' && (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <div className="lg:col-span-6 crystal-card card-lift rounded-3xl border border-white/90 dark:border-white/12 p-6 flex flex-col justify-between gap-5">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">{copy.weeklyActivity}</h3>
                  <p className="text-xs text-[#554245] dark:text-[#DBC0C3] tabular-nums">
                    {formatNumber(totalPagesRead, lang)} {copy.page}
                  </p>
                </div>
                <div className="flex items-center gap-2 text-sm font-bold text-[#6C1530] dark:text-[#FFB2BF] tabular-nums">
                  <span className="w-8 h-8 rounded-full bg-[#F8DCDF] dark:bg-[#8A2D46]/40 flex items-center justify-center">
                    <Flame className="w-4 h-4" />
                  </span>
                  <span>
                    {formatNumber(profile.streakDays, lang)} {copy.streakDays}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-7 gap-2 sm:gap-3 items-end h-40 pt-2">
                {profile.weeklyPages.map((val, idx) => {
                  const pct = Math.max(12, Math.round((val / maxWeekly) * 100));
                  const isToday = idx === todayIdx;
                  return (
                    <div key={idx} className="flex flex-col items-center gap-2 h-full justify-end">
                      <span className="text-[11px] font-bold text-[#554245] dark:text-[#DBC0C3] tabular-nums">
                        {formatNumber(val, lang)}
                      </span>
                      <div
                        className={`w-6 sm:w-7 flex-1 rounded-full p-0.5 flex items-end overflow-hidden ${
                          isToday
                            ? 'bg-[#F8DCDF]/80 dark:bg-[#8A2D46]/35 ring-1 ring-[#6C1530]/40 dark:ring-[#FFB2BF]/40'
                            : 'bg-[#F7F2F3] dark:bg-[#201F20]'
                        }`}
                      >
                        <div
                          className="w-full rounded-full bg-gradient-to-t from-[#6C1530] to-[#276866] dark:from-[#FFB2BF] dark:to-[#93D2CF] transition-all duration-300"
                          style={{ height: `${pct}%` }}
                        />
                      </div>
                      <span
                        className={`w-7 h-7 rounded-full border flex items-center justify-center text-[11px] font-bold ${
                          isToday
                            ? 'bg-[#6C1530] dark:bg-[#FFB2BF] border-[#6C1530] dark:border-[#FFB2BF] text-white dark:text-[#620C29]'
                            : 'bg-[#F7F2F3] dark:bg-[#201F20] border-[#DBC0C3]/40 dark:border-white/10 text-[#554245] dark:text-[#DBC0C3]'
                        }`}
                      >
                        {weekdayLabels[idx]}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-6 crystal-card card-lift rounded-3xl border border-white/90 dark:border-white/12 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold flex items-center gap-2.5 text-[#1C1B1C] dark:text-[#E6E1E2]">
                  <span className="w-8 h-8 rounded-full bg-[#F8DCDF] dark:bg-[#8A2D46]/40 text-[#6C1530] dark:text-[#FFB2BF] flex items-center justify-center">
                    <Award className="w-4 h-4" />
                  </span>
                  <span>{copy.achievements}</span>
                </h3>
                <span className="text-xs font-bold text-[#276866] dark:text-[#93D2CF] tabular-nums">
                  {formatNumber(achievements.filter((a) => a.unlocked).length, lang)} / {formatNumber(achievements.length, lang)}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {achievements.map((a) => (
                  <div
                    key={a.id}
                    className={`rounded-2xl border p-3 text-center space-y-1.5 transition-colors ${
                      a.unlocked
                        ? 'border-[#6C1530]/35 dark:border-[#FFB2BF]/35 bg-[#F8DCDF]/45 dark:bg-[#8A2D46]/25'
                        : 'border-[#DBC0C3]/35 dark:border-white/10 bg-[#F7F2F3]/80 dark:bg-[#201F20]/80 opacity-65'
                    }`}
                  >
                    <div
                      className={`w-9 h-9 mx-auto rounded-full flex items-center justify-center ${
                        a.unlocked
                          ? 'bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29]'
                          : 'bg-white dark:bg-[#1C1B1C] text-[#554245] dark:text-[#DBC0C3]'
                      }`}
                    >
                      {a.unlocked ? <CheckCircle2 className="w-4 h-4" /> : <Award className="w-4 h-4" />}
                    </div>
                    <p className="text-xs font-bold leading-snug text-[#1C1B1C] dark:text-[#E6E1E2]">{a.title}</p>
                    <p className="text-[10px] text-[#554245] dark:text-[#DBC0C3] leading-tight">{a.subtitle}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="crystal-card card-lift rounded-3xl border border-white/90 dark:border-white/12 p-6 space-y-4">
            <h3 className="text-base font-bold flex items-center gap-2.5 text-[#1C1B1C] dark:text-[#E6E1E2]">
              <span className="w-8 h-8 rounded-full bg-[#AEEEEB]/70 dark:bg-[#00504E]/55 text-[#276866] dark:text-[#93D2CF] flex items-center justify-center">
                <Bookmark className="w-4 h-4" />
              </span>
              <span>
                {copy.savedBookmarks} ({formatNumber(bookmarks.length, lang)})
              </span>
            </h3>
            {bookmarks.length === 0 ? (
              <p className="text-xs text-[#554245] dark:text-[#DBC0C3] py-3">
                {lang === 'ar' ? 'اضغط على أي آية في المصحف لحفظها أو إضافة ملاحظة.' : 'Tap any verse in the Mushaf to bookmark or add a note.'}
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto">
                {bookmarks.map((bm) => {
                  const ch = chapters.find((c) => c.id === bm.surahNumber);
                  const swatchColor =
                    bm.highlightColor === 'emerald'
                      ? 'bg-[#276866]'
                      : bm.highlightColor === 'sky'
                      ? 'bg-sky-500'
                      : bm.highlightColor === 'rose'
                      ? 'bg-[#6C1530]'
                      : 'bg-[#c9a44c]';
                  return (
                    <div
                      key={bm.verseKey}
                      className="rounded-2xl border border-[#DBC0C3]/40 dark:border-white/10 bg-[#F7F2F3]/85 dark:bg-[#201F20]/85 p-3 flex items-center justify-between gap-2 hover:border-[#6C1530]/40 dark:hover:border-[#FFB2BF]/40 transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenBookmarkPage(bm.pageNumber)}
                        className="text-start flex-1 min-w-0 flex items-start gap-2.5"
                      >
                        <span className={`w-2.5 h-2.5 rounded-full ${swatchColor} shrink-0 mt-1`} aria-hidden="true" />
                        <div className="min-w-0">
                          <p className="font-bold text-xs text-[#1C1B1C] dark:text-[#E6E1E2]">
                            {ch ? (lang === 'ar' ? ch.name_arabic : ch.name_simple) : bm.surahNumber} ·{' '}
                            {bm.verseKey}
                          </p>
                          {bm.note && <p className="text-[11px] text-[#554245] dark:text-[#DBC0C3] truncate">{bm.note}</p>}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveBookmark(bm.verseKey)}
                        aria-label={lang === 'ar' ? 'حذف العلامة' : 'Delete bookmark'}
                        className="w-9 h-9 rounded-full bg-[#FFDAD6]/60 dark:bg-[#93000A]/35 flex items-center justify-center text-[#BA1A1A] dark:text-[#FFB4AB] hover:brightness-95 shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Official Nour Platforms Card (Managed by Admin) */}
          <OfficialPlatformsSection
            lang={lang}
            config={officialPlatforms || DEFAULT_OFFICIAL_PLATFORMS_CONFIG}
            onEditInAdmin={onOpenAdminPlatforms}
          />
        </>
      )}

      {/* Categorized Crystal Settings Tab — Grouped Cards Matching "بلور" */}
      {profileTab === 'settings' && (
        <div className="space-y-4">
          {/* Group 1: Appearance & Language */}
          <div className="crystal-card rounded-3xl border border-white/90 dark:border-white/12 overflow-hidden">
            <div className="px-5 py-4 border-b border-[#DBC0C3]/30 dark:border-white/10 flex items-center gap-2.5 text-sm font-bold text-[#6C1530] dark:text-[#FFB2BF]">
              <span className="w-8 h-8 rounded-full bg-[#F8DCDF] dark:bg-[#8A2D46]/40 flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4" />
              </span>
              <span>{lang === 'ar' ? 'المظهر واللغة' : 'Appearance & Language'}</span>
            </div>
            <div className="divide-y divide-[#DBC0C3]/30 dark:divide-white/10">
              <button
                type="button"
                onClick={onToggleLang}
                className="w-full min-h-[60px] px-5 flex items-center justify-between text-xs font-bold hover:bg-[#F7F2F3]/80 dark:hover:bg-white/5 transition-colors"
              >
                <span className="flex items-center gap-3">
                  <span className="w-9 h-9 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] flex items-center justify-center shrink-0 text-[#276866] dark:text-[#93D2CF]">
                    <Globe className="w-4 h-4" />
                  </span>
                  <span>{copy.languageLabel}</span>
                </span>
                <span className="px-3 py-1 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] text-[#554245] dark:text-[#DBC0C3] text-[11px] font-bold">
                  {lang === 'ar' ? 'العربية (RTL)' : 'English (LTR)'}
                </span>
              </button>

              <button
                type="button"
                onClick={onToggleTheme}
                className="w-full min-h-[60px] px-5 flex items-center justify-between text-xs font-bold hover:bg-[#F7F2F3]/80 dark:hover:bg-white/5 transition-colors"
              >
                <span className="flex items-center gap-3">
                  <span className="w-9 h-9 rounded-full bg-[#F8DCDF]/80 dark:bg-[#8A2D46]/35 flex items-center justify-center shrink-0 text-[#6C1530] dark:text-[#FFB2BF]">
                    {theme === 'light' ? (
                      <Sun className="w-4 h-4" />
                    ) : (
                      <Moon className="w-4 h-4" />
                    )}
                  </span>
                  <span>{copy.themeLabel}</span>
                </span>
                <span className="flex items-center gap-2">
                  <span className="text-[#554245] dark:text-[#DBC0C3] text-[11px] font-bold">
                    {theme === 'light' ? copy.lightMode : copy.darkMode}
                  </span>
                  <span
                    aria-hidden="true"
                    className={`w-10 h-5 rounded-full p-0.5 flex items-center transition-colors ${
                      theme === 'dark' ? 'bg-[#6C1530] dark:bg-[#FFB2BF] justify-end' : 'bg-[#DBC0C3]/75 justify-start'
                    }`}
                  >
                    <span className="w-4 h-4 rounded-full bg-white dark:bg-[#141314] shadow-xs" />
                  </span>
                </span>
              </button>
            </div>
          </div>

          {/* Group 2: Recitation, Audio & Alerts */}
          <div className="crystal-card rounded-3xl border border-white/90 dark:border-white/12 overflow-hidden">
            <div className="px-5 py-4 border-b border-[#DBC0C3]/30 dark:border-white/10 flex items-center gap-2.5 text-sm font-bold text-[#276866] dark:text-[#93D2CF]">
              <span className="w-8 h-8 rounded-full bg-[#AEEEEB]/70 dark:bg-[#00504E]/55 flex items-center justify-center shrink-0">
                <Bell className="w-4 h-4" />
              </span>
              <span>{lang === 'ar' ? 'التلاوة والصوت والتنبيهات' : 'Recitation, Audio & Alerts'}</span>
            </div>
            <div className="divide-y divide-[#DBC0C3]/30 dark:divide-white/10">
              {onSelectDefaultReciter && (() => {
                const selectedDefReciterId = profile.defaultReciterId || 7;
                const selectedDefReciter = recitersCatalog.find((r) => r.id === selectedDefReciterId);
                return (
                  <div className="w-full min-h-[64px] px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs font-bold">
                    <span className="flex items-center gap-3">
                      <ReciterAvatar
                        name={selectedDefReciter?.name || ''}
                        reciterId={selectedDefReciterId}
                        size="sm"
                      />
                      <span>{lang === 'ar' ? 'القارئ الافتراضي للتشغيل' : 'Default Preferred Reciter'}</span>
                    </span>
                    <select
                      value={selectedDefReciterId}
                      onChange={(e) => onSelectDefaultReciter(Number(e.target.value))}
                      aria-label={lang === 'ar' ? 'اختيار القارئ الافتراضي' : 'Select default reciter'}
                      className="min-h-[40px] max-w-[220px] px-3.5 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/60 dark:border-white/15 text-xs font-bold focus:outline-none focus:border-[#6C1530] dark:focus:border-[#FFB2BF]"
                    >
                      {recitersCatalog.length > 0 ? (
                        recitersCatalog.slice(0, 60).map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name}
                          </option>
                        ))
                      ) : (
                        <option value={selectedDefReciterId}>
                          {lang === 'ar' ? `قارئ رقم ${formatNumber(selectedDefReciterId, lang)}` : `Reciter #${selectedDefReciterId}`}
                        </option>
                      )}
                    </select>
                  </div>
                );
              })()}

              <button
                type="button"
                onClick={handleToggleNotif}
                className="w-full min-h-[60px] px-5 flex items-center justify-between text-xs font-bold hover:bg-[#F7F2F3]/80 dark:hover:bg-white/5 transition-colors"
              >
                <span className="flex items-center gap-3">
                  <span className="w-9 h-9 rounded-full bg-[#AEEEEB]/55 dark:bg-[#00504E]/50 text-[#276866] dark:text-[#93D2CF] flex items-center justify-center shrink-0">
                    <Bell className="w-4 h-4" />
                  </span>
                  <span>{copy.notificationsLabel}</span>
                </span>
                <span className="flex items-center gap-2 shrink-0">
                  <span className={`text-[11px] font-bold ${notificationsOn ? 'text-[#276866] dark:text-[#93D2CF]' : 'text-[#554245] dark:text-[#DBC0C3]'}`}>
                    {notificationsOn ? (lang === 'ar' ? 'مفعّل' : 'On') : lang === 'ar' ? 'متوقف' : 'Off'}
                  </span>
                  <span
                    aria-hidden="true"
                    className={`w-10 h-5 rounded-full p-0.5 flex items-center transition-colors ${
                      notificationsOn ? 'bg-[#276866] dark:bg-[#93D2CF] justify-end' : 'bg-[#DBC0C3]/75 dark:bg-white/20 justify-start'
                    }`}
                  >
                    <span className="w-4 h-4 rounded-full bg-white dark:bg-[#141314] shadow-xs" />
                  </span>
                </span>
              </button>

              {onToggleFlipToSilence && (
                <button
                  type="button"
                  onClick={onToggleFlipToSilence}
                  className="w-full min-h-[60px] px-5 flex items-center justify-between text-xs font-bold hover:bg-[#F7F2F3]/80 dark:hover:bg-white/5 transition-colors"
                >
                  <span className="flex items-center gap-3 text-start">
                    <span className="w-9 h-9 rounded-full bg-[#F8DCDF]/80 dark:bg-[#8A2D46]/35 text-[#6C1530] dark:text-[#FFB2BF] flex items-center justify-center shrink-0">
                      <Smartphone className="w-4 h-4" />
                    </span>
                    <span>
                      {lang === 'ar'
                        ? 'كتم الأذان عند قلب الهاتف'
                        : 'Flip Phone to Silence Athan'}
                    </span>
                  </span>
                  <span className="flex items-center gap-2 shrink-0">
                    <span className={`text-[11px] font-bold ${flipToSilenceOn ? 'text-[#276866] dark:text-[#93D2CF]' : 'text-[#554245] dark:text-[#DBC0C3]'}`}>
                      {flipToSilenceOn ? (lang === 'ar' ? 'مفعّل' : 'On') : lang === 'ar' ? 'متوقف' : 'Off'}
                    </span>
                    <span
                      aria-hidden="true"
                      className={`w-10 h-5 rounded-full p-0.5 flex items-center transition-colors ${
                        flipToSilenceOn ? 'bg-[#276866] dark:bg-[#93D2CF] justify-end' : 'bg-[#DBC0C3]/75 dark:bg-white/20 justify-start'
                      }`}
                    >
                      <span className="w-4 h-4 rounded-full bg-white dark:bg-[#141314] shadow-xs" />
                    </span>
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Group 3: App Share, Security & Account */}
          <div className="crystal-card rounded-3xl border border-white/90 dark:border-white/12 overflow-hidden">
            <div className="px-5 py-4 border-b border-[#DBC0C3]/30 dark:border-white/10 flex items-center gap-2.5 text-sm font-bold text-[#6C1530] dark:text-[#FFB2BF]">
              <span className="w-8 h-8 rounded-full bg-[#F8DCDF] dark:bg-[#8A2D46]/40 flex items-center justify-center shrink-0">
                <KeyRound className="w-4 h-4" />
              </span>
              <span>{lang === 'ar' ? 'مشاركة التطبيق والأمان والحساب' : 'Share App, Security & Account'}</span>
            </div>

            <div className="divide-y divide-[#DBC0C3]/30 dark:divide-white/10">
              {!Capacitor.isNativePlatform() &&
                appDownloadConfig &&
                isAppDownloadAvailable(appDownloadConfig) &&
                onDownloadApp && (
                  <div className="p-4 bg-[#AEEEEB]/25 dark:bg-[#00504E]/25 space-y-1.5">
                    <button
                      type="button"
                      disabled={downloadingApp}
                      onClick={onDownloadApp}
                      className="w-full min-h-[52px] px-4 rounded-2xl bg-[#276866] dark:bg-[#93D2CF] text-white dark:text-[#003736] flex items-center justify-between text-xs font-bold hover:brightness-105 transition-all disabled:opacity-70 shadow-xs"
                    >
                      <span className="flex items-center gap-3">
                        {(() => {
                          const dlIcon = resolveAppIconSlot(navIcons, customIcons, 'appDownload', '');
                          if (dlIcon.hidden) return null;
                          return (
                            <span className="w-8 h-8 rounded-full bg-white/20 dark:bg-black/15 flex items-center justify-center shrink-0">
                              {downloadingApp ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <CrystalSlotIcon iconKey="appDownload" className="text-[19px]" />
                              )}
                            </span>
                          );
                        })()}
                        <span>
                          {downloadingApp
                            ? lang === 'ar'
                              ? `جاري التحميل (${downloadAppProgress}%)`
                              : `Downloading (${downloadAppProgress}%)`
                            : lang === 'ar'
                            ? 'تحميل تطبيق الأندرويد (APK)'
                            : 'Download Android App (APK)'}
                        </span>
                      </span>
                      <span className="tabular-nums opacity-85">
                        v{appDownloadConfig.versionLabel}
                        {appDownloadConfig.sourceType === 'file' && appDownloadConfig.fileSizeBytes > 0
                          ? ` · ${formatApkSizeMb(appDownloadConfig.fileSizeBytes)}`
                          : ''}
                      </span>
                    </button>
                    {downloadAppError && (
                      <p className="text-[11px] text-[#BA1A1A] dark:text-[#FFB4AB] px-2">{downloadAppError}</p>
                    )}
                  </div>
                )}

              <button
                type="button"
                onClick={() => void shareNourApp(lang, appDownloadConfig)}
                className="w-full min-h-[60px] px-5 flex items-center justify-between text-xs font-bold hover:bg-[#F7F2F3]/80 dark:hover:bg-white/5 transition-colors"
              >
                <span className="flex items-center gap-3">
                  <span className="w-9 h-9 rounded-full bg-[#AEEEEB]/55 dark:bg-[#00504E]/50 text-[#276866] dark:text-[#93D2CF] flex items-center justify-center shrink-0">
                    <Share2 className="w-4 h-4" />
                  </span>
                  <span>{lang === 'ar' ? 'مشاركة تطبيق نور' : 'Share Nour App'}</span>
                </span>
                <span className="px-3 py-1 rounded-full bg-[#F8DCDF]/80 dark:bg-[#8A2D46]/35 text-[#6C1530] dark:text-[#FFB2BF] text-[11px] font-bold">
                  {lang === 'ar' ? 'مشاركة' : 'Share'}
                </span>
              </button>

              {!profile.isGuest && profile.email && (
                <button
                  type="button"
                  disabled={!onOpenAuthActionPage && (sendingReset || resetCooldown > 0)}
                  onClick={() => {
                    if (onOpenAuthActionPage) {
                      onOpenAuthActionPage({ kind: 'resetPassword', email: profile.email });
                    } else {
                      void handleSendProfilePasswordReset();
                    }
                  }}
                  className="w-full min-h-[60px] px-5 flex items-center justify-between text-xs font-bold hover:bg-[#F7F2F3]/80 dark:hover:bg-white/5 disabled:opacity-60 transition-colors"
                >
                  <span className="flex items-center gap-3">
                    <span className="w-9 h-9 rounded-full bg-[#F8DCDF]/80 dark:bg-[#8A2D46]/35 text-[#6C1530] dark:text-[#FFB2BF] flex items-center justify-center shrink-0">
                      {sendingReset ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <KeyRound className="w-4 h-4" />
                      )}
                    </span>
                    <span>
                      {lang === 'ar' ? 'استعادة أو تغيير كلمة المرور' : 'Reset / Change Password'}
                    </span>
                  </span>
                  <span className="text-[#6C1530] dark:text-[#FFB2BF]">
                    {onOpenAuthActionPage
                      ? lang === 'ar'
                        ? 'فتح الصفحة'
                        : 'Open Page'
                      : resetCooldown > 0
                      ? lang === 'ar'
                        ? `أُرسل (${resetCooldown}ث)`
                        : `Sent (${resetCooldown}s)`
                      : lang === 'ar'
                      ? 'إرسال رابط'
                      : 'Send Link'}
                  </span>
                </button>
              )}

              {onOpenSupportAssistant && (
                <button
                  type="button"
                  onClick={onOpenSupportAssistant}
                  className="w-full min-h-[60px] px-5 flex items-center justify-between text-xs font-bold hover:bg-[#F7F2F3]/80 dark:hover:bg-white/5 transition-colors"
                >
                  <span className="flex items-center gap-3">
                    <span className="w-9 h-9 rounded-full bg-[#AEEEEB]/55 dark:bg-[#00504E]/50 text-[#276866] dark:text-[#93D2CF] flex items-center justify-center shrink-0">
                      <CrystalSlotIcon iconKey="support" className="text-[19px]" />
                    </span>
                    <span className="flex flex-col text-start">
                      <span>{lang === 'ar' ? 'الدعم المباشر وردود الإدارة' : 'Direct Support & Admin Replies'}</span>
                      <span className="text-[10px] font-normal text-[#554245] dark:text-[#DBC0C3]">
                        {lang === 'ar' ? 'عبر رفيق نور الذكي (مجاناً)' : 'Inside Nour Companion (Free)'}
                      </span>
                    </span>
                  </span>
                  <span className="px-3 py-1 rounded-full bg-[#AEEEEB]/75 dark:bg-[#00504E]/60 text-[#2E6E6C] dark:text-[#93D2CF] text-[11px] font-bold">
                    {lang === 'ar' ? 'فتح' : 'Open'}
                  </span>
                </button>
              )}

              <div className="w-full min-h-[60px] px-5 py-3 flex items-center justify-between gap-3 text-xs font-bold">
                <span className="flex items-center gap-3">
                  <span className="w-9 h-9 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] text-[#554245] dark:text-[#DBC0C3] flex items-center justify-center shrink-0">
                    <Info className="w-4 h-4" />
                  </span>
                  <span className="flex flex-col text-start">
                    <span>{lang === 'ar' ? 'عن تطبيق نور' : 'About Nour'}</span>
                    <span className="text-[10px] font-mono font-normal text-[#554245] dark:text-[#DBC0C3]" dir="ltr">
                      yuseef.tel · com.yuseeftel.nourquran
                    </span>
                  </span>
                </span>
                <span className="px-3 py-1 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] text-[#554245] dark:text-[#DBC0C3] text-[11px] font-bold shrink-0">
                  {lang === 'ar' ? 'الإصدار ١.١ · عالمي' : 'v1.1 · Global'}
                </span>
              </div>
            </div>

            <div className="p-4 border-t border-[#DBC0C3]/30 dark:border-white/10 flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={onLogout}
                className="flex-1 min-h-[46px] px-4 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/65 dark:border-white/15 text-xs font-bold flex items-center justify-center gap-2 hover:bg-[#F8DCDF]/55 dark:hover:bg-white/10 transition-colors"
              >
                <LogOut className="w-4 h-4" />
                <span>{copy.logout}</span>
              </button>
              {!profile.isGuest && (
                <button
                  type="button"
                  onClick={onDeleteAccount}
                  className="min-h-[46px] px-5 rounded-full bg-[#FFDAD6]/65 dark:bg-[#93000A]/35 border border-[#BA1A1A]/30 text-[#BA1A1A] dark:text-[#FFB4AB] text-xs font-bold hover:brightness-95 transition-all"
                >
                  {copy.deleteAccount}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Offline Access & Downloads Manager (Offline Tab) */}
      {profileTab === 'offline' && (
      <div className="crystal-card rounded-3xl border border-white/90 dark:border-white/12 p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-11 h-11 rounded-full bg-[#F8DCDF] dark:bg-[#8A2D46]/40 text-[#6C1530] dark:text-[#FFB2BF] flex items-center justify-center shrink-0">
              <HardDriveDownload className="w-5 h-5" />
            </span>
            <div>
              <h3 className="text-base font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                {lang === 'ar' ? 'العمل دون إنترنت والتلاوات المحفوظة' : 'Offline Quran & Audio Vault'}
              </h3>
              <p className="text-xs text-[#554245] dark:text-[#DBC0C3]">
                {builtInOfflineReady
                  ? lang === 'ar'
                    ? 'المصحف الشريف (٦٠٤ صفحة) مدمج داخل التطبيق ويعمل تلقائياً بدون إنترنت وبدون تحميل.'
                    : 'All 604 Quran pages are built-in and ready offline automatically with zero downloads.'
                  : lang === 'ar'
                  ? 'احفظ صفحات المصحف والتلاوات الصوتية على جهازك للقراءة والاستماع بلا اتصال.'
                  : 'Save Mushaf pages and audio recitations locally for full offline access.'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <span className="px-3 py-1.5 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] text-xs font-bold text-[#6C1530] dark:text-[#FFB2BF] tabular-nums">
              {formatNumber(cachedPagesCount, lang)} / {formatNumber(604, lang)} {copy.page}
            </span>
            {onOpenLibrary && (
              <button
                type="button"
                onClick={onOpenLibrary}
                className="min-h-[40px] px-4 rounded-full bg-[#AEEEEB]/65 dark:bg-[#00504E]/55 text-[#2E6E6C] dark:text-[#93D2CF] text-xs font-bold hover:brightness-95 transition-all inline-flex items-center gap-2"
              >
                <CrystalSlotIcon iconKey="library" className="text-[18px]" />
                <span>{lang === 'ar' ? 'فتح المكتبة ←' : 'Open Library →'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Mushaf Offline Status + Optional Tajweed Pack */}
        <div className="rounded-2xl bg-[#F7F2F3]/90 dark:bg-[#201F20]/90 border border-[#DBC0C3]/40 dark:border-white/10 p-4 sm:p-5 space-y-3.5">
          <div className="flex items-center justify-between text-xs font-bold">
            <span className="flex items-center gap-2 text-[#1C1B1C] dark:text-[#E6E1E2]">
              <BookOpen className="w-4 h-4 text-[#6C1530] dark:text-[#FFB2BF]" />
              <span>
                {builtInOfflineReady
                  ? lang === 'ar'
                    ? 'المصحف الشريف مدمج وجاهز دون إنترنت'
                    : 'Built-in Mushaf Ready Offline'
                  : lang === 'ar'
                  ? 'جاهزية المصحف الشريف دون اتصال'
                  : 'Offline Mushaf Readiness'}
              </span>
            </span>
            <span className="tabular-nums text-[#276866] dark:text-[#93D2CF]">
              {formatNumber(Math.round((cachedPagesCount / 604) * 100), lang)}%
            </span>
          </div>
          <progress
            max={100}
            value={Math.min(100, Math.round((cachedPagesCount / 604) * 100))}
            aria-label={lang === 'ar' ? 'نسبة جاهزية المصحف دون إنترنت' : 'Offline Mushaf readiness'}
            className="crystal-download-progress w-full h-2.5 rounded-full overflow-hidden block"
          />

          {downloadingPack ? (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <span className="text-xs font-bold text-[#6C1530] dark:text-[#FFB2BF] tabular-nums">
                {lang === 'ar'
                  ? `جاري التنزيل: ${formatNumber(downloadProgress.done, lang)} / ${formatNumber(downloadProgress.total, lang)} صفحة...`
                  : `Downloading ${downloadProgress.done} / ${downloadProgress.total} pages...`}
              </span>
              <button
                type="button"
                onClick={handleCancelDownload}
                className="min-h-[38px] px-4 rounded-full bg-[#FFDAD6]/65 dark:bg-[#93000A]/35 border border-[#BA1A1A]/30 text-[#BA1A1A] dark:text-[#FFB4AB] text-xs font-bold flex items-center gap-1.5"
              >
                <X className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'إيقاف' : 'Cancel'}</span>
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => void handleDownloadPack('juz30')}
                className="min-h-[44px] px-4 rounded-full border border-[#DBC0C3] dark:border-white/15 bg-white dark:bg-[#1C1B1C] text-xs font-bold flex items-center gap-2 hover:border-[#6C1530]/40 dark:hover:border-[#FFB2BF]/40 transition-colors"
              >
                <Download className="w-4 h-4 text-[#6C1530] dark:text-[#FFB2BF]" />
                <span>{lang === 'ar' ? 'تخزين ألوان التجويد لجزء عمّ' : 'Cache Tajweed Colors (Juz 30)'}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleDownloadPack('full')}
                className="min-h-[44px] px-5 rounded-full bg-[#276866] dark:bg-[#93D2CF] text-white dark:text-[#003736] text-xs font-bold flex items-center gap-2 hover:brightness-105 transition-all shadow-xs"
              >
                <HardDriveDownload className="w-4 h-4" />
                <span>{lang === 'ar' ? 'تخزين ألوان التجويد كاملة (اختياري)' : 'Cache Full Tajweed Colors (Optional)'}</span>
              </button>
              {cachedPagesCount > 0 && !builtInOfflineReady && (
                <button
                  type="button"
                  onClick={() => void handleClearMushafCache()}
                  className="min-h-[44px] px-4 rounded-full border border-[#BA1A1A]/30 text-[#BA1A1A] dark:text-[#FFB4AB] text-xs font-bold hover:bg-[#FFDAD6]/40 transition-colors"
                >
                  {lang === 'ar' ? 'مسح الذاكرة المؤقتة' : 'Clear Cache'}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Downloaded Audio Tracks Manager */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-bold flex items-center gap-2 text-[#1C1B1C] dark:text-[#E6E1E2]">
              <WifiOff className="w-4 h-4 text-[#6C1530] dark:text-[#FFB2BF]" />
              <span>
                {lang === 'ar'
                  ? `التلاوات المحفوظة للاستماع دون اتصال (${formatNumber(offlineTracks.length, lang)})`
                  : `Saved Offline Recitations (${offlineTracks.length})`}
              </span>
            </h4>
          </div>

          {offlineTracks.length === 0 ? (
            <p className="text-xs text-[#554245] dark:text-[#DBC0C3] rounded-2xl bg-[#F7F2F3]/80 dark:bg-[#201F20]/80 p-4 border border-[#DBC0C3]/35 dark:border-white/10">
              {lang === 'ar'
                ? 'يمكنك تحميل أي سورة أو آية من قسم «استماع» لتشغيلها لاحقاً دون اتصال بالإنترنت.'
                : 'Download any Surah or Ayah from the Listen tab to play it offline anytime.'}
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {offlineTracks.map((tr) => (
                <div
                  key={tr.url}
                  className="rounded-2xl border border-[#DBC0C3]/40 dark:border-white/10 bg-[#F7F2F3]/85 dark:bg-[#201F20]/85 p-3.5 flex items-center justify-between gap-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold truncate text-[#1C1B1C] dark:text-[#E6E1E2]">{tr.title}</p>
                    <p className="text-[11px] text-[#554245] dark:text-[#DBC0C3] truncate">{tr.subtitle}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onPlayTrack({
                          id: `offline_${tr.url}`,
                          title: tr.title,
                          subtitle: tr.subtitle,
                          url: tr.url,
                          type: 'surah',
                        })
                      }
                      aria-label={lang === 'ar' ? 'تشغيل' : 'Play'}
                      className="w-9 h-9 rounded-full bg-[#276866] dark:bg-[#93D2CF] text-white dark:text-[#003736] flex items-center justify-center hover:brightness-105 shadow-xs"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteOfflineTrack(tr.url)}
                      aria-label={lang === 'ar' ? 'حذف' : 'Delete'}
                      className="w-9 h-9 rounded-full bg-[#FFDAD6]/65 dark:bg-[#93000A]/35 flex items-center justify-center text-[#BA1A1A] dark:text-[#FFB4AB] hover:brightness-95"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      )}
    </div>
  );
});
