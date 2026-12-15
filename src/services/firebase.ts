import { initializeApp } from 'firebase/app';
import { Capacitor } from '@capacitor/core';
import {
  getAuth,
  browserLocalPersistence,
  setPersistence,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  signInWithCredential,
  getRedirectResult,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  reauthenticateWithRedirect,
  updateProfile,
  sendEmailVerification,
  sendPasswordResetEmail,
  applyActionCode,
  verifyPasswordResetCode,
  confirmPasswordReset,
  signOut,
  deleteUser,
  onAuthStateChanged,
  type ActionCodeSettings,
  type UserCredential,
  User,
} from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
  type FirestoreSettings,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  getDocs,
  serverTimestamp,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  AdminPermissionMap,
  AdminPermissionScope,
  AdminRolePreset,
  AdminRoleRecord,
  AiConfig,
  AiFontFamily,
  AiFontScale,
  AppAppearance,
  AppDownloadConfig,
  AppDownloadSourceType,
  AppLogoScale,
  SeasonalEffectType,
  AppNotificationCategory,
  AppNotificationRecord,
  AppNotificationStatus,
  AppNotificationTargetRoute,
  AppReleaseChannel,
  AppReleaseRecord,
  AppReleaseRolloutMode,
  AppReleaseSourceType,
  AppReleaseStatus,
  BuiltinAppIconKey,
  CustomIconRecord,
  NavIconsConfig,
  AppUpdateConfig,
  FavoriteRadio,
  Language,
  MemorizationItem,
  OfficialPlatformsConfig,
  PrayerAudioSlotKey,
  PrayerReminderSlotKey,
  PrayerRemindersMap,
  PrayerRemoteConfig,
  PrayerSlotReminderConfig,
  RegisteredUserSummary,
  RemotePrayerSoundMode,
  SupportMessage,
  SupportTicket,
  SupportTicketCategory,
  SupportTicketStatus,
  SurveyAnswerItem,
  SurveyQuestion,
  SurveyQuestionType,
  SurveyRecord,
  SurveyResponseRecord,
  SurveyStatus,
  UserProfile,
  VerseBookmark,
  VisitRecord,
} from '../types/nour';
import { CURRENT_APP_VERSION, CURRENT_BUILD_NUMBER } from '../config/appVersion';
import { openExternalBrowserUrl } from './nourNativeBridge';

const app = initializeApp(firebaseConfig);

function createFirestoreDb() {
  const settings: FirestoreSettings =
    typeof window !== 'undefined'
      ? {
          localCache: memoryLocalCache(),
          experimentalAutoDetectLongPolling: true,
        }
      : {
          localCache: memoryLocalCache(),
        };

  try {
    return initializeFirestore(app, settings, firebaseConfig.firestoreDatabaseId);
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db = createFirestoreDb();
export const auth = getAuth(app);
auth.languageCode = 'ar';
setPersistence(auth, browserLocalPersistence).catch(() => {});
export const googleProvider = new GoogleAuthProvider();
googleProvider.addScope('email');
googleProvider.addScope('profile');
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const APP_EMAIL_BRAND_AR = 'نور — رفيق القرآن الكريم';
export const APP_EMAIL_BRAND_EN = 'Nour — Quran Companion';
export const AUTH_VERIFICATION_STATUS_EVENT = 'nour:auth-verification-status';

const PRODUCTION_SITE_ORIGIN = 'https://nouralqran.vercel.app';
export const NATIVE_MOBILE_AUTH_BRIDGE_URL = `${PRODUCTION_SITE_ORIGIN}/?nourMobileAuth=1`;

let pendingSignUpPromise: Promise<void> | null = null;

export async function waitForPendingSignUp(): Promise<void> {
  if (pendingSignUpPromise) {
    try {
      await pendingSignUpPromise;
    } catch {
      // Ignore errors here; handled by caller
    }
  }
}

function buildActionCodeSettings(
  lang: Language,
  originOverride?: string,
  handleCodeInApp = true
): ActionCodeSettings {
  const isLocalOrNative =
    Capacitor.isNativePlatform() ||
    (typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'));
  const origin =
    originOverride ||
    (!isLocalOrNative && typeof window !== 'undefined' && window.location.origin
      ? window.location.origin
      : PRODUCTION_SITE_ORIGIN);
  return {
    url: `${origin}/auth/action?lang=${lang}`,
    handleCodeInApp,
  };
}

async function runEmailActionWithBranding(
  lang: Language,
  sender: (settings?: ActionCodeSettings) => Promise<void>
): Promise<void> {
  auth.languageCode = lang === 'en' ? 'en' : 'ar';
  const isUriRejection = (err: unknown) => {
    const code = (err as { code?: string })?.code || '';
    const msg = err instanceof Error ? err.message : String(err);
    return (
      code === 'auth/unauthorized-continue-uri' ||
      code === 'auth/invalid-continue-uri' ||
      code === 'auth/missing-continue-uri' ||
      msg.includes('unauthorized-continue-uri') ||
      msg.includes('invalid-continue-uri')
    );
  };

  try {
    await sender(buildActionCodeSettings(lang, undefined, true));
  } catch (err) {
    if (isUriRejection(err)) {
      try {
        await sender(buildActionCodeSettings(lang, PRODUCTION_SITE_ORIGIN, true));
        return;
      } catch (prodInAppErr) {
        if (isUriRejection(prodInAppErr)) {
          try {
            await sender(buildActionCodeSettings(lang, PRODUCTION_SITE_ORIGIN, false));
            return;
          } catch (prodFallbackErr) {
            if (isUriRejection(prodFallbackErr)) {
              await sender(undefined);
              return;
            }
            throw prodFallbackErr;
          }
        }
        throw prodInAppErr;
      }
    }
    throw err;
  }
}

export function waitForAuthReady(): Promise<void> {
  return auth.authStateReady();
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function formatFirestoreUiError(error: unknown, lang: Language = 'ar'): string {
  const isAr = lang === 'ar';
  let rawMessage = error instanceof Error ? error.message : String(error || '');
  let code = (error as { code?: string } | null)?.code || '';

  const trimmed = rawMessage.trim();
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as { error?: string; operationType?: string; path?: string };
      if (typeof parsed.error === 'string' && parsed.error.trim()) {
        rawMessage = parsed.error.trim();
      }
    } catch {
      // Keep original string if not valid JSON
    }
  }

  const lower = `${code} ${rawMessage}`.toLowerCase();

  if (lower.includes('permission-denied') || lower.includes('missing or insufficient permissions')) {
    if (!auth.currentUser) {
      return isAr
        ? 'يرجى تسجيل الدخول بحسابك للمتابعة.'
        : 'Please sign in to your account to continue.';
    }
    if (!auth.currentUser.emailVerified) {
      return isAr
        ? 'يرجى تأكيد بريدك الإلكتروني أولاً لتفعيل هذه الميزة.'
        : 'Please verify your email first to unlock this feature.';
    }
    return isAr
      ? 'تعذر إتمام العملية بسبب صلاحيات الحساب. يرجى المحاولة مجدداً أو تحديث الصفحة.'
      : 'Unable to complete this action due to account permissions. Please try again.';
  }

  if (
    lower.includes('unavailable') ||
    lower.includes('client is offline') ||
    lower.includes('network') ||
    lower.includes('failed to fetch') ||
    lower.includes('timeout') ||
    lower.includes('deadline-exceeded')
  ) {
    return isAr
      ? 'تعذر الاتصال بالخادم حالياً. تحقق من اتصال الإنترنت وحاول مرة أخرى.'
      : 'Unable to reach the server right now. Please check your connection and try again.';
  }

  if (lower.includes('unauthenticated')) {
    return isAr
      ? 'انتهت جلسة الدخول، يرجى تسجيل الدخول مجدداً.'
      : 'Your session expired. Please sign in again.';
  }

  if (lower.includes('invalid-argument') || lower.includes('exceeds') || lower.includes('too large')) {
    return isAr
      ? 'حجم البيانات أو صيغتها غير صالحة للحفظ. يرجى تقليص المحتوى والمحاولة مجدداً.'
      : 'The submitted data is too large or formatted incorrectly. Please adjust and try again.';
  }

  if (trimmed.startsWith('{')) {
    return isAr
      ? 'حدث خطأ أثناء الاتصال بقاعدة البيانات. يرجى المحاولة مرة أخرى.'
      : 'A database connection error occurred. Please try again.';
  }

  return rawMessage || (isAr ? 'حدث خطأ غير متوقع، يرجى المحاولة مجدداً.' : 'An unexpected error occurred.');
}

async function fetchFirestoreRestAppearance(): Promise<AppAppearance | null> {
  if (typeof fetch !== 'function') return null;
  const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${encodeURIComponent(
    firebaseConfig.firestoreDatabaseId
  )}/documents/appConfig/appearance?key=${encodeURIComponent(firebaseConfig.apiKey)}`;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller && typeof window !== 'undefined' ? window.setTimeout(() => controller.abort(), 9000) : null;
  try {
    const res = await fetch(endpoint, controller ? { signal: controller.signal } : undefined);
    if (!res.ok) return null;
    const json = (await res.json()) as {
      fields?: {
        backgroundType?: { stringValue?: string };
        backgroundUrl?: { stringValue?: string };
        backgroundOpacity?: { doubleValue?: number; integerValue?: string };
        backgroundBlur?: { integerValue?: string; doubleValue?: number };
        appLogoScale?: { stringValue?: string };
        seasonalEffect?: { stringValue?: string };
        updatedBy?: { stringValue?: string };
        updatedAt?: { timestampValue?: string };
      };
    };
    const f = json?.fields;
    if (!f) return null;
    const bgType = (f.backgroundType?.stringValue || 'default_mosque') as AppAppearance['backgroundType'];
    const safeUrl = sanitizeAppearanceUrl(String(f.backgroundUrl?.stringValue || ''));
    const opacityRaw = f.backgroundOpacity?.doubleValue ?? Number(f.backgroundOpacity?.integerValue ?? 0.26);
    const blurRaw = Number(f.backgroundBlur?.integerValue ?? f.backgroundBlur?.doubleValue ?? 0);
    return {
      backgroundType: bgType,
      backgroundUrl: safeUrl || (bgType === 'none' ? '' : DEFAULT_APP_APPEARANCE.backgroundUrl),
      backgroundOpacity: Math.min(0.9, Math.max(0.05, Number.isFinite(opacityRaw) ? opacityRaw : 0.26)),
      backgroundBlur: Math.min(24, Math.max(0, Math.round(Number.isFinite(blurRaw) ? blurRaw : 0))),
      appLogoScale: normalizeAppLogoScale(f.appLogoScale?.stringValue),
      seasonalEffect: normalizeSeasonalEffect(f.seasonalEffect?.stringValue),
      updatedBy: f.updatedBy?.stringValue,
      updatedAt: f.updatedAt?.timestampValue,
    };
  } catch {
    return null;
  } finally {
    if (timer !== null && typeof window !== 'undefined') {
      window.clearTimeout(timer);
    }
  }
}

async function fetchFirestoreRestAppUpdate(): Promise<AppUpdateConfig | null> {
  if (typeof fetch !== 'function') return null;
  const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${encodeURIComponent(
    firebaseConfig.firestoreDatabaseId
  )}/documents/appConfig/appUpdate?key=${encodeURIComponent(firebaseConfig.apiKey)}`;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller && typeof window !== 'undefined' ? window.setTimeout(() => controller.abort(), 9000) : null;
  try {
    const res = await fetch(endpoint, controller ? { signal: controller.signal } : undefined);
    if (!res.ok) return null;
    const json = (await res.json()) as {
      fields?: {
        enabled?: { booleanValue?: boolean };
        forceUpdate?: { booleanValue?: boolean };
        minVersion?: { stringValue?: string };
        latestVersion?: { stringValue?: string };
        minBuildNumber?: { integerValue?: string; doubleValue?: number };
        titleAr?: { stringValue?: string };
        titleEn?: { stringValue?: string };
        messageAr?: { stringValue?: string };
        messageEn?: { stringValue?: string };
        updateUrl?: { stringValue?: string };
        updatedBy?: { stringValue?: string };
        updatedAt?: { timestampValue?: string };
      };
    };
    const f = json?.fields;
    if (!f) return null;
    const minBuildRaw = Number(f.minBuildNumber?.integerValue ?? f.minBuildNumber?.doubleValue ?? CURRENT_BUILD_NUMBER);
    return {
      enabled: Boolean(f.enabled?.booleanValue),
      forceUpdate: Boolean(f.forceUpdate?.booleanValue),
      minVersion: String(f.minVersion?.stringValue || CURRENT_APP_VERSION).slice(0, 32),
      latestVersion: String(f.latestVersion?.stringValue || CURRENT_APP_VERSION).slice(0, 32),
      minBuildNumber: Math.max(1, Math.min(1000000, Math.round(Number.isFinite(minBuildRaw) ? minBuildRaw : CURRENT_BUILD_NUMBER))),
      titleAr: String(f.titleAr?.stringValue || DEFAULT_APP_UPDATE_CONFIG.titleAr).slice(0, 120),
      titleEn: String(f.titleEn?.stringValue || DEFAULT_APP_UPDATE_CONFIG.titleEn).slice(0, 120),
      messageAr: String(f.messageAr?.stringValue || DEFAULT_APP_UPDATE_CONFIG.messageAr).slice(0, 1000),
      messageEn: String(f.messageEn?.stringValue || DEFAULT_APP_UPDATE_CONFIG.messageEn).slice(0, 1000),
      updateUrl: sanitizeAppUpdateUrl(String(f.updateUrl?.stringValue || '')),
      updatedBy: f.updatedBy?.stringValue,
      updatedAt: f.updatedAt?.timestampValue,
    };
  } catch {
    return null;
  } finally {
    if (timer !== null && typeof window !== 'undefined') {
      window.clearTimeout(timer);
    }
  }
}

async function fetchFirestoreRestAppDownload(): Promise<AppDownloadConfig | null> {
  if (typeof fetch !== 'function') return null;
  const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${encodeURIComponent(
    firebaseConfig.firestoreDatabaseId
  )}/documents/appConfig/appDownload?key=${encodeURIComponent(firebaseConfig.apiKey)}`;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller && typeof window !== 'undefined' ? window.setTimeout(() => controller.abort(), 9000) : null;
  try {
    const res = await fetch(endpoint, controller ? { signal: controller.signal } : undefined);
    if (!res.ok) return null;
    const json = (await res.json()) as {
      fields?: {
        enabled?: { booleanValue?: boolean };
        sourceType?: { stringValue?: string };
        downloadUrl?: { stringValue?: string };
        packageId?: { stringValue?: string };
        fileName?: { stringValue?: string };
        fileSizeBytes?: { integerValue?: string; doubleValue?: number };
        totalChunks?: { integerValue?: string; doubleValue?: number };
        versionLabel?: { stringValue?: string };
        notesAr?: { stringValue?: string };
        notesEn?: { stringValue?: string };
        updatedBy?: { stringValue?: string };
        updatedAt?: { timestampValue?: string };
      };
    };
    const f = json?.fields;
    if (!f) return null;
    const sourceTypeRaw = f.sourceType?.stringValue === 'file' ? 'file' : 'link';
    const fileSizeRaw = Number(f.fileSizeBytes?.integerValue ?? f.fileSizeBytes?.doubleValue ?? 0);
    const totalChunksRaw = Number(f.totalChunks?.integerValue ?? f.totalChunks?.doubleValue ?? 0);
    return {
      enabled: Boolean(f.enabled?.booleanValue),
      sourceType: sourceTypeRaw,
      downloadUrl: sanitizeAppDownloadUrl(String(f.downloadUrl?.stringValue || '')),
      packageId: String(f.packageId?.stringValue || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128),
      fileName: String(f.fileName?.stringValue || 'Nour-Quran.apk').slice(0, 120),
      fileSizeBytes: Math.max(0, Math.min(65000000, Math.round(Number.isFinite(fileSizeRaw) ? fileSizeRaw : 0))),
      totalChunks: Math.max(0, Math.min(150, Math.round(Number.isFinite(totalChunksRaw) ? totalChunksRaw : 0))),
      versionLabel: String(f.versionLabel?.stringValue || CURRENT_APP_VERSION).slice(0, 32),
      notesAr: String(f.notesAr?.stringValue || DEFAULT_APP_DOWNLOAD_CONFIG.notesAr).slice(0, 500),
      notesEn: String(f.notesEn?.stringValue || DEFAULT_APP_DOWNLOAD_CONFIG.notesEn).slice(0, 500),
      updatedBy: f.updatedBy?.stringValue,
      updatedAt: f.updatedAt?.timestampValue,
    };
  } catch {
    return null;
  } finally {
    if (timer !== null && typeof window !== 'undefined') {
      window.clearTimeout(timer);
    }
  }
}

async function probeFirestoreRestReachable(): Promise<boolean> {
  if (typeof fetch !== 'function') return false;
  const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${encodeURIComponent(
    firebaseConfig.firestoreDatabaseId
  )}/documents/test/connection?key=${encodeURIComponent(firebaseConfig.apiKey)}`;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller && typeof window !== 'undefined' ? window.setTimeout(() => controller.abort(), 7000) : null;
  try {
    const res = await fetch(endpoint, controller ? { signal: controller.signal } : undefined);
    // 200 (found), 403 (security rules enforced), or 404 (not found) all confirm valid project/database reachability
    return res.status === 200 || res.status === 403 || res.status === 404;
  } catch {
    return false;
  } finally {
    if (timer !== null && typeof window !== 'undefined') {
      window.clearTimeout(timer);
    }
  }
}

export async function testConnection(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }
  const probe = () => getDocFromServer(doc(db, 'test', 'connection'));
  try {
    await probe();
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      const restOk = await probeFirestoreRestReachable();
      if (restOk) {
        return false;
      }
      await new Promise((resolve) => setTimeout(resolve, 1500));
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return false;
      }
      try {
        await probe();
        return true;
      } catch (retryError) {
        if (retryError instanceof Error && retryError.message.includes('the client is offline')) {
          console.error('Please check your Firebase configuration.');
        }
        return false;
      }
    }
    // Permission denied or document missing means Firestore backend WAS reached cleanly
    return true;
  }
}

let currentSdkReachable: boolean | null = null;
let activeProbePromise: Promise<boolean> | null = null;
let lastProbeStartedAt = 0;
const sdkRecoveryListeners = new Set<() => void>();
const networkRestRefreshListeners = new Set<() => void>();

export async function ensureFirestoreSdkReachable(forceRecheck = false): Promise<boolean> {
  if (!forceRecheck && currentSdkReachable === true) {
    return true;
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    currentSdkReachable = false;
    return false;
  }
  if (activeProbePromise) {
    return activeProbePromise;
  }
  const prev = currentSdkReachable;
  lastProbeStartedAt = Date.now();
  activeProbePromise = testConnection()
    .then((reachable) => {
      currentSdkReachable = reachable;
      if (reachable && prev !== true) {
        for (const fn of Array.from(sdkRecoveryListeners)) {
          try {
            fn();
          } catch {
            // Isolate callback errors
          }
        }
      }
      return reachable;
    })
    .finally(() => {
      activeProbePromise = null;
    });
  return activeProbePromise;
}

if (typeof window !== 'undefined') {
  void ensureFirestoreSdkReachable(false);
  let lastAutoSyncAt = 0;
  const triggerNetworkRecovery = (forceSdk: boolean) => {
    const now = Date.now();
    if (now - lastAutoSyncAt < 15_000) return;
    lastAutoSyncAt = now;
    if (currentSdkReachable !== true && (forceSdk || now - lastProbeStartedAt >= 20_000)) {
      void ensureFirestoreSdkReachable(true);
    }
    for (const fn of Array.from(networkRestRefreshListeners)) {
      try {
        fn();
      } catch {
        // Isolate callback errors
      }
    }
  };
  window.addEventListener('online', () => {
    lastAutoSyncAt = 0;
    triggerNetworkRecovery(true);
  });
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        triggerNetworkRecovery(false);
      }
    });
  }
}

function subscribeSdkWithRecovery(
  attachSnapshot: () => () => void,
  onRestSync?: () => void
): () => void {
  let cancelled = false;
  let unsub: (() => void) | null = null;
  let retryTimer: number | null = null;
  let retryCount = 0;

  if (onRestSync) {
    onRestSync();
    networkRestRefreshListeners.add(onRestSync);
  }

  const clearRetry = () => {
    if (retryTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(retryTimer);
      retryTimer = null;
    }
  };

  const attach = () => {
    if (cancelled || unsub) return;
    clearRetry();
    sdkRecoveryListeners.delete(attach);
    unsub = attachSnapshot();
  };

  const attemptAttach = () => {
    if (cancelled || unsub) return;
    void ensureFirestoreSdkReachable(false).then((reachable) => {
      if (cancelled || unsub) return;
      if (reachable) {
        attach();
        return;
      }
      sdkRecoveryListeners.add(attach);
      if (typeof window !== 'undefined' && retryCount < 6) {
        const delayMs = Math.min(60_000, 8_000 * Math.pow(1.6, retryCount));
        retryCount += 1;
        clearRetry();
        retryTimer = window.setTimeout(() => {
          void ensureFirestoreSdkReachable(true).then((ok) => {
            if (!cancelled && ok) {
              attach();
            } else if (!cancelled) {
              attemptAttach();
            }
          });
        }, delayMs);
      }
    });
  };

  attemptAttach();

  return () => {
    cancelled = true;
    clearRetry();
    sdkRecoveryListeners.delete(attach);
    if (onRestSync) {
      networkRestRefreshListeners.delete(onRestSync);
    }
    unsub?.();
    unsub = null;
  };
}

export function subscribeToAuth(cb: (user: User | null) => void) {
  return onAuthStateChanged(auth, cb);
}

export async function consumeGoogleRedirectResult(
  lang: Language = 'ar'
): Promise<{ user: User | null; error?: string }> {
  try {
    const res = await getRedirectResult(auth);
    if (res?.user) {
      await res.user.getIdToken(true).catch(() => {});
      return { user: res.user };
    }
    return { user: null };
  } catch (err) {
    return { user: null, error: mapFirebaseAuthError(err, lang) };
  }
}

export function extractGoogleOAuthRedirectUrl(cred: UserCredential | null): string | null {
  if (!cred) return null;
  const oauthCred = GoogleAuthProvider.credentialFromResult(cred);
  if (!oauthCred) return null;
  const params = new URLSearchParams();
  if (oauthCred.idToken) params.set('idToken', oauthCred.idToken);
  if (oauthCred.accessToken) params.set('accessToken', oauthCred.accessToken);
  if (!oauthCred.idToken && !oauthCred.accessToken) return null;
  return `nourapp://auth?${params.toString()}`;
}

let lastReauthAtMs = 0;

export const PENDING_DELETE_REAUTH_UID_KEY = 'nour_pending_delete_reauth_uid';

export async function signInWithGoogleNativeCallbackUrl(
  callbackUrl: string,
  lang: Language = 'ar'
): Promise<{ user: User | null; error?: string; reauthenticated?: boolean }> {
  try {
    if (!callbackUrl || !callbackUrl.startsWith('nourapp://auth')) {
      return { user: null };
    }
    const hashIdx = callbackUrl.indexOf('#');
    const queryIdx = callbackUrl.indexOf('?');
    const rawParams =
      hashIdx !== -1
        ? callbackUrl.slice(hashIdx + 1)
        : queryIdx !== -1
        ? callbackUrl.slice(queryIdx + 1)
        : '';
    const params = new URLSearchParams(rawParams);
    const errParam = params.get('error');
    if (errParam) {
      return { user: null, error: mapFirebaseAuthError(new Error(errParam), lang) };
    }
    const idToken = params.get('idToken') || null;
    const accessToken = params.get('accessToken') || null;
    if (!idToken && !accessToken) {
      return {
        user: null,
        error:
          lang === 'ar'
            ? 'لم تصل بيانات اعتماد Google بشكل كامل من المتصفح. حاول مجدداً.'
            : 'Google credentials were not received completely from the browser. Please try again.',
      };
    }

    const credential = GoogleAuthProvider.credential(idToken, accessToken);
    let pendingReauthUid: string | null = null;
    try {
      pendingReauthUid = localStorage.getItem(PENDING_DELETE_REAUTH_UID_KEY);
    } catch {
      pendingReauthUid = null;
    }

    if (auth.currentUser && pendingReauthUid && auth.currentUser.uid === pendingReauthUid) {
      try {
        localStorage.removeItem(PENDING_DELETE_REAUTH_UID_KEY);
      } catch {
        // ignore storage errors
      }
      const reauthCred = await reauthenticateWithCredential(auth.currentUser, credential);
      lastReauthAtMs = Date.now();
      await reauthCred.user.getIdToken(true).catch(() => {});
      return { user: reauthCred.user, reauthenticated: true };
    }

    const userCred = await signInWithCredential(auth, credential);
    if (userCred.user) {
      lastReauthAtMs = Date.now();
      await userCred.user.getIdToken(true).catch(() => {});
      return { user: userCred.user };
    }
    return { user: null };
  } catch (err) {
    return { user: null, error: mapFirebaseAuthError(err, lang) };
  }
}

export async function signInGoogle(lang: Language = 'ar') {
  auth.languageCode = lang === 'en' ? 'en' : 'ar';
  googleProvider.setCustomParameters({ prompt: 'select_account' });

  const isInIframe = typeof window !== 'undefined' && window.self !== window.top;
  const isNative = Capacitor.isNativePlatform();

  // In Capacitor Android APK, open Chrome on our authorized domain and return via nourapp://auth deep link.
  // Never call signInWithRedirect inside https://localhost native WebView because Chrome redirects back to localhost (ERR_CONNECTION_REFUSED).
  if (isNative && !isInIframe) {
    const bridgeUrl = `${NATIVE_MOBILE_AUTH_BRIDGE_URL}&lang=${lang === 'en' ? 'en' : 'ar'}`;
    const opened = await openExternalBrowserUrl(bridgeUrl);
    if (opened) {
      return null;
    }
    try {
      const openedTab = window.open(bridgeUrl, '_blank', 'noopener');
      if (openedTab) {
        return null;
      }
    } catch {
      // Ignore popup error and surface clear guidance below
    }
    throw new Error(
      lang === 'ar'
        ? 'تعذر فتح متصفح النظام لإكمال تسجيل الدخول بحساب Google. يرجى التأكد من تثبيت أحدث نسخة من التطبيق أو استخدام البريد الإلكتروني وكلمة المرور.'
        : 'Unable to open the external browser for Google Sign-In. Please install the latest APK or sign in with Email & Password.'
    );
  }

  try {
    const cred = await signInWithPopup(auth, googleProvider);
    if (cred.user) {
      lastReauthAtMs = Date.now();
      await cred.user.getIdToken(true).catch(() => {});
    }
    return cred;
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    const msg = err instanceof Error ? err.message : String(err);
    const shouldFallbackToRedirect =
      !isInIframe &&
      (code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment' ||
        code === 'auth/internal-error' ||
        msg.includes('popup-blocked') ||
        msg.includes('operation-not-supported-in-this-environment'));

    if (shouldFallbackToRedirect) {
      await signInWithRedirect(auth, googleProvider);
      return null;
    }
    throw err;
  }
}

export async function signInEmail(email: string, password: string, lang: Language = 'ar') {
  auth.languageCode = lang === 'en' ? 'en' : 'ar';
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  lastReauthAtMs = Date.now();
  return cred;
}

export interface SignUpResult {
  user: User;
  verificationSent: boolean;
  verificationError?: string;
}

export async function signUpEmail(
  name: string,
  email: string,
  password: string,
  lang: Language = 'ar'
): Promise<SignUpResult> {
  auth.languageCode = lang === 'en' ? 'en' : 'ar';
  let resolveSignUpLock!: () => void;
  pendingSignUpPromise = new Promise<void>((resolve) => {
    resolveSignUpLock = resolve;
  });

  try {
    const cleanEmail = email.trim();
    const cleanName = name.trim() || (lang === 'ar' ? 'قارئ نور' : 'Nour Reader');
    const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
    lastReauthAtMs = Date.now();

    try {
      await updateProfile(cred.user, { displayName: cleanName });
    } catch {
      // Non-fatal: displayName will be saved in Firestore profile once verified
    }

    let verificationSent = false;
    let verificationError: string | undefined;
    try {
      await runEmailActionWithBranding(lang, (settings) =>
        sendEmailVerification(cred.user, settings)
      );
      verificationSent = true;
    } catch (err) {
      verificationSent = false;
      verificationError = mapFirebaseAuthError(err, lang);
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent(AUTH_VERIFICATION_STATUS_EVENT, {
          detail: {
            sent: verificationSent,
            email: cleanEmail,
            error: verificationError,
          },
        })
      );
    }

    return {
      user: cred.user,
      verificationSent,
      verificationError,
    };
  } finally {
    resolveSignUpLock();
    pendingSignUpPromise = null;
  }
}

export async function resendVerificationEmail(
  lang: Language = 'ar'
): Promise<{ alreadyVerified: boolean }> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error(
      lang === 'ar'
        ? 'يرجى تسجيل الدخول أولاً لإعادة إرسال رابط التحقق.'
        : 'Please sign in first to resend the verification email.'
    );
  }
  await user.reload();
  if (user.emailVerified) {
    await user.getIdToken(true).catch(() => {});
    return { alreadyVerified: true };
  }
  await runEmailActionWithBranding(lang, (settings) =>
    sendEmailVerification(user, settings)
  );
  return { alreadyVerified: false };
}

export async function reloadCurrentUser(): Promise<User | null> {
  const user = auth.currentUser;
  if (!user) return null;
  await user.reload();
  if (user.emailVerified) {
    // Force-refresh JWT ID token so Firestore security rules immediately see email_verified == true
    await user.getIdToken(true).catch(() => {});
  }
  return user;
}

export async function applyEmailVerificationCode(oobCode: string): Promise<User | null> {
  await applyActionCode(auth, oobCode);
  return reloadCurrentUser();
}

export async function verifyResetCode(oobCode: string): Promise<string> {
  return verifyPasswordResetCode(auth, oobCode);
}

export async function confirmNewPassword(oobCode: string, newPassword: string): Promise<void> {
  return confirmPasswordReset(auth, oobCode, newPassword);
}

export function mapFirebaseAuthError(err: unknown, lang: Language): string {
  const code = (err as { code?: string })?.code || '';
  const msg = err instanceof Error ? err.message : String(err);
  const host = typeof window !== 'undefined' ? window.location.hostname : '';

  if (code === 'auth/unauthorized-domain' || msg.includes('unauthorized-domain')) {
    const isNativeLocal = Capacitor.isNativePlatform() || host === 'localhost' || host === '127.0.0.1';
    if (isNativeLocal) {
      return lang === 'ar'
        ? 'نطاق التطبيق الداخلي (localhost) غير مضاف بعد في قائمة Authorized domains داخل مشروع Firebase (solar-oven-f07pf). أضف كلمة localhost هناك، أو سجّل الدخول بالبريد الإلكتروني وكلمة المرور.'
        : 'Internal app domain (localhost) is not yet listed in Authorized domains for Firebase project solar-oven-f07pf. Add "localhost" there, or sign in with Email & Password.';
    }
    return lang === 'ar'
      ? `النطاق (${host || 'Vercel'}) غير مضاف بعد في قائمة النطاقات المصرح بها في Firebase Console (مشروع solar-oven-f07pf) ← Authentication ← Settings ← Authorized domains. أضفه هناك لتفعيل الدخول وإنشاء الحساب فوراً.`
      : `Domain (${host || 'Vercel'}) is not yet listed in Firebase Console (project solar-oven-f07pf) -> Authentication -> Settings -> Authorized domains. Add it there to enable sign-up and sign-in.`;
  }
  if (code === 'auth/unauthorized-continue-uri' || code === 'auth/invalid-continue-uri') {
    return lang === 'ar'
      ? `نطاق إعادة التوجيه (${host || 'Vercel'}) يحتاج لإضافته في Authorized domains داخل Firebase Console (solar-oven-f07pf).`
      : `Continue domain (${host || 'Vercel'}) must be added to Authorized domains in Firebase Console (solar-oven-f07pf).`;
  }
  if (code === 'auth/operation-not-allowed' || msg.includes('operation-not-allowed')) {
    return lang === 'ar'
      ? 'طريقة تسجيل الدخول هذه غير مفعّلة بعد في Firebase Console (Authentication ← Sign-in method ← تفعيل Google والبريد الإلكتروني).'
      : 'This sign-in provider is not enabled yet in Firebase Console (Authentication -> Sign-in method -> Enable Google & Email/Password).';
  }
  if (code === 'auth/email-already-in-use' || msg.includes('email-already-in-use')) {
    return lang === 'ar'
      ? 'هذا البريد الإلكتروني مسجل مسبقاً. يمكنك تسجيل الدخول أو استخدام «نسيت كلمة المرور؟».'
      : 'This email is already registered. Please sign in or use Forgot Password.';
  }
  if (code === 'auth/weak-password' || msg.includes('weak-password')) {
    return lang === 'ar'
      ? 'كلمة المرور ضعيفة، يجب أن تتكون من ٦ أحرف على الأقل.'
      : 'Password is too weak. Please use at least 6 characters.';
  }
  if (code === 'auth/invalid-email' || msg.includes('invalid-email')) {
    return lang === 'ar' ? 'صيغة البريد الإلكتروني غير صحيحة.' : 'Please enter a valid email address.';
  }
  if (code === 'auth/missing-email' || msg.includes('missing-email')) {
    return lang === 'ar' ? 'يرجى إدخال البريد الإلكتروني أولاً.' : 'Please enter your email address first.';
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/invalid-login-credentials' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found' ||
    msg.includes('invalid-credential') ||
    msg.includes('INVALID_LOGIN_CREDENTIALS')
  ) {
    return lang === 'ar'
      ? 'البريد الإلكتروني أو كلمة المرور غير صحيحة.'
      : 'Incorrect email or password.';
  }
  if (code === 'auth/missing-password') {
    return lang === 'ar' ? 'يرجى إدخال كلمة المرور.' : 'Please enter your password.';
  }
  if (code === 'auth/user-token-expired') {
    return lang === 'ar'
      ? 'انتهت صلاحية الجلسة، يرجى تسجيل الدخول مجدداً.'
      : 'Your session expired. Please sign in again.';
  }
  if (code === 'auth/multi-factor-auth-required') {
    return lang === 'ar'
      ? 'هذا الحساب يتطلب تحققاً إضافياً لتسجيل الدخول.'
      : 'This account requires multi-factor verification to sign in.';
  }
  if (code === 'auth/expired-action-code' || msg.includes('expired-action-code')) {
    return lang === 'ar'
      ? 'انتهت صلاحية هذا الرابط. يرجى طلب رابط جديد وإتمام الإجراء خلال ساعة.'
      : 'This action link has expired. Please request a new link.';
  }
  if (code === 'auth/invalid-action-code' || msg.includes('invalid-action-code')) {
    return lang === 'ar'
      ? 'رابط التحقق أو الاستعادة غير صالح أو تم استخدامه مسبقاً.'
      : 'This verification or reset link is invalid or has already been used.';
  }
  if (code === 'auth/user-disabled' || msg.includes('user-disabled')) {
    return lang === 'ar'
      ? 'تم تعطيل هذا الحساب مؤقتاً. تواصل مع الدعم للمساعدة.'
      : 'This account has been disabled.';
  }
  if (code === 'auth/account-exists-with-different-credential') {
    return lang === 'ar'
      ? 'هذا البريد مسجل مسبقاً بطريقة دخول أخرى (مثل Google). جرّب المتابعة عبر Google.'
      : 'An account already exists with this email using a different sign-in method (such as Google).';
  }
  if (code === 'auth/too-many-requests' || msg.includes('too-many-requests')) {
    return lang === 'ar'
      ? 'تم إرسال عدة طلبات متتالية. يرجى الانتظار دقيقة ثم المحاولة مجدداً، وتأكد أيضاً من مجلد الرسائل غير المرغوب فيها (Spam).'
      : 'Too many attempts. Please wait a minute before trying again, and check your Spam folder.';
  }
  if (code === 'auth/network-request-failed' || msg.includes('network-request-failed')) {
    return lang === 'ar'
      ? 'تعذر الاتصال بالشبكة، تحقق من الإنترنت ثم حاول مجدداً.'
      : 'Network error. Please check your connection and try again.';
  }
  if (code === 'auth/popup-closed-by-user' || msg.includes('popup-closed-by-user')) {
    return lang === 'ar'
      ? 'تم إغلاق نافذة Google قبل إكمال تسجيل الدخول. حاول مجدداً وتأكد من السماح للنوافذ المنبثقة.'
      : 'Google sign-in window was closed before completion. Please try again.';
  }
  if (code === 'auth/popup-blocked' || msg.includes('popup-blocked')) {
    return lang === 'ar'
      ? 'تم حظر نافذة تسجيل الدخول على المتصفح. اسمح بالنوافذ المنبثقة أو افتح التطبيق في متصفح Chrome/Safari.'
      : 'Sign-in popup was blocked. Allow popups or open the app in Chrome/Safari.';
  }
  if (
    code === 'auth/operation-not-supported-in-this-environment' ||
    code === 'auth/web-storage-unsupported' ||
    msg.includes('operation-not-supported-in-this-environment')
  ) {
    return lang === 'ar'
      ? 'هذا المتصفح لا يدعم نافذة Google هنا (مثل متصفح داخل تطبيق آخر). افتح الرابط في Chrome أو Safari أو سجّل بالبريد الإلكتروني.'
      : 'This in-app browser restricts Google Sign-In. Open in Chrome/Safari or sign up with email.';
  }
  if (code === 'auth/internal-error' || msg.includes('internal-error')) {
    return lang === 'ar'
      ? 'حدث خلل مؤقت أثناء فتح تسجيل الدخول عبر Google. تأكد من تفعيل ملفات تعريف الارتباط (Cookies) وحاول مجدداً.'
      : 'Google Sign-In encountered a browser error. Ensure cookies are enabled and try again.';
  }
  if (code === 'auth/credential-already-in-use') {
    return lang === 'ar'
      ? 'حساب Google هذا مرتبط بمستخدم آخر بالفعل.'
      : 'This Google account is already linked to another user.';
  }
  if (code === 'auth/user-mismatch' || msg.includes('user-mismatch')) {
    return lang === 'ar'
      ? 'الحساب الذي اخترته لا يطابق الحساب المسجّل حالياً. يرجى اختيار نفس الحساب للمتابعة.'
      : 'The selected account does not match your currently signed-in account. Please verify with the matching account.';
  }
  if (code === 'auth/requires-recent-login' || msg.includes('requires-recent-login')) {
    return lang === 'ar'
      ? 'يرجى تسجيل الدخول مجدداً قبل إتمام هذا الإجراء الحساس.'
      : 'Please sign in again before completing this sensitive action.';
  }
  return msg;
}

export async function resetPasswordEmail(email: string, lang: Language = 'ar'): Promise<void> {
  const cleanEmail = email.trim();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error(
      lang === 'ar' ? 'يرجى إدخال بريد إلكتروني صحيح.' : 'Please enter a valid email address.'
    );
  }
  await runEmailActionWithBranding(lang, (settings) =>
    sendPasswordResetEmail(auth, cleanEmail, settings)
  );
}

export async function logoutAccount() {
  lastReauthAtMs = 0;
  return signOut(auth);
}

export function getCurrentUserAuthMethods(): {
  hasPassword: boolean;
  hasGoogle: boolean;
  email: string | null;
} {
  const user = auth.currentUser;
  if (!user) {
    return { hasPassword: false, hasGoogle: false, email: null };
  }
  const providers = (user.providerData || [])
    .map((p) => p?.providerId)
    .filter((id): id is string => Boolean(id));
  return {
    hasPassword: providers.includes('password'),
    hasGoogle: providers.includes('google.com'),
    email: user.email || null,
  };
}

export function isRequiresRecentLoginError(err: unknown): boolean {
  const code = (err as { code?: string })?.code || '';
  const msg = err instanceof Error ? err.message : String(err);
  return code === 'auth/requires-recent-login' || msg.includes('requires-recent-login');
}

export function isCurrentSessionRecent(maxAgeMs = 2 * 60 * 1000): boolean {
  const user = auth.currentUser;
  if (!user) return false;
  if (lastReauthAtMs > 0 && Date.now() - lastReauthAtMs <= maxAgeMs) {
    return true;
  }
  const lastSignInStr = user.metadata?.lastSignInTime;
  if (!lastSignInStr) return false;
  const lastSignInMs = Date.parse(lastSignInStr);
  if (!Number.isFinite(lastSignInMs)) return false;
  return Date.now() - lastSignInMs <= maxAgeMs;
}

export async function reauthenticateCurrentUserWithPassword(
  password: string,
  lang: Language = 'ar'
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error(
      lang === 'ar'
        ? 'تعذر العثور على بريد الحساب المسجّل للتحقق.'
        : 'Unable to find the signed-in account email for verification.'
    );
  }
  if (!password) {
    throw new Error(
      lang === 'ar'
        ? 'يرجى إدخال كلمة المرور الحالية للمتابعة.'
        : 'Please enter your current password to continue.'
    );
  }
  auth.languageCode = lang === 'en' ? 'en' : 'ar';
  const credential = EmailAuthProvider.credential(user.email, password);
  await reauthenticateWithCredential(user, credential);
  lastReauthAtMs = Date.now();
  await user.getIdToken(true).catch(() => {});
}

export async function reauthenticateCurrentUserWithGoogle(
  lang: Language = 'ar'
): Promise<'completed' | 'redirecting'> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error(
      lang === 'ar'
        ? 'لا يوجد حساب مسجّل دخول حالياً.'
        : 'No signed-in user session found.'
    );
  }

  auth.languageCode = lang === 'en' ? 'en' : 'ar';
  googleProvider.setCustomParameters({
    prompt: 'select_account',
    ...(user.email ? { login_hint: user.email } : {}),
  });

  const isInIframe = typeof window !== 'undefined' && window.self !== window.top;
  const isNative = Capacitor.isNativePlatform();

  if (isNative && !isInIframe) {
    try {
      localStorage.setItem(PENDING_DELETE_REAUTH_UID_KEY, user.uid);
    } catch {
      // ignore storage errors
    }
    const bridgeUrl = `${NATIVE_MOBILE_AUTH_BRIDGE_URL}&lang=${lang === 'en' ? 'en' : 'ar'}`;
    const opened = await openExternalBrowserUrl(bridgeUrl);
    if (opened) {
      return 'redirecting';
    }
    throw new Error(
      lang === 'ar'
        ? 'تعذر فتح المتصفح لإعادة التحقق عبر Google. حاول مجدداً.'
        : 'Unable to open browser for Google re-verification. Please try again.'
    );
  }

  try {
    await reauthenticateWithPopup(user, googleProvider);
    lastReauthAtMs = Date.now();
    await user.getIdToken(true).catch(() => {});
    return 'completed';
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    const msg = err instanceof Error ? err.message : String(err);
    const shouldFallbackToRedirect =
      !isInIframe &&
      (code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment' ||
        code === 'auth/internal-error' ||
        msg.includes('popup-blocked') ||
        msg.includes('operation-not-supported-in-this-environment'));

    if (shouldFallbackToRedirect) {
      await reauthenticateWithRedirect(user, googleProvider);
      return 'redirecting';
    }
    throw err;
  }
}

export async function deleteCurrentAccount(): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;

  if (!isCurrentSessionRecent(2 * 60 * 1000)) {
    throw Object.assign(new Error('auth/requires-recent-login'), {
      code: 'auth/requires-recent-login',
    });
  }

  const uid = user.uid;
  assertValidId(uid);

  const subcollections = ['bookmarks', 'memorization', 'favoriteRadios'] as const;
  for (const sub of subcollections) {
    try {
      const snap = await getDocs(query(collection(db, 'users', uid, sub), where('uid', '==', uid)));
      await Promise.all(snap.docs.map((d) => deleteDoc(d.ref).catch(() => {})));
    } catch {
      // Ignore if subcollection has no documents or user profile was never persisted
    }
  }

  try {
    await deleteDoc(doc(db, 'users', uid));
  } catch {
    // Ignore if profile doc didn't exist yet
  }

  try {
    await deleteUser(user);
    lastReauthAtMs = 0;
  } catch (err) {
    if (isRequiresRecentLoginError(err)) {
      lastReauthAtMs = 0;
    }
    throw err;
  }
}

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
function assertValidId(id: string) {
  if (!id || id.length > 128 || !VALID_ID_REGEX.test(id)) {
    throw new Error('Invalid document identifier');
  }
}

export async function loadOrCreateUserProfile(
  user: User,
  defaults: Omit<UserProfile, 'uid' | 'displayName' | 'email' | 'emailVerified' | 'isGuest'>
): Promise<UserProfile> {
  assertValidId(user.uid);
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const d = snap.data();
      return {
        uid: user.uid,
        displayName: String(d.displayName || user.displayName || 'مستخدم نور').slice(0, 80),
        email: d.email || user.email || undefined,
        language: d.language === 'en' ? 'en' : 'ar',
        theme: d.theme === 'dark' ? 'dark' : 'light',
        defaultReciterId: Number(d.defaultReciterId || 7),
        streakDays: Number(d.streakDays || 0),
        lastReadPage: Number(d.lastReadPage || 1),
        lastReadSurah: Number(d.lastReadSurah || 1),
        lastReadAyah: Number(d.lastReadAyah || 1),
        lastReadDate: String(d.lastReadDate || new Date().toISOString().slice(0, 10)),
        khatmaTargetDays: Number(d.khatmaTargetDays || 30),
        khatmaCurrentPage: Number(d.khatmaCurrentPage || 1),
        khatmaStartDate: String(d.khatmaStartDate || new Date().toISOString().slice(0, 10)),
        weeklyPages: Array.isArray(d.weeklyPages) && d.weeklyPages.length === 7 ? d.weeklyPages.map(Number) : [0, 0, 0, 0, 0, 0, 0],
        emailVerified: user.emailVerified,
        isGuest: false,
      };
    }

    if (!user.emailVerified) {
      return {
        ...defaults,
        uid: user.uid,
        displayName: (user.displayName || 'مستخدم نور').slice(0, 80),
        email: user.email || undefined,
        emailVerified: false,
        isGuest: false,
      };
    }

    const payload = {
      uid: user.uid,
      displayName: (user.displayName?.trim() || 'مستخدم نور').slice(0, 80),
      ...(user.email ? { email: user.email.slice(0, 160) } : {}),
      language: defaults.language,
      theme: defaults.theme,
      defaultReciterId: defaults.defaultReciterId,
      streakDays: defaults.streakDays,
      lastReadPage: defaults.lastReadPage,
      lastReadSurah: defaults.lastReadSurah,
      lastReadAyah: defaults.lastReadAyah,
      lastReadDate: defaults.lastReadDate.slice(0, 32),
      khatmaTargetDays: defaults.khatmaTargetDays,
      khatmaCurrentPage: defaults.khatmaCurrentPage,
      khatmaStartDate: defaults.khatmaStartDate.slice(0, 32),
      weeklyPages: defaults.weeklyPages.slice(0, 7).map((n) => Math.max(0, Math.round(n))),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    return {
      ...defaults,
      uid: user.uid,
      displayName: payload.displayName,
      email: payload.email,
      emailVerified: true,
      isGuest: false,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncUserProfilePatch(
  uid: string,
  patch: Partial<Omit<UserProfile, 'uid' | 'isGuest' | 'emailVerified'>>
): Promise<void> {
  if (!auth.currentUser || !auth.currentUser.emailVerified) return;
  assertValidId(uid);
  const path = `users/${uid}`;
  const safePatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.displayName !== undefined) safePatch.displayName = patch.displayName.slice(0, 80);
  if (patch.language !== undefined) safePatch.language = patch.language;
  if (patch.theme !== undefined) safePatch.theme = patch.theme;
  if (patch.defaultReciterId !== undefined) safePatch.defaultReciterId = Math.max(1, Math.min(10000, Math.round(patch.defaultReciterId)));
  if (patch.streakDays !== undefined) safePatch.streakDays = Math.max(0, Math.round(patch.streakDays));
  if (patch.lastReadPage !== undefined) safePatch.lastReadPage = Math.max(1, Math.min(604, Math.round(patch.lastReadPage)));
  if (patch.lastReadSurah !== undefined) safePatch.lastReadSurah = Math.max(1, Math.min(114, Math.round(patch.lastReadSurah)));
  if (patch.lastReadAyah !== undefined) safePatch.lastReadAyah = Math.max(1, Math.min(286, Math.round(patch.lastReadAyah)));
  if (patch.lastReadDate !== undefined) safePatch.lastReadDate = patch.lastReadDate.slice(0, 32);
  if (patch.khatmaTargetDays !== undefined) safePatch.khatmaTargetDays = Math.max(1, Math.min(365, Math.round(patch.khatmaTargetDays)));
  if (patch.khatmaCurrentPage !== undefined) safePatch.khatmaCurrentPage = Math.max(0, Math.min(604, Math.round(patch.khatmaCurrentPage)));
  if (patch.khatmaStartDate !== undefined) safePatch.khatmaStartDate = patch.khatmaStartDate.slice(0, 32);
  if (patch.weeklyPages !== undefined && patch.weeklyPages.length === 7) {
    safePatch.weeklyPages = patch.weeklyPages.map((n) => Math.max(0, Math.round(n)));
  }

  try {
    await updateDoc(doc(db, 'users', uid), safePatch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchUserBookmarks(uid: string): Promise<VerseBookmark[]> {
  if (!auth.currentUser) return [];
  assertValidId(uid);
  const path = `users/${uid}/bookmarks`;
  try {
    const q = query(collection(db, 'users', uid, 'bookmarks'), where('uid', '==', uid));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        uid: String(data.uid),
        verseKey: String(data.verseKey),
        surahNumber: Number(data.surahNumber),
        ayahNumber: Number(data.ayahNumber),
        pageNumber: Number(data.pageNumber),
        highlightColor: data.highlightColor || 'none',
        note: data.note ? String(data.note) : '',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function upsertVerseBookmark(uid: string, item: VerseBookmark): Promise<void> {
  if (!auth.currentUser || !auth.currentUser.emailVerified) return;
  assertValidId(uid);
  const docId = item.verseKey.replace(':', '_');
  assertValidId(docId);
  const path = `users/${uid}/bookmarks/${docId}`;
  const ref = doc(db, 'users', uid, 'bookmarks', docId);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        highlightColor: item.highlightColor,
        note: (item.note || '').slice(0, 1000),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid,
        verseKey: item.verseKey,
        surahNumber: item.surahNumber,
        ayahNumber: item.ayahNumber,
        pageNumber: item.pageNumber,
        highlightColor: item.highlightColor,
        note: (item.note || '').slice(0, 1000),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeVerseBookmark(uid: string, verseKey: string): Promise<void> {
  if (!auth.currentUser) return;
  assertValidId(uid);
  const docId = verseKey.replace(':', '_');
  assertValidId(docId);
  const path = `users/${uid}/bookmarks/${docId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'bookmarks', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchMemorizationItems(uid: string): Promise<MemorizationItem[]> {
  if (!auth.currentUser) return [];
  assertValidId(uid);
  const path = `users/${uid}/memorization`;
  try {
    const q = query(collection(db, 'users', uid, 'memorization'), where('uid', '==', uid));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        uid: String(data.uid),
        surahNumber: Number(data.surahNumber),
        startAyah: Number(data.startAyah),
        endAyah: Number(data.endAyah),
        repetitions: Number(data.repetitions),
        easeFactor: Number(data.easeFactor),
        intervalDays: Number(data.intervalDays),
        nextReviewDate: String(data.nextReviewDate),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function upsertMemorizationItem(uid: string, item: MemorizationItem): Promise<void> {
  if (!auth.currentUser || !auth.currentUser.emailVerified) return;
  assertValidId(uid);
  assertValidId(item.id);
  const path = `users/${uid}/memorization/${item.id}`;
  const ref = doc(db, 'users', uid, 'memorization', item.id);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        repetitions: item.repetitions,
        easeFactor: item.easeFactor,
        intervalDays: item.intervalDays,
        nextReviewDate: item.nextReviewDate.slice(0, 32),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid,
        surahNumber: item.surahNumber,
        startAyah: item.startAyah,
        endAyah: item.endAyah,
        repetitions: item.repetitions,
        easeFactor: item.easeFactor,
        intervalDays: item.intervalDays,
        nextReviewDate: item.nextReviewDate.slice(0, 32),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchFavoriteRadios(uid: string): Promise<FavoriteRadio[]> {
  if (!auth.currentUser) return [];
  assertValidId(uid);
  const path = `users/${uid}/favoriteRadios`;
  try {
    const q = query(collection(db, 'users', uid, 'favoriteRadios'), where('uid', '==', uid));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        uid: String(data.uid),
        radioId: Number(data.radioId),
        name: String(data.name),
        url: String(data.url),
        createdAt: new Date().toISOString(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function toggleFavoriteRadioRemote(
  uid: string,
  radio: { id: number; name: string; url: string },
  exists: boolean
): Promise<void> {
  if (!auth.currentUser || !auth.currentUser.emailVerified) return;
  assertValidId(uid);
  const docId = `radio_${radio.id}`;
  assertValidId(docId);
  const path = `users/${uid}/favoriteRadios/${docId}`;
  const ref = doc(db, 'users', uid, 'favoriteRadios', docId);
  try {
    if (exists) {
      await deleteDoc(ref);
    } else {
      await setDoc(ref, {
        uid,
        radioId: radio.id,
        name: radio.name.slice(0, 120),
        url: radio.url.slice(0, 300),
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export const ROOT_ADMIN_EMAIL = 'ywsfkrt300@gmail.com';

export const APP_LOGO_SCALE_OPTIONS: readonly {
  id: AppLogoScale;
  labelAr: string;
  labelEn: string;
  percentLabel: string;
}[] = [
  { id: 'xs', labelAr: 'صغير جداً', labelEn: 'XS', percentLabel: '75%' },
  { id: 'sm', labelAr: 'صغير', labelEn: 'Small', percentLabel: '88%' },
  { id: 'md', labelAr: 'متوسط (افتراضي)', labelEn: 'Medium', percentLabel: '100%' },
  { id: 'lg', labelAr: 'كبير', labelEn: 'Large', percentLabel: '120%' },
  { id: 'xl', labelAr: 'كبير جداً', labelEn: 'XL', percentLabel: '140%' },
  { id: '2xl', labelAr: 'ضخم', labelEn: '2XL', percentLabel: '165%' },
];

export function normalizeAppLogoScale(raw?: unknown): AppLogoScale {
  if (
    raw === 'xs' ||
    raw === 'sm' ||
    raw === 'md' ||
    raw === 'lg' ||
    raw === 'xl' ||
    raw === '2xl'
  ) {
    return raw;
  }
  return 'md';
}

export type AppLogoSlotContext =
  | 'headerMobile'
  | 'headerDesktop'
  | 'drawer'
  | 'modal'
  | 'card'
  | 'splash';

const LOGO_SIZE_CLASS_MAP: Record<AppLogoSlotContext, Record<AppLogoScale, string>> = {
  headerMobile: {
    xs: 'w-5 h-5',
    sm: 'w-6 h-6',
    md: 'w-7 h-7',
    lg: 'w-8 h-8',
    xl: 'w-10 h-10',
    '2xl': 'w-11 h-11',
  },
  headerDesktop: {
    xs: 'w-8 h-8',
    sm: 'w-9 h-9',
    md: 'w-11 h-11',
    lg: 'w-14 h-14',
    xl: 'w-16 h-16',
    '2xl': 'w-20 h-20',
  },
  drawer: {
    xs: 'w-9 h-9',
    sm: 'w-10 h-10',
    md: 'w-12 h-12',
    lg: 'w-14 h-14',
    xl: 'w-16 h-16',
    '2xl': 'w-20 h-20',
  },
  modal: {
    xs: 'w-11 h-11',
    sm: 'w-12 h-12',
    md: 'w-14 h-14',
    lg: 'w-16 h-16',
    xl: 'w-20 h-20',
    '2xl': 'w-24 h-24',
  },
  card: {
    xs: 'w-14 h-14',
    sm: 'w-16 h-16',
    md: 'w-20 h-20',
    lg: 'w-24 h-24',
    xl: 'w-28 h-28',
    '2xl': 'w-32 h-32',
  },
  splash: {
    xs: 'w-16 h-16 sm:w-20 sm:h-20',
    sm: 'w-20 h-20 sm:w-24 sm:h-24',
    md: 'w-24 h-24 sm:w-28 sm:h-28',
    lg: 'w-28 h-28 sm:w-32 sm:h-32',
    xl: 'w-32 h-32 sm:w-36 sm:h-36',
    '2xl': 'w-36 h-36 sm:w-44 sm:h-44',
  },
};

export function getAppLogoSizeClass(
  scale: AppLogoScale | undefined,
  context: AppLogoSlotContext
): string {
  const safeScale = normalizeAppLogoScale(scale);
  return LOGO_SIZE_CLASS_MAP[context][safeScale];
}

export function normalizeSeasonalEffect(raw?: unknown): SeasonalEffectType {
  if (
    raw === 'winter_snow' ||
    raw === 'ramadan' ||
    raw === 'shaban' ||
    raw === 'rajab' ||
    raw === 'eid_adha' ||
    raw === 'eid_fitr' ||
    raw === 'syrian_national' ||
    raw === 'none'
  ) {
    return raw;
  }
  return 'none';
}

export const DEFAULT_APP_APPEARANCE: AppAppearance = {
  backgroundType: 'default_mosque',
  backgroundUrl: '/src/assets/images/mosque_backdrop.png',
  backgroundOpacity: 0.26,
  backgroundBlur: 0,
  appLogoScale: 'md',
  seasonalEffect: 'none',
};

export function sanitizeAppearanceUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed.slice(0, 2048);
  }
  if (/^https:\/\/[^\s]+$/i.test(trimmed)) {
    return trimmed.replace(/^https:\/\//i, 'https://').slice(0, 2048);
  }
  const dataMatch = trimmed.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/i);
  if (dataMatch) {
    return `data:image/${dataMatch[1].toLowerCase()};base64,${dataMatch[2]}`.slice(0, 400000);
  }
  return '';
}

export function subscribeToAppAppearance(cb: (appearance: AppAppearance) => void): () => void {
  let active = true;
  const syncRest = () => {
    void fetchFirestoreRestAppearance().then((restAppearance) => {
      if (active && restAppearance) cb(restAppearance);
    });
  };
  const stopSdk = subscribeSdkWithRecovery(() => {
    const ref = doc(db, 'appConfig', 'appearance');
    return onSnapshot(
      ref,
      (snap) => {
        if (!active) return;
        if (!snap.exists()) {
          cb(DEFAULT_APP_APPEARANCE);
          return;
        }
        const d = snap.data();
        const safeUrl = sanitizeAppearanceUrl(String(d.backgroundUrl || ''));
        cb({
          backgroundType: d.backgroundType || 'default_mosque',
          backgroundUrl: safeUrl || (d.backgroundType === 'none' ? '' : DEFAULT_APP_APPEARANCE.backgroundUrl),
          backgroundOpacity: Math.min(0.9, Math.max(0.05, Number(d.backgroundOpacity ?? 0.26))),
          backgroundBlur: Math.min(24, Math.max(0, Math.round(Number(d.backgroundBlur ?? 0)))),
          appLogoScale: normalizeAppLogoScale(d.appLogoScale),
          seasonalEffect: normalizeSeasonalEffect(d.seasonalEffect),
          updatedBy: d.updatedBy ? String(d.updatedBy) : undefined,
          updatedAt: d.updatedAt instanceof Timestamp ? d.updatedAt.toDate().toISOString() : undefined,
        });
      },
      (error) => {
        console.warn('Appearance subscription warning:', error);
      }
    );
  }, syncRest);
  return () => {
    active = false;
    stopSdk();
  };
}

export async function updateAppAppearance(appearance: AppAppearance): Promise<void> {
  const currentUser = await ensureFreshVerifiedAuthToken();
  const path = 'appConfig/appearance';
  const safeUrl = appearance.backgroundType === 'none' ? '' : sanitizeAppearanceUrl(appearance.backgroundUrl);
  if (appearance.backgroundType !== 'none' && !safeUrl) {
    throw new Error('Invalid image URL or unsupported file format');
  }
  const rawOpacity = Number(appearance.backgroundOpacity);
  const rawBlur = Number(appearance.backgroundBlur);
  const cleanOpacity = Math.min(0.9, Math.max(0.05, Number.isFinite(rawOpacity) ? rawOpacity : 0.26));
  const cleanBlur = Math.trunc(Math.min(24, Math.max(0, Math.round(Number.isFinite(rawBlur) ? rawBlur : 0))));
  const payload = {
    backgroundType: appearance.backgroundType,
    backgroundUrl: safeUrl,
    backgroundOpacity: cleanOpacity,
    backgroundBlur: cleanBlur,
    appLogoScale: normalizeAppLogoScale(appearance.appLogoScale),
    seasonalEffect: normalizeSeasonalEffect(appearance.seasonalEffect),
    updatedBy: currentUser.uid,
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'appConfig', 'appearance'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export const ICON_HIDDEN_VALUE = 'none';

export const BUILTIN_APP_ICON_KEYS: readonly BuiltinAppIconKey[] = [
  'home',
  'quran',
  'listen',
  'library',
  'worship',
  'profile',
  'appLogo',
  'tafsir',
  'assistant',
  'qibla',
  'adhkar',
  'radios',
  'prayerTimes',
  'downloads',
  'appDownload',
] as const;

export const DEFAULT_NAV_ICONS: NavIconsConfig = {
  home: '',
  quran: '',
  listen: '',
  library: '',
  worship: '',
  profile: '',
  appLogo: '/assets/aistudio/1000510656_59c81d11.png',
  tafsir: '',
  assistant: '',
  qibla: '',
  adhkar: '',
  radios: '',
  prayerTimes: '',
  downloads: '',
  appDownload: '',
};

export function sanitizeIconUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (trimmed.toLowerCase() === ICON_HIDDEN_VALUE) {
    return ICON_HIDDEN_VALUE;
  }
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed.slice(0, 2048);
  }
  if (/^https:\/\/[^\s]+$/i.test(trimmed)) {
    return trimmed.replace(/^https:\/\//i, 'https://').slice(0, 2048);
  }
  const dataMatch = trimmed.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/i);
  if (dataMatch) {
    return `data:image/${dataMatch[1].toLowerCase()};base64,${dataMatch[2]}`.slice(0, 400000);
  }
  return '';
}

export function resolveAppIconSlot(
  navIcons: NavIconsConfig | undefined,
  customIcons: CustomIconRecord[] | undefined,
  targetKey: string,
  defaultUrl?: string
): { hidden: boolean; src: string } {
  const customMatch = customIcons?.find((c) => c.targetKey === targetKey);
  if (customMatch) {
    const clean = sanitizeIconUrl(customMatch.iconUrl || '');
    if (clean === ICON_HIDDEN_VALUE) {
      return { hidden: true, src: '' };
    }
    if (clean) {
      return { hidden: false, src: clean };
    }
  }

  if (navIcons && BUILTIN_APP_ICON_KEYS.includes(targetKey as BuiltinAppIconKey)) {
    const raw = navIcons[targetKey as BuiltinAppIconKey];
    if (typeof raw === 'string') {
      const clean = sanitizeIconUrl(raw);
      if (clean === ICON_HIDDEN_VALUE) {
        return { hidden: true, src: '' };
      }
      if (clean) {
        if (
          targetKey === 'appLogo' &&
          (clean === '/src/assets/images/nour_logo.png' || clean === '/nour-logo.png')
        ) {
          return { hidden: false, src: '/assets/aistudio/1000510656_59c81d11.png' };
        }
        return { hidden: false, src: clean };
      }
    }
  }

  const fallback =
    defaultUrl !== undefined
      ? defaultUrl
      : (DEFAULT_NAV_ICONS[targetKey as BuiltinAppIconKey] ?? '');
  return { hidden: false, src: fallback };
}

function buildNavIconsFromFields(rawFields: Record<string, string | undefined>): NavIconsConfig {
  const result: NavIconsConfig = {};
  for (const key of BUILTIN_APP_ICON_KEYS) {
    const rawVal = rawFields[key];
    if (typeof rawVal === 'string') {
      const sanitized = sanitizeIconUrl(rawVal);
      result[key] = sanitized || (DEFAULT_NAV_ICONS[key] ?? '');
    } else {
      result[key] = DEFAULT_NAV_ICONS[key] ?? '';
    }
  }
  return result;
}

async function fetchFirestoreRestNavIcons(): Promise<NavIconsConfig | null> {
  if (typeof fetch !== 'function') return null;
  const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${encodeURIComponent(
    firebaseConfig.firestoreDatabaseId
  )}/documents/appConfig/navIcons?key=${encodeURIComponent(firebaseConfig.apiKey)}`;
  try {
    const res = await fetch(endpoint);
    if (!res.ok) return null;
    const json = (await res.json()) as {
      fields?: Record<string, { stringValue?: string; timestampValue?: string } | undefined>;
    };
    const f = json?.fields;
    if (!f) return null;
    const rawMap: Record<string, string | undefined> = {};
    for (const key of BUILTIN_APP_ICON_KEYS) {
      rawMap[key] = f[key]?.stringValue;
    }
    return {
      ...buildNavIconsFromFields(rawMap),
      updatedBy: f.updatedBy?.stringValue,
      updatedAt: f.updatedAt?.timestampValue,
    };
  } catch {
    return null;
  }
}

export function subscribeToNavIcons(cb: (icons: NavIconsConfig) => void): () => void {
  let active = true;
  const syncRest = () => {
    void fetchFirestoreRestNavIcons().then((restIcons) => {
      if (active && restIcons) cb(restIcons);
    });
  };
  const stopSdk = subscribeSdkWithRecovery(() => {
    const ref = doc(db, 'appConfig', 'navIcons');
    return onSnapshot(
      ref,
      (snap) => {
        if (!active) return;
        if (!snap.exists()) {
          cb(DEFAULT_NAV_ICONS);
          return;
        }
        const d = snap.data() as Record<string, unknown>;
        const rawMap: Record<string, string | undefined> = {};
        for (const key of BUILTIN_APP_ICON_KEYS) {
          rawMap[key] = typeof d[key] === 'string' ? d[key] : undefined;
        }
        cb({
          ...buildNavIconsFromFields(rawMap),
          updatedBy: d.updatedBy ? String(d.updatedBy) : undefined,
          updatedAt: d.updatedAt instanceof Timestamp ? d.updatedAt.toDate().toISOString() : undefined,
        });
      },
      (error) => {
        console.warn('Nav icons subscription warning:', error);
      }
    );
  }, syncRest);
  return () => {
    active = false;
    stopSdk();
  };
}

export async function updateNavIcons(icons: NavIconsConfig): Promise<void> {
  const currentUser = await ensureFreshVerifiedAuthToken();
  const path = 'appConfig/navIcons';
  const payload: Record<string, unknown> = {
    updatedBy: currentUser.uid,
    updatedAt: serverTimestamp(),
  };
  for (const key of BUILTIN_APP_ICON_KEYS) {
    const raw = typeof icons[key] === 'string' ? icons[key]! : (DEFAULT_NAV_ICONS[key] ?? '');
    payload[key] = sanitizeIconUrl(raw);
  }
  try {
    await setDoc(doc(db, 'appConfig', 'navIcons'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

async function fetchFirestoreRestCustomIcons(): Promise<CustomIconRecord[] | null> {
  if (typeof fetch !== 'function') return null;
  const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${encodeURIComponent(
    firebaseConfig.firestoreDatabaseId
  )}/documents/customIcons?pageSize=200&key=${encodeURIComponent(firebaseConfig.apiKey)}`;
  try {
    const res = await fetch(endpoint);
    if (!res.ok) return null;
    const json = (await res.json()) as {
      documents?: Array<{
        name?: string;
        fields?: Record<string, { stringValue?: string; timestampValue?: string } | undefined>;
      }>;
    };
    const docs = json?.documents || [];
    return docs
      .map((item): CustomIconRecord | null => {
        const f = item.fields || {};
        const fallbackId = item.name ? item.name.split('/').pop() || '' : '';
        const iconId = String(f.iconId?.stringValue || fallbackId).trim();
        const targetKey = String(f.targetKey?.stringValue || '').trim();
        const labelAr = String(f.labelAr?.stringValue || targetKey).trim();
        const labelEn = String(f.labelEn?.stringValue || targetKey).trim();
        const iconUrl = sanitizeIconUrl(String(f.iconUrl?.stringValue || ''));
        if (!iconId || !targetKey || !iconUrl) return null;
        return {
          iconId,
          targetKey,
          labelAr,
          labelEn,
          iconUrl,
          ...(f.updatedBy?.stringValue ? { updatedBy: f.updatedBy.stringValue } : {}),
          ...(f.updatedAt?.timestampValue ? { updatedAt: f.updatedAt.timestampValue } : {}),
        };
      })
      .filter((x): x is CustomIconRecord => Boolean(x));
  } catch {
    return null;
  }
}

export function subscribeToCustomIcons(cb: (icons: CustomIconRecord[]) => void): () => void {
  let active = true;
  const syncRest = () => {
    void fetchFirestoreRestCustomIcons().then((restList) => {
      if (active && restList) cb(restList);
    });
  };
  const stopSdk = subscribeSdkWithRecovery(() => {
    const q = query(collection(db, 'customIcons'), where('iconId', '>=', ''));
    return onSnapshot(
      q,
      (snap) => {
        if (!active) return;
        const list: CustomIconRecord[] = [];
        snap.docs.forEach((d) => {
          const data = d.data();
          const iconId = String(data.iconId || d.id).trim();
          const targetKey = String(data.targetKey || '').trim();
          const iconUrl = sanitizeIconUrl(String(data.iconUrl || ''));
          if (!iconId || !targetKey || !iconUrl) return;
          list.push({
            iconId,
            targetKey,
            labelAr: String(data.labelAr || targetKey).trim().slice(0, 80),
            labelEn: String(data.labelEn || targetKey).trim().slice(0, 80),
            iconUrl,
            updatedBy: data.updatedBy ? String(data.updatedBy) : undefined,
            updatedAt: data.updatedAt instanceof Timestamp ? data.updatedAt.toDate().toISOString() : undefined,
          });
        });
        cb(list);
      },
      (error) => {
        console.warn('Custom icons subscription warning:', error);
      }
    );
  }, syncRest);
  return () => {
    active = false;
    stopSdk();
  };
}

export async function upsertCustomIcon(input: {
  iconId?: string;
  targetKey: string;
  labelAr: string;
  labelEn: string;
  iconUrl: string;
}): Promise<CustomIconRecord> {
  const currentUser = await ensureFreshVerifiedAuthToken();
  const cleanTarget = input.targetKey.trim().replace(/[^a-zA-Z0-9_.:-]/g, '').slice(0, 80);
  if (!cleanTarget) {
    throw new Error('Invalid target key (use letters, numbers, -, _, :, .)');
  }
  const cleanAr = (input.labelAr || cleanTarget).trim().slice(0, 80);
  const cleanEn = (input.labelEn || cleanTarget).trim().slice(0, 80);
  const safeIconUrl = sanitizeIconUrl(input.iconUrl);
  if (!safeIconUrl) {
    throw new Error('Invalid icon URL, base64 image, or "none" value');
  }
  const rawId =
    input.iconId?.trim().replace(/[^a-zA-Z0-9_-]/g, '') ||
    cleanTarget.replace(/[^a-zA-Z0-9_-]/g, '_');
  const iconId = (rawId || `icon_${Date.now().toString(36)}`).slice(0, 128);
  assertValidId(iconId);
  const path = `customIcons/${iconId}`;
  const ref = doc(db, 'customIcons', iconId);

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        targetKey: cleanTarget,
        labelAr: cleanAr,
        labelEn: cleanEn,
        iconUrl: safeIconUrl,
        updatedBy: currentUser.uid,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        iconId,
        targetKey: cleanTarget,
        labelAr: cleanAr,
        labelEn: cleanEn,
        iconUrl: safeIconUrl,
        updatedBy: currentUser.uid,
        updatedAt: serverTimestamp(),
      });
    }
    return {
      iconId,
      targetKey: cleanTarget,
      labelAr: cleanAr,
      labelEn: cleanEn,
      iconUrl: safeIconUrl,
      updatedBy: currentUser.uid,
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCustomIcon(iconId: string): Promise<void> {
  await ensureFreshVerifiedAuthToken();
  assertValidId(iconId);
  const path = `customIcons/${iconId}`;
  try {
    await deleteDoc(doc(db, 'customIcons', iconId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export const DEFAULT_APP_UPDATE_CONFIG: AppUpdateConfig = {
  enabled: false,
  forceUpdate: false,
  minVersion: CURRENT_APP_VERSION,
  latestVersion: CURRENT_APP_VERSION,
  minBuildNumber: CURRENT_BUILD_NUMBER,
  titleAr: 'يتوفر تحديث جديد لتطبيق نور',
  titleEn: 'A New Version of Nour Is Available',
  messageAr: 'يرجى تحديث التطبيق الآن للحصول على أحدث التحسينات والإضافات والمزايا.',
  messageEn: 'Please update Nour now to receive the latest improvements and features.',
  updateUrl: '',
};

export function sanitizeAppUpdateUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (/^https:\/\/[^\s]+$/i.test(trimmed)) {
    return trimmed.replace(/^https:\/\//i, 'https://').slice(0, 1000);
  }
  return '';
}

export function subscribeToAppUpdate(cb: (config: AppUpdateConfig) => void): () => void {
  let active = true;
  const syncRest = () => {
    void fetchFirestoreRestAppUpdate().then((restUpdate) => {
      if (active && restUpdate) cb(restUpdate);
    });
  };
  const stopSdk = subscribeSdkWithRecovery(() => {
    const ref = doc(db, 'appConfig', 'appUpdate');
    return onSnapshot(
      ref,
      (snap) => {
        if (!active) return;
        if (!snap.exists()) {
          cb(DEFAULT_APP_UPDATE_CONFIG);
          return;
        }
        const d = snap.data();
        const minBuildRaw = Number(d.minBuildNumber ?? CURRENT_BUILD_NUMBER);
        cb({
          enabled: Boolean(d.enabled),
          forceUpdate: Boolean(d.forceUpdate),
          minVersion: String(d.minVersion || CURRENT_APP_VERSION).slice(0, 32),
          latestVersion: String(d.latestVersion || CURRENT_APP_VERSION).slice(0, 32),
          minBuildNumber: Math.max(
            1,
            Math.min(1000000, Math.round(Number.isFinite(minBuildRaw) ? minBuildRaw : CURRENT_BUILD_NUMBER))
          ),
          titleAr: String(d.titleAr || DEFAULT_APP_UPDATE_CONFIG.titleAr).slice(0, 120),
          titleEn: String(d.titleEn || DEFAULT_APP_UPDATE_CONFIG.titleEn).slice(0, 120),
          messageAr: String(d.messageAr || DEFAULT_APP_UPDATE_CONFIG.messageAr).slice(0, 1000),
          messageEn: String(d.messageEn || DEFAULT_APP_UPDATE_CONFIG.messageEn).slice(0, 1000),
          updateUrl: sanitizeAppUpdateUrl(String(d.updateUrl || '')),
          updatedBy: d.updatedBy ? String(d.updatedBy) : undefined,
          updatedAt: d.updatedAt instanceof Timestamp ? d.updatedAt.toDate().toISOString() : undefined,
        });
      },
      (error) => {
        console.warn('App update subscription warning:', error);
      }
    );
  }, syncRest);
  return () => {
    active = false;
    stopSdk();
  };
}

export async function updateAppUpdateConfig(config: AppUpdateConfig): Promise<void> {
  const currentUser = await ensureFreshVerifiedAuthToken();
  const trimmedUrl = config.updateUrl.trim();
  const safeUrl = sanitizeAppUpdateUrl(trimmedUrl);
  if (trimmedUrl && !safeUrl) {
    throw new Error('Update URL must start with https://');
  }
  const minVer = config.minVersion.trim().slice(0, 32) || CURRENT_APP_VERSION;
  const latestVer = config.latestVersion.trim().slice(0, 32) || minVer;
  const minBuildRaw = Number(config.minBuildNumber);
  const minBuild = Math.trunc(
    Math.max(
      1,
      Math.min(1000000, Math.round(Number.isFinite(minBuildRaw) ? minBuildRaw : CURRENT_BUILD_NUMBER))
    )
  );
  const path = 'appConfig/appUpdate';
  const payload = {
    enabled: Boolean(config.enabled),
    forceUpdate: Boolean(config.forceUpdate),
    minVersion: minVer,
    latestVersion: latestVer,
    minBuildNumber: minBuild,
    titleAr: (config.titleAr.trim() || DEFAULT_APP_UPDATE_CONFIG.titleAr).slice(0, 120),
    titleEn: (config.titleEn.trim() || DEFAULT_APP_UPDATE_CONFIG.titleEn).slice(0, 120),
    messageAr: (config.messageAr.trim() || DEFAULT_APP_UPDATE_CONFIG.messageAr).slice(0, 1000),
    messageEn: (config.messageEn.trim() || DEFAULT_APP_UPDATE_CONFIG.messageEn).slice(0, 1000),
    updateUrl: safeUrl,
    updatedBy: currentUser.uid,
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'appConfig', 'appUpdate'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export const DEFAULT_APP_DOWNLOAD_CONFIG: AppDownloadConfig = {
  enabled: false,
  sourceType: 'link',
  downloadUrl: '',
  packageId: '',
  fileName: '',
  fileSizeBytes: 0,
  totalChunks: 0,
  versionLabel: CURRENT_APP_VERSION,
  notesAr: 'حمّل تطبيق نور للأندرويد للحصول على التجربة الكاملة مع إشعارات الأذان وودجت الشاشة الرئيسية.',
  notesEn: 'Download the Nour Android app for the complete experience with Adhan alerts and home screen widget.',
};

export function sanitizeAppDownloadHttpsUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (/^https:\/\/[^\s]+$/i.test(trimmed)) {
    return trimmed.replace(/^https:\/\//i, 'https://').slice(0, 1000);
  }
  return '';
}

export function sanitizeAppDownloadUrl(rawUrl: string): string {
  const httpsUrl = sanitizeAppDownloadHttpsUrl(rawUrl);
  if (httpsUrl) return httpsUrl;
  const trimmed = rawUrl.trim();
  if (/^\/(?!\/)[^\s]+$/.test(trimmed)) {
    return trimmed.slice(0, 1000);
  }
  return '';
}

export function isAppDownloadAvailable(config: AppDownloadConfig): boolean {
  if (!config.enabled) return false;
  return Boolean(sanitizeAppDownloadUrl(config.downloadUrl));
}

export function subscribeToAppDownload(cb: (config: AppDownloadConfig) => void): () => void {
  let active = true;
  const syncRest = () => {
    void fetchFirestoreRestAppDownload().then((restConfig) => {
      if (active && restConfig) cb(restConfig);
    });
  };
  const stopSdk = subscribeSdkWithRecovery(() => {
    const ref = doc(db, 'appConfig', 'appDownload');
    return onSnapshot(
      ref,
      (snap) => {
        if (!active) return;
        if (!snap.exists()) {
          cb(DEFAULT_APP_DOWNLOAD_CONFIG);
          return;
        }
        const d = snap.data();
        cb({
          enabled: Boolean(d.enabled),
          sourceType: 'link',
          downloadUrl: sanitizeAppDownloadUrl(String(d.downloadUrl || '')),
          packageId: '',
          fileName: '',
          fileSizeBytes: 0,
          totalChunks: 0,
          versionLabel: String(d.versionLabel || CURRENT_APP_VERSION).slice(0, 32),
          notesAr: String(d.notesAr ?? DEFAULT_APP_DOWNLOAD_CONFIG.notesAr).slice(0, 500),
          notesEn: String(d.notesEn ?? DEFAULT_APP_DOWNLOAD_CONFIG.notesEn).slice(0, 500),
          updatedBy: d.updatedBy ? String(d.updatedBy) : undefined,
          updatedAt: d.updatedAt instanceof Timestamp ? d.updatedAt.toDate().toISOString() : undefined,
        });
      },
      (error) => {
        console.warn('App download subscription warning:', error);
      }
    );
  }, syncRest);
  return () => {
    active = false;
    stopSdk();
  };
}

export async function updateAppDownloadConfig(config: AppDownloadConfig): Promise<void> {
  const currentUser = await ensureFreshVerifiedAuthToken();
  const trimmedUrl = config.downloadUrl.trim();
  const safeUrl = sanitizeAppDownloadHttpsUrl(trimmedUrl);
  if (config.enabled && !safeUrl) {
    throw new Error('Download URL must start with https://');
  }
  if (trimmedUrl && !safeUrl) {
    throw new Error('Download URL must start with https://');
  }
  const path = 'appConfig/appDownload';
  const payload = {
    enabled: Boolean(config.enabled),
    sourceType: 'link' as AppDownloadSourceType,
    downloadUrl: safeUrl,
    packageId: '',
    fileName: '',
    fileSizeBytes: 0,
    totalChunks: 0,
    versionLabel: (config.versionLabel.trim() || CURRENT_APP_VERSION).slice(0, 32),
    notesAr: config.notesAr.trim().slice(0, 500),
    notesEn: config.notesEn.trim().slice(0, 500),
    updatedBy: currentUser.uid,
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'appConfig', 'appDownload'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function downloadAppFromConfig(
  config: AppDownloadConfig,
  onProgress?: (pct: number) => void
): Promise<void> {
  if (typeof window === 'undefined') return;
  const safeUrl = sanitizeAppDownloadUrl(config.downloadUrl);
  if (!safeUrl) {
    throw new Error('Download link is unavailable');
  }
  onProgress?.(100);
  if (Capacitor.isNativePlatform()) {
    await openExternalBrowserUrl(safeUrl);
    return;
  }
  const anchor = document.createElement('a');
  anchor.href = safeUrl;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

export const ADMIN_PERMISSION_SCOPES: readonly {
  key: AdminPermissionScope;
  labelAr: string;
  labelEn: string;
  descAr: string;
  descEn: string;
}[] = [
  {
    key: 'analytics',
    labelAr: 'التحليلات والزيارات',
    labelEn: 'Analytics & Visits',
    descAr: 'عرض إحصائيات الزوار والدول والأجهزة',
    descEn: 'View visitor, country, and device telemetry',
  },
  {
    key: 'communications',
    labelAr: 'الإشعارات والاستبيانات',
    labelEn: 'Notifications & Surveys',
    descAr: 'بث إشعارات التطبيق وإدارة الاستبيانات',
    descEn: 'Broadcast notifications and manage surveys',
  },
  {
    key: 'releases',
    labelAr: 'التحديثات والإصدارات',
    labelEn: 'Releases & Downloads',
    descAr: 'إدارة التحديثات الإجبارية وروابط التحميل والـ APK',
    descEn: 'Manage force updates, download links, and releases',
  },
  {
    key: 'prayer',
    labelAr: 'منبه وصوت الصلاة',
    labelEn: 'Prayer Audio Sync',
    descAr: 'التحكم بتوجيهات الأذان وملفات الصوت الموحدة',
    descEn: 'Control prayer reminders and synced audio alerts',
  },
  {
    key: 'ai',
    labelAr: 'توجيهات AI ومساعد المشرف',
    labelEn: 'AI & Copilot',
    descAr: 'إعدادات رفيق نور ومساعد المشرف الذكي',
    descEn: 'Configure Nour AI companion and admin copilot',
  },
  {
    key: 'reciters',
    labelAr: 'صور القراء',
    labelEn: 'Reciter Portraits',
    descAr: 'تحديث صور القراء والبحث التلقائي عنها',
    descEn: 'Manage and auto-search reciter portraits',
  },
  {
    key: 'appearance',
    labelAr: 'المظهر والأيقونات والمنصات',
    labelEn: 'Appearance & Icons',
    descAr: 'الخلفية والأيقونات والمنصات الرسمية والطباعة',
    descEn: 'Background, icons, official links, and stationery',
  },
  {
    key: 'support',
    labelAr: 'تذاكر الدعم المباشر',
    labelEn: 'Support Desk',
    descAr: 'عرض تذاكر المستخدمين والرد عليها (حساس للخصوصية)',
    descEn: 'View and reply to user support tickets (PII access)',
  },
];

export const FULL_ROOT_ADMIN_PERMISSIONS: AdminPermissionMap = {
  appearance: true,
  reciters: true,
  prayer: true,
  releases: true,
  communications: true,
  ai: true,
  support: true,
  analytics: true,
};

export const DEFAULT_LEGACY_COADMIN_PERMISSIONS: AdminPermissionMap = {
  appearance: true,
  reciters: true,
  prayer: true,
  releases: true,
  communications: true,
  ai: true,
  support: false,
  analytics: true,
};

export const ADMIN_ROLE_PRESETS: readonly {
  id: AdminRolePreset;
  labelAr: string;
  labelEn: string;
  permissions: AdminPermissionMap;
}[] = [
  {
    id: 'full_ops',
    labelAr: 'مشرف عمليات شامل (بدون تذاكر)',
    labelEn: 'Full Ops (No Support PII)',
    permissions: { ...DEFAULT_LEGACY_COADMIN_PERMISSIONS },
  },
  {
    id: 'content_editor',
    labelAr: 'محرر المظهر والقراء والإشعارات',
    labelEn: 'Content & Appearance Editor',
    permissions: {
      appearance: true,
      reciters: true,
      prayer: false,
      releases: false,
      communications: true,
      ai: false,
      support: false,
      analytics: true,
    },
  },
  {
    id: 'release_manager',
    labelAr: 'مدير الإصدارات والصلاة',
    labelEn: 'Release & Prayer Manager',
    permissions: {
      appearance: false,
      reciters: false,
      prayer: true,
      releases: true,
      communications: true,
      ai: false,
      support: false,
      analytics: true,
    },
  },
  {
    id: 'support_agent',
    labelAr: 'مختص الدعم والتذاكر',
    labelEn: 'Support Agent',
    permissions: {
      appearance: false,
      reciters: false,
      prayer: false,
      releases: false,
      communications: false,
      ai: false,
      support: true,
      analytics: false,
    },
  },
  {
    id: 'analyst',
    labelAr: 'محلل إحصائيات فقط',
    labelEn: 'Analytics Viewer',
    permissions: {
      appearance: false,
      reciters: false,
      prayer: false,
      releases: false,
      communications: false,
      ai: false,
      support: false,
      analytics: true,
    },
  },
];

export function normalizeAdminPermissions(
  raw?: Partial<Record<string, unknown>> | null,
  fallbackIfMissing: AdminPermissionMap = DEFAULT_LEGACY_COADMIN_PERMISSIONS
): AdminPermissionMap {
  if (!raw || typeof raw !== 'object') {
    return { ...fallbackIfMissing };
  }
  return {
    appearance: Boolean(raw.appearance),
    reciters: Boolean(raw.reciters),
    prayer: Boolean(raw.prayer),
    releases: Boolean(raw.releases),
    communications: Boolean(raw.communications),
    ai: Boolean(raw.ai),
    support: Boolean(raw.support),
    analytics: Boolean(raw.analytics),
  };
}

export function getPresetAdminPermissions(preset: AdminRolePreset): AdminPermissionMap {
  const found = ADMIN_ROLE_PRESETS.find((p) => p.id === preset);
  return found ? { ...found.permissions } : { ...DEFAULT_LEGACY_COADMIN_PERMISSIONS };
}

function normalizeRolePreset(raw: unknown): AdminRolePreset {
  if (
    raw === 'full_ops' ||
    raw === 'content_editor' ||
    raw === 'release_manager' ||
    raw === 'support_agent' ||
    raw === 'analyst' ||
    raw === 'custom'
  ) {
    return raw;
  }
  return 'full_ops';
}

export interface CurrentAdminAccessState {
  isRootAdmin: boolean;
  isActiveAdmin: boolean;
  suspended: boolean;
  rolePreset: AdminRolePreset;
  permissions: AdminPermissionMap;
}

export async function fetchCurrentAdminRole(
  user: User | null
): Promise<CurrentAdminAccessState> {
  const empty: CurrentAdminAccessState = {
    isRootAdmin: false,
    isActiveAdmin: false,
    suspended: false,
    rolePreset: 'custom',
    permissions: {
      appearance: false,
      reciters: false,
      prayer: false,
      releases: false,
      communications: false,
      ai: false,
      support: false,
      analytics: false,
    },
  };
  if (!user || !user.emailVerified) return empty;
  if ((user.email || '').trim().toLowerCase() === ROOT_ADMIN_EMAIL.toLowerCase()) {
    return {
      isRootAdmin: true,
      isActiveAdmin: true,
      suspended: false,
      rolePreset: 'full_ops',
      permissions: { ...FULL_ROOT_ADMIN_PERMISSIONS },
    };
  }
  try {
    assertValidId(user.uid);
    const snap = await getDoc(doc(db, 'admins', user.uid));
    if (!snap.exists()) return empty;
    const data = snap.data() as Record<string, unknown>;
    const suspended = data.suspended === true;
    const permissions = normalizeAdminPermissions(
      (data.permissions as Record<string, unknown> | undefined) ?? null,
      DEFAULT_LEGACY_COADMIN_PERMISSIONS
    );
    return {
      isRootAdmin: false,
      isActiveAdmin: !suspended,
      suspended,
      rolePreset: normalizeRolePreset(data.rolePreset),
      permissions: suspended ? empty.permissions : permissions,
    };
  } catch {
    return empty;
  }
}

export async function checkIsAdmin(user: User | null): Promise<boolean> {
  const access = await fetchCurrentAdminRole(user);
  return access.isActiveAdmin;
}

function inferRegionFallback(): { country: string; countryCode: string; city: string } {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  const tzCity = tz.includes('/') ? tz.split('/').pop()?.replace(/_/g, ' ') || '' : '';
  const tzMap: Record<string, { country: string; code: string }> = {
    'Asia/Riyadh': { country: 'Saudi Arabia', code: 'SA' },
    'Asia/Dubai': { country: 'United Arab Emirates', code: 'AE' },
    'Asia/Kuwait': { country: 'Kuwait', code: 'KW' },
    'Asia/Qatar': { country: 'Qatar', code: 'QA' },
    'Asia/Bahrain': { country: 'Bahrain', code: 'BH' },
    'Asia/Muscat': { country: 'Oman', code: 'OM' },
    'Asia/Amman': { country: 'Jordan', code: 'JO' },
    'Asia/Baghdad': { country: 'Iraq', code: 'IQ' },
    'Asia/Beirut': { country: 'Lebanon', code: 'LB' },
    'Asia/Damascus': { country: 'Syria', code: 'SY' },
    'Asia/Gaza': { country: 'Palestine', code: 'PS' },
    'Africa/Cairo': { country: 'Egypt', code: 'EG' },
    'Africa/Casablanca': { country: 'Morocco', code: 'MA' },
    'Africa/Algiers': { country: 'Algeria', code: 'DZ' },
    'Africa/Tunis': { country: 'Tunisia', code: 'TN' },
    'Africa/Tripoli': { country: 'Libya', code: 'LY' },
    'Africa/Khartoum': { country: 'Sudan', code: 'SD' },
    'Europe/Istanbul': { country: 'Turkey', code: 'TR' },
    'Asia/Jakarta': { country: 'Indonesia', code: 'ID' },
    'Asia/Kuala_Lumpur': { country: 'Malaysia', code: 'MY' },
    'Asia/Karachi': { country: 'Pakistan', code: 'PK' },
    'Europe/London': { country: 'United Kingdom', code: 'GB' },
    'Europe/Paris': { country: 'France', code: 'FR' },
    'Europe/Berlin': { country: 'Germany', code: 'DE' },
  };
  if (tzMap[tz]) {
    return { country: tzMap[tz].country, countryCode: tzMap[tz].code, city: tzCity };
  }
  const localeParts = (navigator.language || 'ar-SA').split('-');
  const code = (localeParts[1] || 'XX').toUpperCase().slice(0, 4);
  return { country: tzCity || 'Global', countryCode: code.length >= 2 ? code : 'XX', city: tzCity };
}

async function resolveGeoLocation(): Promise<{ country: string; countryCode: string; city: string }> {
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 2800);
    const res = await fetch('https://get.geojs.io/v1/ip/geo.json', { signal: controller.signal });
    window.clearTimeout(timer);
    if (res.ok) {
      const data = await res.json();
      if (data?.country && data?.country_code) {
        return {
          country: String(data.country).slice(0, 80),
          countryCode: String(data.country_code).toUpperCase().slice(0, 8),
          city: String(data.city || '').slice(0, 80),
        };
      }
    }
  } catch {
    // Fallback to next provider
  }

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 2800);
    const res = await fetch('https://ipwho.is/?fields=country,country_code,city', { signal: controller.signal });
    window.clearTimeout(timer);
    if (res.ok) {
      const data = await res.json();
      if (data?.country && data?.country_code) {
        return {
          country: String(data.country).slice(0, 80),
          countryCode: String(data.country_code).toUpperCase().slice(0, 8),
          city: String(data.city || '').slice(0, 80),
        };
      }
    }
  } catch {
    // Fallback to timezone-based region
  }

  return inferRegionFallback();
}

export async function recordSiteVisit(lang: Language): Promise<void> {
  try {
    const sdkReachable = await ensureFirestoreSdkReachable(false);
    if (!sdkReachable) return;
    const visitSessionKey = `nour_visit_logged_${CURRENT_APP_VERSION}_${CURRENT_BUILD_NUMBER}`;
    if (sessionStorage.getItem(visitSessionKey) === '1') return;
    sessionStorage.setItem(visitSessionKey, '1');

    const w = typeof window !== 'undefined' ? window.innerWidth : 1200;
    const deviceType: 'mobile' | 'tablet' | 'desktop' =
      w < 768 ? 'mobile' : w < 1024 ? 'tablet' : 'desktop';

    const geo = await resolveGeoLocation();
    const visitId = `v_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const rawPath = (typeof window !== 'undefined' ? window.location.pathname : '/') || '/';

    await setDoc(doc(db, 'visits', visitId), {
      visitId,
      country: geo.country || 'Unknown',
      countryCode: geo.countryCode.length >= 2 ? geo.countryCode : 'XX',
      city: geo.city || '',
      deviceType,
      language: lang,
      path: rawPath.slice(0, 120),
      appVersion: CURRENT_APP_VERSION.slice(0, 32),
      buildNumber: CURRENT_BUILD_NUMBER,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking telemetry: allow reading/listening even if blocked offline
  }
}

export async function fetchAdminAnalytics(): Promise<{
  visits: VisitRecord[];
  totalRegisteredUsers: number;
  canViewUsersCount: boolean;
}> {
  const currentUser = await ensureFreshVerifiedAuthToken();
  const visitsPath = 'visits';
  const isRoot = (currentUser.email || '').trim().toLowerCase() === ROOT_ADMIN_EMAIL.toLowerCase();
  try {
    const visitsSnap = await getDocs(
      query(collection(db, 'visits'), orderBy('createdAt', 'desc'), limit(500))
    );

    let totalRegisteredUsers = 0;
    if (isRoot) {
      try {
        const usersSnap = await getDocs(query(collection(db, 'users'), limit(500)));
        totalRegisteredUsers = usersSnap.size;
      } catch {
        totalRegisteredUsers = 0;
      }
    }

    const visits: VisitRecord[] = visitsSnap.docs.map((d) => {
      const data = d.data();
      const ts = data.createdAt instanceof Timestamp ? data.createdAt.toDate().toISOString() : new Date().toISOString();
      const appVersion =
        typeof data.appVersion === 'string' && data.appVersion.trim()
          ? data.appVersion.trim().slice(0, 32)
          : undefined;
      const buildNumber =
        typeof data.buildNumber === 'number' && Number.isFinite(data.buildNumber) && data.buildNumber >= 1
          ? Math.round(data.buildNumber)
          : undefined;
      return {
        visitId: String(data.visitId || d.id),
        country: String(data.country || 'Unknown'),
        countryCode: String(data.countryCode || 'XX'),
        city: String(data.city || ''),
        deviceType: data.deviceType === 'mobile' || data.deviceType === 'tablet' ? data.deviceType : 'desktop',
        language: data.language === 'en' ? 'en' : 'ar',
        path: String(data.path || '/'),
        ...(appVersion ? { appVersion } : {}),
        ...(buildNumber !== undefined ? { buildNumber } : {}),
        createdAt: ts,
      };
    });

    return {
      visits,
      totalRegisteredUsers,
      canViewUsersCount: isRoot,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, visitsPath);
  }
}

export async function deleteVisitRecord(visitId: string): Promise<void> {
  await ensureFreshVerifiedAuthToken();
  assertValidId(visitId);
  const path = `visits/${visitId}`;
  try {
    await deleteDoc(doc(db, 'visits', visitId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchAdminUsersList(): Promise<RegisteredUserSummary[]> {
  await ensureFreshVerifiedAuthToken();
  const path = 'users';
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(300)));
    return snap.docs
      .map((d) => {
        const data = d.data();
        const createdAt =
          data.createdAt instanceof Timestamp ? data.createdAt.toDate().toISOString() : undefined;
        return {
          uid: String(data.uid || d.id),
          displayName: String(data.displayName || 'مستخدم نور'),
          email: data.email ? String(data.email) : undefined,
          language: data.language === 'en' ? 'en' : 'ar',
          streakDays: Number(data.streakDays || 0),
          lastReadPage: Number(data.lastReadPage || 1),
          khatmaCurrentPage: Number(data.khatmaCurrentPage || 1),
          khatmaTargetDays: Number(data.khatmaTargetDays || 30),
          createdAt,
        } satisfies RegisteredUserSummary;
      })
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAdminRoles(): Promise<AdminRoleRecord[]> {
  await ensureFreshVerifiedAuthToken();
  const path = 'admins';
  try {
    const snap = await getDocs(collection(db, 'admins'));
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      const createdAt =
        data.createdAt instanceof Timestamp ? data.createdAt.toDate().toISOString() : new Date().toISOString();
      const updatedAt =
        data.updatedAt instanceof Timestamp ? data.updatedAt.toDate().toISOString() : undefined;
      return {
        uid: String(data.uid || d.id),
        email: String(data.email || ''),
        addedBy: String(data.addedBy || ''),
        rolePreset: normalizeRolePreset(data.rolePreset),
        permissions: normalizeAdminPermissions(
          (data.permissions as Record<string, unknown> | undefined) ?? null,
          DEFAULT_LEGACY_COADMIN_PERMISSIONS
        ),
        suspended: data.suspended === true,
        createdAt,
        updatedAt,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addAdminRole(
  uid: string,
  email: string,
  options?: {
    rolePreset?: AdminRolePreset;
    permissions?: AdminPermissionMap;
  }
): Promise<void> {
  const currentUser = await ensureFreshVerifiedAuthToken();
  const cleanUid = uid.trim();
  const cleanEmail = email.trim().toLowerCase();
  assertValidId(cleanUid);
  if (!cleanEmail || !cleanEmail.includes('@') || cleanEmail.length > 160) {
    throw new Error('Invalid email address');
  }
  const preset = normalizeRolePreset(options?.rolePreset || 'full_ops');
  const permissions = normalizeAdminPermissions(
    options?.permissions ?? getPresetAdminPermissions(preset)
  );
  const path = `admins/${cleanUid}`;
  try {
    await setDoc(doc(db, 'admins', cleanUid), {
      uid: cleanUid,
      email: cleanEmail,
      addedBy: currentUser.uid,
      rolePreset: preset,
      permissions,
      suspended: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAdminRolePermissions(
  uid: string,
  input: {
    rolePreset: AdminRolePreset;
    permissions: AdminPermissionMap;
    suspended: boolean;
  }
): Promise<void> {
  await ensureFreshVerifiedAuthToken();
  const cleanUid = uid.trim();
  assertValidId(cleanUid);
  const path = `admins/${cleanUid}`;
  try {
    await updateDoc(doc(db, 'admins', cleanUid), {
      rolePreset: normalizeRolePreset(input.rolePreset),
      permissions: normalizeAdminPermissions(input.permissions),
      suspended: Boolean(input.suspended),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeAdminRole(uid: string): Promise<void> {
  await ensureFreshVerifiedAuthToken();
  assertValidId(uid);
  const path = `admins/${uid}`;
  try {
    await deleteDoc(doc(db, 'admins', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function sanitizeReciterPhotoUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length < 8) return '';
  if (/^https:\/\/[^\s]+$/i.test(trimmed)) {
    return trimmed.replace(/^https:\/\//i, 'https://').slice(0, 1000);
  }
  const dataMatch = trimmed.match(/^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/i);
  if (dataMatch) {
    const normalized = `data:image/${dataMatch[1].toLowerCase()};base64,${dataMatch[2]}`;
    if (normalized.length <= 180000) return normalized;
    return '';
  }
  return '';
}

export function subscribeToReciterPortraits(
  cb: (portraits: Record<number, string>) => void
): () => void {
  let active = true;
  const stopSdk = subscribeSdkWithRecovery(() => {
    const q = query(collection(db, 'reciterPortraits'), where('reciterId', '>=', 1));
    return onSnapshot(
      q,
      (snap) => {
        if (!active) return;
        const nextMap: Record<number, string> = {};
        snap.docs.forEach((d) => {
          const data = d.data();
          const reciterId = Number(data.reciterId || d.id);
          const safeUrl = sanitizeReciterPhotoUrl(String(data.photoUrl || ''));
          if (Number.isInteger(reciterId) && reciterId >= 1 && safeUrl) {
            nextMap[reciterId] = safeUrl;
          }
        });
        cb(nextMap);
      },
      (error) => {
        console.warn('Reciter portraits subscription warning:', error);
      }
    );
  });
  return () => {
    active = false;
    stopSdk();
  };
}

export async function upsertReciterPortrait(reciterId: number, rawPhotoUrl: string): Promise<string> {
  const currentUser = await ensureFreshVerifiedAuthToken();
  const cleanId = Math.round(Number(reciterId));
  if (!Number.isInteger(cleanId) || cleanId < 1 || cleanId > 100000) {
    throw new Error('Invalid reciter ID');
  }
  const safeUrl = sanitizeReciterPhotoUrl(rawPhotoUrl);
  if (!safeUrl) {
    throw new Error('Invalid HTTPS URL or unsupported/oversized image file');
  }
  const docId = String(cleanId);
  assertValidId(docId);
  const path = `reciterPortraits/${docId}`;
  const ref = doc(db, 'reciterPortraits', docId);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        photoUrl: safeUrl,
        updatedBy: currentUser.uid,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        reciterId: cleanId,
        photoUrl: safeUrl,
        updatedBy: currentUser.uid,
        updatedAt: serverTimestamp(),
      });
    }
    return safeUrl;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteReciterPortrait(reciterId: number): Promise<void> {
  await ensureFreshVerifiedAuthToken();
  const cleanId = Math.round(Number(reciterId));
  const docId = String(cleanId);
  assertValidId(docId);
  const path = `reciterPortraits/${docId}`;
  try {
    await deleteDoc(doc(db, 'reciterPortraits', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updateUserDisplayName(displayName: string): Promise<string> {
  const cleanName = displayName.trim().slice(0, 80);
  if (!cleanName) {
    throw new Error('Display name cannot be empty');
  }
  if (auth.currentUser) {
    try {
      await updateProfile(auth.currentUser, { displayName: cleanName });
    } catch {
      // Non-fatal if provider profile update fails offline
    }
    if (auth.currentUser.emailVerified) {
      await syncUserProfilePatch(auth.currentUser.uid, { displayName: cleanName });
    }
  }
  return cleanName;
}

export function countWords(text: string): number {
  const cleaned = text.trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

export async function getCurrentFirebaseIdToken(forceRefresh = false): Promise<string | null> {
  const user = auth.currentUser;
  if (!user) return null;
  try {
    return await user.getIdToken(forceRefresh);
  } catch {
    return null;
  }
}

function generateSupportTicketNumber(): string {
  const timeTail = Date.now().toString().slice(-4);
  const randTail = String(Math.floor(10 + Math.random() * 90));
  return `NOUR-${timeTail}${randTail}`;
}

function mapSupportTicketDoc(id: string, d: Record<string, unknown>): SupportTicket {
  const createdAt =
    d.createdAt instanceof Timestamp ? d.createdAt.toDate().toISOString() : new Date().toISOString();
  const updatedAt =
    d.updatedAt instanceof Timestamp ? d.updatedAt.toDate().toISOString() : createdAt;
  const fallbackNumber = `NOUR-${id.replace(/[^a-zA-Z0-9]/g, '').slice(-6).toUpperCase() || '100001'}`;
  const rawTicketNumber = typeof d.ticketNumber === 'string' ? d.ticketNumber.trim() : '';
  return {
    id,
    ticketNumber: rawTicketNumber || fallbackNumber,
    uid: String(d.uid || ''),
    userName: String(d.userName || 'مستخدم نور'),
    userEmail: String(d.userEmail || ''),
    category: (d.category as SupportTicketCategory) || 'technical',
    title: String(d.title || ''),
    description: String(d.description || ''),
    wordCount: Number(d.wordCount || countWords(String(d.description || ''))),
    status: (d.status as SupportTicketStatus) || 'open',
    lastMessagePreview: String(d.lastMessagePreview || ''),
    lastSenderRole: d.lastSenderRole === 'admin' ? 'admin' : 'user',
    closedBy: d.closedBy ? String(d.closedBy) : undefined,
    createdAt,
    updatedAt,
  };
}

export async function createSupportTicket(input: {
  category: SupportTicketCategory;
  title: string;
  description: string;
  userName?: string;
  autoEscalated?: boolean;
}): Promise<{ ticketId: string; ticketNumber: string }> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Verified authentication is required to open a support ticket.');
  }
  assertValidId(user.uid);
  const rawTitle = input.title.trim();
  const cleanTitle = (rawTitle.length >= 3 ? rawTitle : 'طلب دعم عبر المساعد الذكي').slice(0, 160);
  let cleanDesc = input.description.trim().slice(0, 5000);
  if (input.autoEscalated && cleanDesc.length < 50) {
    cleanDesc = `${cleanDesc} — تم فهم المشكلة وتحويلها تلقائياً من محادثة رفيق نور للمشرف للمتابعة والرد المباشر.`
      .trim()
      .slice(0, 5000);
  }
  const words = Math.max(1, countWords(cleanDesc));

  if (cleanTitle.length < 3) {
    throw new Error('Ticket title must be at least 3 characters.');
  }
  if (cleanDesc.length < 50) {
    throw new Error('Support ticket description must be at least 50 characters.');
  }

  const ticketId = `tkt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  assertValidId(ticketId);
  const ticketNumber = generateSupportTicketNumber();
  const ticketPath = `supportTickets/${ticketId}`;
  const senderName = (input.userName || user.displayName || 'مستخدم نور').trim().slice(0, 80);

  try {
    await setDoc(doc(db, 'supportTickets', ticketId), {
      id: ticketId,
      ticketNumber,
      uid: user.uid,
      userName: senderName || 'مستخدم نور',
      userEmail: (user.email || '').slice(0, 160),
      category: input.category,
      title: cleanTitle,
      description: cleanDesc,
      wordCount: words,
      status: 'open',
      lastMessagePreview: cleanDesc.slice(0, 180),
      lastSenderRole: 'user',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const firstMsgId = `msg_${Date.now().toString(36)}_init`;
    assertValidId(firstMsgId);
    await setDoc(doc(db, 'supportTickets', ticketId, 'messages', firstMsgId), {
      id: firstMsgId,
      ticketId,
      ticketOwnerUid: user.uid,
      senderUid: user.uid,
      senderName: senderName || 'مستخدم نور',
      senderRole: 'user',
      text: cleanDesc.slice(0, 3000),
      createdAt: serverTimestamp(),
    });

    return { ticketId, ticketNumber };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, ticketPath);
  }
}

export function subscribeToUserSupportTickets(
  uid: string,
  cb: (tickets: SupportTicket[]) => void,
  onError?: (err: Error) => void
): () => void {
  if (!auth.currentUser) {
    cb([]);
    return () => {};
  }
  assertValidId(uid);
  const q = query(collection(db, 'supportTickets'), where('uid', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => mapSupportTicketDoc(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      cb(items);
    },
    (err) => {
      console.warn('User support tickets subscription warning:', err);
      onError?.(err);
    }
  );
}

export function subscribeToAllSupportTickets(
  cb: (tickets: SupportTicket[]) => void,
  onError?: (err: Error) => void
): () => void {
  if (!auth.currentUser || !auth.currentUser.emailVerified) {
    cb([]);
    return () => {};
  }
  const q = query(collection(db, 'supportTickets'), orderBy('updatedAt', 'desc'), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) =>
        mapSupportTicketDoc(d.id, d.data() as Record<string, unknown>)
      );
      cb(items);
    },
    (err) => {
      console.warn('Admin support tickets subscription warning:', err);
      onError?.(err);
    }
  );
}

export function subscribeToTicketMessages(
  ticketId: string,
  cb: (messages: SupportMessage[]) => void,
  onError?: (err: Error) => void
): () => void {
  if (!auth.currentUser) {
    cb([]);
    return () => {};
  }
  assertValidId(ticketId);
  const q = query(collection(db, 'supportTickets', ticketId, 'messages'), orderBy('createdAt', 'asc'));
  return onSnapshot(
    q,
    (snap) => {
      const msgs: SupportMessage[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id || d.id),
          ticketId: String(data.ticketId || ticketId),
          ticketOwnerUid: String(data.ticketOwnerUid || ''),
          senderUid: String(data.senderUid || ''),
          senderName: String(data.senderName || ''),
          senderRole: data.senderRole === 'admin' ? 'admin' : 'user',
          text: String(data.text || ''),
          createdAt:
            data.createdAt instanceof Timestamp
              ? data.createdAt.toDate().toISOString()
              : new Date().toISOString(),
        };
      });
      cb(msgs);
    },
    (err) => {
      console.warn('Support ticket messages subscription warning:', err);
      onError?.(err);
    }
  );
}

export async function sendSupportMessage(input: {
  ticketId: string;
  ticketOwnerUid: string;
  senderRole: 'user' | 'admin';
  senderName: string;
  text: string;
}): Promise<void> {
  const user = await ensureFreshVerifiedAuthToken();
  assertValidId(input.ticketId);
  assertValidId(input.ticketOwnerUid);
  const cleanText = input.text.trim().slice(0, 3000);
  if (!cleanText) {
    throw new Error('Message cannot be empty.');
  }

  const msgId = `msg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  assertValidId(msgId);
  const path = `supportTickets/${input.ticketId}/messages/${msgId}`;

  try {
    await setDoc(doc(db, 'supportTickets', input.ticketId, 'messages', msgId), {
      id: msgId,
      ticketId: input.ticketId,
      ticketOwnerUid: input.ticketOwnerUid,
      senderUid: user.uid,
      senderName: (input.senderName || user.displayName || (input.senderRole === 'admin' ? 'إدارة نور' : 'مستخدم نور')).slice(0, 80),
      senderRole: input.senderRole,
      text: cleanText,
      createdAt: serverTimestamp(),
    });

    const ticketRef = doc(db, 'supportTickets', input.ticketId);
    const parentPatch: Record<string, unknown> = {
      lastMessagePreview: cleanText.slice(0, 200),
      lastSenderRole: input.senderRole,
      updatedAt: serverTimestamp(),
    };
    if (input.senderRole === 'admin') {
      parentPatch.status = 'answered';
    }
    await updateDoc(ticketRef, parentPatch);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateSupportTicketStatus(
  ticketId: string,
  status: SupportTicketStatus
): Promise<void> {
  const user = await ensureFreshVerifiedAuthToken();
  assertValidId(ticketId);
  const path = `supportTickets/${ticketId}`;
  try {
    await updateDoc(doc(db, 'supportTickets', ticketId), {
      status,
      closedBy: status === 'closed' ? user.uid : '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

const VALID_REMOTE_SOUND_MODES: ReadonlySet<RemotePrayerSoundMode> = new Set([
  'athan_makkah',
  'athan_madinah',
  'athan_aqsa',
  'athan_egypt',
  'athan_fajr',
  'chime',
  'silent',
]);

export const PRAYER_REMINDER_SLOT_KEYS: readonly PrayerReminderSlotKey[] = [
  'fajr',
  'dhuhr',
  'jumuah',
  'asr',
  'maghrib',
  'isha',
];

const EMPTY_SLOT_REMINDER: PrayerSlotReminderConfig = {
  enabled: false,
  audioUrl: '',
  assetId: '',
  fileName: '',
  phraseAr: '',
};

export function createEmptyPrayerReminders(): PrayerRemindersMap {
  return {
    fajr: { ...EMPTY_SLOT_REMINDER },
    dhuhr: { ...EMPTY_SLOT_REMINDER },
    jumuah: { ...EMPTY_SLOT_REMINDER },
    asr: { ...EMPTY_SLOT_REMINDER },
    maghrib: { ...EMPTY_SLOT_REMINDER },
    isha: { ...EMPTY_SLOT_REMINDER },
  };
}

export const DEFAULT_PRAYER_REMOTE_CONFIG: PrayerRemoteConfig = {
  enabled: true,
  autoSyncEnabled: true,
  prepRemindersEnabled: true,
  prepMinutesFirst: 30,
  prepMinutesSecond: 19,
  prepVoiceEnabled: true,
  prepVoiceUrl: '',
  prepVoiceAssetId: '',
  prepVoiceFileName: '',
  prepVoicePhraseAr: 'تجهزوا للصلاة يا عباد الله',
  defaultSoundMode: 'athan_makkah',
  fajrAlarmEnabled: false,
  fajrAlarmUrl: '',
  fajrAlarmAssetId: '',
  fajrAlarmLabel: 'منبه صلاة الفجر',
  fajrAlarmFileName: '',
  prayerReminders: createEmptyPrayerReminders(),
  announcementEnabled: false,
  announcementAr: '',
  announcementEn: '',
  customPrePrayerDuaAr: '',
  customPrePrayerDuaEn: '',
  configRevision: 1,
};

function sanitizeRemoteVoiceUrl(rawUrl: string): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  if (/^https:\/\/[^\s]+$/i.test(trimmed)) {
    return trimmed.replace(/^https:\/\//i, 'https://').slice(0, 1000);
  }
  return '';
}

function sanitizeSafeAssetId(rawId: unknown): string {
  const cleaned = String(rawId || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  return cleaned;
}

async function ensureFreshVerifiedAuthToken(): Promise<User> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Verified admin authentication required');
  }
  try {
    await user.reload();
  } catch {
    // Best effort reload; continue to force token refresh
  }
  let emailVerifiedClaim = false;
  try {
    const tokenResult = await user.getIdTokenResult(true);
    emailVerifiedClaim = tokenResult?.claims?.email_verified === true;
  } catch {
    try {
      await user.getIdToken(true);
      const fallbackResult = await user.getIdTokenResult();
      emailVerifiedClaim = fallbackResult?.claims?.email_verified === true;
    } catch {
      emailVerifiedClaim = Boolean(user.emailVerified);
    }
  }
  if (!user.emailVerified || !emailVerifiedClaim) {
    throw new Error(
      'لم تتحدّث حالة توثيق الحساب في الجلسة الحالية بعد. يرجى تسجيل الخروج ثم تسجيل الدخول مجدداً.'
    );
  }
  return user;
}

function normalizeSlotReminder(rawSlot: unknown): PrayerSlotReminderConfig {
  const obj = rawSlot && typeof rawSlot === 'object' ? (rawSlot as Record<string, unknown>) : {};
  return {
    enabled: Boolean(obj.enabled),
    audioUrl: sanitizeRemoteVoiceUrl(String(obj.audioUrl || '')),
    assetId: sanitizeSafeAssetId(obj.assetId),
    fileName: String(obj.fileName || '').trim().slice(0, 120),
    phraseAr: String(obj.phraseAr || '').trim().slice(0, 160),
  };
}

function normalizePrayerReminders(rawMap: unknown): PrayerRemindersMap {
  const base = createEmptyPrayerReminders();
  if (!rawMap || typeof rawMap !== 'object') return base;
  const obj = rawMap as Record<string, unknown>;
  for (const key of PRAYER_REMINDER_SLOT_KEYS) {
    if (obj[key]) {
      base[key] = normalizeSlotReminder(obj[key]);
    }
  }
  return base;
}

function normalizePrayerRemoteConfig(raw: Record<string, unknown>): PrayerRemoteConfig {
  const firstRaw = Number(raw.prepMinutesFirst ?? 30);
  const secondRaw = Number(raw.prepMinutesSecond ?? 19);
  const revRaw = Number(raw.configRevision ?? 1);
  const rawMode = String(raw.defaultSoundMode || 'athan_makkah') as RemotePrayerSoundMode;
  return {
    enabled: raw.enabled === undefined ? true : Boolean(raw.enabled),
    autoSyncEnabled: raw.autoSyncEnabled === undefined ? true : Boolean(raw.autoSyncEnabled),
    prepRemindersEnabled: raw.prepRemindersEnabled === undefined ? true : Boolean(raw.prepRemindersEnabled),
    prepMinutesFirst: Math.max(5, Math.min(120, Math.round(Number.isFinite(firstRaw) ? firstRaw : 30))),
    prepMinutesSecond: Math.max(1, Math.min(60, Math.round(Number.isFinite(secondRaw) ? secondRaw : 19))),
    prepVoiceEnabled: raw.prepVoiceEnabled === undefined ? true : Boolean(raw.prepVoiceEnabled),
    prepVoiceUrl: sanitizeRemoteVoiceUrl(String(raw.prepVoiceUrl || '')),
    prepVoiceAssetId: sanitizeSafeAssetId(raw.prepVoiceAssetId),
    prepVoiceFileName: String(raw.prepVoiceFileName || '').trim().slice(0, 120),
    prepVoicePhraseAr:
      String(raw.prepVoicePhraseAr || DEFAULT_PRAYER_REMOTE_CONFIG.prepVoicePhraseAr).trim().slice(0, 160) ||
      DEFAULT_PRAYER_REMOTE_CONFIG.prepVoicePhraseAr,
    defaultSoundMode: VALID_REMOTE_SOUND_MODES.has(rawMode) ? rawMode : 'athan_makkah',
    fajrAlarmEnabled: Boolean(raw.fajrAlarmEnabled),
    fajrAlarmUrl: sanitizeRemoteVoiceUrl(String(raw.fajrAlarmUrl || '')),
    fajrAlarmAssetId: sanitizeSafeAssetId(raw.fajrAlarmAssetId),
    fajrAlarmLabel:
      String(raw.fajrAlarmLabel || DEFAULT_PRAYER_REMOTE_CONFIG.fajrAlarmLabel).trim().slice(0, 80) ||
      DEFAULT_PRAYER_REMOTE_CONFIG.fajrAlarmLabel,
    fajrAlarmFileName: String(raw.fajrAlarmFileName || '').trim().slice(0, 120),
    prayerReminders: normalizePrayerReminders(raw.prayerReminders),
    announcementEnabled: Boolean(raw.announcementEnabled),
    announcementAr: String(raw.announcementAr || '').slice(0, 500),
    announcementEn: String(raw.announcementEn || '').slice(0, 500),
    customPrePrayerDuaAr: String(raw.customPrePrayerDuaAr || '').slice(0, 300),
    customPrePrayerDuaEn: String(raw.customPrePrayerDuaEn || '').slice(0, 300),
    configRevision: Math.max(1, Math.min(1000000, Math.round(Number.isFinite(revRaw) ? revRaw : 1))),
    updatedBy: raw.updatedBy ? String(raw.updatedBy) : undefined,
    updatedAt:
      raw.updatedAt instanceof Timestamp
        ? raw.updatedAt.toDate().toISOString()
        : typeof raw.updatedAt === 'string'
        ? raw.updatedAt
        : undefined,
  };
}

type FirestoreRestField = {
  booleanValue?: boolean;
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  timestampValue?: string;
  mapValue?: { fields?: Record<string, FirestoreRestField> };
};

function parseRestRemindersMap(field?: FirestoreRestField): Record<string, unknown> | undefined {
  const slots = field?.mapValue?.fields;
  if (!slots) return undefined;
  const out: Record<string, unknown> = {};
  for (const key of PRAYER_REMINDER_SLOT_KEYS) {
    const f = slots[key]?.mapValue?.fields;
    if (!f) continue;
    out[key] = {
      enabled: f.enabled?.booleanValue ?? false,
      audioUrl: f.audioUrl?.stringValue ?? '',
      assetId: f.assetId?.stringValue ?? '',
      fileName: f.fileName?.stringValue ?? '',
      phraseAr: f.phraseAr?.stringValue ?? '',
    };
  }
  return out;
}

async function fetchFirestoreRestPrayerConfig(): Promise<PrayerRemoteConfig | null> {
  if (typeof fetch !== 'function') return null;
  const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${encodeURIComponent(
    firebaseConfig.firestoreDatabaseId
  )}/documents/appConfig/prayerConfig?key=${encodeURIComponent(firebaseConfig.apiKey)}`;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller && typeof window !== 'undefined' ? window.setTimeout(() => controller.abort(), 9000) : null;
  try {
    const res = await fetch(endpoint, controller ? { signal: controller.signal } : undefined);
    if (!res.ok) return null;
    const json = (await res.json()) as {
      fields?: Record<string, FirestoreRestField>;
    };
    const f = json?.fields;
    if (!f) return null;
    return normalizePrayerRemoteConfig({
      enabled: f.enabled?.booleanValue,
      autoSyncEnabled: f.autoSyncEnabled?.booleanValue,
      prepRemindersEnabled: f.prepRemindersEnabled?.booleanValue,
      prepMinutesFirst: f.prepMinutesFirst?.integerValue ?? f.prepMinutesFirst?.doubleValue,
      prepMinutesSecond: f.prepMinutesSecond?.integerValue ?? f.prepMinutesSecond?.doubleValue,
      prepVoiceEnabled: f.prepVoiceEnabled?.booleanValue,
      prepVoiceUrl: f.prepVoiceUrl?.stringValue,
      prepVoiceAssetId: f.prepVoiceAssetId?.stringValue,
      prepVoiceFileName: f.prepVoiceFileName?.stringValue,
      prepVoicePhraseAr: f.prepVoicePhraseAr?.stringValue,
      defaultSoundMode: f.defaultSoundMode?.stringValue,
      fajrAlarmEnabled: f.fajrAlarmEnabled?.booleanValue,
      fajrAlarmUrl: f.fajrAlarmUrl?.stringValue,
      fajrAlarmAssetId: f.fajrAlarmAssetId?.stringValue,
      fajrAlarmLabel: f.fajrAlarmLabel?.stringValue,
      fajrAlarmFileName: f.fajrAlarmFileName?.stringValue,
      prayerReminders: parseRestRemindersMap(f.prayerReminders),
      announcementEnabled: f.announcementEnabled?.booleanValue,
      announcementAr: f.announcementAr?.stringValue,
      announcementEn: f.announcementEn?.stringValue,
      customPrePrayerDuaAr: f.customPrePrayerDuaAr?.stringValue,
      customPrePrayerDuaEn: f.customPrePrayerDuaEn?.stringValue,
      configRevision: f.configRevision?.integerValue ?? f.configRevision?.doubleValue,
      updatedBy: f.updatedBy?.stringValue,
      updatedAt: f.updatedAt?.timestampValue,
    });
  } catch {
    return null;
  } finally {
    if (timer !== null && typeof window !== 'undefined') {
      window.clearTimeout(timer);
    }
  }
}

export function subscribeToPrayerRemoteConfig(cb: (config: PrayerRemoteConfig) => void): () => void {
  let active = true;
  const syncRest = () => {
    void fetchFirestoreRestPrayerConfig().then((restCfg) => {
      if (active && restCfg) cb(restCfg);
    });
  };
  const stopSdk = subscribeSdkWithRecovery(() => {
    const ref = doc(db, 'appConfig', 'prayerConfig');
    return onSnapshot(
      ref,
      (snap) => {
        if (!active) return;
        if (!snap.exists()) {
          cb(DEFAULT_PRAYER_REMOTE_CONFIG);
          return;
        }
        cb(normalizePrayerRemoteConfig(snap.data() as Record<string, unknown>));
      },
      (error) => {
        console.warn('Prayer config subscription warning:', error);
      }
    );
  }, syncRest);
  return () => {
    active = false;
    stopSdk();
  };
}

export async function updatePrayerRemoteConfig(config: PrayerRemoteConfig): Promise<PrayerRemoteConfig> {
  const currentUser = await ensureFreshVerifiedAuthToken();
  const trimmedVoiceUrl = String(config.prepVoiceUrl || '').trim();
  const safeVoiceUrl = sanitizeRemoteVoiceUrl(trimmedVoiceUrl);
  if (trimmedVoiceUrl && !safeVoiceUrl) {
    throw new Error('Voice URL must start with https://');
  }
  const trimmedFajrUrl = String(config.fajrAlarmUrl || '').trim();
  const safeFajrUrl = sanitizeRemoteVoiceUrl(trimmedFajrUrl);
  if (trimmedFajrUrl && !safeFajrUrl) {
    throw new Error('Fajr alarm URL must start with https://');
  }

  const cleanReminders = normalizePrayerReminders(config.prayerReminders);
  for (const key of PRAYER_REMINDER_SLOT_KEYS) {
    const rawSlotUrl = String(config.prayerReminders?.[key]?.audioUrl || '').trim();
    if (rawSlotUrl && !cleanReminders[key].audioUrl) {
      throw new Error(`Reminder URL for ${key} must start with https://`);
    }
  }

  const nextRevision = Math.trunc(Math.max(1, Math.min(1000000, Math.round(Number(config.configRevision) || 1) + 1)));
  const cleanFirst = Math.trunc(Math.max(5, Math.min(120, Math.round(Number(config.prepMinutesFirst) || 30))));
  const cleanSecond = Math.trunc(Math.max(1, Math.min(60, Math.round(Number(config.prepMinutesSecond) || 19))));
  const cleanSoundMode: RemotePrayerSoundMode = VALID_REMOTE_SOUND_MODES.has(config.defaultSoundMode)
    ? config.defaultSoundMode
    : 'athan_makkah';
  const cleanPhrase =
    String(config.prepVoicePhraseAr || '').trim().slice(0, 160) || DEFAULT_PRAYER_REMOTE_CONFIG.prepVoicePhraseAr;
  const cleanPrepAssetId = sanitizeSafeAssetId(config.prepVoiceAssetId);
  const cleanPrepFileName = String(config.prepVoiceFileName || '').trim().slice(0, 120);
  const cleanFajrAssetId = sanitizeSafeAssetId(config.fajrAlarmAssetId);
  const cleanFajrFileName = String(config.fajrAlarmFileName || '').trim().slice(0, 120);
  const cleanFajrLabel =
    String(config.fajrAlarmLabel || DEFAULT_PRAYER_REMOTE_CONFIG.fajrAlarmLabel).trim().slice(0, 80) ||
    DEFAULT_PRAYER_REMOTE_CONFIG.fajrAlarmLabel;
  const cleanAnnouncementAr = String(config.announcementAr || '').trim().slice(0, 500);
  const cleanAnnouncementEn = String(config.announcementEn || '').trim().slice(0, 500);
  const cleanDuaAr = String(config.customPrePrayerDuaAr || '').trim().slice(0, 300);
  const cleanDuaEn = String(config.customPrePrayerDuaEn || '').trim().slice(0, 300);

  const path = 'appConfig/prayerConfig';
  const payload = {
    enabled: Boolean(config.enabled),
    autoSyncEnabled: Boolean(config.autoSyncEnabled),
    prepRemindersEnabled: Boolean(config.prepRemindersEnabled),
    prepMinutesFirst: cleanFirst,
    prepMinutesSecond: cleanSecond,
    prepVoiceEnabled: Boolean(config.prepVoiceEnabled),
    prepVoiceUrl: safeVoiceUrl,
    prepVoiceAssetId: cleanPrepAssetId,
    prepVoiceFileName: cleanPrepFileName,
    prepVoicePhraseAr: cleanPhrase,
    defaultSoundMode: cleanSoundMode,
    fajrAlarmEnabled: Boolean(config.fajrAlarmEnabled),
    fajrAlarmUrl: safeFajrUrl,
    fajrAlarmAssetId: cleanFajrAssetId,
    fajrAlarmLabel: cleanFajrLabel,
    fajrAlarmFileName: cleanFajrFileName,
    prayerReminders: cleanReminders,
    announcementEnabled: Boolean(config.announcementEnabled),
    announcementAr: cleanAnnouncementAr,
    announcementEn: cleanAnnouncementEn,
    customPrePrayerDuaAr: cleanDuaAr,
    customPrePrayerDuaEn: cleanDuaEn,
    configRevision: nextRevision,
    updatedBy: currentUser.uid,
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'appConfig', 'prayerConfig'), payload);
    return {
      ...config,
      prepMinutesFirst: cleanFirst,
      prepMinutesSecond: cleanSecond,
      prepVoiceUrl: safeVoiceUrl,
      prepVoiceAssetId: cleanPrepAssetId,
      prepVoiceFileName: cleanPrepFileName,
      prepVoicePhraseAr: cleanPhrase,
      defaultSoundMode: cleanSoundMode,
      fajrAlarmEnabled: Boolean(config.fajrAlarmEnabled),
      fajrAlarmUrl: safeFajrUrl,
      fajrAlarmAssetId: cleanFajrAssetId,
      fajrAlarmLabel: cleanFajrLabel,
      fajrAlarmFileName: cleanFajrFileName,
      prayerReminders: cleanReminders,
      announcementAr: cleanAnnouncementAr,
      announcementEn: cleanAnnouncementEn,
      customPrePrayerDuaAr: cleanDuaAr,
      customPrePrayerDuaEn: cleanDuaEn,
      configRevision: nextRevision,
      updatedBy: currentUser.uid,
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    console.error('prayerConfig write failed shape:', {
      keys: Object.keys(payload),
      prepMinutesFirst: payload.prepMinutesFirst,
      prepMinutesSecond: payload.prepMinutesSecond,
      configRevision: payload.configRevision,
      defaultSoundMode: payload.defaultSoundMode,
      prepVoiceAssetId: payload.prepVoiceAssetId,
      fajrAlarmAssetId: payload.fajrAlarmAssetId,
      reminderKeys: Object.keys(payload.prayerReminders),
    });
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

const MAX_PRAYER_AUDIO_FILE_BYTES = 5_000_000;
const INLINE_PRAYER_AUDIO_THRESHOLD_BYTES = 380_000;
const PRAYER_AUDIO_CHUNK_BYTES = 500_000;

function uint8ToBase64(bytes: Uint8Array): string {
  const CHUNK = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary);
}

function base64ToUint8(b64: string): Uint8Array<ArrayBuffer> {
  const bin = atob(b64);
  const len = bin.length;
  const bytes = new Uint8Array(new ArrayBuffer(len));
  for (let i = 0; i < len; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

export async function uploadPrayerAudioAsset(
  file: File,
  slotKey: PrayerAudioSlotKey,
  onProgress?: (pct: number) => void
): Promise<{
  assetId: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
}> {
  const currentUser = await ensureFreshVerifiedAuthToken();
  if (!file || file.size <= 0) {
    throw new Error('Empty audio file selected');
  }
  if (file.size > MAX_PRAYER_AUDIO_FILE_BYTES) {
    throw new Error('Audio file exceeds maximum 5 MB limit');
  }
  const isAudioMime = file.type.startsWith('audio/');
  const hasAudioExt = /\.(mp3|m4a|aac|wav|ogg|opus|flac|webm)$/i.test(file.name || '');
  if (!isAudioMime && !hasAudioExt) {
    throw new Error('Please choose a valid audio file (MP3, M4A, WAV, OGG)');
  }

  const rawName = (file.name || `${slotKey}.mp3`).trim();
  const safeFileName = rawName.replace(/[^\w.\-\u0600-\u06FF ]+/g, '_').slice(0, 120) || `${slotKey}.mp3`;
  const mimeType = (file.type || 'audio/mpeg').slice(0, 120);
  const assetId = `pa_${slotKey}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  assertValidId(assetId);

  const buffer = await file.arrayBuffer();
  const allBytes = new Uint8Array(buffer);
  const useInline = allBytes.byteLength <= INLINE_PRAYER_AUDIO_THRESHOLD_BYTES;
  const totalChunks = useInline ? 1 : Math.ceil(allBytes.byteLength / PRAYER_AUDIO_CHUNK_BYTES);
  if (totalChunks > 12) {
    throw new Error('Audio file exceeds maximum chunk limit');
  }

  onProgress?.(10);

  try {
    await setDoc(doc(db, 'prayerAudioAssets', assetId), {
      assetId,
      slotKey,
      fileName: safeFileName,
      mimeType,
      fileSizeBytes: allBytes.byteLength,
      totalChunks,
      inlineBase64: useInline ? uint8ToBase64(allBytes) : '',
      uploadedBy: currentUser.uid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `prayerAudioAssets/${assetId}`);
  }

  if (!useInline) {
    try {
      for (let chunkIndex = 0; chunkIndex < totalChunks; chunkIndex++) {
        const offset = chunkIndex * PRAYER_AUDIO_CHUNK_BYTES;
        const end = Math.min(offset + PRAYER_AUDIO_CHUNK_BYTES, allBytes.byteLength);
        const chunkBytes = allBytes.subarray(offset, end);
        const chunkId = `chunk_${chunkIndex}`;
        await setDoc(doc(db, 'prayerAudioAssets', assetId, 'chunks', chunkId), {
          assetId,
          chunkId,
          chunkIndex,
          dataBase64: uint8ToBase64(chunkBytes),
          uploadedBy: currentUser.uid,
          createdAt: serverTimestamp(),
        });
        onProgress?.(Math.min(99, Math.round(((chunkIndex + 1) / totalChunks) * 100)));
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `prayerAudioAssets/${assetId}/chunks`);
    }
  }

  onProgress?.(100);
  return {
    assetId,
    fileName: safeFileName,
    mimeType,
    fileSizeBytes: allBytes.byteLength,
  };
}

async function fetchRestPrayerAudioDoc(assetId: string): Promise<Record<string, FirestoreRestField> | null> {
  if (typeof fetch !== 'function') return null;
  const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${encodeURIComponent(
    firebaseConfig.firestoreDatabaseId
  )}/documents/prayerAudioAssets/${encodeURIComponent(assetId)}?key=${encodeURIComponent(firebaseConfig.apiKey)}`;
  const res = await fetch(endpoint).catch(() => null);
  if (!res || !res.ok) return null;
  const json = (await res.json()) as { fields?: Record<string, FirestoreRestField> };
  return json?.fields || null;
}

async function fetchRestPrayerAudioChunk(assetId: string, chunkId: string): Promise<string | null> {
  if (typeof fetch !== 'function') return null;
  const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${encodeURIComponent(
    firebaseConfig.firestoreDatabaseId
  )}/documents/prayerAudioAssets/${encodeURIComponent(assetId)}/chunks/${encodeURIComponent(
    chunkId
  )}?key=${encodeURIComponent(firebaseConfig.apiKey)}`;
  const res = await fetch(endpoint).catch(() => null);
  if (!res || !res.ok) return null;
  const json = (await res.json()) as { fields?: { dataBase64?: { stringValue?: string } } };
  return json?.fields?.dataBase64?.stringValue || null;
}

export async function fetchPrayerAudioAssetBlob(assetId: string): Promise<{
  blob: Blob;
  bytes: Uint8Array<ArrayBuffer>;
  mimeType: string;
  fileName: string;
} | null> {
  const cleanId = sanitizeSafeAssetId(assetId);
  if (!cleanId) return null;

  let mimeType = 'audio/mpeg';
  let fileName = `${cleanId}.mp3`;
  let totalChunks = 1;
  let inlineBase64 = '';
  let loadedMeta = false;

  const sdkReachable = await ensureFirestoreSdkReachable(false);
  if (sdkReachable) {
    try {
      const snap = await getDoc(doc(db, 'prayerAudioAssets', cleanId));
      if (snap.exists()) {
        const d = snap.data();
        mimeType = String(d.mimeType || 'audio/mpeg');
        fileName = String(d.fileName || fileName);
        totalChunks = Math.max(1, Number(d.totalChunks || 1));
        inlineBase64 = String(d.inlineBase64 || '');
        loadedMeta = true;
      }
    } catch {
      // Fallback to public REST fetch
    }
  }

  if (!loadedMeta) {
    const restFields = await fetchRestPrayerAudioDoc(cleanId);
    if (!restFields) return null;
    mimeType = restFields.mimeType?.stringValue || 'audio/mpeg';
    fileName = restFields.fileName?.stringValue || fileName;
    totalChunks = Math.max(1, Number(restFields.totalChunks?.integerValue ?? restFields.totalChunks?.doubleValue ?? 1));
    inlineBase64 = restFields.inlineBase64?.stringValue || '';
  }

  if (totalChunks === 1 && inlineBase64) {
    const bytes = base64ToUint8(inlineBase64);
    const blob = new Blob([bytes], { type: mimeType });
    return { blob, bytes, mimeType, fileName };
  }

  const parts: Uint8Array<ArrayBuffer>[] = new Array(totalChunks);
  for (let i = 0; i < totalChunks; i++) {
    const chunkId = `chunk_${i}`;
    let b64: string | null = null;
    if (sdkReachable) {
      try {
        const cSnap = await getDoc(doc(db, 'prayerAudioAssets', cleanId, 'chunks', chunkId));
        if (cSnap.exists()) {
          b64 = String(cSnap.data().dataBase64 || '');
        }
      } catch {
        // fallback below
      }
    }
    if (!b64) {
      b64 = await fetchRestPrayerAudioChunk(cleanId, chunkId);
    }
    if (!b64) return null;
    parts[i] = base64ToUint8(b64);
  }

  const totalLen = parts.reduce((acc, p) => acc + p.byteLength, 0);
  const merged = new Uint8Array(totalLen);
  let offset = 0;
  for (const p of parts) {
    merged.set(p, offset);
    offset += p.byteLength;
  }
  const blob = new Blob([merged], { type: mimeType });
  return { blob, bytes: merged, mimeType, fileName };
}

export const AI_FONT_FAMILY_OPTIONS: readonly {
  id: AiFontFamily;
  labelAr: string;
  labelEn: string;
  descAr: string;
  descEn: string;
  cssClass: string;
}[] = [
  {
    id: 'readex',
    labelAr: 'Readex Pro (حديث وواضح — مُوصى به)',
    labelEn: 'Readex Pro (Crisp Modern — Recommended)',
    descAr: 'خط عربي هندسي فائق الوضوح للقراءة السريعة والردود الطويلة.',
    descEn: 'Clean geometric Arabic & Latin font ideal for scannable AI replies.',
    cssClass: 'font-ai-readex',
  },
  {
    id: 'naskh',
    labelAr: 'نسخ عربي كلاسيكي (Noto Naskh Arabic)',
    labelEn: 'Noto Naskh Arabic (Editorial)',
    descAr: 'خط نسخي متوازن ومريح للعين في النصوص الدينية والتفسير.',
    descEn: 'Balanced classical Naskh readability for religious guidance.',
    cssClass: 'font-ai-naskh',
  },
  {
    id: 'amiri',
    labelAr: 'الأميري التراثي (Amiri)',
    labelEn: 'Amiri (Classical Quranic)',
    descAr: 'طابع مصحفي تراثي أنيق يناسب الآيات والأحاديث والأدعية.',
    descEn: 'Elegant classical typography suited to verses & supplications.',
    cssClass: 'font-ai-amiri',
  },
  {
    id: 'cairo',
    labelAr: 'القاهرة (Cairo)',
    labelEn: 'Cairo (Standard UI)',
    descAr: 'الخط القياسي لواجهة تطبيق نور.',
    descEn: 'Standard Nour UI typeface.',
    cssClass: 'font-ai-cairo',
  },
];

export const AI_FONT_SCALE_OPTIONS: readonly {
  id: AiFontScale;
  labelAr: string;
  labelEn: string;
  textClass: string;
}[] = [
  { id: 'sm', labelAr: 'صغير', labelEn: 'Small', textClass: 'text-xs sm:text-[13px] leading-[1.8]' },
  { id: 'md', labelAr: 'مريح (افتراضي)', labelEn: 'Comfortable', textClass: 'text-[13.5px] sm:text-[15px] leading-[1.9]' },
  { id: 'lg', labelAr: 'كبير', labelEn: 'Large', textClass: 'text-[15px] sm:text-base leading-[1.95]' },
  { id: 'xl', labelAr: 'كبير جداً', labelEn: 'Extra Large', textClass: 'text-base sm:text-[17.5px] leading-[2]' },
];

export const DEFAULT_AI_CONFIG: AiConfig = {
  enabled: true,
  directivesAr: '',
  directivesEn: '',
  quickCommands: [],
  fontFamily: 'readex',
  fontScale: 'md',
};

const VALID_AI_FONT_FAMILIES = new Set<AiFontFamily>(['cairo', 'readex', 'naskh', 'amiri']);
const VALID_AI_FONT_SCALES = new Set<AiFontScale>(['sm', 'md', 'lg', 'xl']);

export function normalizeAiFontFamily(raw?: unknown): AiFontFamily {
  if (typeof raw === 'string' && VALID_AI_FONT_FAMILIES.has(raw as AiFontFamily)) {
    return raw as AiFontFamily;
  }
  return 'readex';
}

export function normalizeAiFontScale(raw?: unknown): AiFontScale {
  if (typeof raw === 'string' && VALID_AI_FONT_SCALES.has(raw as AiFontScale)) {
    return raw as AiFontScale;
  }
  return 'md';
}

export function getAiFontClass(family: AiFontFamily | undefined): string {
  const safe = normalizeAiFontFamily(family);
  return AI_FONT_FAMILY_OPTIONS.find((f) => f.id === safe)?.cssClass || 'font-ai-readex';
}

export function getAiTextSizeClass(scale: AiFontScale | undefined): string {
  const safe = normalizeAiFontScale(scale);
  return AI_FONT_SCALE_OPTIONS.find((s) => s.id === safe)?.textClass || 'text-[13.5px] sm:text-[15px] leading-[1.9]';
}

function sanitizeQuickCommands(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const cleaned: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const trimmed = item.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 120);
    if (trimmed && !cleaned.includes(trimmed)) {
      cleaned.push(trimmed);
    }
    if (cleaned.length >= 10) break;
  }
  return cleaned;
}

function normalizeAiConfig(d: Record<string, unknown>): AiConfig {
  return {
    enabled: d.enabled !== undefined ? Boolean(d.enabled) : true,
    directivesAr: typeof d.directivesAr === 'string' ? d.directivesAr.slice(0, 2500) : '',
    directivesEn: typeof d.directivesEn === 'string' ? d.directivesEn.slice(0, 2500) : '',
    quickCommands: sanitizeQuickCommands(d.quickCommands),
    fontFamily: normalizeAiFontFamily(d.fontFamily),
    fontScale: normalizeAiFontScale(d.fontScale),
    updatedBy: d.updatedBy ? String(d.updatedBy) : undefined,
    updatedAt:
      d.updatedAt instanceof Timestamp
        ? d.updatedAt.toDate().toISOString()
        : typeof d.updatedAt === 'string'
        ? d.updatedAt
        : undefined,
  };
}

async function fetchFirestoreRestAiConfig(): Promise<AiConfig | null> {
  if (typeof fetch !== 'function') return null;
  const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${encodeURIComponent(
    firebaseConfig.firestoreDatabaseId
  )}/documents/appConfig/aiConfig?key=${encodeURIComponent(firebaseConfig.apiKey)}`;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller && typeof window !== 'undefined' ? window.setTimeout(() => controller.abort(), 9000) : null;
  try {
    const res = await fetch(endpoint, controller ? { signal: controller.signal } : undefined);
    if (!res.ok) return null;
    const json = (await res.json()) as {
      fields?: {
        enabled?: { booleanValue?: boolean };
        directivesAr?: { stringValue?: string };
        directivesEn?: { stringValue?: string };
        quickCommands?: { arrayValue?: { values?: Array<{ stringValue?: string }> } };
        fontFamily?: { stringValue?: string };
        fontScale?: { stringValue?: string };
        updatedBy?: { stringValue?: string };
        updatedAt?: { timestampValue?: string };
      };
    };
    const f = json?.fields;
    if (!f) return null;
    const cmds = (f.quickCommands?.arrayValue?.values || [])
      .map((v) => v.stringValue || '')
      .filter(Boolean);
    return normalizeAiConfig({
      enabled: f.enabled?.booleanValue,
      directivesAr: f.directivesAr?.stringValue,
      directivesEn: f.directivesEn?.stringValue,
      quickCommands: cmds,
      fontFamily: f.fontFamily?.stringValue,
      fontScale: f.fontScale?.stringValue,
      updatedBy: f.updatedBy?.stringValue,
      updatedAt: f.updatedAt?.timestampValue,
    });
  } catch {
    return null;
  } finally {
    if (timer !== null && typeof window !== 'undefined') {
      window.clearTimeout(timer);
    }
  }
}

export function subscribeToAiConfig(cb: (config: AiConfig) => void): () => void {
  let active = true;
  const syncRest = () => {
    void fetchFirestoreRestAiConfig().then((restCfg) => {
      if (active && restCfg) cb(restCfg);
    });
  };
  const stopSdk = subscribeSdkWithRecovery(() => {
    const ref = doc(db, 'appConfig', 'aiConfig');
    return onSnapshot(
      ref,
      (snap) => {
        if (!active) return;
        if (!snap.exists()) {
          cb(DEFAULT_AI_CONFIG);
          return;
        }
        cb(normalizeAiConfig(snap.data() as Record<string, unknown>));
      },
      (error) => {
        console.warn('AI config subscription warning:', error);
      }
    );
  }, syncRest);
  return () => {
    active = false;
    stopSdk();
  };
}

export async function updateAiConfig(config: AiConfig): Promise<AiConfig> {
  const currentUser = await ensureFreshVerifiedAuthToken();
  const cleanDirectivesAr = config.directivesAr.trim().slice(0, 2500);
  const cleanDirectivesEn = config.directivesEn.trim().slice(0, 2500);
  const cleanCommands = sanitizeQuickCommands(config.quickCommands);
  const cleanFontFamily = normalizeAiFontFamily(config.fontFamily);
  const cleanFontScale = normalizeAiFontScale(config.fontScale);

  const path = 'appConfig/aiConfig';
  const payload = {
    enabled: Boolean(config.enabled),
    directivesAr: cleanDirectivesAr,
    directivesEn: cleanDirectivesEn,
    quickCommands: cleanCommands,
    fontFamily: cleanFontFamily,
    fontScale: cleanFontScale,
    updatedBy: currentUser.uid,
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'appConfig', 'aiConfig'), payload);
    return {
      enabled: Boolean(config.enabled),
      directivesAr: cleanDirectivesAr,
      directivesEn: cleanDirectivesEn,
      quickCommands: cleanCommands,
      fontFamily: cleanFontFamily,
      fontScale: cleanFontScale,
      updatedBy: currentUser.uid,
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export const DEFAULT_OFFICIAL_PLATFORMS_CONFIG: OfficialPlatformsConfig = {
  enabled: true,
  facebookUrl: '',
  telegramUrl: '',
  instagramUrl: '',
  tiktokUrl: '',
  whatsappUrl: '',
  chachatUrl: '',
  facebookHidden: false,
  telegramHidden: false,
  instagramHidden: false,
  tiktokHidden: false,
  whatsappHidden: false,
  chachatHidden: false,
  facebookIconUrl: '',
  telegramIconUrl: '',
  instagramIconUrl: '',
  tiktokIconUrl: '',
  whatsappIconUrl: '',
  chachatIconUrl: '',
};

export function sanitizeOfficialPlatformUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  let trimmed = raw.replace(/[\r\n\t]+/g, '').trim();
  if (!trimmed) return '';
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) && trimmed.includes('.')) {
    trimmed = `https://${trimmed}`;
  }
  trimmed = trimmed.replace(/^https:\/\//i, 'https://');
  if (!trimmed.startsWith('https://') || trimmed.length > 500) {
    return '';
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' || !parsed.hostname || !parsed.hostname.includes('.')) {
      return '';
    }
    return trimmed;
  } catch {
    return '';
  }
}

export function sanitizeOfficialPlatformIconUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.replace(/[\r\n\t]+/g, '').trim();
  if (!trimmed || trimmed.length > 120000) return '';
  const dataMatch = trimmed.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/i);
  if (dataMatch) {
    const normalized = `data:image/${dataMatch[1].toLowerCase()};base64,${dataMatch[2]}`;
    return normalized.length <= 120000 ? normalized : '';
  }
  const normalizedUrl = trimmed.replace(/^https:\/\//i, 'https://');
  if (normalizedUrl.startsWith('https://')) {
    try {
      const parsed = new URL(normalizedUrl);
      if (parsed.protocol === 'https:' && parsed.hostname && parsed.hostname.includes('.')) {
        return normalizedUrl;
      }
    } catch {
      return '';
    }
  }
  return '';
}

function normalizeOfficialPlatformsConfig(d: Record<string, unknown>): OfficialPlatformsConfig {
  return {
    enabled: d.enabled !== undefined ? Boolean(d.enabled) : true,
    facebookUrl: sanitizeOfficialPlatformUrl(d.facebookUrl),
    telegramUrl: sanitizeOfficialPlatformUrl(d.telegramUrl),
    instagramUrl: sanitizeOfficialPlatformUrl(d.instagramUrl),
    tiktokUrl: sanitizeOfficialPlatformUrl(d.tiktokUrl),
    whatsappUrl: sanitizeOfficialPlatformUrl(d.whatsappUrl),
    chachatUrl: sanitizeOfficialPlatformUrl(d.chachatUrl),
    facebookHidden: Boolean(d.facebookHidden),
    telegramHidden: Boolean(d.telegramHidden),
    instagramHidden: Boolean(d.instagramHidden),
    tiktokHidden: Boolean(d.tiktokHidden),
    whatsappHidden: Boolean(d.whatsappHidden),
    chachatHidden: Boolean(d.chachatHidden),
    facebookIconUrl: sanitizeOfficialPlatformIconUrl(d.facebookIconUrl),
    telegramIconUrl: sanitizeOfficialPlatformIconUrl(d.telegramIconUrl),
    instagramIconUrl: sanitizeOfficialPlatformIconUrl(d.instagramIconUrl),
    tiktokIconUrl: sanitizeOfficialPlatformIconUrl(d.tiktokIconUrl),
    whatsappIconUrl: sanitizeOfficialPlatformIconUrl(d.whatsappIconUrl),
    chachatIconUrl: sanitizeOfficialPlatformIconUrl(d.chachatIconUrl),
    updatedBy: d.updatedBy ? String(d.updatedBy) : undefined,
    updatedAt:
      d.updatedAt instanceof Timestamp
        ? d.updatedAt.toDate().toISOString()
        : typeof d.updatedAt === 'string'
        ? d.updatedAt
        : undefined,
  };
}

async function fetchFirestoreRestOfficialPlatforms(): Promise<OfficialPlatformsConfig | null> {
  if (typeof fetch !== 'function') return null;
  const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${encodeURIComponent(
    firebaseConfig.firestoreDatabaseId
  )}/documents/appConfig/officialPlatforms?key=${encodeURIComponent(firebaseConfig.apiKey)}`;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller && typeof window !== 'undefined' ? window.setTimeout(() => controller.abort(), 9000) : null;
  try {
    const res = await fetch(endpoint, controller ? { signal: controller.signal } : undefined);
    if (!res.ok) return null;
    const json = (await res.json()) as {
      fields?: {
        enabled?: { booleanValue?: boolean };
        facebookUrl?: { stringValue?: string };
        telegramUrl?: { stringValue?: string };
        instagramUrl?: { stringValue?: string };
        tiktokUrl?: { stringValue?: string };
        whatsappUrl?: { stringValue?: string };
        chachatUrl?: { stringValue?: string };
        facebookHidden?: { booleanValue?: boolean };
        telegramHidden?: { booleanValue?: boolean };
        instagramHidden?: { booleanValue?: boolean };
        tiktokHidden?: { booleanValue?: boolean };
        whatsappHidden?: { booleanValue?: boolean };
        chachatHidden?: { booleanValue?: boolean };
        facebookIconUrl?: { stringValue?: string };
        telegramIconUrl?: { stringValue?: string };
        instagramIconUrl?: { stringValue?: string };
        tiktokIconUrl?: { stringValue?: string };
        whatsappIconUrl?: { stringValue?: string };
        chachatIconUrl?: { stringValue?: string };
        updatedBy?: { stringValue?: string };
        updatedAt?: { timestampValue?: string };
      };
    };
    const f = json?.fields;
    if (!f) return null;
    return normalizeOfficialPlatformsConfig({
      enabled: f.enabled?.booleanValue,
      facebookUrl: f.facebookUrl?.stringValue,
      telegramUrl: f.telegramUrl?.stringValue,
      instagramUrl: f.instagramUrl?.stringValue,
      tiktokUrl: f.tiktokUrl?.stringValue,
      whatsappUrl: f.whatsappUrl?.stringValue,
      chachatUrl: f.chachatUrl?.stringValue,
      facebookHidden: f.facebookHidden?.booleanValue,
      telegramHidden: f.telegramHidden?.booleanValue,
      instagramHidden: f.instagramHidden?.booleanValue,
      tiktokHidden: f.tiktokHidden?.booleanValue,
      whatsappHidden: f.whatsappHidden?.booleanValue,
      chachatHidden: f.chachatHidden?.booleanValue,
      facebookIconUrl: f.facebookIconUrl?.stringValue,
      telegramIconUrl: f.telegramIconUrl?.stringValue,
      instagramIconUrl: f.instagramIconUrl?.stringValue,
      tiktokIconUrl: f.tiktokIconUrl?.stringValue,
      whatsappIconUrl: f.whatsappIconUrl?.stringValue,
      chachatIconUrl: f.chachatIconUrl?.stringValue,
      updatedBy: f.updatedBy?.stringValue,
      updatedAt: f.updatedAt?.timestampValue,
    });
  } catch {
    return null;
  } finally {
    if (timer !== null && typeof window !== 'undefined') {
      window.clearTimeout(timer);
    }
  }
}

export function subscribeToOfficialPlatforms(cb: (config: OfficialPlatformsConfig) => void): () => void {
  let active = true;
  const syncRest = () => {
    void fetchFirestoreRestOfficialPlatforms().then((restCfg) => {
      if (active && restCfg) cb(restCfg);
    });
  };
  const stopSdk = subscribeSdkWithRecovery(() => {
    const ref = doc(db, 'appConfig', 'officialPlatforms');
    return onSnapshot(
      ref,
      (snap) => {
        if (!active) return;
        if (!snap.exists()) {
          cb(DEFAULT_OFFICIAL_PLATFORMS_CONFIG);
          return;
        }
        cb(normalizeOfficialPlatformsConfig(snap.data() as Record<string, unknown>));
      },
      (error) => {
        console.warn('Official platforms subscription warning:', error);
      }
    );
  }, syncRest);
  return () => {
    active = false;
    stopSdk();
  };
}

export async function updateOfficialPlatformsConfig(
  config: OfficialPlatformsConfig
): Promise<OfficialPlatformsConfig> {
  const currentUser = await ensureFreshVerifiedAuthToken();
  const cleanPayload = {
    enabled: Boolean(config.enabled),
    facebookUrl: sanitizeOfficialPlatformUrl(config.facebookUrl),
    telegramUrl: sanitizeOfficialPlatformUrl(config.telegramUrl),
    instagramUrl: sanitizeOfficialPlatformUrl(config.instagramUrl),
    tiktokUrl: sanitizeOfficialPlatformUrl(config.tiktokUrl),
    whatsappUrl: sanitizeOfficialPlatformUrl(config.whatsappUrl),
    chachatUrl: sanitizeOfficialPlatformUrl(config.chachatUrl),
    facebookHidden: Boolean(config.facebookHidden),
    telegramHidden: Boolean(config.telegramHidden),
    instagramHidden: Boolean(config.instagramHidden),
    tiktokHidden: Boolean(config.tiktokHidden),
    whatsappHidden: Boolean(config.whatsappHidden),
    chachatHidden: Boolean(config.chachatHidden),
    facebookIconUrl: sanitizeOfficialPlatformIconUrl(config.facebookIconUrl),
    telegramIconUrl: sanitizeOfficialPlatformIconUrl(config.telegramIconUrl),
    instagramIconUrl: sanitizeOfficialPlatformIconUrl(config.instagramIconUrl),
    tiktokIconUrl: sanitizeOfficialPlatformIconUrl(config.tiktokIconUrl),
    whatsappIconUrl: sanitizeOfficialPlatformIconUrl(config.whatsappIconUrl),
    chachatIconUrl: sanitizeOfficialPlatformIconUrl(config.chachatIconUrl),
    updatedBy: currentUser.uid,
    updatedAt: serverTimestamp(),
  };

  const path = 'appConfig/officialPlatforms';
  try {
    await setDoc(doc(db, 'appConfig', 'officialPlatforms'), cleanPayload);
    return {
      enabled: cleanPayload.enabled,
      facebookUrl: cleanPayload.facebookUrl,
      telegramUrl: cleanPayload.telegramUrl,
      instagramUrl: cleanPayload.instagramUrl,
      tiktokUrl: cleanPayload.tiktokUrl,
      whatsappUrl: cleanPayload.whatsappUrl,
      chachatUrl: cleanPayload.chachatUrl,
      facebookHidden: cleanPayload.facebookHidden,
      telegramHidden: cleanPayload.telegramHidden,
      instagramHidden: cleanPayload.instagramHidden,
      tiktokHidden: cleanPayload.tiktokHidden,
      whatsappHidden: cleanPayload.whatsappHidden,
      chachatHidden: cleanPayload.chachatHidden,
      facebookIconUrl: cleanPayload.facebookIconUrl,
      telegramIconUrl: cleanPayload.telegramIconUrl,
      instagramIconUrl: cleanPayload.instagramIconUrl,
      tiktokIconUrl: cleanPayload.tiktokIconUrl,
      whatsappIconUrl: cleanPayload.whatsappIconUrl,
      chachatIconUrl: cleanPayload.chachatIconUrl,
      updatedBy: currentUser.uid,
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeToAppReleases(cb: (releases: AppReleaseRecord[]) => void): () => void {
  let active = true;
  const stopSdk = subscribeSdkWithRecovery(() => {
    const q = query(collection(db, 'appReleases'), orderBy('createdAt', 'desc'), limit(40));
    return onSnapshot(
      q,
      (snap) => {
        if (!active) return;
        const rows: AppReleaseRecord[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          const ch = d.channel === 'beta' || d.channel === 'hotfix' ? d.channel : 'stable';
          const rm = d.rolloutMode === 'force' || d.rolloutMode === 'silent' ? d.rolloutMode : 'optional';
          const st = d.sourceType === 'file' || d.sourceType === 'web' ? d.sourceType : 'link';
          const status = d.status === 'archived' ? 'archived' : 'published';
          return {
            releaseId: String(d.releaseId || docSnap.id),
            version: String(d.version || CURRENT_APP_VERSION).slice(0, 32),
            buildNumber: Math.max(1, Math.round(Number(d.buildNumber) || 1)),
            channel: ch as AppReleaseChannel,
            rolloutMode: rm as AppReleaseRolloutMode,
            sourceType: st as AppReleaseSourceType,
            downloadUrl: String(d.downloadUrl || '').slice(0, 1000),
            packageId: String(d.packageId || '').slice(0, 128),
            fileName: String(d.fileName || '').slice(0, 120),
            fileSizeBytes: Math.max(0, Math.round(Number(d.fileSizeBytes) || 0)),
            notesAr: String(d.notesAr || '').slice(0, 1000),
            notesEn: String(d.notesEn || '').slice(0, 1000),
            status: status as AppReleaseStatus,
            createdBy: String(d.createdBy || ''),
            createdAt: d.createdAt instanceof Timestamp ? d.createdAt.toDate().toISOString() : new Date().toISOString(),
            updatedAt: d.updatedAt instanceof Timestamp ? d.updatedAt.toDate().toISOString() : new Date().toISOString(),
          };
        });
        cb(rows);
      },
      (error) => {
        console.warn('App releases subscription warning:', error);
      }
    );
  });
  return () => {
    active = false;
    stopSdk();
  };
}

export async function publishAppRelease(input: {
  version: string;
  buildNumber: number;
  channel: AppReleaseChannel;
  rolloutMode: AppReleaseRolloutMode;
  sourceType: AppReleaseSourceType;
  downloadUrl: string;
  packageId: string;
  fileName: string;
  fileSizeBytes: number;
  notesAr: string;
  notesEn: string;
}): Promise<AppReleaseRecord> {
  const currentUser = await ensureFreshVerifiedAuthToken();
  const releaseId = `rel_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  assertValidId(releaseId);
  const cleanUrl = sanitizeAppDownloadUrl(input.downloadUrl || '');
  const cleanPkgId = (input.packageId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  const cleanVersion = (input.version.trim() || CURRENT_APP_VERSION).slice(0, 32);
  const rawBuild = Number(input.buildNumber);
  const rawSize = Number(input.fileSizeBytes);
  const cleanBuild = Math.trunc(
    Math.max(1, Math.min(1000000, Math.round(Number.isFinite(rawBuild) ? rawBuild : CURRENT_BUILD_NUMBER)))
  );
  const cleanSize = Math.trunc(
    Math.max(0, Math.min(65_000_000, Math.round(Number.isFinite(rawSize) ? rawSize : 0)))
  );

  const path = `appReleases/${releaseId}`;
  const payload = {
    releaseId,
    version: cleanVersion,
    buildNumber: cleanBuild,
    channel: input.channel,
    rolloutMode: input.rolloutMode,
    sourceType: input.sourceType,
    downloadUrl: cleanUrl,
    packageId: cleanPkgId,
    fileName: input.fileName.trim().slice(0, 120),
    fileSizeBytes: cleanSize,
    notesAr: input.notesAr.trim().slice(0, 1000),
    notesEn: input.notesEn.trim().slice(0, 1000),
    status: 'published' as AppReleaseStatus,
    createdBy: currentUser.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'appReleases', releaseId), payload);
    const nowIso = new Date().toISOString();
    return {
      ...payload,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAppReleaseStatus(
  releaseId: string,
  status: AppReleaseStatus,
  rolloutMode?: AppReleaseRolloutMode
): Promise<void> {
  await ensureFreshVerifiedAuthToken();
  assertValidId(releaseId);
  const path = `appReleases/${releaseId}`;
  const patch: Record<string, unknown> = {
    status,
    updatedAt: serverTimestamp(),
  };
  if (rolloutMode) {
    patch.rolloutMode = rolloutMode;
  }
  try {
    await updateDoc(doc(db, 'appReleases', releaseId), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAppRelease(releaseId: string): Promise<void> {
  await ensureFreshVerifiedAuthToken();
  assertValidId(releaseId);
  const path = `appReleases/${releaseId}`;
  try {
    await deleteDoc(doc(db, 'appReleases', releaseId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function normalizeSurveyQuestions(questions: SurveyQuestion[]): SurveyQuestion[] {
  const validTypes: SurveyQuestionType[] = ['single', 'multiple', 'rating', 'text'];
  const cleaned = questions
    .slice(0, 15)
    .map((q, idx) => {
      const safeId = (q.id || `q_${idx + 1}`).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) || `q_${idx + 1}`;
      const type: SurveyQuestionType = validTypes.includes(q.type) ? q.type : 'single';
      const promptAr = (q.promptAr || '').trim().slice(0, 300) || (q.promptEn || '').trim().slice(0, 300) || `سؤال ${idx + 1}`;
      const promptEn = (q.promptEn || '').trim().slice(0, 300);
      const options =
        type === 'single' || type === 'multiple'
          ? (Array.isArray(q.options) ? q.options : [])
              .map((o) => String(o || '').trim().slice(0, 140))
              .filter(Boolean)
              .slice(0, 10)
          : [];
      return {
        id: safeId,
        type,
        promptAr,
        promptEn,
        required: Boolean(q.required),
        options,
      };
    });
  return cleaned;
}

function mapSurveySnapshot(id: string, data: Record<string, unknown>): SurveyRecord {
  const createdAt =
    data.createdAt instanceof Timestamp
      ? data.createdAt.toDate().toISOString()
      : typeof data.createdAt === 'string'
      ? data.createdAt
      : new Date().toISOString();
  const updatedAt =
    data.updatedAt instanceof Timestamp
      ? data.updatedAt.toDate().toISOString()
      : typeof data.updatedAt === 'string'
      ? data.updatedAt
      : createdAt;
  const rawQuestions = Array.isArray(data.questions) ? (data.questions as SurveyQuestion[]) : [];
  return {
    surveyId: String(data.surveyId || id),
    titleAr: String(data.titleAr || ''),
    titleEn: String(data.titleEn || ''),
    descriptionAr: String(data.descriptionAr || ''),
    descriptionEn: String(data.descriptionEn || ''),
    status: data.status === 'closed' ? 'closed' : 'active',
    notifyInApp: Boolean(data.notifyInApp),
    questions: normalizeSurveyQuestions(rawQuestions),
    createdBy: String(data.createdBy || ''),
    createdAt,
    updatedAt,
  };
}

interface FirestoreRestValue {
  stringValue?: string;
  booleanValue?: boolean;
  timestampValue?: string;
  arrayValue?: { values?: FirestoreRestValue[] };
  mapValue?: { fields?: Record<string, FirestoreRestValue> };
}

async function fetchFirestoreRestSurvey(surveyId: string): Promise<SurveyRecord | null> {
  if (typeof fetch !== 'function') return null;
  const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${encodeURIComponent(
    firebaseConfig.firestoreDatabaseId
  )}/documents/surveys/${encodeURIComponent(surveyId)}?key=${encodeURIComponent(firebaseConfig.apiKey)}`;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller && typeof window !== 'undefined' ? window.setTimeout(() => controller.abort(), 9000) : null;
  try {
    const res = await fetch(endpoint, controller ? { signal: controller.signal } : undefined);
    if (!res.ok) return null;
    const json = (await res.json()) as { fields?: Record<string, FirestoreRestValue> };
    const f = json?.fields;
    if (!f) return null;

    const rawQuestions: SurveyQuestion[] = (f.questions?.arrayValue?.values || []).map((item, idx) => {
      const qf = item.mapValue?.fields || {};
      const opts = (qf.options?.arrayValue?.values || [])
        .map((v) => String(v.stringValue || '').trim())
        .filter(Boolean);
      return {
        id: String(qf.id?.stringValue || `q_${idx + 1}`),
        type: (qf.type?.stringValue || 'single') as SurveyQuestionType,
        promptAr: String(qf.promptAr?.stringValue || ''),
        promptEn: String(qf.promptEn?.stringValue || ''),
        required: Boolean(qf.required?.booleanValue),
        options: opts,
      };
    });

    const createdAt = f.createdAt?.timestampValue || new Date().toISOString();
    const updatedAt = f.updatedAt?.timestampValue || createdAt;
    return {
      surveyId: String(f.surveyId?.stringValue || surveyId),
      titleAr: String(f.titleAr?.stringValue || ''),
      titleEn: String(f.titleEn?.stringValue || ''),
      descriptionAr: String(f.descriptionAr?.stringValue || ''),
      descriptionEn: String(f.descriptionEn?.stringValue || ''),
      status: f.status?.stringValue === 'closed' ? 'closed' : 'active',
      notifyInApp: Boolean(f.notifyInApp?.booleanValue),
      questions: normalizeSurveyQuestions(rawQuestions),
      createdBy: String(f.createdBy?.stringValue || ''),
      createdAt,
      updatedAt,
    };
  } catch {
    return null;
  } finally {
    if (timer !== null && typeof window !== 'undefined') {
      window.clearTimeout(timer);
    }
  }
}

export async function fetchSurveyById(surveyId: string): Promise<SurveyRecord | null> {
  assertValidId(surveyId);
  const path = `surveys/${surveyId}`;
  const sdkReachable = await ensureFirestoreSdkReachable(false);
  if (sdkReachable) {
    try {
      const snap = await getDoc(doc(db, 'surveys', surveyId));
      if (!snap.exists()) return null;
      return mapSurveySnapshot(snap.id, snap.data() as Record<string, unknown>);
    } catch {
      // Fallback to REST API for guest/slow WebChannel
    }
  }
  const restSurvey = await fetchFirestoreRestSurvey(surveyId);
  if (restSurvey) return restSurvey;
  if (!sdkReachable) return null;
  try {
    const snap = await getDoc(doc(db, 'surveys', surveyId));
    if (!snap.exists()) return null;
    return mapSurveySnapshot(snap.id, snap.data() as Record<string, unknown>);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

async function fetchFirestoreRestActiveSurveys(): Promise<SurveyRecord[] | null> {
  if (typeof fetch !== 'function') return null;
  const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${encodeURIComponent(
    firebaseConfig.firestoreDatabaseId
  )}/documents:runQuery?key=${encodeURIComponent(firebaseConfig.apiKey)}`;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller && typeof window !== 'undefined' ? window.setTimeout(() => controller.abort(), 9000) : null;
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: 'surveys' }],
          where: {
            compositeFilter: {
              op: 'AND',
              filters: [
                {
                  fieldFilter: {
                    field: { fieldPath: 'status' },
                    op: 'EQUAL',
                    value: { stringValue: 'active' },
                  },
                },
                {
                  fieldFilter: {
                    field: { fieldPath: 'notifyInApp' },
                    op: 'EQUAL',
                    value: { booleanValue: true },
                  },
                },
              ],
            },
          },
          limit: 10,
        },
      }),
      ...(controller ? { signal: controller.signal } : {}),
    });
    if (!res.ok) return null;
    const rows = (await res.json()) as Array<{
      document?: { name?: string; fields?: Record<string, FirestoreRestValue> };
    }>;
    const out: SurveyRecord[] = [];
    for (const row of rows) {
      const f = row.document?.fields;
      if (!f) continue;
      const docId = row.document?.name?.split('/').pop() || '';
      const rawQuestions: SurveyQuestion[] = (f.questions?.arrayValue?.values || []).map((item, idx) => {
        const qf = item.mapValue?.fields || {};
        const opts = (qf.options?.arrayValue?.values || [])
          .map((v) => String(v.stringValue || '').trim())
          .filter(Boolean);
        return {
          id: String(qf.id?.stringValue || `q_${idx + 1}`),
          type: (qf.type?.stringValue || 'single') as SurveyQuestionType,
          promptAr: String(qf.promptAr?.stringValue || ''),
          promptEn: String(qf.promptEn?.stringValue || ''),
          required: Boolean(qf.required?.booleanValue),
          options: opts,
        };
      });
      const createdAt = f.createdAt?.timestampValue || new Date().toISOString();
      const updatedAt = f.updatedAt?.timestampValue || createdAt;
      out.push({
        surveyId: String(f.surveyId?.stringValue || docId),
        titleAr: String(f.titleAr?.stringValue || ''),
        titleEn: String(f.titleEn?.stringValue || ''),
        descriptionAr: String(f.descriptionAr?.stringValue || ''),
        descriptionEn: String(f.descriptionEn?.stringValue || ''),
        status: 'active',
        notifyInApp: Boolean(f.notifyInApp?.booleanValue),
        questions: normalizeSurveyQuestions(rawQuestions),
        createdBy: String(f.createdBy?.stringValue || ''),
        createdAt,
        updatedAt,
      });
    }
    return out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch {
    return null;
  } finally {
    if (timer !== null && typeof window !== 'undefined') {
      window.clearTimeout(timer);
    }
  }
}

export function subscribeToActiveInAppSurveys(cb: (surveys: SurveyRecord[]) => void): () => void {
  let active = true;
  const syncRest = () => {
    void fetchFirestoreRestActiveSurveys().then((list) => {
      if (active && list) cb(list);
    });
  };
  const stopSdk = subscribeSdkWithRecovery(() => {
    const q = query(
      collection(db, 'surveys'),
      where('status', '==', 'active'),
      where('notifyInApp', '==', true),
      limit(10)
    );
    return onSnapshot(
      q,
      (snap) => {
        if (!active) return;
        const list = snap.docs
          .map((d) => mapSurveySnapshot(d.id, d.data() as Record<string, unknown>))
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        cb(list);
      },
      () => {
        cb([]);
      }
    );
  }, syncRest);
  return () => {
    active = false;
    stopSdk();
  };
}

export function subscribeToAllSurveysAdmin(cb: (surveys: SurveyRecord[]) => void): () => void {
  let active = true;
  const stopSdk = subscribeSdkWithRecovery(() => {
    const q = query(collection(db, 'surveys'), orderBy('createdAt', 'desc'), limit(60));
    return onSnapshot(
      q,
      (snap) => {
        if (!active) return;
        const list = snap.docs.map((d) => mapSurveySnapshot(d.id, d.data() as Record<string, unknown>));
        cb(list);
      },
      () => {
        cb([]);
      }
    );
  });
  return () => {
    active = false;
    stopSdk();
  };
}

export async function createSurveyAdmin(input: {
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  descriptionEn: string;
  status: SurveyStatus;
  notifyInApp: boolean;
  questions: SurveyQuestion[];
}): Promise<SurveyRecord> {
  const currentUser = await ensureFreshVerifiedAuthToken();
  const surveyId = `srv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  assertValidId(surveyId);
  const questions = normalizeSurveyQuestions(input.questions);
  if (questions.length === 0) {
    throw new Error('At least 1 question is required');
  }
  const titleAr = input.titleAr.trim().slice(0, 160);
  if (!titleAr) {
    throw new Error('Survey Arabic title is required');
  }

  const path = `surveys/${surveyId}`;
  const payload = {
    surveyId,
    titleAr,
    titleEn: input.titleEn.trim().slice(0, 160),
    descriptionAr: input.descriptionAr.trim().slice(0, 1500),
    descriptionEn: input.descriptionEn.trim().slice(0, 1500),
    status: (input.status === 'closed' ? 'closed' : 'active') as SurveyStatus,
    notifyInApp: Boolean(input.notifyInApp),
    questions,
    createdBy: currentUser.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'surveys', surveyId), payload);
    const nowIso = new Date().toISOString();
    return {
      ...payload,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSurveyAdmin(
  surveyId: string,
  patch: {
    titleAr: string;
    titleEn: string;
    descriptionAr: string;
    descriptionEn: string;
    status: SurveyStatus;
    notifyInApp: boolean;
    questions: SurveyQuestion[];
  }
): Promise<void> {
  await ensureFreshVerifiedAuthToken();
  assertValidId(surveyId);
  const questions = normalizeSurveyQuestions(patch.questions);
  if (questions.length === 0) {
    throw new Error('At least 1 question is required');
  }
  const titleAr = patch.titleAr.trim().slice(0, 160);
  if (!titleAr) {
    throw new Error('Survey Arabic title is required');
  }
  const path = `surveys/${surveyId}`;
  try {
    await updateDoc(doc(db, 'surveys', surveyId), {
      titleAr,
      titleEn: patch.titleEn.trim().slice(0, 160),
      descriptionAr: patch.descriptionAr.trim().slice(0, 1500),
      descriptionEn: patch.descriptionEn.trim().slice(0, 1500),
      status: patch.status === 'closed' ? 'closed' : 'active',
      notifyInApp: Boolean(patch.notifyInApp),
      questions,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSurveyAdmin(surveyId: string): Promise<void> {
  await ensureFreshVerifiedAuthToken();
  assertValidId(surveyId);
  const path = `surveys/${surveyId}`;
  try {
    await deleteDoc(doc(db, 'surveys', surveyId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function submitSurveyResponse(input: {
  surveyId: string;
  respondentName: string;
  answers: SurveyAnswerItem[];
  source: 'app' | 'link';
  language: Language;
}): Promise<SurveyResponseRecord> {
  assertValidId(input.surveyId);
  const responseId = `res_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  assertValidId(responseId);

  const respondentUid = auth.currentUser?.uid || 'guest';
  assertValidId(respondentUid);

  const cleanAnswers = input.answers
    .slice(0, 15)
    .map((a) => ({
      questionId: a.questionId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) || 'q_1',
      answerText: String(a.answerText || '').trim().slice(0, 2000),
    }));
  if (cleanAnswers.length === 0) {
    throw new Error('At least 1 answer is required');
  }

  const path = `surveys/${input.surveyId}/responses/${responseId}`;
  const payload = {
    responseId,
    surveyId: input.surveyId,
    respondentUid,
    respondentName: (input.respondentName || '').trim().slice(0, 80),
    answers: cleanAnswers,
    source: (input.source === 'link' ? 'link' : 'app') as 'app' | 'link',
    language: (input.language === 'en' ? 'en' : 'ar') as Language,
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'surveys', input.surveyId, 'responses', responseId), payload);
    return {
      ...payload,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeToSurveyResponsesAdmin(
  surveyId: string,
  cb: (responses: SurveyResponseRecord[]) => void
): () => void {
  if (!surveyId) {
    cb([]);
    return () => {};
  }
  assertValidId(surveyId);
  let active = true;
  const stopSdk = subscribeSdkWithRecovery(() => {
    const q = query(
      collection(db, 'surveys', surveyId, 'responses'),
      orderBy('createdAt', 'desc'),
      limit(500)
    );
    return onSnapshot(
      q,
      (snap) => {
        if (!active) return;
        const list: SurveyResponseRecord[] = snap.docs.map((d) => {
          const data = d.data();
          const createdAt =
            data.createdAt instanceof Timestamp
              ? data.createdAt.toDate().toISOString()
              : new Date().toISOString();
          const answers = Array.isArray(data.answers)
            ? (data.answers as SurveyAnswerItem[]).map((a) => ({
                questionId: String(a.questionId || ''),
                answerText: String(a.answerText || ''),
              }))
            : [];
          return {
            responseId: String(data.responseId || d.id),
            surveyId: String(data.surveyId || surveyId),
            respondentUid: String(data.respondentUid || 'guest'),
            respondentName: String(data.respondentName || ''),
            answers,
            source: data.source === 'link' ? 'link' : 'app',
            language: data.language === 'en' ? 'en' : 'ar',
            createdAt,
          };
        });
        cb(list);
      },
      () => {
        cb([]);
      }
    );
  });
  return () => {
    active = false;
    stopSdk();
  };
}

// ============================================================
// App Broadcast Notifications (/appNotifications/{notificationId})
// ============================================================

const VALID_NOTIFICATION_ROUTES = new Set<AppNotificationTargetRoute>([
  '',
  '/',
  '/quran',
  '/tafsir',
  '/recitations',
  '/library',
  '/adhkar',
  '/prayer-times',
  '/profile',
]);

export function sanitizeNotificationRoute(raw: string | undefined): AppNotificationTargetRoute {
  const val = (raw || '').trim() as AppNotificationTargetRoute;
  return VALID_NOTIFICATION_ROUTES.has(val) ? val : '';
}

export function sanitizeNotificationActionUrl(raw: string | undefined): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (/^https:\/\/[^\s]+$/i.test(trimmed)) {
    return trimmed.replace(/^https:\/\//i, 'https://').slice(0, 1000);
  }
  return '';
}

function normalizeNotificationCategory(raw: unknown): AppNotificationCategory {
  if (raw === 'update' || raw === 'reminder' || raw === 'maintenance') return raw;
  return 'announcement';
}

function mapAppNotificationSnapshot(id: string, data: Record<string, unknown>): AppNotificationRecord {
  const createdAt =
    data.createdAt instanceof Timestamp
      ? data.createdAt.toDate().toISOString()
      : typeof data.createdAt === 'string'
      ? data.createdAt
      : new Date().toISOString();
  const updatedAt =
    data.updatedAt instanceof Timestamp
      ? data.updatedAt.toDate().toISOString()
      : typeof data.updatedAt === 'string'
      ? data.updatedAt
      : createdAt;
  return {
    notificationId: String(data.notificationId || id),
    titleAr: String(data.titleAr || '').slice(0, 140),
    titleEn: String(data.titleEn || '').slice(0, 140),
    bodyAr: String(data.bodyAr || '').slice(0, 1000),
    bodyEn: String(data.bodyEn || '').slice(0, 1000),
    category: normalizeNotificationCategory(data.category),
    targetRoute: sanitizeNotificationRoute(typeof data.targetRoute === 'string' ? data.targetRoute : ''),
    actionUrl: sanitizeNotificationActionUrl(typeof data.actionUrl === 'string' ? data.actionUrl : ''),
    status: data.status === 'archived' ? 'archived' : 'active',
    sendPush: Boolean(data.sendPush),
    createdBy: String(data.createdBy || ''),
    createdAt,
    updatedAt,
  };
}

async function fetchFirestoreRestAppNotifications(): Promise<AppNotificationRecord[] | null> {
  if (typeof fetch !== 'function') return null;
  const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${encodeURIComponent(
    firebaseConfig.firestoreDatabaseId
  )}/documents:runQuery?key=${encodeURIComponent(firebaseConfig.apiKey)}`;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller && typeof window !== 'undefined' ? window.setTimeout(() => controller.abort(), 9000) : null;
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: 'appNotifications' }],
          where: {
            fieldFilter: {
              field: { fieldPath: 'status' },
              op: 'EQUAL',
              value: { stringValue: 'active' },
            },
          },
          limit: 30,
        },
      }),
      ...(controller ? { signal: controller.signal } : {}),
    });
    if (!res.ok) return null;
    const rows = (await res.json()) as Array<{
      document?: { name?: string; fields?: Record<string, FirestoreRestValue> };
    }>;
    const list: AppNotificationRecord[] = [];
    for (const row of rows) {
      const f = row.document?.fields;
      if (!f) continue;
      const docId = row.document?.name?.split('/').pop() || '';
      const createdAt = f.createdAt?.timestampValue || new Date().toISOString();
      const updatedAt = f.updatedAt?.timestampValue || createdAt;
      list.push({
        notificationId: String(f.notificationId?.stringValue || docId),
        titleAr: String(f.titleAr?.stringValue || '').slice(0, 140),
        titleEn: String(f.titleEn?.stringValue || '').slice(0, 140),
        bodyAr: String(f.bodyAr?.stringValue || '').slice(0, 1000),
        bodyEn: String(f.bodyEn?.stringValue || '').slice(0, 1000),
        category: normalizeNotificationCategory(f.category?.stringValue),
        targetRoute: sanitizeNotificationRoute(f.targetRoute?.stringValue),
        actionUrl: sanitizeNotificationActionUrl(f.actionUrl?.stringValue),
        status: 'active',
        sendPush: Boolean(f.sendPush?.booleanValue),
        createdBy: String(f.createdBy?.stringValue || ''),
        createdAt,
        updatedAt,
      });
    }
    return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch {
    return null;
  } finally {
    if (timer !== null && typeof window !== 'undefined') {
      window.clearTimeout(timer);
    }
  }
}

export function subscribeToActiveAppNotifications(
  cb: (notifications: AppNotificationRecord[]) => void
): () => void {
  let active = true;
  const syncRest = () => {
    void fetchFirestoreRestAppNotifications().then((list) => {
      if (active && list) cb(list);
    });
  };
  const stopSdk = subscribeSdkWithRecovery(() => {
    const q = query(
      collection(db, 'appNotifications'),
      where('status', '==', 'active'),
      limit(30)
    );
    return onSnapshot(
      q,
      (snap) => {
        if (!active) return;
        const list = snap.docs
          .map((d) => mapAppNotificationSnapshot(d.id, d.data() as Record<string, unknown>))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        cb(list);
      },
      (error) => {
        console.warn('App notifications subscription warning:', error);
      }
    );
  }, syncRest);
  return () => {
    active = false;
    stopSdk();
  };
}

export function subscribeToAllAppNotificationsAdmin(
  cb: (notifications: AppNotificationRecord[]) => void
): () => void {
  let active = true;
  const stopSdk = subscribeSdkWithRecovery(() => {
    const q = query(collection(db, 'appNotifications'), orderBy('createdAt', 'desc'), limit(60));
    return onSnapshot(
      q,
      (snap) => {
        if (!active) return;
        const list = snap.docs.map((d) =>
          mapAppNotificationSnapshot(d.id, d.data() as Record<string, unknown>)
        );
        cb(list);
      },
      () => {
        cb([]);
      }
    );
  });
  return () => {
    active = false;
    stopSdk();
  };
}

export async function createAppNotificationAdmin(input: {
  titleAr: string;
  titleEn: string;
  bodyAr: string;
  bodyEn: string;
  category: AppNotificationCategory;
  targetRoute: AppNotificationTargetRoute;
  actionUrl: string;
  status: AppNotificationStatus;
  sendPush: boolean;
}): Promise<AppNotificationRecord> {
  const currentUser = await ensureFreshVerifiedAuthToken();
  const notificationId = `ntf_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  assertValidId(notificationId);

  const titleAr = input.titleAr.trim().slice(0, 140);
  const bodyAr = input.bodyAr.trim().slice(0, 1000);
  if (!titleAr || !bodyAr) {
    throw new Error('Notification Arabic title and body are required');
  }
  const rawActionUrl = (input.actionUrl || '').trim();
  const safeActionUrl = sanitizeNotificationActionUrl(rawActionUrl);
  if (rawActionUrl && !safeActionUrl) {
    throw new Error('Notification external link must start with https://');
  }

  const path = `appNotifications/${notificationId}`;
  const payload = {
    notificationId,
    titleAr,
    titleEn: (input.titleEn || '').trim().slice(0, 140),
    bodyAr,
    bodyEn: (input.bodyEn || '').trim().slice(0, 1000),
    category: normalizeNotificationCategory(input.category),
    targetRoute: sanitizeNotificationRoute(input.targetRoute),
    actionUrl: safeActionUrl,
    status: (input.status === 'archived' ? 'archived' : 'active') as AppNotificationStatus,
    sendPush: Boolean(input.sendPush),
    createdBy: currentUser.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'appNotifications', notificationId), payload);
    const nowIso = new Date().toISOString();
    return {
      ...payload,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAppNotificationAdmin(
  notificationId: string,
  patch: {
    titleAr: string;
    titleEn: string;
    bodyAr: string;
    bodyEn: string;
    category: AppNotificationCategory;
    targetRoute: AppNotificationTargetRoute;
    actionUrl: string;
    status: AppNotificationStatus;
    sendPush: boolean;
  }
): Promise<void> {
  await ensureFreshVerifiedAuthToken();
  assertValidId(notificationId);
  const titleAr = patch.titleAr.trim().slice(0, 140);
  const bodyAr = patch.bodyAr.trim().slice(0, 1000);
  if (!titleAr || !bodyAr) {
    throw new Error('Notification Arabic title and body are required');
  }
  const rawActionUrl = (patch.actionUrl || '').trim();
  const safeActionUrl = sanitizeNotificationActionUrl(rawActionUrl);
  if (rawActionUrl && !safeActionUrl) {
    throw new Error('Notification external link must start with https://');
  }
  const path = `appNotifications/${notificationId}`;
  try {
    await updateDoc(doc(db, 'appNotifications', notificationId), {
      titleAr,
      titleEn: (patch.titleEn || '').trim().slice(0, 140),
      bodyAr,
      bodyEn: (patch.bodyEn || '').trim().slice(0, 1000),
      category: normalizeNotificationCategory(patch.category),
      targetRoute: sanitizeNotificationRoute(patch.targetRoute),
      actionUrl: safeActionUrl,
      status: (patch.status === 'archived' ? 'archived' : 'active') as AppNotificationStatus,
      sendPush: Boolean(patch.sendPush),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAppNotificationAdmin(notificationId: string): Promise<void> {
  await ensureFreshVerifiedAuthToken();
  assertValidId(notificationId);
  const path = `appNotifications/${notificationId}`;
  try {
    await deleteDoc(doc(db, 'appNotifications', notificationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
