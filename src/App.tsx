/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { AnimatePresence } from 'motion/react';
import { Bell, Check, CheckCheck, CheckCircle2, ClipboardList, Compass, Download, ExternalLink, HeartHandshake, Loader2, LogIn, MailCheck, Megaphone, Menu, Moon, RefreshCw, Rocket, Share2, ShieldCheck, Smartphone, Sparkles, Square, Sun, Volume2, X } from 'lucide-react';
import {
  AiConfig,
  AppAppearance,
  AppDownloadConfig,
  AppNotificationCategory,
  AppNotificationRecord,
  CustomIconRecord,
  NavIconsConfig,
  AppTab,
  AppUpdateConfig,
  AudioTrack,
  AuthStage,
  Chapter,
  FavoriteRadio,
  HighlightColor,
  Language,
  LastListenedInfo,
  MemorizationItem,
  OfficialPlatformsConfig,
  PrayerRemoteConfig,
  RadioStation,
  SurveyRecord,
  ThemeMode,
  UserProfile,
  Verse,
  VerseBookmark,
} from './types/nour';
import { t } from './i18n/translations';
import {
  AUTH_VERIFICATION_STATUS_EVENT,
  auth,
  checkIsAdmin,
  consumeGoogleRedirectResult,
  DEFAULT_AI_CONFIG,
  DEFAULT_APP_APPEARANCE,
  DEFAULT_APP_DOWNLOAD_CONFIG,
  DEFAULT_APP_UPDATE_CONFIG,
  DEFAULT_NAV_ICONS,
  DEFAULT_OFFICIAL_PLATFORMS_CONFIG,
  DEFAULT_PRAYER_REMOTE_CONFIG,
  deleteCurrentAccount,
  downloadAppFromConfig,
  fetchFavoriteRadios,
  fetchMemorizationItems,
  fetchSurveyById,
  fetchUserBookmarks,
  formatFirestoreUiError,
  getAppLogoSizeClass,
  getCurrentUserAuthMethods,
  isAppDownloadAvailable,
  isCurrentSessionRecent,
  isRequiresRecentLoginError,
  loadOrCreateUserProfile,
  logoutAccount,
  mapFirebaseAuthError,
  reauthenticateCurrentUserWithGoogle,
  reauthenticateCurrentUserWithPassword,
  recordSiteVisit,
  reloadCurrentUser,
  removeVerseBookmark,
  resendVerificationEmail,
  resolveAppIconSlot,
  signInWithGoogleNativeCallbackUrl,
  subscribeToActiveAppNotifications,
  subscribeToActiveInAppSurveys,
  subscribeToAiConfig,
  subscribeToAppAppearance,
  subscribeToAppDownload,
  subscribeToAppUpdate,
  subscribeToCustomIcons,
  subscribeToNavIcons,
  subscribeToOfficialPlatforms,
  subscribeToPrayerRemoteConfig,
  subscribeToAuth,
  subscribeToReciterPortraits,
  syncUserProfilePatch,
  testConnection,
  toggleFavoriteRadioRemote,
  updateUserDisplayName,
  upsertMemorizationItem,
  upsertVerseBookmark,
  waitForPendingSignUp,
} from './services/firebase';
import { compareSemver, CURRENT_APP_VERSION, CURRENT_BUILD_NUMBER, doesAppRequireUpdate, isValidHttpsUpdateLink } from './config/appVersion';
import {
  fetchAyahAudioUrl,
  fetchChapters,
  fetchQdcReciters,
  fetchVerseByKey,
  fetchVersePageNumber,
  matchReciterToQdcId,
} from './services/quranApi';
import { buildSurahAudioUrl, downloadSurahToDevice, extractRadioReciterHint, fetchReciters, resolveAudioPlaybackUrl } from './services/mp3QuranApi';
import { warmIslamicLibraryOnLaunch } from './services/islamicLibraryService';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LaunchSplash } from './components/LaunchSplash';
import type { AuthActionPageState } from './components/AuthActionPage';
import { AppBackdrop } from './components/AppBackdrop';
import {
  SeasonalGlobalOverlay,
  SeasonalDockTrim,
  SeasonalCompanionCrown,
} from './components/SeasonalEffects';
import { HomeView } from './components/HomeView';
import type { WorshipSectionTab } from './components/WorshipView';
import { AudioPlayerBar } from './components/AudioPlayerBar';
import type { AdminTab } from './components/AdminDashboard';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PrayerNotificationBoard } from './components/PrayerNotificationBoard';
import type { NourAssistantTab } from './components/NourAiAssistantModal';
import { CrystalSlotIcon } from './components/CrystalSymbolIcon';
import { BrandLogoMorphPill } from './components/BrandLogoMorphPill';

const AuthFlow = lazy(() => import('./components/AuthFlow').then((m) => ({ default: m.AuthFlow })));
const AuthActionPage = lazy(() =>
  import('./components/AuthActionPage').then((m) => ({ default: m.AuthActionPage }))
);
const AppDownloadPage = lazy(() =>
  import('./components/AppDownloadPage').then((m) => ({ default: m.AppDownloadPage }))
);
const MushafView = lazy(() => import('./components/MushafView').then((m) => ({ default: m.MushafView })));
const ListenView = lazy(() => import('./components/ListenView').then((m) => ({ default: m.ListenView })));
const LibraryView = lazy(() => import('./components/LibraryView').then((m) => ({ default: m.LibraryView })));
const WorshipView = lazy(() => import('./components/WorshipView').then((m) => ({ default: m.WorshipView })));
const ProfileView = lazy(() => import('./components/ProfileView').then((m) => ({ default: m.ProfileView })));
const AdminDashboard = lazy(() =>
  import('./components/AdminDashboard').then((m) => ({ default: m.AdminDashboard }))
);
const PrivacyPolicyView = lazy(() =>
  import('./components/PrivacyPolicyView').then((m) => ({ default: m.PrivacyPolicyView }))
);
const NourAiAssistantModal = lazy(() =>
  import('./components/NourAiAssistantModal').then((m) => ({ default: m.NourAiAssistantModal }))
);
const MobileGoogleAuthBridge = lazy(() =>
  import('./components/MobileGoogleAuthBridge').then((m) => ({ default: m.MobileGoogleAuthBridge }))
);
const SurveyResponderModal = lazy(() =>
  import('./components/SurveyResponderModal').then((m) => ({ default: m.SurveyResponderModal }))
);
const DeleteAccountModal = lazy(() =>
  import('./components/DeleteAccountModal').then((m) => ({ default: m.DeleteAccountModal }))
);
import { NOUR_SHARE_FEEDBACK_EVENT, shareNourApp } from './utils/shareApp';
import {
  applyRemotePrayerConfig,
  checkAndNotifyExactPrayerTime,
  getCurrentPrePrayerReadiness,
  getNotificationPermissionState,
  initPrayerNotificationListeners,
  isBackgroundKeepAliveEnabled,
  isFlipToSilenceEnabled,
  isInAppPrayerBoardVisible,
  isOsPrayerBoardEnabled,
  isPrayerAudioPlaying,
  playPrePrayerVoiceAlert,
  PRAYER_ATHAN_TRIGGERED_EVENT,
  PRAYER_AUDIO_EVENT,
  PRAYER_FLIP_SETTING_CHANGED_EVENT,
  PRAYER_FLIP_STOPPED_EVENT,
  PRAYER_PREP_SETTING_CHANGED_EVENT,
  PRAYER_PREP_TRIGGERED_EVENT,
  PRAYER_SOUND_CHANGED_EVENT,
  PrePrayerReminderDetail,
  pushPrayerBoardNotification,
  setBackgroundKeepAliveEnabled,
  setFlipToSilenceEnabled,
  setInAppPrayerBoardVisible,
  stopPrayerAlertSound,
  syncPrayerNotificationsSchedule,
  unlockPrayerAudio,
} from './services/prayerNotificationService';
import {
  addNativeAuthCallbackListener,
  addNativeMediaActionListener,
  consumePendingNativeAuthCallback,
  openExternalBrowserUrl,
  syncNativeMediaPlayback,
} from './services/nourNativeBridge';
import {
  getReciterPortraitUrl,
  RECITER_PORTRAITS_UPDATED_EVENT,
  setCustomReciterPortraitsMap,
} from './services/reciterPortraits';
import { autoDetectUserLocationOnStartup, LOCATION_UPDATED_EVENT } from './services/worshipService';
import {
  applyRouteDocumentMeta,
  getAuthRouteActionKind,
  getSurveyIdFromLocation,
  getTabDefaultPath,
  isAdminRoutePath,
  isDownloadRoutePath,
  matchPublicRoute,
  normalizePathname,
} from './utils/seoRoutes';
import {
  getUserScopedKey,
  migrateLegacyGuestStorageOnce,
  normalizeAccountId,
  readUserScoped,
  writeUserScoped,
} from './utils/userStorage';

import assistantEmblemUrl from './assets/images/crystal_assistant_icon_1796505104077.jpg';

const ACTIVE_UID_KEY = 'nour_active_uid_v1';
const SPLASH_EMBLEM = '/assets/aistudio/1000510656_59c81d11.png';
const SURVEY_COMPLETED_KEY = 'nour_completed_surveys_v1';
const SURVEY_DISMISSED_KEY = 'nour_dismissed_surveys_v1';
const SURVEY_NOTIFIED_KEY = 'nour_notified_surveys_v1';
const NOTIF_READ_KEY = 'nour_read_app_notifications_v1';
const NOTIF_DISMISSED_BANNER_KEY = 'nour_dismissed_app_notifications_v1';
const NOTIF_PUSHED_KEY = 'nour_pushed_app_notifications_v1';

function readStringArrayFromStorage(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

if (typeof window !== 'undefined') {
  migrateLegacyGuestStorageOnce();
}

interface AccountDataBundle {
  profile: UserProfile;
  bookmarks: VerseBookmark[];
  memorization: MemorizationItem[];
  favoriteRadios: FavoriteRadio[];
}

function createDefaultProfile(lang: Language, theme: ThemeMode, uid = 'guest', isGuest = true): UserProfile {
  const today = new Date().toISOString().slice(0, 10);
  return {
    uid,
    displayName: lang === 'ar' ? 'ضيف نور' : 'Nour Guest',
    language: lang,
    theme,
    defaultReciterId: 7,
    streakDays: 0,
    lastReadPage: 1,
    lastReadSurah: 1,
    lastReadAyah: 1,
    lastReadDate: today,
    khatmaTargetDays: 30,
    khatmaCurrentPage: 1,
    khatmaStartDate: today,
    weeklyPages: [0, 0, 0, 0, 0, 0, 0],
    isGuest,
    emailVerified: false,
  };
}

function createCleanAccountDefaults(
  lang: Language,
  theme: ThemeMode
): Omit<UserProfile, 'uid' | 'displayName' | 'email' | 'isGuest' | 'emailVerified'> {
  const today = new Date().toISOString().slice(0, 10);
  return {
    language: lang,
    theme,
    defaultReciterId: 7,
    streakDays: 0,
    lastReadPage: 1,
    lastReadSurah: 1,
    lastReadAyah: 1,
    lastReadDate: today,
    khatmaTargetDays: 30,
    khatmaCurrentPage: 1,
    khatmaStartDate: today,
    weeklyPages: [0, 0, 0, 0, 0, 0, 0],
  };
}

function createEmptyAccountBundle(lang: Language, theme: ThemeMode, uid = 'guest', isGuest = true): AccountDataBundle {
  return {
    profile: createDefaultProfile(lang, theme, uid, isGuest),
    bookmarks: [],
    memorization: [],
    favoriteRadios: [],
  };
}

function loadAccountBundleFromLocal(uid: string, lang: Language, theme: ThemeMode, isGuest: boolean): AccountDataBundle {
  const norm = normalizeAccountId(uid);
  const cached = readUserScoped<AccountDataBundle | null>(norm, 'state_v2', null);
  if (cached && cached.profile && normalizeAccountId(cached.profile.uid) === norm) {
    return {
      profile: cached.profile,
      bookmarks: Array.isArray(cached.bookmarks) ? cached.bookmarks : [],
      memorization: Array.isArray(cached.memorization) ? cached.memorization : [],
      favoriteRadios: Array.isArray(cached.favoriteRadios) ? cached.favoriteRadios : [],
    };
  }
  return createEmptyAccountBundle(lang, theme, norm, isGuest);
}

function NourRoot() {
  const [lang, setLang] = useState<Language>(() =>
    localStorage.getItem('nour_lang') === 'en' ? 'en' : 'ar'
  );
  const [theme, setTheme] = useState<ThemeMode>(() =>
    localStorage.getItem('nour_theme') === 'dark' ? 'dark' : 'light'
  );
  const langRef = useRef<Language>(lang);
  const themeRef = useRef<ThemeMode>(theme);
  useEffect(() => {
    langRef.current = lang;
  }, [lang]);
  useEffect(() => {
    themeRef.current = theme;
  }, [theme]);
  const [stage, setStage] = useState<AuthStage>('app');
  const [showLaunchSplash, setShowLaunchSplash] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    if (isAdminRoutePath(window.location.pathname, window.location.hash)) return false;
    if (isDownloadRoutePath(window.location.pathname)) return false;
    if (getAuthRouteActionKind(window.location.pathname)) return false;
    if (getSurveyIdFromLocation(window.location.pathname, window.location.search)) return false;
    const params = new URLSearchParams(window.location.search);
    if (params.get('download') === 'apk') return false;
    const mode = params.get('mode');
    if ((mode === 'verifyEmail' || mode === 'resetPassword') && params.get('oobCode')) return false;
    return true;
  });
  const [linkedSurveyId, setLinkedSurveyId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return getSurveyIdFromLocation(window.location.pathname, window.location.search);
  });
  const [linkedSurvey, setLinkedSurvey] = useState<SurveyRecord | null>(null);
  const [loadingLinkedSurvey, setLoadingLinkedSurvey] = useState(false);
  const [linkedSurveyNotFound, setLinkedSurveyNotFound] = useState(false);
  const [activeInAppSurveys, setActiveInAppSurveys] = useState<SurveyRecord[]>([]);
  const [modalSurvey, setModalSurvey] = useState<SurveyRecord | null>(null);
  const [completedSurveyIds, setCompletedSurveyIds] = useState<string[]>(() =>
    typeof window !== 'undefined' ? readStringArrayFromStorage(SURVEY_COMPLETED_KEY) : []
  );
  const [dismissedSurveyIds, setDismissedSurveyIds] = useState<string[]>(() =>
    typeof window !== 'undefined' ? readStringArrayFromStorage(SURVEY_DISMISSED_KEY) : []
  );
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const deleteModalOpenRef = useRef(false);
  useEffect(() => {
    deleteModalOpenRef.current = deleteModalOpen;
  }, [deleteModalOpen]);
  const [deleteModalRequiresReauth, setDeleteModalRequiresReauth] = useState(false);
  const [deleteModalBusy, setDeleteModalBusy] = useState(false);
  const [deleteModalError, setDeleteModalError] = useState<string | null>(null);
  const [deleteModalInfo, setDeleteModalInfo] = useState<string | null>(null);
  const [isAdminUser, setIsAdminUser] = useState(false);
  const [adminInitialTab, setAdminInitialTab] = useState<AdminTab>('analytics');
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? isAdminRoutePath(window.location.pathname, window.location.hash)
      : false
  );
  const [isPrivacyPolicyRoute, setIsPrivacyPolicyRoute] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return normalizePathname(window.location.pathname) === '/privacy-policy';
  });
  const [isDownloadRoute, setIsDownloadRoute] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      isDownloadRoutePath(window.location.pathname) ||
      new URLSearchParams(window.location.search).get('download') === 'apk'
    );
  });
  const [isNotFoundRoute, setIsNotFoundRoute] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    if (isAdminRoutePath(window.location.pathname, window.location.hash)) return false;
    if (normalizePathname(window.location.pathname) === '/privacy-policy') return false;
    if (isDownloadRoutePath(window.location.pathname)) return false;
    if (getAuthRouteActionKind(window.location.pathname)) return false;
    if (getSurveyIdFromLocation(window.location.pathname, window.location.search)) return false;
    return !matchPublicRoute(window.location.pathname);
  });
  const [activeTab, setActiveTab] = useState<AppTab>(() => {
    if (typeof window === 'undefined') return 'home';
    const matched = matchPublicRoute(window.location.pathname);
    return matched ? matched.tab : 'home';
  });
  const [visitedTabs, setVisitedTabs] = useState<Set<AppTab>>(() => {
    if (typeof window === 'undefined') return new Set(['home']);
    const matched = matchPublicRoute(window.location.pathname);
    return new Set([matched ? matched.tab : 'home']);
  });
  const [isTafsirRoute, setIsTafsirRoute] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return normalizePathname(window.location.pathname) === '/tafsir';
  });
  const [moreDrawerOpen, setMoreDrawerOpen] = useState(false);
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [aiModalMounted, setAiModalMounted] = useState(false);
  const [aiModalInitialTab, setAiModalInitialTab] = useState<{
    tab: NourAssistantTab;
    nonce: number;
  } | null>(null);
  const [openReciterId, setOpenReciterId] = useState<number | null>(null);
  const [listenSubTab, setListenSubTab] = useState<'reciters' | 'radios' | null>(null);
  const [worshipSectionTab, setWorshipSectionTab] = useState<WorshipSectionTab | null>(null);
  const [worshipAdhkarTab, setWorshipAdhkarTab] = useState<'morning' | 'evening' | 'ruqyah' | null>(null);
  const [appearance, setAppearance] = useState<AppAppearance>(DEFAULT_APP_APPEARANCE);
  const [aiConfig, setAiConfig] = useState<AiConfig>(DEFAULT_AI_CONFIG);
  const [officialPlatforms, setOfficialPlatforms] = useState<OfficialPlatformsConfig>(
    DEFAULT_OFFICIAL_PLATFORMS_CONFIG
  );
  const [navIcons, setNavIcons] = useState<NavIconsConfig>(DEFAULT_NAV_ICONS);
  const [customIcons, setCustomIcons] = useState<CustomIconRecord[]>([]);
  const [portraitsVersion, setPortraitsVersion] = useState(0);
  const [activeReciterMeta, setActiveReciterMeta] = useState<{ id: number; name: string }>({
    id: 7,
    name: lang === 'ar' ? 'مشاري راشد العفاسي' : 'Mishary Rashid Alafasy',
  });
  const [appUpdateConfig, setAppUpdateConfig] = useState<AppUpdateConfig>(DEFAULT_APP_UPDATE_CONFIG);
  const [appDownloadConfig, setAppDownloadConfig] = useState<AppDownloadConfig>(DEFAULT_APP_DOWNLOAD_CONFIG);
  const [prayerRemoteConfig, setPrayerRemoteConfig] = useState<PrayerRemoteConfig>(DEFAULT_PRAYER_REMOTE_CONFIG);
  const [dismissedOptionalUpdateVer, setDismissedOptionalUpdateVer] = useState<string>(() => {
    try {
      return sessionStorage.getItem('nour_dismissed_opt_update_v1') || '';
    } catch {
      return '';
    }
  });
  const [downloadingApp, setDownloadingApp] = useState(false);
  const [downloadAppProgress, setDownloadAppProgress] = useState(0);
  const [downloadAppError, setDownloadAppError] = useState<string | null>(null);
  const [updatingAppNow, setUpdatingAppNow] = useState(false);
  const [activeAppNotifications, setActiveAppNotifications] = useState<AppNotificationRecord[]>([]);
  const [notificationsCenterOpen, setNotificationsCenterOpen] = useState(false);
  const [readNotificationIds, setReadNotificationIds] = useState<string[]>(() =>
    typeof window !== 'undefined' ? readStringArrayFromStorage(NOTIF_READ_KEY) : []
  );
  const [dismissedBannerNotificationIds, setDismissedBannerNotificationIds] = useState<string[]>(() =>
    typeof window !== 'undefined' ? readStringArrayFromStorage(NOTIF_DISMISSED_BANNER_KEY) : []
  );
  const [liveWebUpdate, setLiveWebUpdate] = useState<{ version: string; buildNumber: number } | null>(null);
  const [dismissedLiveWebUpdate, setDismissedLiveWebUpdate] = useState(false);
  const lastVersionCheckRef = useRef<number>(0);
  const [showPrayerBoard, setShowPrayerBoard] = useState<boolean>(() => isInAppPrayerBoardVisible());
  const [athanPlaying, setAthanPlaying] = useState<boolean>(() => isPrayerAudioPlaying());
  const [athanAlertLabel, setAthanAlertLabel] = useState<string | null>(null);
  const [prePrayerReminder, setPrePrayerReminder] = useState<PrePrayerReminderDetail | null>(() =>
    getCurrentPrePrayerReadiness(lang)
  );
  const [dismissedPrepKey, setDismissedPrepKey] = useState<string | null>(null);
  const [shareToastUrl, setShareToastUrl] = useState<string | null>(null);
  const [flipToSilenceOn, setFlipToSilenceOn] = useState<boolean>(() => isFlipToSilenceEnabled());
  const [flipStoppedNotice, setFlipStoppedNotice] = useState(false);
  const [pendingAuthAction, setPendingAuthAction] = useState<AuthActionPageState>(null);
  const [authInitialMode, setAuthInitialMode] = useState<'login' | 'signup'>('signup');
  const [googleRedirectError, setGoogleRedirectError] = useState<string | null>(null);
  const [resetPrefillEmail, setResetPrefillEmail] = useState<string>('');
  const [verificationNotice, setVerificationNotice] = useState<{ type: 'info' | 'error'; text: string } | null>(null);
  const [verifyCooldown, setVerifyCooldown] = useState(0);
  const [resendingVerify, setResendingVerify] = useState(false);
  const [checkingVerify, setCheckingVerify] = useState(false);
  const [authPrompt, setAuthPrompt] = useState<{
    titleAr: string;
    titleEn: string;
    descAr: string;
    descEn: string;
  } | null>(null);

  const initialUid =
    typeof window !== 'undefined' ? normalizeAccountId(localStorage.getItem(ACTIVE_UID_KEY)) : 'guest';

  const [accountBundle, setAccountBundle] = useState<AccountDataBundle>(() =>
    loadAccountBundleFromLocal(initialUid, lang, theme, initialUid === 'guest')
  );
  const { profile, bookmarks, memorization, favoriteRadios } = accountBundle;

  const [lastListened, setLastListened] = useState<LastListenedInfo | null>(() =>
    readUserScoped<LastListenedInfo | null>(initialUid, 'last_listened', null)
  );
  const [favoriteReciterIds, setFavoriteReciterIds] = useState<number[]>(() =>
    readUserScoped<number[]>(initialUid, 'fav_reciters', [])
  );

  const [chapters, setChapters] = useState<Chapter[]>([]);

  // Audio Engine State
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const playTokenRef = useRef(0);
  const playPromiseRef = useRef<Promise<void> | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const [activeTrack, setActiveTrack] = useState<AudioTrack | null>(null);
  const [audioQueue, setAudioQueue] = useState<AudioTrack[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [duration, setDuration] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [repeat, setRepeat] = useState(false);
  const [sleepMinutes, setSleepMinutes] = useState<number | null>(null);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const lastReadPageRef = useRef(profile.lastReadPage);

  useEffect(() => {
    lastReadPageRef.current = profile.lastReadPage;
  }, [profile.lastReadPage]);

  useEffect(() => {
    setFavoriteReciterIds(readUserScoped<number[]>(profile.uid, 'fav_reciters', []));
  }, [profile.uid]);

  const isSignedInAccount = Boolean(auth.currentUser && !profile.isGuest);

  const requireAuthForUsage = useCallback(
    (titleAr: string, titleEn: string, descAr: string, descEn: string): boolean => {
      if (auth.currentUser && !profile.isGuest) {
        return true;
      }
      setAuthPrompt({ titleAr, titleEn, descAr, descEn });
      return false;
    },
    [profile.isGuest]
  );

  const handleToggleFavoriteReciter = useCallback(
    (reciterId: number) => {
      if (
        !requireAuthForUsage(
          'حفظ القراء المفضلين',
          'Save Favorite Reciters',
          'القراءة والتفسير متاحان بدون حساب، بينما يتطلب حفظ القراء المفضلين تسجيل الدخول.',
          'Reading and Tafsir are available without an account. Sign in to save favorite reciters.'
        )
      ) {
        return;
      }
      setFavoriteReciterIds((prev) => {
        const next = prev.includes(reciterId) ? prev.filter((id) => id !== reciterId) : [reciterId, ...prev];
        writeUserScoped(profile.uid, 'fav_reciters', next);
        return next;
      });
    },
    [profile.uid, requireAuthForUsage]
  );

  // Sync HTML dir, lang, and .dark class
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    localStorage.setItem('nour_lang', lang);
  }, [lang]);

  useEffect(() => {
    if (theme === 'dark') document.documentElement.classList.add('dark');
    else document.documentElement.classList.remove('dark');
    localStorage.setItem('nour_theme', theme);
  }, [theme]);

  // Atomic per-UID local cache persistence (guarantees Account A never leaks into Account B or Guest)
  useEffect(() => {
    writeUserScoped(accountBundle.profile.uid, 'state_v2', accountBundle);
  }, [accountBundle]);

  // Sync route state & SEO meta tags on URL navigation (public routes, /admin, /download, /reset-password, /verify-email, privacy policy, and 404)
  useEffect(() => {
    const syncRoute = () => {
      const path = window.location.pathname;
      const hash = window.location.hash;
      const params = new URLSearchParams(window.location.search);
      const normPath = normalizePathname(path);
      const isPrivacy = normPath === '/privacy-policy';
      const dlRoute = isDownloadRoutePath(path) || params.get('download') === 'apk';
      const authKind = getAuthRouteActionKind(path);
      const surveyIdFromUrl = getSurveyIdFromLocation(path, window.location.search);
      const admin = isAdminRoutePath(path, hash);
      const matched = admin || isPrivacy || dlRoute || authKind || surveyIdFromUrl ? null : matchPublicRoute(path);
      const notFound = !admin && !isPrivacy && !dlRoute && !authKind && !surveyIdFromUrl && !matched;
      setLinkedSurveyId(surveyIdFromUrl);
      setIsAdminRoute(admin);
      setIsPrivacyPolicyRoute(isPrivacy);
      setIsDownloadRoute(dlRoute);
      setIsNotFoundRoute(notFound);
      setIsTafsirRoute(normPath === '/tafsir');

      const queryMode = params.get('mode');
      const oobCode = params.get('oobCode') || undefined;
      if (queryMode === 'verifyEmail' || queryMode === 'resetPassword') {
        setPendingAuthAction({
          kind: queryMode,
          oobCode,
          email: params.get('email') || undefined,
        });
      } else if (authKind === 'verifyEmail' || authKind === 'resetPassword') {
        setPendingAuthAction({ kind: authKind });
      }

      if (matched) {
        setActiveTab(matched.tab);
        if (matched.path === '/adhkar') {
          window.setTimeout(() => {
            document.getElementById('adhkar-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }, 180);
        }
      }
      applyRouteDocumentMeta(path, admin, notFound);
    };
    syncRoute();
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('hashchange', syncRoute);
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('hashchange', syncRoute);
    };
  }, []);

  useEffect(() => {
    applyRouteDocumentMeta(window.location.pathname, isAdminRoute, isNotFoundRoute);
  }, [activeTab, isAdminRoute, isNotFoundRoute, isDownloadRoute, pendingAuthAction]);

  useEffect(() => {
    setVisitedTabs((prev) => {
      if (prev.has(activeTab)) return prev;
      const next = new Set(prev);
      next.add(activeTab);
      return next;
    });
  }, [activeTab]);

  useEffect(() => {
    if (aiModalOpen) setAiModalMounted(true);
  }, [aiModalOpen]);

  // Idle preload tab bundles so switching tabs after launch is instantaneous
  useEffect(() => {
    if (stage !== 'app' || showLaunchSplash || typeof window === 'undefined') return;
    let cancelled = false;
    const warmTabs = () => {
      if (cancelled) return;
      void import('./components/MushafView');
      void import('./components/ListenView');
      void import('./components/WorshipView');
      void import('./components/LibraryView');
      void import('./components/ProfileView');
    };
    const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number }).requestIdleCallback;
    if (typeof ric === 'function') {
      const id = ric(warmTabs, { timeout: 1200 });
      return () => {
        cancelled = true;
        (window as unknown as { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback?.(id);
      };
    }
    const timer = window.setTimeout(warmTabs, 320);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [stage, showLaunchSplash]);

  const navigateToTab = useCallback((tab: AppTab, targetPath?: string) => {
    const nextPath = targetPath || getTabDefaultPath(tab);
    setIsAdminRoute(false);
    setIsPrivacyPolicyRoute(false);
    setIsDownloadRoute(false);
    setIsNotFoundRoute(false);
    setMoreDrawerOpen(false);
    setIsTafsirRoute(nextPath === '/tafsir');
    setVisitedTabs((prev) => {
      if (prev.has(tab)) return prev;
      const next = new Set(prev);
      next.add(tab);
      return next;
    });
    setActiveTab(tab);
    setStage('app');
    if (typeof window !== 'undefined') {
      const curNorm = normalizePathname(window.location.pathname);
      if (tab !== 'profile' && curNorm !== nextPath) {
        window.history.pushState(null, '', nextPath);
      }
      applyRouteDocumentMeta(nextPath, false, false);
      if (nextPath === '/adhkar') {
        window.setTimeout(() => {
          document.getElementById('adhkar-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 120);
      } else {
        window.scrollTo(0, 0);
      }
    }
  }, []);

  const navigateInternalRoute = useCallback(
    (rawPath: string) => {
      const norm = normalizePathname(rawPath);
      if (norm === '/privacy-policy') {
        if (typeof window !== 'undefined') {
          window.history.pushState(null, '', '/privacy-policy');
        }
        setIsPrivacyPolicyRoute(true);
        setIsAdminRoute(false);
        setIsNotFoundRoute(false);
        applyRouteDocumentMeta('/privacy-policy', false, false);
        return;
      }
      if (norm === '/download') {
        setIsDownloadRoute(true);
        setIsPrivacyPolicyRoute(false);
        setIsAdminRoute(false);
        setIsNotFoundRoute(false);
        applyRouteDocumentMeta('/download', false, false);
        return;
      }
      if (norm === '/reset-password') {
        setPendingAuthAction({ kind: 'resetPassword', email: accountBundle.profile.email });
        return;
      }
      if (norm === '/verify-email') {
        setPendingAuthAction({ kind: 'verifyEmail', email: accountBundle.profile.email });
        return;
      }
      if (norm === '/profile') {
        navigateToTab('profile');
        return;
      }
      if (norm === '/quran' || norm === '/tafsir') {
        navigateToTab('quran', norm);
        return;
      }
      if (norm === '/recitations') {
        navigateToTab('listen', '/recitations');
        return;
      }
      if (norm === '/library') {
        navigateToTab('library', '/library');
        return;
      }
      if (norm === '/adhkar') {
        navigateToTab('worship', '/adhkar');
        return;
      }
      if (norm === '/prayer-times') {
        navigateToTab('worship', '/prayer-times');
        return;
      }
      navigateToTab('home', '/');
    },
    [accountBundle.profile.email, navigateToTab]
  );

  // Subscribe to global appearance config, AI config, icons, forced update config, broadcast notifications, custom reciter portraits & record anonymous visit
  useEffect(() => {
    void testConnection();
    const unsubAppearance = subscribeToAppAppearance(setAppearance);
    const unsubAiConfig = subscribeToAiConfig(setAiConfig);
    const unsubOfficialPlatforms = subscribeToOfficialPlatforms(setOfficialPlatforms);
    const unsubNavIcons = subscribeToNavIcons(setNavIcons);
    const unsubCustomIcons = subscribeToCustomIcons(setCustomIcons);
    const unsubAppUpdate = subscribeToAppUpdate(setAppUpdateConfig);
    const unsubAppDownload = subscribeToAppDownload(setAppDownloadConfig);
    const unsubPrayerConfig = subscribeToPrayerRemoteConfig((cfg) => {
      setPrayerRemoteConfig(cfg);
      applyRemotePrayerConfig(cfg, lang);
    });
    const unsubSurveys = subscribeToActiveInAppSurveys((surveys) => {
      setActiveInAppSurveys(surveys);
    });
    const unsubNotifications = subscribeToActiveAppNotifications((notifications) => {
      setActiveAppNotifications(notifications);
    });
    const unsubPortraits = subscribeToReciterPortraits((portraits) => {
      setCustomReciterPortraitsMap(portraits);
      setPortraitsVersion((v) => v + 1);
    });
    const onPortraitsUpdated = () => setPortraitsVersion((v) => v + 1);
    window.addEventListener(RECITER_PORTRAITS_UPDATED_EVENT, onPortraitsUpdated);
    if (!isAdminRoutePath(window.location.pathname, window.location.hash)) {
      void recordSiteVisit(lang);
    }
    return () => {
      unsubAppearance();
      unsubAiConfig();
      unsubOfficialPlatforms();
      unsubNavIcons();
      unsubCustomIcons();
      unsubAppUpdate();
      unsubAppDownload();
      unsubPrayerConfig();
      unsubSurveys();
      unsubNotifications();
      unsubPortraits();
      window.removeEventListener(RECITER_PORTRAITS_UPDATED_EVENT, onPortraitsUpdated);
    };
  }, []);

  const markSurveyCompleted = useCallback((surveyId: string) => {
    setCompletedSurveyIds((prev) => {
      const next = prev.includes(surveyId) ? prev : [...prev, surveyId];
      try {
        localStorage.setItem(SURVEY_COMPLETED_KEY, JSON.stringify(next));
      } catch {
        // ignore storage error
      }
      return next;
    });
  }, []);

  const markSurveyDismissed = useCallback((surveyId: string) => {
    setDismissedSurveyIds((prev) => {
      const next = prev.includes(surveyId) ? prev : [...prev, surveyId];
      try {
        localStorage.setItem(SURVEY_DISMISSED_KEY, JSON.stringify(next));
      } catch {
        // ignore storage error
      }
      return next;
    });
  }, []);

  // Load survey directly when opened via shared URL (?survey=<id> or /survey/<id>)
  useEffect(() => {
    if (!linkedSurveyId) {
      setLinkedSurvey(null);
      setLinkedSurveyNotFound(false);
      setLoadingLinkedSurvey(false);
      return;
    }
    let cancelled = false;
    setLoadingLinkedSurvey(true);
    setLinkedSurveyNotFound(false);
    void fetchSurveyById(linkedSurveyId)
      .then((srv) => {
        if (cancelled) return;
        if (srv) {
          setLinkedSurvey(srv);
          setLinkedSurveyNotFound(false);
        } else {
          setLinkedSurvey(null);
          setLinkedSurveyNotFound(true);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLinkedSurvey(null);
          setLinkedSurveyNotFound(true);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingLinkedSurvey(false);
      });
    return () => {
      cancelled = true;
    };
  }, [linkedSurveyId]);

  // Listen for notification tap opening a survey directly inside the app
  useEffect(() => {
    const onOpenSurvey = (e: Event) => {
      const srvId = (e as CustomEvent<{ surveyId?: string }>).detail?.surveyId;
      if (!srvId) return;
      const existing = activeInAppSurveys.find((s) => s.surveyId === srvId);
      if (existing) {
        setModalSurvey(existing);
        return;
      }
      void fetchSurveyById(srvId).then((srv) => {
        if (srv) setModalSurvey(srv);
      });
    };
    window.addEventListener('nour:open-survey', onOpenSurvey);
    return () => window.removeEventListener('nour:open-survey', onOpenSurvey);
  }, [activeInAppSurveys]);

  // Fire a one-time notification (Native + Web) when an active in-app survey arrives
  useEffect(() => {
    if (isAdminRoute || activeInAppSurveys.length === 0) return;
    const candidate = activeInAppSurveys.find((s) => !completedSurveyIds.includes(s.surveyId));
    if (!candidate) return;
    const notified = readStringArrayFromStorage(SURVEY_NOTIFIED_KEY);
    if (notified.includes(candidate.surveyId)) return;

    const nextNotified = [...notified, candidate.surveyId];
    try {
      localStorage.setItem(SURVEY_NOTIFIED_KEY, JSON.stringify(nextNotified));
    } catch {
      // ignore storage error
    }

    const title = lang === 'ar' ? `📋 استبيان جديد: ${candidate.titleAr}` : `📋 New Survey: ${candidate.titleEn || candidate.titleAr}`;
    const body =
      (lang === 'ar' ? candidate.descriptionAr : candidate.descriptionEn || candidate.descriptionAr) ||
      (lang === 'ar' ? 'يسعدنا سماع رأيك ومشاركتك في تطبيق نور.' : 'We would love your feedback in Nour.');

    if (Capacitor.isNativePlatform()) {
      void (async () => {
        try {
          const perm = await LocalNotifications.checkPermissions();
          if (perm.display !== 'granted') return;
          await LocalNotifications.createChannel({
            id: 'nour_survey_alerts',
            name: lang === 'ar' ? 'استبيانات وتنبيهات نور' : 'Nour Surveys & Notices',
            description: lang === 'ar' ? 'إشعارات الاستبيانات الجديدة من إدارة نور' : 'New survey alerts from Nour',
            importance: 4,
            visibility: 1,
          }).catch(() => {});
          let hash = 0;
          for (let i = 0; i < candidate.surveyId.length; i++) {
            hash = (hash * 31 + candidate.surveyId.charCodeAt(i)) % 95;
          }
          await LocalNotifications.schedule({
            notifications: [
              {
                id: 2500 + Math.abs(hash),
                title,
                body,
                channelId: 'nour_survey_alerts',
                schedule: { at: new Date(Date.now() + 900) },
                extra: { surveyId: candidate.surveyId },
              },
            ],
          });
        } catch {
          // ignore local notification error
        }
      })();
    } else if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      try {
        const notif = new Notification(title, {
          body,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag: `nour-survey-${candidate.surveyId}`,
        });
        notif.onclick = () => {
          window.focus();
          setModalSurvey(candidate);
          notif.close();
        };
      } catch {
        // ignore browser notification warning
      }
    }
  }, [activeInAppSurveys, completedSurveyIds, isAdminRoute, lang]);

  const markNotificationRead = useCallback((notificationId: string) => {
    setReadNotificationIds((prev) => {
      if (prev.includes(notificationId)) return prev;
      const next = [...prev, notificationId];
      try {
        localStorage.setItem(NOTIF_READ_KEY, JSON.stringify(next));
      } catch {
        // ignore storage error
      }
      return next;
    });
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setReadNotificationIds((prev) => {
      const ids = activeAppNotifications.map((n) => n.notificationId);
      const merged = Array.from(new Set([...prev, ...ids]));
      try {
        localStorage.setItem(NOTIF_READ_KEY, JSON.stringify(merged));
      } catch {
        // ignore storage error
      }
      return merged;
    });
  }, [activeAppNotifications]);

  const dismissNotificationBanner = useCallback((notificationId: string) => {
    setDismissedBannerNotificationIds((prev) => {
      if (prev.includes(notificationId)) return prev;
      const next = [...prev, notificationId];
      try {
        localStorage.setItem(NOTIF_DISMISSED_BANNER_KEY, JSON.stringify(next));
      } catch {
        // ignore storage error
      }
      return next;
    });
  }, []);

  const openNotificationTarget = useCallback(
    (notif: AppNotificationRecord) => {
      markNotificationRead(notif.notificationId);
      dismissNotificationBanner(notif.notificationId);
      setNotificationsCenterOpen(false);
      if (notif.actionUrl && isValidHttpsUpdateLink(notif.actionUrl)) {
        if (Capacitor.isNativePlatform()) {
          void openExternalBrowserUrl(notif.actionUrl);
        } else {
          const anchor = document.createElement('a');
          anchor.href = notif.actionUrl;
          anchor.target = '_blank';
          anchor.rel = 'noopener noreferrer';
          document.body.appendChild(anchor);
          anchor.click();
          anchor.remove();
        }
        return;
      }
      if (notif.targetRoute) {
        navigateInternalRoute(notif.targetRoute);
      }
    },
    [dismissNotificationBanner, markNotificationRead, navigateInternalRoute]
  );

  // Listen for notification tap opening a Nour broadcast directly
  useEffect(() => {
    const onOpenBroadcastNotif = (e: Event) => {
      const detail = (e as CustomEvent<{ notificationId?: string; targetRoute?: string; actionUrl?: string }>).detail;
      if (!detail?.notificationId) return;
      const found = activeAppNotifications.find((n) => n.notificationId === detail.notificationId);
      if (found) {
        openNotificationTarget(found);
      } else {
        markNotificationRead(detail.notificationId);
        if (detail.targetRoute) {
          navigateInternalRoute(detail.targetRoute);
        } else {
          setNotificationsCenterOpen(true);
        }
      }
    };
    window.addEventListener('nour:open-notification', onOpenBroadcastNotif);
    return () => window.removeEventListener('nour:open-notification', onOpenBroadcastNotif);
  }, [activeAppNotifications, markNotificationRead, navigateInternalRoute, openNotificationTarget]);

  // Fire one-time OS/Web notification when an active Admin Broadcast Notification has sendPush enabled
  useEffect(() => {
    if (isAdminRoute || activeAppNotifications.length === 0) return;
    const candidate = activeAppNotifications.find((n) => n.sendPush && !readNotificationIds.includes(n.notificationId));
    if (!candidate) return;
    const pushed = readStringArrayFromStorage(NOTIF_PUSHED_KEY);
    if (pushed.includes(candidate.notificationId)) return;

    const nextPushed = [...pushed, candidate.notificationId];
    try {
      localStorage.setItem(NOTIF_PUSHED_KEY, JSON.stringify(nextPushed));
    } catch {
      // ignore storage error
    }

    const title = lang === 'ar' ? candidate.titleAr : candidate.titleEn || candidate.titleAr;
    const body = lang === 'ar' ? candidate.bodyAr : candidate.bodyEn || candidate.bodyAr;

    if (Capacitor.isNativePlatform()) {
      void (async () => {
        try {
          const perm = await LocalNotifications.checkPermissions();
          if (perm.display !== 'granted') return;
          await LocalNotifications.createChannel({
            id: 'nour_broadcast_alerts',
            name: lang === 'ar' ? 'إشعارات وإعلانات نور' : 'Nour Broadcast Alerts',
            description: lang === 'ar' ? 'تنبيهات وإشعارات مباشرة من تطبيق نور' : 'Direct notices from Nour app',
            importance: 4,
            visibility: 1,
          }).catch(() => {});
          let hash = 0;
          for (let i = 0; i < candidate.notificationId.length; i++) {
            hash = (hash * 31 + candidate.notificationId.charCodeAt(i)) % 95;
          }
          await LocalNotifications.schedule({
            notifications: [
              {
                id: 3500 + Math.abs(hash),
                title,
                body,
                channelId: 'nour_broadcast_alerts',
                schedule: { at: new Date(Date.now() + 900) },
                extra: {
                  notificationId: candidate.notificationId,
                  targetRoute: candidate.targetRoute,
                  actionUrl: candidate.actionUrl,
                },
              },
            ],
          });
        } catch {
          // ignore local notification error
        }
      })();
    } else if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      try {
        const notif = new Notification(title, {
          body,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag: `nour-broadcast-${candidate.notificationId}`,
        });
        notif.onclick = () => {
          window.focus();
          openNotificationTarget(candidate);
          notif.close();
        };
      } catch {
        // ignore browser notification warning
      }
    }
  }, [activeAppNotifications, isAdminRoute, lang, openNotificationTarget, readNotificationIds]);

  // Live Version Sync: keep older web/PWA sessions updated with newly deployed features
  useEffect(() => {
    if (typeof window === 'undefined' || Capacitor.isNativePlatform()) return;

    const checkRemoteBuild = async (force = false) => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      const now = Date.now();
      if (!force && now - lastVersionCheckRef.current < 5 * 60 * 1000) return;
      lastVersionCheckRef.current = now;
      try {
        const res = await fetch(`/version.json?t=${now}`, { cache: 'no-store' });
        if (!res.ok) return;
        const data = (await res.json()) as { version?: string; buildNumber?: number };
        const remoteVer = typeof data.version === 'string' ? data.version.trim() : '';
        const remoteBuild = Number(data.buildNumber || 0);
        if (
          (remoteVer && compareSemver(remoteVer, CURRENT_APP_VERSION) > 0) ||
          (Number.isFinite(remoteBuild) && remoteBuild > CURRENT_BUILD_NUMBER)
        ) {
          setLiveWebUpdate({
            version: remoteVer || CURRENT_APP_VERSION,
            buildNumber: Number.isFinite(remoteBuild) && remoteBuild > 0 ? remoteBuild : CURRENT_BUILD_NUMBER + 1,
          });
          setDismissedLiveWebUpdate(false);
        }
      } catch {
        // ignore transient network check failures
      }
    };

    const onSwUpdated = () => {
      setLiveWebUpdate((prev) => prev || { version: CURRENT_APP_VERSION, buildNumber: CURRENT_BUILD_NUMBER + 1 });
      setDismissedLiveWebUpdate(false);
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void checkRemoteBuild(false);
      }
    };

    const initialTimer = window.setTimeout(() => void checkRemoteBuild(true), 1600);
    window.addEventListener('nour:sw-updated', onSwUpdated);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearTimeout(initialTimer);
      window.removeEventListener('nour:sw-updated', onSwUpdated);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  // Resolve active preferred reciter ID & display name for Mushaf/VerseSheet avatars
  useEffect(() => {
    let cancelled = false;
    const defId = profile.defaultReciterId || 7;
    fetchReciters(lang)
      .then((list) => {
        if (cancelled) return;
        const found = list.find((r) => r.id === defId) || list[0];
        if (found) {
          setActiveReciterMeta({ id: found.id, name: found.name });
        } else {
          setActiveReciterMeta({
            id: defId,
            name: lang === 'ar' ? 'مشاري راشد العفاسي' : 'Mishary Rashid Alafasy',
          });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setActiveReciterMeta({
            id: defId,
            name: lang === 'ar' ? 'مشاري راشد العفاسي' : 'Mishary Rashid Alafasy',
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [profile.defaultReciterId, lang]);

  const handleDownloadAndroidApp = useCallback(async () => {
    if (downloadingApp) return;
    setDownloadAppError(null);
    setDownloadingApp(true);
    setDownloadAppProgress(0);
    try {
      await downloadAppFromConfig(appDownloadConfig, setDownloadAppProgress);
    } catch (err) {
      setDownloadAppError(formatFirestoreUiError(err, lang));
    } finally {
      setDownloadingApp(false);
    }
  }, [appDownloadConfig, downloadingApp, lang]);

  // Load Quran chapters for the active language
  useEffect(() => {
    fetchChapters(lang).then(setChapters).catch(() => {});
  }, [lang]);

  // Automatically save & refresh the offline Islamic library in IndexedDB on app launch
  useEffect(() => {
    void warmIslamicLibraryOnLaunch();
  }, []);

  // Complete any Google redirect sign-in on startup (mobile browsers only — native APK uses external browser handoff)
  useEffect(() => {
    if (Capacitor.isNativePlatform()) return;
    consumeGoogleRedirectResult(lang).then((res) => {
      if (res.error) {
        setGoogleRedirectError(res.error);
        setStage('auth');
      }
    });
  }, []);

  // Complete Chrome-to-APK Google OAuth handoff via nourapp://auth#idToken=... deep link
  const processedNativeAuthUrlsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    const handleNativeCallbackUrl = async (url: string) => {
      if (!url || !url.startsWith('nourapp://auth')) return;
      if (processedNativeAuthUrlsRef.current.has(url)) return;
      processedNativeAuthUrlsRef.current.add(url);

      // Bare nourapp://auth (user tapped "Back to Nour App" without signing in)
      if (!url.includes('#') && !url.includes('?')) return;

      const res = await signInWithGoogleNativeCallbackUrl(url, lang);
      if (res.error) {
        if (deleteModalOpenRef.current) {
          setDeleteModalError(res.error);
          setDeleteModalInfo(null);
        } else {
          setGoogleRedirectError(res.error);
          setStage('auth');
        }
      } else if (res.reauthenticated) {
        setDeleteModalError(null);
        setDeleteModalRequiresReauth(false);
        setDeleteModalInfo(
          lang === 'ar'
            ? 'تم التحقق من هويتك عبر Google بنجاح. يمكنك الآن تأكيد حذف الحساب نهائياً.'
            : 'Google identity verified successfully. You can now confirm permanent account deletion.'
        );
      } else if (res.user) {
        setGoogleRedirectError(null);
      }
    };

    const checkPendingCallback = () => {
      void consumePendingNativeAuthCallback().then((pendingUrl) => {
        if (pendingUrl) {
          void handleNativeCallbackUrl(pendingUrl);
        }
      });
    };

    const unsubListener = addNativeAuthCallbackListener((url) => {
      void handleNativeCallbackUrl(url);
    });
    checkPendingCallback();

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkPendingCallback();
      }
    };
    const onFocus = () => {
      checkPendingCallback();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onFocus);

    return () => {
      unsubListener();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onFocus);
    };
  }, [lang]);

  // Subscribe to Firebase Authentication (clean stale ghost sessions + strict per-UID isolation)
  useEffect(() => {
    const unsub = subscribeToAuth(async (user) => {
      await waitForPendingSignUp();
      const curLang = langRef.current;
      const curTheme = themeRef.current;

      if (!user && !auth.currentUser) {
        setIsAdminUser(false);
        let hadStaleUid = false;
        try {
          hadStaleUid = Boolean(localStorage.getItem(ACTIVE_UID_KEY));
          if (hadStaleUid) {
            localStorage.removeItem(ACTIVE_UID_KEY);
          }
        } catch {
          // ignore storage errors
        }
        if (hadStaleUid) {
          setAccountBundle(loadAccountBundleFromLocal('guest', curLang, curTheme, true));
          setLastListened(readUserScoped<LastListenedInfo | null>('guest', 'last_listened', null));
        }
        setStage((prev) => (prev === 'splash' ? 'app' : prev));
        return;
      }

      const activeUser = user || auth.currentUser;
      if (!activeUser) return;

      setAuthPrompt(null);
      setGoogleRedirectError(null);
      void checkIsAdmin(activeUser).then(setIsAdminUser).catch(() => setIsAdminUser(false));
      try {
        localStorage.setItem(ACTIVE_UID_KEY, activeUser.uid);
        localStorage.setItem('nour_onboarded', '1');
      } catch {
        // ignore storage restrictions
      }

      // Immediately isolate local bundle & lastListened strictly to this user.uid
      const localCached = loadAccountBundleFromLocal(activeUser.uid, curLang, curTheme, false);
      setAccountBundle(localCached);
      setLastListened(readUserScoped<LastListenedInfo | null>(activeUser.uid, 'last_listened', null));

      try {
        const cleanDefaults = createCleanAccountDefaults(curLang, curTheme);
        const loaded = await loadOrCreateUserProfile(activeUser, cleanDefaults);
        let bms = localCached.bookmarks;
        let mems = localCached.memorization;
        let favs = localCached.favoriteRadios;

        if (activeUser.emailVerified) {
          const [remoteBms, remoteMems, remoteFavs] = await Promise.all([
            fetchUserBookmarks(activeUser.uid).catch(() => localCached.bookmarks),
            fetchMemorizationItems(activeUser.uid).catch(() => localCached.memorization),
            fetchFavoriteRadios(activeUser.uid).catch(() => localCached.favoriteRadios),
          ]);
          bms = remoteBms;
          mems = remoteMems;
          favs = remoteFavs;
        }

        setAccountBundle({
          profile: loaded,
          bookmarks: bms,
          memorization: mems,
          favoriteRadios: favs,
        });
        setLang(loaded.language);
        setTheme(loaded.theme);
        setStage('app');
      } catch (err) {
        console.error(err);
        setAccountBundle((prev) => ({
          ...prev,
          profile: {
            ...prev.profile,
            uid: activeUser.uid,
            displayName:
              prev.profile.uid === activeUser.uid && prev.profile.displayName
                ? prev.profile.displayName
                : activeUser.displayName || (curLang === 'ar' ? 'قارئ نور' : 'Nour Reader'),
            email: activeUser.email || prev.profile.email,
            emailVerified: activeUser.emailVerified,
            isGuest: false,
          },
        }));
        setStage('app');
      }
    });
    return unsub;
  }, []);

  // Automatically detect user location on startup for accurate local prayer times & Qibla
  useEffect(() => {
    if (stage !== 'app') return;
    let cancelled = false;
    void autoDetectUserLocationOnStartup(lang).then((detected) => {
      if (!cancelled && detected) {
        void syncPrayerNotificationsSchedule(lang);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [stage, lang]);

  // Listen for email verification status right after signup
  useEffect(() => {
    const onVerificationStatus = (e: Event) => {
      const detail = (e as CustomEvent<{ sent?: boolean; email?: string; error?: string }>).detail;
      if (!detail) return;
      if (detail.sent) {
        setVerifyCooldown(60);
        setVerificationNotice({
          type: 'info',
          text:
            lang === 'ar'
              ? `أهلاً بك في «نور»! أرسلنا رسالة التأكيد باسم «نور» إلى ${detail.email || 'بريدك الإلكتروني'}. افتح الرابط في البريد الوارد أو مجلد الرسائل غير المرغوب فيها (Spam).`
              : `Welcome to Nour! We sent a verification email to ${detail.email || 'your inbox'}. Open the link (check Spam) to activate cloud sync.`,
        });
      } else {
        setVerificationNotice({
          type: 'error',
          text:
            detail.error ||
            (lang === 'ar'
              ? 'تم إنشاء الحساب لكن تعذر إرسال رسالة التفعيل تلقائياً. اضغط «إعادة إرسال رابط التحقق».'
              : 'Account created, but verification email failed to send. Tap Resend Verification.'),
        });
      }
    };
    window.addEventListener(AUTH_VERIFICATION_STATUS_EVENT, onVerificationStatus);
    return () => window.removeEventListener(AUTH_VERIFICATION_STATUS_EVENT, onVerificationStatus);
  }, [lang]);

  // Cooldown timer for verification resend
  useEffect(() => {
    if (verifyCooldown <= 0) return;
    const tmr = window.setTimeout(() => setVerifyCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(tmr);
  }, [verifyCooldown]);

  // Share link clipboard feedback toast
  useEffect(() => {
    let timer: number | null = null;
    const onShareFeedback = (e: Event) => {
      const url = (e as CustomEvent<{ url?: string }>).detail?.url || 'https://nouralqran.vercel.app/download';
      setShareToastUrl(url);
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(() => setShareToastUrl(null), 3500);
    };
    window.addEventListener(NOUR_SHARE_FEEDBACK_EVENT, onShareFeedback);
    return () => {
      window.removeEventListener(NOUR_SHARE_FEEDBACK_EVENT, onShareFeedback);
      if (timer !== null) window.clearTimeout(timer);
    };
  }, []);

  // Parse Firebase Action Links (?mode=verifyEmail|resetPassword&oobCode=... or ?nourAuth=1)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const mode = params.get('mode');
    const oobCode = params.get('oobCode');
    const nourAuth = params.get('nourAuth');

    if ((mode === 'verifyEmail' || mode === 'resetPassword') && oobCode) {
      setPendingAuthAction({ kind: mode, oobCode });
      params.delete('mode');
      params.delete('oobCode');
      params.delete('apiKey');
      params.delete('lang');
      params.delete('continueUrl');
      const remaining = params.toString();
      const nextUrl = `${window.location.pathname}${remaining ? `?${remaining}` : ''}${window.location.hash}`;
      window.history.replaceState(null, '', nextUrl);
    } else if (nourAuth === '1') {
      params.delete('nourAuth');
      params.delete('lang');
      const remaining = params.toString();
      const nextUrl = `${window.location.pathname}${remaining ? `?${remaining}` : ''}${window.location.hash}`;
      window.history.replaceState(null, '', nextUrl);
      void reloadCurrentUser().then((u) => {
        if (u?.emailVerified) {
          setVerificationNotice({
            type: 'info',
            text:
              lang === 'ar'
                ? 'تم تأكيد بريدك الإلكتروني في تطبيق «نور» بنجاح وتفعيل المزامنة السحابية!'
                : 'Your email in Nour has been verified and cloud sync is active!',
          });
        }
      });
    }
  }, [lang]);

  // Unlock Web Audio cleanly on first user interaction + run background prayer scheduling, readiness alerts & OS notifications
  useEffect(() => {
    if (stage !== 'app') return;

    initPrayerNotificationListeners(lang, () => navigateToTab('worship', '/prayer-times'));

    const handleUnlock = () => unlockPrayerAudio();
    window.addEventListener('pointerdown', handleUnlock, { once: true, passive: true });

    const refreshPrePrayerReadiness = () => {
      setPrePrayerReminder(getCurrentPrePrayerReadiness(lang));
    };

    const syncExactPrayer = () => {
      void checkAndNotifyExactPrayerTime(lang);
      refreshPrePrayerReadiness();
    };
    const syncOsPrayerBoard = () => {
      if (
        isOsPrayerBoardEnabled() &&
        (Capacitor.isNativePlatform() || getNotificationPermissionState() === 'granted')
      ) {
        void pushPrayerBoardNotification(lang);
      }
    };
    const resyncSchedule = () => {
      void syncPrayerNotificationsSchedule(lang);
      syncOsPrayerBoard();
      refreshPrePrayerReadiness();
    };

    const onAudioState = (e: Event) => {
      const playing = (e as CustomEvent<{ playing?: boolean }>).detail?.playing;
      const nextPlaying = typeof playing === 'boolean' ? playing : isPrayerAudioPlaying();
      setAthanPlaying(nextPlaying);
      if (!nextPlaying) {
        setAthanAlertLabel(null);
      }
    };
    const onAthanTriggered = (e: Event) => {
      const label = (e as CustomEvent<{ label?: string }>).detail?.label;
      if (label) setAthanAlertLabel(label);
    };
    const onPrepTriggered = (e: Event) => {
      const detail = (e as CustomEvent<PrePrayerReminderDetail>).detail;
      if (detail) {
        setDismissedPrepKey(null);
        setPrePrayerReminder(detail);
      }
    };
    const onPrepSettingChanged = () => {
      refreshPrePrayerReadiness();
    };
    let flipNoticeTimer: number | null = null;
    const onFlipStopped = () => {
      setFlipStoppedNotice(true);
      if (flipNoticeTimer !== null) window.clearTimeout(flipNoticeTimer);
      flipNoticeTimer = window.setTimeout(() => setFlipStoppedNotice(false), 4500);
    };
    const onFlipSettingChanged = () => {
      setFlipToSilenceOn(isFlipToSilenceEnabled());
      syncOsPrayerBoard();
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        syncExactPrayer();
        syncOsPrayerBoard();
        if (isBackgroundKeepAliveEnabled()) {
          void setBackgroundKeepAliveEnabled(true, lang);
        }
      }
    };

    window.addEventListener(PRAYER_AUDIO_EVENT, onAudioState);
    window.addEventListener(PRAYER_ATHAN_TRIGGERED_EVENT, onAthanTriggered);
    window.addEventListener(PRAYER_PREP_TRIGGERED_EVENT, onPrepTriggered);
    window.addEventListener(PRAYER_PREP_SETTING_CHANGED_EVENT, onPrepSettingChanged);
    window.addEventListener(PRAYER_FLIP_STOPPED_EVENT, onFlipStopped);
    window.addEventListener(PRAYER_FLIP_SETTING_CHANGED_EVENT, onFlipSettingChanged);
    window.addEventListener(LOCATION_UPDATED_EVENT, resyncSchedule);
    window.addEventListener(PRAYER_SOUND_CHANGED_EVENT, resyncSchedule);
    document.addEventListener('visibilitychange', onVisibilityChange);

    syncExactPrayer();
    syncOsPrayerBoard();
    void syncPrayerNotificationsSchedule(lang);
    if (isBackgroundKeepAliveEnabled()) {
      void setBackgroundKeepAliveEnabled(true, lang);
    }

    const exactId = window.setInterval(syncExactPrayer, 10000);
    const boardId = window.setInterval(syncOsPrayerBoard, 60000);
    return () => {
      window.removeEventListener('pointerdown', handleUnlock);
      window.removeEventListener(PRAYER_AUDIO_EVENT, onAudioState);
      window.removeEventListener(PRAYER_ATHAN_TRIGGERED_EVENT, onAthanTriggered);
      window.removeEventListener(PRAYER_PREP_TRIGGERED_EVENT, onPrepTriggered);
      window.removeEventListener(PRAYER_PREP_SETTING_CHANGED_EVENT, onPrepSettingChanged);
      window.removeEventListener(PRAYER_FLIP_STOPPED_EVENT, onFlipStopped);
      window.removeEventListener(PRAYER_FLIP_SETTING_CHANGED_EVENT, onFlipSettingChanged);
      window.removeEventListener(LOCATION_UPDATED_EVENT, resyncSchedule);
      window.removeEventListener(PRAYER_SOUND_CHANGED_EVENT, resyncSchedule);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.clearInterval(exactId);
      window.clearInterval(boardId);
      if (flipNoticeTimer !== null) window.clearTimeout(flipNoticeTimer);
    };
  }, [stage, lang, navigateToTab]);

  // Sleep Timer Effect
  useEffect(() => {
    if (!sleepMinutes) return;
    const timer = window.setTimeout(() => {
      playTokenRef.current++;
      void safePauseAudio();
      setIsPlaying(false);
      setSleepMinutes(null);
    }, sleepMinutes * 60000);
    return () => window.clearTimeout(timer);
  }, [sleepMinutes]);

  const toggleLanguage = useCallback(() => {
    const next: Language = lang === 'ar' ? 'en' : 'ar';
    setLang(next);
    setAccountBundle((prev) => ({ ...prev, profile: { ...prev.profile, language: next } }));
    if (!profile.isGuest) {
      syncUserProfilePatch(profile.uid, { language: next }).catch(() => {});
    }
  }, [lang, profile.isGuest, profile.uid]);

  const toggleTheme = useCallback(() => {
    const next: ThemeMode = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    setAccountBundle((prev) => ({ ...prev, profile: { ...prev.profile, theme: next } }));
    if (!profile.isGuest) {
      syncUserProfilePatch(profile.uid, { theme: next }).catch(() => {});
    }
  }, [theme, profile.isGuest, profile.uid]);

  const safePauseAudio = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (playPromiseRef.current) {
      try {
        await playPromiseRef.current;
      } catch {
        // Pending play already rejected
      } finally {
        playPromiseRef.current = null;
      }
    }
    audio.pause();
  };

  const getNextSurahTrack = (track: AudioTrack, delta: 1 | -1): AudioTrack | null => {
    if (track.type !== 'surah' || !track.surahNumber || !track.moshafServer) return null;
    const nextSurah = track.surahNumber + delta;
    if (nextSurah < 1 || nextSurah > 114) return null;
    const ch = chapters.find((c) => c.id === nextSurah);
    const title = ch
      ? lang === 'ar'
        ? `سورة ${ch.name_arabic}`
        : `Surah ${ch.name_simple}`
      : `Surah ${nextSurah}`;
    return {
      ...track,
      id: `${track.reciterId || 'rec'}_${nextSurah}`,
      title,
      surahNumber: nextSurah,
      url: buildSurahAudioUrl({ id: 0, name: '', server: track.moshafServer, surah_total: 114, moshaf_type: 11, surah_list: '' }, nextSurah),
    };
  };

  const resolveActiveAyahReciter = async (): Promise<{ mp3QuranId: number; qdcId: number; name: string }> => {
    const fallbackName = lang === 'ar' ? 'مشاري راشد العفاسي' : 'Mishary Alafasy';
    const fallbackMp3Id = profile.defaultReciterId || 7;
    try {
      const [reciters, qdcList] = await Promise.all([
        fetchReciters(lang).catch(() => []),
        fetchQdcReciters().catch(() => []),
      ]);
      const selected = reciters.find((r) => r.id === profile.defaultReciterId);
      if (selected) {
        const matchedQdc = matchReciterToQdcId(selected.name, qdcList);
        if (matchedQdc) {
          return {
            mp3QuranId: selected.id,
            qdcId: matchedQdc,
            name: selected.name,
          };
        }
      }
    } catch {
      // Fallback to default QDC reciter 7
    }
    return { mp3QuranId: fallbackMp3Id, qdcId: 7, name: fallbackName };
  };

  const playAdjacentAyah = async (
    verseKey: string,
    delta: 1 | -1,
    overrideReciter?: { mp3QuranId?: number; qdcId: number; name: string }
  ) => {
    const [sStr, aStr] = verseKey.split(':');
    let surahId = Number(sStr);
    let ayahNum = Number(aStr) + delta;
    const ch = chapters.find((c) => c.id === surahId);
    if (ayahNum < 1) {
      if (surahId <= 1) return;
      surahId -= 1;
      const prevCh = chapters.find((c) => c.id === surahId);
      ayahNum = prevCh?.verses_count || 1;
    } else if (ch && ayahNum > ch.verses_count) {
      if (surahId >= 114) return;
      surahId += 1;
      ayahNum = 1;
    }
    const nextKey = `${surahId}:${ayahNum}`;
    try {
      const recInfo = overrideReciter || (await resolveActiveAyahReciter());
      const [url, nextPage, verseObj] = await Promise.all([
        fetchAyahAudioUrl(nextKey, recInfo.qdcId).catch(() => fetchAyahAudioUrl(nextKey, 7)),
        fetchVersePageNumber(nextKey),
        fetchVerseByKey(nextKey).catch(() => null),
      ]);
      const resolvedPage = nextPage ?? verseObj?.page_number ?? lastReadPageRef.current;
      if (resolvedPage && resolvedPage !== lastReadPageRef.current) {
        handleChangePage(resolvedPage, surahId, ayahNum);
      } else {
        handleTrackReadingAyah(resolvedPage || 1, surahId, ayahNum);
      }
      const nextCh = chapters.find((c) => c.id === surahId);
      await handlePlayTrack({
        id: `ayah_${nextKey}_${recInfo.qdcId}`,
        type: 'ayah',
        title: `${nextCh?.name_arabic || surahId} · ${lang === 'ar' ? 'آية' : 'Ayah'} ${ayahNum}`,
        subtitle: recInfo.name,
        url,
        surahNumber: surahId,
        ayahNumber: ayahNum,
        reciterId: recInfo.mp3QuranId ?? recInfo.qdcId,
        qdcReciterId: recInfo.qdcId,
        reciterName: recInfo.name,
        verseKey: nextKey,
        verseText: verseObj?.text_uthmani,
        pageNumber: nextPage ?? verseObj?.page_number ?? undefined,
      });
    } catch {
      setIsPlaying(false);
    }
  };

  const handlePlayTrack = async (track: AudioTrack) => {
    if (
      !requireAuthForUsage(
        'تشغيل التلاوات والإذاعات',
        'Play Recitations & Live Radio',
        'قراءة المصحف والتفسير متاحة بدون حساب، بينما يتطلب الاستماع للتلاوات والإذاعات تسجيل الدخول.',
        'Reading the Quran and Tafsir is open without an account. Sign in to listen to recitations and live radio.'
      )
    ) {
      return;
    }
    const token = ++playTokenRef.current;
    if (!audioRef.current) {
      audioRef.current = new Audio();
    }
    const audio = audioRef.current;
    await safePauseAudio();
    if (token !== playTokenRef.current) return;

    const emitAudioTime = (time: number) => {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('nour:audio-time', { detail: { time } }));
      }
    };

    setAudioError(null);
    setIsBuffering(true);
    emitAudioTime(0);
    setDuration(0);
    setActiveTrack(track);

    if (track.type === 'ayah' || track.type === 'surah') {
      const info: LastListenedInfo = {
        trackId: track.id,
        type: track.type,
        title: track.title,
        subtitle: track.subtitle,
        url: track.url,
        reciterId: track.reciterId,
        reciterName: track.reciterName || track.subtitle,
        surahNumber: track.surahNumber,
        ayahNumber: track.ayahNumber,
        verseKey: track.verseKey,
        verseText: track.verseText,
        pageNumber: track.pageNumber,
        moshafServer: track.moshafServer,
        listenedAt: new Date().toISOString(),
      };
      setLastListened(info);
      writeUserScoped(profile.uid, 'last_listened', info);
      if (track.reciterId && track.surahNumber) {
        writeUserScoped(profile.uid, `reciter_last_${track.reciterId}`, track.surahNumber);
      }
    }

    let resolvedUrl = track.url;
    try {
      resolvedUrl = await resolveAudioPlaybackUrl(track.url);
    } catch {
      resolvedUrl = track.url;
    }
    if (token !== playTokenRef.current) {
      if (resolvedUrl.startsWith('blob:')) URL.revokeObjectURL(resolvedUrl);
      return;
    }

    if (objectUrlRef.current && objectUrlRef.current !== resolvedUrl) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    if (resolvedUrl.startsWith('blob:')) {
      objectUrlRef.current = resolvedUrl;
    }

    audio.src = resolvedUrl;
    audio.currentTime = 0;
    audio.playbackRate = track.type === 'radio' ? 1 : speed;
    audio.loop = repeat && track.type !== 'radio';
    audio.volume = volume;
    audio.muted = isMuted;

    audio.ontimeupdate = () => {
      if (token === playTokenRef.current && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('nour:audio-time', { detail: { time: audio.currentTime || 0 } }));
      }
    };
    audio.onloadedmetadata = () => {
      if (token === playTokenRef.current) {
        setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
      }
    };
    audio.onwaiting = () => {
      if (token === playTokenRef.current) setIsBuffering(true);
    };
    audio.oncanplay = () => {
      if (token === playTokenRef.current) setIsBuffering(false);
    };
    audio.onplaying = () => {
      if (token === playTokenRef.current) {
        setIsBuffering(false);
        setAudioError(null);
      }
    };
    audio.onerror = () => {
      if (token === playTokenRef.current) {
        setIsBuffering(false);
        setIsPlaying(false);
        setAudioError(lang === 'ar' ? 'تعذر تشغيل هذا المقطع الصوتي حاليًا' : 'Audio stream unavailable');
      }
    };
    audio.onended = () => {
      if (token !== playTokenRef.current || audio.loop) return;
      const qIdx = audioQueue.findIndex((item) => item.url === track.url);
      if (qIdx >= 0 && qIdx + 1 < audioQueue.length) {
        void handlePlayTrack(audioQueue[qIdx + 1]);
        return;
      }
      if (track.type === 'ayah' && track.verseKey) {
        const recOverride =
          (track.qdcReciterId || track.reciterId) && (track.reciterName || track.subtitle)
            ? {
                mp3QuranId: track.reciterId,
                qdcId: track.qdcReciterId ?? track.reciterId ?? 7,
                name: track.reciterName || track.subtitle,
              }
            : undefined;
        void playAdjacentAyah(track.verseKey, 1, recOverride);
      } else if (track.type === 'surah') {
        const nextSurah = getNextSurahTrack(track, 1);
        if (nextSurah) void handlePlayTrack(nextSurah);
        else setIsPlaying(false);
      } else {
        setIsPlaying(false);
      }
    };

    try {
      const p = audio.play();
      playPromiseRef.current = p;
      await p;
      if (token === playTokenRef.current) {
        setIsPlaying(true);
        setIsBuffering(false);
      } else {
        audio.pause();
      }
    } catch {
      if (token === playTokenRef.current) {
        setIsPlaying(false);
        setIsBuffering(false);
      }
    } finally {
      if (token === playTokenRef.current) {
        playPromiseRef.current = null;
      }
    }
  };

  const handleTogglePlayPause = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (
      !isPlaying &&
      !requireAuthForUsage(
        'تشغيل التلاوات والإذاعات',
        'Resume Audio Playback',
        'سجّل الدخول بحسابك للاستماع إلى التلاوات الصوتية.',
        'Sign in to play Quran audio recitations.'
      )
    ) {
      return;
    }
    const token = ++playTokenRef.current;
    if (isPlaying) {
      await safePauseAudio();
      if (token === playTokenRef.current) {
        setIsPlaying(false);
      }
    } else {
      setAudioError(null);
      try {
        const p = audio.play();
        playPromiseRef.current = p;
        await p;
        if (token === playTokenRef.current) {
          setIsPlaying(true);
        } else {
          audio.pause();
        }
      } catch {
        if (token === playTokenRef.current) {
          setIsPlaying(false);
        }
      } finally {
        if (token === playTokenRef.current) {
          playPromiseRef.current = null;
        }
      }
    }
  };

  const handleSeekAudio = (time: number) => {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(time)) return;
    const clamped = Math.max(0, duration > 0 ? Math.min(duration, time) : time);
    audio.currentTime = clamped;
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('nour:audio-time', { detail: { time: clamped } }));
    }
  };

  // Sync volume and mute to active audio element
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = volume;
      audioRef.current.muted = isMuted;
    }
  }, [volume, isMuted]);

  const audioActionsRef = useRef({
    handleTogglePlayPause: () => {},
    handleSeekAudio: (_time: number) => {},
    playAdjacentAyah: async (
      _verseKey: string,
      _delta: 1 | -1,
      _overrideReciter?: { mp3QuranId?: number; qdcId: number; name: string }
    ) => {},
    getNextSurahTrack: (_track: AudioTrack, _delta: 1 | -1): AudioTrack | null => null,
    handlePlayTrack: async (_track: AudioTrack) => {},
  });
  audioActionsRef.current = {
    handleTogglePlayPause,
    handleSeekAudio,
    playAdjacentAyah,
    getNextSurahTrack,
    handlePlayTrack,
  };

  // Media Session API for lock-screen, notification, and hardware media keys across devices
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    if (!activeTrack) {
      ms.metadata = null;
      ms.playbackState = 'none';
      return;
    }
    const radioHint = activeTrack.type === 'radio' ? extractRadioReciterHint(activeTrack.title) : null;
    const resolvedAppLogo = resolveAppIconSlot(navIcons, customIcons, 'appLogo', SPLASH_EMBLEM).src || SPLASH_EMBLEM;
    const artworkSrc =
      activeTrack.type === 'radio'
        ? radioHint
          ? getReciterPortraitUrl(radioHint)
          : resolvedAppLogo
        : getReciterPortraitUrl(activeTrack.reciterName || activeTrack.subtitle, activeTrack.reciterId);
    try {
      ms.metadata = new MediaMetadata({
        title: activeTrack.title,
        artist: activeTrack.reciterName || activeTrack.subtitle,
        album: lang === 'ar' ? 'نور — رفيق القرآن' : 'Nour — Quran Companion',
        artwork: [{ src: artworkSrc, sizes: '512x512', type: 'image/jpeg' }],
      });
    } catch {
      // Ignore MediaMetadata failures in restricted iframes
    }
    ms.playbackState = isPlaying ? 'playing' : 'paused';
    if (typeof ms.setPositionState === 'function' && duration > 0 && Number.isFinite(duration)) {
      try {
        ms.setPositionState({
          duration,
          playbackRate: isPlaying ? 1 : 0,
          position: Math.min(duration, Math.max(0, audioRef.current?.currentTime || 0)),
        });
      } catch {
        // Ignore invalid MediaSession position state
      }
    }

    const setHandler = (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
      try {
        ms.setActionHandler(action, handler);
      } catch {
        // Unsupported action in current browser
      }
    };

    setHandler('play', () => void audioActionsRef.current.handleTogglePlayPause());
    setHandler('pause', () => void audioActionsRef.current.handleTogglePlayPause());
    setHandler(
      'previoustrack',
      activeTrack.type === 'radio'
        ? null
        : () => {
            if (activeTrack.type === 'ayah' && activeTrack.verseKey) {
              const recOverride =
                (activeTrack.qdcReciterId || activeTrack.reciterId) && (activeTrack.reciterName || activeTrack.subtitle)
                  ? {
                      mp3QuranId: activeTrack.reciterId,
                      qdcId: activeTrack.qdcReciterId ?? activeTrack.reciterId ?? 7,
                      name: activeTrack.reciterName || activeTrack.subtitle,
                    }
                  : undefined;
              void audioActionsRef.current.playAdjacentAyah(activeTrack.verseKey, -1, recOverride);
            } else {
              const prev = audioActionsRef.current.getNextSurahTrack(activeTrack, -1);
              if (prev) void audioActionsRef.current.handlePlayTrack(prev);
            }
          }
    );
    setHandler(
      'nexttrack',
      activeTrack.type === 'radio'
        ? null
        : () => {
            if (activeTrack.type === 'ayah' && activeTrack.verseKey) {
              const recOverride =
                (activeTrack.qdcReciterId || activeTrack.reciterId) && (activeTrack.reciterName || activeTrack.subtitle)
                  ? {
                      mp3QuranId: activeTrack.reciterId,
                      qdcId: activeTrack.qdcReciterId ?? activeTrack.reciterId ?? 7,
                      name: activeTrack.reciterName || activeTrack.subtitle,
                    }
                  : undefined;
              void audioActionsRef.current.playAdjacentAyah(activeTrack.verseKey, 1, recOverride);
            } else {
              const next = audioActionsRef.current.getNextSurahTrack(activeTrack, 1);
              if (next) void audioActionsRef.current.handlePlayTrack(next);
            }
          }
    );
    setHandler(
      'seekto',
      activeTrack.type === 'radio'
        ? null
        : (details) => {
            if (typeof details.seekTime === 'number') audioActionsRef.current.handleSeekAudio(details.seekTime);
          }
    );

    return () => {
      setHandler('play', null);
      setHandler('pause', null);
      setHandler('previoustrack', null);
      setHandler('nexttrack', null);
      setHandler('seekto', null);
    };
  }, [activeTrack, isPlaying, duration, lang, portraitsVersion, navIcons, customIcons]);

  // Sync Quran audio with Android MediaSession Reciter Card so recitation & artwork appear in notification shade
  useEffect(() => {
    const radioHint = activeTrack?.type === 'radio' ? extractRadioReciterHint(activeTrack.title) : null;
    const resolvedAppLogo = resolveAppIconSlot(navIcons, customIcons, 'appLogo', SPLASH_EMBLEM).src || SPLASH_EMBLEM;
    const artworkPath = activeTrack
      ? activeTrack.type === 'radio'
        ? radioHint
          ? getReciterPortraitUrl(radioHint)
          : resolvedAppLogo
        : getReciterPortraitUrl(activeTrack.reciterName || activeTrack.subtitle, activeTrack.reciterId)
      : '';

    void syncNativeMediaPlayback({
      active: Boolean(activeTrack),
      playing: Boolean(activeTrack && isPlaying),
      canSkip: Boolean(activeTrack && activeTrack.type !== 'radio'),
      title: activeTrack?.title || (lang === 'ar' ? 'نور' : 'Nour'),
      subtitle:
        activeTrack?.reciterName ||
        activeTrack?.subtitle ||
        (lang === 'ar' ? 'التلاوة القرآنية' : 'Quran Recitation'),
      album:
        activeTrack?.type === 'radio'
          ? lang === 'ar'
            ? 'إذاعات القرآن المباشرة'
            : 'Live Quran Radio'
          : lang === 'ar'
          ? 'نور — بطاقة القارئ'
          : 'Nour — Quran Companion',
      artworkPath,
      positionMs: Math.round((audioRef.current?.currentTime || 0) * 1000),
      durationMs: Math.round((duration || 0) * 1000),
    });
  }, [activeTrack, isPlaying, duration, lang, portraitsVersion, navIcons, customIcons]);

  const nativeMediaHandlerRef = useRef<
    (action: 'toggle' | 'prev' | 'next' | 'stop' | 'seek', seekMs?: number) => void
  >(() => {});
  nativeMediaHandlerRef.current = (action, seekMs) => {
    if (action === 'toggle') {
      void handleTogglePlayPause();
    } else if (action === 'seek' && typeof seekMs === 'number') {
      handleSeekAudio(seekMs / 1000);
    } else if (action === 'stop') {
      playTokenRef.current++;
      void safePauseAudio();
      setIsPlaying(false);
      setIsBuffering(false);
      setAudioError(null);
      setActiveTrack(null);
    } else if (action === 'prev' && activeTrack) {
      if (activeTrack.type === 'ayah' && activeTrack.verseKey) {
        const recOverride =
          (activeTrack.qdcReciterId || activeTrack.reciterId) && (activeTrack.reciterName || activeTrack.subtitle)
            ? {
                mp3QuranId: activeTrack.reciterId,
                qdcId: activeTrack.qdcReciterId ?? activeTrack.reciterId ?? 7,
                name: activeTrack.reciterName || activeTrack.subtitle,
              }
            : undefined;
        void playAdjacentAyah(activeTrack.verseKey, -1, recOverride);
      } else {
        const qIdx = audioQueue.findIndex((item) => item.url === activeTrack.url);
        if (qIdx > 0) {
          void handlePlayTrack(audioQueue[qIdx - 1]);
          return;
        }
        const prev = getNextSurahTrack(activeTrack, -1);
        if (prev) void handlePlayTrack(prev);
      }
    } else if (action === 'next' && activeTrack) {
      if (activeTrack.type === 'ayah' && activeTrack.verseKey) {
        const recOverride =
          (activeTrack.qdcReciterId || activeTrack.reciterId) && (activeTrack.reciterName || activeTrack.subtitle)
            ? {
                mp3QuranId: activeTrack.reciterId,
                qdcId: activeTrack.qdcReciterId ?? activeTrack.reciterId ?? 7,
                name: activeTrack.reciterName || activeTrack.subtitle,
              }
            : undefined;
        void playAdjacentAyah(activeTrack.verseKey, 1, recOverride);
      } else {
        const qIdx = audioQueue.findIndex((item) => item.url === activeTrack.url);
        if (qIdx >= 0 && qIdx + 1 < audioQueue.length) {
          void handlePlayTrack(audioQueue[qIdx + 1]);
          return;
        }
        const next = getNextSurahTrack(activeTrack, 1);
        if (next) void handlePlayTrack(next);
      }
    }
  };

  useEffect(() => {
    return addNativeMediaActionListener((action, seekMs) => {
      nativeMediaHandlerRef.current(action, seekMs);
    });
  }, []);

  // Desktop keyboard shortcuts when audio player is open
  useEffect(() => {
    if (stage !== 'app' || !activeTrack) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        void audioActionsRef.current.handleTogglePlayPause();
      } else if (e.key === 'm' || e.key === 'M') {
        setIsMuted((prev) => !prev);
      } else if (e.code === 'ArrowRight' && activeTrack.type !== 'radio') {
        e.preventDefault();
        const delta = lang === 'ar' ? -10 : 10;
        audioActionsRef.current.handleSeekAudio((audioRef.current?.currentTime || 0) + delta);
      } else if (e.code === 'ArrowLeft' && activeTrack.type !== 'radio') {
        e.preventDefault();
        const delta = lang === 'ar' ? 10 : -10;
        audioActionsRef.current.handleSeekAudio((audioRef.current?.currentTime || 0) + delta);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [stage, activeTrack, lang]);

  const handlePlayFromVerse = async (verse: Verse) => {
    if (
      !requireAuthForUsage(
        'تشغيل تلاوة الآية',
        'Play Verse Recitation',
        'قراءة الآيات والتفسير متاحة مجاناً بدون حساب، بينما يتطلب تشغيل الصوت تسجيل الدخول.',
        'Reading verses and Tafsir is open without an account. Sign in to play verse audio.'
      )
    ) {
      return;
    }
    try {
      const recInfo = await resolveActiveAyahReciter();
      const url = await fetchAyahAudioUrl(verse.verse_key, recInfo.qdcId).catch(() =>
        fetchAyahAudioUrl(verse.verse_key, 7)
      );
      const surahId = Number(verse.verse_key.split(':')[0]);
      handleTrackReadingAyah(verse.page_number || lastReadPageRef.current, surahId, verse.verse_number);
      const ch = chapters.find((c) => c.id === surahId);
      await handlePlayTrack({
        id: `ayah_${verse.verse_key}_${recInfo.qdcId}`,
        type: 'ayah',
        title: `${ch?.name_arabic || surahId} · ${lang === 'ar' ? 'آية' : 'Ayah'} ${verse.verse_number}`,
        subtitle: recInfo.name,
        url,
        surahNumber: surahId,
        ayahNumber: verse.verse_number,
        reciterId: recInfo.mp3QuranId,
        qdcReciterId: recInfo.qdcId,
        reciterName: recInfo.name,
        verseKey: verse.verse_key,
        verseText: verse.text_uthmani,
        pageNumber: verse.page_number,
      });
    } catch {
      setAudioError(lang === 'ar' ? 'تعذر تحميل صوت الآية' : 'Unable to load verse audio');
    }
  };

  const handleResumeLastListened = (info: LastListenedInfo) => {
    if (
      !requireAuthForUsage(
        'متابعة الاستماع',
        'Resume Listening',
        'سجّل الدخول بحسابك لمتابعة الاستماع للتلاوات وحفظ سجل القراءة الصوتي.',
        'Sign in to resume audio playback and sync listening history.'
      )
    ) {
      return;
    }
    void handlePlayTrack({
      id: info.trackId,
      type: info.type,
      title: info.title,
      subtitle: info.subtitle,
      url: info.url,
      reciterId: info.reciterId,
      reciterName: info.reciterName,
      surahNumber: info.surahNumber,
      ayahNumber: info.ayahNumber,
      verseKey: info.verseKey,
      verseText: info.verseText,
      pageNumber: info.pageNumber,
      moshafServer: info.moshafServer,
    });
  };

  const handlePlaySurahFromMushaf = async (surahId: number) => {
    if (
      !requireAuthForUsage(
        'الاستماع للسورة كاملة',
        'Listen to Full Surah',
        'قراءة المصحف والتفسير متاحة بدون حساب، بينما يتطلب الاستماع الصوتي تسجيل الدخول.',
        'Reading the Quran is open without an account. Sign in to listen to full Surah audio.'
      )
    ) {
      return;
    }
    try {
      const reciters = await fetchReciters(lang);
      const rec = reciters.find((r) => r.id === profile.defaultReciterId) || reciters[0];
      const moshaf = rec?.moshaf[0];
      if (!rec || !moshaf) return;
      const ch = chapters.find((c) => c.id === surahId);
      await handlePlayTrack({
        id: `${rec.id}_${surahId}`,
        type: 'surah',
        title: ch ? (lang === 'ar' ? `سورة ${ch.name_arabic}` : `Surah ${ch.name_simple}`) : `Surah ${surahId}`,
        subtitle: rec.name,
        url: buildSurahAudioUrl(moshaf, surahId),
        surahNumber: surahId,
        reciterId: rec.id,
        reciterName: rec.name,
        moshafServer: moshaf.server,
      });
    } catch {
      setAudioError(lang === 'ar' ? 'تعذر تشغيل السورة حالياً' : 'Unable to start Surah playback');
    }
  };

  const handleDownloadSurahFromMushaf = async (surahId: number): Promise<string | null> => {
    if (
      !requireAuthForUsage(
        'تنزيل السور للاستماع',
        'Download Surah Audio',
        'سجّل الدخول بحسابك لتنزيل السور بصيغة MP3 وحفظها على جهازك.',
        'Sign in to download Surah audio files to your device.'
      )
    ) {
      return null;
    }
    try {
      const reciters = await fetchReciters(lang);
      const rec = reciters.find((r) => r.id === profile.defaultReciterId) || reciters[0];
      const moshaf = rec?.moshaf[0];
      if (!rec || !moshaf) return null;
      const ch = chapters.find((c) => c.id === surahId);
      const title = ch
        ? lang === 'ar'
          ? `سورة ${ch.name_arabic}`
          : `Surah ${ch.name_simple}`
        : `Surah ${surahId}`;
      const res = await downloadSurahToDevice({
        url: buildSurahAudioUrl(moshaf, surahId),
        title,
        reciterName: rec.name,
        surahNumber: surahId,
      });
      return res.mode === 'native'
        ? lang === 'ar'
          ? `بدأ تنزيل «${title}» بصوت ${rec.name} إلى مجلد التنزيلات في هاتفك.`
          : `Downloading "${title}" (${rec.name}) to ${res.folder || 'Downloads/Nour'}.`
        : lang === 'ar'
        ? `تم تنزيل «${title}» بصوت ${rec.name} (MP3) إلى جهازك.`
        : `Downloaded "${title}" (${rec.name}) MP3 to your device.`;
    } catch {
      return lang === 'ar'
        ? 'تعذر تنزيل السورة للهاتف حالياً. تحقق من الاتصال.'
        : 'Unable to download Surah to your phone right now.';
    }
  };

  const handleTrackReadingAyah = useCallback((page: number, surahNum: number, ayahNum: number) => {
    const today = new Date().toISOString().slice(0, 10);
    setAccountBundle((prev) => {
      const prevProfile = prev.profile;
      if (
        prevProfile.lastReadPage === page &&
        prevProfile.lastReadSurah === surahNum &&
        prevProfile.lastReadAyah === ayahNum &&
        prevProfile.lastReadDate === today
      ) {
        return prev;
      }
      const next: UserProfile = {
        ...prevProfile,
        lastReadPage: page,
        lastReadSurah: surahNum,
        lastReadAyah: ayahNum,
        lastReadDate: today,
      };
      if (!prevProfile.isGuest) {
        syncUserProfilePatch(prevProfile.uid, {
          lastReadPage: next.lastReadPage,
          lastReadSurah: next.lastReadSurah,
          lastReadAyah: next.lastReadAyah,
          lastReadDate: today,
        }).catch(() => {});
      }
      return { ...prev, profile: next };
    });
  }, []);

  const handleChangePage = (page: number, firstSurah?: number, firstAyah?: number) => {
    const today = new Date().toISOString().slice(0, 10);
    setAccountBundle((prev) => {
      const prevProfile = prev.profile;
      const dayIdx = new Date().getDay();
      const updatedWeekly = [...prevProfile.weeklyPages];
      if (page !== prevProfile.lastReadPage) {
        updatedWeekly[dayIdx] = (updatedWeekly[dayIdx] || 0) + 1;
      }
      const nextStreak =
        prevProfile.lastReadDate === today ? Math.max(1, prevProfile.streakDays) : prevProfile.streakDays + 1;
      const next: UserProfile = {
        ...prevProfile,
        lastReadPage: page,
        lastReadSurah: firstSurah ?? prevProfile.lastReadSurah,
        lastReadAyah: firstAyah ?? prevProfile.lastReadAyah,
        lastReadDate: today,
        streakDays: nextStreak,
        weeklyPages: updatedWeekly,
      };
      if (!prevProfile.isGuest) {
        syncUserProfilePatch(prevProfile.uid, {
          lastReadPage: next.lastReadPage,
          lastReadSurah: next.lastReadSurah,
          lastReadAyah: next.lastReadAyah,
          lastReadDate: today,
          streakDays: next.streakDays,
          weeklyPages: next.weeklyPages,
        }).catch(() => {});
      }
      return { ...prev, profile: next };
    });
  };

  const handleSaveBookmark = (verse: Verse, highlightColor: HighlightColor, note: string) => {
    if (
      !requireAuthForUsage(
        'حفظ العلامات والملاحظات',
        'Save Bookmarks & Notes',
        'القراءة والتفسير متاحان بدون حساب، بينما يتطلب حفظ العلامات والملاحظات على الآيات تسجيل الدخول.',
        'Reading is open without an account. Sign in to save verse highlights, bookmarks, and notes.'
      )
    ) {
      return;
    }
    const surahNumber = Number(verse.verse_key.split(':')[0]);
    const nowIso = new Date().toISOString();
    const bm: VerseBookmark = {
      id: verse.verse_key.replace(':', '_'),
      uid: profile.uid,
      verseKey: verse.verse_key,
      surahNumber,
      ayahNumber: verse.verse_number,
      pageNumber: verse.page_number,
      highlightColor,
      note,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    setAccountBundle((prev) => {
      const rest = prev.bookmarks.filter((item) => item.verseKey !== verse.verse_key);
      return { ...prev, bookmarks: [bm, ...rest] };
    });
    if (!profile.isGuest) {
      upsertVerseBookmark(profile.uid, bm).catch(() => {});
    }
  };

  const handleRemoveBookmark = (verseKey: string) => {
    if (
      !requireAuthForUsage(
        'تعديل العلامات المحفوظة',
        'Manage Bookmarks',
        'سجّل الدخول بحسابك لإدارة العلامات المرجعية وملاحظاتك.',
        'Sign in to manage your saved bookmarks and notes.'
      )
    ) {
      return;
    }
    setAccountBundle((prev) => ({
      ...prev,
      bookmarks: prev.bookmarks.filter((b) => b.verseKey !== verseKey),
    }));
    if (!profile.isGuest) {
      removeVerseBookmark(profile.uid, verseKey).catch(() => {});
    }
  };

  const handleUpdateKhatma = (targetDays: number, logPages = 0) => {
    if (
      !requireAuthForUsage(
        'متابعة خطة الختمة',
        'Track Your Khatma',
        'سجّل الدخول بحسابك لضبط خطة الختمة وحفظ صفحات وردك اليومي سحابياً.',
        'Sign in to set up your Khatma goal and save daily reading progress.'
      )
    ) {
      return;
    }
    setAccountBundle((prev) => {
      const nextPage = Math.max(1, Math.min(604, prev.profile.khatmaCurrentPage + logPages));
      const next: UserProfile = {
        ...prev.profile,
        khatmaTargetDays: targetDays,
        khatmaCurrentPage: nextPage,
      };
      if (!prev.profile.isGuest) {
        syncUserProfilePatch(prev.profile.uid, {
          khatmaTargetDays: targetDays,
          khatmaCurrentPage: nextPage,
        }).catch(() => {});
      }
      return { ...prev, profile: next };
    });
  };

  const handleUpdateDisplayName = async (nextName: string) => {
    const clean = nextName.trim().slice(0, 80);
    if (!clean) return;
    setAccountBundle((prev) => ({
      ...prev,
      profile: { ...prev.profile, displayName: clean },
    }));
    if (!profile.isGuest) {
      await updateUserDisplayName(clean).catch(() => {});
    }
  };

  const handleSelectDefaultReciter = (reciterId: number) => {
    if (
      !requireAuthForUsage(
        'تحديد القارئ الافتراضي',
        'Select Default Reciter',
        'سجّل الدخول بحسابك لحفظ قارئك المفضل واستخدامه في التلاوات.',
        'Sign in to save your preferred default reciter.'
      )
    ) {
      return;
    }
    setAccountBundle((prev) => ({
      ...prev,
      profile: { ...prev.profile, defaultReciterId: reciterId },
    }));
    if (!profile.isGuest) {
      syncUserProfilePatch(profile.uid, { defaultReciterId: reciterId }).catch(() => {});
    }
  };

  const handleToggleFlipToSilence = () => {
    setFlipToSilenceOn((prev) => {
      const next = !prev;
      setFlipToSilenceEnabled(next);
      return next;
    });
  };

  const handleAddMemorization = (surahNumber: number, startAyah: number, endAyah: number) => {
    if (
      !requireAuthForUsage(
        'خطة الحفظ والمراجعة',
        'Memorization Tracker',
        'سجّل الدخول بحسابك لإضافة أوراد الحفظ وجدول المراجعة الذكية.',
        'Sign in to create and track your Quran memorization plan.'
      )
    ) {
      return;
    }
    const now = new Date().toISOString();
    const item: MemorizationItem = {
      id: `mem_${surahNumber}_${startAyah}_${endAyah}`,
      uid: profile.uid,
      surahNumber,
      startAyah,
      endAyah,
      repetitions: 0,
      easeFactor: 2.5,
      intervalDays: 1,
      nextReviewDate: now.slice(0, 10),
      createdAt: now,
      updatedAt: now,
    };
    setAccountBundle((prev) => ({
      ...prev,
      memorization: [item, ...prev.memorization.filter((m) => m.id !== item.id)],
    }));
    if (!profile.isGuest) {
      upsertMemorizationItem(profile.uid, item).catch(() => {});
    }
  };

  const handleReviewMemorization = (item: MemorizationItem, rating: 'hard' | 'good' | 'easy') => {
    if (
      !requireAuthForUsage(
        'تسجيل مراجعة الحفظ',
        'Review Memorization',
        'سجّل الدخول بحسابك لتحديث جدول مراجعة الحفظ الخاص بك.',
        'Sign in to record your memorization reviews.'
      )
    ) {
      return;
    }
    const quality = rating === 'easy' ? 5 : rating === 'good' ? 4 : 2;
    const nextReps = quality < 3 ? 0 : item.repetitions + 1;
    const nextInterval =
      nextReps <= 1 ? 1 : nextReps === 2 ? 6 : Math.round(item.intervalDays * item.easeFactor);
    const nextEase = Math.max(1.3, Number((item.easeFactor + (0.1 - (5 - quality) * 0.08)).toFixed(2)));
    const nextDate = new Date(Date.now() + nextInterval * 86400000).toISOString().slice(0, 10);

    const updated: MemorizationItem = {
      ...item,
      repetitions: nextReps,
      intervalDays: nextInterval,
      easeFactor: nextEase,
      nextReviewDate: nextDate,
      updatedAt: new Date().toISOString(),
    };
    setAccountBundle((prev) => ({
      ...prev,
      memorization: prev.memorization.map((m) => (m.id === item.id ? updated : m)),
    }));
    if (!profile.isGuest) {
      upsertMemorizationItem(profile.uid, updated).catch(() => {});
    }
  };

  const handleToggleFavoriteRadio = (radio: RadioStation) => {
    if (
      !requireAuthForUsage(
        'حفظ الإذاعات المفضلة',
        'Save Favorite Radios',
        'سجّل الدخول بحسابك لحفظ محطات إذاعة القرآن المفضلة لديك.',
        'Sign in to save favorite Quran radio stations.'
      )
    ) {
      return;
    }
    const exists = favoriteRadios.some((f) => f.radioId === radio.id);
    if (exists) {
      setAccountBundle((prev) => ({
        ...prev,
        favoriteRadios: prev.favoriteRadios.filter((f) => f.radioId !== radio.id),
      }));
    } else {
      const entry: FavoriteRadio = {
        id: `radio_${radio.id}`,
        uid: profile.uid,
        radioId: radio.id,
        name: radio.name,
        url: radio.url,
        createdAt: new Date().toISOString(),
      };
      setAccountBundle((prev) => ({
        ...prev,
        favoriteRadios: [entry, ...prev.favoriteRadios],
      }));
    }
    if (!profile.isGuest) {
      toggleFavoriteRadioRemote(profile.uid, radio, exists).catch(() => {});
    }
  };

  const handleRefreshVerification = useCallback(
    async (silentIfUnverified = false): Promise<boolean> => {
      setCheckingVerify(true);
      try {
        const refreshed = await reloadCurrentUser();
        if (!refreshed || !refreshed.emailVerified) {
          if (!silentIfUnverified) {
            setVerificationNotice({
              type: 'error',
              text:
                lang === 'ar'
                  ? 'لم يتم تأكيد البريد الإلكتروني بعد. يرجى فتح الرسالة المرسلة باسم «نور» والضغط على رابط التأكيد ثم المحاولة مجدداً.'
                  : 'Email is not verified yet. Please click the verification link in your inbox and try again.',
            });
          }
          return false;
        }
        const defaultsWithLocalProgress = {
          ...createCleanAccountDefaults(lang, theme),
          lastReadPage: profile.lastReadPage || 1,
          lastReadSurah: profile.lastReadSurah || 1,
          lastReadAyah: profile.lastReadAyah || 1,
          khatmaCurrentPage: profile.khatmaCurrentPage || 1,
          khatmaTargetDays: profile.khatmaTargetDays || 30,
          streakDays: profile.streakDays || 0,
          weeklyPages: profile.weeklyPages,
        };
        const loaded = await loadOrCreateUserProfile(refreshed, defaultsWithLocalProgress);
        const [bms, mems, favs] = await Promise.all([
          fetchUserBookmarks(refreshed.uid).catch(() => []),
          fetchMemorizationItems(refreshed.uid).catch(() => []),
          fetchFavoriteRadios(refreshed.uid).catch(() => []),
        ]);
        setAccountBundle({
          profile: loaded,
          bookmarks: bms,
          memorization: mems,
          favoriteRadios: favs,
        });
        setVerificationNotice({
          type: 'info',
          text:
            lang === 'ar'
              ? 'تم تأكيد بريدك الإلكتروني في تطبيق «نور» بنجاح وتفعيل المزامنة السحابية!'
              : 'Your email in Nour has been verified and cloud sync is now active!',
        });
        return true;
      } catch (err) {
        if (!silentIfUnverified) {
          setVerificationNotice({
            type: 'error',
            text: mapFirebaseAuthError(err, lang),
          });
        }
        return false;
      } finally {
        setCheckingVerify(false);
      }
    },
    [
      lang,
      theme,
      profile.lastReadPage,
      profile.lastReadSurah,
      profile.lastReadAyah,
      profile.khatmaCurrentPage,
      profile.khatmaTargetDays,
      profile.streakDays,
      profile.weeklyPages,
    ]
  );

  // Auto-check email verification as soon as user switches back from inbox
  useEffect(() => {
    if (stage !== 'app' || profile.isGuest || profile.emailVerified !== false) return;
    let lastChecked = 0;
    const checkNow = () => {
      if (document.visibilityState === 'hidden') return;
      const now = Date.now();
      if (now - lastChecked < 3000) return;
      lastChecked = now;
      void handleRefreshVerification(true);
    };
    window.addEventListener('focus', checkNow);
    document.addEventListener('visibilitychange', checkNow);
    return () => {
      window.removeEventListener('focus', checkNow);
      document.removeEventListener('visibilitychange', checkNow);
    };
  }, [stage, profile.isGuest, profile.emailVerified, handleRefreshVerification]);

  const handleResendVerificationBanner = async () => {
    if (resendingVerify || verifyCooldown > 0) return;
    setResendingVerify(true);
    setVerificationNotice(null);
    try {
      const res = await resendVerificationEmail(lang);
      if (res.alreadyVerified) {
        await handleRefreshVerification(false);
      } else {
        setVerifyCooldown(60);
        setVerificationNotice({
          type: 'info',
          text:
            lang === 'ar'
              ? `تم إرسال رابط التأكيد باسم «نور» إلى ${profile.email || 'بريدك الإلكتروني'}. تفقد البريد الوارد أو الرسائل غير المرغوب فيها (Spam).`
              : `Verification link from Nour sent to ${profile.email || 'your email'}. Check inbox or Spam.`,
        });
      }
    } catch (err) {
      setVerificationNotice({
        type: 'error',
        text: mapFirebaseAuthError(err, lang),
      });
    } finally {
      setResendingVerify(false);
    }
  };

  const handleLogout = async () => {
    playTokenRef.current++;
    void safePauseAudio();
    setIsPlaying(false);
    setActiveTrack(null);
    try {
      localStorage.removeItem(ACTIVE_UID_KEY);
    } catch {
      // ignore storage errors
    }
    if (!profile.isGuest) {
      await logoutAccount().catch(() => {});
    }
    setAccountBundle(loadAccountBundleFromLocal('guest', lang, theme, true));
    setLastListened(readUserScoped<LastListenedInfo | null>('guest', 'last_listened', null));
    setAuthInitialMode('login');
    setStage('auth');
  };

  const finalizeDeletedAccountLocalState = (deletedUid: string) => {
    playTokenRef.current++;
    void safePauseAudio();
    setIsPlaying(false);
    setActiveTrack(null);
    try {
      localStorage.removeItem(ACTIVE_UID_KEY);
      if (deletedUid && deletedUid !== 'guest') {
        const scopedKeys = [
          'state_v2',
          'last_listened',
          'search_history',
          'fav_reciters',
          'adhkar_counts',
          'tasbih_state',
          'notif_enabled',
        ] as const;
        for (const k of scopedKeys) {
          localStorage.removeItem(getUserScopedKey(deletedUid, k));
        }
      }
    } catch {
      // ignore storage errors
    }
    setDeleteModalOpen(false);
    setDeleteModalRequiresReauth(false);
    setDeleteModalError(null);
    setDeleteModalInfo(null);
    setAccountBundle(loadAccountBundleFromLocal('guest', lang, theme, true));
    setLastListened(readUserScoped<LastListenedInfo | null>('guest', 'last_listened', null));
    setAuthInitialMode('signup');
    setStage('auth');
  };

  const handleDeleteAccount = () => {
    if (profile.isGuest || !auth.currentUser) return;
    setDeleteModalError(null);
    setDeleteModalInfo(null);
    setDeleteModalBusy(false);
    setDeleteModalRequiresReauth(!isCurrentSessionRecent(2 * 60 * 1000));
    setDeleteModalOpen(true);
  };

  const handleConfirmDirectDelete = async () => {
    if (deleteModalBusy) return;
    const deletedUid = auth.currentUser?.uid || profile.uid;
    setDeleteModalBusy(true);
    setDeleteModalError(null);
    setDeleteModalInfo(null);
    try {
      await deleteCurrentAccount();
      finalizeDeletedAccountLocalState(deletedUid);
    } catch (err) {
      if (isRequiresRecentLoginError(err)) {
        setDeleteModalRequiresReauth(true);
      }
      setDeleteModalError(mapFirebaseAuthError(err, lang));
    } finally {
      setDeleteModalBusy(false);
    }
  };

  const handleReauthPasswordAndDelete = async (password: string) => {
    if (deleteModalBusy) return;
    const deletedUid = auth.currentUser?.uid || profile.uid;
    setDeleteModalBusy(true);
    setDeleteModalError(null);
    setDeleteModalInfo(null);
    try {
      await reauthenticateCurrentUserWithPassword(password, lang);
      await deleteCurrentAccount();
      finalizeDeletedAccountLocalState(deletedUid);
    } catch (err) {
      if (isRequiresRecentLoginError(err)) {
        setDeleteModalRequiresReauth(true);
      }
      setDeleteModalError(mapFirebaseAuthError(err, lang));
    } finally {
      setDeleteModalBusy(false);
    }
  };

  const handleReauthGoogleAndDelete = async () => {
    if (deleteModalBusy) return;
    const deletedUid = auth.currentUser?.uid || profile.uid;
    setDeleteModalBusy(true);
    setDeleteModalError(null);
    setDeleteModalInfo(null);
    try {
      const status = await reauthenticateCurrentUserWithGoogle(lang);
      if (status === 'redirecting') {
        setDeleteModalInfo(
          lang === 'ar'
            ? 'تم فتح المتصفح لإعادة التحقق عبر Google. بعد العودة إلى التطبيق، أكمل تأكيد حذف الحساب.'
            : 'Browser opened for Google verification. Return to the app to confirm account deletion.'
        );
        return;
      }
      await deleteCurrentAccount();
      finalizeDeletedAccountLocalState(deletedUid);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      const msg = err instanceof Error ? err.message : String(err);
      if (code === 'auth/cancelled-popup-request' || msg.includes('cancelled-popup-request')) {
        return;
      }
      if (isRequiresRecentLoginError(err)) {
        setDeleteModalRequiresReauth(true);
      }
      setDeleteModalError(mapFirebaseAuthError(err, lang));
    } finally {
      setDeleteModalBusy(false);
    }
  };

  const togglePrayerBoard = () => {
    setShowPrayerBoard((prev) => {
      const next = !prev;
      setInAppPrayerBoardVisible(next);
      return next;
    });
  };

  const handleSyncCloudNow = async (): Promise<boolean> => {
    if (profile.isGuest || !profile.uid || profile.uid === 'guest') return false;
    try {
      const user = await reloadCurrentUser();
      const verified = user ? user.emailVerified : Boolean(profile.emailVerified);
      if (!verified) return false;
      await syncUserProfilePatch(profile.uid, {
        language: profile.language,
        theme: profile.theme,
        defaultReciterId: profile.defaultReciterId,
        streakDays: profile.streakDays,
        lastReadPage: profile.lastReadPage,
        lastReadSurah: profile.lastReadSurah,
        lastReadAyah: profile.lastReadAyah,
        lastReadDate: profile.lastReadDate,
        khatmaTargetDays: profile.khatmaTargetDays,
        khatmaCurrentPage: profile.khatmaCurrentPage,
        khatmaStartDate: profile.khatmaStartDate,
        weeklyPages: profile.weeklyPages,
      });
      const [remoteBms, remoteMems, remoteFavs] = await Promise.all([
        fetchUserBookmarks(profile.uid).catch(() => bookmarks),
        fetchMemorizationItems(profile.uid).catch(() => memorization),
        fetchFavoriteRadios(profile.uid).catch(() => favoriteRadios),
      ]);
      setAccountBundle((prev) => ({
        ...prev,
        profile: { ...prev.profile, emailVerified: true },
        bookmarks: remoteBms,
        memorization: remoteMems,
        favoriteRadios: remoteFavs,
      }));
      return true;
    } catch {
      return false;
    }
  };

  const routeSpinner = (
    <div className="min-h-dvh flex items-center justify-center bg-[#FDF8F9] dark:bg-[#141314]">
      <Loader2 className="w-7 h-7 animate-spin text-[#6C1530] dark:text-[#FFB2BF]" />
    </div>
  );

  if (isAdminRoute) {
    return (
      <Suspense fallback={routeSpinner}>
        <AdminDashboard
          lang={lang}
          currentAppearance={appearance}
          currentAppUpdate={appUpdateConfig}
          currentAppDownload={appDownloadConfig}
          currentPrayerConfig={prayerRemoteConfig}
          currentAiConfig={aiConfig}
          currentOfficialPlatforms={officialPlatforms}
          initialTab={adminInitialTab}
          onExitAdmin={() => {
            window.history.pushState(null, '', '/');
            setIsAdminRoute(false);
            setAdminInitialTab('analytics');
            setIsNotFoundRoute(false);
            setActiveTab('home');
            applyRouteDocumentMeta('/', false, false);
          }}
        />
      </Suspense>
    );
  }

  if (pendingAuthAction) {
    return (
      <Suspense fallback={routeSpinner}>
        <AuthActionPage
          action={pendingAuthAction}
          lang={lang}
          theme={theme}
          logoScale={appearance.appLogoScale}
          navIcons={navIcons}
          customIcons={customIcons}
          onToggleLang={toggleLanguage}
          onToggleTheme={toggleTheme}
          onClose={() => {
            setPendingAuthAction(null);
            if (typeof window !== 'undefined' && getAuthRouteActionKind(window.location.pathname)) {
              window.history.replaceState(null, '', '/');
              applyRouteDocumentMeta('/', false, false);
            }
          }}
          onVerified={async () => {
            await handleRefreshVerification(true);
          }}
          onResetSuccess={(email) => {
            setResetPrefillEmail(email);
          }}
        />
      </Suspense>
    );
  }

  if (isDownloadRoute) {
    return (
      <Suspense fallback={routeSpinner}>
        <AppDownloadPage
          lang={lang}
          appDownloadConfig={appDownloadConfig}
          downloadingApp={downloadingApp}
          downloadAppProgress={downloadAppProgress}
          downloadAppError={downloadAppError}
          logoScale={appearance.appLogoScale}
          navIcons={navIcons}
          customIcons={customIcons}
          onDownloadApp={() => void handleDownloadAndroidApp()}
          onEnterWebApp={() => navigateToTab('home', '/')}
        />
      </Suspense>
    );
  }

  if (linkedSurveyId) {
    return (
      <Suspense fallback={routeSpinner}>
        <SurveyResponderModal
          lang={lang}
          survey={linkedSurvey}
          loading={loadingLinkedSurvey}
          notFound={linkedSurveyNotFound}
          mode="link"
          defaultUserName={profile.isGuest ? '' : profile.displayName}
          onSubmitted={markSurveyCompleted}
          onClose={() => {
            setLinkedSurveyId(null);
            if (typeof window !== 'undefined') {
              window.history.replaceState(null, '', '/');
            }
            setIsNotFoundRoute(false);
            setActiveTab('home');
            applyRouteDocumentMeta('/', false, false);
          }}
        />
      </Suspense>
    );
  }

  const handleApplyAppUpdateNow = async () => {
    setUpdatingAppNow(true);
    try {
      if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.update().catch(() => {})));
      }
      if (typeof window !== 'undefined' && 'caches' in window) {
        const keys = await caches.keys();
        await Promise.all(
          keys
            .filter((k) => !k.includes('quran') && !k.includes('mp3quran'))
            .map((k) => caches.delete(k).catch(() => false))
        );
      }
    } catch {
      // Proceed to reload even if cache inspection fails
    } finally {
      window.location.reload();
    }
  };

  const appLogoSlot = resolveAppIconSlot(navIcons, customIcons, 'appLogo', SPLASH_EMBLEM);
  const tafsirSlot = resolveAppIconSlot(navIcons, customIcons, 'tafsir', '');
  const assistantSlot = resolveAppIconSlot(navIcons, customIcons, 'assistant', assistantEmblemUrl);
  const qiblaSlot = resolveAppIconSlot(navIcons, customIcons, 'qibla', '');
  const adhkarSlot = resolveAppIconSlot(navIcons, customIcons, 'adhkar', '');
  const appDownloadSlot = resolveAppIconSlot(navIcons, customIcons, 'appDownload', '');

  const requiresForceUpdate = !showLaunchSplash && doesAppRequireUpdate(appUpdateConfig);
  const forceUpdateOverlay = requiresForceUpdate ? (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="nour-force-update-title"
      className="fixed inset-0 z-[90] bg-[#0b1411]/88 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md rounded-3xl mushaf-frame bg-[#fdfaf3] dark:bg-[#121f1a] border border-[#c9a44c]/60 p-6 sm:p-7 text-center space-y-5 shadow-2xl">
        {!appLogoSlot.hidden && (
          <img
            src={appLogoSlot.src || SPLASH_EMBLEM}
            alt={lang === 'ar' ? 'شعار نور' : 'Nour emblem'}
            className={`${getAppLogoSizeClass(appearance.appLogoScale, 'modal')} mx-auto object-contain`}
          />
        )}

        <div className="space-y-2">
          <h2
            id="nour-force-update-title"
            className="text-xl font-bold text-[#0f6b4f] dark:text-[#c9a44c]"
          >
            {(lang === 'ar' ? appUpdateConfig.titleAr : appUpdateConfig.titleEn) ||
              (lang === 'ar' ? DEFAULT_APP_UPDATE_CONFIG.titleAr : DEFAULT_APP_UPDATE_CONFIG.titleEn)}
          </h2>
          <p className="text-xs font-bold text-[#5c6862] dark:text-[#98a69f] tabular-nums">
            {lang === 'ar'
              ? `إصدارك الحالي: v${CURRENT_APP_VERSION} ← الإصدار المطلوب: v${appUpdateConfig.minVersion}`
              : `Your Version: v${CURRENT_APP_VERSION} → Required: v${appUpdateConfig.minVersion}`}
          </p>
          <p className="text-sm text-[#17211d] dark:text-[#ede7da] leading-relaxed pt-1">
            {(lang === 'ar' ? appUpdateConfig.messageAr : appUpdateConfig.messageEn) ||
              (lang === 'ar' ? DEFAULT_APP_UPDATE_CONFIG.messageAr : DEFAULT_APP_UPDATE_CONFIG.messageEn)}
          </p>
        </div>

        <div className="space-y-2.5 pt-1">
          <a
            href={appUpdateConfig.updateUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full min-h-[48px] px-5 rounded-full bg-[#0f6b4f] text-white text-sm font-bold flex items-center justify-center gap-2 hover:bg-[#0a4e39] shadow-md transition-colors"
          >
            <ExternalLink className="w-4 h-4 text-[#c9a44c]" />
            <span>{lang === 'ar' ? 'تحديث التطبيق الآن عبر الرابط الرسمي' : 'Update App Now (Official Link)'}</span>
          </a>
          <button
            type="button"
            disabled={updatingAppNow}
            onClick={() => void handleApplyAppUpdateNow()}
            className="w-full min-h-[42px] px-4 rounded-full border border-[#0f6b4f]/25 text-xs font-bold text-[#0f6b4f] dark:text-[#c9a44c] flex items-center justify-center gap-1.5 hover:bg-[#0f6b4f]/10 disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${updatingAppNow ? 'animate-spin' : ''}`} />
            <span>{lang === 'ar' ? 'تحديث الواجهة وفحص النسخة' : 'Refresh & Re-check Version'}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            if (typeof window !== 'undefined') {
              window.history.pushState(null, '', '/admin');
            }
            setIsAdminRoute(true);
            setIsPrivacyPolicyRoute(false);
            setIsNotFoundRoute(false);
            applyRouteDocumentMeta('/admin', true, false);
          }}
          className="text-[11px] font-semibold text-[#5c6862]/75 dark:text-[#98a69f]/75 hover:text-[#0f6b4f] dark:hover:text-[#c9a44c]"
        >
          {lang === 'ar' ? 'إدارة التحديثات (للمشرف)' : 'Admin Console'}
        </button>
      </div>
    </div>
  ) : null;

  const launchSplashOverlay = (
    <AnimatePresence>
      {showLaunchSplash && (
        <LaunchSplash
          lang={lang}
          logoScale={appearance.appLogoScale}
          navIcons={navIcons}
          customIcons={customIcons}
          onFinish={() => setShowLaunchSplash(false)}
          onEnterMushaf={() => {
            setShowLaunchSplash(false);
            navigateToTab('quran', '/quran');
          }}
        />
      )}
    </AnimatePresence>
  );

  if (isPrivacyPolicyRoute && !auth.currentUser) {
    return (
      <div className="relative min-h-screen bg-[#FDF8F9] dark:bg-[#141314] text-[#1C1B1C] dark:text-[#E6E1E2]">
        <AppBackdrop appearance={appearance} />
        <div className="relative z-10 max-w-4xl mx-auto px-4 py-8">
          <Suspense fallback={routeSpinner}>
            <PrivacyPolicyView
              lang={lang}
              onNavigateHome={() => {
                setIsPrivacyPolicyRoute(false);
                setIsNotFoundRoute(false);
                if (typeof window !== 'undefined') {
                  window.history.replaceState(null, '', '/');
                  applyRouteDocumentMeta('/', false, false);
                }
                setStage('app');
              }}
            />
          </Suspense>
        </div>
      </div>
    );
  }

  if (stage !== 'app') {
    return (
      <div className="relative min-h-screen bg-[#f7f3ea] dark:bg-[#0b1411] geometric-pattern">
        {launchSplashOverlay}
        {forceUpdateOverlay}
        {stage !== 'splash' && <AppBackdrop appearance={appearance} />}
        <div className="relative z-10">
          <Suspense fallback={routeSpinner}>
            <AuthFlow
              stage={stage}
              lang={lang}
              theme={theme}
              logoScale={appearance.appLogoScale}
              navIcons={navIcons}
              customIcons={customIcons}
              initialEmail={resetPrefillEmail}
              initialAuthMode={authInitialMode}
              initialAuthError={googleRedirectError}
              onToggleLang={toggleLanguage}
              onToggleTheme={toggleTheme}
              onChangeStage={setStage}
              onContinueReadingWithoutAccount={() => {
                try {
                  localStorage.setItem('nour_onboarded', '1');
                } catch {
                  // ignore storage restrictions
                }
                navigateToTab('quran', '/quran');
              }}
              onOpenPasswordResetPage={(prefillEmail) => {
                setPendingAuthAction({ kind: 'resetPassword', email: prefillEmail });
              }}
              onOpenPrivacyPolicy={() => {
                if (typeof window !== 'undefined') {
                  window.history.pushState(null, '', '/privacy-policy');
                }
                setIsPrivacyPolicyRoute(true);
                setIsAdminRoute(false);
                setIsNotFoundRoute(false);
                applyRouteDocumentMeta('/privacy-policy', false, false);
              }}
            />
          </Suspense>
        </div>
      </div>
    );
  }

  const copy = t(lang);
  const desktopNavItems: { id: AppTab; label: string; slot: { hidden: boolean; src: string }; href?: string }[] = [
    { id: 'home', label: copy.navHome, slot: resolveAppIconSlot(navIcons, customIcons, 'home', DEFAULT_NAV_ICONS.home!), href: '/' },
    { id: 'quran', label: copy.navQuran, slot: resolveAppIconSlot(navIcons, customIcons, 'quran', DEFAULT_NAV_ICONS.quran!), href: '/quran' },
    { id: 'listen', label: copy.navListen, slot: resolveAppIconSlot(navIcons, customIcons, 'listen', DEFAULT_NAV_ICONS.listen!), href: '/recitations' },
    { id: 'library', label: copy.navLibrary, slot: resolveAppIconSlot(navIcons, customIcons, 'library', DEFAULT_NAV_ICONS.library!), href: '/library' },
    { id: 'worship', label: copy.navWorship, slot: resolveAppIconSlot(navIcons, customIcons, 'worship', DEFAULT_NAV_ICONS.worship!), href: '/prayer-times' },
    { id: 'profile', label: copy.navProfile, slot: resolveAppIconSlot(navIcons, customIcons, 'profile', DEFAULT_NAV_ICONS.profile!) },
  ];

  // Clean 5-tab mobile bottom bar: الرئيسية | المصحف | استماع | المكتبة | عبادات
  const mobileNavItems: { id: AppTab; label: string; slot: { hidden: boolean; src: string }; href?: string }[] = [
    { id: 'home', label: lang === 'ar' ? 'الرئيسية' : copy.navHome, slot: desktopNavItems[0].slot, href: '/' },
    { id: 'quran', label: lang === 'ar' ? 'المصحف' : copy.navQuran, slot: desktopNavItems[1].slot, href: '/quran' },
    { id: 'listen', label: lang === 'ar' ? 'استماع' : copy.navListen, slot: desktopNavItems[2].slot, href: '/recitations' },
    { id: 'library', label: lang === 'ar' ? 'المكتبة' : copy.navLibrary, slot: desktopNavItems[3].slot, href: '/library' },
    { id: 'worship', label: lang === 'ar' ? 'عبادات' : copy.navWorship, slot: desktopNavItems[4].slot, href: '/prayer-times' },
  ];

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, tab: AppTab, href?: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    navigateToTab(tab, href);
  };

  const unreadNotificationsCount = activeAppNotifications.filter(
    (n) => !readNotificationIds.includes(n.notificationId)
  ).length;

  return (
    <>
      {launchSplashOverlay}
      {forceUpdateOverlay}
      <div className="relative min-h-dvh bg-[#FDF8F9] dark:bg-[#141314] text-[#1C1B1C] dark:text-[#E6E1E2] geometric-pattern flex flex-col lg:flex-row overflow-x-hidden">
      <AppBackdrop appearance={appearance} />
      <SeasonalGlobalOverlay effect={appearance.seasonalEffect} />
      {/* Desktop Side Rail */}
      <aside className="hidden lg:flex lg:w-64 xl:w-72 lg:flex-col lg:fixed lg:inset-y-0 lg:start-0 bg-white/82 dark:bg-[#1C1B1C]/88 backdrop-blur-2xl border-e border-[#DBC0C3]/40 dark:border-white/10 p-5 justify-between z-30 shadow-[0_20px_50px_-18px_rgba(108,21,48,0.12)]">
        <div className="space-y-6">
          <a
            href="/"
            onClick={(e) => handleLinkClick(e, 'home', '/')}
            className="flex items-center gap-3 px-2 pb-4 border-b border-[#DBC0C3]/35 dark:border-white/10 focus:outline-none"
          >
            {!appLogoSlot.hidden && (
              <img
                src={appLogoSlot.src || SPLASH_EMBLEM}
                alt="شعار نور للقرآن الكريم"
                referrerPolicy="no-referrer"
                className={`${getAppLogoSizeClass(appearance.appLogoScale, 'headerDesktop')} object-contain shrink-0`}
              />
            )}
            <div>
              <span className="font-quran text-2xl font-bold text-[#6C1530] dark:text-[#FFB2BF] block leading-none">
                {copy.appName}
              </span>
              <span className="text-[11px] text-[#554245] dark:text-[#DBC0C3]">
                {lang === 'ar' ? 'رفيق القرآن' : 'Quran Companion'}
              </span>
            </div>
          </a>

          <nav aria-label={lang === 'ar' ? 'التنقل الرئيسي' : 'Main Navigation'} className="space-y-1.5">
            {desktopNavItems.map((item) => {
              const active = !isNotFoundRoute && !isPrivacyPolicyRoute && !isTafsirRoute && activeTab === item.id;
              const sharedClass = `w-full min-h-[48px] px-3 rounded-2xl flex items-center gap-3 text-sm font-semibold transition-all duration-150 group ${
                active
                  ? 'bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] shadow-[0_12px_28px_-10px_rgba(108,21,48,0.45)]'
                  : 'text-[#554245] dark:text-[#DBC0C3] hover:bg-[#F8DCDF]/55 dark:hover:bg-white/8 hover:text-[#6C1530] dark:hover:text-[#FFB2BF]'
              }`;
              const inner = (
                <>
                  {!item.slot.hidden && (
                    <span
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-all ${
                        active
                          ? 'bg-white/95 dark:bg-[#620C29]/20 text-[#6C1530] dark:text-[#620C29] shadow-xs'
                          : 'bg-[#F7F2F3] dark:bg-white/10 border border-[#DBC0C3]/35 dark:border-white/10 text-[#6C1530] dark:text-[#FFB2BF] group-hover:scale-105'
                      }`}
                    >
                      <CrystalSlotIcon iconKey={item.id} filled={active} className="text-[21px]" />
                    </span>
                  )}
                  <span className="truncate">{item.label}</span>
                </>
              );

              if (item.href) {
                return (
                  <a
                    key={item.id}
                    href={item.href}
                    onClick={(e) => handleLinkClick(e, item.id, item.href)}
                    className={sharedClass}
                    aria-current={active ? 'page' : undefined}
                  >
                    {inner}
                  </a>
                );
              }

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateToTab(item.id)}
                  className={sharedClass}
                >
                  {inner}
                </button>
              );
            })}

            <a
              href="/tafsir"
              onClick={(e) => handleLinkClick(e, 'quran', '/tafsir')}
              className={`w-full min-h-[46px] px-3 rounded-2xl flex items-center gap-3 text-xs font-semibold transition-all duration-150 group ${
                isTafsirRoute
                  ? 'bg-[#AEEEEB] dark:bg-[#00504E] text-[#2E6E6C] dark:text-[#93D2CF] shadow-xs'
                  : 'text-[#554245] dark:text-[#DBC0C3] hover:bg-[#AEEEEB]/40 dark:hover:bg-white/8 hover:text-[#276866] dark:hover:text-[#93D2CF]'
              }`}
            >
              {!tafsirSlot.hidden && (
                <span
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-all ${
                    isTafsirRoute
                      ? 'bg-white/90 dark:bg-white/15 text-[#2E6E6C] dark:text-[#93D2CF] shadow-xs'
                      : 'bg-[#F7F2F3] dark:bg-white/10 border border-[#DBC0C3]/35 dark:border-white/10 text-[#276866] dark:text-[#93D2CF] group-hover:scale-105'
                  }`}
                >
                  <CrystalSlotIcon iconKey="tafsir" filled={isTafsirRoute} className="text-[21px]" />
                </span>
              )}
              <span className="truncate">{lang === 'ar' ? 'التفسير والتدبر' : 'Tafsir & Study'}</span>
            </a>
          </nav>
        </div>

        <div className="space-y-2.5">
          {!isSignedInAccount && (
            <button
              type="button"
              onClick={() => {
                setAuthInitialMode('login');
                setStage('auth');
              }}
              className="w-full min-h-[44px] px-3.5 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] text-xs font-bold flex items-center justify-center gap-2 hover:opacity-95 shadow-sm transition-all"
            >
              <LogIn className="w-4 h-4 shrink-0" />
              <span>{lang === 'ar' ? 'تسجيل الدخول / إنشاء حساب' : 'Sign In / Create Account'}</span>
            </button>
          )}
          {!Capacitor.isNativePlatform() && isAppDownloadAvailable(appDownloadConfig) && (
            <button
              type="button"
              disabled={downloadingApp}
              onClick={() => void handleDownloadAndroidApp()}
              className="w-full min-h-[42px] px-3.5 rounded-full bg-[#276866] dark:bg-[#93D2CF] text-white dark:text-[#003736] text-xs font-bold flex items-center justify-center gap-2 hover:brightness-105 shadow-xs transition-all disabled:opacity-70"
            >
              {downloadingApp ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : !appDownloadSlot.hidden ? (
                <CrystalSlotIcon iconKey="appDownload" className="text-[19px]" />
              ) : null}
              <span>
                {downloadingApp
                  ? lang === 'ar'
                    ? 'جاري فتح الرابط...'
                    : 'Opening Link...'
                  : lang === 'ar'
                  ? 'تحميل تطبيق الأندرويد'
                  : 'Download Android App'}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setAiModalInitialTab({ tab: 'general', nonce: Date.now() });
              setAiModalOpen(true);
            }}
            className="w-full min-h-[44px] px-3 rounded-full border border-[#6C1530]/20 dark:border-[#FFB2BF]/25 bg-[#F8DCDF]/55 dark:bg-[#8A2D46]/30 text-xs font-bold text-[#6C1530] dark:text-[#FFB2BF] flex items-center justify-center gap-2 hover:bg-[#F8DCDF]/85 dark:hover:bg-[#8A2D46]/45 transition-colors shadow-xs"
          >
            {!assistantSlot.hidden &&
              (assistantSlot.src ? (
                <span className="w-6 h-6 rounded-full border border-[#6C1530]/25 dark:border-[#FFB2BF]/40 overflow-hidden shrink-0">
                  <img src={assistantSlot.src} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                </span>
              ) : (
                <CrystalSlotIcon iconKey="assistant" filled className="text-[18px]" />
              ))}
            <span>{lang === 'ar' ? 'رفيق نور الذكي' : 'Nour Smart Assistant'}</span>
          </button>
          <button
            type="button"
            onClick={() => void shareNourApp(lang, appDownloadConfig)}
            className="w-full min-h-[42px] px-3.5 rounded-full border border-[#DBC0C3]/45 dark:border-white/12 bg-white/75 dark:bg-white/5 text-xs font-semibold text-[#554245] dark:text-[#DBC0C3] flex items-center justify-center gap-2 hover:bg-[#F8DCDF]/40 dark:hover:bg-white/10 transition-colors"
          >
            <Share2 className="w-4 h-4 text-[#276866] dark:text-[#93D2CF]" />
            <span>{lang === 'ar' ? 'مشاركة تطبيق نور' : 'Share Nour App'}</span>
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleLanguage}
              className="flex-1 min-h-[44px] rounded-full border border-[#DBC0C3]/45 dark:border-white/12 bg-white/75 dark:bg-white/5 text-xs font-semibold hover:bg-[#F8DCDF]/40 dark:hover:bg-white/10 transition-colors"
            >
              {lang === 'ar' ? 'English' : 'العربية'}
            </button>
            <button
              type="button"
              onClick={() => setNotificationsCenterOpen(true)}
              aria-label={lang === 'ar' ? 'إشعارات نور ولوحة الصلاة' : 'Nour Notifications'}
              className={`w-11 h-11 rounded-full border flex items-center justify-center transition-colors relative ${
                notificationsCenterOpen || unreadNotificationsCount > 0
                  ? 'border-[#6C1530]/45 bg-[#F8DCDF]/70 dark:bg-[#8A2D46]/40 text-[#6C1530] dark:text-[#FFB2BF]'
                  : 'border-[#DBC0C3]/45 dark:border-white/12 bg-white/75 dark:bg-white/5 hover:bg-[#F8DCDF]/40 dark:hover:bg-white/10'
              }`}
            >
              <Bell className="w-4 h-4" />
              {unreadNotificationsCount > 0 && (
                <span className="absolute -top-1 -end-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] text-[10px] font-extrabold flex items-center justify-center shadow-xs tabular-nums">
                  {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={copy.themeLabel}
              className="w-11 h-11 rounded-full border border-[#DBC0C3]/45 dark:border-white/12 bg-white/75 dark:bg-white/5 flex items-center justify-center hover:bg-[#F8DCDF]/40 dark:hover:bg-white/10 transition-colors"
            >
              {theme === 'light' ? <Moon className="w-4 h-4 text-[#6C1530]" /> : <Sun className="w-4 h-4 text-[#FFB2BF]" />}
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile & Tablet Compact Floating Crystal Pill Header */}
      <header className="lg:hidden sticky top-0 z-30 pt-safe px-3 sm:px-6 pt-2.5 pb-1.5 flex items-center justify-between gap-2">
        <BrandLogoMorphPill
          lang={lang}
          appName={copy.appName}
          logoSrc={appLogoSlot.src || SPLASH_EMBLEM}
          logoHidden={appLogoSlot.hidden}
          logoScale={appearance.appLogoScale}
          paused={showLaunchSplash}
          onPress={() => {
            if (activeTab !== 'home' || isNotFoundRoute || isPrivacyPolicyRoute || isTafsirRoute) {
              navigateToTab('home', '/');
            }
          }}
        />
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={copy.themeLabel}
            className="w-10 h-10 rounded-full bg-white/86 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-sm flex items-center justify-center hover:bg-[#F8DCDF]/50 dark:hover:bg-white/10 transition-colors"
          >
            {theme === 'light' ? <Moon className="w-4 h-4 text-[#554245]" /> : <Sun className="w-4 h-4 text-[#FFB2BF]" />}
          </button>
          <button
            type="button"
            onClick={() => setNotificationsCenterOpen(true)}
            aria-label={lang === 'ar' ? 'إشعارات نور ولوحة الصلاة' : 'Nour Notifications'}
            className={`relative w-10 h-10 rounded-full backdrop-blur-xl border shadow-sm flex items-center justify-center transition-colors ${
              notificationsCenterOpen || unreadNotificationsCount > 0
                ? 'border-[#6C1530]/40 bg-[#F8DCDF]/85 dark:bg-[#8A2D46]/45 text-[#6C1530] dark:text-[#FFB2BF]'
                : 'bg-white/86 dark:bg-[#1C1B1C]/86 border-white/90 dark:border-white/12 text-[#554245] dark:text-[#DBC0C3]'
            }`}
          >
            <Bell className="w-4 h-4" />
            {unreadNotificationsCount > 0 && (
              <span className="absolute -top-1 -end-1 min-w-[17px] h-[17px] px-1 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] text-[10px] font-extrabold flex items-center justify-center shadow-xs tabular-nums">
                {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
              </span>
            )}
          </button>
          {!isSignedInAccount ? (
            <button
              type="button"
              onClick={() => {
                setAuthInitialMode('login');
                setStage('auth');
              }}
              className="min-h-[38px] px-3 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] text-[11px] font-bold shadow-sm inline-flex items-center gap-1.5 hover:opacity-95 transition-opacity shrink-0"
            >
              <LogIn className="w-3.5 h-3.5 shrink-0" />
              <span>{lang === 'ar' ? 'دخول' : 'Sign in'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => navigateToTab('profile')}
              aria-label={copy.navProfile}
              className={`w-10 h-10 rounded-full border text-xs font-bold shadow-sm flex items-center justify-center transition-colors ${
                activeTab === 'profile'
                  ? 'border-[#6C1530] bg-[#6C1530] text-white dark:bg-[#FFB2BF] dark:text-[#620C29] dark:border-[#FFB2BF]'
                  : 'border-white/90 dark:border-white/12 bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29]'
              }`}
            >
              {(profile.displayName || 'ن').trim().charAt(0)}
            </button>
          )}
          <button
            type="button"
            onClick={() => setMoreDrawerOpen(true)}
            aria-label={lang === 'ar' ? 'المزيد من الأقسام' : 'More menu'}
            className="w-10 h-10 rounded-full bg-white/86 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-sm flex items-center justify-center text-[#554245] dark:text-[#DBC0C3]"
          >
            <Menu className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Quick Menu Crystal Bottom Sheet ("القائمة السريعة — بلور") */}
      {moreDrawerOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-black/45 dark:bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => setMoreDrawerOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-t-[2rem] sm:rounded-3xl crystal-card border-t sm:border border-white/90 dark:border-white/12 p-5 pb-7 sm:pb-5 space-y-4 shadow-[0_-20px_54px_-14px_rgba(108,21,48,0.22)] dark:shadow-[0_-20px_54px_-14px_rgba(0,0,0,0.72)] max-h-[88dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Mobile Sheet Drag Handle */}
            <div className="w-12 h-1.5 rounded-full bg-[#DBC0C3]/75 dark:bg-white/20 mx-auto sm:hidden" />

            {/* Branded Pomegranate Crystal Header */}
            <div className="rounded-2xl bg-[#6C1530] dark:bg-[#8A2D46] text-white p-4 flex items-center justify-between gap-3 shadow-[0_14px_32px_-12px_rgba(108,21,48,0.45)]">
              <div className="flex items-center gap-3 min-w-0">
                {!appLogoSlot.hidden && (
                  <span className={`${getAppLogoSizeClass(appearance.appLogoScale, 'drawer')} rounded-full bg-white/15 border border-white/25 p-1.5 flex items-center justify-center shrink-0`}>
                    <img
                      src={appLogoSlot.src || SPLASH_EMBLEM}
                      alt={copy.appName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-contain drop-shadow-[0_0_10px_rgba(255,255,255,0.35)]"
                    />
                  </span>
                )}
                <div className="min-w-0">
                  <h2 className="font-quran text-2xl font-bold text-white leading-tight truncate">
                    {copy.appName}
                  </h2>
                  <p className="text-[11px] font-semibold text-[#FFA8B9] truncate">
                    {lang === 'ar' ? 'مصحف · تلاوات · أذان ومواقيت' : 'Quran · Audio · Prayer Alerts'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMoreDrawerOpen(false)}
                aria-label={lang === 'ar' ? 'إغلاق القائمة' : 'Close menu'}
                className="w-10 h-10 rounded-full bg-white/15 border border-white/20 text-white flex items-center justify-center shrink-0 hover:bg-white/25 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Structured Section Grid */}
            <nav aria-label={lang === 'ar' ? 'أقسام إضافية' : 'More links'} className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => navigateToTab('profile')}
                className="min-h-[60px] rounded-2xl border border-[#DBC0C3]/40 dark:border-white/10 bg-[#F7F2F3]/90 dark:bg-[#201F20]/90 px-3 py-2.5 flex items-center gap-2.5 text-xs font-bold hover:border-[#6C1530]/40 dark:hover:border-[#FFB2BF]/40 transition-colors text-start"
              >
                {!desktopNavItems[5].slot.hidden && (
                  <span className="w-9 h-9 rounded-xl bg-white dark:bg-[#1C1B1C] border border-[#DBC0C3]/35 dark:border-white/10 flex items-center justify-center shrink-0 shadow-xs text-[#6C1530] dark:text-[#FFB2BF]">
                    <CrystalSlotIcon iconKey="profile" className="text-[21px]" />
                  </span>
                )}
                <span className="truncate">{copy.navProfile}</span>
              </button>
              <a
                href="/library"
                onClick={(e) => handleLinkClick(e, 'library', '/library')}
                className="min-h-[60px] rounded-2xl border border-[#DBC0C3]/40 dark:border-white/10 bg-[#F7F2F3]/90 dark:bg-[#201F20]/90 px-3 py-2.5 flex items-center gap-2.5 text-xs font-bold hover:border-[#6C1530]/40 dark:hover:border-[#FFB2BF]/40 transition-colors"
              >
                {!desktopNavItems[3].slot.hidden && (
                  <span className="w-9 h-9 rounded-xl bg-white dark:bg-[#1C1B1C] border border-[#DBC0C3]/35 dark:border-white/10 flex items-center justify-center shrink-0 shadow-xs text-[#6C1530] dark:text-[#FFB2BF]">
                    <CrystalSlotIcon iconKey="library" className="text-[21px]" />
                  </span>
                )}
                <span className="truncate">{copy.navLibrary}</span>
              </a>
              <a
                href="/tafsir"
                onClick={(e) => handleLinkClick(e, 'quran', '/tafsir')}
                className="min-h-[60px] rounded-2xl border border-[#DBC0C3]/40 dark:border-white/10 bg-[#F7F2F3]/90 dark:bg-[#201F20]/90 px-3 py-2.5 flex items-center gap-2.5 text-xs font-bold hover:border-[#6C1530]/40 dark:hover:border-[#FFB2BF]/40 transition-colors"
              >
                {!tafsirSlot.hidden && (
                  <span className="w-9 h-9 rounded-xl bg-white dark:bg-[#1C1B1C] border border-[#DBC0C3]/35 dark:border-white/10 flex items-center justify-center shrink-0 shadow-xs text-[#276866] dark:text-[#93D2CF]">
                    <CrystalSlotIcon iconKey="tafsir" className="text-[21px]" />
                  </span>
                )}
                <span className="truncate">{lang === 'ar' ? 'التفسير' : 'Tafsir'}</span>
              </a>
              <button
                type="button"
                onClick={() => {
                  setWorshipSectionTab('qibla');
                  navigateToTab('worship', '/prayer-times');
                }}
                className="min-h-[60px] rounded-2xl border border-[#DBC0C3]/40 dark:border-white/10 bg-[#F7F2F3]/90 dark:bg-[#201F20]/90 px-3 py-2.5 flex items-center gap-2.5 text-xs font-bold hover:border-[#276866]/45 transition-colors text-start"
              >
                {!qiblaSlot.hidden && (
                  <span className="w-9 h-9 rounded-xl bg-[#AEEEEB]/55 dark:bg-[#00504E]/60 border border-[#276866]/20 flex items-center justify-center shrink-0 text-[#276866] dark:text-[#93D2CF]">
                    <CrystalSlotIcon iconKey="qibla" className="text-[21px]" />
                  </span>
                )}
                <span className="truncate">{lang === 'ar' ? 'اتجاه القبلة' : 'Qibla Compass'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setWorshipSectionTab('adhkar');
                  setWorshipAdhkarTab('morning');
                  navigateToTab('worship', '/adhkar');
                }}
                className="col-span-2 min-h-[54px] rounded-2xl border border-[#DBC0C3]/40 dark:border-white/10 bg-[#F7F2F3]/90 dark:bg-[#201F20]/90 px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-xs font-bold hover:border-[#276866]/45 transition-colors text-start"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  {!adhkarSlot.hidden && (
                    <span className="w-8 h-8 rounded-xl bg-[#AEEEEB]/55 dark:bg-[#00504E]/60 flex items-center justify-center shrink-0 text-[#276866] dark:text-[#93D2CF]">
                      <CrystalSlotIcon iconKey="adhkar" className="text-[19px]" />
                    </span>
                  )}
                  <span className="truncate">{lang === 'ar' ? 'الأذكار والرقية' : 'Adhkar & Ruqyah'}</span>
                </span>
                <span className="text-[11px] font-semibold text-[#276866] dark:text-[#93D2CF] shrink-0">
                  {lang === 'ar' ? 'فتح ←' : 'Open →'}
                </span>
              </button>
              {!Capacitor.isNativePlatform() && isAppDownloadAvailable(appDownloadConfig) && (
                <button
                  type="button"
                  disabled={downloadingApp}
                  onClick={() => {
                    void handleDownloadAndroidApp();
                  }}
                  className="col-span-2 min-h-[52px] rounded-2xl bg-[#276866] dark:bg-[#93D2CF] text-white dark:text-[#003736] px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-xs font-bold hover:brightness-105 transition-all text-start disabled:opacity-70 shadow-xs"
                >
                  <span className="flex items-center gap-2.5 truncate">
                    {downloadingApp ? (
                      <Loader2 className="w-5 h-5 animate-spin shrink-0" />
                    ) : !appDownloadSlot.hidden ? (
                      <CrystalSlotIcon iconKey="appDownload" className="text-[20px]" />
                    ) : null}
                    <span className="truncate">
                      {downloadingApp
                        ? lang === 'ar'
                          ? 'جاري فتح الرابط...'
                          : 'Opening Link...'
                        : lang === 'ar'
                        ? 'تحميل تطبيق نور للأندرويد'
                        : 'Download Nour Android App'}
                    </span>
                  </span>
                  <span className="text-[10px] font-bold opacity-85 shrink-0">
                    v{appDownloadConfig.versionLabel}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setMoreDrawerOpen(false);
                  setAiModalInitialTab({ tab: 'general', nonce: Date.now() });
                  setAiModalOpen(true);
                }}
                className="col-span-2 min-h-[58px] rounded-2xl border border-[#6C1530]/20 dark:border-[#FFB2BF]/30 bg-[#F8DCDF]/75 dark:bg-[#8A2D46]/35 px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-xs font-bold text-[#6C1530] dark:text-[#FFB2BF] hover:bg-[#F8DCDF] dark:hover:bg-[#8A2D46]/45 transition-colors text-start shadow-xs"
              >
                <span className="flex items-center gap-2.5 truncate">
                  {!assistantSlot.hidden &&
                    (assistantSlot.src ? (
                      <span className="w-8 h-8 rounded-full border-2 border-white dark:border-[#FFB2BF]/40 overflow-hidden shrink-0 shadow-xs">
                        <img src={assistantSlot.src} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                      </span>
                    ) : (
                      <CrystalSlotIcon iconKey="assistant" filled className="text-[20px]" />
                    ))}
                  <span className="truncate">{lang === 'ar' ? 'رفيق نور الذكي (عام · أحلام · ديني)' : 'Nour Smart Assistant'}</span>
                </span>
                <span className="px-2.5 py-1 rounded-full bg-white/80 dark:bg-[#1C1B1C]/65 text-[10px] font-bold shrink-0 tabular-nums">
                  {lang === 'ar' ? '١٠ نقاط · ١٧ ساعة' : '10 pts · 17h'}
                </span>
              </button>
              <a
                href="/privacy-policy"
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                  e.preventDefault();
                  setMoreDrawerOpen(false);
                  setIsPrivacyPolicyRoute(true);
                  setIsNotFoundRoute(false);
                  setIsAdminRoute(false);
                  window.history.pushState(null, '', '/privacy-policy');
                  applyRouteDocumentMeta('/privacy-policy', false, false);
                }}
                className="col-span-2 min-h-[48px] rounded-2xl border border-[#DBC0C3]/40 dark:border-white/10 bg-[#F7F2F3]/90 dark:bg-[#201F20]/90 px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-xs font-bold hover:border-[#6C1530]/40 transition-colors"
              >
                <span className="flex items-center gap-2.5">
                  <ShieldCheck className="w-5 h-5 text-[#276866] dark:text-[#93D2CF] shrink-0" />
                  <span>{lang === 'ar' ? 'سياسة الخصوصية' : 'Privacy Policy'}</span>
                </span>
              </a>
            </nav>

            {/* Quick Smart Toggle Controls */}
            <div className="space-y-2 pt-2 border-t border-[#DBC0C3]/35 dark:border-white/10">
              <button
                type="button"
                onClick={() => {
                  const next = !flipToSilenceOn;
                  setFlipToSilenceEnabled(next);
                  setFlipToSilenceOn(next);
                }}
                className="w-full min-h-[48px] px-3.5 rounded-2xl border border-[#DBC0C3]/40 dark:border-white/10 bg-[#F7F2F3]/90 dark:bg-[#201F20]/90 flex items-center justify-between gap-2 text-xs font-semibold"
              >
                <span className="flex items-center gap-2.5">
                  <Smartphone className="w-4 h-4 text-[#6C1530] dark:text-[#FFB2BF]" />
                  <span>{lang === 'ar' ? 'قلب الهاتف يوقف الأذان' : 'Flip phone stops Athan'}</span>
                </span>
                <span className="flex items-center gap-2 shrink-0">
                  <span className={`text-[11px] font-bold ${flipToSilenceOn ? 'text-[#276866] dark:text-[#93D2CF]' : 'text-[#554245] dark:text-[#DBC0C3]'}`}>
                    {flipToSilenceOn ? (lang === 'ar' ? 'مفعّل' : 'On') : lang === 'ar' ? 'معطّل' : 'Off'}
                  </span>
                  <span
                    aria-hidden="true"
                    className={`w-10 h-5 rounded-full p-0.5 flex items-center transition-colors ${
                      flipToSilenceOn ? 'bg-[#276866] dark:bg-[#93D2CF] justify-end' : 'bg-[#DBC0C3]/65 dark:bg-white/20 justify-start'
                    }`}
                  >
                    <span className="w-4 h-4 rounded-full bg-white dark:bg-[#141314] shadow-xs" />
                  </span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  togglePrayerBoard();
                  setMoreDrawerOpen(false);
                }}
                className="w-full min-h-[48px] px-3.5 rounded-2xl border border-[#DBC0C3]/40 dark:border-white/10 bg-[#F7F2F3]/90 dark:bg-[#201F20]/90 flex items-center justify-between gap-2 text-xs font-semibold"
              >
                <span className="flex items-center gap-2.5">
                  <Bell className="w-4 h-4 text-[#6C1530] dark:text-[#FFB2BF]" />
                  <span>{lang === 'ar' ? 'لوحة مواقيت الصلاة السريعة' : 'Quick Prayer Board'}</span>
                </span>
                <span className="flex items-center gap-2 shrink-0">
                  <span className={`text-[11px] font-bold ${showPrayerBoard ? 'text-[#276866] dark:text-[#93D2CF]' : 'text-[#554245] dark:text-[#DBC0C3]'}`}>
                    {showPrayerBoard ? (lang === 'ar' ? 'ظاهرة' : 'Shown') : lang === 'ar' ? 'مخفية' : 'Hidden'}
                  </span>
                  <span
                    aria-hidden="true"
                    className={`w-10 h-5 rounded-full p-0.5 flex items-center transition-colors ${
                      showPrayerBoard ? 'bg-[#276866] dark:bg-[#93D2CF] justify-end' : 'bg-[#DBC0C3]/65 dark:bg-white/20 justify-start'
                    }`}
                  >
                    <span className="w-4 h-4 rounded-full bg-white dark:bg-[#141314] shadow-xs" />
                  </span>
                </span>
              </button>
            </div>

            <div className="flex items-center gap-2 pt-2 border-t border-[#DBC0C3]/35 dark:border-white/10">
              <button
                type="button"
                onClick={() => void shareNourApp(lang, appDownloadConfig)}
                className="flex-1 min-h-[46px] px-4 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] text-xs font-bold flex items-center justify-center gap-2 hover:brightness-105 transition-all shadow-sm"
              >
                <Share2 className="w-4 h-4 shrink-0" />
                <span>{lang === 'ar' ? 'مشاركة التطبيق' : 'Share App'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  toggleTheme();
                }}
                aria-label={copy.themeLabel}
                className="w-11 h-11 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/45 dark:border-white/12 flex items-center justify-center hover:border-[#6C1530]/40 transition-colors shrink-0"
              >
                {theme === 'light' ? <Moon className="w-4 h-4 text-[#6C1530]" /> : <Sun className="w-4 h-4 text-[#FFB2BF]" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  toggleLanguage();
                  setMoreDrawerOpen(false);
                }}
                className="min-h-[46px] px-4 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/45 dark:border-white/12 text-xs font-bold hover:border-[#6C1530]/40 transition-colors shrink-0"
              >
                {lang === 'ar' ? 'English' : 'العربية'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content with generous clearance above sticky audio player & floating Crystal pill nav */}
      <main className={`relative z-10 flex-1 lg:ps-64 xl:ps-72 min-w-0 ${activeTrack ? 'pb-44 sm:pb-44 lg:pb-28' : 'pb-28 lg:pb-12'}`}>
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-3 sm:py-7 space-y-4">
          {liveWebUpdate && !requiresForceUpdate && !dismissedLiveWebUpdate && (
            <div
              role="status"
              className="rounded-2xl border border-[#276866]/35 bg-[#276866] dark:bg-[#00504E] text-white px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-md"
            >
              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                <span className="w-8 h-8 rounded-full bg-white text-[#276866] flex items-center justify-center shrink-0 mt-0.5">
                  <Sparkles className="w-4 h-4" />
                </span>
                <div className="space-y-0.5 min-w-0">
                  <p className="text-xs sm:text-sm font-bold text-[#AEEEEB]">
                    {lang === 'ar'
                      ? `ميزات وتحديثات جديدة متاحة (v${liveWebUpdate.version})`
                      : `New Features & Update Available (v${liveWebUpdate.version})`}
                  </p>
                  <p className="text-xs text-white/90 leading-relaxed">
                    {lang === 'ar'
                      ? 'حدّث الصفحة الآن بضغطة واحدة لوصول جميع التحسينات والميزات الحديثة فوراً.'
                      : 'Refresh once right now to load all latest Nour improvements immediately.'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={updatingAppNow}
                  onClick={() => void handleApplyAppUpdateNow()}
                  className="min-h-[36px] px-4 rounded-full bg-white text-[#276866] text-xs font-bold inline-flex items-center gap-1.5 hover:brightness-105 disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${updatingAppNow ? 'animate-spin' : ''}`} />
                  <span>{lang === 'ar' ? 'تحديث الآن' : 'Refresh Now'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDismissedLiveWebUpdate(true)}
                  aria-label={lang === 'ar' ? 'إغلاق' : 'Dismiss'}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-white/80 hover:bg-white/15"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {(() => {
            const topBannerNotif = activeAppNotifications.find(
              (n) =>
                !dismissedBannerNotificationIds.includes(n.notificationId) &&
                !readNotificationIds.includes(n.notificationId)
            );
            if (!topBannerNotif || isNotFoundRoute || isPrivacyPolicyRoute) return null;
            const nTitle = lang === 'ar' ? topBannerNotif.titleAr : topBannerNotif.titleEn || topBannerNotif.titleAr;
            const nBody = lang === 'ar' ? topBannerNotif.bodyAr : topBannerNotif.bodyEn || topBannerNotif.bodyAr;
            const catLabels: Record<AppNotificationCategory, { ar: string; en: string }> = {
              announcement: { ar: 'إعلان', en: 'Announcement' },
              update: { ar: 'تحديث', en: 'Update' },
              reminder: { ar: 'تذكير', en: 'Reminder' },
              maintenance: { ar: 'تنبيه', en: 'Notice' },
            };
            const hasAction = Boolean(topBannerNotif.targetRoute || topBannerNotif.actionUrl);
            return (
              <div
                role="status"
                className="rounded-2xl border border-[#6C1530]/25 dark:border-[#FFB2BF]/30 crystal-card px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-sm"
              >
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <span className="w-8 h-8 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] flex items-center justify-center shrink-0 mt-0.5">
                    <Megaphone className="w-4 h-4" />
                  </span>
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded-full bg-[#F8DCDF] dark:bg-[#8A2D46]/45 text-[#6C1530] dark:text-[#FFB2BF] text-[10px] font-bold">
                        {catLabels[topBannerNotif.category][lang]}
                      </span>
                      <p className="text-xs sm:text-sm font-bold text-[#6C1530] dark:text-[#FFB2BF]">
                        {nTitle}
                      </p>
                    </div>
                    <p className="text-xs text-[#1C1B1C] dark:text-[#E6E1E2] leading-relaxed line-clamp-2">
                      {nBody}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {hasAction ? (
                    <button
                      type="button"
                      onClick={() => openNotificationTarget(topBannerNotif)}
                      className="min-h-[36px] px-4 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] text-xs font-bold inline-flex items-center gap-1.5 hover:brightness-105"
                    >
                      <span>{lang === 'ar' ? 'فتح' : 'Open'}</span>
                      {topBannerNotif.actionUrl && <ExternalLink className="w-3.5 h-3.5" />}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        markNotificationRead(topBannerNotif.notificationId);
                        dismissNotificationBanner(topBannerNotif.notificationId);
                      }}
                      className="min-h-[36px] px-3.5 rounded-full border border-[#6C1530]/25 dark:border-[#FFB2BF]/30 text-[#6C1530] dark:text-[#FFB2BF] text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#F8DCDF]/40"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{lang === 'ar' ? 'تمت القراءة' : 'Got it'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => dismissNotificationBanner(topBannerNotif.notificationId)}
                    aria-label={lang === 'ar' ? 'إغلاق الإشعار' : 'Dismiss'}
                    className="w-8 h-8 rounded-full flex items-center justify-center text-[#554245] dark:text-[#DBC0C3] hover:bg-black/5 dark:hover:bg-white/10"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })()}

          {flipStoppedNotice && !athanPlaying && (
            <div
              role="status"
              className="rounded-2xl border border-[#276866]/30 bg-[#AEEEEB]/50 dark:bg-[#00504E]/45 px-4 py-2.5 flex items-center justify-between gap-2 text-xs font-bold text-[#2E6E6C] dark:text-[#93D2CF]"
            >
              <span className="flex items-center gap-2">
                <Smartphone className="w-4 h-4 shrink-0" />
                <span>
                  {lang === 'ar'
                    ? 'تم إيقاف الأذان تلقائياً بعد قلب الهاتف'
                    : 'Athan silenced by flipping the phone'}
                </span>
              </span>
              <button
                type="button"
                onClick={() => setFlipStoppedNotice(false)}
                aria-label={lang === 'ar' ? 'إغلاق' : 'Dismiss'}
                className="p-1"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {appUpdateConfig.enabled &&
            !requiresForceUpdate &&
            compareSemver(appUpdateConfig.latestVersion, CURRENT_APP_VERSION) > 0 &&
            dismissedOptionalUpdateVer !== appUpdateConfig.latestVersion && (
              <div
                role="status"
                className="rounded-2xl border border-white/25 bg-[#6C1530] dark:bg-[#8A2D46] text-white px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-[0_18px_40px_-14px_rgba(108,21,48,0.45)]"
              >
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <span className="w-8 h-8 rounded-full bg-white text-[#6C1530] flex items-center justify-center shrink-0 mt-0.5">
                    <Rocket className="w-4 h-4" />
                  </span>
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-xs sm:text-sm font-bold text-[#FFA8B9]">
                        {(lang === 'ar' ? appUpdateConfig.titleAr : appUpdateConfig.titleEn) ||
                          (lang === 'ar' ? DEFAULT_APP_UPDATE_CONFIG.titleAr : DEFAULT_APP_UPDATE_CONFIG.titleEn)}
                      </p>
                      <span className="px-2 py-0.5 rounded-full bg-white/15 text-[10px] font-bold tabular-nums">
                        v{CURRENT_APP_VERSION} → v{appUpdateConfig.latestVersion}
                      </span>
                    </div>
                    <p className="text-xs text-white/90 leading-relaxed line-clamp-2">
                      {(lang === 'ar' ? appUpdateConfig.messageAr : appUpdateConfig.messageEn) ||
                        (lang === 'ar' ? DEFAULT_APP_UPDATE_CONFIG.messageAr : DEFAULT_APP_UPDATE_CONFIG.messageEn)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {appUpdateConfig.updateUrl ? (
                    <a
                      href={appUpdateConfig.updateUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[34px] px-4 rounded-full bg-white text-[#6C1530] text-xs font-bold inline-flex items-center gap-1.5 hover:brightness-105"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{lang === 'ar' ? 'تحديث الآن' : 'Update Now'}</span>
                    </a>
                  ) : (
                    <button
                      type="button"
                      disabled={updatingAppNow}
                      onClick={() => void handleApplyAppUpdateNow()}
                      className="min-h-[34px] px-4 rounded-full bg-white text-[#6C1530] text-xs font-bold inline-flex items-center gap-1.5 hover:brightness-105 disabled:opacity-60"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${updatingAppNow ? 'animate-spin' : ''}`} />
                      <span>{lang === 'ar' ? 'تحديث الآن' : 'Update Now'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setDismissedOptionalUpdateVer(appUpdateConfig.latestVersion);
                      try {
                        sessionStorage.setItem('nour_dismissed_opt_update_v1', appUpdateConfig.latestVersion);
                      } catch {
                        // ignore sessionStorage errors
                      }
                    }}
                    aria-label={lang === 'ar' ? 'لاحقاً' : 'Dismiss update'}
                    className="w-8 h-8 rounded-full flex items-center justify-center text-white/80 hover:bg-white/15"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

          {(() => {
            if (!prePrayerReminder || athanPlaying) return null;
            const prepKey = `${prePrayerReminder.prayerKey}_${prePrayerReminder.minutesLeft}`;
            if (dismissedPrepKey === prepKey) return null;
            return (
              <div
                role="status"
                className="rounded-2xl crystal-card border border-[#DBC0C3]/45 dark:border-white/12 px-4 py-3 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <span className="w-8 h-8 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] flex items-center justify-center shrink-0 mt-0.5">
                    <Bell className="w-4 h-4" />
                  </span>
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-xs sm:text-sm font-bold text-[#6C1530] dark:text-[#FFB2BF]">
                      {prePrayerReminder.headline}
                    </p>
                    <p className="text-xs font-semibold text-[#1C1B1C] dark:text-[#E6E1E2] leading-relaxed">
                      {lang === 'ar'
                        ? `الدعاء: «${prePrayerReminder.dua}»`
                        : `Dua: "${prePrayerReminder.dua}"`}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      void playPrePrayerVoiceAlert(
                        lang,
                        undefined,
                        undefined,
                        prePrayerReminder.prayerKey
                      )
                    }
                    className="min-h-[34px] px-3.5 rounded-full border border-[#DBC0C3]/45 dark:border-white/12 bg-white/85 dark:bg-white/10 text-[#6C1530] dark:text-[#FFB2BF] text-[11px] font-bold inline-flex items-center gap-1.5 hover:bg-[#F8DCDF]/50 transition-colors"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>{lang === 'ar' ? 'تجهزوا للصلاة' : 'Voice'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setWorshipSectionTab('prayer');
                      navigateToTab('worship', '/prayer-times');
                    }}
                    className="min-h-[34px] px-3.5 rounded-full bg-[#276866] dark:bg-[#93D2CF] text-white dark:text-[#003736] text-[11px] font-bold hover:brightness-105 transition-all"
                  >
                    {lang === 'ar' ? 'مواقيت الصلاة' : 'Prayer Times'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDismissedPrepKey(prepKey)}
                    aria-label={lang === 'ar' ? 'إغلاق التنبيه' : 'Dismiss reminder'}
                    className="w-8 h-8 rounded-full flex items-center justify-center text-[#554245] dark:text-[#DBC0C3] hover:bg-[#F8DCDF]/40"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })()}

          {(athanPlaying || athanAlertLabel) && (
            <div
              role="status"
              className="rounded-2xl hero-emerald-surface text-white border border-white/25 px-4 py-3 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2.5 text-xs sm:text-sm font-bold">
                <Volume2 className="w-4 h-4 text-[#FFA8B9] shrink-0" />
                <div className="space-y-0.5">
                  <p>
                    {athanAlertLabel
                      ? lang === 'ar'
                        ? `حان الآن موعد أذان ${athanAlertLabel}`
                        : `Time for ${athanAlertLabel} Prayer`
                      : lang === 'ar'
                      ? 'صوت تنبيه الأذان قيد التشغيل'
                      : 'Prayer Athan alert playing'}
                  </p>
                  {flipToSilenceOn && (
                    <p className="text-[11px] font-normal text-[#FFA8B9]">
                      {lang === 'ar'
                        ? 'اقلب الهاتف على وجهه لإيقاف الأذان فوراً'
                        : 'Flip phone face-down to silence'}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  stopPrayerAlertSound('manual');
                  setAthanAlertLabel(null);
                }}
                className="min-h-[36px] px-4 rounded-full bg-white text-[#6C1530] text-xs font-bold flex items-center gap-1.5 hover:brightness-105"
              >
                <Square className="w-3 h-3 fill-current" />
                <span>{lang === 'ar' ? 'إيقاف الصوت' : 'Stop Sound'}</span>
              </button>
            </div>
          )}
          {(() => {
            const bannerSurvey = activeInAppSurveys.find(
              (s) => !completedSurveyIds.includes(s.surveyId) && !dismissedSurveyIds.includes(s.surveyId)
            );
            if (!bannerSurvey || isNotFoundRoute || isPrivacyPolicyRoute) return null;
            const surveyTitle = lang === 'ar' ? bannerSurvey.titleAr : bannerSurvey.titleEn || bannerSurvey.titleAr;
            const surveyDesc =
              (lang === 'ar' ? bannerSurvey.descriptionAr : bannerSurvey.descriptionEn || bannerSurvey.descriptionAr) ||
              (lang === 'ar'
                ? 'شاركنا رأيك الآن لمساعدتنا في تطوير تطبيق نور للقرآن الكريم.'
                : 'Share your feedback to help us improve Nour.');
            return (
              <div
                role="status"
                className="rounded-2xl border border-white/25 bg-[#276866] dark:bg-[#00504E] text-white px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-md"
              >
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <span className="w-8 h-8 rounded-full bg-white text-[#276866] flex items-center justify-center shrink-0 mt-0.5">
                    <ClipboardList className="w-4 h-4" />
                  </span>
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-xs sm:text-sm font-bold text-[#AEEEEB]">
                      {lang === 'ar' ? `استبيان جديد: ${surveyTitle}` : `New Survey: ${surveyTitle}`}
                    </p>
                    <p className="text-xs text-white/90 leading-relaxed line-clamp-2">{surveyDesc}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setModalSurvey(bannerSurvey)}
                    className="min-h-[34px] px-4 rounded-full bg-white text-[#276866] text-xs font-bold inline-flex items-center gap-1.5 hover:brightness-105"
                  >
                    <span>{lang === 'ar' ? 'المشاركة الآن' : 'Take Survey'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => markSurveyDismissed(bannerSurvey.surveyId)}
                    aria-label={lang === 'ar' ? 'إغلاق الإشعار' : 'Dismiss survey'}
                    className="w-8 h-8 rounded-full flex items-center justify-center text-white/80 hover:bg-white/15"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })()}

          <PrayerNotificationBoard
            lang={lang}
            visible={showPrayerBoard && !isNotFoundRoute && !isPrivacyPolicyRoute && activeTab !== 'quran'}
            onHide={() => {
              setShowPrayerBoard(false);
              setInAppPrayerBoardVisible(false);
            }}
            onOpenWorship={() => navigateToTab('worship', '/prayer-times')}
          />
          {verificationNotice && (
            <div
              role="status"
              className={`rounded-2xl border px-4 py-3 flex items-start justify-between gap-3 text-xs font-medium shadow-xs ${
                verificationNotice.type === 'error'
                  ? 'border-red-500/35 bg-red-500/10 text-red-700 dark:text-red-300'
                  : 'border-[#276866]/35 bg-[#AEEEEB]/55 dark:bg-[#00504E]/50 text-[#2E6E6C] dark:text-[#93D2CF]'
              }`}
            >
              <div className="flex items-start gap-2.5">
                {verificationNotice.type === 'info' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <MailCheck className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <span>{verificationNotice.text}</span>
              </div>
              <button
                type="button"
                onClick={() => setVerificationNotice(null)}
                aria-label={lang === 'ar' ? 'إغلاق التنبيه' : 'Dismiss'}
                className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          {!profile.isGuest && profile.emailVerified === false && activeTab !== 'quran' && (
            <div className="rounded-2xl crystal-card border border-[#DBC0C3]/50 dark:border-white/12 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="space-y-0.5">
                <p className="font-bold text-[#6C1530] dark:text-[#FFB2BF]">{copy.emailNotVerified}</p>
                <p className="text-[11px] text-[#554245] dark:text-[#DBC0C3]">
                  {lang === 'ar'
                    ? `أرسلنا رابط التفعيل باسم «نور» إلى ${profile.email || 'بريدك الإلكتروني'}. افتح الرسالة (أو مجلد Spam) ثم اضغط «تحديث التفعيل».`
                    : `We sent a Nour verification link to ${profile.email || 'your email'}. Open it (check Spam), then tap Check Verified.`}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setPendingAuthAction({ kind: 'verifyEmail', email: profile.email })}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] font-semibold flex items-center gap-1.5 hover:brightness-105"
                >
                  <MailCheck className="w-3.5 h-3.5" />
                  <span>{lang === 'ar' ? 'صفحة تأكيد البريد' : 'Verification Page'}</span>
                </button>
                <button
                  type="button"
                  disabled={checkingVerify}
                  onClick={() => void handleRefreshVerification(false)}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-full border border-[#6C1530]/25 dark:border-[#FFB2BF]/30 bg-white/80 dark:bg-white/10 text-[#6C1530] dark:text-[#FFB2BF] font-semibold flex items-center gap-1.5 hover:bg-[#F8DCDF]/50 disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${checkingVerify ? 'animate-spin' : ''}`} />
                  <span>{lang === 'ar' ? 'تحديث التفعيل' : 'Check Verified'}</span>
                </button>
                <button
                  type="button"
                  disabled={resendingVerify || verifyCooldown > 0}
                  onClick={() => void handleResendVerificationBanner()}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-full border border-[#DBC0C3]/45 dark:border-white/12 font-semibold flex items-center gap-1.5 hover:bg-[#F8DCDF]/35 disabled:opacity-60"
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
          {isPrivacyPolicyRoute ? (
            <Suspense
              fallback={
                <div className="py-20 flex items-center justify-center">
                  <Loader2 className="w-6 h-6 animate-spin text-[#6C1530] dark:text-[#FFB2BF]" />
                </div>
              }
            >
              <PrivacyPolicyView
                lang={lang}
                onNavigateHome={() => navigateToTab('home', '/')}
              />
            </Suspense>
          ) : isNotFoundRoute ? (
            <section className="crystal-card rounded-[28px] border border-white/90 dark:border-white/12 p-8 sm:p-12 text-center space-y-5 max-w-2xl mx-auto my-8">
              {!appLogoSlot.hidden && (
                <img
                  src={appLogoSlot.src || SPLASH_EMBLEM}
                  alt="شعار نور للقرآن الكريم"
                  className={`${getAppLogoSizeClass(appearance.appLogoScale, 'card')} mx-auto object-contain`}
                />
              )}
              <p className="text-4xl font-extrabold text-[#276866] dark:text-[#93D2CF]">404</p>
              <h1 className="text-2xl font-bold text-[#6C1530] dark:text-[#FFB2BF]">
                {lang === 'ar' ? 'الصفحة غير موجودة' : 'Page Not Found'}
              </h1>
              <p className="text-sm text-[#554245] dark:text-[#DBC0C3]">
                {lang === 'ar'
                  ? 'عذراً، المسار الذي طلبته غير متوفر في تطبيق نور للقرآن الكريم.'
                  : 'Sorry, the page you requested does not exist in Nour Quran Companion.'}
              </p>
              <div className="flex flex-wrap justify-center gap-2 pt-2">
                <a
                  href="/"
                  onClick={(e) => handleLinkClick(e, 'home', '/')}
                  className="px-6 py-2.5 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] text-sm font-semibold hover:brightness-105 transition-all"
                >
                  {lang === 'ar' ? 'العودة إلى الصفحة الرئيسية' : 'Back to Home'}
                </a>
                <a
                  href="/quran"
                  onClick={(e) => handleLinkClick(e, 'quran', '/quran')}
                  className="px-5 py-2.5 rounded-full border border-[#DBC0C3]/45 dark:border-white/15 text-sm font-semibold hover:bg-[#F8DCDF]/45 transition-colors"
                >
                  {lang === 'ar' ? 'القرآن الكريم' : 'Quran'}
                </a>
              </div>
            </section>
          ) : (
            <Suspense
              fallback={
                <div className="py-20 flex items-center justify-center">
                  <Loader2 className="w-6 h-6 animate-spin text-[#6C1530] dark:text-[#FFB2BF]" />
                </div>
              }
            >
              {visitedTabs.has('home') && (
                <div
                  className={activeTab === 'home' ? 'tab-panel-active' : 'hidden'}
                  aria-hidden={activeTab !== 'home'}
                >
                  <HomeView
                    lang={lang}
                    profile={profile}
                    chapters={chapters}
                    memorizationItems={memorization}
                    lastListened={lastListened}
                    isActive={activeTab === 'home'}
                    onOpenMushafPage={(p) => {
                      handleChangePage(p);
                      navigateToTab('quran', '/quran');
                    }}
                    onNavigateTab={navigateToTab}
                    onUpdateKhatma={handleUpdateKhatma}
                    onAddMemorization={handleAddMemorization}
                    onReviewMemorization={handleReviewMemorization}
                    onResumeLastListened={handleResumeLastListened}
                    onOpenReciter={(recId) => {
                      setListenSubTab('reciters');
                      setOpenReciterId(recId);
                      navigateToTab('listen', '/recitations');
                    }}
                    onOpenRadios={() => {
                      setOpenReciterId(null);
                      setListenSubTab('radios');
                      navigateToTab('listen', '/recitations');
                    }}
                    onOpenWorshipSection={(section) => {
                      if (section === 'adhkar' || section === 'ruqyah') {
                        setWorshipSectionTab('adhkar');
                        setWorshipAdhkarTab(section === 'ruqyah' ? 'ruqyah' : 'morning');
                        navigateToTab('worship', '/adhkar');
                      } else {
                        setWorshipSectionTab('prayer');
                        navigateToTab('worship', '/prayer-times');
                      }
                    }}
                    onOpenQibla={() => {
                      setWorshipSectionTab('qibla');
                      navigateToTab('worship', '/prayer-times');
                    }}
                    onOpenAiAssistant={() => {
                      setAiModalInitialTab({ tab: 'general', nonce: Date.now() });
                      setAiModalOpen(true);
                    }}
                    appDownloadConfig={appDownloadConfig}
                    downloadingApp={downloadingApp}
                    downloadAppProgress={downloadAppProgress}
                    downloadAppError={downloadAppError}
                    onDownloadApp={handleDownloadAndroidApp}
                    navIcons={navIcons}
                    customIcons={customIcons}
                    seasonalEffect={appearance.seasonalEffect}
                  />
                </div>
              )}

              {visitedTabs.has('quran') && (
                <div
                  className={activeTab === 'quran' ? 'tab-panel-active' : 'hidden'}
                  aria-hidden={activeTab !== 'quran'}
                >
                  <MushafView
                    lang={lang}
                    theme={theme}
                    chapters={chapters}
                    currentPage={profile.lastReadPage}
                    bookmarks={bookmarks}
                    activePlayingVerseKey={activeTrack?.verseKey}
                    initialTafsirMode={isTafsirRoute}
                    activeReciterId={activeReciterMeta.id}
                    activeReciterName={activeReciterMeta.name}
                    navIcons={navIcons}
                    customIcons={customIcons}
                    onToggleTheme={toggleTheme}
                    onChangePage={handleChangePage}
                    onTrackReadingAyah={handleTrackReadingAyah}
                    onSaveBookmark={handleSaveBookmark}
                    onPlayFromVerse={handlePlayFromVerse}
                    onPlaySurahFromMushaf={handlePlaySurahFromMushaf}
                    onDownloadSurahFromMushaf={handleDownloadSurahFromMushaf}
                    onRequireAuthForUsage={requireAuthForUsage}
                  />
                </div>
              )}

              {visitedTabs.has('listen') && (
                <div
                  className={activeTab === 'listen' ? 'tab-panel-active' : 'hidden'}
                  aria-hidden={activeTab !== 'listen'}
                >
                  <ListenView
                    uid={profile.uid}
                    lang={lang}
                    chapters={chapters}
                    activeTrack={activeTrack}
                    isPlaying={isPlaying}
                    favoriteRadios={favoriteRadios}
                    favoriteReciterIds={favoriteReciterIds}
                    defaultReciterId={profile.defaultReciterId}
                    lastListened={lastListened}
                    audioError={audioError}
                    initialOpenReciterId={openReciterId}
                    initialSubTab={listenSubTab}
                    isActive={activeTab === 'listen'}
                    onPlayTrack={handlePlayTrack}
                    onTogglePlayPause={handleTogglePlayPause}
                    onToggleFavoriteRadio={handleToggleFavoriteRadio}
                    onToggleFavoriteReciter={handleToggleFavoriteReciter}
                    onSelectDefaultReciter={handleSelectDefaultReciter}
                    onOpenMushafPage={(page) => {
                      handleChangePage(page);
                      navigateToTab('quran', '/quran');
                    }}
                    onResumeLastListened={handleResumeLastListened}
                    onSetPlaybackQueue={setAudioQueue}
                    onRetryAudio={() => activeTrack && void handlePlayTrack(activeTrack)}
                    onClearInitialReciter={() => setOpenReciterId(null)}
                    onClearInitialSubTab={() => setListenSubTab(null)}
                    onRequireAuthForUsage={requireAuthForUsage}
                  />
                </div>
              )}

              {visitedTabs.has('library') && (
                <div
                  className={activeTab === 'library' ? 'tab-panel-active' : 'hidden'}
                  aria-hidden={activeTab !== 'library'}
                >
                  <LibraryView
                    lang={lang}
                    chapters={chapters}
                    activeTrack={activeTrack}
                    isPlaying={isPlaying}
                    lastListened={lastListened}
                    bookmarks={bookmarks}
                    memorizationItems={memorization}
                    favoriteRadios={favoriteRadios}
                    favoriteReciterIds={favoriteReciterIds}
                    navIcons={navIcons}
                    customIcons={customIcons}
                    onPlayTrack={handlePlayTrack}
                    onTogglePlayPause={handleTogglePlayPause}
                    onOpenMushafPage={(page) => {
                      handleChangePage(page);
                      navigateToTab('quran', '/quran');
                    }}
                    onNavigateTab={navigateToTab}
                    onOpenWorshipSection={(section) => {
                      setWorshipSectionTab(section);
                      navigateToTab('worship', section === 'adhkar' ? '/adhkar' : '/prayer-times');
                    }}
                    onRemoveBookmark={handleRemoveBookmark}
                    onToggleFavoriteRadio={handleToggleFavoriteRadio}
                    onToggleFavoriteReciter={handleToggleFavoriteReciter}
                    onOpenReciter={(recId) => {
                      setOpenReciterId(recId);
                      navigateToTab('listen', '/recitations');
                    }}
                    onRequireAuthForUsage={requireAuthForUsage}
                  />
                </div>
              )}

              {visitedTabs.has('worship') && (
                <div
                  className={activeTab === 'worship' ? 'tab-panel-active' : 'hidden'}
                  aria-hidden={activeTab !== 'worship'}
                >
                  <WorshipView
                    uid={profile.uid}
                    lang={lang}
                    initialSection={worshipSectionTab}
                    onClearInitialSection={() => setWorshipSectionTab(null)}
                    initialAdhkarTab={worshipAdhkarTab}
                    onClearInitialAdhkarTab={() => setWorshipAdhkarTab(null)}
                    isActive={activeTab === 'worship'}
                    onOpenSurahAyah={(surahNum, ayahNum) => {
                      const fallbackPage = chapters.find((c) => c.id === surahNum)?.pages?.[0] || 1;
                      fetchVersePageNumber(`${surahNum}:${ayahNum}`)
                        .then((resolvedPage) => {
                          handleChangePage(resolvedPage || fallbackPage, surahNum, ayahNum);
                          navigateToTab('quran', '/quran');
                        })
                        .catch(() => {
                          handleChangePage(fallbackPage, surahNum, ayahNum);
                          navigateToTab('quran', '/quran');
                        });
                    }}
                    navIcons={navIcons}
                    customIcons={customIcons}
                  />
                </div>
              )}

              {visitedTabs.has('profile') && (
                <div
                  className={activeTab === 'profile' ? 'tab-panel-active' : 'hidden'}
                  aria-hidden={activeTab !== 'profile'}
                >
                  <ProfileView
                    lang={lang}
                    theme={theme}
                    profile={profile}
                    chapters={chapters}
                    bookmarks={bookmarks}
                    flipToSilenceOn={flipToSilenceOn}
                    navIcons={navIcons}
                    customIcons={customIcons}
                    onToggleLang={toggleLanguage}
                    onToggleTheme={toggleTheme}
                    onToggleFlipToSilence={handleToggleFlipToSilence}
                    onUpdateDisplayName={handleUpdateDisplayName}
                    onUpdateKhatma={handleUpdateKhatma}
                    onSelectDefaultReciter={handleSelectDefaultReciter}
                    onOpenBookmarkPage={(page) => {
                      handleChangePage(page);
                      navigateToTab('quran', '/quran');
                    }}
                    onRemoveBookmark={handleRemoveBookmark}
                    onRefreshVerification={handleRefreshVerification}
                    onPlayTrack={handlePlayTrack}
                    onOpenLibrary={() => navigateToTab('library', '/library')}
                    onSyncCloudNow={handleSyncCloudNow}
                    appDownloadConfig={appDownloadConfig}
                    downloadingApp={downloadingApp}
                    downloadAppProgress={downloadAppProgress}
                    downloadAppError={downloadAppError}
                    onDownloadApp={handleDownloadAndroidApp}
                    onOpenAuthActionPage={(action) => setPendingAuthAction(action)}
                    onOpenSupportAssistant={() => {
                      setAiModalInitialTab({ tab: 'support', nonce: Date.now() });
                      setAiModalOpen(true);
                    }}
                    officialPlatforms={officialPlatforms}
                    onOpenAdmin={
                      isAdminUser
                        ? () => {
                            if (typeof window !== 'undefined') {
                              window.history.pushState(null, '', '/admin');
                            }
                            setAdminInitialTab('analytics');
                            setIsAdminRoute(true);
                            setIsPrivacyPolicyRoute(false);
                            setIsNotFoundRoute(false);
                            setStage('app');
                            applyRouteDocumentMeta('/admin', true, false);
                          }
                        : undefined
                    }
                    onOpenAdminPlatforms={
                      isAdminUser
                        ? () => {
                            if (typeof window !== 'undefined') {
                              window.history.pushState(null, '', '/admin');
                            }
                            setAdminInitialTab('officialPlatforms');
                            setIsAdminRoute(true);
                            setIsPrivacyPolicyRoute(false);
                            setIsNotFoundRoute(false);
                            setStage('app');
                            applyRouteDocumentMeta('/admin', true, false);
                          }
                        : undefined
                    }
                    onLogout={handleLogout}
                    onDeleteAccount={handleDeleteAccount}
                  />
                </div>
              )}
            </Suspense>
          )}

          {/* Semantic Desktop Navigation Footer (hidden on mobile to keep views uncluttered) */}
          <footer className="hidden lg:flex crystal-card rounded-2xl border border-white/90 dark:border-white/12 px-5 py-4 mt-6 flex-wrap items-center justify-between gap-3 text-xs text-[#554245] dark:text-[#DBC0C3]">
            <div className="space-y-0.5">
              <p className="font-semibold text-[#6C1530] dark:text-[#FFB2BF]">
                {lang === 'ar'
                  ? 'نور — رفيق القرآن الكريم ومصحف المدينة والتفسير والتلاوات والأذكار ومواقيت الصلاة'
                  : 'Nour — Quran Companion, Madina Mushaf, Tafsir, Recitations, Adhkar & Prayer Times'}
              </p>
              <p className="text-[11px] opacity-85" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
                {lang === 'ar' ? 'المطور الرسمي: ' : 'Developer: '}
                <bdi dir="ltr">yuseef.tel · com.yuseeftel.nourquran · ywsfkrt300@gmail.com</bdi>
              </p>
            </div>
            <nav aria-label={lang === 'ar' ? 'روابط سريعة' : 'Quick Links'} className="flex flex-wrap items-center gap-3">
              <a href="/" onClick={(e) => handleLinkClick(e, 'home', '/')} className="hover:text-[#6C1530] dark:hover:text-[#FFB2BF]">
                {lang === 'ar' ? 'الرئيسية' : 'Home'}
              </a>
              <a href="/quran" onClick={(e) => handleLinkClick(e, 'quran', '/quran')} className="hover:text-[#6C1530] dark:hover:text-[#FFB2BF]">
                {lang === 'ar' ? 'القرآن الكريم' : 'Quran'}
              </a>
              <a href="/tafsir" onClick={(e) => handleLinkClick(e, 'quran', '/tafsir')} className="hover:text-[#6C1530] dark:hover:text-[#FFB2BF]">
                {lang === 'ar' ? 'التفسير' : 'Tafsir'}
              </a>
              <a href="/recitations" onClick={(e) => handleLinkClick(e, 'listen', '/recitations')} className="hover:text-[#6C1530] dark:hover:text-[#FFB2BF]">
                {lang === 'ar' ? 'التلاوات' : 'Recitations'}
              </a>
              <a href="/library" onClick={(e) => handleLinkClick(e, 'library', '/library')} className="hover:text-[#6C1530] dark:hover:text-[#FFB2BF]">
                {copy.navLibrary}
              </a>
              <a href="/adhkar" onClick={(e) => handleLinkClick(e, 'worship', '/adhkar')} className="hover:text-[#6C1530] dark:hover:text-[#FFB2BF]">
                {lang === 'ar' ? 'الأذكار' : 'Adhkar'}
              </a>
              <a href="/prayer-times" onClick={(e) => handleLinkClick(e, 'worship', '/prayer-times')} className="hover:text-[#6C1530] dark:hover:text-[#FFB2BF]">
                {lang === 'ar' ? 'مواقيت الصلاة' : 'Prayer Times'}
              </a>
              <a
                href="/privacy-policy"
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                  e.preventDefault();
                  setIsPrivacyPolicyRoute(true);
                  setIsNotFoundRoute(false);
                  setIsAdminRoute(false);
                  if (typeof window !== 'undefined') {
                    window.history.pushState(null, '', '/privacy-policy');
                    applyRouteDocumentMeta('/privacy-policy', false, false);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }
                }}
                className="hover:text-[#6C1530] dark:hover:text-[#FFB2BF]"
              >
                {lang === 'ar' ? 'سياسة الخصوصية' : 'Privacy Policy'}
              </a>
            </nav>
          </footer>
        </div>
      </main>

      {/* Persistent Audio Player */}
      {activeTrack && (
        <div className="fixed bottom-[96px] lg:bottom-4 start-2.5 end-2.5 sm:start-3 sm:end-3 lg:start-72 xl:start-80 lg:end-8 z-40 pb-safe">
          <AudioPlayerBar
            lang={lang}
            track={activeTrack}
            chapters={chapters}
            bookmarks={bookmarks}
            isPlaying={isPlaying}
            isBuffering={isBuffering}
            audioError={audioError}
            duration={duration}
            speed={speed}
            repeat={repeat}
            sleepMinutes={sleepMinutes}
            volume={volume}
            isMuted={isMuted}
            queue={audioQueue}
            onSelectQueueTrack={(trackItem) => void handlePlayTrack(trackItem)}
            onRetryAudio={() => activeTrack && void handlePlayTrack(activeTrack)}
            onToggleBookmarkVerse={(verse) => {
              const exists = bookmarks.some((b) => b.verseKey === verse.verse_key);
              if (exists) {
                handleRemoveBookmark(verse.verse_key);
              } else {
                handleSaveBookmark(verse, 'gold', '');
              }
            }}
            onPlayVerse={handlePlayFromVerse}
            onSwitchReciter={(reciter) => {
              const surahId = activeTrack.surahNumber || 1;
              const moshaf = reciter.moshaf[0];
              if (!moshaf) return;
              const ch = chapters.find((c) => c.id === surahId);
              void handlePlayTrack({
                id: `${reciter.id}_${surahId}`,
                type: 'surah',
                title: ch
                  ? lang === 'ar'
                    ? `سورة ${ch.name_arabic}`
                    : `Surah ${ch.name_simple}`
                  : `Surah ${surahId}`,
                subtitle: reciter.name,
                url: buildSurahAudioUrl(moshaf, surahId),
                surahNumber: surahId,
                reciterId: reciter.id,
                reciterName: reciter.name,
                moshafServer: moshaf.server,
              });
            }}
            canSkipPrev={
              activeTrack.type === 'ayah' ||
              (activeTrack.type === 'surah' && Boolean(activeTrack.moshafServer) && (activeTrack.surahNumber || 1) > 1)
            }
            canSkipNext={
              activeTrack.type === 'ayah' ||
              (activeTrack.type === 'surah' && Boolean(activeTrack.moshafServer) && (activeTrack.surahNumber || 114) < 114)
            }
            onTogglePlay={handleTogglePlayPause}
            onSeek={handleSeekAudio}
            onSkipPrev={() => {
              if (activeTrack.type === 'ayah' && activeTrack.verseKey) {
                const recOverride =
                  (activeTrack.qdcReciterId || activeTrack.reciterId) && (activeTrack.reciterName || activeTrack.subtitle)
                    ? {
                        mp3QuranId: activeTrack.reciterId,
                        qdcId: activeTrack.qdcReciterId ?? activeTrack.reciterId ?? 7,
                        name: activeTrack.reciterName || activeTrack.subtitle,
                      }
                    : undefined;
                void playAdjacentAyah(activeTrack.verseKey, -1, recOverride);
              } else {
                const qIdx = audioQueue.findIndex((item) => item.url === activeTrack.url);
                if (qIdx > 0) {
                  void handlePlayTrack(audioQueue[qIdx - 1]);
                  return;
                }
                const prev = getNextSurahTrack(activeTrack, -1);
                if (prev) void handlePlayTrack(prev);
              }
            }}
            onSkipNext={() => {
              if (activeTrack.type === 'ayah' && activeTrack.verseKey) {
                const recOverride =
                  (activeTrack.qdcReciterId || activeTrack.reciterId) && (activeTrack.reciterName || activeTrack.subtitle)
                    ? {
                        mp3QuranId: activeTrack.reciterId,
                        qdcId: activeTrack.qdcReciterId ?? activeTrack.reciterId ?? 7,
                        name: activeTrack.reciterName || activeTrack.subtitle,
                      }
                    : undefined;
                void playAdjacentAyah(activeTrack.verseKey, 1, recOverride);
              } else {
                const qIdx = audioQueue.findIndex((item) => item.url === activeTrack.url);
                if (qIdx >= 0 && qIdx + 1 < audioQueue.length) {
                  void handlePlayTrack(audioQueue[qIdx + 1]);
                  return;
                }
                const next = getNextSurahTrack(activeTrack, 1);
                if (next) void handlePlayTrack(next);
              }
            }}
            onCycleSpeed={() => {
              const speeds = [0.75, 1, 1.25, 1.5, 2];
              const next = speeds[(speeds.indexOf(speed) + 1) % speeds.length];
              setSpeed(next);
              if (audioRef.current) audioRef.current.playbackRate = next;
            }}
            onToggleRepeat={() => {
              const next = !repeat;
              setRepeat(next);
              if (audioRef.current) audioRef.current.loop = next;
            }}
            onCycleSleep={() => {
              const options = [null, 15, 30, 60];
              const next = options[(options.indexOf(sleepMinutes) + 1) % options.length];
              setSleepMinutes(next);
            }}
            onToggleMute={() => setIsMuted((prev) => !prev)}
            onVolumeChange={(vol) => {
              setVolume(vol);
              if (vol > 0 && isMuted) setIsMuted(false);
            }}
            onClose={() => {
              playTokenRef.current++;
              void safePauseAudio();
              setIsPlaying(false);
              setIsBuffering(false);
              setAudioError(null);
              setActiveTrack(null);
            }}
          />
        </div>
      )}

      {/* Mobile & Tablet 5-Tab Crystal Pill Nav + Floating Nour Assistant Orb */}
      <div className="lg:hidden fixed bottom-2.5 inset-x-2.5 sm:inset-x-4 z-40 pb-safe flex items-center gap-2 sm:gap-2.5">
        <div className="relative flex-1 min-w-0">
          <SeasonalDockTrim effect={appearance.seasonalEffect} />
          <nav
            aria-label={lang === 'ar' ? 'التنقل الرئيسي' : 'Mobile Navigation'}
            className="w-full px-1.5 py-1.5 rounded-full bg-white/95 dark:bg-[#1C1B1C]/95 backdrop-blur-2xl border border-white dark:border-white/12 shadow-[0_20px_50px_-10px_rgba(108,21,48,0.22)] dark:shadow-[0_20px_50px_-10px_rgba(0,0,0,0.72)] grid grid-cols-5 items-center gap-0.5"
          >
            {mobileNavItems.map((item) => {
              const active = !isNotFoundRoute && !isPrivacyPolicyRoute && activeTab === item.id;
              const sharedClass = `min-h-[48px] flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-full text-[11px] font-medium active:scale-95 transition-all duration-150 ${
                active
                  ? 'bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] shadow-[0_8px_20px_-4px_rgba(108,21,48,0.35)] font-bold'
                  : 'text-[#554245] dark:text-[#DBC0C3] hover:text-[#1C1B1C] dark:hover:text-[#E6E1E2] hover:bg-[#F7F2F3]/70 dark:hover:bg-white/10'
              }`;

              const inner = (
                <>
                  {!item.slot.hidden && (
                    <CrystalSlotIcon iconKey={item.id} filled={active} className="text-[20px]" />
                  )}
                  <span className="truncate max-w-full leading-tight">{item.label}</span>
                </>
              );

              if (item.href) {
                return (
                  <a
                    key={item.id}
                    href={item.href}
                    onClick={(e) => handleLinkClick(e, item.id, item.href)}
                    className={sharedClass}
                    aria-current={active ? 'page' : undefined}
                  >
                    {inner}
                  </a>
                );
              }

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateToTab(item.id)}
                  className={sharedClass}
                  aria-current={active ? 'page' : undefined}
                >
                  {inner}
                </button>
              );
            })}
          </nav>
        </div>

        <button
          type="button"
          onClick={() => {
            setAiModalInitialTab({ tab: 'general', nonce: Date.now() });
            setAiModalOpen(true);
          }}
          aria-label={lang === 'ar' ? 'رفيق نور الذكي' : 'Nour Smart Assistant'}
          title={lang === 'ar' ? 'رفيق نور الذكي' : 'Nour Smart Assistant'}
          className="relative w-14 h-14 rounded-full bg-white/95 dark:bg-[#1C1B1C]/95 backdrop-blur-2xl border-2 border-[#6C1530]/25 dark:border-[#FFB2BF]/30 shadow-[0_16px_36px_-6px_rgba(108,21,48,0.32)] dark:shadow-[0_16px_36px_-6px_rgba(0,0,0,0.68)] inline-flex items-center justify-center shrink-0 hover:scale-105 active:scale-95 transition-transform duration-150 focus:outline-none"
        >
          <SeasonalCompanionCrown effect={appearance.seasonalEffect} />
          {!assistantSlot.hidden && assistantSlot.src ? (
            <img
              src={assistantSlot.src}
              alt={lang === 'ar' ? 'رفيق نور' : 'Nour Assistant'}
              referrerPolicy="no-referrer"
              className="w-11 h-11 rounded-full object-cover"
            />
          ) : (
            <span className="w-11 h-11 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] flex items-center justify-center">
              <CrystalSlotIcon iconKey="assistant" filled className="text-[20px]" />
            </span>
          )}
        </button>
      </div>

      <OfflineIndicator lang={lang} hasAudioBar={!!activeTrack} />
      {aiModalMounted && (
        <Suspense fallback={null}>
          <NourAiAssistantModal
            open={aiModalOpen}
            lang={lang}
            isGuest={Boolean(profile.isGuest) || profile.uid === 'guest'}
            userUid={profile.uid}
            userName={profile.displayName}
            emailVerified={profile.emailVerified}
            aiConfig={aiConfig}
            navIcons={navIcons}
            customIcons={customIcons}
            initialTab={aiModalInitialTab?.tab}
            initialTabNonce={aiModalInitialTab?.nonce}
            onClose={() => setAiModalOpen(false)}
            onOpenAuth={(mode) => {
              setAiModalOpen(false);
              setAuthInitialMode(mode);
              setStage('auth');
            }}
            onNavigateRoute={navigateInternalRoute}
          />
        </Suspense>
      )}

      {modalSurvey && (
        <Suspense fallback={null}>
          <SurveyResponderModal
            lang={lang}
            survey={modalSurvey}
            mode="app"
            defaultUserName={profile.isGuest ? '' : profile.displayName}
            onSubmitted={(srvId) => {
              markSurveyCompleted(srvId);
            }}
            onClose={() => setModalSurvey(null)}
          />
        </Suspense>
      )}

      {deleteModalOpen && (() => {
        const authMethods = getCurrentUserAuthMethods();
        return (
          <Suspense fallback={null}>
            <DeleteAccountModal
              open={deleteModalOpen}
              lang={lang}
              userEmail={authMethods.email || profile.email}
              hasPasswordProvider={authMethods.hasPassword}
              hasGoogleProvider={authMethods.hasGoogle}
              requiresReauth={deleteModalRequiresReauth}
              busy={deleteModalBusy}
              errorMsg={deleteModalError}
              infoMsg={deleteModalInfo}
              onConfirmDirectDelete={handleConfirmDirectDelete}
              onReauthPasswordAndDelete={handleReauthPasswordAndDelete}
              onReauthGoogleAndDelete={handleReauthGoogleAndDelete}
              onClose={() => {
                if (!deleteModalBusy) {
                  setDeleteModalOpen(false);
                  setDeleteModalError(null);
                  setDeleteModalInfo(null);
                }
              }}
            />
          </Suspense>
        );
      })()}

      {notificationsCenterOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="nour-notifications-inbox-title"
          className="fixed inset-0 z-[75] bg-black/45 dark:bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => setNotificationsCenterOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-t-[2rem] sm:rounded-3xl crystal-card border-t sm:border border-white/90 dark:border-white/12 p-5 pb-7 sm:pb-6 space-y-4 shadow-2xl max-h-[88dvh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-1.5 rounded-full bg-[#DBC0C3]/75 dark:bg-white/20 mx-auto sm:hidden shrink-0" />

            <div className="flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-10 h-10 rounded-2xl bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] flex items-center justify-center shrink-0">
                  <Bell className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <h2
                    id="nour-notifications-inbox-title"
                    className="text-base font-bold text-[#6C1530] dark:text-[#FFB2BF] truncate"
                  >
                    {lang === 'ar' ? 'مركز إشعارات نور' : 'Nour Notifications'}
                  </h2>
                  <p className="text-[11px] text-[#554245] dark:text-[#DBC0C3] truncate">
                    {unreadNotificationsCount > 0
                      ? lang === 'ar'
                        ? `لديك ${unreadNotificationsCount} إشعار غير مقروء`
                        : `${unreadNotificationsCount} unread notice(s)`
                      : lang === 'ar'
                      ? 'جميع الإشعارات والتنبيهات الحديثة'
                      : 'Latest notices and alerts'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {unreadNotificationsCount > 0 && (
                  <button
                    type="button"
                    onClick={markAllNotificationsRead}
                    className="min-h-[36px] px-3 rounded-full border border-[#6C1530]/25 dark:border-[#FFB2BF]/30 text-[11px] font-bold text-[#6C1530] dark:text-[#FFB2BF] inline-flex items-center gap-1 hover:bg-[#F8DCDF]/50"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    <span>{lang === 'ar' ? 'قراءة الكل' : 'Mark Read'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setNotificationsCenterOpen(false)}
                  aria-label={lang === 'ar' ? 'إغلاق' : 'Close'}
                  className="w-9 h-9 rounded-full bg-[#F7F2F3] dark:bg-white/10 border border-[#DBC0C3]/40 dark:border-white/10 flex items-center justify-center hover:bg-[#F8DCDF]/60"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Quick Prayer Board Switch inside Notification Center */}
            <div className="rounded-2xl border border-[#276866]/25 bg-[#AEEEEB]/30 dark:bg-[#00504E]/35 p-3 flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#276866] dark:text-[#93D2CF]">
                  {lang === 'ar' ? 'لوحة مواقيت الصلاة السريعة' : 'Quick Prayer Notification Board'}
                </p>
                <p className="text-[11px] text-[#554245] dark:text-[#DBC0C3] truncate">
                  {lang === 'ar' ? 'عرض شريط الصلاة المباشر أعلى التطبيق' : 'Show live prayer bar in app'}
                </p>
              </div>
              <button
                type="button"
                onClick={togglePrayerBoard}
                className={`min-h-[36px] px-3.5 rounded-full text-xs font-bold transition-colors shrink-0 ${
                  showPrayerBoard
                    ? 'bg-[#276866] dark:bg-[#93D2CF] text-white dark:text-[#003736]'
                    : 'bg-white dark:bg-[#1C1B1C] border border-[#276866]/30 text-[#276866] dark:text-[#93D2CF]'
                }`}
              >
                {showPrayerBoard ? (lang === 'ar' ? 'مفعّلة ✓' : 'Shown ✓') : lang === 'ar' ? 'إظهار' : 'Show'}
              </button>
            </div>

            {/* Admin Broadcast Notifications Feed */}
            <div className="flex-1 overflow-y-auto space-y-2.5 pe-1">
              {activeAppNotifications.length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <Megaphone className="w-8 h-8 mx-auto text-[#554245]/45 dark:text-[#DBC0C3]/45" />
                  <p className="text-xs font-semibold text-[#554245] dark:text-[#DBC0C3]">
                    {lang === 'ar' ? 'لا توجد إشعارات جديدة حالياً.' : 'No active notifications right now.'}
                  </p>
                </div>
              ) : (
                activeAppNotifications.map((notif) => {
                  const isRead = readNotificationIds.includes(notif.notificationId);
                  const title = lang === 'ar' ? notif.titleAr : notif.titleEn || notif.titleAr;
                  const body = lang === 'ar' ? notif.bodyAr : notif.bodyEn || notif.bodyAr;
                  const catLabels: Record<AppNotificationCategory, { ar: string; en: string }> = {
                    announcement: { ar: 'إعلان', en: 'Announcement' },
                    update: { ar: 'تحديث', en: 'Update' },
                    reminder: { ar: 'تذكير', en: 'Reminder' },
                    maintenance: { ar: 'تنبيه', en: 'Notice' },
                  };
                  const dateLabel = new Date(notif.createdAt).toLocaleDateString(
                    lang === 'ar' ? 'ar-SA' : 'en-US',
                    { month: 'short', day: 'numeric' }
                  );

                  return (
                    <article
                      key={notif.notificationId}
                      className={`rounded-2xl border p-3.5 space-y-2 transition-colors ${
                        isRead
                          ? 'border-[#DBC0C3]/40 dark:border-white/10 bg-[#F7F2F3]/65 dark:bg-white/5 opacity-85'
                          : 'border-[#6C1530]/30 dark:border-[#FFB2BF]/35 bg-white dark:bg-[#201F20] shadow-xs'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {!isRead && (
                            <span
                              className="w-2 h-2 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] shrink-0"
                              aria-hidden="true"
                            />
                          )}
                          <span className="px-2 py-0.5 rounded-full bg-[#F8DCDF]/80 dark:bg-[#8A2D46]/40 text-[#6C1530] dark:text-[#FFB2BF] text-[10px] font-bold shrink-0">
                            {catLabels[notif.category][lang]}
                          </span>
                          <span className="text-[11px] text-[#554245] dark:text-[#DBC0C3] tabular-nums">
                            {dateLabel}
                          </span>
                        </div>
                        {!isRead && (
                          <button
                            type="button"
                            onClick={() => markNotificationRead(notif.notificationId)}
                            className="text-[11px] font-bold text-[#276866] dark:text-[#93D2CF] hover:underline"
                          >
                            {lang === 'ar' ? 'تحديد كمقروء' : 'Mark read'}
                          </button>
                        )}
                      </div>

                      <h3 className="text-xs sm:text-sm font-bold text-[#1C1B1C] dark:text-[#E6E1E2] leading-snug">
                        {title}
                      </h3>
                      <p className="text-xs text-[#554245] dark:text-[#DBC0C3] leading-relaxed whitespace-pre-line">
                        {body}
                      </p>

                      {(notif.targetRoute || notif.actionUrl) && (
                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={() => openNotificationTarget(notif)}
                            className="min-h-[34px] px-3.5 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] text-[11px] font-bold inline-flex items-center gap-1.5 hover:brightness-105"
                          >
                            <span>{lang === 'ar' ? 'الانتقال للتفاصيل' : 'Open Action'}</span>
                            {notif.actionUrl && <ExternalLink className="w-3 h-3" />}
                          </button>
                        </div>
                      )}
                    </article>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {authPrompt && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="nour-auth-usage-gate-title"
          className="fixed inset-0 z-[85] bg-black/50 dark:bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => setAuthPrompt(null)}
        >
          <div
            className="w-full max-w-md rounded-t-[2rem] sm:rounded-3xl crystal-card border-t sm:border border-white/95 dark:border-white/12 p-6 pb-8 sm:pb-6 space-y-5 shadow-[0_24px_60px_-14px_rgba(108,21,48,0.28)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-1.5 rounded-full bg-[#DBC0C3]/75 dark:bg-white/20 mx-auto sm:hidden" />

            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-11 h-11 rounded-2xl bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] flex items-center justify-center shrink-0 shadow-sm">
                  <ShieldCheck className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <h2
                    id="nour-auth-usage-gate-title"
                    className="text-base sm:text-lg font-bold text-[#6C1530] dark:text-[#FFB2BF]"
                  >
                    {lang === 'ar' ? authPrompt.titleAr : authPrompt.titleEn}
                  </h2>
                  <p className="text-[11px] font-semibold text-[#276866] dark:text-[#93D2CF]">
                    {lang === 'ar' ? 'القراءة متاحة بدون حساب' : 'Free reading without an account'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAuthPrompt(null)}
                aria-label={lang === 'ar' ? 'إغلاق' : 'Close'}
                className="w-9 h-9 rounded-full bg-[#F7F2F3] dark:bg-white/10 border border-[#DBC0C3]/40 dark:border-white/10 flex items-center justify-center shrink-0 hover:bg-[#F8DCDF]/60"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs sm:text-sm text-[#554245] dark:text-[#DBC0C3] leading-relaxed">
              {lang === 'ar' ? authPrompt.descAr : authPrompt.descEn}
            </p>

            <div className="flex flex-col gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  setAuthPrompt(null);
                  setAuthInitialMode('login');
                  setStage('auth');
                }}
                className="w-full min-h-[46px] px-5 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] text-sm font-bold flex items-center justify-center gap-2 shadow-[0_12px_28px_-6px_rgba(108,21,48,0.35)] hover:opacity-95 transition-opacity"
              >
                <LogIn className="w-4 h-4 shrink-0" />
                <span>{lang === 'ar' ? 'تسجيل الدخول / حساب Google' : 'Sign In / Google Account'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setAuthPrompt(null);
                  setAuthInitialMode('signup');
                  setStage('auth');
                }}
                className="w-full min-h-[44px] px-5 rounded-full bg-[#276866] dark:bg-[#93D2CF] text-white dark:text-[#003736] text-xs sm:text-sm font-bold flex items-center justify-center gap-2 hover:brightness-105 transition-all"
              >
                <span>{lang === 'ar' ? 'إنشاء حساب جديد مجاناً' : 'Create Free Account'}</span>
              </button>

              <button
                type="button"
                onClick={() => setAuthPrompt(null)}
                className="w-full min-h-[40px] px-4 rounded-full border border-[#DBC0C3]/55 dark:border-white/15 text-xs font-semibold text-[#554245] dark:text-[#DBC0C3] hover:bg-[#F7F2F3] dark:hover:bg-white/8 transition-colors"
              >
                {lang === 'ar' ? 'متابعة القراءة فقط بدون حساب' : 'Continue Reading Only'}
              </button>
            </div>
          </div>
        </div>
      )}

      {shareToastUrl && (
        <div
          role="status"
          className="fixed bottom-24 lg:bottom-6 start-1/2 -translate-x-1/2 z-[70] px-4 py-2.5 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] border border-white/25 shadow-xl text-xs font-bold flex items-center gap-2 whitespace-nowrap"
        >
          <CheckCircle2 className="w-4 h-4 text-[#AEEEEB] dark:text-[#276866] shrink-0" />
          <span>
            {lang === 'ar'
              ? 'تم نسخ رابط تحميل التطبيق للمشاركة'
              : 'App download link copied to share'}
          </span>
        </div>
      )}
    </div>
    </>
  );
}

export default function App() {
  const isMobileAuthBridge =
    typeof window !== 'undefined' &&
    !Capacitor.isNativePlatform() &&
    new URLSearchParams(window.location.search).get('nourMobileAuth') === '1';

  if (isMobileAuthBridge) {
    return (
      <ErrorBoundary>
        <Suspense
          fallback={
            <div className="min-h-dvh flex items-center justify-center bg-[#FDF8F9] dark:bg-[#141314]">
              <Loader2 className="w-7 h-7 animate-spin text-[#6C1530] dark:text-[#FFB2BF]" />
            </div>
          }
        >
          <MobileGoogleAuthBridge />
        </Suspense>
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <NourRoot />
    </ErrorBoundary>
  );
}
