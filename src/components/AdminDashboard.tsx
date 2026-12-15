import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AdminCopilotAdvice,
  AdminPermissionMap,
  AdminPermissionScope,
  AdminRolePreset,
  AdminRoleRecord,
  AiConfig,
  AppAppearance,
  AppDownloadConfig,
  AppLogoScale,
  AppNotificationCategory,
  AppNotificationRecord,
  AppNotificationStatus,
  AppNotificationTargetRoute,
  AppReleaseChannel,
  AppReleaseRecord,
  AppReleaseRolloutMode,
  BuiltinAppIconKey,
  CustomIconRecord,
  NavIconsConfig,
  AppUpdateConfig,
  Language,
  OfficialPlatformsConfig,
  PrayerAudioSlotKey,
  PrayerReminderSlotKey,
  PrayerRemoteConfig,
  RegisteredUserSummary,
  RemotePrayerSoundMode,
  SeasonalEffectType,
  SupportMessage,
  SupportTicket,
  SupportTicketStatus,
  SurveyRecord,
  VisitRecord,
} from '../types/nour';
import {
  addAdminRole,
  ADMIN_PERMISSION_SCOPES,
  ADMIN_ROLE_PRESETS,
  AI_FONT_FAMILY_OPTIONS,
  AI_FONT_SCALE_OPTIONS,
  APP_LOGO_SCALE_OPTIONS,
  auth,
  BUILTIN_APP_ICON_KEYS,
  createAppNotificationAdmin,
  DEFAULT_AI_CONFIG,
  DEFAULT_APP_APPEARANCE,
  DEFAULT_APP_DOWNLOAD_CONFIG,
  DEFAULT_APP_UPDATE_CONFIG,
  DEFAULT_LEGACY_COADMIN_PERMISSIONS,
  DEFAULT_NAV_ICONS,
  DEFAULT_OFFICIAL_PLATFORMS_CONFIG,
  DEFAULT_PRAYER_REMOTE_CONFIG,
  PRAYER_REMINDER_SLOT_KEYS,
  createEmptyPrayerReminders,
  deleteAppNotificationAdmin,
  deleteAppRelease,
  deleteCustomIcon,
  fetchCurrentAdminRole,
  FULL_ROOT_ADMIN_PERMISSIONS,
  getAiFontClass,
  getAiTextSizeClass,
  getAppLogoSizeClass,
  getPresetAdminPermissions,
  ICON_HIDDEN_VALUE,
  isAppDownloadAvailable,
  normalizeAppLogoScale,
  normalizeSeasonalEffect,
  publishAppRelease,
  resolveAppIconSlot,
  sanitizeOfficialPlatformIconUrl,
  sanitizeOfficialPlatformUrl,
  subscribeToAllAppNotificationsAdmin,
  subscribeToAppReleases,
  subscribeToCustomIcons,
  subscribeToNavIcons,
  updateAdminRolePermissions,
  updateAiConfig,
  updateAppNotificationAdmin,
  updateAppReleaseStatus,
  updateNavIcons,
  updateOfficialPlatformsConfig,
  updatePrayerRemoteConfig,
  upsertCustomIcon,
  sanitizeAppDownloadHttpsUrl,
  sanitizeIconUrl,
  deleteReciterPortrait,
  deleteVisitRecord,
  fetchAdminAnalytics,
  fetchAdminRoles,
  fetchAdminUsersList,
  logoutAccount,
  mapFirebaseAuthError,
  removeAdminRole,
  ROOT_ADMIN_EMAIL,
  sanitizeAppearanceUrl,
  sanitizeAppUpdateUrl,
  sanitizeReciterPhotoUrl,
  sendSupportMessage,
  signInEmail,
  signInGoogle,
  subscribeToAllSupportTickets,
  subscribeToAuth,
  subscribeToReciterPortraits,
  subscribeToTicketMessages,
  updateAppAppearance,
  updateAppDownloadConfig,
  updateAppUpdateConfig,
  updateSupportTicketStatus,
  uploadPrayerAudioAsset,
  upsertReciterPortrait,
} from '../services/firebase';
import {
  ADMIN_PANEL_VERSION,
  compareSemver,
  CURRENT_APP_VERSION,
  CURRENT_BUILD_NUMBER,
  doesAppRequireUpdate,
  isValidHttpsUpdateLink,
} from '../config/appVersion';
import {
  draftAiNotification,
  requestAdminPanelAdvice,
  requestAiTicketReplyDraft,
} from '../services/adminAi';
import {
  cacheLocalPrayerAudioFileForAdmin,
  getPrayerLabel,
  getSyncedPrayerAudioSlotsStatus,
  playFajrAlarmPreview,
  playPrePrayerVoiceAlert,
  PRAYER_AUDIO_ASSETS_SYNCED_EVENT,
  PRAYER_SOUND_OPTIONS,
  stopPrayerAlertSound,
} from '../services/prayerNotificationService';
import { fetchReciters } from '../services/mp3QuranApi';
import { getCustomReciterPortraitsMap, setCustomReciterPortraitsMap } from '../services/reciterPortraits';
import {
  AutoReciterBatchMatch,
  AutoReciterCandidate,
  AutoSearchProgress,
  ReciterCandidateSource,
  autoSearchMissingReciterPhotos,
  searchCandidatesForSingleReciter,
} from '../services/reciterAutoPhotoSearch';
import { Reciter } from '../types/nour';
import { ReciterAvatar } from './ReciterAvatar';
import { getTicketCategoryLabel, getTicketStatusMeta } from './SupportTicketsPanel';
import { formatNumber } from '../i18n/translations';
import { GoogleBrandIcon } from './GoogleBrandIcon';
import { AdminStationeryStudio } from './AdminStationeryStudio';
import { AdminSurveysPanel } from './AdminSurveysPanel';
import { SurveyResponderModal } from './SurveyResponderModal';
import { CrystalSlotIcon } from './CrystalSymbolIcon';
import {
  SEASONAL_EFFECT_OPTIONS,
  SeasonalCompanionCrown,
  SeasonalSearchTrim,
} from './SeasonalEffects';
import {
  OFFICIAL_PLATFORMS_CATALOG,
  OfficialPlatformLogo,
  OfficialPlatformMeta,
  OfficialPlatformsSection,
} from './OfficialPlatformsSection';
const nourLogoImg = '/assets/aistudio/1000510656_59c81d11.png';
import crystalBackdropImg from '../assets/images/crystal_player_backdrop_1796480054499.jpg';

interface AdminDashboardProps {
  lang: Language;
  currentAppearance: AppAppearance;
  currentAppUpdate: AppUpdateConfig;
  currentAppDownload: AppDownloadConfig;
  currentPrayerConfig: PrayerRemoteConfig;
  currentAiConfig: AiConfig;
  currentOfficialPlatforms: OfficialPlatformsConfig;
  initialTab?: AdminTab;
  onExitAdmin: () => void;
}

export type AdminTab =
  | 'analytics'
  | 'copilot'
  | 'notifications'
  | 'aiAssistant'
  | 'prayerSync'
  | 'surveys'
  | 'updates'
  | 'appDownload'
  | 'officialPlatforms'
  | 'users'
  | 'reciters'
  | 'appearance'
  | 'navIcons'
  | 'stationery'
  | 'support'
  | 'admins';
type TimeframeFilter = 'today' | '7d' | 'all';
type DeviceFilter = 'all' | 'mobile' | 'tablet' | 'desktop';

const ADMIN_TAB_REQUIRED_SCOPE: Record<AdminTab, AdminPermissionScope | 'root'> = {
  analytics: 'analytics',
  copilot: 'ai',
  notifications: 'communications',
  aiAssistant: 'ai',
  prayerSync: 'prayer',
  surveys: 'communications',
  updates: 'releases',
  appDownload: 'releases',
  officialPlatforms: 'appearance',
  users: 'root',
  reciters: 'reciters',
  appearance: 'appearance',
  navIcons: 'appearance',
  stationery: 'appearance',
  support: 'support',
  admins: 'root',
};

const PRESET_BACKGROUNDS = [
  {
    id: 'default_mosque' as const,
    labelAr: 'المسجد المضيء (الصورة المرفوعة)',
    labelEn: 'Illuminated Mosque (Uploaded)',
    url: '/src/assets/images/mosque_backdrop.png',
  },
  {
    id: 'preset_read' as const,
    labelAr: 'مصحف المدينة',
    labelEn: 'Madina Mushaf',
    url: '/src/assets/images/onboarding_read_art_1795615768427.jpg',
  },
  {
    id: 'preset_listen' as const,
    labelAr: 'محراب التلاوة',
    labelEn: 'Recitation Mihrab',
    url: '/src/assets/images/onboarding_listen_art_1795615769269.jpg',
  },
  {
    id: 'preset_mem' as const,
    labelAr: 'نور الفجر',
    labelEn: 'Dawn Light',
    url: '/src/assets/images/onboarding_memorize_art_1795615768961.jpg',
  },
  {
    id: 'none' as const,
    labelAr: 'بدون صورة خلفية (تدرج هادئ)',
    labelEn: 'No Image (Soft Gradient)',
    url: '',
  },
];

function isSyriaEntry(code: string, country?: string): boolean {
  const cleanCode = code.trim().toUpperCase();
  const cleanCountry = (country || '').trim().toLowerCase();
  return (
    cleanCode === 'SY' ||
    cleanCountry.includes('syria') ||
    cleanCountry.includes('سوريا') ||
    cleanCountry.includes('سورية')
  );
}

function CountryFlag({ code, country }: { code: string; country?: string }) {
  if (isSyriaEntry(code, country)) {
    return (
      <svg
        viewBox="0 0 30 20"
        className="w-6 h-4 rounded-[3px] border border-black/15 shadow-xs shrink-0 inline-block"
        role="img"
        aria-label="Syria"
      >
        <rect width="30" height="6.67" y="0" fill="#007A3D" />
        <rect width="30" height="6.67" y="6.67" fill="#FFFFFF" />
        <rect width="30" height="6.67" y="13.33" fill="#111111" />
        {[7.5, 15, 22.5].map((cx) => (
          <polygon
            key={cx}
            fill="#CE1126"
            points={`${cx},7.9 ${cx + 0.52},9.42 ${cx + 2.1},9.42 ${cx + 0.82},10.35 ${cx + 1.3},11.88 ${cx},10.95 ${cx - 1.3},11.88 ${cx - 0.82},10.35 ${cx - 2.1},9.42 ${cx - 0.52},9.42`}
          />
        ))}
      </svg>
    );
  }

  const clean = code.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(clean) || clean === 'XX') {
    return (
      <span className="material-symbols-outlined text-[16px] text-[#6C1530] dark:text-[#FFB2BF] shrink-0" aria-hidden="true">
        public
      </span>
    );
  }
  const emoji = String.fromCodePoint(...Array.from(clean).map((c) => 127397 + c.charCodeAt(0)));
  return <span className="text-base leading-none shrink-0">{emoji}</span>;
}

async function compressImageFileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const maxDim = 1400;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const mime = file.type === 'image/png' ? 'image/webp' : 'image/jpeg';
        let dataUrl = canvas.toDataURL(mime, 0.78);
        if (dataUrl.length > 360000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.6);
        }
        if (dataUrl.length > 395000) {
          reject(new Error('Image too large after compression'));
          return;
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

async function compressReciterAvatarToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const size = 320;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }
        // Center-crop square keeping upper portrait framing
        const minSide = Math.min(img.width, img.height);
        const sx = Math.max(0, (img.width - minSide) / 2);
        const sy = Math.max(0, Math.min(img.height - minSide, (img.height - minSide) * 0.2));
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

        let dataUrl = canvas.toDataURL('image/webp', 0.82);
        if (!dataUrl.startsWith('data:image/webp') || dataUrl.length > 150000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        }
        if (dataUrl.length > 170000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.65);
        }
        if (dataUrl.length > 178000) {
          reject(new Error('Image too large after compression'));
          return;
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

async function compressPlatformIconToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const size = 192;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }
        const minSide = Math.min(img.width, img.height);
        const sx = Math.max(0, (img.width - minSide) / 2);
        const sy = Math.max(0, (img.height - minSide) / 2);
        ctx.clearRect(0, 0, size, size);
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

        let dataUrl = canvas.toDataURL('image/webp', 0.86);
        if (!dataUrl.startsWith('data:image/webp') || dataUrl.length > 112000) {
          dataUrl = canvas.toDataURL('image/png');
        }
        if (dataUrl.length > 112000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        }
        if (dataUrl.length > 115000) {
          const smallCanvas = document.createElement('canvas');
          smallCanvas.width = 144;
          smallCanvas.height = 144;
          const smallCtx = smallCanvas.getContext('2d');
          if (smallCtx) {
            smallCtx.drawImage(img, sx, sy, minSide, minSide, 0, 0, 144, 144);
            dataUrl = smallCanvas.toDataURL('image/webp', 0.8);
            if (!dataUrl.startsWith('data:image/webp') || dataUrl.length > 115000) {
              dataUrl = smallCanvas.toDataURL('image/jpeg', 0.72);
            }
          }
        }
        if (dataUrl.length > 118000 || !sanitizeOfficialPlatformIconUrl(dataUrl)) {
          reject(new Error('Icon image is too large after compression'));
          return;
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  lang,
  currentAppearance,
  currentAppUpdate,
  currentAppDownload,
  currentPrayerConfig,
  currentAiConfig,
  currentOfficialPlatforms,
  initialTab = 'analytics',
  onExitAdmin,
}) => {
  const [user, setUser] = useState<User | null>(() => auth.currentUser);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [activeTab, setActiveTab] = useState<AdminTab>(initialTab);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [emailInput, setEmailInput] = useState('');
  const [passInput, setPassInput] = useState('');

  // Analytics State
  const [loadingStats, setLoadingStats] = useState(false);
  const [statsError, setStatsError] = useState<string | null>(null);
  const [visits, setVisits] = useState<VisitRecord[]>([]);
  const [totalRegisteredUsers, setTotalRegisteredUsers] = useState(0);
  const [countrySearch, setCountrySearch] = useState('');
  const [timeframeFilter, setTimeframeFilter] = useState<TimeframeFilter>('all');
  const [deviceFilter, setDeviceFilter] = useState<DeviceFilter>('all');
  const [deletingVisitId, setDeletingVisitId] = useState<string | null>(null);

  // Registered Users Directory State
  const [usersList, setUsersList] = useState<RegisteredUserSummary[]>([]);
  const [usersSearch, setUsersSearch] = useState('');
  const [loadingUsers, setLoadingUsers] = useState(false);

  // Co-Admins Management State & Separated Scopes
  const [adminRoles, setAdminRoles] = useState<AdminRoleRecord[]>([]);
  const [adminPermissions, setAdminPermissions] = useState<AdminPermissionMap>({
    appearance: false,
    reciters: false,
    prayer: false,
    releases: false,
    communications: false,
    ai: false,
    support: false,
    analytics: false,
  });
  const [newAdminUid, setNewAdminUid] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminPreset, setNewAdminPreset] = useState<AdminRolePreset>('full_ops');
  const [newAdminPerms, setNewAdminPerms] = useState<AdminPermissionMap>(() => ({
    ...DEFAULT_LEGACY_COADMIN_PERMISSIONS,
  }));
  const [editingAdminUid, setEditingAdminUid] = useState<string | null>(null);
  const [editingAdminPreset, setEditingAdminPreset] = useState<AdminRolePreset>('custom');
  const [editingAdminPerms, setEditingAdminPerms] = useState<AdminPermissionMap>(() => ({
    ...DEFAULT_LEGACY_COADMIN_PERMISSIONS,
  }));
  const [editingAdminSuspended, setEditingAdminSuspended] = useState(false);
  const [savingAdminEdit, setSavingAdminEdit] = useState(false);
  const [adminActionNotice, setAdminActionNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [savingAdminRole, setSavingAdminRole] = useState(false);

  // Appearance Editor State
  const [draftAppearance, setDraftAppearance] = useState<AppAppearance>(currentAppearance);
  const [customUrlInput, setCustomUrlInput] = useState(
    currentAppearance.backgroundType === 'custom_url' ? currentAppearance.backgroundUrl : ''
  );
  const [savingAppearance, setSavingAppearance] = useState(false);
  const [appearanceNotice, setAppearanceNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Nav & Global Icons Manager State
  const [navIcons, setNavIcons] = useState<NavIconsConfig>(DEFAULT_NAV_ICONS);
  const [draftNavIcons, setDraftNavIcons] = useState<NavIconsConfig>(DEFAULT_NAV_ICONS);
  const [savingNavIcons, setSavingNavIcons] = useState(false);
  const [navIconsNotice, setNavIconsNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Custom Arbitrary Icons State (customIcons collection)
  const [customIconsList, setCustomIconsList] = useState<CustomIconRecord[]>([]);
  const [editingCustomIconId, setEditingCustomIconId] = useState<string | null>(null);
  const [customTargetKey, setCustomTargetKey] = useState('assistant');
  const [customLabelAr, setCustomLabelAr] = useState('');
  const [customLabelEn, setCustomLabelEn] = useState('');
  const [customIconUrl, setCustomIconUrl] = useState('');
  const [savingCustomIcon, setSavingCustomIcon] = useState(false);
  const [customIconNotice, setCustomIconNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    const unsubNav = subscribeToNavIcons((icons) => {
      setNavIcons(icons);
      setDraftNavIcons(icons);
    });
    const unsubCustom = subscribeToCustomIcons(setCustomIconsList);
    return () => {
      unsubNav();
      unsubCustom();
    };
  }, []);

  const handleSaveNavIcons = async (target: NavIconsConfig = draftNavIcons) => {
    setSavingNavIcons(true);
    setNavIconsNotice(null);
    try {
      await updateNavIcons(target);
      setNavIconsNotice({
        type: 'ok',
        text: lang === 'ar' ? 'تم حفظ وتحديث جميع أيقونات التطبيق بنجاح.' : 'All app icons updated successfully for all users.',
      });
    } catch (err) {
      setNavIconsNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save app icons',
      });
    } finally {
      setSavingNavIcons(false);
    }
  };

  const handleUploadNavIconFile = async (key: BuiltinAppIconKey, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setNavIconsNotice(null);
    try {
      const dataUrl = await compressImageFileToDataUrl(file);
      setDraftNavIcons((prev) => ({ ...prev, [key]: dataUrl }));
    } catch (err) {
      setNavIconsNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to process icon image',
      });
    } finally {
      e.target.value = '';
    }
  };

  const handleUploadCustomIconFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCustomIconNotice(null);
    try {
      const dataUrl = await compressImageFileToDataUrl(file);
      setCustomIconUrl(dataUrl);
    } catch (err) {
      setCustomIconNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to process custom icon image',
      });
    } finally {
      e.target.value = '';
    }
  };

  const handleSaveCustomIcon = async (e: React.FormEvent) => {
    e.preventDefault();
    setCustomIconNotice(null);
    const cleanTarget = customTargetKey.trim();
    if (!cleanTarget) {
      setCustomIconNotice({
        type: 'err',
        text: lang === 'ar' ? 'يرجى تحديد اسم العنصر المستهدف.' : 'Please provide a target key.',
      });
      return;
    }
    if (!sanitizeIconUrl(customIconUrl)) {
      setCustomIconNotice({
        type: 'err',
        text:
          lang === 'ar'
            ? 'يرجى رفع صورة، أو إدخال رابط HTTPS صحيح، أو اختيار "بلا أيقونة".'
            : 'Please upload an image, enter a valid HTTPS URL, or choose No Icon.',
      });
      return;
    }
    setSavingCustomIcon(true);
    try {
      await upsertCustomIcon({
        iconId: editingCustomIconId || undefined,
        targetKey: cleanTarget,
        labelAr: customLabelAr.trim() || cleanTarget,
        labelEn: customLabelEn.trim() || cleanTarget,
        iconUrl: customIconUrl,
      });
      setCustomIconNotice({
        type: 'ok',
        text: lang === 'ar' ? 'تم حفظ الأيقونة المخصصة وتطبيقها فوراً.' : 'Custom icon saved and applied live.',
      });
      setEditingCustomIconId(null);
      setCustomLabelAr('');
      setCustomLabelEn('');
      setCustomIconUrl('');
    } catch (err) {
      setCustomIconNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save custom icon',
      });
    } finally {
      setSavingCustomIcon(false);
    }
  };

  const handleDeleteCustomIconItem = async (iconId: string) => {
    setCustomIconNotice(null);
    try {
      await deleteCustomIcon(iconId);
      if (editingCustomIconId === iconId) {
        setEditingCustomIconId(null);
        setCustomLabelAr('');
        setCustomLabelEn('');
        setCustomIconUrl('');
      }
      setCustomIconNotice({
        type: 'ok',
        text: lang === 'ar' ? 'تم حذف الأيقونة المخصصة.' : 'Custom icon deleted.',
      });
    } catch (err) {
      setCustomIconNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to delete custom icon',
      });
    }
  };

  // App Update & Release Management State
  const [draftUpdate, setDraftUpdate] = useState<AppUpdateConfig>(currentAppUpdate || DEFAULT_APP_UPDATE_CONFIG);
  const [savingUpdate, setSavingUpdate] = useState(false);
  const [updateNotice, setUpdateNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [appReleases, setAppReleases] = useState<AppReleaseRecord[]>([]);
  const [releaseChannel, setReleaseChannel] = useState<AppReleaseChannel>('stable');
  const [releaseBuildNum, setReleaseBuildNum] = useState<number>(CURRENT_BUILD_NUMBER + 1);
  const [savingRelease, setSavingRelease] = useState(false);

  // Public App Download (Direct HTTPS Link) State
  const [draftAppDownload, setDraftAppDownload] = useState<AppDownloadConfig>(
    currentAppDownload || DEFAULT_APP_DOWNLOAD_CONFIG
  );
  const [savingAppDownload, setSavingAppDownload] = useState(false);
  const [autoSyncApkToUpdate, setAutoSyncApkToUpdate] = useState(true);
  const [apkReleaseBuildNum, setApkReleaseBuildNum] = useState<number>(CURRENT_BUILD_NUMBER + 1);
  const [copiedDlLink, setCopiedDlLink] = useState(false);
  const [appDownloadNotice, setAppDownloadNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Admin App Broadcast Notifications State
  const [appNotifications, setAppNotifications] = useState<AppNotificationRecord[]>([]);
  const [notifEditingId, setNotifEditingId] = useState<string | null>(null);
  const [notifTitleAr, setNotifTitleAr] = useState('');
  const [notifTitleEn, setNotifTitleEn] = useState('');
  const [notifBodyAr, setNotifBodyAr] = useState('');
  const [notifBodyEn, setNotifBodyEn] = useState('');
  const [notifCategory, setNotifCategory] = useState<AppNotificationCategory>('announcement');
  const [notifTargetRoute, setNotifTargetRoute] = useState<AppNotificationTargetRoute>('');
  const [notifActionUrl, setNotifActionUrl] = useState('');
  const [notifSendPush, setNotifSendPush] = useState(true);
  const [notifStatus, setNotifStatus] = useState<AppNotificationStatus>('active');
  const [notifAiTopic, setNotifAiTopic] = useState('');
  const [notifAiDrafting, setNotifAiDrafting] = useState(false);
  const [notifSaving, setNotifSaving] = useState(false);
  const [notifNotice, setNotifNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Admin AI Copilot State
  const [copilotPrompt, setCopilotPrompt] = useState('');
  const [copilotAdvice, setCopilotAdvice] = useState<AdminCopilotAdvice | null>(null);
  const [copilotLoading, setCopilotLoading] = useState(false);
  const [copilotError, setCopilotError] = useState<string | null>(null);

  // AI Support Reply State
  const [ticketAiHint, setTicketAiHint] = useState('');
  const [ticketAiDrafting, setTicketAiDrafting] = useState(false);

  // Automatic Prayer & Readiness Voice Sync State
  const [draftPrayerCfg, setDraftPrayerCfg] = useState<PrayerRemoteConfig>(
    currentPrayerConfig || DEFAULT_PRAYER_REMOTE_CONFIG
  );
  const [savingPrayerCfg, setSavingPrayerCfg] = useState(false);
  const [testingPrayerVoice, setTestingPrayerVoice] = useState(false);
  const [testingFajrAlarm, setTestingFajrAlarm] = useState(false);
  const [testingReminderSlot, setTestingReminderSlot] = useState<PrayerReminderSlotKey | null>(null);
  const [uploadingAudioSlot, setUploadingAudioSlot] = useState<PrayerAudioSlotKey | null>(null);
  const [uploadAudioPct, setUploadAudioPct] = useState(0);
  const [localPreviewBlobs, setLocalPreviewBlobs] = useState<Partial<Record<PrayerAudioSlotKey, Blob>>>({});
  const [syncedOfflineSlots, setSyncedOfflineSlots] = useState(() => getSyncedPrayerAudioSlotsStatus());
  const [prayerCfgNotice, setPrayerCfgNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // AI Assistant Directives & Typography State
  const [draftAiConfig, setDraftAiConfig] = useState<AiConfig>(currentAiConfig || DEFAULT_AI_CONFIG);
  const [newAiCommandInput, setNewAiCommandInput] = useState('');
  const [savingAiConfig, setSavingAiConfig] = useState(false);
  const [aiConfigNotice, setAiConfigNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Official Platforms Links State
  const [draftPlatforms, setDraftPlatforms] = useState<OfficialPlatformsConfig>(
    currentOfficialPlatforms || DEFAULT_OFFICIAL_PLATFORMS_CONFIG
  );
  const [savingPlatforms, setSavingPlatforms] = useState(false);
  const [platformsNotice, setPlatformsNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Reciter Portraits Manager State
  const [recitersList, setRecitersList] = useState<Reciter[]>([]);
  const [loadingReciters, setLoadingReciters] = useState(false);
  const [reciterSearch, setReciterSearch] = useState('');
  const [reciterPhotoFilter, setReciterPhotoFilter] = useState<'all' | 'custom' | 'default'>('all');
  const [recitersVisibleCount, setRecitersVisibleCount] = useState(30);
  const [customPortraits, setCustomPortraits] = useState<Record<number, string>>(() =>
    getCustomReciterPortraitsMap()
  );
  const portraitsSyncReadyRef = useRef(false);
  const [reciterUrlDrafts, setReciterUrlDrafts] = useState<Record<number, string>>({});
  const [openUrlEditorId, setOpenUrlEditorId] = useState<number | null>(null);
  const [savingReciterId, setSavingReciterId] = useState<number | null>(null);
  const [reciterNotice, setReciterNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [autoSearchingBatch, setAutoSearchingBatch] = useState(false);
  const [autoSearchProgress, setAutoSearchProgress] = useState<AutoSearchProgress | null>(null);
  const [autoBatchMatches, setAutoBatchMatches] = useState<AutoReciterBatchMatch[]>([]);
  const [selectedAutoMatchIds, setSelectedAutoMatchIds] = useState<Record<number, boolean>>({});
  const [savingAutoBatch, setSavingAutoBatch] = useState(false);
  const [batchSaveProgress, setBatchSaveProgress] = useState<{ saved: number; total: number } | null>(null);
  const [singleAutoPanelId, setSingleAutoPanelId] = useState<number | null>(null);
  const [singleAutoQueryDrafts, setSingleAutoQueryDrafts] = useState<Record<number, string>>({});
  const [singleAutoCandidates, setSingleAutoCandidates] = useState<Record<number, AutoReciterCandidate[]>>({});
  const [loadingSingleAutoId, setLoadingSingleAutoId] = useState<number | null>(null);
  const [googleSearchWarning, setGoogleSearchWarning] = useState<string | null>(null);
  const autoSearchAbortRef = useRef<AbortController | null>(null);

  const formatCandidateSourceLabel = (source: ReciterCandidateSource | undefined, uiLang: string) => {
    switch (source) {
      case 'cloudflare':
        return 'Cloudflare AI';
      case 'google':
        return uiLang === 'ar' ? 'جوجل' : 'Google';
      case 'assabile':
        return uiLang === 'ar' ? 'السبيل' : 'Assabile';
      case 'wikidata':
        return uiLang === 'ar' ? 'ويكي بيانات' : 'Wikidata';
      case 'arwiki':
        return uiLang === 'ar' ? 'ويكيبيديا ع' : 'ar.wiki';
      case 'enwiki':
        return uiLang === 'ar' ? 'ويكيبيديا E' : 'en.wiki';
      case 'commons':
        return uiLang === 'ar' ? 'كومنز' : 'Commons';
      default:
        return uiLang === 'ar' ? 'بحث' : 'Web';
    }
  };

  useEffect(() => {
    return () => {
      autoSearchAbortRef.current?.abort();
    };
  }, []);

  // Support Tickets State
  const [supportTickets, setSupportTickets] = useState<SupportTicket[]>([]);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [ticketMessages, setTicketMessages] = useState<SupportMessage[]>([]);
  const [ticketStatusFilter, setTicketStatusFilter] = useState<'all' | SupportTicketStatus>('all');
  const [ticketSearch, setTicketSearch] = useState('');
  const [adminReplyText, setAdminReplyText] = useState('');
  const [sendingAdminReply, setSendingAdminReply] = useState(false);
  const [updatingTicketStatus, setUpdatingTicketStatus] = useState(false);
  const [supportNotice, setSupportNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [previewSurvey, setPreviewSurvey] = useState<SurveyRecord | null>(null);

  const isRootAdmin = Boolean(
    user?.emailVerified &&
      (user.email || '').trim().toLowerCase() === ROOT_ADMIN_EMAIL.toLowerCase()
  );

  const canAccessTab = useCallback(
    (tabId: AdminTab): boolean => {
      if (isRootAdmin) return true;
      const req = ADMIN_TAB_REQUIRED_SCOPE[tabId];
      if (req === 'root') return false;
      return Boolean(adminPermissions[req]);
    },
    [isRootAdmin, adminPermissions]
  );

  useEffect(() => {
    setDraftAppearance(currentAppearance);
    setCustomUrlInput(
      currentAppearance.backgroundType === 'custom_url' ? currentAppearance.backgroundUrl : ''
    );
  }, [currentAppearance]);

  useEffect(() => {
    setDraftUpdate(currentAppUpdate || DEFAULT_APP_UPDATE_CONFIG);
  }, [currentAppUpdate]);

  useEffect(() => {
    setDraftAppDownload(currentAppDownload || DEFAULT_APP_DOWNLOAD_CONFIG);
  }, [currentAppDownload]);

  useEffect(() => {
    setDraftPrayerCfg(currentPrayerConfig || DEFAULT_PRAYER_REMOTE_CONFIG);
  }, [currentPrayerConfig]);

  useEffect(() => {
    const refreshSynced = () => setSyncedOfflineSlots(getSyncedPrayerAudioSlotsStatus());
    window.addEventListener(PRAYER_AUDIO_ASSETS_SYNCED_EVENT, refreshSynced);
    return () => window.removeEventListener(PRAYER_AUDIO_ASSETS_SYNCED_EVENT, refreshSynced);
  }, []);

  useEffect(() => {
    setDraftAiConfig(currentAiConfig || DEFAULT_AI_CONFIG);
  }, [currentAiConfig]);

  useEffect(() => {
    setDraftPlatforms(currentOfficialPlatforms || DEFAULT_OFFICIAL_PLATFORMS_CONFIG);
  }, [currentOfficialPlatforms]);

  useEffect(() => {
    const unsub = subscribeToAuth(async (u) => {
      setUser(u);
      setCheckingAuth(true);
      const access = await fetchCurrentAdminRole(u);
      setIsAdmin(access.isActiveAdmin);
      setAdminPermissions(access.isRootAdmin ? { ...FULL_ROOT_ADMIN_PERMISSIONS } : access.permissions);
      setCheckingAuth(false);
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    if (canAccessTab(activeTab)) return;
    const allOrderedTabs: AdminTab[] = [
      'analytics',
      'notifications',
      'surveys',
      'updates',
      'appDownload',
      'prayerSync',
      'support',
      'aiAssistant',
      'copilot',
      'reciters',
      'appearance',
      'navIcons',
      'officialPlatforms',
      'stationery',
    ];
    const firstAllowed = allOrderedTabs.find((tab) => canAccessTab(tab));
    if (firstAllowed) {
      setActiveTab(firstAllowed);
    }
  }, [isAdmin, activeTab, canAccessTab]);

  useEffect(() => {
    if (!isAdmin) return;
    return subscribeToReciterPortraits((nextMap) => {
      portraitsSyncReadyRef.current = true;
      setCustomPortraits(nextMap);
    });
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin || !portraitsSyncReadyRef.current) return;
    setCustomReciterPortraitsMap(customPortraits);
  }, [isAdmin, customPortraits]);

  useEffect(() => {
    if (!isAdmin || (!isRootAdmin && !adminPermissions.releases)) {
      setAppReleases([]);
      return;
    }
    return subscribeToAppReleases(setAppReleases);
  }, [isAdmin, isRootAdmin, adminPermissions.releases]);

  useEffect(() => {
    if (!isAdmin || (!isRootAdmin && !adminPermissions.communications)) {
      setAppNotifications([]);
      return;
    }
    return subscribeToAllAppNotificationsAdmin(setAppNotifications);
  }, [isAdmin, isRootAdmin, adminPermissions.communications]);

  useEffect(() => {
    if (!isAdmin || (!isRootAdmin && !adminPermissions.support)) {
      setSupportTickets([]);
      return;
    }
    return subscribeToAllSupportTickets((list) => {
      setSupportTickets(list);
      setSelectedTicketId((prev) => {
        if (prev && list.some((t) => t.id === prev)) return prev;
        return list[0]?.id || null;
      });
    });
  }, [isAdmin, isRootAdmin, adminPermissions.support]);

  useEffect(() => {
    if (!isAdmin || (!isRootAdmin && !adminPermissions.support) || !selectedTicketId) {
      setTicketMessages([]);
      return;
    }
    return subscribeToTicketMessages(selectedTicketId, (msgs) => {
      setTicketMessages(msgs);
    });
  }, [isAdmin, isRootAdmin, adminPermissions.support, selectedTicketId]);

  const loadAnalytics = useCallback(async () => {
    if (!isAdmin || (!isRootAdmin && !adminPermissions.analytics)) return;
    setLoadingStats(true);
    setStatsError(null);
    try {
      const res = await fetchAdminAnalytics();
      setVisits(res.visits);
      setTotalRegisteredUsers(res.totalRegisteredUsers);
    } catch (err) {
      setStatsError(err instanceof Error ? err.message : 'Unable to fetch analytics');
    } finally {
      setLoadingStats(false);
    }
  }, [isAdmin, isRootAdmin, adminPermissions.analytics]);

  const loadUsersAndAdmins = useCallback(async () => {
    if (!isAdmin || !isRootAdmin) return;
    setLoadingUsers(true);
    try {
      const [uList, aList] = await Promise.all([fetchAdminUsersList(), fetchAdminRoles()]);
      setUsersList(uList);
      setAdminRoles(aList);
      setTotalRegisteredUsers(uList.length);
    } catch {
      // Non-fatal if rules deny or offline
    } finally {
      setLoadingUsers(false);
    }
  }, [isAdmin, isRootAdmin]);

  const loadRecitersDirectory = useCallback(async () => {
    if (!isAdmin || (!isRootAdmin && !adminPermissions.reciters)) return;
    setLoadingReciters(true);
    try {
      const list = await fetchReciters(lang);
      setRecitersList(list);
    } catch {
      // Keep previous list if offline
    } finally {
      setLoadingReciters(false);
    }
  }, [isAdmin, isRootAdmin, adminPermissions.reciters, lang]);

  useEffect(() => {
    if (isAdmin) {
      void loadAnalytics();
      void loadUsersAndAdmins();
      void loadRecitersDirectory();
    }
  }, [isAdmin, loadAnalytics, loadUsersAndAdmins, loadRecitersDirectory]);

  const handleAdminGoogleLogin = async () => {
    setAuthError(null);
    setAuthBusy(true);
    try {
      await signInGoogle(lang);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/cancelled-popup-request') return;
      setAuthError(mapFirebaseAuthError(err, lang));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleAdminEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);
    try {
      await signInEmail(emailInput.trim(), passInput);
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err, lang));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSaveAppearance = async (target: AppAppearance = draftAppearance) => {
    setSavingAppearance(true);
    setAppearanceNotice(null);
    try {
      await updateAppAppearance(target);
      setAppearanceNotice({
        type: 'ok',
        text:
          lang === 'ar'
            ? 'تم حفظ وتطبيق الخلفية وحجم الشعار والتأثير الموسمي لجميع المستخدمين بنجاح.'
            : 'App background, logo size, and seasonal effect updated for all visitors.',
      });
    } catch (err) {
      setAppearanceNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save background',
      });
    } finally {
      setSavingAppearance(false);
    }
  };

  const stepDraftLogoScale = (direction: -1 | 1) => {
    const order = APP_LOGO_SCALE_OPTIONS.map((o) => o.id);
    const cur = normalizeAppLogoScale(draftAppearance.appLogoScale);
    const idx = Math.max(0, order.indexOf(cur));
    const nextIdx = Math.min(order.length - 1, Math.max(0, idx + direction));
    setDraftAppearance((prev) => ({ ...prev, appLogoScale: order[nextIdx] }));
  };

  const handleSaveLogoScaleQuick = async (nextScale?: AppLogoScale) => {
    const targetScale = nextScale || normalizeAppLogoScale(draftAppearance.appLogoScale);
    const nextAppearance: AppAppearance = {
      ...draftAppearance,
      appLogoScale: targetScale,
    };
    setDraftAppearance(nextAppearance);
    setSavingAppearance(true);
    setNavIconsNotice(null);
    setAppearanceNotice(null);
    try {
      await updateAppAppearance(nextAppearance);
      const okMsg =
        lang === 'ar'
          ? 'تم تحديث حجم شعار التطبيق وتطبيقه في جميع الشاشات.'
          : 'App logo size saved and applied across the app.';
      setNavIconsNotice({ type: 'ok', text: okMsg });
      setAppearanceNotice({ type: 'ok', text: okMsg });
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Failed to save logo size';
      setNavIconsNotice({ type: 'err', text: errMsg });
      setAppearanceNotice({ type: 'err', text: errMsg });
    } finally {
      setSavingAppearance(false);
    }
  };

  const handleSaveSeasonalEffectQuick = async (effect: SeasonalEffectType) => {
    const targetEffect = normalizeSeasonalEffect(effect);
    const nextAppearance: AppAppearance = {
      ...draftAppearance,
      seasonalEffect: targetEffect,
    };
    setDraftAppearance(nextAppearance);
    setSavingAppearance(true);
    setAppearanceNotice(null);
    try {
      await updateAppAppearance(nextAppearance);
      const opt = SEASONAL_EFFECT_OPTIONS.find((item) => item.id === targetEffect);
      const effectName = lang === 'ar' ? opt?.labelAr || targetEffect : opt?.labelEn || targetEffect;
      setAppearanceNotice({
        type: 'ok',
        text:
          targetEffect === 'none'
            ? lang === 'ar'
              ? 'تم إيقاف التأثيرات الموسمية والعودة للواجهة الافتراضية لجميع المستخدمين.'
              : 'Seasonal effects disabled and default look restored for all users.'
            : lang === 'ar'
            ? `تم تفعيل ونشر «${effectName}» لجميع المستخدمين فوراً.`
            : `"${effectName}" activated and broadcast live to all users.`,
      });
    } catch (err) {
      setAppearanceNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update seasonal effect',
      });
    } finally {
      setSavingAppearance(false);
    }
  };

  const handleAddQuickAiCommand = (rawCmd: string) => {
    const clean = rawCmd.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 120);
    if (!clean) return;
    setDraftAiConfig((prev) => {
      if (prev.quickCommands.includes(clean) || prev.quickCommands.length >= 10) {
        return prev;
      }
      return { ...prev, quickCommands: [...prev.quickCommands, clean] };
    });
    setNewAiCommandInput('');
  };

  const handleRemoveQuickAiCommand = (cmdToRemove: string) => {
    setDraftAiConfig((prev) => ({
      ...prev,
      quickCommands: prev.quickCommands.filter((c) => c !== cmdToRemove),
    }));
  };

  const handleSaveAiConfig = async (target: AiConfig = draftAiConfig) => {
    setSavingAiConfig(true);
    setAiConfigNotice(null);
    try {
      const saved = await updateAiConfig(target);
      setDraftAiConfig(saved);
      setAiConfigNotice({
        type: 'ok',
        text:
          lang === 'ar'
            ? 'تم حفظ توجيهات وأوامر الذكاء الاصطناعي وإعدادات الخط وتفعيلها فوراً.'
            : 'AI directives, commands, and typography settings saved and applied live.',
      });
    } catch (err) {
      setAiConfigNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save AI configuration',
      });
    } finally {
      setSavingAiConfig(false);
    }
  };

  const handleUploadPlatformIcon = async (item: OfficialPlatformMeta, file: File | null) => {
    if (!file) return;
    setPlatformsNotice(null);
    try {
      const dataUrl = await compressPlatformIconToDataUrl(file);
      setDraftPlatforms((prev) => ({
        ...prev,
        [item.iconField]: dataUrl,
      }));
      setPlatformsNotice({
        type: 'ok',
        text:
          lang === 'ar'
            ? `تم تجهيز صورة أيقونة «${item.nameAr}». اضغط «حفظ وتحديث» لتطبيقها للمستخدمين.`
            : `Custom photo ready for ${item.nameEn}. Click Save to publish.`,
      });
    } catch {
      setPlatformsNotice({
        type: 'err',
        text:
          lang === 'ar'
            ? `تعذر معالجة صورة أيقونة «${item.nameAr}». اختر صورة PNG أو JPG أو WebP واضحة.`
            : `Failed to process image for ${item.nameEn}. Choose a valid PNG, JPG, or WebP file.`,
      });
    }
  };

  const handleSaveOfficialPlatforms = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setPlatformsNotice(null);

    const validatedFields: Partial<OfficialPlatformsConfig> = {};
    for (const item of OFFICIAL_PLATFORMS_CATALOG) {
      const rawUrl = (draftPlatforms[item.urlField] || '').trim();
      if (!rawUrl) {
        validatedFields[item.urlField] = '';
      } else {
        const cleanUrl = sanitizeOfficialPlatformUrl(rawUrl);
        if (!cleanUrl) {
          setPlatformsNotice({
            type: 'err',
            text:
              lang === 'ar'
                ? `الرابط المدخل لمنصة «${item.nameAr}» غير صالح. يجب أن يكون رابط https:// صحيحاً أو فارغاً.`
                : `Invalid URL for ${item.nameEn}. Enter a valid https:// URL or leave blank.`,
          });
          return;
        }
        validatedFields[item.urlField] = cleanUrl;
      }

      const rawIcon = (draftPlatforms[item.iconField] || '').trim();
      if (!rawIcon) {
        validatedFields[item.iconField] = '';
      } else {
        const cleanIcon = sanitizeOfficialPlatformIconUrl(rawIcon);
        if (!cleanIcon) {
          setPlatformsNotice({
            type: 'err',
            text:
              lang === 'ar'
                ? `صورة أو رابط أيقونة «${item.nameAr}» غير صالح أو حجمه كبير جداً.`
                : `Invalid or oversized icon image/URL for ${item.nameEn}.`,
          });
          return;
        }
        validatedFields[item.iconField] = cleanIcon;
      }
    }

    setSavingPlatforms(true);
    try {
      const saved = await updateOfficialPlatformsConfig({
        ...draftPlatforms,
        ...validatedFields,
      });
      setDraftPlatforms(saved);
      setPlatformsNotice({
        type: 'ok',
        text:
          lang === 'ar'
            ? 'تم حفظ وتحديث روابط وأيقونات وظهور منصات نور الرسمية للمستخدمين فوراً.'
            : 'Official Nour platform links, icons, and visibility saved live.',
      });
    } catch (err) {
      setPlatformsNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save official platform settings',
      });
    } finally {
      setSavingPlatforms(false);
    }
  };

  const handleSaveAppUpdate = async (
    target: AppUpdateConfig = draftUpdate,
    successMsg?: string
  ) => {
    const trimmedUrl = target.updateUrl.trim();
    if (trimmedUrl && !sanitizeAppUpdateUrl(trimmedUrl)) {
      setUpdateNotice({
        type: 'err',
        text:
          lang === 'ar'
            ? 'رابط التحديث يجب أن يبدأ بـ https:// أو يُترك فارغاً للتحديث المباشر.'
            : 'Update URL must start with https:// or be left empty for instant reload.',
      });
      return;
    }
    setSavingUpdate(true);
    setUpdateNotice(null);
    try {
      await updateAppUpdateConfig(target);
      setDraftUpdate(target);
      setUpdateNotice({
        type: 'ok',
        text:
          successMsg ||
          (lang === 'ar'
            ? 'تم حفظ إعدادات التحديث بنجاح ونشرها فورياً للمستخدمين.'
            : 'App update settings published successfully.'),
      });
    } catch (err) {
      setUpdateNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to publish update settings',
      });
    } finally {
      setSavingUpdate(false);
    }
  };

  const bumpVersionString = (raw: string, part: 'patch' | 'minor'): string => {
    const parts = raw
      .replace(/^v/i, '')
      .split('.')
      .map((n) => parseInt(n, 10) || 0);
    const major = parts[0] ?? 1;
    const minor = parts[1] ?? 0;
    const patch = parts[2] ?? 0;
    return part === 'minor' ? `${major}.${minor + 1}.0` : `${major}.${minor}.${patch + 1}`;
  };

  const handlePublishOptionalUpdateNow = () => {
    const cleanLatestVer = draftUpdate.latestVersion.trim() || bumpVersionString(CURRENT_APP_VERSION, 'patch');
    const next: AppUpdateConfig = {
      ...draftUpdate,
      enabled: true,
      forceUpdate: false,
      latestVersion: cleanLatestVer,
    };
    void handleSaveAppUpdate(
      next,
      lang === 'ar'
        ? `تم نشر إشعار التحديث الاختياري للنسخة v${cleanLatestVer} بنجاح.`
        : `Optional update banner published for v${cleanLatestVer}.`
    );
  };

  const handleSyncDraftUpdateFromDownload = () => {
    const targetVer = draftAppDownload.versionLabel.trim() || CURRENT_APP_VERSION;
    const officialUrl = sanitizeAppUpdateUrl(draftAppDownload.downloadUrl)
      ? draftAppDownload.downloadUrl.trim()
      : 'https://nouralqran.vercel.app/download';
    setDraftUpdate((prev) => ({
      ...prev,
      latestVersion: targetVer,
      updateUrl: officialUrl,
      messageAr: draftAppDownload.notesAr.trim() || prev.messageAr,
      messageEn: draftAppDownload.notesEn.trim() || prev.messageEn,
    }));
    setUpdateNotice({
      type: 'ok',
      text:
        lang === 'ar'
          ? `تم سحب بيانات النسخة v${targetVer} ورابط التحديث من قسم رابط التحميل.`
          : `Synced v${targetVer} and download URL from App Download settings.`,
    });
  };

  const handlePublishAndLogRelease = async (rolloutMode: AppReleaseRolloutMode) => {
    setUpdateNotice(null);
    const cleanLatest = draftUpdate.latestVersion.trim() || CURRENT_APP_VERSION;
    const cleanMinVer =
      rolloutMode === 'force'
        ? draftUpdate.minVersion.trim() || cleanLatest
        : draftUpdate.minVersion.trim() || CURRENT_APP_VERSION;
    const cleanBuild = Math.max(1, Math.round(Number(releaseBuildNum) || CURRENT_BUILD_NUMBER));
    const sanitizedInputUrl = sanitizeAppUpdateUrl(draftUpdate.updateUrl);

    if (rolloutMode === 'force' && !isValidHttpsUpdateLink(sanitizedInputUrl)) {
      setUpdateNotice({
        type: 'err',
        text:
          lang === 'ar'
            ? 'يرجى وضع رابط التحديث الإجباري (https://...) قبل تفعيل التحديث الإجباري حتى لا يتوقف التطبيق لدى المستخدمين.'
            : 'Please provide a valid https:// forced update URL before enabling Force Update.',
      });
      return;
    }

    setSavingRelease(true);
    try {
      const cleanUrl = sanitizedInputUrl || 'https://nouralqran.vercel.app/download';

      const nextUpdate: AppUpdateConfig = {
        ...draftUpdate,
        enabled: rolloutMode !== 'silent',
        forceUpdate: rolloutMode === 'force',
        latestVersion: cleanLatest,
        minVersion: cleanMinVer,
        minBuildNumber: rolloutMode === 'force' ? cleanBuild : draftUpdate.minBuildNumber,
        updateUrl: sanitizedInputUrl,
      };

      await updateAppUpdateConfig(nextUpdate);
      setDraftUpdate(nextUpdate);

      await publishAppRelease({
        version: cleanLatest,
        buildNumber: cleanBuild,
        channel: releaseChannel,
        rolloutMode,
        sourceType: sanitizedInputUrl ? 'link' : 'web',
        downloadUrl: cleanUrl,
        packageId: '',
        fileName: draftAppDownload.fileName || 'Nour-Quran.apk',
        fileSizeBytes: 0,
        notesAr: nextUpdate.messageAr,
        notesEn: nextUpdate.messageEn,
      });

      setUpdateNotice({
        type: 'ok',
        text:
          lang === 'ar'
            ? `تم إصدار النسخة v${cleanLatest} (بناء ${formatNumber(cleanBuild, lang)}) وتسجيلها في سجل النسخ الصادرة ونشرها بنجاح.`
            : `Published & logged release v${cleanLatest} (Build ${cleanBuild}).`,
      });
    } catch (err) {
      setUpdateNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to publish release',
      });
    } finally {
      setSavingRelease(false);
    }
  };

  const handlePromoteRelease = async (rel: AppReleaseRecord) => {
    setSavingRelease(true);
    setUpdateNotice(null);
    try {
      const safeRelUrl =
        rel.downloadUrl === '/download'
          ? 'https://nouralqran.vercel.app/download'
          : sanitizeAppUpdateUrl(rel.downloadUrl);
      const canForce = rel.rolloutMode === 'force' && isValidHttpsUpdateLink(safeRelUrl);
      const nextUpdate: AppUpdateConfig = {
        ...draftUpdate,
        enabled: rel.rolloutMode !== 'silent',
        forceUpdate: canForce,
        latestVersion: rel.version,
        minVersion: canForce ? rel.version : draftUpdate.minVersion,
        minBuildNumber: canForce ? rel.buildNumber : draftUpdate.minBuildNumber,
        messageAr: rel.notesAr || draftUpdate.messageAr,
        messageEn: rel.notesEn || draftUpdate.messageEn,
        updateUrl: safeRelUrl,
      };
      await updateAppUpdateConfig(nextUpdate);
      setDraftUpdate(nextUpdate);

      if (safeRelUrl) {
        const nextDl: AppDownloadConfig = {
          ...draftAppDownload,
          enabled: true,
          sourceType: 'link',
          downloadUrl: safeRelUrl,
          packageId: '',
          fileSizeBytes: 0,
          totalChunks: 0,
          versionLabel: rel.version,
          notesAr: rel.notesAr || draftAppDownload.notesAr,
          notesEn: rel.notesEn || draftAppDownload.notesEn,
        };
        await updateAppDownloadConfig(nextDl);
        setDraftAppDownload(nextDl);
      }

      if (rel.status === 'archived') {
        await updateAppReleaseStatus(rel.releaseId, 'published');
      }

      setUpdateNotice({
        type: 'ok',
        text:
          lang === 'ar'
            ? `تم تفعيل النسخة الصادرة v${rel.version} على التطبيق وصفحة التحميل فوراً.`
            : `Promoted release v${rel.version} to live app & download page.`,
      });
    } catch (err) {
      setUpdateNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to promote release',
      });
    } finally {
      setSavingRelease(false);
    }
  };

  const handleToggleArchiveRelease = async (rel: AppReleaseRecord) => {
    setSavingRelease(true);
    setUpdateNotice(null);
    const nextStatus = rel.status === 'archived' ? 'published' : 'archived';
    try {
      await updateAppReleaseStatus(rel.releaseId, nextStatus);
      setUpdateNotice({
        type: 'ok',
        text:
          nextStatus === 'archived'
            ? lang === 'ar'
              ? `تمت أرشفة النسخة v${rel.version}.`
              : `Archived release v${rel.version}.`
            : lang === 'ar'
            ? `تمت استعادة النسخة v${rel.version} من الأرشيف.`
            : `Restored release v${rel.version}.`,
      });
    } catch (err) {
      setUpdateNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update release status',
      });
    } finally {
      setSavingRelease(false);
    }
  };

  const handleDeleteAppReleaseItem = async (rel: AppReleaseRecord) => {
    setSavingRelease(true);
    setUpdateNotice(null);
    try {
      await deleteAppRelease(rel.releaseId);
      setUpdateNotice({
        type: 'ok',
        text:
          lang === 'ar'
            ? `تم حذف سجل النسخة v${rel.version}.`
            : `Deleted release record v${rel.version}.`,
      });
    } catch (err) {
      setUpdateNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to delete release record',
      });
    } finally {
      setSavingRelease(false);
    }
  };

  const handleSavePrayerConfig = async (
    target: PrayerRemoteConfig = draftPrayerCfg,
    customSuccessMsg?: string
  ) => {
    setSavingPrayerCfg(true);
    setPrayerCfgNotice(null);
    try {
      const saved = await updatePrayerRemoteConfig(target);
      setDraftPrayerCfg(saved);
      setSyncedOfflineSlots(getSyncedPrayerAudioSlotsStatus());
      setPrayerCfgNotice({
        type: 'ok',
        text:
          customSuccessMsg ||
          (lang === 'ar'
            ? `تم حفظ ومزامنة إعدادات وصوت الصلاة (المراجعة #${formatNumber(saved.configRevision, lang)}) لجميع الأجهزة للعمل بدون إنترنت.`
            : `Prayer alert & offline audio settings (Rev #${saved.configRevision}) synced to all devices.`),
      });
    } catch (err) {
      setPrayerCfgNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to sync prayer configuration',
      });
    } finally {
      setSavingPrayerCfg(false);
    }
  };

  const applySlotAudioToConfig = (
    cfg: PrayerRemoteConfig,
    slotKey: PrayerAudioSlotKey,
    assetId: string,
    fileName: string
  ): PrayerRemoteConfig => {
    if (slotKey === 'prep_voice') {
      return {
        ...cfg,
        prepVoiceEnabled: true,
        prepVoiceAssetId: assetId,
        prepVoiceFileName: fileName,
        prepVoiceUrl: assetId ? '' : cfg.prepVoiceUrl,
      };
    }
    if (slotKey === 'fajr_alarm') {
      return {
        ...cfg,
        fajrAlarmEnabled: assetId ? true : cfg.fajrAlarmEnabled,
        fajrAlarmAssetId: assetId,
        fajrAlarmFileName: fileName,
        fajrAlarmUrl: assetId ? '' : cfg.fajrAlarmUrl,
      };
    }
    const pKey = slotKey.replace('reminder_', '') as PrayerReminderSlotKey;
    const baseReminders = cfg.prayerReminders || createEmptyPrayerReminders();
    const prevSlot = baseReminders[pKey] || { enabled: false, audioUrl: '', assetId: '', fileName: '', phraseAr: '' };
    return {
      ...cfg,
      prayerReminders: {
        ...baseReminders,
        [pKey]: {
          ...prevSlot,
          enabled: assetId ? true : prevSlot.enabled,
          assetId,
          fileName,
          audioUrl: assetId ? '' : prevSlot.audioUrl,
        },
      },
    };
  };

  const handleUploadPrayerAudioFile = async (slotKey: PrayerAudioSlotKey, file: File | undefined) => {
    if (!file) return;
    setUploadingAudioSlot(slotKey);
    setUploadAudioPct(5);
    setPrayerCfgNotice(null);
    try {
      const uploaded = await uploadPrayerAudioAsset(file, slotKey, (pct) => setUploadAudioPct(pct));
      await cacheLocalPrayerAudioFileForAdmin(slotKey, file, uploaded.assetId);
      setLocalPreviewBlobs((prev) => ({ ...prev, [slotKey]: file }));
      setSyncedOfflineSlots(getSyncedPrayerAudioSlotsStatus());

      const updatedDraft = applySlotAudioToConfig(draftPrayerCfg, slotKey, uploaded.assetId, uploaded.fileName);
      setDraftPrayerCfg(updatedDraft);
      const saved = await updatePrayerRemoteConfig(updatedDraft);
      setDraftPrayerCfg(saved);
      setPrayerCfgNotice({
        type: 'ok',
        text:
          lang === 'ar'
            ? `تم رفع الملف الصوتي (${uploaded.fileName}) وحفظه ومزامنته لجميع الأجهزة للعمل بدون إنترنت.`
            : `Uploaded (${uploaded.fileName}) and synced offline to all devices.`,
      });
    } catch (err) {
      setPrayerCfgNotice({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : lang === 'ar'
            ? 'تعذر رفع الملف الصوتي (الحد الأقصى ٥ ميجابايت).'
            : 'Failed to upload audio file (max 5 MB).',
      });
    } finally {
      setUploadingAudioSlot(null);
      setUploadAudioPct(0);
    }
  };

  const handleClearPrayerAudioSlot = (slotKey: PrayerAudioSlotKey) => {
    setLocalPreviewBlobs((prev) => {
      const copy = { ...prev };
      delete copy[slotKey];
      return copy;
    });
    const cleared = applySlotAudioToConfig(draftPrayerCfg, slotKey, '', '');
    if (slotKey === 'prep_voice') {
      cleared.prepVoiceUrl = '';
    } else if (slotKey === 'fajr_alarm') {
      cleared.fajrAlarmUrl = '';
    } else {
      const pKey = slotKey.replace('reminder_', '') as PrayerReminderSlotKey;
      cleared.prayerReminders = {
        ...(cleared.prayerReminders || createEmptyPrayerReminders()),
        [pKey]: {
          ...(cleared.prayerReminders?.[pKey] || { enabled: false, audioUrl: '', assetId: '', fileName: '', phraseAr: '' }),
          audioUrl: '',
          assetId: '',
          fileName: '',
        },
      };
    }
    setDraftPrayerCfg(cleared);
  };

  const handlePublishForcedUpdateNow = () => {
    const cleanUrl = sanitizeAppUpdateUrl(draftUpdate.updateUrl);
    if (!isValidHttpsUpdateLink(cleanUrl)) {
      setUpdateNotice({
        type: 'err',
        text:
          lang === 'ar'
            ? 'أدخل رابط التحديث الإجباري (https://...) أولاً قبل تفعيل الحجب الإجباري.'
            : 'Please enter a valid https:// forced update URL first before enabling Force Update.',
      });
      return;
    }
    const cleanMinVer = draftUpdate.minVersion.trim() || CURRENT_APP_VERSION;
    const cleanMinBuild = Math.max(1, Math.round(Number(draftUpdate.minBuildNumber) || CURRENT_BUILD_NUMBER));
    const cleanLatestVer = draftUpdate.latestVersion.trim() || CURRENT_APP_VERSION;
    const next: AppUpdateConfig = {
      ...draftUpdate,
      enabled: true,
      forceUpdate: true,
      updateUrl: cleanUrl,
      minBuildNumber: cleanMinBuild,
      minVersion: cleanMinVer,
      latestVersion: cleanLatestVer,
    };
    const blocksCurrent = doesAppRequireUpdate(next);
    void handleSaveAppUpdate(
      next,
      blocksCurrent
        ? lang === 'ar'
          ? `تم نشر التحديث الإجباري عبر الرابط المحدد لجميع النسخ الأقدم من v${cleanMinVer} (بناء ${formatNumber(cleanMinBuild, lang)}).`
          : `Forced update link published for builds below v${cleanMinVer} (build ${cleanMinBuild}).`
        : lang === 'ar'
        ? `تم نشر رابط التحديث الإجباري للنسخ الأقدم (< v${cleanMinVer} · بناء < ${formatNumber(cleanMinBuild, lang)}) دون التأثير على النسخ الحالية.`
        : `Forced update link published for older builds (< v${cleanMinVer}, build < ${cleanMinBuild}).`
    );
  };

  const handleDisableForcedUpdate = () => {
    const next: AppUpdateConfig = {
      ...draftUpdate,
      enabled: false,
      forceUpdate: false,
    };
    void handleSaveAppUpdate(
      next,
      lang === 'ar'
        ? 'تم إيقاف التحديث الإجباري وإشعارات الحجب؛ يعمل التطبيق بشكل طبيعي للجميع.'
        : 'Forced update disabled.'
    );
  };

  const syncPublishedApkWithUpdates = async (dlCfg: AppDownloadConfig) => {
    if (!autoSyncApkToUpdate || !dlCfg.enabled) return;
    const ver = dlCfg.versionLabel.trim() || CURRENT_APP_VERSION;
    const targetUrl = sanitizeAppUpdateUrl(dlCfg.downloadUrl)
      ? dlCfg.downloadUrl.trim()
      : 'https://nouralqran.vercel.app/download';
    const nextUpdate: AppUpdateConfig = {
      ...draftUpdate,
      enabled: true,
      forceUpdate: draftUpdate.forceUpdate && isValidHttpsUpdateLink(targetUrl),
      latestVersion: ver,
      updateUrl: targetUrl,
      messageAr: dlCfg.notesAr.trim() || draftUpdate.messageAr,
      messageEn: dlCfg.notesEn.trim() || draftUpdate.messageEn,
    };
    await updateAppUpdateConfig(nextUpdate);
    setDraftUpdate(nextUpdate);
    await publishAppRelease({
      version: ver,
      buildNumber: Math.max(1, Math.round(Number(apkReleaseBuildNum) || CURRENT_BUILD_NUMBER)),
      channel: 'stable',
      rolloutMode: nextUpdate.forceUpdate ? 'force' : 'optional',
      sourceType: 'link',
      downloadUrl: targetUrl,
      packageId: '',
      fileName: dlCfg.fileName || 'Nour-Quran.apk',
      fileSizeBytes: 0,
      notesAr: dlCfg.notesAr || nextUpdate.messageAr,
      notesEn: dlCfg.notesEn || nextUpdate.messageEn,
    });
  };

  const handleSaveAppDownload = async (
    target: AppDownloadConfig = draftAppDownload,
    successMsg?: string
  ) => {
    setAppDownloadNotice(null);
    const trimmedUrl = target.downloadUrl.trim();
    const safeUrl = sanitizeAppDownloadHttpsUrl(trimmedUrl);
    if (trimmedUrl && !safeUrl) {
      setAppDownloadNotice({
        type: 'err',
        text:
          lang === 'ar'
            ? 'رابط التحميل يجب أن يبدأ بـ https://'
            : 'Download URL must start with https://',
      });
      return;
    }
    if (target.enabled && !safeUrl) {
      setAppDownloadNotice({
        type: 'err',
        text:
          lang === 'ar'
            ? 'يرجى إدخال رابط تحميل مباشر صحيح يبدأ بـ https:// (مثل Uptodown أو GitHub Releases أو Google Drive).'
            : 'Please enter a valid https:// download link.',
      });
      return;
    }

    const linkOnlyTarget: AppDownloadConfig = {
      ...target,
      sourceType: 'link',
      downloadUrl: safeUrl,
      packageId: '',
      fileSizeBytes: 0,
      totalChunks: 0,
    };

    setSavingAppDownload(true);
    try {
      await updateAppDownloadConfig(linkOnlyTarget);
      setDraftAppDownload(linkOnlyTarget);
      if (linkOnlyTarget.enabled) {
        await syncPublishedApkWithUpdates(linkOnlyTarget);
      }
      setAppDownloadNotice({
        type: 'ok',
        text:
          successMsg ||
          (lang === 'ar'
            ? autoSyncApkToUpdate && linkOnlyTarget.enabled
              ? 'تم حفظ رابط التحميل المباشر ومزامنة التحديث وسجل النسخ الصادرة بنجاح.'
              : 'تم حفظ ونشر رابط تحميل التطبيق للزوار بنجاح.'
            : 'App download link saved and published.'),
      });
    } catch (err) {
      setAppDownloadNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save app download link',
      });
    } finally {
      setSavingAppDownload(false);
    }
  };

  const resetNotifForm = () => {
    setNotifEditingId(null);
    setNotifTitleAr('');
    setNotifTitleEn('');
    setNotifBodyAr('');
    setNotifBodyEn('');
    setNotifCategory('announcement');
    setNotifTargetRoute('');
    setNotifActionUrl('');
    setNotifSendPush(true);
    setNotifStatus('active');
  };

  const loadNotificationIntoForm = (rec: AppNotificationRecord) => {
    setNotifEditingId(rec.notificationId);
    setNotifTitleAr(rec.titleAr);
    setNotifTitleEn(rec.titleEn);
    setNotifBodyAr(rec.bodyAr);
    setNotifBodyEn(rec.bodyEn);
    setNotifCategory(rec.category);
    setNotifTargetRoute(rec.targetRoute);
    setNotifActionUrl(rec.actionUrl);
    setNotifSendPush(rec.sendPush);
    setNotifStatus(rec.status);
    setNotifNotice(null);
  };

  const handleAiDraftNotification = async () => {
    const topic = notifAiTopic.trim() || notifTitleAr.trim() || notifBodyAr.trim();
    if (!topic) {
      setNotifNotice({
        type: 'err',
        text:
          lang === 'ar'
            ? 'اكتب فكرة الإشعار أو عنواناً مختصراً ليقوم الذكاء الاصطناعي بصياغته.'
            : 'Enter a topic or short idea for AI to draft the notification.',
      });
      return;
    }
    setNotifAiDrafting(true);
    setNotifNotice(null);
    try {
      const drafted = await draftAiNotification({
        topic,
        category: notifCategory,
      });
      setNotifTitleAr(drafted.titleAr);
      setNotifTitleEn(drafted.titleEn);
      setNotifBodyAr(drafted.bodyAr);
      setNotifBodyEn(drafted.bodyEn);
      setNotifTargetRoute(drafted.suggestedRoute);
      setNotifNotice({
        type: 'ok',
        text:
          lang === 'ar'
            ? 'تمت صياغة الإشعار باللغتين بواسطة الذكاء الاصطناعي. راجعه ثم اضغط إرسال.'
            : 'Notification drafted in Arabic & English by AI.',
      });
    } catch (err) {
      setNotifNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to draft notification with AI',
      });
    } finally {
      setNotifAiDrafting(false);
    }
  };

  const handleSaveNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotifNotice(null);
    const cleanTitle = notifTitleAr.trim();
    const cleanBody = notifBodyAr.trim();
    if (!cleanTitle || !cleanBody) {
      setNotifNotice({
        type: 'err',
        text:
          lang === 'ar'
            ? 'يرجى كتابة عنوان الإشعار ونصه باللغة العربية على الأقل.'
            : 'Please enter both the Arabic title and body.',
      });
      return;
    }
    const trimmedUrl = notifActionUrl.trim();
    if (trimmedUrl && !isValidHttpsUpdateLink(trimmedUrl)) {
      setNotifNotice({
        type: 'err',
        text:
          lang === 'ar'
            ? 'الرابط الخارجي المرفق يجب أن يبدأ بـ https://'
            : 'External action link must start with https://',
      });
      return;
    }

    setNotifSaving(true);
    try {
      const payload = {
        titleAr: cleanTitle,
        titleEn: notifTitleEn.trim(),
        bodyAr: cleanBody,
        bodyEn: notifBodyEn.trim(),
        category: notifCategory,
        targetRoute: notifTargetRoute,
        actionUrl: trimmedUrl,
        sendPush: notifSendPush,
        status: notifStatus,
      };
      if (notifEditingId) {
        await updateAppNotificationAdmin(notifEditingId, payload);
        setNotifNotice({
          type: 'ok',
          text: lang === 'ar' ? 'تم تحديث الإشعار وبثه لجميع المستخدمين.' : 'Notification updated.',
        });
      } else {
        await createAppNotificationAdmin(payload);
        resetNotifForm();
        setNotifNotice({
          type: 'ok',
          text:
            lang === 'ar'
              ? 'تم إرسال الإشعار من تطبيق نور وظهوره الآن لجميع المستخدمين!'
              : 'Notification broadcast live to all Nour users!',
        });
      }
    } catch (err) {
      setNotifNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save notification',
      });
    } finally {
      setNotifSaving(false);
    }
  };

  const handleToggleNotificationArchive = async (rec: AppNotificationRecord) => {
    setNotifNotice(null);
    const nextStatus: AppNotificationStatus = rec.status === 'active' ? 'archived' : 'active';
    try {
      await updateAppNotificationAdmin(rec.notificationId, {
        titleAr: rec.titleAr,
        titleEn: rec.titleEn,
        bodyAr: rec.bodyAr,
        bodyEn: rec.bodyEn,
        category: rec.category,
        targetRoute: rec.targetRoute,
        actionUrl: rec.actionUrl,
        sendPush: rec.sendPush,
        status: nextStatus,
      });
    } catch (err) {
      setNotifNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update notification status',
      });
    }
  };

  const handleDeleteNotificationItem = async (notificationId: string) => {
    setNotifNotice(null);
    try {
      await deleteAppNotificationAdmin(notificationId);
      if (notifEditingId === notificationId) resetNotifForm();
    } catch (err) {
      setNotifNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to delete notification',
      });
    }
  };

  const handleUploadBackgroundFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAppearanceNotice(null);
    try {
      const dataUrl = await compressImageFileToDataUrl(file);
      const next: AppAppearance = {
        ...draftAppearance,
        backgroundType: 'custom_upload',
        backgroundUrl: dataUrl,
      };
      setDraftAppearance(next);
    } catch (err) {
      setAppearanceNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to process image',
      });
    } finally {
      e.target.value = '';
    }
  };

  const handleDeleteVisit = async (visitId: string) => {
    setDeletingVisitId(visitId);
    try {
      await deleteVisitRecord(visitId);
      setVisits((prev) => prev.filter((v) => v.visitId !== visitId));
    } catch (err) {
      setStatsError(err instanceof Error ? err.message : 'Failed to delete visit');
    } finally {
      setDeletingVisitId(null);
    }
  };

  const handleAddAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminActionNotice(null);
    setSavingAdminRole(true);
    try {
      await addAdminRole(newAdminUid, newAdminEmail, {
        rolePreset: newAdminPreset,
        permissions: newAdminPerms,
      });
      setNewAdminUid('');
      setNewAdminEmail('');
      setNewAdminPreset('full_ops');
      setNewAdminPerms({ ...DEFAULT_LEGACY_COADMIN_PERMISSIONS });
      await loadUsersAndAdmins();
      setAdminActionNotice({
        type: 'ok',
        text: lang === 'ar' ? 'تمت إضافة المشرف المساعد بصلاحياته المخصصة.' : 'Co-admin added with scoped permissions.',
      });
    } catch (err) {
      setAdminActionNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to add admin',
      });
    } finally {
      setSavingAdminRole(false);
    }
  };

  const handleStartEditAdmin = (role: AdminRoleRecord) => {
    setEditingAdminUid(role.uid);
    setEditingAdminPreset(role.rolePreset || 'custom');
    setEditingAdminPerms(
      role.permissions ? { ...role.permissions } : { ...DEFAULT_LEGACY_COADMIN_PERMISSIONS }
    );
    setEditingAdminSuspended(Boolean(role.suspended));
    setAdminActionNotice(null);
  };

  const handleSaveAdminEdit = async (uid: string) => {
    setSavingAdminEdit(true);
    setAdminActionNotice(null);
    try {
      await updateAdminRolePermissions(uid, {
        rolePreset: editingAdminPreset,
        permissions: editingAdminPerms,
        suspended: editingAdminSuspended,
      });
      setAdminRoles((prev) =>
        prev.map((r) =>
          r.uid === uid
            ? {
                ...r,
                rolePreset: editingAdminPreset,
                permissions: { ...editingAdminPerms },
                suspended: editingAdminSuspended,
                updatedAt: new Date().toISOString(),
              }
            : r
        )
      );
      setEditingAdminUid(null);
      setAdminActionNotice({
        type: 'ok',
        text: lang === 'ar' ? 'تم تحديث صلاحيات المشرف وحفظها في القاعدة.' : 'Admin permissions updated.',
      });
    } catch (err) {
      setAdminActionNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update admin permissions',
      });
    } finally {
      setSavingAdminEdit(false);
    }
  };

  const handleToggleAdminSuspend = async (role: AdminRoleRecord) => {
    setAdminActionNotice(null);
    const nextSuspended = !role.suspended;
    const perms = role.permissions ? { ...role.permissions } : { ...DEFAULT_LEGACY_COADMIN_PERMISSIONS };
    const preset = role.rolePreset || 'full_ops';
    try {
      await updateAdminRolePermissions(role.uid, {
        rolePreset: preset,
        permissions: perms,
        suspended: nextSuspended,
      });
      setAdminRoles((prev) =>
        prev.map((r) => (r.uid === role.uid ? { ...r, suspended: nextSuspended } : r))
      );
      setAdminActionNotice({
        type: 'ok',
        text: nextSuspended
          ? lang === 'ar'
            ? 'تم تعليق صلاحية المشرف المساعد مؤقتاً.'
            : 'Co-admin suspended.'
          : lang === 'ar'
          ? 'تم تفعيل حساب المشرف المساعد.'
          : 'Co-admin reactivated.',
      });
    } catch (err) {
      setAdminActionNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to toggle suspension',
      });
    }
  };

  const handleRemoveAdmin = async (uid: string) => {
    setAdminActionNotice(null);
    try {
      await removeAdminRole(uid);
      setAdminRoles((prev) => prev.filter((a) => a.uid !== uid));
      if (editingAdminUid === uid) setEditingAdminUid(null);
      setAdminActionNotice({
        type: 'ok',
        text: lang === 'ar' ? 'تمت إزالة صلاحية المشرف.' : 'Admin role removed.',
      });
    } catch (err) {
      setAdminActionNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to remove admin',
      });
    }
  };

  const handleUploadReciterPhoto = async (
    reciter: Reciter,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setReciterNotice(null);
    setSavingReciterId(reciter.id);
    try {
      const dataUrl = await compressReciterAvatarToDataUrl(file);
      const savedUrl = await upsertReciterPortrait(reciter.id, dataUrl);
      portraitsSyncReadyRef.current = true;
      setCustomPortraits((prev) => ({ ...prev, [reciter.id]: savedUrl }));
      setOpenUrlEditorId(null);
      setReciterNotice({
        type: 'ok',
        text:
          lang === 'ar'
            ? `تم حفظ صورة القارئ «${reciter.name}» وتطبيقها في التطبيق.`
            : `Saved portrait for ${reciter.name}.`,
      });
    } catch (err) {
      setReciterNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to upload reciter portrait',
      });
    } finally {
      setSavingReciterId(null);
    }
  };

  const handleSaveReciterUrl = async (reciter: Reciter) => {
    const raw = (reciterUrlDrafts[reciter.id] || '').trim();
    const safe = sanitizeReciterPhotoUrl(raw);
    if (!safe) {
      setReciterNotice({
        type: 'err',
        text:
          lang === 'ar'
            ? 'يرجى إدخال رابط HTTPS مباشر وصالح لصورة القارئ.'
            : 'Please enter a valid HTTPS image URL.',
      });
      return;
    }
    setReciterNotice(null);
    setSavingReciterId(reciter.id);
    try {
      const savedUrl = await upsertReciterPortrait(reciter.id, safe);
      portraitsSyncReadyRef.current = true;
      setCustomPortraits((prev) => ({ ...prev, [reciter.id]: savedUrl }));
      setOpenUrlEditorId(null);
      setReciterNotice({
        type: 'ok',
        text:
          lang === 'ar'
            ? `تم تحديث صورة القارئ «${reciter.name}» بنجاح.`
            : `Updated portrait for ${reciter.name}.`,
      });
    } catch (err) {
      setReciterNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save reciter portrait URL',
      });
    } finally {
      setSavingReciterId(null);
    }
  };

  const handleDeleteReciterPhoto = async (reciter: Reciter) => {
    setReciterNotice(null);
    setSavingReciterId(reciter.id);
    try {
      await deleteReciterPortrait(reciter.id);
      portraitsSyncReadyRef.current = true;
      setCustomPortraits((prev) => {
        const next = { ...prev };
        delete next[reciter.id];
        return next;
      });
      setReciterNotice({
        type: 'ok',
        text:
          lang === 'ar'
            ? `تمت استعادة الصورة الافتراضية للقارئ «${reciter.name}».`
            : `Restored default portrait for ${reciter.name}.`,
      });
    } catch (err) {
      setReciterNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to reset portrait',
      });
    } finally {
      setSavingReciterId(null);
    }
  };

  const handleStartBatchAutoSearch = async () => {
    if (autoSearchingBatch || recitersList.length === 0) return;
    const missing = recitersList.filter((r) => !customPortraits[r.id]);
    if (missing.length === 0) {
      setReciterNotice({
        type: 'ok',
        text:
          lang === 'ar'
            ? 'جميع القراء في القائمة لديهم صور مخصصة بالفعل.'
            : 'All reciters already have custom portraits.',
      });
      return;
    }

    autoSearchAbortRef.current?.abort();
    const controller = new AbortController();
    autoSearchAbortRef.current = controller;

    setReciterNotice(null);
    setGoogleSearchWarning(null);
    setAutoSearchingBatch(true);
    setAutoBatchMatches([]);
    setSelectedAutoMatchIds({});
    setAutoSearchProgress({ processed: 0, total: missing.length, foundCount: 0, phase: 'batch' });

    try {
      const [arList, enList] = await Promise.all([
        fetchReciters('ar').catch(() => [] as Reciter[]),
        fetchReciters('en').catch(() => [] as Reciter[]),
      ]);
      const arById = new Map(arList.map((r) => [r.id, r.name]));
      const enById = new Map(enList.map((r) => [r.id, r.name]));

      const inputs = missing.map((r) => ({
        id: r.id,
        nameAr: arById.get(r.id) || r.name,
        nameEn: enById.get(r.id) || '',
      }));

      const matches = await autoSearchMissingReciterPhotos(inputs, {
        signal: controller.signal,
        runDeepSearch: true,
        onProgress: (prog) => {
          setAutoSearchProgress(prog);
        },
        onBackendStatus: (status) => {
          const aiReady = Boolean(
            status.aiWebSearchConfigured ?? status.cloudflareConfigured
          );
          if (!aiReady) {
            setGoogleSearchWarning(
              status.googleErrorCode === 'quota'
                ? lang === 'ar'
                  ? 'تم استهلاك حصة البحث الذكي مؤقتاً؛ يعمل البحث الآن مباشرة عبر دليل قراء القرآن (السبيل) وويكيبيديا وويكي بيانات.'
                  : 'AI search quota temporarily reached; searching directly via Assabile Quran Directory, Wikipedia & Wikidata.'
                : lang === 'ar'
                ? 'يعمل البحث الآن مباشرة عبر دليل قراء القرآن (السبيل) وويكيبيديا وويكي بيانات. ولتفعيل التوسع الذكي عبر Cloudflare Workers AI أضف CLOUDFLARE_ACCOUNT_ID و CLOUDFLARE_API_TOKEN في Settings > Secrets.'
                : 'Searching directly via Assabile Quran Directory, Wikipedia & Wikidata. To enable Cloudflare Workers AI expansion, add CLOUDFLARE_ACCOUNT_ID & CLOUDFLARE_API_TOKEN in Settings > Secrets.'
            );
          }
        },
      });

      setAutoBatchMatches(matches);
      const initialSelected: Record<number, boolean> = {};
      matches.forEach((m) => {
        initialSelected[m.reciterId] = true;
      });
      setSelectedAutoMatchIds(initialSelected);

      setReciterNotice({
        type: matches.length > 0 ? 'ok' : 'err',
        text:
          matches.length > 0
            ? lang === 'ar'
              ? `تم العثور على ${formatNumber(matches.length, lang)} صورة مقترحة من دليل القراء والمصادر الموثوقة! راجعها بالأسفل ثم اضغط «اعتماد وحفظ المحدد».`
              : `Found ${matches.length} suggested portraits via reciter directory & trusted sources! Review below and click Save Selected.`
            : lang === 'ar'
            ? 'لم يُعثر على صور إضافية تلقائياً للقراء المتبقين؛ يمكنك استخدام «بحث شامل» الفردي مع تعديل الاسم.'
            : 'No additional portraits found automatically. Try individual Search with a refined name.',
      });
    } catch {
      setReciterNotice({
        type: 'err',
        text: lang === 'ar' ? 'حدث خطأ أثناء البحث التلقائي عن صور القراء.' : 'Error during automatic portrait search.',
      });
    } finally {
      setAutoSearchingBatch(false);
    }
  };

  const handleStopBatchAutoSearch = () => {
    autoSearchAbortRef.current?.abort();
  };

  const handleSaveSelectedAutoMatches = async () => {
    const chosen = autoBatchMatches.filter((m) => selectedAutoMatchIds[m.reciterId] && m.selectedUrl);
    if (chosen.length === 0) return;

    setSavingAutoBatch(true);
    setReciterNotice(null);
    setBatchSaveProgress({ saved: 0, total: chosen.length });

    let successCount = 0;
    const savedIds = new Set<number>();
    const savedMap: Record<number, string> = {};

    for (let i = 0; i < chosen.length; i++) {
      const item = chosen[i];
      try {
        const savedUrl = await upsertReciterPortrait(item.reciterId, item.selectedUrl);
        savedIds.add(item.reciterId);
        savedMap[item.reciterId] = savedUrl;
        successCount += 1;
      } catch {
        // Continue saving remaining portraits even if one fails
      }
      setBatchSaveProgress({ saved: i + 1, total: chosen.length });
    }

    if (successCount > 0) {
      portraitsSyncReadyRef.current = true;
      setCustomPortraits((prev) => ({ ...prev, ...savedMap }));
    }

    setAutoBatchMatches((prev) => prev.filter((m) => !savedIds.has(m.reciterId)));
    setSelectedAutoMatchIds((prev) => {
      const next = { ...prev };
      savedIds.forEach((id) => delete next[id]);
      return next;
    });
    setSavingAutoBatch(false);
    setBatchSaveProgress(null);

    setReciterNotice({
      type: successCount > 0 ? 'ok' : 'err',
      text:
        successCount > 0
          ? lang === 'ar'
            ? `تم حفظ وتطبيق ${formatNumber(successCount, lang)} صورة قارئ في التطبيق بنجاح!`
            : `Successfully saved ${successCount} reciter portraits live!`
          : lang === 'ar'
          ? 'تعذر حفظ الصور المختارة. تأكد من اتصالك وصلاحيات المشرف.'
          : 'Failed to save selected portraits.',
    });
  };

  const handleSingleReciterAutoSearch = async (reciter: Reciter, customQuery?: string) => {
    setSingleAutoPanelId(reciter.id);
    setOpenUrlEditorId(null);
    setLoadingSingleAutoId(reciter.id);
    setReciterNotice(null);
    setGoogleSearchWarning(null);

    try {
      const [arList, enList] = await Promise.all([
        fetchReciters('ar').catch(() => [] as Reciter[]),
        fetchReciters('en').catch(() => [] as Reciter[]),
      ]);
      const arName = arList.find((r) => r.id === reciter.id)?.name || reciter.name;
      const enName = enList.find((r) => r.id === reciter.id)?.name || '';
      const q = customQuery !== undefined ? customQuery : singleAutoQueryDrafts[reciter.id];

      const { candidates, backendStatus } = await searchCandidatesForSingleReciter(
        arName,
        enName,
        q,
        undefined,
        reciter.id
      );
      const aiReady = Boolean(
        backendStatus.aiWebSearchConfigured ??
          (backendStatus.cloudflareConfigured || backendStatus.googleConfigured)
      );
      if (!aiReady) {
        setGoogleSearchWarning(
          backendStatus.googleErrorCode === 'quota'
            ? lang === 'ar'
              ? 'تم استهلاك حصة البحث الذكي مؤقتاً؛ النتائج الظاهرة من دليل السبيل وويكيبيديا وويكي بيانات.'
              : 'AI search quota temporarily reached; showing Assabile, Wikipedia & Wikidata results.'
            : lang === 'ar'
            ? 'النتائج الظاهرة من دليل قراء السبيل وويكيبيديا وويكي بيانات مباشرة. لتفعيل Cloudflare Workers AI أضف CLOUDFLARE_ACCOUNT_ID و CLOUDFLARE_API_TOKEN في Settings > Secrets.'
            : 'Showing results directly from Assabile Quran Directory, Wikipedia & Wikidata. Add CLOUDFLARE_ACCOUNT_ID & CLOUDFLARE_API_TOKEN in Settings > Secrets to enable Cloudflare Workers AI.'
        );
      }
      setSingleAutoCandidates((prev) => ({ ...prev, [reciter.id]: candidates }));
      if (!singleAutoQueryDrafts[reciter.id]) {
        setSingleAutoQueryDrafts((prev) => ({ ...prev, [reciter.id]: arName }));
      }
    } catch {
      setSingleAutoCandidates((prev) => ({ ...prev, [reciter.id]: [] }));
    } finally {
      setLoadingSingleAutoId(null);
    }
  };

  const handleApplyCandidateUrl = async (reciterId: number, reciterName: string, url: string) => {
    setSavingReciterId(reciterId);
    setReciterNotice(null);
    try {
      const savedUrl = await upsertReciterPortrait(reciterId, url);
      portraitsSyncReadyRef.current = true;
      setCustomPortraits((prev) => ({ ...prev, [reciterId]: savedUrl }));
      setAutoBatchMatches((prev) => prev.filter((m) => m.reciterId !== reciterId));
      setSingleAutoPanelId(null);
      setReciterNotice({
        type: 'ok',
        text:
          lang === 'ar'
            ? `تم اعتماد صورة القارئ «${reciterName}» فوراً.`
            : `Applied portrait for ${reciterName}.`,
      });
    } catch (err) {
      setReciterNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save selected portrait',
      });
    } finally {
      setSavingReciterId(null);
    }
  };

  // Filtered Visits for Analytics Tab
  const todayStr = new Date().toISOString().slice(0, 10);
  const sevenDaysAgoMs = useMemo(
    () => Date.parse(`${todayStr}T00:00:00.000Z`) - 6 * 86400000,
    [todayStr]
  );

  const filteredVisits = useMemo(() => {
    return visits.filter((v) => {
      if (deviceFilter !== 'all' && v.deviceType !== deviceFilter) return false;
      if (timeframeFilter === 'today' && v.createdAt.slice(0, 10) !== todayStr) return false;
      if (timeframeFilter === '7d' && new Date(v.createdAt).getTime() < sevenDaysAgoMs) return false;
      return true;
    });
  }, [visits, deviceFilter, timeframeFilter, todayStr, sevenDaysAgoMs]);

  const todayVisitsCount = useMemo(
    () => visits.filter((v) => v.createdAt.slice(0, 10) === todayStr).length,
    [visits, todayStr]
  );

  const countryStats = useMemo(() => {
    const map = new Map<string, { country: string; code: string; count: number; cities: Set<string> }>();
    filteredVisits.forEach((v) => {
      const key = `${v.countryCode}_${v.country}`;
      const existing = map.get(key) || {
        country: v.country,
        code: v.countryCode,
        count: 0,
        cities: new Set<string>(),
      };
      existing.count += 1;
      if (v.city) existing.cities.add(v.city);
      map.set(key, existing);
    });
    const list = Array.from(map.values()).sort((a, b) => b.count - a.count);
    const q = countrySearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (item) =>
        item.country.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q) ||
        Array.from(item.cities).some((c) => c.toLowerCase().includes(q))
    );
  }, [filteredVisits, countrySearch]);

  const deviceStats = useMemo(() => {
    const counts = { mobile: 0, tablet: 0, desktop: 0 };
    filteredVisits.forEach((v) => {
      counts[v.deviceType] += 1;
    });
    return counts;
  }, [filteredVisits]);

  const languageStats = useMemo(() => {
    const ar = filteredVisits.filter((v) => v.language === 'ar').length;
    const en = filteredVisits.filter((v) => v.language === 'en').length;
    return { ar, en };
  }, [filteredVisits]);

  const versionStats = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        version: string;
        buildNumber: number;
        count: number;
        lastSeen: string;
        isCurrent: boolean;
        isOlder: boolean;
        isNewer: boolean;
      }
    >();
    let legacyCount = 0;

    visits.forEach((v) => {
      if (!v.appVersion) {
        legacyCount += 1;
        return;
      }
      const version = v.appVersion.trim();
      const buildNumber = v.buildNumber ?? 1;
      const key = `${version}::${buildNumber}`;
      const cmp = compareSemver(version, CURRENT_APP_VERSION);
      const isCurrent = cmp === 0 && buildNumber === CURRENT_BUILD_NUMBER;
      const isOlder = cmp < 0 || (cmp === 0 && buildNumber < CURRENT_BUILD_NUMBER);
      const isNewer = cmp > 0 || (cmp === 0 && buildNumber > CURRENT_BUILD_NUMBER);
      const prev = map.get(key);
      if (!prev) {
        map.set(key, {
          key,
          version,
          buildNumber,
          count: 1,
          lastSeen: v.createdAt,
          isCurrent,
          isOlder,
          isNewer,
        });
      } else {
        prev.count += 1;
        if (v.createdAt > prev.lastSeen) prev.lastSeen = v.createdAt;
      }
    });

    const detected = Array.from(map.values()).sort((a, b) => {
      const cmp = compareSemver(b.version, a.version);
      if (cmp !== 0) return cmp;
      return b.buildNumber - a.buildNumber;
    });

    return { detected, legacyCount };
  }, [visits]);

  const dailySeries = useMemo(() => {
    const baseUtcMs = Date.parse(`${todayStr}T12:00:00.000Z`);
    const days: { date: string; label: string; count: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(baseUtcMs - i * 86400000);
      const iso = d.toISOString().slice(0, 10);
      days.push({
        date: iso,
        label: d.toLocaleDateString(lang === 'ar' ? 'ar-SA' : 'en-US', { weekday: 'short' }),
        count: filteredVisits.filter((v) => v.createdAt.slice(0, 10) === iso).length,
      });
    }
    return days;
  }, [filteredVisits, lang, todayStr]);

  const maxDailyCount = Math.max(1, ...dailySeries.map((d) => d.count));
  const totalCountriesCount = useMemo(
    () => new Set(filteredVisits.map((v) => v.country)).size,
    [filteredVisits]
  );

  const filteredUsers = useMemo(() => {
    const q = usersSearch.trim().toLowerCase();
    if (!q) return usersList;
    return usersList.filter(
      (u) =>
        u.displayName.toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q)
    );
  }, [usersList, usersSearch]);

  const filteredAdminReciters = useMemo(() => {
    const q = reciterSearch.trim().toLowerCase();
    return recitersList.filter((r) => {
      const hasCustom = Boolean(customPortraits[r.id]);
      if (reciterPhotoFilter === 'custom' && !hasCustom) return false;
      if (reciterPhotoFilter === 'default' && hasCustom) return false;
      if (!q) return true;
      return r.name.toLowerCase().includes(q) || String(r.id) === q;
    });
  }, [recitersList, reciterSearch, reciterPhotoFilter, customPortraits]);

  const customPortraitsCount = Object.keys(customPortraits).length;

  const filteredSupportTickets = useMemo(() => {
    const q = ticketSearch.trim().toLowerCase();
    const qClean = q.replace(/^#/, '');
    return supportTickets.filter((tkt) => {
      if (ticketStatusFilter !== 'all' && tkt.status !== ticketStatusFilter) return false;
      if (!q) return true;
      const ticketNumLower = (tkt.ticketNumber || '').toLowerCase();
      return (
        ticketNumLower.includes(qClean) ||
        `#${ticketNumLower}`.includes(q) ||
        tkt.title.toLowerCase().includes(q) ||
        tkt.description.toLowerCase().includes(q) ||
        tkt.userName.toLowerCase().includes(q) ||
        tkt.userEmail.toLowerCase().includes(q)
      );
    });
  }, [supportTickets, ticketStatusFilter, ticketSearch]);

  const selectedSupportTicket = useMemo(
    () => supportTickets.find((t) => t.id === selectedTicketId) || null,
    [supportTickets, selectedTicketId]
  );

  const openSupportCount = useMemo(
    () => supportTickets.filter((t) => t.status === 'open').length,
    [supportTickets]
  );

  const activeNotificationsCount = useMemo(
    () => appNotifications.filter((n) => n.status === 'active').length,
    [appNotifications]
  );

  const handleAdminReplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSupportTicket || selectedSupportTicket.status === 'closed' || sendingAdminReply) return;
    const text = adminReplyText.trim();
    if (!text) return;

    setSupportNotice(null);
    setSendingAdminReply(true);
    try {
      await sendSupportMessage({
        ticketId: selectedSupportTicket.id,
        ticketOwnerUid: selectedSupportTicket.uid,
        senderRole: 'admin',
        senderName: user?.displayName || (lang === 'ar' ? 'المشرف' : 'Admin'),
        text,
      });
      setAdminReplyText('');
    } catch (err) {
      setSupportNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to send reply',
      });
    } finally {
      setSendingAdminReply(false);
    }
  };

  const handleToggleTicketStatus = async (ticket: SupportTicket, nextStatus: SupportTicketStatus) => {
    setSupportNotice(null);
    setUpdatingTicketStatus(true);
    try {
      await updateSupportTicketStatus(ticket.id, nextStatus);
      setSupportNotice({
        type: 'ok',
        text:
          nextStatus === 'closed'
            ? lang === 'ar'
              ? 'تم إغلاق التذكرة بنجاح.'
              : 'Ticket closed successfully.'
            : lang === 'ar'
            ? 'تمت إعادة فتح التذكرة.'
            : 'Ticket reopened.',
      });
    } catch (err) {
      setSupportNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update ticket status',
      });
    } finally {
      setUpdatingTicketStatus(false);
    }
  };

  const handleDraftTicketReplyAi = async () => {
    if (!selectedSupportTicket || ticketAiDrafting) return;
    setTicketAiDrafting(true);
    setSupportNotice(null);
    try {
      const draft = await requestAiTicketReplyDraft({
        ticketTitle: selectedSupportTicket.title,
        ticketCategory: selectedSupportTicket.category,
        ticketDescription: selectedSupportTicket.description,
        userName: selectedSupportTicket.userName || 'المستخدم',
        messages: ticketMessages,
        adminHint: ticketAiHint,
        lang,
      });
      const text = lang === 'ar' ? draft.replyTextAr || draft.replyTextEn : draft.replyTextEn || draft.replyTextAr;
      if (text) {
        setAdminReplyText(text);
        setSupportNotice({
          type: 'ok',
          text:
            lang === 'ar'
              ? 'تم تجهيز مسودة الرد بالذكاء الاصطناعي؛ راجعها وعدّلها ثم اضغط إرسال.'
              : 'AI reply draft ready below for your review.',
        });
      }
    } catch (err) {
      setSupportNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to generate AI ticket reply',
      });
    } finally {
      setTicketAiDrafting(false);
    }
  };

  const handleRunAdminCopilot = async (overridePrompt?: string) => {
    const promptToSend = (overridePrompt !== undefined ? overridePrompt : copilotPrompt).trim();
    setCopilotLoading(true);
    setCopilotError(null);
    try {
      const advice = await requestAdminPanelAdvice({
        prompt: promptToSend,
        metrics: {
          panelVersion: ADMIN_PANEL_VERSION,
          currentAppVersion: CURRENT_APP_VERSION,
          currentBuildNumber: CURRENT_BUILD_NUMBER,
          totalVisitsTracked: visits.length,
          todayVisits: todayVisitsCount,
          activeCountries: totalCountriesCount,
          registeredUsers: totalRegisteredUsers,
          deviceBreakdown: deviceStats,
          languageBreakdown: languageStats,
          openSupportTickets: openSupportCount,
          totalSupportTickets: supportTickets.length,
          activeNotificationsCount: appNotifications.filter((n) => n.status === 'active').length,
          appUpdateConfig: {
            enabled: currentAppUpdate.enabled,
            forceUpdate: currentAppUpdate.forceUpdate,
            latestVersion: currentAppUpdate.latestVersion,
            minVersion: currentAppUpdate.minVersion,
            hasValidUpdateUrl: isValidHttpsUpdateLink(currentAppUpdate.updateUrl),
          },
          prayerSync: {
            enabled: currentPrayerConfig.enabled,
            autoSyncEnabled: currentPrayerConfig.autoSyncEnabled,
            prepVoiceEnabled: currentPrayerConfig.prepVoiceEnabled,
          },
          detectedOlderVisitsCount: versionStats.detected.filter((v) => v.isOlder).reduce((s, v) => s + v.count, 0) + versionStats.legacyCount,
        },
      });
      setCopilotAdvice(advice);
    } catch (err) {
      setCopilotError(err instanceof Error ? err.message : 'AI Copilot unavailable');
    } finally {
      setCopilotLoading(false);
    }
  };

  const exportCsv = () => {
    const header = ['visitId', 'country', 'countryCode', 'city', 'deviceType', 'language', 'path', 'createdAt'];
    const rows = filteredVisits.map((v) =>
      [v.visitId, v.country, v.countryCode, v.city, v.deviceType, v.language, v.path, v.createdAt]
        .map((val) => `"${String(val || '').replace(/"/g, '""')}"`)
        .join(',')
    );
    const csvContent = '\uFEFF' + [header.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nour-visits-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const adminLogoSlot = resolveAppIconSlot(navIcons, customIconsList, 'appLogo', nourLogoImg);
  const currentLogoScale = normalizeAppLogoScale(draftAppearance.appLogoScale);
  const currentSeasonalEffect = normalizeSeasonalEffect(draftAppearance.seasonalEffect);
  const liveSeasonalEffect = normalizeSeasonalEffect(currentAppearance.seasonalEffect);

  // LOCKED GATE VIEW
  if (checkingAuth || !isAdmin) {
    return (
      <div className="min-h-screen bg-[#FDF8F9] dark:bg-[#141314] text-[#1C1B1C] dark:text-[#E6E1E2] relative flex items-center justify-center p-4 overflow-hidden">
        <div className="fixed inset-0 z-0 pointer-events-none select-none overflow-hidden" aria-hidden="true">
          <img
            src={crystalBackdropImg}
            alt=""
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover opacity-55 dark:opacity-25 scale-105"
          />
          <div className="absolute inset-0 bg-[#FDF8F9]/75 dark:bg-[#141314]/84 backdrop-blur-md" />
        </div>

        <div className="w-full max-w-md rounded-3xl bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 p-7 sm:p-8 space-y-6 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.16)] dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.6)] relative z-10">
          <div className="flex flex-col items-center text-center space-y-3">
            <div className="relative flex items-center justify-center">
              {!adminLogoSlot.hidden && (
                <img
                  src={adminLogoSlot.src || nourLogoImg}
                  alt="نور"
                  className={`${getAppLogoSizeClass(currentAppearance.appLogoScale, 'modal')} rounded-full object-contain p-1 bg-white dark:bg-[#201F20] border-2 border-[#F8DCDF] dark:border-[#8A2D46] shadow-md transition-all`}
                />
              )}
              <span className="absolute -bottom-1 -end-1 w-7 h-7 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] border-2 border-white dark:border-[#1C1B1C] flex items-center justify-center shadow-sm">
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  {user && !checkingAuth ? 'gpp_maybe' : 'lock'}
                </span>
              </span>
            </div>
            <h1 className="text-xl font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
              {lang === 'ar' ? 'لوحة تحكم المشرف مقفلة' : 'Admin Dashboard Locked'}
            </h1>
            <p className="text-xs text-[#554245] dark:text-[#DBC0C3] leading-relaxed">
              {checkingAuth
                ? lang === 'ar'
                  ? 'جاري التحقق من صلاحيات المشرف...'
                  : 'Verifying administrator permissions...'
                : user
                ? lang === 'ar'
                  ? `الحساب الحالي (${user.email || 'غير موثق'}) لا يملك صلاحيات المشرف.`
                  : `Account (${user.email || 'unverified'}) does not have admin privileges.`
                : lang === 'ar'
                ? 'الوصول مقصور على حساب المشرف المعتمد فقط لإدارة الخلفية وعرض الإحصائيات.'
                : 'Access is restricted to authorized administrators only.'}
            </p>
          </div>

          {authError && (
            <div className="rounded-2xl bg-[#FFDAD6]/80 dark:bg-[#93000A]/35 border border-[#BA1A1A]/35 px-3.5 py-2.5 text-xs font-semibold text-[#93000A] dark:text-[#FFB4AB]">
              {authError}
            </div>
          )}

          {!checkingAuth && (
            <div className="space-y-3">
              {!user ? (
                <>
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={handleAdminGoogleLogin}
                    className="w-full min-h-[46px] rounded-full bg-[#6C1530] hover:bg-[#8A2D46] dark:bg-[#FFB2BF] dark:hover:bg-[#FFA8B9] text-white dark:text-[#620C29] text-xs font-bold disabled:opacity-60 transition-colors flex items-center justify-center gap-2.5 shadow-sm"
                  >
                    <span className="w-5 h-5 rounded-full bg-white flex items-center justify-center shrink-0">
                      <GoogleBrandIcon className="w-3.5 h-3.5" />
                    </span>
                    <span>
                      {lang === 'ar' ? 'فتح القفل بحساب Google للمشرف' : 'Unlock with Admin Google Account'}
                    </span>
                  </button>

                  <form onSubmit={handleAdminEmailLogin} className="space-y-2.5 pt-3 border-t border-[#DBC0C3]/45 dark:border-white/10">
                    <input
                      type="email"
                      required
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      placeholder={lang === 'ar' ? 'البريد الإلكتروني للمشرف' : 'Admin email'}
                      className="w-full min-h-[42px] px-4 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/65 dark:border-white/15 text-xs text-[#1C1B1C] dark:text-[#E6E1E2] focus:outline-none focus:border-[#6C1530]"
                    />
                    <input
                      type="password"
                      required
                      value={passInput}
                      onChange={(e) => setPassInput(e.target.value)}
                      placeholder={lang === 'ar' ? 'كلمة المرور' : 'Password'}
                      className="w-full min-h-[42px] px-4 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/65 dark:border-white/15 text-xs text-[#1C1B1C] dark:text-[#E6E1E2] focus:outline-none focus:border-[#6C1530]"
                    />
                    <button
                      type="submit"
                      disabled={authBusy}
                      className="w-full min-h-[42px] rounded-full bg-[#276866] hover:bg-[#1e5351] dark:bg-[#93D2CF] dark:text-[#003736] text-white text-xs font-bold transition-colors disabled:opacity-60"
                    >
                      {lang === 'ar' ? 'دخول بالبريد وكلمة المرور' : 'Unlock with Email'}
                    </button>
                  </form>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => void logoutAccount()}
                  className="w-full min-h-[44px] rounded-full bg-[#FFDAD6] dark:bg-[#93000A]/45 text-[#93000A] dark:text-[#FFB4AB] text-xs font-bold flex items-center justify-center gap-2 hover:opacity-90"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">logout</span>
                  <span>{lang === 'ar' ? 'تسجيل الخروج والمحاولة بحساب آخر' : 'Sign Out & Switch Account'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={onExitAdmin}
                className="w-full min-h-[42px] rounded-full bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/55 dark:border-white/12 text-xs font-semibold text-[#554245] dark:text-[#DBC0C3] hover:text-[#6C1530] dark:hover:text-[#FFB2BF] flex items-center justify-center gap-1.5 transition-colors"
              >
                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                  {lang === 'ar' ? 'arrow_forward' : 'arrow_back'}
                </span>
                <span>{lang === 'ar' ? 'العودة إلى تطبيق نور' : 'Return to Nour App'}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // UNLOCKED ADMIN CONSOLE v2.0.0
  const rawNavGroups: Array<{
    groupAr: string;
    groupEn: string;
    items: Array<{ id: AdminTab; labelAr: string; labelEn: string; icon: string; badge?: number }>;
  }> = [
    {
      groupAr: 'القيادة والذكاء الاصطناعي',
      groupEn: 'Overview & AI',
      items: [
        { id: 'analytics', labelAr: 'التحليلات والزيارات', labelEn: 'Analytics', icon: 'analytics' },
        { id: 'copilot', labelAr: 'مساعد المشرف الذكي', labelEn: 'AI Copilot', icon: 'auto_awesome' },
        {
          id: 'notifications',
          labelAr: 'إشعارات تطبيق نور',
          labelEn: 'App Notifications',
          icon: 'campaign',
          badge: activeNotificationsCount > 0 ? activeNotificationsCount : undefined,
        },
      ],
    },
    {
      groupAr: 'الإصدارات والتنبيهات',
      groupEn: 'Releases & Prayer',
      items: [
        { id: 'updates', labelAr: 'التحديثات والروابط', labelEn: 'Updates & Links', icon: 'rocket_launch' },
        { id: 'appDownload', labelAr: 'رابط التحميل العام', labelEn: 'Download Link', icon: 'link' },
        { id: 'prayerSync', labelAr: 'منبه وصوت الصلاة', labelEn: 'Prayer Voice Sync', icon: 'notifications_active' },
      ],
    },
    {
      groupAr: 'المجتمع والمحتوى',
      groupEn: 'Community & AI',
      items: [
        {
          id: 'support',
          labelAr: 'تذاكر الدعم',
          labelEn: 'Support Tickets',
          icon: 'support_agent',
          badge: openSupportCount > 0 ? openSupportCount : undefined,
        },
        { id: 'surveys', labelAr: 'الاستبيانات الذكية', labelEn: 'AI Surveys', icon: 'assignment' },
        { id: 'officialPlatforms', labelAr: 'منصاتنا الرسمية', labelEn: 'Official Platforms', icon: 'hub' },
        { id: 'aiAssistant', labelAr: 'توجيهات AI والخط', labelEn: 'AI Directives', icon: 'psychology' },
      ],
    },
    {
      groupAr: 'المظهر والإدارة',
      groupEn: 'Appearance & Access',
      items: [
        { id: 'reciters', labelAr: 'صور القراء', labelEn: 'Reciter Photos', icon: 'record_voice_over' },
        { id: 'appearance', labelAr: 'الخلفية وحجم الشعار', labelEn: 'Appearance', icon: 'palette' },
        { id: 'navIcons', labelAr: 'الأيقونات والشعار', labelEn: 'Icons & Logo', icon: 'category' },
        { id: 'stationery', labelAr: 'قالب الورقة والطباعة', labelEn: 'Stationery', icon: 'description' },
        ...(isRootAdmin ? [{ id: 'users' as const, labelAr: 'المستخدمون', labelEn: 'Users', icon: 'group' }] : []),
        ...(isRootAdmin ? [{ id: 'admins' as const, labelAr: 'إدارة المشرفين', labelEn: 'Admins', icon: 'admin_panel_settings' }] : []),
      ],
    },
  ];

  const navGroups = rawNavGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => canAccessTab(item.id)),
    }))
    .filter((group) => group.items.length > 0);

  const allTabsFlat = navGroups.flatMap((g) => g.items);

  return (
    <div className="min-h-screen bg-[#FDF8F9] dark:bg-[#141314] text-[#1C1B1C] dark:text-[#E6E1E2] relative nour-admin-shell">
      {/* Subtle Surface Backdrop */}
      <div className="nour-no-print fixed inset-0 z-0 pointer-events-none select-none overflow-hidden" aria-hidden="true">
        <img
          src={crystalBackdropImg}
          alt=""
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover opacity-35 dark:opacity-15 scale-105"
        />
        <div className="absolute inset-0 bg-[#FDF8F9]/86 dark:bg-[#141314]/90 backdrop-blur-md" />
      </div>

      <main className="relative z-10 max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-5 nour-admin-main">
        {/* Admin Console Header v2.0.0 */}
        <header className="nour-no-print p-4 sm:p-5 rounded-3xl bg-white/92 dark:bg-[#1C1B1C]/92 backdrop-blur-xl border border-[#DBC0C3]/55 dark:border-white/12 shadow-[0_14px_38px_-14px_rgba(108,21,48,0.1)] dark:shadow-[0_14px_38px_-14px_rgba(0,0,0,0.45)] flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            {!adminLogoSlot.hidden && (
              <img
                src={adminLogoSlot.src || nourLogoImg}
                alt="نور"
                referrerPolicy="no-referrer"
                className={`${getAppLogoSizeClass(currentAppearance.appLogoScale, 'headerDesktop')} rounded-2xl object-contain p-0.5 bg-white dark:bg-[#201F20] border border-[#DBC0C3]/75 dark:border-white/20 shrink-0 shadow-xs transition-all`}
              />
            )}
            <div className="flex flex-col min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base sm:text-lg font-bold text-[#1C1B1C] dark:text-[#E6E1E2] text-balance">
                  {lang === 'ar' ? 'لوحة تحكم المشرف — نور' : 'Nour Admin Console'}
                </h1>
                <span className="font-mono text-[11px] font-bold tabular-nums px-2 py-0.5 rounded-md bg-[#6C1530]/10 dark:bg-[#FFB2BF]/15 text-[#6C1530] dark:text-[#FFB2BF]">
                  v{ADMIN_PANEL_VERSION}
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-[#554245] dark:text-[#DBC0C3] break-all">
                {user?.email} ·{' '}
                {isRootAdmin
                  ? lang === 'ar'
                    ? 'المشرف الرئيسي'
                    : 'Root Admin'
                  : lang === 'ar'
                  ? 'مشرف مساعد'
                  : 'Co-Admin'}{' '}
                ·{' '}
                <span className="font-mono tabular-nums">App v{CURRENT_APP_VERSION}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center flex-wrap gap-2 shrink-0">
            {canAccessTab('copilot') && (
              <button
                type="button"
                onClick={() => setActiveTab('copilot')}
                className="min-h-[42px] px-4 rounded-xl bg-[#6C1530] hover:bg-[#8A2D46] dark:bg-[#FFB2BF] dark:text-[#620C29] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-xs whitespace-nowrap transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">auto_awesome</span>
                <span>{lang === 'ar' ? 'مساعد AI' : 'AI Copilot'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                void loadAnalytics();
                void loadUsersAndAdmins();
              }}
              disabled={loadingStats || loadingUsers}
              className="min-h-[42px] px-3.5 rounded-xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/65 dark:border-white/15 text-[#1C1B1C] dark:text-[#E6E1E2] text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-white dark:hover:bg-[#2A2829] disabled:opacity-60 whitespace-nowrap"
            >
              <span
                className={`material-symbols-outlined text-[18px] text-[#6C1530] dark:text-[#FFB2BF] ${
                  loadingStats || loadingUsers ? 'animate-spin' : ''
                }`}
                aria-hidden="true"
              >
                refresh
              </span>
              <span>{lang === 'ar' ? 'تحديث' : 'Refresh'}</span>
            </button>

            <button
              type="button"
              onClick={onExitAdmin}
              className="min-h-[42px] px-3.5 rounded-xl bg-[#276866] hover:bg-[#1e5351] dark:bg-[#93D2CF] dark:text-[#003736] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-xs whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                open_in_new
              </span>
              <span>{lang === 'ar' ? 'فتح التطبيق' : 'Open App'}</span>
            </button>

            <button
              type="button"
              onClick={() => void logoutAccount()}
              aria-label={lang === 'ar' ? 'تسجيل الخروج' : 'Logout'}
              className="w-11 h-11 rounded-xl bg-[#FFDAD6] dark:bg-[#93000A]/45 text-[#93000A] dark:text-[#FFB4AB] hover:opacity-90 flex items-center justify-center shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                logout
              </span>
            </button>
          </div>
        </header>

        {/* Mobile Quick Section Switcher */}
        <div className="lg:hidden nour-no-print space-y-2.5">
          <label className="block space-y-1 text-xs">
            <span className="font-bold text-[#554245] dark:text-[#DBC0C3] px-1 block">
              {lang === 'ar' ? 'القسم الحالي في لوحة المشرف:' : 'Active Admin Section:'}
            </span>
            <select
              value={activeTab}
              onChange={(e) => setActiveTab(e.target.value as AdminTab)}
              className="w-full min-h-[44px] px-4 rounded-2xl bg-white/95 dark:bg-[#1C1B1C]/95 border border-[#DBC0C3]/75 dark:border-white/15 text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2] focus:outline-none focus:border-[#6C1530]"
            >
              {navGroups.map((group) => (
                <optgroup key={group.groupEn} label={lang === 'ar' ? group.groupAr : group.groupEn}>
                  {group.items.map((item) => (
                    <option key={item.id} value={item.id}>
                      {lang === 'ar' ? item.labelAr : item.labelEn}
                      {item.badge ? ` (${item.badge})` : ''}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {allTabsFlat.slice(0, 8).map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`min-h-[38px] px-3.5 rounded-xl text-[11px] font-bold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 border transition-colors ${
                    active
                      ? 'bg-[#6C1530] dark:bg-[#FFB2BF] border-[#6C1530] dark:border-[#FFB2BF] text-white dark:text-[#620C29]'
                      : 'bg-white/90 dark:bg-[#1C1B1C]/90 border-[#DBC0C3]/55 dark:border-white/12 text-[#554245] dark:text-[#DBC0C3]'
                  }`}
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">{item.icon}</span>
                  <span>{lang === 'ar' ? item.labelAr : item.labelEn}</span>
                  {item.badge !== undefined && (
                    <span className="px-1.5 py-0.5 rounded-md bg-black/15 dark:bg-white/15 text-[10px] tabular-nums">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Workspace Layout: Desktop Grouped Sidebar + Main Workspace */}
        <div className="lg:grid lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-5 items-start space-y-5 lg:space-y-0">
          <aside
            aria-label={lang === 'ar' ? 'أقسام لوحة المشرف' : 'Admin dashboard sections'}
            className="hidden lg:block nour-no-print sticky top-4 rounded-3xl bg-white/92 dark:bg-[#1C1B1C]/92 backdrop-blur-xl border border-[#DBC0C3]/55 dark:border-white/12 p-3.5 space-y-4 shadow-[0_14px_34px_-16px_rgba(108,21,48,0.12)]"
          >
            {navGroups.map((group) => (
              <div key={group.groupEn} className="space-y-1">
                <p className="px-2.5 pt-1 text-[10px] font-bold uppercase tracking-wider text-[#554245]/80 dark:text-[#DBC0C3]/75">
                  {lang === 'ar' ? group.groupAr : group.groupEn}
                </p>
                <div className="space-y-1">
                  {group.items.map((item) => {
                    const active = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setActiveTab(item.id)}
                        className={`w-full min-h-[42px] px-3 rounded-xl text-xs font-bold flex items-center justify-between gap-2 transition-colors ${
                          active
                            ? 'bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] shadow-xs'
                            : 'text-[#554245] dark:text-[#DBC0C3] hover:bg-[#F7F2F3] dark:hover:bg-[#201F20] hover:text-[#1C1B1C] dark:hover:text-[#E6E1E2]'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <span className="material-symbols-outlined text-[18px] shrink-0" aria-hidden="true">
                            {item.icon}
                          </span>
                          <span className="truncate">{lang === 'ar' ? item.labelAr : item.labelEn}</span>
                        </span>
                        {item.badge !== undefined && (
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold tabular-nums shrink-0 ${
                              active
                                ? 'bg-white/20 dark:bg-black/20'
                                : 'bg-[#F8DCDF] dark:bg-[#8A2D46]/45 text-[#6C1530] dark:text-[#FFA8B9]'
                            }`}
                          >
                            {formatNumber(item.badge, lang)}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </aside>

          <div className="min-w-0 space-y-5">
        {statsError && (
          <div className="nour-no-print rounded-2xl bg-[#FFDAD6]/80 dark:bg-[#93000A]/35 border border-[#BA1A1A]/35 p-4 text-xs font-semibold text-[#93000A] dark:text-[#FFB4AB]">
            {statsError}
          </div>
        )}

        {/* KPI Summary Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 nour-no-print">
          <div className="rounded-2xl bg-white/92 dark:bg-[#1C1B1C]/92 border border-[#DBC0C3]/55 dark:border-white/12 p-4 space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#554245] dark:text-[#DBC0C3]">
              <span className="truncate">{lang === 'ar' ? 'الزيارات المفلترة' : 'Filtered Visits'}</span>
              <span className="w-8 h-8 rounded-xl bg-[#F8DCDF] dark:bg-[#8A2D46]/45 text-[#6C1530] dark:text-[#FFA8B9] flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">analytics</span>
              </span>
            </div>
            <p className="text-xl sm:text-2xl font-extrabold tabular-nums text-[#1C1B1C] dark:text-[#E6E1E2]">
              {formatNumber(filteredVisits.length, lang)}
            </p>
          </div>

          <div className="rounded-2xl bg-white/92 dark:bg-[#1C1B1C]/92 border border-[#DBC0C3]/55 dark:border-white/12 p-4 space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#554245] dark:text-[#DBC0C3]">
              <span className="truncate">{lang === 'ar' ? 'زيارات اليوم' : "Today's Visits"}</span>
              <span className="w-8 h-8 rounded-xl bg-[#AEEEEB] dark:bg-[#00504E] text-[#276866] dark:text-[#93D2CF] flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">today</span>
              </span>
            </div>
            <p className="text-xl sm:text-2xl font-extrabold tabular-nums text-[#1C1B1C] dark:text-[#E6E1E2]">
              {formatNumber(todayVisitsCount, lang)}
            </p>
          </div>

          <div className="rounded-2xl bg-white/92 dark:bg-[#1C1B1C]/92 border border-[#DBC0C3]/55 dark:border-white/12 p-4 space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#554245] dark:text-[#DBC0C3]">
              <span className="truncate">{lang === 'ar' ? 'الدول النشطة' : 'Countries'}</span>
              <span className="w-8 h-8 rounded-xl bg-[#F8DCDF] dark:bg-[#8A2D46]/45 text-[#6C1530] dark:text-[#FFA8B9] flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">public</span>
              </span>
            </div>
            <p className="text-xl sm:text-2xl font-extrabold tabular-nums text-[#1C1B1C] dark:text-[#E6E1E2]">
              {formatNumber(totalCountriesCount, lang)}
            </p>
          </div>

          <div className="rounded-2xl bg-white/92 dark:bg-[#1C1B1C]/92 border border-[#DBC0C3]/55 dark:border-white/12 p-4 space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#554245] dark:text-[#DBC0C3]">
              <span className="truncate">{lang === 'ar' ? 'الحسابات المسجلة' : 'Registered Users'}</span>
              <span className="w-8 h-8 rounded-xl bg-[#AEEEEB] dark:bg-[#00504E] text-[#276866] dark:text-[#93D2CF] flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">group</span>
              </span>
            </div>
            <p className="text-xl sm:text-2xl font-extrabold tabular-nums text-[#1C1B1C] dark:text-[#E6E1E2]">
              {isRootAdmin ? formatNumber(totalRegisteredUsers, lang) : '—'}
            </p>
            {!isRootAdmin && (
              <p className="text-[11px] font-medium text-[#554245] dark:text-[#DBC0C3]">
                {lang === 'ar' ? 'للمشرف الرئيسي' : 'Root admin only'}
              </p>
            )}
          </div>
        </div>

        {/* Live Operations Status Strip */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 nour-no-print">
          <button
            type="button"
            onClick={() => setActiveTab('prayerSync')}
            className="rounded-2xl bg-white/92 dark:bg-[#1C1B1C]/92 border border-[#DBC0C3]/55 dark:border-white/12 p-4 text-start flex items-center justify-between gap-3 hover:border-[#6C1530]/45 dark:hover:border-[#FFB2BF]/45 transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-10 h-10 rounded-xl bg-[#F8DCDF] dark:bg-[#8A2D46]/45 text-[#6C1530] dark:text-[#FFA8B9] flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">notifications_active</span>
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[#554245] dark:text-[#DBC0C3]">
                  {lang === 'ar' ? 'منبه الصلاة التلقائي' : 'Auto Prayer Sync'}
                </p>
                <p className="text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2] truncate">
                  {currentPrayerConfig.enabled && currentPrayerConfig.autoSyncEnabled
                    ? lang === 'ar'
                      ? `مفعّل · ${formatNumber(currentPrayerConfig.prepMinutesFirst, lang)} و${formatNumber(currentPrayerConfig.prepMinutesSecond, lang)} د`
                      : `Synced · ${currentPrayerConfig.prepMinutesFirst} & ${currentPrayerConfig.prepMinutesSecond}m`
                    : lang === 'ar'
                    ? 'يدوي / غير مزامن'
                    : 'Manual'}
                </p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-[#AEEEEB] dark:bg-[#00504E] text-[#2E6E6C] dark:text-[#93D2CF] shrink-0">
              {currentPrayerConfig.prepVoiceEnabled ? (lang === 'ar' ? 'صوت بشري' : 'Voice') : (lang === 'ar' ? 'صامت' : 'Muted')}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('updates')}
            className="rounded-2xl bg-white/92 dark:bg-[#1C1B1C]/92 border border-[#DBC0C3]/55 dark:border-white/12 p-4 text-start flex items-center justify-between gap-3 hover:border-[#6C1530]/45 dark:hover:border-[#FFB2BF]/45 transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-10 h-10 rounded-xl bg-[#AEEEEB] dark:bg-[#00504E] text-[#276866] dark:text-[#93D2CF] flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">rocket_launch</span>
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[#554245] dark:text-[#DBC0C3]">
                  {lang === 'ar' ? 'التحديثات ورابط الترقية' : 'Updates & Upgrade Link'}
                </p>
                <p className="text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2] truncate tabular-nums">
                  v{currentAppUpdate.latestVersion || CURRENT_APP_VERSION} ·{' '}
                  {isValidHttpsUpdateLink(currentAppUpdate.updateUrl)
                    ? lang === 'ar'
                      ? 'رابط موثق'
                      : 'HTTPS Link Set'
                    : lang === 'ar'
                    ? 'بلا رابط إجباري'
                    : 'No Force Link'}
                </p>
              </div>
            </div>
            <span
              className={`px-2.5 py-1 rounded-lg text-[10px] font-bold shrink-0 ${
                currentAppUpdate.enabled &&
                currentAppUpdate.forceUpdate &&
                isValidHttpsUpdateLink(currentAppUpdate.updateUrl)
                  ? 'bg-[#FFDAD6] dark:bg-[#93000A]/45 text-[#93000A] dark:text-[#FFB4AB]'
                  : currentAppUpdate.enabled
                  ? 'bg-[#AEEEEB] dark:bg-[#00504E] text-[#2E6E6C] dark:text-[#93D2CF]'
                  : 'bg-[#F1EDEE] dark:bg-white/10 text-[#554245] dark:text-[#DBC0C3]'
              }`}
            >
              {currentAppUpdate.enabled &&
              currentAppUpdate.forceUpdate &&
              isValidHttpsUpdateLink(currentAppUpdate.updateUrl)
                ? lang === 'ar'
                  ? 'إجباري بالرابط'
                  : 'Force Link'
                : currentAppUpdate.enabled
                ? lang === 'ar'
                  ? 'اختياري'
                  : 'Optional'
                : lang === 'ar'
                ? 'متوقف'
                : 'Off'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('notifications')}
            className="rounded-2xl bg-white/92 dark:bg-[#1C1B1C]/92 border border-[#DBC0C3]/55 dark:border-white/12 p-4 text-start flex items-center justify-between gap-3 hover:border-[#6C1530]/45 dark:hover:border-[#FFB2BF]/45 transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-10 h-10 rounded-xl bg-[#F8DCDF] dark:bg-[#8A2D46]/45 text-[#6C1530] dark:text-[#FFA8B9] flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">campaign</span>
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[#554245] dark:text-[#DBC0C3]">
                  {lang === 'ar' ? 'نظام إشعارات تطبيق نور' : 'Nour App Notifications'}
                </p>
                <p className="text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2] truncate tabular-nums">
                  {lang === 'ar'
                    ? `${formatNumber(activeNotificationsCount, lang)} إشعار نشط حالياً`
                    : `${activeNotificationsCount} active announcements`}
                </p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-[#6C1530]/10 dark:bg-[#FFB2BF]/15 text-[#6C1530] dark:text-[#FFB2BF] shrink-0">
              {lang === 'ar' ? 'إرسال' : 'Send'}
            </span>
          </button>
        </div>

        {/* TAB: ADMIN AI COPILOT */}
        {activeTab === 'copilot' && (
          <div className="space-y-5">
            <div className="rounded-3xl bg-white/92 dark:bg-[#1C1B1C]/92 border border-[#DBC0C3]/55 dark:border-white/12 p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <span className="w-11 h-11 rounded-2xl bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[22px]" aria-hidden="true">auto_awesome</span>
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                        {lang === 'ar' ? 'مساعد المشرف الذكي لتطوير اللوحة واقتراح الحلول' : 'Admin AI Copilot'}
                      </h2>
                      <span className="px-2 py-0.5 rounded-md bg-[#AEEEEB]/65 dark:bg-[#00504E]/60 text-[#2E6E6C] dark:text-[#93D2CF] text-[10px] font-bold">
                        Cloudflare Workers AI
                      </span>
                    </div>
                    <p className="text-xs text-[#554245] dark:text-[#DBC0C3]">
                      {lang === 'ar'
                        ? 'يعمل عبر Cloudflare Workers AI لتحليل إحصائيات نور وتذاكر الدعم والتحديثات واقتراح حلول عملية لتطوير اللوحة والتطبيق.'
                        : 'Powered by Cloudflare Workers AI — analyzes live Nour metrics, support load, and release status to suggest panel upgrades.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={copilotLoading}
                  onClick={() => void handleRunAdminCopilot()}
                  className="min-h-[42px] px-5 rounded-xl bg-[#276866] hover:bg-[#1e5351] dark:bg-[#93D2CF] dark:text-[#003736] text-white text-xs font-bold inline-flex items-center gap-2 disabled:opacity-60"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    {copilotLoading ? 'progress_activity' : 'psychology'}
                  </span>
                  <span>
                    {copilotLoading
                      ? lang === 'ar'
                        ? 'جاري التحليل...'
                        : 'Analyzing...'
                      : lang === 'ar'
                      ? 'تحليل شامل للوحة الآن'
                      : 'Run Full Panel Audit'}
                  </span>
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                {[
                  lang === 'ar' ? 'اقترح تطوير لوحة المشرف وأهم التحسينات' : 'Suggest Admin Panel upgrades',
                  lang === 'ar' ? 'كيف أضمن وصول الميزات للنسخ القديمة بأمان؟' : 'How to migrate older app versions safely?',
                  lang === 'ar' ? 'تحليل زيارات المستخدمين وتذاكر الدعم المفتوحة' : 'Analyze traffic & open support tickets',
                ].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    disabled={copilotLoading}
                    onClick={() => {
                      setCopilotPrompt(preset);
                      void handleRunAdminCopilot(preset);
                    }}
                    className="min-h-[36px] px-3.5 rounded-xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/60 dark:border-white/12 text-xs font-semibold text-[#1C1B1C] dark:text-[#E6E1E2] hover:border-[#6C1530]/45"
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleRunAdminCopilot();
                }}
                className="flex flex-col sm:flex-row gap-2.5"
              >
                <input
                  type="text"
                  maxLength={800}
                  value={copilotPrompt}
                  onChange={(e) => setCopilotPrompt(e.target.value)}
                  placeholder={
                    lang === 'ar'
                      ? 'اسأل الذكاء الاصطناعي عن حل مشكلة، فكرة ميزة، أو خطة تطوير للوحة...'
                      : 'Ask the AI Copilot for a solution, UX improvement, or operational plan...'
                  }
                  className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/65 dark:border-white/15 text-xs text-[#1C1B1C] dark:text-[#E6E1E2] focus:outline-none focus:border-[#6C1530]"
                />
                <button
                  type="submit"
                  disabled={copilotLoading}
                  className="min-h-[44px] px-5 rounded-xl bg-[#6C1530] hover:bg-[#8A2D46] dark:bg-[#FFB2BF] dark:text-[#620C29] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-60 shrink-0"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">send</span>
                  <span>{lang === 'ar' ? 'اسأل المساعد' : 'Ask Copilot'}</span>
                </button>
              </form>

              {copilotError && (
                <div className="rounded-2xl bg-[#FFDAD6]/80 dark:bg-[#93000A]/35 border border-[#BA1A1A]/35 px-4 py-3 text-xs font-semibold text-[#93000A] dark:text-[#FFB4AB]">
                  {copilotError}
                </div>
              )}
            </div>

            {copilotAdvice && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-7 space-y-4">
                  <div className="rounded-3xl bg-white/92 dark:bg-[#1C1B1C]/92 border border-[#DBC0C3]/55 dark:border-white/12 p-5 space-y-3">
                    <h3 className="text-sm font-bold text-[#6C1530] dark:text-[#FFB2BF]">
                      {lang === 'ar' ? 'ملخص التشخيص التنفيذي' : 'Executive Summary'}
                    </h3>
                    <p className="text-xs sm:text-sm leading-relaxed text-[#1C1B1C] dark:text-[#E6E1E2] whitespace-pre-wrap">
                      {lang === 'ar' ? copilotAdvice.summaryAr : copilotAdvice.summaryEn || copilotAdvice.summaryAr}
                    </p>
                    {copilotAdvice.answerAr && (
                      <div className="pt-3 border-t border-[#DBC0C3]/45 dark:border-white/10 space-y-1.5">
                        <p className="text-xs font-bold text-[#276866] dark:text-[#93D2CF]">
                          {lang === 'ar' ? 'إجابة سؤالك المباشر:' : 'Direct Answer:'}
                        </p>
                        <p className="text-xs leading-relaxed text-[#1C1B1C] dark:text-[#E6E1E2] whitespace-pre-wrap">
                          {copilotAdvice.answerAr}
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#554245] dark:text-[#DBC0C3] px-1">
                      {lang === 'ar' ? 'الحلول والأولويات المقترحة' : 'Prioritized Recommendations'}
                    </h3>
                    {copilotAdvice.priorities.map((item, idx) => (
                      <div
                        key={`prio_${idx}`}
                        className="rounded-2xl bg-white/92 dark:bg-[#1C1B1C]/92 border border-[#DBC0C3]/55 dark:border-white/12 p-4 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="text-xs sm:text-sm font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                            {lang === 'ar' ? item.titleAr : item.titleEn || item.titleAr}
                          </h4>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 ${
                              item.impact === 'high'
                                ? 'bg-[#FFDAD6] dark:bg-[#93000A]/45 text-[#93000A] dark:text-[#FFB4AB]'
                                : item.impact === 'medium'
                                ? 'bg-[#F8DCDF] dark:bg-[#8A2D46]/45 text-[#6C1530] dark:text-[#FFA8B9]'
                                : 'bg-[#AEEEEB] dark:bg-[#00504E] text-[#2E6E6C] dark:text-[#93D2CF]'
                            }`}
                          >
                            {item.impact === 'high'
                              ? lang === 'ar'
                                ? 'أثر عالٍ'
                                : 'High Impact'
                              : item.impact === 'medium'
                              ? lang === 'ar'
                                ? 'أثر متوسط'
                                : 'Medium'
                              : lang === 'ar'
                              ? 'تحسين'
                              : 'Polish'}
                          </span>
                        </div>
                        <p className="text-xs text-[#554245] dark:text-[#DBC0C3] leading-relaxed">
                          {lang === 'ar' ? item.detailAr : item.detailEn || item.detailAr}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="lg:col-span-5">
                  <div className="rounded-3xl bg-white/92 dark:bg-[#1C1B1C]/92 border border-[#DBC0C3]/55 dark:border-white/12 p-5 space-y-3">
                    <h3 className="text-sm font-bold text-[#276866] dark:text-[#93D2CF] flex items-center gap-2">
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">tips_and_updates</span>
                      <span>{lang === 'ar' ? 'أفكار تطوير لوحة المشرف' : 'Panel Upgrade Ideas'}</span>
                    </h3>
                    <ul className="space-y-2.5 text-xs text-[#1C1B1C] dark:text-[#E6E1E2]">
                      {copilotAdvice.panelUpgradeIdeasAr.map((idea, idx) => (
                        <li
                          key={`idea_${idx}`}
                          className="rounded-xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/45 dark:border-white/10 p-3 leading-relaxed"
                        >
                          {idea}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB: APP BROADCAST NOTIFICATIONS */}
        {activeTab === 'notifications' && (
          <div className="space-y-5">
            {notifNotice && (
              <div
                className={`rounded-2xl px-4 py-3 text-xs font-semibold border ${
                  notifNotice.type === 'ok'
                    ? 'bg-[#AEEEEB]/55 dark:bg-[#00504E]/45 border-[#276866]/35 dark:border-[#93D2CF]/35 text-[#2E6E6C] dark:text-[#93D2CF]'
                    : 'bg-[#FFDAD6]/80 dark:bg-[#93000A]/35 border-[#BA1A1A]/35 text-[#93000A] dark:text-[#FFB4AB]'
                }`}
              >
                {notifNotice.text}
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <form
                onSubmit={handleSaveNotification}
                className="lg:col-span-7 rounded-3xl bg-white/92 dark:bg-[#1C1B1C]/92 border border-[#DBC0C3]/55 dark:border-white/12 p-5 sm:p-6 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-[#1C1B1C] dark:text-[#E6E1E2] flex items-center gap-2">
                      <span className="material-symbols-outlined text-[20px] text-[#6C1530] dark:text-[#FFB2BF]" aria-hidden="true">
                        campaign
                      </span>
                      <span>
                        {notifEditingId
                          ? lang === 'ar'
                            ? 'تعديل إشعار التطبيق'
                            : 'Edit Notification'
                          : lang === 'ar'
                          ? 'إرسال إشعار جديد من تطبيق نور'
                          : 'Broadcast Nour App Notification'}
                      </span>
                    </h2>
                    <p className="text-xs text-[#554245] dark:text-[#DBC0C3]">
                      {lang === 'ar'
                        ? 'يصل فوراً لصندوق الإشعارات وشريط التنبيه وإشعارات الجهاز لجميع مستخدمي نور.'
                        : 'Delivers instantly to the in-app inbox, alert strip, and device push alerts.'}
                    </p>
                  </div>
                  {notifEditingId && (
                    <button
                      type="button"
                      onClick={resetNotifForm}
                      className="min-h-[36px] px-3.5 rounded-xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/60 dark:border-white/12 text-xs font-bold text-[#6C1530] dark:text-[#FFB2BF]"
                    >
                      {lang === 'ar' ? 'إشعار جديد' : 'New'}
                    </button>
                  )}
                </div>

                {/* AI Notification Drafter */}
                <div className="rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/55 dark:border-white/12 p-3.5 space-y-2">
                  <p className="text-[11px] font-bold text-[#6C1530] dark:text-[#FFB2BF] flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[15px]" aria-hidden="true">auto_awesome</span>
                    <span>{lang === 'ar' ? 'صياغة سريعة بالذكاء الاصطناعي' : 'AI Quick Draft'}</span>
                  </p>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      maxLength={200}
                      value={notifAiTopic}
                      onChange={(e) => setNotifAiTopic(e.target.value)}
                      placeholder={
                        lang === 'ar'
                          ? 'مثال: تنبيه بفضل قراءة سورة الكهف يوم الجمعة أو إطلاق ميزة جديدة'
                          : 'Topic: e.g. Friday Surah Al-Kahf reminder or new feature launch'
                      }
                      className="flex-1 min-h-[40px] px-3.5 rounded-xl bg-white dark:bg-[#141314] border border-[#DBC0C3]/60 dark:border-white/15 text-xs text-[#1C1B1C] dark:text-[#E6E1E2]"
                    />
                    <button
                      type="button"
                      disabled={notifAiDrafting}
                      onClick={() => void handleAiDraftNotification()}
                      className="min-h-[40px] px-4 rounded-xl bg-[#276866] hover:bg-[#1e5351] dark:bg-[#93D2CF] dark:text-[#003736] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-60 shrink-0"
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">auto_awesome</span>
                      <span>
                        {notifAiDrafting
                          ? lang === 'ar'
                            ? 'جاري الصياغة...'
                            : 'Drafting...'
                          : lang === 'ar'
                          ? 'صياغة بالذكاء الاصطناعي'
                          : 'Draft with AI'}
                      </span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1 text-xs">
                    <span className="font-bold block text-[#1C1B1C] dark:text-[#E6E1E2]">
                      {lang === 'ar' ? 'عنوان الإشعار (عربي) *' : 'Title (Arabic) *'}
                    </span>
                    <input
                      type="text"
                      required
                      maxLength={140}
                      value={notifTitleAr}
                      onChange={(e) => setNotifTitleAr(e.target.value)}
                      placeholder={lang === 'ar' ? 'مثال: تذكير نور ليوم الجمعة' : 'Arabic title'}
                      className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/65 dark:border-white/12 text-xs text-[#1C1B1C] dark:text-[#E6E1E2]"
                    />
                  </label>

                  <label className="space-y-1 text-xs">
                    <span className="font-bold block text-[#1C1B1C] dark:text-[#E6E1E2]">
                      {lang === 'ar' ? 'العنوان (إنجليزي)' : 'Title (English)'}
                    </span>
                    <input
                      type="text"
                      dir="ltr"
                      maxLength={140}
                      value={notifTitleEn}
                      onChange={(e) => setNotifTitleEn(e.target.value)}
                      placeholder="English title (optional)"
                      className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/65 dark:border-white/12 text-xs text-[#1C1B1C] dark:text-[#E6E1E2]"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1 text-xs">
                    <span className="font-bold block text-[#1C1B1C] dark:text-[#E6E1E2]">
                      {lang === 'ar' ? 'نص الإشعار (عربي) *' : 'Body (Arabic) *'}
                    </span>
                    <textarea
                      rows={3}
                      required
                      maxLength={1000}
                      value={notifBodyAr}
                      onChange={(e) => setNotifBodyAr(e.target.value)}
                      placeholder={lang === 'ar' ? 'اكتب نص التنبيه الواضح للمستخدمين...' : 'Arabic message body...'}
                      className="w-full p-3 rounded-xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/65 dark:border-white/12 text-xs text-[#1C1B1C] dark:text-[#E6E1E2]"
                    />
                  </label>

                  <label className="space-y-1 text-xs">
                    <span className="font-bold block text-[#1C1B1C] dark:text-[#E6E1E2]">
                      {lang === 'ar' ? 'النص (إنجليزي)' : 'Body (English)'}
                    </span>
                    <textarea
                      rows={3}
                      dir="ltr"
                      maxLength={1000}
                      value={notifBodyEn}
                      onChange={(e) => setNotifBodyEn(e.target.value)}
                      placeholder="English message body..."
                      className="w-full p-3 rounded-xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/65 dark:border-white/12 text-xs text-[#1C1B1C] dark:text-[#E6E1E2]"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="space-y-1 text-xs">
                    <span className="font-bold block text-[#1C1B1C] dark:text-[#E6E1E2]">
                      {lang === 'ar' ? 'التصنيف' : 'Category'}
                    </span>
                    <select
                      value={notifCategory}
                      onChange={(e) => setNotifCategory(e.target.value as AppNotificationCategory)}
                      className="w-full min-h-[42px] px-3 rounded-xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/65 dark:border-white/12 text-xs font-semibold text-[#1C1B1C] dark:text-[#E6E1E2]"
                    >
                      <option value="announcement">{lang === 'ar' ? 'إعلان عام' : 'Announcement'}</option>
                      <option value="update">{lang === 'ar' ? 'تحديث ميزة' : 'Update'}</option>
                      <option value="reminder">{lang === 'ar' ? 'تذكير إيماني' : 'Reminder'}</option>
                      <option value="maintenance">{lang === 'ar' ? 'تنبيه تقني' : 'Maintenance'}</option>
                    </select>
                  </label>

                  <label className="space-y-1 text-xs">
                    <span className="font-bold block text-[#1C1B1C] dark:text-[#E6E1E2]">
                      {lang === 'ar' ? 'الانتقال عند الضغط (اختياري)' : 'Target Screen'}
                    </span>
                    <select
                      value={notifTargetRoute}
                      onChange={(e) => setNotifTargetRoute(e.target.value as AppNotificationTargetRoute)}
                      className="w-full min-h-[42px] px-3 rounded-xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/65 dark:border-white/12 text-xs font-semibold text-[#1C1B1C] dark:text-[#E6E1E2]"
                    >
                      <option value="">{lang === 'ar' ? 'بدون انتقال محدد' : 'None'}</option>
                      <option value="/">{lang === 'ar' ? 'الرئيسية' : 'Home'}</option>
                      <option value="/quran">{lang === 'ar' ? 'المصحف الشريف' : 'Mushaf'}</option>
                      <option value="/recitations">{lang === 'ar' ? 'التلاوات الصوتية' : 'Recitations'}</option>
                      <option value="/library">{lang === 'ar' ? 'الأذكار والمكتبة' : 'Library & Adhkar'}</option>
                      <option value="/prayer-times">{lang === 'ar' ? 'مواقيت الصلاة' : 'Prayer Times'}</option>
                      <option value="/profile">{lang === 'ar' ? 'الحساب الشخصي' : 'Profile'}</option>
                    </select>
                  </label>

                  <label className="space-y-1 text-xs">
                    <span className="font-bold block text-[#1C1B1C] dark:text-[#E6E1E2]">
                      {lang === 'ar' ? 'رابط خارجي (اختياري)' : 'External Link (HTTPS)'}
                    </span>
                    <input
                      type="url"
                      dir="ltr"
                      maxLength={500}
                      value={notifActionUrl}
                      onChange={(e) => setNotifActionUrl(e.target.value)}
                      placeholder="https://..."
                      className="w-full min-h-[42px] px-3 rounded-xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/65 dark:border-white/12 text-xs text-[#1C1B1C] dark:text-[#E6E1E2]"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="flex items-center justify-between gap-2 rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/55 dark:border-white/12 px-4 py-3 text-xs cursor-pointer">
                    <span className="font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                      {lang === 'ar' ? 'إرسال إشعار جوال/متصفح فوري' : 'Send Push Notification'}
                    </span>
                    <input
                      type="checkbox"
                      checked={notifSendPush}
                      onChange={(e) => setNotifSendPush(e.target.checked)}
                      className="w-4 h-4 accent-[#6C1530]"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-2 rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/55 dark:border-white/12 px-4 py-3 text-xs">
                    <span className="font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                      {lang === 'ar' ? 'الحالة' : 'Status'}
                    </span>
                    <select
                      value={notifStatus}
                      onChange={(e) => setNotifStatus(e.target.value as AppNotificationStatus)}
                      className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#141314] border border-[#DBC0C3]/60 dark:border-white/15 text-xs font-bold"
                    >
                      <option value="active">{lang === 'ar' ? 'نشط' : 'Active'}</option>
                      <option value="archived">{lang === 'ar' ? 'مؤرشف' : 'Archived'}</option>
                    </select>
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={notifSaving}
                  className="w-full min-h-[46px] px-6 rounded-xl bg-[#6C1530] hover:bg-[#8A2D46] dark:bg-[#FFB2BF] dark:text-[#620C29] text-white text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">send</span>
                  <span>
                    {notifSaving
                      ? lang === 'ar'
                        ? 'جاري الإرسال...'
                        : 'Sending...'
                      : notifEditingId
                      ? lang === 'ar'
                        ? 'حفظ تعديل الإشعار'
                        : 'Save Notification Changes'
                      : lang === 'ar'
                      ? 'إرسال الإشعار من تطبيق نور الآن'
                      : 'Broadcast Notification Now'}
                  </span>
                </button>
              </form>

              {/* Notifications History & Status */}
              <div className="lg:col-span-5 space-y-4">
                <div className="rounded-3xl bg-white/92 dark:bg-[#1C1B1C]/92 border border-[#DBC0C3]/55 dark:border-white/12 p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                      {lang === 'ar'
                        ? `سجل الإشعارات (${formatNumber(appNotifications.length, lang)})`
                        : `Broadcast History (${appNotifications.length})`}
                    </h3>
                  </div>

                  {appNotifications.length === 0 ? (
                    <p className="text-xs text-[#554245] dark:text-[#DBC0C3] py-6 text-center">
                      {lang === 'ar'
                        ? 'لم ترسل أي إشعارات بعد. اكتب إشعاراً من النموذج المجاور أو استخدم الصياغة بالذكاء الاصطناعي.'
                        : 'No broadcast notifications sent yet.'}
                    </p>
                  ) : (
                    <div className="space-y-3 max-h-[540px] overflow-y-auto pe-1">
                      {appNotifications.map((rec) => (
                        <div
                          key={rec.notificationId}
                          className={`rounded-2xl border p-3.5 space-y-2 ${
                            rec.status === 'active'
                              ? 'bg-[#F7F2F3] dark:bg-[#201F20] border-[#DBC0C3]/55 dark:border-white/12'
                              : 'bg-[#ECE7E8]/55 dark:bg-white/5 border-transparent opacity-75'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                              {lang === 'ar' ? rec.titleAr : rec.titleEn || rec.titleAr}
                            </p>
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 ${
                                rec.status === 'active'
                                  ? 'bg-[#AEEEEB] dark:bg-[#00504E] text-[#2E6E6C] dark:text-[#93D2CF]'
                                  : 'bg-[#ECE7E8] dark:bg-white/10 text-[#554245] dark:text-[#DBC0C3]'
                              }`}
                            >
                              {rec.status === 'active' ? (lang === 'ar' ? 'نشط' : 'Active') : (lang === 'ar' ? 'مؤرشف' : 'Archived')}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#554245] dark:text-[#DBC0C3] leading-relaxed line-clamp-3">
                            {lang === 'ar' ? rec.bodyAr : rec.bodyEn || rec.bodyAr}
                          </p>
                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            <button
                              type="button"
                              onClick={() => loadNotificationIntoForm(rec)}
                              className="min-h-[32px] px-3 rounded-lg bg-white dark:bg-[#141314] border border-[#DBC0C3]/60 dark:border-white/15 text-[11px] font-bold text-[#1C1B1C] dark:text-[#E6E1E2]"
                            >
                              {lang === 'ar' ? 'تعديل' : 'Edit'}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleToggleNotificationArchive(rec)}
                              className="min-h-[32px] px-3 rounded-lg bg-white dark:bg-[#141314] border border-[#DBC0C3]/60 dark:border-white/15 text-[11px] font-bold text-[#276866] dark:text-[#93D2CF]"
                            >
                              {rec.status === 'active'
                                ? lang === 'ar'
                                  ? 'أرشفة'
                                  : 'Archive'
                                : lang === 'ar'
                                ? 'إعادة نشر'
                                : 'Reactivate'}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteNotificationItem(rec.notificationId)}
                              aria-label="Delete notification"
                              className="min-h-[32px] px-2.5 rounded-lg bg-[#FFDAD6] dark:bg-[#93000A]/45 text-[#93000A] dark:text-[#FFB4AB] text-[11px] font-bold"
                            >
                              {lang === 'ar' ? 'حذف' : 'Delete'}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 1: ANALYTICS */}
        {activeTab === 'analytics' && (
          <div className="space-y-5">
            {/* Analytics Filter Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 px-4 py-3 shadow-sm">
              <div className="flex items-center gap-1 p-1 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/50 dark:border-white/10">
                {(['today', '7d', 'all'] as const).map((tf) => (
                  <button
                    key={tf}
                    type="button"
                    onClick={() => setTimeframeFilter(tf)}
                    className={`px-3.5 py-1.5 rounded-full text-[11px] font-bold transition-colors ${
                      timeframeFilter === tf
                        ? 'bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] shadow-xs'
                        : 'text-[#554245] dark:text-[#DBC0C3]'
                    }`}
                  >
                    {tf === 'today'
                      ? lang === 'ar'
                        ? 'اليوم'
                        : 'Today'
                      : tf === '7d'
                      ? lang === 'ar'
                        ? '٧ أيام'
                        : '7 Days'
                      : lang === 'ar'
                      ? 'الكل'
                      : 'All'}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={deviceFilter}
                  onChange={(e) => setDeviceFilter(e.target.value as DeviceFilter)}
                  className="min-h-[38px] px-3.5 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/60 dark:border-white/12 text-xs font-semibold text-[#1C1B1C] dark:text-[#E6E1E2] focus:outline-none"
                >
                  <option value="all">{lang === 'ar' ? 'كل الأجهزة' : 'All Devices'}</option>
                  <option value="mobile">{lang === 'ar' ? 'الجوال' : 'Mobile'}</option>
                  <option value="tablet">{lang === 'ar' ? 'الأجهزة اللوحية' : 'Tablet'}</option>
                  <option value="desktop">{lang === 'ar' ? 'الحاسوب' : 'Desktop'}</option>
                </select>

                <button
                  type="button"
                  onClick={exportCsv}
                  disabled={filteredVisits.length === 0}
                  className="min-h-[38px] px-4 rounded-full bg-[#276866] hover:bg-[#1e5351] dark:bg-[#93D2CF] dark:text-[#003736] text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">download</span>
                  <span>{lang === 'ar' ? 'تصدير CSV' : 'Export CSV'}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              {/* Weekly Visits Trend & Devices & Languages */}
              <div className="lg:col-span-5 rounded-3xl bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.12)] dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.55)] p-5 sm:p-6 flex flex-col justify-between gap-5">
                <div className="space-y-4">
                  <h2 className="text-base font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                    {lang === 'ar' ? 'الزيارات خلال آخر ٧ أيام' : '7-Day Visit Trend'}
                  </h2>
                  <div className="grid grid-cols-7 gap-2 items-end h-44 pt-2">
                    {dailySeries.map((day, idx) => {
                      const hPct = Math.max(12, Math.round((day.count / maxDailyCount) * 100));
                      const isPeakOrLatest = idx === dailySeries.length - 1 || (day.count > 0 && day.count === maxDailyCount);
                      return (
                        <div key={day.date} className="flex flex-col items-center justify-end gap-1.5 h-full">
                          <span className="text-[10px] font-bold tabular-nums text-[#554245] dark:text-[#DBC0C3]">
                            {formatNumber(day.count, lang)}
                          </span>
                          <div className="w-6 flex-1 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] p-0.5 flex items-end overflow-hidden border border-[#DBC0C3]/35 dark:border-white/10">
                            <div
                              className={`w-full rounded-full transition-all duration-300 ${
                                isPeakOrLatest
                                  ? 'bg-[#276866] dark:bg-[#93D2CF]'
                                  : 'bg-[#6C1530] dark:bg-[#FFB2BF]'
                              }`}
                              style={{ height: `${hPct}%` }}
                            />
                          </div>
                          <span className="w-8 h-7 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/50 dark:border-white/10 flex items-center justify-center text-[10px] font-bold text-[#554245] dark:text-[#DBC0C3]">
                            {day.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-4 border-t border-[#DBC0C3]/40 dark:border-white/10 space-y-3">
                  <h3 className="text-xs font-bold text-[#554245] dark:text-[#DBC0C3]">
                    {lang === 'ar' ? 'توزيع الأجهزة واللغات' : 'Devices & Languages'}
                  </h3>
                  <div className="grid grid-cols-3 gap-2.5 text-center">
                    <div className="rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/45 dark:border-white/10 p-3 space-y-1">
                      <span className="material-symbols-outlined text-[20px] text-[#6C1530] dark:text-[#FFB2BF]" aria-hidden="true">
                        smartphone
                      </span>
                      <p className="text-sm font-extrabold tabular-nums text-[#1C1B1C] dark:text-[#E6E1E2]">
                        {formatNumber(deviceStats.mobile, lang)}
                      </p>
                      <p className="text-[10px] font-semibold text-[#554245] dark:text-[#DBC0C3]">
                        {lang === 'ar' ? 'جوال' : 'Mobile'}
                      </p>
                    </div>
                    <div className="rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/45 dark:border-white/10 p-3 space-y-1">
                      <span className="material-symbols-outlined text-[20px] text-[#276866] dark:text-[#93D2CF]" aria-hidden="true">
                        tablet_mac
                      </span>
                      <p className="text-sm font-extrabold tabular-nums text-[#1C1B1C] dark:text-[#E6E1E2]">
                        {formatNumber(deviceStats.tablet, lang)}
                      </p>
                      <p className="text-[10px] font-semibold text-[#554245] dark:text-[#DBC0C3]">
                        {lang === 'ar' ? 'لوحي' : 'Tablet'}
                      </p>
                    </div>
                    <div className="rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/45 dark:border-white/10 p-3 space-y-1">
                      <span className="material-symbols-outlined text-[20px] text-[#6C1530] dark:text-[#FFB2BF]" aria-hidden="true">
                        desktop_windows
                      </span>
                      <p className="text-sm font-extrabold tabular-nums text-[#1C1B1C] dark:text-[#E6E1E2]">
                        {formatNumber(deviceStats.desktop, lang)}
                      </p>
                      <p className="text-[10px] font-semibold text-[#554245] dark:text-[#DBC0C3]">
                        {lang === 'ar' ? 'حاسوب' : 'Desktop'}
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div className="rounded-2xl bg-[#AEEEEB]/55 dark:bg-[#00504E]/55 px-3.5 py-2.5 flex items-center justify-between text-[#2E6E6C] dark:text-[#93D2CF]">
                      <span className="font-bold">{lang === 'ar' ? 'العربية' : 'Arabic'}</span>
                      <span className="font-extrabold tabular-nums">{formatNumber(languageStats.ar, lang)}</span>
                    </div>
                    <div className="rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/45 dark:border-white/10 px-3.5 py-2.5 flex items-center justify-between text-[#1C1B1C] dark:text-[#E6E1E2]">
                      <span className="font-semibold text-[#554245] dark:text-[#DBC0C3]">{lang === 'ar' ? 'الإنجليزية' : 'English'}</span>
                      <span className="font-extrabold tabular-nums">{formatNumber(languageStats.en, lang)}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Countries Table */}
              <div className="lg:col-span-7 rounded-3xl bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.12)] dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.55)] p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-base font-bold text-[#1C1B1C] dark:text-[#E6E1E2] flex items-center gap-2">
                    <span className="material-symbols-outlined text-[20px] text-[#6C1530] dark:text-[#FFB2BF]" aria-hidden="true">
                      language
                    </span>
                    <span>{lang === 'ar' ? 'الزيارات حسب الدول والمدن' : 'Visits by Country'}</span>
                  </h2>
                  <input
                    type="text"
                    value={countrySearch}
                    onChange={(e) => setCountrySearch(e.target.value)}
                    placeholder={lang === 'ar' ? 'تصفية دولة أو مدينة...' : 'Filter country or city...'}
                    className="min-h-[38px] px-4 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/65 dark:border-white/12 text-xs text-[#1C1B1C] dark:text-[#E6E1E2] placeholder:text-[#554245]/60 focus:outline-none focus:ring-2 focus:ring-[#6C1530]/20"
                  />
                </div>

                {countryStats.length === 0 ? (
                  <p className="text-xs text-[#554245] dark:text-[#DBC0C3] py-10 text-center">
                    {lang === 'ar' ? 'لا توجد زيارات مسجلة مطابقة بعد.' : 'No recorded visits yet.'}
                  </p>
                ) : (
                  <div className="space-y-2.5 max-h-80 overflow-y-auto pe-1">
                    {countryStats.map((item) => {
                      const pct = Math.max(4, Math.round((item.count / Math.max(1, filteredVisits.length)) * 100));
                      const cityList = Array.from(item.cities).slice(0, 3).join(' · ');
                      return (
                        <div
                          key={`${item.code}_${item.country}`}
                          className="rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/45 dark:border-white/10 p-3.5 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <CountryFlag code={item.code} country={item.country} />
                              <span className="font-bold text-[#1C1B1C] dark:text-[#E6E1E2] truncate">{item.country}</span>
                              {cityList && (
                                <span className="text-[11px] text-[#554245] dark:text-[#DBC0C3] truncate">
                                  · {cityList}
                                </span>
                              )}
                            </div>
                            <span className="font-bold text-[#6C1530] dark:text-[#FFB2BF] tabular-nums shrink-0">
                              {formatNumber(item.count, lang)} ({pct}%)
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-[#ECE7E8] dark:bg-white/10 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-[#6C1530] to-[#276866] dark:from-[#FFB2BF] dark:to-[#93D2CF]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Recent Visits Log */}
            {filteredVisits.length > 0 && (
              <div className="rounded-3xl bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.12)] dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.55)] p-5 sm:p-6 space-y-3">
                <h2 className="text-sm font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                  {lang === 'ar' ? 'أحدث الزيارات المسجلة' : 'Recent Visits'}
                </h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-start">
                    <thead>
                      <tr className="border-b border-[#DBC0C3]/50 dark:border-white/10 text-[#554245] dark:text-[#DBC0C3]">
                        <th className="py-2.5 px-2 text-start">{lang === 'ar' ? 'الدولة' : 'Country'}</th>
                        <th className="py-2.5 px-2 text-start">{lang === 'ar' ? 'المدينة' : 'City'}</th>
                        <th className="py-2.5 px-2 text-start">{lang === 'ar' ? 'الجهاز' : 'Device'}</th>
                        <th className="py-2.5 px-2 text-start">{lang === 'ar' ? 'اللغة' : 'Lang'}</th>
                        <th className="py-2.5 px-2 text-start">{lang === 'ar' ? 'الوقت' : 'Time'}</th>
                        <th className="py-2.5 px-2 text-end">{lang === 'ar' ? 'إجراء' : 'Action'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#DBC0C3]/30 dark:divide-white/8">
                      {filteredVisits.slice(0, 30).map((v) => (
                        <tr key={v.visitId} className="hover:bg-[#F7F2F3]/70 dark:hover:bg-white/5 transition-colors">
                          <td className="py-2.5 px-2 font-semibold">
                            <div className="flex items-center gap-2">
                              <CountryFlag code={v.countryCode} country={v.country} />
                              <span>{v.country}</span>
                            </div>
                          </td>
                          <td className="py-2.5 px-2 text-[#554245] dark:text-[#DBC0C3]">{v.city || '—'}</td>
                          <td className="py-2.5 px-2">{v.deviceType}</td>
                          <td className="py-2.5 px-2 uppercase">
                            <span className="px-2 py-0.5 rounded-full bg-[#F8DCDF] dark:bg-[#8A2D46]/45 text-[#6C1530] dark:text-[#FFA8B9] text-[10px] font-bold">
                              {v.language}
                            </span>
                          </td>
                          <td className="py-2.5 px-2 tabular-nums text-[#554245] dark:text-[#DBC0C3]">
                            {new Date(v.createdAt).toLocaleString(lang === 'ar' ? 'ar-SA' : 'en-US')}
                          </td>
                          <td className="py-2.5 px-2 text-end">
                            <button
                              type="button"
                              disabled={deletingVisitId === v.visitId}
                              onClick={() => void handleDeleteVisit(v.visitId)}
                              aria-label="Delete visit"
                              className="w-8 h-8 rounded-full inline-flex items-center justify-center bg-[#FFDAD6] dark:bg-[#93000A]/45 text-[#93000A] dark:text-[#FFB4AB] hover:opacity-90 disabled:opacity-40"
                            >
                              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">delete</span>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: REGISTERED USERS DIRECTORY */}
        {activeTab === 'users' && (
          <div className="rounded-3xl bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.12)] dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.55)] p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 rounded-xl bg-[#AEEEEB] dark:bg-[#00504E] text-[#2E6E6C] dark:text-[#93D2CF] inline-flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">group</span>
                </span>
                <div className="min-w-0">
                  <h2 className="text-base font-bold text-[#1C1B1C] dark:text-[#E6E1E2] truncate">
                    {lang === 'ar' ? 'دليل المستخدمين المسجلين' : 'Registered Users Directory'}
                  </h2>
                  <p className="text-xs text-[#554245] dark:text-[#DBC0C3]">
                    {isRootAdmin
                      ? lang === 'ar'
                        ? 'متابعة تقدم الختمة وأيام المواظبة لجميع الحسابات الموثقة.'
                        : 'View Khatma progress and streak days for registered accounts.'
                      : lang === 'ar'
                      ? 'عرض قائمة المستخدمين متاح للمشرف الرئيسي فقط لحماية الخصوصية.'
                      : 'Full user list is restricted to the root administrator.'}
                  </p>
                </div>
              </div>
              <div className="relative min-w-[240px]">
                <span className="material-symbols-outlined text-[18px] text-[#554245] dark:text-[#DBC0C3] absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" aria-hidden="true">
                  search
                </span>
                <input
                  type="text"
                  value={usersSearch}
                  onChange={(e) => setUsersSearch(e.target.value)}
                  placeholder={lang === 'ar' ? 'ابحث بالاسم أو البريد...' : 'Search name or email...'}
                  className="w-full min-h-[40px] ps-10 pe-4 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/65 dark:border-white/15 text-xs text-[#1C1B1C] dark:text-[#E6E1E2] focus:outline-none focus:border-[#276866] dark:focus:border-[#93D2CF]"
                />
              </div>
            </div>

            {filteredUsers.length === 0 ? (
              <p className="text-xs text-[#554245] dark:text-[#DBC0C3] py-10 text-center">
                {loadingUsers
                  ? lang === 'ar'
                    ? 'جاري تحميل قائمة المستخدمين...'
                    : 'Loading users...'
                  : lang === 'ar'
                  ? 'لا توجد حسابات مطابقة للعرض حالياً.'
                  : 'No matching registered accounts found.'}
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {filteredUsers.map((u) => {
                  const alreadyAdmin =
                    (u.email || '').trim().toLowerCase() === ROOT_ADMIN_EMAIL.toLowerCase() ||
                    adminRoles.some((a) => a.uid === u.uid);
                  return (
                    <div
                      key={u.uid}
                      className="p-4 rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/55 dark:border-white/12 flex flex-col gap-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-[#1C1B1C] dark:text-[#E6E1E2] truncate">
                            {u.displayName}
                          </h3>
                          <span className="font-mono text-xs text-[#554245] dark:text-[#DBC0C3] break-all" dir="ltr">
                            {u.email || u.uid}
                          </span>
                        </div>

                        {isRootAdmin && (
                          alreadyAdmin ? (
                            <span className="px-3 py-1 rounded-full bg-[#F8DCDF] dark:bg-[#8A2D46]/45 text-xs font-bold text-[#6C1530] dark:text-[#FFA8B9] shrink-0">
                              {lang === 'ar' ? 'مشرف ✓' : 'Admin ✓'}
                            </span>
                          ) : (
                            u.email && (
                              <button
                                type="button"
                                onClick={() => {
                                  setNewAdminUid(u.uid);
                                  setNewAdminEmail(u.email || '');
                                  setActiveTab('admins');
                                }}
                                className="px-3.5 py-1.5 rounded-full bg-[#AEEEEB] hover:bg-[#93e2de] dark:bg-[#00504E] dark:hover:bg-[#006966] text-[#2E6E6C] dark:text-[#93D2CF] text-xs font-bold shrink-0 transition-colors"
                              >
                                {lang === 'ar' ? 'ترقية لمشرف' : 'Make Admin'}
                              </button>
                            )
                          )
                        )}
                      </div>

                      <div className="grid grid-cols-3 gap-1.5 text-center pt-1">
                        <div className="p-2 rounded-xl bg-white dark:bg-[#141314]">
                          <span className="block text-[11px] text-[#554245] dark:text-[#DBC0C3]">
                            {lang === 'ar' ? 'المواظبة' : 'Streak'}
                          </span>
                          <span className="font-mono text-xs font-bold tabular-nums text-[#1C1B1C] dark:text-[#E6E1E2]">
                            {formatNumber(u.streakDays, lang)} {lang === 'ar' ? 'يوم' : 'd'}
                          </span>
                        </div>
                        <div className="p-2 rounded-xl bg-white dark:bg-[#141314]">
                          <span className="block text-[11px] text-[#554245] dark:text-[#DBC0C3]">
                            {lang === 'ar' ? 'الختمة' : 'Khatma'}
                          </span>
                          <span className="font-mono text-xs font-bold tabular-nums text-[#6C1530] dark:text-[#FFB2BF]">
                            {formatNumber(u.khatmaCurrentPage, lang)} / {formatNumber(604, lang)}
                          </span>
                        </div>
                        <div className="p-2 rounded-xl bg-white dark:bg-[#141314]">
                          <span className="block text-[11px] text-[#554245] dark:text-[#DBC0C3]">
                            {lang === 'ar' ? 'آخر صفحة' : 'Last Page'}
                          </span>
                          <span
                            className={`font-mono text-xs font-bold tabular-nums ${
                              u.lastReadPage > 1
                                ? 'text-[#276866] dark:text-[#93D2CF]'
                                : 'text-[#1C1B1C] dark:text-[#E6E1E2]'
                            }`}
                          >
                            {formatNumber(u.lastReadPage, lang)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB: RECITER PORTRAITS MANAGER */}
        {activeTab === 'reciters' && (
          <div className="rounded-3xl bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.12)] dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.55)] p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 rounded-xl bg-[#F8DCDF] dark:bg-[#8A2D46]/45 text-[#6C1530] dark:text-[#FFA8B9] inline-flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">photo_library</span>
                </span>
                <div className="min-w-0">
                  <h2 className="text-base font-bold text-[#1C1B1C] dark:text-[#E6E1E2] truncate">
                    {lang === 'ar' ? 'إدارة صور القراء' : 'Manage Reciter Portraits'}
                  </h2>
                  <p className="text-xs text-[#554245] dark:text-[#DBC0C3]">
                    {lang === 'ar'
                      ? `ارفع صورة من جهازك أو أضف رابط HTTPS لكل قارئ لتظهر فوراً لجميع المستخدمين (${formatNumber(customPortraitsCount, lang)} مخصصة من ${formatNumber(recitersList.length, lang)})`
                      : `Upload or link a custom photo for any reciter (${customPortraitsCount} custom of ${recitersList.length})`}
                  </p>
                </div>
              </div>

                <div className="flex flex-wrap items-center gap-2">
                {autoSearchingBatch ? (
                  <button
                    type="button"
                    onClick={handleStopBatchAutoSearch}
                    className="min-h-[38px] px-4 rounded-full bg-[#FFDAD6] dark:bg-[#93000A]/55 text-[#93000A] dark:text-[#FFB4AB] text-xs font-bold inline-flex items-center gap-1.5 hover:brightness-95 transition-all"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">stop_circle</span>
                    <span>{lang === 'ar' ? 'إيقاف البحث' : 'Stop Search'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={loadingReciters || recitersList.length === 0 || savingAutoBatch}
                    onClick={() => void handleStartBatchAutoSearch()}
                    className="min-h-[38px] px-4 rounded-full bg-[#6C1530] hover:bg-[#8A2D46] dark:bg-[#FFB2BF] dark:text-[#620C29] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm disabled:opacity-55 transition-colors"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">travel_explore</span>
                    <span>
                      {lang === 'ar'
                        ? 'بحث تلقائي شامل عن الصور المفقودة'
                        : 'Auto-Search Missing Photos'}
                    </span>
                  </button>
                )}

                <div className="relative min-w-[200px]">
                  <span className="material-symbols-outlined text-[18px] text-[#554245] dark:text-[#DBC0C3] absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" aria-hidden="true">
                    search
                  </span>
                  <input
                    type="text"
                    value={reciterSearch}
                    onChange={(e) => {
                      setReciterSearch(e.target.value);
                      setRecitersVisibleCount(30);
                    }}
                    placeholder={lang === 'ar' ? 'ابحث باسم القارئ أو رقمه...' : 'Search reciter name or ID...'}
                    className="w-full min-h-[38px] ps-10 pe-4 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/65 dark:border-white/15 text-xs text-[#1C1B1C] dark:text-[#E6E1E2] focus:outline-none focus:border-[#276866] dark:focus:border-[#93D2CF]"
                  />
                </div>

                <div className="flex p-1 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/55 dark:border-white/12">
                  {(
                    [
                      { id: 'all', ar: 'الكل', en: 'All' },
                      { id: 'custom', ar: 'بصورة مخصصة', en: 'Custom' },
                      { id: 'default', ar: 'بدون صورة', en: 'Default' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => {
                        setReciterPhotoFilter(f.id);
                        setRecitersVisibleCount(30);
                      }}
                      className={`px-3 py-1 rounded-full text-xs font-bold transition-colors ${
                        reciterPhotoFilter === f.id
                          ? 'bg-[#276866] dark:bg-[#93D2CF] text-white dark:text-[#003736]'
                          : 'text-[#554245] dark:text-[#DBC0C3] hover:text-[#1C1B1C] dark:hover:text-white'
                      }`}
                    >
                      {lang === 'ar' ? f.ar : f.en}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {autoSearchingBatch && autoSearchProgress && (
              <div className="rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/55 dark:border-white/12 p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                  <span>
                    {autoSearchProgress.phase === 'batch'
                      ? lang === 'ar'
                        ? 'المرحلة ١: المطابقة السريعة في الموسوعة...'
                        : 'Phase 1: Fast encyclopedia batch lookup...'
                      : autoSearchProgress.phase === 'cloudflare'
                      ? lang === 'ar'
                        ? 'المرحلة ٢: البحث عبر Cloudflare Workers AI ودليل السبيل عن القراء المتبقين...'
                        : 'Phase 2: Cloudflare Workers AI & Assabile directory for remaining reciters...'
                      : autoSearchProgress.phase === 'google'
                      ? lang === 'ar'
                        ? 'المرحلة ٢: البحث عبر جوجل ودليل السبيل عن القراء المتبقين...'
                        : 'Phase 2: Google Search & Assabile directory for remaining reciters...'
                      : lang === 'ar'
                      ? 'المرحلة ٢: البحث في دليل السبيل وويكيبيديا وويكي بيانات...'
                      : 'Phase 2: Searching Assabile directory, Wikipedia & Wikidata...'}
                  </span>
                  <span className="tabular-nums text-[#276866] dark:text-[#93D2CF]">
                    {lang === 'ar'
                      ? `فُحص ${formatNumber(autoSearchProgress.processed, lang)} / ${formatNumber(autoSearchProgress.total, lang)} · وُجدت ${formatNumber(autoSearchProgress.foundCount, lang)} صورة`
                      : `${autoSearchProgress.processed}/${autoSearchProgress.total} · ${autoSearchProgress.foundCount} found`}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[#E6E1E2] dark:bg-[#141314] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#276866] dark:bg-[#93D2CF] transition-all duration-300"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round((autoSearchProgress.processed / Math.max(1, autoSearchProgress.total)) * 100)
                      )}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {googleSearchWarning && (
              <div className="rounded-2xl px-4 py-2.5 text-xs font-semibold border bg-[#F7F2F3] dark:bg-[#201F20] border-[#276866]/35 dark:border-[#93D2CF]/30 text-[#1C1B1C] dark:text-[#E6E1E2]">
                {googleSearchWarning}
              </div>
            )}

            {autoBatchMatches.length > 0 && (
              <div className="rounded-2xl bg-[#AEEEEB]/25 dark:bg-[#00504E]/22 border border-[#276866]/45 dark:border-[#93D2CF]/40 p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                      {lang === 'ar'
                        ? `نتائج البحث التلقائي للمراجعة (${formatNumber(autoBatchMatches.length, lang)} قارئ)`
                        : `Auto-Search Review (${autoBatchMatches.length} matches)`}
                    </h3>
                    <p className="text-[11px] text-[#554245] dark:text-[#DBC0C3]">
                      {lang === 'ar'
                        ? 'راجع الصور المقترحة وألغِ تحديد أي صورة لا تناسبك، ثم اضغط اعتماد وحفظ المحدد دفعة واحدة.'
                        : 'Review suggestions, uncheck any unwanted match, and save all checked portraits in one batch.'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={savingAutoBatch}
                      onClick={() => {
                        const allChecked = autoBatchMatches.every((m) => selectedAutoMatchIds[m.reciterId]);
                        const next: Record<number, boolean> = {};
                        autoBatchMatches.forEach((m) => {
                          next[m.reciterId] = !allChecked;
                        });
                        setSelectedAutoMatchIds(next);
                      }}
                      className="min-h-[36px] px-3.5 rounded-full bg-white dark:bg-[#141314] border border-[#DBC0C3]/65 dark:border-white/15 text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2]"
                    >
                      {autoBatchMatches.every((m) => selectedAutoMatchIds[m.reciterId])
                        ? lang === 'ar'
                          ? 'إلغاء تحديد الكل'
                          : 'Uncheck All'
                        : lang === 'ar'
                        ? 'تحديد الكل'
                        : 'Select All'}
                    </button>

                    <button
                      type="button"
                      disabled={
                        savingAutoBatch ||
                        autoBatchMatches.filter((m) => selectedAutoMatchIds[m.reciterId]).length === 0
                      }
                      onClick={() => void handleSaveSelectedAutoMatches()}
                      className="min-h-[38px] px-4 rounded-full bg-[#276866] hover:bg-[#1e5351] dark:bg-[#93D2CF] dark:text-[#003736] text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-55"
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">done_all</span>
                      <span>
                        {savingAutoBatch && batchSaveProgress
                          ? lang === 'ar'
                            ? `جاري الحفظ (${formatNumber(batchSaveProgress.saved, lang)}/${formatNumber(batchSaveProgress.total, lang)})...`
                            : `Saving (${batchSaveProgress.saved}/${batchSaveProgress.total})...`
                          : lang === 'ar'
                          ? `اعتماد وحفظ المحدد (${formatNumber(
                              autoBatchMatches.filter((m) => selectedAutoMatchIds[m.reciterId]).length,
                              lang
                            )})`
                          : `Save Selected (${
                              autoBatchMatches.filter((m) => selectedAutoMatchIds[m.reciterId]).length
                            })`}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={savingAutoBatch}
                      onClick={() => setAutoBatchMatches([])}
                      className="min-h-[36px] px-3 rounded-full text-xs font-bold text-[#93000A] dark:text-[#FFB4AB] hover:bg-[#FFDAD6]/50"
                    >
                      {lang === 'ar' ? 'إغلاق' : 'Dismiss'}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {autoBatchMatches.map((match) => {
                    const checked = Boolean(selectedAutoMatchIds[match.reciterId]);
                    const activeCandidate =
                      match.candidates.find((c) => c.url === match.selectedUrl) || match.candidates[0];
                    return (
                      <div
                        key={match.reciterId}
                        className={`rounded-2xl border p-3.5 space-y-2.5 transition-colors ${
                          checked
                            ? 'bg-white dark:bg-[#141314] border-[#276866]/55 dark:border-[#93D2CF]/50'
                            : 'bg-[#F7F2F3]/75 dark:bg-[#201F20]/55 border-[#DBC0C3]/40 dark:border-white/10 opacity-65'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={savingAutoBatch}
                            onChange={(e) =>
                              setSelectedAutoMatchIds((prev) => ({
                                ...prev,
                                [match.reciterId]: e.target.checked,
                              }))
                            }
                            className="mt-1.5 w-4 h-4 accent-[#276866] shrink-0"
                          />
                          <img
                            src={match.selectedUrl}
                            alt={match.reciterName}
                            referrerPolicy="no-referrer"
                            className="w-14 h-14 rounded-full object-cover object-top border border-[#276866]/35 shrink-0 bg-[#F1EDEE]"
                          />
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex items-center justify-between gap-1.5">
                              <p className="text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2] truncate">
                                {match.reciterName}
                              </p>
                              <span className="text-[10px] font-bold text-[#6C1530] dark:text-[#FFB2BF] shrink-0">
                                {formatCandidateSourceLabel(activeCandidate?.source, lang)}
                              </span>
                            </div>
                            <p className="text-[11px] font-medium text-[#276866] dark:text-[#93D2CF] truncate">
                              {activeCandidate?.title}
                            </p>
                            {activeCandidate?.description && (
                              <p className="text-[10px] text-[#554245] dark:text-[#DBC0C3] line-clamp-2">
                                {activeCandidate.description}
                              </p>
                            )}
                          </div>
                        </div>

                        {match.candidates.length > 1 && (
                          <div className="flex items-center gap-1.5 pt-1 border-t border-[#DBC0C3]/35 dark:border-white/8 overflow-x-auto">
                            <span className="text-[10px] font-bold text-[#554245] dark:text-[#DBC0C3] shrink-0">
                              {lang === 'ar' ? 'خيارات:' : 'Alt:'}
                            </span>
                            {match.candidates.map((cand) => (
                              <button
                                key={cand.url}
                                type="button"
                                onClick={() =>
                                  setAutoBatchMatches((prev) =>
                                    prev.map((m) =>
                                      m.reciterId === match.reciterId ? { ...m, selectedUrl: cand.url } : m
                                    )
                                  )
                                }
                                title={cand.title}
                                className={`w-8 h-8 rounded-full overflow-hidden border-2 shrink-0 transition-transform ${
                                  match.selectedUrl === cand.url
                                    ? 'border-[#276866] dark:border-[#93D2CF] scale-105'
                                    : 'border-transparent opacity-70 hover:opacity-100'
                                }`}
                              >
                                <img
                                  src={cand.url}
                                  alt={cand.title}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover object-top"
                                />
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {reciterNotice && (
              <div
                className={`rounded-2xl px-4 py-3 text-xs font-semibold border ${
                  reciterNotice.type === 'ok'
                    ? 'bg-[#AEEEEB]/55 dark:bg-[#00504E]/45 border-[#276866]/35 dark:border-[#93D2CF]/35 text-[#2E6E6C] dark:text-[#93D2CF]'
                    : 'bg-[#FFDAD6]/80 dark:bg-[#93000A]/35 border-[#BA1A1A]/35 text-[#93000A] dark:text-[#FFB4AB]'
                }`}
              >
                {reciterNotice.text}
              </div>
            )}

            {loadingReciters && recitersList.length === 0 ? (
              <p className="text-xs text-[#554245] dark:text-[#DBC0C3] py-10 text-center">
                {lang === 'ar' ? 'جاري تحميل قائمة القراء...' : 'Loading reciters...'}
              </p>
            ) : filteredAdminReciters.length === 0 ? (
              <p className="text-xs text-[#554245] dark:text-[#DBC0C3] py-10 text-center">
                {lang === 'ar' ? 'لا يوجد قراء مطابقون.' : 'No matching reciters.'}
              </p>
            ) : (
              <>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 items-stretch">
                  {filteredAdminReciters.slice(0, recitersVisibleCount).map((reciter) => {
                    const hasCustom = Boolean(customPortraits[reciter.id]);
                    const isBusy = savingReciterId === reciter.id;
                    const isUrlOpen = openUrlEditorId === reciter.id;
                    const isSingleAutoOpen = singleAutoPanelId === reciter.id;
                    const isSingleSearching = loadingSingleAutoId === reciter.id;
                    const singleCandidates = singleAutoCandidates[reciter.id] || [];

                    return (
                      <div
                        key={reciter.id}
                        className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 transition-colors ${
                          hasCustom
                            ? 'bg-[#AEEEEB]/30 dark:bg-[#00504E]/30 border-[#276866]/55 dark:border-[#93D2CF]/50'
                            : 'bg-[#F7F2F3] dark:bg-[#201F20] border-[#DBC0C3]/55 dark:border-white/12'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <ReciterAvatar name={reciter.name} reciterId={reciter.id} size="lg" active={hasCustom} />
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <p className="text-sm font-bold text-[#1C1B1C] dark:text-[#E6E1E2] truncate">{reciter.name}</p>
                            <p className="text-[11px] text-[#554245] dark:text-[#DBC0C3] tabular-nums">
                              ID: {formatNumber(reciter.id, lang)} ·{' '}
                              <span
                                className={
                                  hasCustom
                                    ? 'font-bold text-[#2E6E6C] dark:text-[#93D2CF]'
                                    : ''
                                }
                              >
                                {hasCustom
                                  ? lang === 'ar'
                                    ? 'صورة مخصصة ✓'
                                    : 'Custom ✓'
                                  : lang === 'ar'
                                  ? 'صورة افتراضية'
                                  : 'Default'}
                              </span>
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              if (isSingleAutoOpen) {
                                setSingleAutoPanelId(null);
                              } else {
                                void handleSingleReciterAutoSearch(reciter);
                              }
                            }}
                            className={`min-h-[36px] px-3 rounded-full text-xs font-bold inline-flex items-center gap-1 transition-colors shrink-0 ${
                              isSingleAutoOpen
                                ? 'bg-[#6C1530] text-white dark:bg-[#FFB2BF] dark:text-[#620C29]'
                                : 'bg-[#F8DCDF] dark:bg-[#8A2D46]/45 text-[#6C1530] dark:text-[#FFA8B9] hover:brightness-95'
                            }`}
                          >
                            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">travel_explore</span>
                            <span>{lang === 'ar' ? 'بحث شامل' : 'Search'}</span>
                          </button>

                          <label
                            className={`flex-1 min-h-[36px] px-3 rounded-full bg-[#276866] hover:bg-[#1e5351] dark:bg-[#93D2CF] dark:text-[#003736] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                              isBusy ? 'opacity-60 pointer-events-none' : ''
                            }`}
                          >
                            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">upload</span>
                            <span>
                              {isBusy
                                ? lang === 'ar'
                                  ? 'جاري الحفظ...'
                                  : 'Saving...'
                                : lang === 'ar'
                                ? 'رفع'
                                : 'Upload'}
                            </span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              onChange={(e) => void handleUploadReciterPhoto(reciter, e)}
                              className="sr-only"
                            />
                          </label>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setSingleAutoPanelId(null);
                              setOpenUrlEditorId(isUrlOpen ? null : reciter.id);
                              setReciterUrlDrafts((prev) => ({
                                ...prev,
                                [reciter.id]:
                                  prev[reciter.id] ??
                                  (customPortraits[reciter.id]?.startsWith('https://')
                                    ? customPortraits[reciter.id]
                                    : ''),
                              }));
                            }}
                            className="min-h-[36px] px-3 rounded-full bg-white dark:bg-[#141314] border border-[#DBC0C3]/65 dark:border-white/15 text-xs font-semibold text-[#1C1B1C] dark:text-[#E6E1E2] hover:border-[#6C1530]/45 shrink-0"
                          >
                            {lang === 'ar' ? 'رابط' : 'URL'}
                          </button>

                          {hasCustom && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleDeleteReciterPhoto(reciter)}
                              aria-label={lang === 'ar' ? 'حذف الصورة المخصصة' : 'Remove custom photo'}
                              className="w-8 h-8 rounded-full bg-[#FFDAD6] dark:bg-[#93000A]/45 text-[#93000A] dark:text-[#FFB4AB] inline-flex items-center justify-center hover:opacity-90 shrink-0"
                            >
                              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">delete</span>
                            </button>
                          )}
                        </div>

                        {isSingleAutoOpen && (
                          <div className="rounded-xl bg-white dark:bg-[#141314] border border-[#DBC0C3]/55 dark:border-white/12 p-3 space-y-2.5">
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                value={singleAutoQueryDrafts[reciter.id] ?? reciter.name}
                                onChange={(e) =>
                                  setSingleAutoQueryDrafts((prev) => ({
                                    ...prev,
                                    [reciter.id]: e.target.value,
                                  }))
                                }
                                placeholder={lang === 'ar' ? 'عدّل الاسم للبحث...' : 'Refine name...'}
                                className="flex-1 min-w-0 min-h-[34px] px-3 rounded-lg bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/50 dark:border-white/10 text-xs text-[#1C1B1C] dark:text-[#E6E1E2]"
                              />
                              <button
                                type="button"
                                disabled={isSingleSearching}
                                onClick={() =>
                                  void handleSingleReciterAutoSearch(
                                    reciter,
                                    singleAutoQueryDrafts[reciter.id] ?? reciter.name
                                  )
                                }
                                className="min-h-[34px] px-3 rounded-lg bg-[#6C1530] text-white dark:bg-[#FFB2BF] dark:text-[#620C29] text-[11px] font-bold shrink-0"
                              >
                                {isSingleSearching ? '...' : lang === 'ar' ? 'بحث' : 'Go'}
                              </button>
                            </div>

                            {isSingleSearching ? (
                              <p className="text-[11px] text-[#554245] dark:text-[#DBC0C3] py-2 text-center">
                                {lang === 'ar'
                                  ? 'جاري البحث عبر دليل السبيل والويب والموسوعة...'
                                  : 'Searching Assabile, web & encyclopedias...'}
                              </p>
                            ) : singleCandidates.length === 0 ? (
                              <p className="text-[11px] text-[#554245] dark:text-[#DBC0C3] py-2 text-center">
                                {lang === 'ar'
                                  ? 'لم تُوجد صورة مطابقة. جرّب كتابة الاسم بشكل أقصر أو بالإنجليزية أعلاه ثم اضغط بحث.'
                                  : 'No matches. Try a shorter or Arabic name above and click Go.'}
                              </p>
                            ) : (
                              <div className="grid grid-cols-3 gap-2">
                                {singleCandidates.map((cand) => (
                                  <button
                                    key={cand.url}
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => void handleApplyCandidateUrl(reciter.id, reciter.name, cand.url)}
                                    title={`${cand.title} (${formatCandidateSourceLabel(cand.source, lang)})${cand.description ? ` — ${cand.description}` : ''}`}
                                    className="group p-1.5 rounded-xl border border-[#DBC0C3]/45 dark:border-white/10 hover:border-[#276866] dark:hover:border-[#93D2CF] bg-[#FDF8F9] dark:bg-[#201F20] flex flex-col items-center gap-1 transition-all"
                                  >
                                    <img
                                      src={cand.url}
                                      alt={cand.title}
                                      referrerPolicy="no-referrer"
                                      className="w-12 h-12 rounded-full object-cover object-top group-hover:scale-105 transition-transform"
                                    />
                                    <span className="text-[10px] font-bold text-[#1C1B1C] dark:text-[#E6E1E2] truncate w-full text-center">
                                      {cand.title}
                                    </span>
                                    <span className="text-[9px] font-semibold text-[#276866] dark:text-[#93D2CF]">
                                      {formatCandidateSourceLabel(cand.source, lang)}
                                    </span>
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        )}

                        {isUrlOpen && (
                          <div className="flex items-center gap-1.5 pt-1">
                            <input
                              type="url"
                              value={reciterUrlDrafts[reciter.id] || ''}
                              onChange={(e) =>
                                setReciterUrlDrafts((prev) => ({
                                  ...prev,
                                  [reciter.id]: e.target.value,
                                }))
                              }
                              placeholder="https://..."
                              className="flex-1 min-w-0 min-h-[36px] px-3 rounded-full bg-white dark:bg-[#141314] border border-[#DBC0C3]/65 dark:border-white/15 text-xs text-[#1C1B1C] dark:text-[#E6E1E2]"
                            />
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleSaveReciterUrl(reciter)}
                              className="min-h-[36px] px-3.5 rounded-full bg-[#276866] hover:bg-[#1e5351] dark:bg-[#93D2CF] dark:text-[#003736] text-white text-xs font-bold shrink-0"
                            >
                              {lang === 'ar' ? 'حفظ' : 'Save'}
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {filteredAdminReciters.length > recitersVisibleCount && (
                  <div className="pt-2 flex justify-center">
                    <button
                      type="button"
                      onClick={() => setRecitersVisibleCount((c) => c + 30)}
                      className="min-h-[40px] px-6 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/65 dark:border-white/15 text-xs font-bold text-[#6C1530] dark:text-[#FFB2BF] hover:bg-[#F8DCDF]/40"
                    >
                      {lang === 'ar'
                        ? `عرض المزيد (${formatNumber(filteredAdminReciters.length - recitersVisibleCount, lang)})`
                        : `Show More (${filteredAdminReciters.length - recitersVisibleCount})`}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* TAB 3: BACKGROUND APPEARANCE */}
        {activeTab === 'appearance' && (
          <div className="space-y-4">
            {appearanceNotice && (
              <div
                className={`rounded-2xl px-4 py-3 text-xs font-semibold border ${
                  appearanceNotice.type === 'ok'
                    ? 'bg-[#AEEEEB]/55 dark:bg-[#00504E]/45 border-[#276866]/35 dark:border-[#93D2CF]/35 text-[#2E6E6C] dark:text-[#93D2CF]'
                    : 'bg-[#FFDAD6]/80 dark:bg-[#93000A]/35 border-[#BA1A1A]/35 text-[#93000A] dark:text-[#FFB4AB]'
                }`}
              >
                {appearanceNotice.text}
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
              {/* Left Card: Presets & Upload */}
              <div className="rounded-3xl bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.12)] dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.55)] p-5 sm:p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-10 h-10 rounded-xl bg-[#F8DCDF] dark:bg-[#8A2D46]/45 text-[#6C1530] dark:text-[#FFA8B9] inline-flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-[20px]" aria-hidden="true">wallpaper</span>
                    </span>
                    <div className="min-w-0">
                      <h2 className="text-base font-bold text-[#1C1B1C] dark:text-[#E6E1E2] truncate">
                        {lang === 'ar' ? 'تغيير خلفية التطبيق العامة' : 'Global App Background'}
                      </h2>
                      <p className="text-xs text-[#554245] dark:text-[#DBC0C3]">
                        {lang === 'ar'
                          ? 'اختر الخلفية الافتراضية أو ارفع صورة جديدة أو أدخل رابط صورة.'
                          : 'Choose a preset, upload an image, or paste an HTTPS URL.'}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setDraftAppearance(DEFAULT_APP_APPEARANCE)}
                    className="min-h-[36px] px-3.5 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/65 dark:border-white/15 text-xs font-semibold text-[#1C1B1C] dark:text-[#E6E1E2] hover:border-[#6C1530]/45 inline-flex items-center gap-1.5 shrink-0"
                  >
                    <span className="material-symbols-outlined text-[15px]" aria-hidden="true">restart_alt</span>
                    <span>{lang === 'ar' ? 'استعادة الافتراضي' : 'Reset Default'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  {PRESET_BACKGROUNDS.map((preset) => {
                    const selected =
                      preset.id === 'none'
                        ? draftAppearance.backgroundType === 'none'
                        : draftAppearance.backgroundUrl === preset.url &&
                          (draftAppearance.backgroundType === 'default_mosque' ||
                            draftAppearance.backgroundType === 'preset');
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() =>
                          setDraftAppearance((prev) => ({
                            ...prev,
                            backgroundType:
                              preset.id === 'default_mosque'
                                ? 'default_mosque'
                                : preset.id === 'none'
                                ? 'none'
                                : 'preset',
                            backgroundUrl: preset.url,
                          }))
                        }
                        className={`p-3 rounded-xl text-start space-y-2 transition-colors ${
                          selected
                            ? 'border-2 border-[#6C1530] dark:border-[#FFB2BF] bg-[#F8DCDF]/35 dark:bg-[#8A2D46]/25'
                            : 'border border-[#DBC0C3]/55 dark:border-white/12 bg-[#F7F2F3] dark:bg-[#201F20] hover:border-[#6C1530]/45'
                        }`}
                      >
                        <div className="h-24 w-full rounded-lg overflow-hidden bg-white dark:bg-[#141314] border border-[#DBC0C3]/40 dark:border-white/10 flex items-center justify-center">
                          {preset.url ? (
                            <img
                              src={preset.url}
                              alt={preset.labelEn}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span className="text-xs text-[#554245] dark:text-[#DBC0C3]">
                              {lang === 'ar' ? 'بدون صورة' : 'None'}
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2] truncate">
                          {lang === 'ar' ? preset.labelAr : preset.labelEn}
                        </p>
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                  <label className="min-h-[42px] px-4 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/65 dark:border-white/15 text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2] flex items-center justify-center gap-2 cursor-pointer hover:border-[#6C1530]/45 shrink-0">
                    <span className="material-symbols-outlined text-[18px] text-[#6C1530] dark:text-[#FFB2BF]" aria-hidden="true">upload</span>
                    <span>{lang === 'ar' ? 'رفع من الجهاز' : 'Upload File'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleUploadBackgroundFile}
                      className="sr-only"
                    />
                  </label>

                  <input
                    type="url"
                    value={customUrlInput}
                    onChange={(e) => setCustomUrlInput(e.target.value)}
                    placeholder={lang === 'ar' ? 'أو ضع رابط صورة HTTPS...' : 'Or paste HTTPS image URL...'}
                    className="flex-1 min-w-0 min-h-[42px] px-4 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/65 dark:border-white/15 text-xs text-[#1C1B1C] dark:text-[#E6E1E2] focus:outline-none focus:border-[#276866] dark:focus:border-[#93D2CF]"
                  />

                  <button
                    type="button"
                    onClick={() => {
                      const safe = sanitizeAppearanceUrl(customUrlInput);
                      if (!safe) {
                        setAppearanceNotice({
                          type: 'err',
                          text: lang === 'ar' ? 'يرجى إدخال رابط HTTPS صالح للصورة.' : 'Please enter a valid HTTPS image URL.',
                        });
                        return;
                      }
                      setDraftAppearance((prev) => ({
                        ...prev,
                        backgroundType: 'custom_url',
                        backgroundUrl: safe,
                      }));
                    }}
                    className="min-h-[42px] px-4 rounded-full bg-[#276866] hover:bg-[#1e5351] dark:bg-[#93D2CF] dark:text-[#003736] text-white text-xs font-bold shrink-0 transition-colors"
                  >
                    {lang === 'ar' ? 'معاينة' : 'Preview'}
                  </button>
                </div>
              </div>

              {/* Right Card: Sliders, Save CTA & Live Preview */}
              <div className="rounded-3xl bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.12)] dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.55)] p-5 sm:p-6 space-y-5">
                <div className="space-y-4">
                  <label className="block space-y-1.5 text-xs">
                    <div className="flex justify-between font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                      <span>{lang === 'ar' ? 'شفافية الخلفية' : 'Background Opacity'}</span>
                      <span className="font-mono tabular-nums text-[#276866] dark:text-[#93D2CF]">
                        {Math.round(draftAppearance.backgroundOpacity * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.05}
                      max={0.85}
                      step={0.05}
                      value={draftAppearance.backgroundOpacity}
                      onChange={(e) =>
                        setDraftAppearance((prev) => ({ ...prev, backgroundOpacity: Number(e.target.value) }))
                      }
                      className="w-full crystal-range accent-[#276866]"
                    />
                  </label>

                  <label className="block space-y-1.5 text-xs">
                    <div className="flex justify-between font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                      <span>{lang === 'ar' ? 'ضبابية الخلفية' : 'Background Blur'}</span>
                      <span className="font-mono tabular-nums text-[#6C1530] dark:text-[#FFB2BF]">
                        {draftAppearance.backgroundBlur}px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={20}
                      step={1}
                      value={draftAppearance.backgroundBlur}
                      onChange={(e) =>
                        setDraftAppearance((prev) => ({ ...prev, backgroundBlur: Number(e.target.value) }))
                      }
                      className="w-full crystal-range accent-[#6C1530]"
                    />
                  </label>
                </div>

                <button
                  type="button"
                  disabled={savingAppearance}
                  onClick={() => void handleSaveAppearance()}
                  className="w-full min-h-[46px] px-6 rounded-full bg-[#276866] hover:bg-[#1e5351] dark:bg-[#93D2CF] dark:text-[#003736] text-white text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-60 transition-colors shadow-sm"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">check_circle</span>
                  <span>
                    {savingAppearance
                      ? lang === 'ar'
                        ? 'جاري الحفظ...'
                        : 'Saving...'
                      : lang === 'ar'
                      ? 'حفظ وتطبيق الخلفية للتطبيق'
                      : 'Save & Apply App Background'}
                  </span>
                </button>

                <div className="space-y-2 pt-1">
                  <p className="text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                    {lang === 'ar' ? 'معاينة حية للخلفية' : 'Live Preview'}
                  </p>
                  <div className="relative h-48 rounded-2xl overflow-hidden border border-[#DBC0C3]/60 dark:border-white/15 bg-[#FDF8F9] dark:bg-[#141314] flex items-center justify-center p-5">
                    {draftAppearance.backgroundType !== 'none' && draftAppearance.backgroundUrl && (
                      <img
                        src={draftAppearance.backgroundUrl}
                        alt="Background preview"
                        referrerPolicy="no-referrer"
                        style={{
                          opacity: draftAppearance.backgroundOpacity,
                          filter: draftAppearance.backgroundBlur ? `blur(${draftAppearance.backgroundBlur}px)` : undefined,
                        }}
                        className={`absolute inset-0 w-full h-full pointer-events-none ${
                          draftAppearance.backgroundType === 'default_mosque'
                            ? 'object-contain object-bottom mix-blend-multiply dark:mix-blend-screen'
                            : 'object-cover'
                        }`}
                      />
                    )}
                    <div className="relative z-10 w-full max-w-xs rounded-2xl bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/15 p-4 text-center space-y-2 shadow-lg">
                      {!adminLogoSlot.hidden && (
                        <img
                          src={adminLogoSlot.src || nourLogoImg}
                          alt="Nour Logo"
                          className={`${getAppLogoSizeClass(currentLogoScale, 'headerDesktop')} mx-auto object-contain transition-all duration-200`}
                        />
                      )}
                      <p className="font-quran text-xl font-bold text-[#6C1530] dark:text-[#FFB2BF]">نور</p>
                      <p className="text-[11px] text-[#554245] dark:text-[#DBC0C3]">
                        {lang === 'ar' ? 'هكذا سيظهر الشعار والبطاقات فوق الخلفية' : 'Live logo & crystal card preview'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Dedicated App Logo Resizing Card */}
            <div className="rounded-3xl bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.12)] dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.55)] p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-10 h-10 rounded-xl bg-[#AEEEEB]/70 dark:bg-[#00504E]/55 text-[#276866] dark:text-[#93D2CF] inline-flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">aspect_ratio</span>
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-base font-bold text-[#1C1B1C] dark:text-[#E6E1E2] truncate">
                      {lang === 'ar' ? 'تكبير وتصغير شعار التطبيق (Logo Size)' : 'App Logo Size Control'}
                    </h2>
                    <p className="text-xs text-[#554245] dark:text-[#DBC0C3]">
                      {lang === 'ar'
                        ? 'تحكم بحجم شعار «نور» في الشريط العلوي، شاشة الترحيب، صفحات الدخول والتحميل، ولوحة المشرف.'
                        : 'Resize the Nour logo globally across headers, splash, auth, download, and admin views.'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={currentLogoScale === 'xs'}
                    onClick={() => stepDraftLogoScale(-1)}
                    aria-label={lang === 'ar' ? 'تصغير الشعار' : 'Shrink logo'}
                    className="w-10 h-10 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/65 dark:border-white/15 flex items-center justify-center text-[#6C1530] dark:text-[#FFB2BF] hover:bg-[#F8DCDF]/55 disabled:opacity-40 transition-colors"
                  >
                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">zoom_out</span>
                  </button>
                  <span className="min-w-[84px] text-center px-3 py-1.5 rounded-full bg-[#F8DCDF]/65 dark:bg-[#8A2D46]/40 text-xs font-bold text-[#6C1530] dark:text-[#FFB2BF]">
                    {APP_LOGO_SCALE_OPTIONS.find((o) => o.id === currentLogoScale)?.percentLabel || '100%'}
                  </span>
                  <button
                    type="button"
                    disabled={currentLogoScale === '2xl'}
                    onClick={() => stepDraftLogoScale(1)}
                    aria-label={lang === 'ar' ? 'تكبير الشعار' : 'Enlarge logo'}
                    className="w-10 h-10 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/65 dark:border-white/15 flex items-center justify-center text-[#276866] dark:text-[#93D2CF] hover:bg-[#AEEEEB]/45 disabled:opacity-40 transition-colors"
                  >
                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">zoom_in</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
                <div className="md:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {APP_LOGO_SCALE_OPTIONS.map((opt) => {
                    const selected = currentLogoScale === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setDraftAppearance((prev) => ({ ...prev, appLogoScale: opt.id }))}
                        className={`p-3 rounded-2xl border text-start transition-all space-y-1 ${
                          selected
                            ? 'border-2 border-[#6C1530] dark:border-[#FFB2BF] bg-[#F8DCDF]/45 dark:bg-[#8A2D46]/30 shadow-xs'
                            : 'border-[#DBC0C3]/55 dark:border-white/12 bg-[#F7F2F3] dark:bg-[#201F20] hover:border-[#6C1530]/45'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                            {lang === 'ar' ? opt.labelAr : opt.labelEn}
                          </span>
                          <span className="text-[11px] font-mono font-bold text-[#276866] dark:text-[#93D2CF]">
                            {opt.percentLabel}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="md:col-span-5 rounded-2xl border border-[#DBC0C3]/55 dark:border-white/12 bg-[#FDF8F9] dark:bg-[#141314] p-4 flex flex-col items-center justify-center gap-3 min-h-[172px]">
                  {!adminLogoSlot.hidden ? (
                    <img
                      src={adminLogoSlot.src || nourLogoImg}
                      alt={lang === 'ar' ? 'معاينة حجم الشعار' : 'Logo Size Preview'}
                      referrerPolicy="no-referrer"
                      className={`${getAppLogoSizeClass(currentLogoScale, 'card')} object-contain transition-all duration-200 drop-shadow-md`}
                    />
                  ) : (
                    <span className="text-xs font-bold text-[#93000A] dark:text-[#FFB4AB]">
                      {lang === 'ar' ? 'الشعار مخفي حالياً من تبويب الأيقونات' : 'Logo currently hidden in Icons tab'}
                    </span>
                  )}
                  <button
                    type="button"
                    disabled={savingAppearance}
                    onClick={() => void handleSaveLogoScaleQuick()}
                    className="min-h-[40px] px-5 rounded-full bg-[#6C1530] hover:bg-[#8A2D46] dark:bg-[#FFB2BF] dark:text-[#620C29] text-white text-xs font-bold inline-flex items-center gap-2 disabled:opacity-60 shadow-sm transition-colors"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">check_circle</span>
                    <span>{lang === 'ar' ? 'حفظ وتطبيق حجم الشعار' : 'Save & Apply Logo Size'}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Live Seasonal Effects & Festive Ornaments Manager */}
            <div className="rounded-3xl bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.12)] dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.55)] p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-10 h-10 rounded-xl bg-[#F8DCDF] dark:bg-[#8A2D46]/45 text-[#6C1530] dark:text-[#FFB2BF] inline-flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">celebration</span>
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-base font-bold text-[#1C1B1C] dark:text-[#E6E1E2] truncate">
                      {lang === 'ar' ? 'التأثيرات الموسمية والزينة الحية' : 'Live Seasonal Effects & Ornaments'}
                    </h2>
                    <p className="text-xs text-[#554245] dark:text-[#DBC0C3]">
                      {lang === 'ar'
                        ? 'فعّل أي تأثير (الشتاء، رمضان، شعبان، رجب، عيد الأضحى، عيد الفطر، اليوم الوطني السوري) وسينتشر فوراً لجميع المستخدمين.'
                        : 'Activate any seasonal atmosphere or ornament set (including Syrian National Day) and push it live to every user instantly.'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`px-3 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 ${
                      liveSeasonalEffect === 'none'
                        ? 'bg-[#F7F2F3] dark:bg-[#201F20] text-[#554245] dark:text-[#DBC0C3]'
                        : 'bg-[#AEEEEB]/75 dark:bg-[#00504E]/60 text-[#2E6E6C] dark:text-[#93D2CF]'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                      {SEASONAL_EFFECT_OPTIONS.find((item) => item.id === liveSeasonalEffect)?.badgeIcon || 'auto_awesome_mosaic'}
                    </span>
                    <span>
                      {lang === 'ar' ? 'المُفعل للجميع:' : 'Live:'}{' '}
                      {lang === 'ar'
                        ? SEASONAL_EFFECT_OPTIONS.find((item) => item.id === liveSeasonalEffect)?.labelAr
                        : SEASONAL_EFFECT_OPTIONS.find((item) => item.id === liveSeasonalEffect)?.labelEn}
                    </span>
                  </span>

                  {liveSeasonalEffect !== 'none' && (
                    <button
                      type="button"
                      disabled={savingAppearance}
                      onClick={() => void handleSaveSeasonalEffectQuick('none')}
                      className="min-h-[34px] px-3.5 rounded-full border border-[#BA1A1A]/35 dark:border-[#FFB4AB]/35 text-[#BA1A1A] dark:text-[#FFB4AB] text-xs font-bold hover:bg-[#FFDAD6]/40 dark:hover:bg-[#93000A]/30 transition-colors disabled:opacity-50"
                    >
                      {lang === 'ar' ? 'إيقاف التأثير' : 'Disable'}
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {SEASONAL_EFFECT_OPTIONS.map((opt) => {
                    const isSelectedDraft = currentSeasonalEffect === opt.id;
                    const isPublishedLive = liveSeasonalEffect === opt.id;
                    return (
                      <div
                        key={opt.id}
                        className={`rounded-2xl border p-3.5 transition-all flex flex-col justify-between gap-3 ${
                          isSelectedDraft
                            ? 'border-2 border-[#6C1530] dark:border-[#FFB2BF] bg-[#F8DCDF]/30 dark:bg-[#8A2D46]/20 shadow-xs'
                            : 'border-[#DBC0C3]/55 dark:border-white/12 bg-[#F7F2F3] dark:bg-[#201F20]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setDraftAppearance((prev) => ({ ...prev, seasonalEffect: opt.id }))
                          }
                          className="w-full text-start flex items-start gap-3 focus:outline-none"
                        >
                          <span
                            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${opt.accentClass}`}
                          >
                            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                              {opt.badgeIcon}
                            </span>
                          </span>
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                                {lang === 'ar' ? opt.labelAr : opt.labelEn}
                              </span>
                              {isPublishedLive && (
                                <span className="px-2 py-0.5 rounded-full bg-[#276866] dark:bg-[#93D2CF] text-white dark:text-[#003736] text-[10px] font-bold">
                                  {lang === 'ar' ? 'منشور' : 'Live'}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] leading-relaxed text-[#554245] dark:text-[#DBC0C3]">
                              {lang === 'ar' ? opt.descriptionAr : opt.descriptionEn}
                            </p>
                          </div>
                        </button>

                        <div className="flex items-center justify-end gap-2 pt-1 border-t border-[#DBC0C3]/35 dark:border-white/10">
                          <button
                            type="button"
                            onClick={() =>
                              setDraftAppearance((prev) => ({ ...prev, seasonalEffect: opt.id }))
                            }
                            className="min-h-[32px] px-3 rounded-full border border-[#DBC0C3]/65 dark:border-white/15 bg-white/80 dark:bg-[#141314]/70 text-[11px] font-semibold text-[#554245] dark:text-[#DBC0C3] hover:text-[#1C1B1C] dark:hover:text-white transition-colors"
                          >
                            {lang === 'ar' ? 'معاينة' : 'Preview'}
                          </button>
                          <button
                            type="button"
                            disabled={savingAppearance}
                            onClick={() => void handleSaveSeasonalEffectQuick(opt.id)}
                            className={`min-h-[32px] px-3.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors disabled:opacity-55 ${
                              isPublishedLive
                                ? 'bg-[#276866] dark:bg-[#93D2CF] text-white dark:text-[#003736]'
                                : 'bg-[#6C1530] hover:bg-[#8A2D46] dark:bg-[#FFB2BF] dark:text-[#620C29] text-white'
                            }`}
                          >
                            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                              {isPublishedLive ? 'check_circle' : 'bolt'}
                            </span>
                            <span>
                              {isPublishedLive
                                ? lang === 'ar'
                                  ? 'مفعل حالياً'
                                  : 'Active Now'
                                : opt.id === 'none'
                                ? lang === 'ar'
                                  ? 'إيقاف ونشر'
                                  : 'Disable Live'
                                : lang === 'ar'
                                ? 'تفعيل وبث للجميع'
                                : 'Activate Live'}
                            </span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Live Mini Preview Sandbox */}
                <div className="lg:col-span-4 rounded-2xl border border-[#DBC0C3]/60 dark:border-white/12 bg-[#FDF8F9] dark:bg-[#141314] p-4 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                      {lang === 'ar' ? 'معاينة حية للتأثير المختار' : 'Effect Preview Sandbox'}
                    </p>
                    <span className="text-[11px] font-bold text-[#6C1530] dark:text-[#FFB2BF]">
                      {lang === 'ar'
                        ? SEASONAL_EFFECT_OPTIONS.find((o) => o.id === currentSeasonalEffect)?.labelAr
                        : SEASONAL_EFFECT_OPTIONS.find((o) => o.id === currentSeasonalEffect)?.labelEn}
                    </span>
                  </div>

                  <div className="relative rounded-2xl bg-gradient-to-b from-white/95 to-[#F7F2F3] dark:from-[#201F20] dark:to-[#141314] border border-[#DBC0C3]/50 dark:border-white/10 p-4 pt-6 space-y-5 overflow-hidden">
                    {currentSeasonalEffect === 'winter_snow' && (
                      <div aria-hidden="true" className="pointer-events-none flex items-center justify-around opacity-85 -mt-2 mb-1">
                        <span className="material-symbols-outlined text-[#276866]/55 dark:text-[#93D2CF] text-[13px]">ac_unit</span>
                        <span className="w-1.5 h-1.5 rounded-full bg-[#276866]/35 dark:bg-white/75" />
                        <span className="material-symbols-outlined text-[#6C1530]/45 dark:text-[#FFB2BF] text-[12px]">ac_unit</span>
                        <span className="w-2 h-2 rounded-full bg-[#276866]/30 dark:bg-[#93D2CF]/80" />
                        <span className="material-symbols-outlined text-[#276866]/55 dark:text-[#93D2CF] text-[14px]">ac_unit</span>
                      </div>
                    )}

                    {/* Preview Search Pill + Trim */}
                    <div className="relative">
                      <SeasonalSearchTrim effect={currentSeasonalEffect} />
                      <div className="h-10 rounded-full bg-white dark:bg-[#1C1B1C] border border-[#DBC0C3]/65 dark:border-white/15 px-3 flex items-center gap-2 text-[11px] text-[#887275]">
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">search</span>
                        <span className="truncate">
                          {lang === 'ar' ? 'ابحث عن سورة أو آية...' : 'Search surah or ayah...'}
                        </span>
                      </div>
                    </div>

                    {/* Preview Companion Orb + Crown */}
                    <div className="flex items-center justify-between gap-3 pt-1">
                      <div className="text-[11px] text-[#554245] dark:text-[#DBC0C3] leading-relaxed">
                        {lang === 'ar'
                          ? 'تظهر الزينة فوق شريط البحث، شريط التنقل السفلي، وأيقونة رفيق نور.'
                          : 'Ornaments adorn the search bar, navigation dock, corners, and Nour orb.'}
                      </div>
                      <div className="relative w-14 h-14 rounded-full bg-white dark:bg-[#1C1B1C] border-2 border-[#6C1530]/25 dark:border-[#FFB2BF]/30 shadow-md inline-flex items-center justify-center shrink-0">
                        <SeasonalCompanionCrown effect={currentSeasonalEffect} />
                        <span className="w-10 h-10 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] flex items-center justify-center">
                          <span className="material-symbols-outlined material-symbol-filled text-[18px]" aria-hidden="true">
                            auto_awesome
                          </span>
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={savingAppearance}
                    onClick={() => void handleSaveSeasonalEffectQuick(currentSeasonalEffect)}
                    className="w-full min-h-[42px] px-5 rounded-full bg-[#6C1530] hover:bg-[#8A2D46] dark:bg-[#FFB2BF] dark:text-[#620C29] text-white text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-60 shadow-sm transition-colors"
                  >
                    <span className="material-symbols-outlined text-[17px]" aria-hidden="true">publish</span>
                    <span>
                      {lang === 'ar' ? 'تطبيق ونشر التأثير المختار للجميع' : 'Apply & Broadcast Selected Effect'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB: APP ICONS & CUSTOM ELEMENTS MANAGER */}
        {activeTab === 'navIcons' && (
          <div className="space-y-6">
            <div className="rounded-3xl bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.12)] dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.55)] p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-[#1C1B1C] dark:text-[#E6E1E2] flex items-center gap-2">
                    <span className="material-symbols-outlined text-[20px] text-[#6C1530] dark:text-[#FFB2BF]" aria-hidden="true">
                      apps
                    </span>
                    <span>{lang === 'ar' ? 'إدارة جميع أيقونات التطبيق' : 'Manage All App Icons'}</span>
                  </h2>
                  <p className="text-xs text-[#554245] dark:text-[#DBC0C3]">
                    {lang === 'ar'
                      ? 'عدّل أي أيقونة في التطبيق (الشعار، المساعد الذكي، التنقل، التفسير، القبلة، الأذكار، تحميل التطبيق...) أو اختر «بلا أيقونة» لإخفائها.'
                      : 'Edit any icon across the app (Logo, AI Assistant, Navigation, Tafsir, Qibla, Adhkar, App Download...) or hide any icon ("none").'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setDraftNavIcons(DEFAULT_NAV_ICONS)}
                  className="min-h-[38px] px-4 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/65 dark:border-white/15 text-xs font-semibold text-[#1C1B1C] dark:text-[#E6E1E2] hover:border-[#6C1530]/45 inline-flex items-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">restart_alt</span>
                  <span>{lang === 'ar' ? 'استعادة الافتراضي للجميع' : 'Reset All Default'}</span>
                </button>
              </div>

              {navIconsNotice && (
                <div
                  className={`rounded-2xl px-4 py-3 text-xs font-semibold border ${
                    navIconsNotice.type === 'ok'
                      ? 'bg-[#AEEEEB]/55 dark:bg-[#00504E]/45 border-[#276866]/35 dark:border-[#93D2CF]/35 text-[#2E6E6C] dark:text-[#93D2CF]'
                      : 'bg-[#FFDAD6]/80 dark:bg-[#93000A]/35 border-[#BA1A1A]/35 text-[#93000A] dark:text-[#FFB4AB]'
                  }`}
                >
                  {navIconsNotice.text}
                </div>
              )}

              {/* Quick Logo Scale Bar right inside Icons & Logo tab */}
              <div className="rounded-2xl border border-[#6C1530]/20 dark:border-[#FFB2BF]/25 bg-[#F8DCDF]/25 dark:bg-[#8A2D46]/15 p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {!adminLogoSlot.hidden && (
                    <img
                      src={adminLogoSlot.src || nourLogoImg}
                      alt="نور"
                      referrerPolicy="no-referrer"
                      className={`${getAppLogoSizeClass(currentLogoScale, 'headerDesktop')} object-contain transition-all duration-200 shrink-0`}
                    />
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                      {lang === 'ar' ? 'حجم شعار التطبيق العام (App Logo Scale)' : 'Global App Logo Scale'}
                    </p>
                    <p className="text-[11px] text-[#554245] dark:text-[#DBC0C3]">
                      {lang === 'ar'
                        ? `الحجم المختار: ${APP_LOGO_SCALE_OPTIONS.find((o) => o.id === currentLogoScale)?.labelAr || 'متوسط'} (${APP_LOGO_SCALE_OPTIONS.find((o) => o.id === currentLogoScale)?.percentLabel || '100%'})`
                        : `Selected: ${APP_LOGO_SCALE_OPTIONS.find((o) => o.id === currentLogoScale)?.labelEn || 'Medium'} (${APP_LOGO_SCALE_OPTIONS.find((o) => o.id === currentLogoScale)?.percentLabel || '100%'})`}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={currentLogoScale === 'xs'}
                    onClick={() => stepDraftLogoScale(-1)}
                    className="min-h-[36px] px-3 rounded-full bg-white dark:bg-[#201F20] border border-[#DBC0C3]/65 dark:border-white/15 text-xs font-bold text-[#6C1530] dark:text-[#FFB2BF] inline-flex items-center gap-1 disabled:opacity-40"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">zoom_out</span>
                    <span>{lang === 'ar' ? 'تصغير' : 'Shrink'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={currentLogoScale === '2xl'}
                    onClick={() => stepDraftLogoScale(1)}
                    className="min-h-[36px] px-3 rounded-full bg-white dark:bg-[#201F20] border border-[#DBC0C3]/65 dark:border-white/15 text-xs font-bold text-[#276866] dark:text-[#93D2CF] inline-flex items-center gap-1 disabled:opacity-40"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">zoom_in</span>
                    <span>{lang === 'ar' ? 'تكبير' : 'Enlarge'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={savingAppearance}
                    onClick={() => void handleSaveLogoScaleQuick()}
                    className="min-h-[36px] px-4 rounded-full bg-[#276866] hover:bg-[#1e5351] dark:bg-[#93D2CF] dark:text-[#003736] text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60"
                  >
                    <span className="material-symbols-outlined text-[15px]" aria-hidden="true">save</span>
                    <span>{lang === 'ar' ? 'حفظ الحجم' : 'Save Size'}</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {(
                  [
                    { key: 'appLogo', labelAr: 'شعار التطبيق (App Logo)', labelEn: 'App Logo' },
                    { key: 'assistant', labelAr: 'زر المساعد الذكي العائم (Assistant)', labelEn: 'Global Assistant FAB' },
                    { key: 'home', labelAr: 'الرئيسية (Home)', labelEn: 'Home Tab' },
                    { key: 'quran', labelAr: 'المصحف (Quran)', labelEn: 'Quran Tab' },
                    { key: 'listen', labelAr: 'التلاوات والاستماع (Listen)', labelEn: 'Listen Tab' },
                    { key: 'library', labelAr: 'المكتبة (Library)', labelEn: 'Library Tab' },
                    { key: 'worship', labelAr: 'العبادات والمسبحة (Worship)', labelEn: 'Worship Tab' },
                    { key: 'profile', labelAr: 'الملف الشخصي (Profile)', labelEn: 'Profile Tab' },
                    { key: 'tafsir', labelAr: 'التفسير والتدبر (Tafsir)', labelEn: 'Tafsir & Study' },
                    { key: 'qibla', labelAr: 'اتجاه القبلة (Qibla)', labelEn: 'Qibla Compass' },
                    { key: 'adhkar', labelAr: 'الأذكار والرقية (Adhkar)', labelEn: 'Adhkar & Ruqyah' },
                    { key: 'radios', labelAr: 'إذاعات القرآن (Radios)', labelEn: 'Quran Radios' },
                    { key: 'prayerTimes', labelAr: 'مواقيت الصلاة (Prayer Times)', labelEn: 'Prayer Times' },
                    { key: 'downloads', labelAr: 'التنزيلات الصوتية (Downloads)', labelEn: 'Offline Downloads' },
                    { key: 'appDownload', labelAr: 'تحميل التطبيق APK (App Download)', labelEn: 'APK Download' },
                  ] as ReadonlyArray<{ key: BuiltinAppIconKey; labelAr: string; labelEn: string }>
                ).map((item) => {
                  const rawVal = draftNavIcons[item.key] ?? DEFAULT_NAV_ICONS[item.key] ?? '';
                  const isHidden = rawVal.trim().toLowerCase() === ICON_HIDDEN_VALUE;
                  return (
                    <div
                      key={item.key}
                      className="rounded-2xl border border-[#DBC0C3]/55 dark:border-white/12 bg-[#F7F2F3] dark:bg-[#201F20] p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2] truncate">
                          {lang === 'ar' ? item.labelAr : item.labelEn}
                        </p>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setDraftNavIcons((prev) => ({
                                ...prev,
                                [item.key]: ICON_HIDDEN_VALUE,
                              }))
                            }
                            className={`text-[11px] font-bold flex items-center gap-1 ${
                              isHidden
                                ? 'text-[#93000A] dark:text-[#FFB4AB] underline'
                                : 'text-[#554245] dark:text-[#DBC0C3] hover:text-[#93000A]'
                            }`}
                          >
                            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">visibility_off</span>
                            <span>{lang === 'ar' ? 'بلا أيقونة' : 'No Icon'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDraftNavIcons((prev) => ({
                                ...prev,
                                [item.key]: DEFAULT_NAV_ICONS[item.key] ?? '',
                              }))
                            }
                            className="text-[11px] font-bold text-[#554245] dark:text-[#DBC0C3] hover:text-[#6C1530] dark:hover:text-[#FFB2BF]"
                          >
                            {lang === 'ar' ? 'افتراضي' : 'Default'}
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="w-14 h-14 rounded-2xl bg-white dark:bg-[#141314] border border-[#DBC0C3]/65 dark:border-white/15 p-2 flex items-center justify-center shrink-0 shadow-xs text-center">
                          {isHidden ? (
                            <span className="text-[10px] font-bold text-[#93000A] dark:text-[#FFB4AB] leading-tight">
                              {lang === 'ar' ? 'مخفية' : 'Hidden'}
                            </span>
                          ) : rawVal ? (
                            <img
                              src={rawVal}
                              alt=""
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-contain"
                            />
                          ) : item.key === 'appLogo' || item.key === 'assistant' ? (
                            <span className="text-[10px] text-[#554245] dark:text-[#DBC0C3] leading-tight">
                              {lang === 'ar' ? 'افتراضي' : 'Default'}
                            </span>
                          ) : (
                            <CrystalSlotIcon
                              iconKey={item.key}
                              className="text-[24px] text-[#6C1530] dark:text-[#FFB2BF]"
                            />
                          )}
                        </div>

                        <div className="space-y-2 flex-1 min-w-0">
                          <label className="min-h-[36px] px-3 rounded-xl bg-white dark:bg-[#141314] border border-[#DBC0C3]/65 dark:border-white/15 text-[11px] font-bold text-[#1C1B1C] dark:text-[#E6E1E2] flex items-center justify-center gap-1.5 cursor-pointer hover:border-[#6C1530]/45">
                            <span className="material-symbols-outlined text-[15px] text-[#6C1530] dark:text-[#FFB2BF]" aria-hidden="true">
                              upload
                            </span>
                            <span className="truncate">{lang === 'ar' ? 'رفع صورة أيقونة' : 'Upload Icon'}</span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              onChange={(e) => void handleUploadNavIconFile(item.key, e)}
                              className="sr-only"
                            />
                          </label>
                        </div>
                      </div>

                      <input
                        type="text"
                        value={rawVal}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDraftNavIcons((prev) => ({ ...prev, [item.key]: val }));
                        }}
                        dir="ltr"
                        placeholder={lang === 'ar' ? 'https://... أو none للإخفاء' : 'https://... or "none"'}
                        className="w-full min-h-[36px] px-3 rounded-xl bg-white dark:bg-[#141314] border border-[#DBC0C3]/65 dark:border-white/15 text-[11px] text-[#1C1B1C] dark:text-[#E6E1E2] focus:outline-none focus:border-[#6C1530]"
                      />
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                disabled={savingNavIcons}
                onClick={() => void handleSaveNavIcons()}
                className="min-h-[46px] px-6 rounded-full bg-[#6C1530] hover:bg-[#8A2D46] dark:bg-[#FFB2BF] dark:text-[#620C29] text-white text-xs font-bold flex items-center gap-2 disabled:opacity-60 transition-colors shadow-sm"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">check_circle</span>
                <span>
                  {savingNavIcons
                    ? lang === 'ar'
                      ? 'جاري حفظ الأيقونات...'
                      : 'Saving Icons...'
                    : lang === 'ar'
                    ? 'حفظ وتطبيق جميع الأيقونات للمستخدمين'
                    : 'Save & Apply App Icons for All Users'}
                </span>
              </button>
            </div>

            {/* Custom Arbitrary Icons Creator / Editor (customIcons collection) */}
            <div className="rounded-3xl bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.12)] dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.55)] p-5 sm:p-6 space-y-5">
              <div>
                <h3 className="text-base font-bold text-[#1C1B1C] dark:text-[#E6E1E2] flex items-center gap-2">
                  <span className="material-symbols-outlined text-[20px] text-[#276866] dark:text-[#93D2CF]" aria-hidden="true">
                    auto_awesome
                  </span>
                  <span>
                    {lang === 'ar'
                      ? 'إضافة أو تخصيص أيقونة لأي عنصر في التطبيق'
                      : 'Add or Override Icon for Any Element'}
                  </span>
                </h3>
                <p className="text-xs text-[#554245] dark:text-[#DBC0C3]">
                  {lang === 'ar'
                    ? 'يمكنك إضافة أيقونة مخصصة أو إخفاء أيقونة («بلا أيقونة») لأي مفتاح عنصر داخل التطبيق (مثل assistant، tasbih، qibla، appLogo...).'
                    : 'Create custom icon overrides or set "none" (no icon) for any target key across the app.'}
                </p>
              </div>

              {customIconNotice && (
                <div
                  className={`rounded-2xl px-4 py-3 text-xs font-semibold border ${
                    customIconNotice.type === 'ok'
                      ? 'bg-[#AEEEEB]/55 dark:bg-[#00504E]/45 border-[#276866]/35 dark:border-[#93D2CF]/35 text-[#2E6E6C] dark:text-[#93D2CF]'
                      : 'bg-[#FFDAD6]/80 dark:bg-[#93000A]/35 border-[#BA1A1A]/35 text-[#93000A] dark:text-[#FFB4AB]'
                  }`}
                >
                  {customIconNotice.text}
                </div>
              )}

              <form onSubmit={(e) => void handleSaveCustomIcon(e)} className="grid grid-cols-1 md:grid-cols-2 gap-3.5 rounded-2xl border border-[#DBC0C3]/55 dark:border-white/12 bg-[#F7F2F3] dark:bg-[#201F20] p-4">
                <label className="space-y-1 text-xs">
                  <span className="font-bold block text-[#1C1B1C] dark:text-[#E6E1E2]">
                    {lang === 'ar' ? 'اختيار سريع للعنصر المستهدف:' : 'Quick Target Preset:'}
                  </span>
                  <select
                    value={customTargetKey}
                    onChange={(e) => setCustomTargetKey(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-xl bg-white dark:bg-[#141314] border border-[#DBC0C3]/65 dark:border-white/15 text-xs font-semibold text-[#1C1B1C] dark:text-[#E6E1E2]"
                  >
                    {[...BUILTIN_APP_ICON_KEYS, 'tasbih'].map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 text-xs">
                  <span className="font-bold block text-[#1C1B1C] dark:text-[#E6E1E2]">
                    {lang === 'ar' ? 'مفتاح العنصر (Target Key - يدوي لأي شيء):' : 'Target Key (Custom for anything):'}
                  </span>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    dir="ltr"
                    value={customTargetKey}
                    onChange={(e) => setCustomTargetKey(e.target.value)}
                    placeholder="assistant / tasbih / custom_card"
                    className="w-full min-h-[40px] px-3 rounded-xl bg-white dark:bg-[#141314] border border-[#DBC0C3]/65 dark:border-white/15 text-xs text-[#1C1B1C] dark:text-[#E6E1E2]"
                  />
                </label>

                <label className="space-y-1 text-xs">
                  <span className="font-bold block text-[#1C1B1C] dark:text-[#E6E1E2]">
                    {lang === 'ar' ? 'الاسم بالعربية' : 'Arabic Label'}
                  </span>
                  <input
                    type="text"
                    maxLength={80}
                    value={customLabelAr}
                    onChange={(e) => setCustomLabelAr(e.target.value)}
                    placeholder={lang === 'ar' ? 'مثال: أيقونة المسبحة' : 'e.g. Tasbih Icon'}
                    className="w-full min-h-[40px] px-3 rounded-xl bg-white dark:bg-[#141314] border border-[#DBC0C3]/65 dark:border-white/15 text-xs text-[#1C1B1C] dark:text-[#E6E1E2]"
                  />
                </label>

                <label className="space-y-1 text-xs">
                  <span className="font-bold block text-[#1C1B1C] dark:text-[#E6E1E2]">
                    {lang === 'ar' ? 'الاسم بالإنجليزية' : 'English Label'}
                  </span>
                  <input
                    type="text"
                    maxLength={80}
                    dir="ltr"
                    value={customLabelEn}
                    onChange={(e) => setCustomLabelEn(e.target.value)}
                    placeholder="Tasbih Icon"
                    className="w-full min-h-[40px] px-3 rounded-xl bg-white dark:bg-[#141314] border border-[#DBC0C3]/65 dark:border-white/15 text-xs text-[#1C1B1C] dark:text-[#E6E1E2]"
                  />
                </label>

                <div className="md:col-span-2 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="min-h-[38px] px-3.5 rounded-xl border border-[#DBC0C3]/65 dark:border-white/15 text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2] inline-flex items-center gap-1.5 cursor-pointer hover:border-[#6C1530]/45 bg-white dark:bg-[#141314]">
                      <span className="material-symbols-outlined text-[15px] text-[#6C1530] dark:text-[#FFB2BF]" aria-hidden="true">upload</span>
                      <span>{lang === 'ar' ? 'رفع صورة من الجهاز' : 'Upload Image'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={(e) => void handleUploadCustomIconFile(e)}
                        className="sr-only"
                      />
                    </label>

                    <button
                      type="button"
                      onClick={() => setCustomIconUrl(ICON_HIDDEN_VALUE)}
                      className={`min-h-[38px] px-3.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 ${
                        customIconUrl.trim().toLowerCase() === ICON_HIDDEN_VALUE
                          ? 'border-[#BA1A1A]/40 bg-[#FFDAD6] dark:bg-[#93000A]/45 text-[#93000A] dark:text-[#FFB4AB]'
                          : 'bg-white dark:bg-[#141314] border-[#DBC0C3]/65 dark:border-white/15 text-[#1C1B1C] dark:text-[#E6E1E2]'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">visibility_off</span>
                      <span>{lang === 'ar' ? 'بلا أيقونة (إخفاء العنصر)' : 'No Icon (none)'}</span>
                    </button>
                  </div>

                  <input
                    type="text"
                    required
                    dir="ltr"
                    value={customIconUrl}
                    onChange={(e) => setCustomIconUrl(e.target.value)}
                    placeholder="https://... or /assets/... or none"
                    className="w-full min-h-[40px] px-3 rounded-xl bg-white dark:bg-[#141314] border border-[#DBC0C3]/65 dark:border-white/15 text-xs text-[#1C1B1C] dark:text-[#E6E1E2]"
                  />
                </div>

                <div className="md:col-span-2 flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={savingCustomIcon}
                    className="min-h-[42px] px-5 rounded-full bg-[#6C1530] hover:bg-[#8A2D46] dark:bg-[#FFB2BF] dark:text-[#620C29] text-white text-xs font-bold inline-flex items-center gap-2 disabled:opacity-60"
                  >
                    <span className="material-symbols-outlined text-[17px]" aria-hidden="true">add_circle</span>
                    <span>
                      {savingCustomIcon
                        ? lang === 'ar'
                          ? 'جاري الحفظ...'
                          : 'Saving...'
                        : editingCustomIconId
                        ? lang === 'ar'
                          ? 'تحديث الأيقونة المخصصة'
                          : 'Update Custom Icon'
                        : lang === 'ar'
                        ? 'إضافة الأيقونة وتطبيقها'
                        : 'Add & Apply Icon'}
                    </span>
                  </button>

                  {editingCustomIconId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCustomIconId(null);
                        setCustomLabelAr('');
                        setCustomLabelEn('');
                        setCustomIconUrl('');
                      }}
                      className="min-h-[42px] px-4 rounded-full bg-white dark:bg-[#141314] border border-[#DBC0C3]/65 dark:border-white/15 text-xs font-semibold"
                    >
                      {lang === 'ar' ? 'إلغاء التعديل' : 'Cancel Edit'}
                    </button>
                  )}
                </div>
              </form>

              {customIconsList.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {customIconsList.map((item) => {
                    const isHidden = item.iconUrl.trim().toLowerCase() === ICON_HIDDEN_VALUE;
                    return (
                      <div
                        key={item.iconId}
                        className="rounded-2xl border border-[#DBC0C3]/55 dark:border-white/12 bg-[#F7F2F3] dark:bg-[#201F20] p-3.5 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-11 h-11 rounded-xl bg-white dark:bg-[#141314] border border-[#DBC0C3]/65 dark:border-white/15 p-1.5 flex items-center justify-center shrink-0">
                            {isHidden ? (
                              <span className="material-symbols-outlined text-[18px] text-[#93000A] dark:text-[#FFB4AB]" aria-hidden="true">
                                visibility_off
                              </span>
                            ) : (
                              <img
                                src={item.iconUrl}
                                alt=""
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-contain"
                              />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2] truncate">
                              {lang === 'ar' ? item.labelAr : item.labelEn}
                            </p>
                            <p className="text-[10px] text-[#554245] dark:text-[#DBC0C3] font-mono truncate">
                              {item.targetKey} {isHidden ? '· (none)' : ''}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCustomIconId(item.iconId);
                              setCustomTargetKey(item.targetKey);
                              setCustomLabelAr(item.labelAr);
                              setCustomLabelEn(item.labelEn);
                              setCustomIconUrl(item.iconUrl);
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#141314] border border-[#DBC0C3]/65 dark:border-white/15 text-[11px] font-semibold hover:border-[#6C1530]/45"
                          >
                            {lang === 'ar' ? 'تعديل' : 'Edit'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteCustomIconItem(item.iconId)}
                            aria-label={lang === 'ar' ? 'حذف' : 'Delete'}
                            className="w-8 h-8 rounded-lg bg-[#FFDAD6] dark:bg-[#93000A]/45 text-[#93000A] dark:text-[#FFB4AB] hover:opacity-90 flex items-center justify-center"
                          >
                            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">delete</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB: AUTOMATIC PRAYER & READINESS VOICE SYNC */}
        {activeTab === 'prayerSync' && (
          <div className="rounded-3xl bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.12)] dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.55)] p-5 sm:p-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#1C1B1C] dark:text-[#E6E1E2] flex items-center gap-2">
                  <span className="material-symbols-outlined text-[20px] text-[#6C1530] dark:text-[#FFB2BF]" aria-hidden="true">
                    notifications_active
                  </span>
                  <span>
                    {lang === 'ar'
                      ? 'المزامنة التلقائية لمنبه الصلاة وصوت «تجهزوا للصلاة يا عباد الله»'
                      : 'Automatic Prayer Alert & Spoken Readiness Sync'}
                  </span>
                </h2>
                <p className="text-xs text-[#554245] dark:text-[#DBC0C3]">
                  {lang === 'ar'
                    ? 'أي تعديل تحفظه هنا يتزامن تلقائياً وفورياً مع أجهزة جميع المستخدمين ويُعيد جدولة إشعارات الأذان والاستعداد للصلاة.'
                    : 'Changes saved here sync live to all user devices and automatically reschedule prayer & readiness alarms.'}
                </p>
              </div>

              <span className="px-3.5 py-1.5 rounded-full bg-[#F8DCDF] dark:bg-[#8A2D46]/45 text-[#6C1530] dark:text-[#FFA8B9] text-[11px] font-bold tabular-nums">
                {lang === 'ar'
                  ? `المراجعة الحالية: #${formatNumber(draftPrayerCfg.configRevision, lang)}`
                  : `Revision #${draftPrayerCfg.configRevision}`}
              </span>
            </div>

            {prayerCfgNotice && (
              <div
                className={`rounded-2xl px-4 py-3 text-xs font-semibold border ${
                  prayerCfgNotice.type === 'ok'
                    ? 'bg-[#AEEEEB]/55 dark:bg-[#00504E]/45 border-[#276866]/35 dark:border-[#93D2CF]/35 text-[#2E6E6C] dark:text-[#93D2CF]'
                    : 'bg-[#FFDAD6]/80 dark:bg-[#93000A]/35 border-[#BA1A1A]/35 text-[#93000A] dark:text-[#FFB4AB]'
                }`}
              >
                {prayerCfgNotice.text}
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-7 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <label className="rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/55 dark:border-white/12 p-4 flex items-center justify-between gap-3 cursor-pointer">
                    <div className="space-y-0.5">
                      <p className="text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                        {lang === 'ar' ? 'تفعيل المزامنة التلقائية للأجهزة' : 'Auto-Sync All Devices'}
                      </p>
                      <p className="text-[11px] text-[#554245] dark:text-[#DBC0C3]">
                        {lang === 'ar'
                          ? 'دفع مواعيد الاستعداد والصوت تلقائياً فور فتح التطبيق'
                          : 'Push schedules & sound settings live'}
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={draftPrayerCfg.enabled && draftPrayerCfg.autoSyncEnabled}
                      onChange={(e) =>
                        setDraftPrayerCfg((prev) => ({
                          ...prev,
                          enabled: e.target.checked,
                          autoSyncEnabled: e.target.checked,
                        }))
                      }
                      className="w-5 h-5 rounded accent-[#6C1530] dark:accent-[#FFB2BF] shrink-0"
                    />
                  </label>

                  <label className="rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/55 dark:border-white/12 p-4 flex items-center justify-between gap-3 cursor-pointer">
                    <div className="space-y-0.5">
                      <p className="text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                        {lang === 'ar' ? 'تفعيل صوت: تجهزوا للصلاة يا عباد الله' : 'Spoken Readiness Voice Alert'}
                      </p>
                      <p className="text-[11px] text-[#554245] dark:text-[#DBC0C3]">
                        {lang === 'ar'
                          ? 'ينطق بالنداء البشري عند التذكير قبل الصلاة'
                          : 'Speaks Arabic readiness prompt before prayer'}
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={draftPrayerCfg.prepVoiceEnabled}
                      onChange={(e) =>
                        setDraftPrayerCfg((prev) => ({ ...prev, prepVoiceEnabled: e.target.checked }))
                      }
                      className="w-5 h-5 rounded accent-[#6C1530] dark:accent-[#FFB2BF] shrink-0"
                    />
                  </label>
                </div>

                {/* Readiness Offsets & Reminders */}
                <div className="rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/55 dark:border-white/12 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="flex items-center gap-2 text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draftPrayerCfg.prepRemindersEnabled}
                        onChange={(e) =>
                          setDraftPrayerCfg((prev) => ({ ...prev, prepRemindersEnabled: e.target.checked }))
                        }
                        className="w-4 h-4 rounded accent-[#6C1530] dark:accent-[#FFB2BF]"
                      />
                      <span>{lang === 'ar' ? 'تذكير الاستعداد قبل الصلاة (دقائق)' : 'Pre-Prayer Lead Minutes'}</span>
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setDraftPrayerCfg((prev) => ({
                          ...prev,
                          prepRemindersEnabled: true,
                          prepMinutesFirst: 30,
                          prepMinutesSecond: 19,
                        }))
                      }
                      className="px-3.5 py-1 rounded-full bg-white dark:bg-[#141314] border border-[#DBC0C3]/65 dark:border-white/15 text-[11px] font-bold text-[#6C1530] dark:text-[#FFB2BF] hover:border-[#6C1530]/45"
                    >
                      {lang === 'ar' ? 'الافتراضي: ٣٠ و ١٩ دقيقة' : 'Preset: 30 & 19 min'}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <label className="space-y-1.5 text-xs">
                      <span className="font-bold text-[#554245] dark:text-[#DBC0C3] block">
                        {lang === 'ar' ? 'التنبيه الأول (دقيقة)' : 'First Alert (min)'}
                      </span>
                      <input
                        type="number"
                        min={5}
                        max={120}
                        value={draftPrayerCfg.prepMinutesFirst}
                        onChange={(e) =>
                          setDraftPrayerCfg((prev) => ({
                            ...prev,
                            prepMinutesFirst: Math.max(5, Math.min(120, Number(e.target.value) || 30)),
                          }))
                        }
                        className="w-full min-h-[40px] px-3.5 rounded-xl bg-white dark:bg-[#141314] border border-[#DBC0C3]/65 dark:border-white/15 text-xs text-[#1C1B1C] dark:text-[#E6E1E2] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#6C1530]/20"
                      />
                    </label>
                    <label className="space-y-1.5 text-xs">
                      <span className="font-bold text-[#554245] dark:text-[#DBC0C3] block">
                        {lang === 'ar' ? 'التنبيه الثاني (دقيقة)' : 'Second Alert (min)'}
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={60}
                        value={draftPrayerCfg.prepMinutesSecond}
                        onChange={(e) =>
                          setDraftPrayerCfg((prev) => ({
                            ...prev,
                            prepMinutesSecond: Math.max(1, Math.min(60, Number(e.target.value) || 19)),
                          }))
                        }
                        className="w-full min-h-[40px] px-3.5 rounded-xl bg-white dark:bg-[#141314] border border-[#DBC0C3]/65 dark:border-white/15 text-xs text-[#1C1B1C] dark:text-[#E6E1E2] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#6C1530]/20"
                      />
                    </label>
                    <label className="space-y-1.5 text-xs">
                      <span className="font-bold text-[#554245] dark:text-[#DBC0C3] block">
                        {lang === 'ar' ? 'صوت الأذان الافتراضي' : 'Default Athan Voice'}
                      </span>
                      <select
                        value={draftPrayerCfg.defaultSoundMode}
                        onChange={(e) =>
                          setDraftPrayerCfg((prev) => ({
                            ...prev,
                            defaultSoundMode: e.target.value as RemotePrayerSoundMode,
                          }))
                        }
                        className="w-full min-h-[40px] px-3 rounded-xl bg-white dark:bg-[#141314] border border-[#DBC0C3]/65 dark:border-white/15 text-xs font-semibold text-[#1C1B1C] dark:text-[#E6E1E2] focus:outline-none"
                      >
                        {PRAYER_SOUND_OPTIONS.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {lang === 'ar' ? opt.labelAr : opt.labelEn}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </div>

                {/* Voice Phrase + Direct Audio File Upload + Custom URL */}
                <div className="rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/55 dark:border-white/12 p-4 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <span className="text-xs font-bold text-[#6C1530] dark:text-[#FFB2BF] block">
                        {lang === 'ar'
                          ? 'التغيير الدائم لصوت الاستعداد (تجهزوا للصلاة يا عباد الله)'
                          : 'Permanent Readiness Voice Replacement'}
                      </span>
                      <span className="text-[11px] text-[#554245] dark:text-[#DBC0C3] block">
                        {lang === 'ar'
                          ? 'ارفع ملفاً صوتياً مباشراً (MP3 / M4A / WAV حتى ٥ ميجا) ليحلّ محل الصوت الافتراضي ويعمل بدون إنترنت.'
                          : 'Upload an audio file (up to 5 MB) to replace the default readiness voice offline.'}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={testingPrayerVoice}
                        onClick={async () => {
                          setTestingPrayerVoice(true);
                          try {
                            await playPrePrayerVoiceAlert(
                              lang,
                              draftPrayerCfg.prepVoiceUrl,
                              draftPrayerCfg.prepVoicePhraseAr,
                              undefined,
                              localPreviewBlobs.prep_voice
                            );
                          } finally {
                            setTestingPrayerVoice(false);
                          }
                        }}
                        className="min-h-[44px] px-4 rounded-xl bg-[#276866] hover:bg-[#1e5351] dark:bg-[#93D2CF] dark:text-[#003736] text-white text-[11px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">volume_up</span>
                        <span>{lang === 'ar' ? 'معاينة الصوت' : 'Preview Voice'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => stopPrayerAlertSound('manual')}
                        className="min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-[#141314] border border-[#DBC0C3]/65 dark:border-white/15 text-[11px] font-bold text-[#554245] dark:text-[#DBC0C3] inline-flex items-center gap-1"
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">stop_circle</span>
                        <span>{lang === 'ar' ? 'إيقاف' : 'Stop'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Direct Upload Box for Global Readiness Voice */}
                  <div className="rounded-xl bg-white dark:bg-[#141314] border border-[#DBC0C3]/65 dark:border-white/12 p-3 flex flex-wrap items-center justify-between gap-2.5">
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-[11px] font-bold text-[#1C1B1C] dark:text-[#E6E1E2] truncate">
                        {draftPrayerCfg.prepVoiceAssetId
                          ? lang === 'ar'
                            ? `الملف المرفوع: ${draftPrayerCfg.prepVoiceFileName || 'صوت مخصص'} · محفوظ بدون إنترنت`
                            : `Uploaded: ${draftPrayerCfg.prepVoiceFileName || 'Custom voice'} · Offline ready`
                          : draftPrayerCfg.prepVoiceUrl
                          ? lang === 'ar'
                            ? 'يستخدم رابط HTTPS خارجي (يُخزّن تلقائياً بدون إنترنت)'
                            : 'Using external HTTPS URL (cached offline)'
                          : lang === 'ar'
                          ? 'يستخدم حالياً الصوت المدمج الافتراضي (/audio/prep_prayer.mp3)'
                          : 'Currently using built-in readiness audio'}
                      </p>
                      {uploadingAudioSlot === 'prep_voice' && (
                        <p className="text-[11px] font-semibold text-[#276866] dark:text-[#93D2CF] tabular-nums">
                          {lang === 'ar'
                            ? `جاري الرفع والمزامنة... ${formatNumber(uploadAudioPct, lang)}%`
                            : `Uploading & syncing... ${uploadAudioPct}%`}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="min-h-[44px] px-4 rounded-xl bg-[#6C1530] hover:bg-[#8A2D46] dark:bg-[#FFB2BF] dark:text-[#620C29] text-white text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer">
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">upload_file</span>
                        <span>{lang === 'ar' ? 'رفع ملف صوتي جديد' : 'Upload Audio File'}</span>
                        <input
                          type="file"
                          accept="audio/*,.mp3,.m4a,.wav,.ogg,.aac,.flac"
                          disabled={uploadingAudioSlot !== null}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.currentTarget.value = '';
                            void handleUploadPrayerAudioFile('prep_voice', file);
                          }}
                          className="sr-only"
                        />
                      </label>
                      {(draftPrayerCfg.prepVoiceAssetId || draftPrayerCfg.prepVoiceUrl) && (
                        <button
                          type="button"
                          onClick={() => handleClearPrayerAudioSlot('prep_voice')}
                          className="min-h-[44px] px-3 rounded-xl border border-[#BA1A1A]/35 text-[#93000A] dark:text-[#FFB4AB] text-[11px] font-bold hover:bg-[#FFDAD6]/40"
                        >
                          {lang === 'ar' ? 'إزالة المخصص' : 'Clear'}
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="space-y-1.5 text-xs">
                      <span className="font-bold text-[#554245] dark:text-[#DBC0C3] block">
                        {lang === 'ar' ? 'العبارة المنطوقة والمكتوبة' : 'Spoken Readiness Phrase'}
                      </span>
                      <input
                        type="text"
                        maxLength={160}
                        value={draftPrayerCfg.prepVoicePhraseAr}
                        onChange={(e) =>
                          setDraftPrayerCfg((prev) => ({ ...prev, prepVoicePhraseAr: e.target.value }))
                        }
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-[#141314] border border-[#DBC0C3]/65 dark:border-white/15 text-xs text-[#1C1B1C] dark:text-[#E6E1E2] focus:outline-none focus:ring-2 focus:ring-[#6C1530]/20"
                      />
                    </label>
                    <label className="space-y-1.5 text-xs">
                      <span className="font-bold text-[#554245] dark:text-[#DBC0C3] block">
                        {lang === 'ar' ? 'أو رابط صوت MP3 مباشر (HTTPS اختياري)' : 'Or HTTPS MP3 URL (Optional)'}
                      </span>
                      <input
                        type="url"
                        dir="ltr"
                        value={draftPrayerCfg.prepVoiceUrl}
                        onChange={(e) =>
                          setDraftPrayerCfg((prev) => ({
                            ...prev,
                            prepVoiceUrl: e.target.value,
                            prepVoiceAssetId: e.target.value.trim() ? '' : prev.prepVoiceAssetId,
                          }))
                        }
                        placeholder={lang === 'ar' ? 'https://... أو استخدم زر الرفع أعلاه' : 'https://... or upload above'}
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-[#141314] border border-[#DBC0C3]/65 dark:border-white/15 text-xs text-[#1C1B1C] dark:text-[#E6E1E2] focus:outline-none focus:ring-2 focus:ring-[#6C1530]/20"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="space-y-1.5 text-xs">
                      <span className="font-bold text-[#554245] dark:text-[#DBC0C3] block">
                        {lang === 'ar' ? 'تخصيص دعاء الاستعداد (عربي - اختياري)' : 'Custom Pre-Prayer Dua (AR)'}
                      </span>
                      <input
                        type="text"
                        maxLength={300}
                        value={draftPrayerCfg.customPrePrayerDuaAr}
                        onChange={(e) =>
                          setDraftPrayerCfg((prev) => ({ ...prev, customPrePrayerDuaAr: e.target.value }))
                        }
                        placeholder={lang === 'ar' ? 'يستخدم دعاء كل صلاة الافتراضي إن ترك فارغاً' : 'Optional override'}
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-[#141314] border border-[#DBC0C3]/65 dark:border-white/15 text-xs text-[#1C1B1C] dark:text-[#E6E1E2] focus:outline-none focus:ring-2 focus:ring-[#6C1530]/20"
                      />
                    </label>
                    <label className="space-y-1.5 text-xs">
                      <span className="font-bold text-[#554245] dark:text-[#DBC0C3] block">
                        {lang === 'ar' ? 'تخصيص دعاء الاستعداد (إنجليزي - اختياري)' : 'Custom Pre-Prayer Dua (EN)'}
                      </span>
                      <input
                        type="text"
                        maxLength={300}
                        dir="ltr"
                        value={draftPrayerCfg.customPrePrayerDuaEn}
                        onChange={(e) =>
                          setDraftPrayerCfg((prev) => ({ ...prev, customPrePrayerDuaEn: e.target.value }))
                        }
                        placeholder="Optional English Dua override"
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-[#141314] border border-[#DBC0C3]/65 dark:border-white/15 text-xs text-[#1C1B1C] dark:text-[#E6E1E2] focus:outline-none focus:ring-2 focus:ring-[#6C1530]/20"
                      />
                    </label>
                  </div>
                </div>

                {/* Custom Fajr Alarm Section */}
                <div className="rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/55 dark:border-white/12 p-4 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <label className="flex items-center gap-2.5 cursor-pointer min-h-[44px]">
                      <input
                        type="checkbox"
                        checked={draftPrayerCfg.fajrAlarmEnabled}
                        onChange={(e) =>
                          setDraftPrayerCfg((prev) => ({ ...prev, fajrAlarmEnabled: e.target.checked }))
                        }
                        className="w-5 h-5 rounded accent-[#6C1530] dark:accent-[#FFB2BF] shrink-0"
                      />
                      <div>
                        <span className="text-xs font-bold text-[#6C1530] dark:text-[#FFB2BF] block">
                          {lang === 'ar' ? 'منبه صلاة الفجر المخصص (أي نغمة أو أذان)' : 'Custom Fajr Alarm Tone'}
                        </span>
                        <span className="text-[11px] text-[#554245] dark:text-[#DBC0C3] block">
                          {lang === 'ar'
                            ? 'يرن بهذه النغمة تلقائياً عند دخول وقت الفجر على جميع الأجهزة بدون إنترنت.'
                            : 'Plays this custom ringtone automatically for Fajr across all devices offline.'}
                        </span>
                      </div>
                    </label>

                    <button
                      type="button"
                      disabled={testingFajrAlarm}
                      onClick={async () => {
                        setTestingFajrAlarm(true);
                        try {
                          await playFajrAlarmPreview(draftPrayerCfg.fajrAlarmUrl, localPreviewBlobs.fajr_alarm);
                        } finally {
                          setTestingFajrAlarm(false);
                        }
                      }}
                      className="min-h-[44px] px-4 rounded-xl bg-[#276866] hover:bg-[#1e5351] dark:bg-[#93D2CF] dark:text-[#003736] text-white text-[11px] font-bold inline-flex items-center gap-1.5"
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">alarm</span>
                      <span>{lang === 'ar' ? 'تجربة منبه الفجر' : 'Test Fajr Tone'}</span>
                    </button>
                  </div>

                  <div className="rounded-xl bg-white dark:bg-[#141314] border border-[#DBC0C3]/65 dark:border-white/12 p-3 flex flex-wrap items-center justify-between gap-2.5">
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-[11px] font-bold text-[#1C1B1C] dark:text-[#E6E1E2] truncate">
                        {draftPrayerCfg.fajrAlarmAssetId
                          ? lang === 'ar'
                            ? `نغمة الفجر: ${draftPrayerCfg.fajrAlarmFileName || 'نغمة مخصصة'} · محفوظة بدون إنترنت`
                            : `Fajr Tone: ${draftPrayerCfg.fajrAlarmFileName || 'Custom'} · Offline ready`
                          : draftPrayerCfg.fajrAlarmUrl
                          ? lang === 'ar'
                            ? 'تستخدم رابط HTTPS مخصص لنغمة الفجر'
                            : 'Using external HTTPS Fajr ringtone URL'
                          : lang === 'ar'
                          ? 'لم يُرفع ملف بعد — ارفع أي نغمة منبه أو تلاوة لصلاة الفجر'
                          : 'No custom tone uploaded yet — upload any alarm audio for Fajr'}
                      </p>
                      {uploadingAudioSlot === 'fajr_alarm' && (
                        <p className="text-[11px] font-semibold text-[#276866] dark:text-[#93D2CF] tabular-nums">
                          {lang === 'ar'
                            ? `جاري الرفع والمزامنة... ${formatNumber(uploadAudioPct, lang)}%`
                            : `Uploading... ${uploadAudioPct}%`}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="min-h-[44px] px-4 rounded-xl bg-[#6C1530] hover:bg-[#8A2D46] dark:bg-[#FFB2BF] dark:text-[#620C29] text-white text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer">
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">music_note</span>
                        <span>{lang === 'ar' ? 'رفع نغمة الفجر' : 'Upload Fajr Tone'}</span>
                        <input
                          type="file"
                          accept="audio/*,.mp3,.m4a,.wav,.ogg,.aac,.flac"
                          disabled={uploadingAudioSlot !== null}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.currentTarget.value = '';
                            void handleUploadPrayerAudioFile('fajr_alarm', file);
                          }}
                          className="sr-only"
                        />
                      </label>
                      {(draftPrayerCfg.fajrAlarmAssetId || draftPrayerCfg.fajrAlarmUrl) && (
                        <button
                          type="button"
                          onClick={() => handleClearPrayerAudioSlot('fajr_alarm')}
                          className="min-h-[44px] px-3 rounded-xl border border-[#BA1A1A]/35 text-[#93000A] dark:text-[#FFB4AB] text-[11px] font-bold hover:bg-[#FFDAD6]/40"
                        >
                          {lang === 'ar' ? 'إزالة' : 'Clear'}
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="space-y-1.5 text-xs">
                      <span className="font-bold text-[#554245] dark:text-[#DBC0C3] block">
                        {lang === 'ar' ? 'اسم / عنوان منبه الفجر' : 'Fajr Alarm Title'}
                      </span>
                      <input
                        type="text"
                        maxLength={80}
                        value={draftPrayerCfg.fajrAlarmLabel}
                        onChange={(e) =>
                          setDraftPrayerCfg((prev) => ({ ...prev, fajrAlarmLabel: e.target.value }))
                        }
                        placeholder={lang === 'ar' ? 'منبه صلاة الفجر' : 'Fajr Alarm'}
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-[#141314] border border-[#DBC0C3]/65 dark:border-white/15 text-xs text-[#1C1B1C] dark:text-[#E6E1E2] focus:outline-none focus:ring-2 focus:ring-[#6C1530]/20"
                      />
                    </label>
                    <label className="space-y-1.5 text-xs">
                      <span className="font-bold text-[#554245] dark:text-[#DBC0C3] block">
                        {lang === 'ar' ? 'أو رابط نغمة الفجر (HTTPS اختياري)' : 'Or Fajr Tone HTTPS URL'}
                      </span>
                      <input
                        type="url"
                        dir="ltr"
                        value={draftPrayerCfg.fajrAlarmUrl}
                        onChange={(e) =>
                          setDraftPrayerCfg((prev) => ({
                            ...prev,
                            fajrAlarmUrl: e.target.value,
                            fajrAlarmAssetId: e.target.value.trim() ? '' : prev.fajrAlarmAssetId,
                          }))
                        }
                        placeholder="https://..."
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-[#141314] border border-[#DBC0C3]/65 dark:border-white/15 text-xs text-[#1C1B1C] dark:text-[#E6E1E2] focus:outline-none focus:ring-2 focus:ring-[#6C1530]/20"
                      />
                    </label>
                  </div>
                </div>

                {/* Per-Prayer Custom Offline Reminders (Fajr, Dhuhr, Jumu'ah, Asr, Maghrib, Isha) */}
                <div className="rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/55 dark:border-white/12 p-4 space-y-3">
                  <div className="space-y-0.5">
                    <h3 className="text-xs font-bold text-[#6C1530] dark:text-[#FFB2BF]">
                      {lang === 'ar'
                        ? 'أصوات التذكير المخصصة لكل صلاة (تُحفظ للعمل بدون إنترنت)'
                        : 'Per-Prayer Custom Offline Reminder Audio'}
                    </h3>
                    <p className="text-[11px] text-[#554245] dark:text-[#DBC0C3]">
                      {lang === 'ar'
                        ? 'يتحوّل اسم الظهر تلقائياً إلى «صلاة الجمعة» يوم الجمعة، ويُشغَّل صوت تذكير الجمعة إن تم تخصيصه.'
                        : 'Dhuhr automatically becomes Jumu’ah on Fridays, triggering the custom Jumu’ah reminder when enabled.'}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5">
                    {PRAYER_REMINDER_SLOT_KEYS.map((slotPrayerKey) => {
                      const remindersMap = draftPrayerCfg.prayerReminders || createEmptyPrayerReminders();
                      const slotCfg = remindersMap[slotPrayerKey] || {
                        enabled: false,
                        audioUrl: '',
                        assetId: '',
                        fileName: '',
                        phraseAr: '',
                      };
                      const audioSlotKey = `reminder_${slotPrayerKey}` as PrayerAudioSlotKey;
                      const offlineReady = Boolean(syncedOfflineSlots[audioSlotKey]?.cachedOffline);
                      const slotTitleAr: Record<PrayerReminderSlotKey, string> = {
                        fajr: 'تذكير صلاة الفجر',
                        dhuhr: 'تذكير صلاة الظهر (السبت – الخميس)',
                        jumuah: 'تذكير صلاة الجمعة (يوم الجمعة تلقائياً)',
                        asr: 'تذكير صلاة العصر',
                        maghrib: 'تذكير صلاة المغرب',
                        isha: 'تذكير صلاة العشاء',
                      };
                      const slotTitleEn: Record<PrayerReminderSlotKey, string> = {
                        fajr: 'Fajr Reminder',
                        dhuhr: 'Dhuhr Reminder (Sat–Thu)',
                        jumuah: "Jumu'ah Reminder (Fridays automatically)",
                        asr: 'Asr Reminder',
                        maghrib: 'Maghrib Reminder',
                        isha: 'Isha Reminder',
                      };

                      const updateSlot = (patch: Partial<typeof slotCfg>) => {
                        setDraftPrayerCfg((prev) => {
                          const base = prev.prayerReminders || createEmptyPrayerReminders();
                          return {
                            ...prev,
                            prayerReminders: {
                              ...base,
                              [slotPrayerKey]: {
                                ...base[slotPrayerKey],
                                ...patch,
                              },
                            },
                          };
                        });
                      };

                      return (
                        <div
                          key={slotPrayerKey}
                          className="rounded-xl bg-white dark:bg-[#141314] border border-[#DBC0C3]/65 dark:border-white/12 p-3 space-y-2.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <label className="flex items-center gap-2 cursor-pointer min-h-[36px]">
                              <input
                                type="checkbox"
                                checked={slotCfg.enabled}
                                onChange={(e) => updateSlot({ enabled: e.target.checked })}
                                className="w-4 h-4 rounded accent-[#6C1530] dark:accent-[#FFB2BF]"
                              />
                              <span className="text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                                {lang === 'ar' ? slotTitleAr[slotPrayerKey] : slotTitleEn[slotPrayerKey]}
                              </span>
                            </label>

                            <div className="flex flex-wrap items-center gap-1.5">
                              {offlineReady && (
                                <span className="text-[11px] font-semibold text-[#276866] dark:text-[#93D2CF]">
                                  {lang === 'ar' ? 'محفوظ بدون إنترنت ·' : 'Offline ready ·'}
                                </span>
                              )}
                              <button
                                type="button"
                                disabled={testingReminderSlot === slotPrayerKey}
                                onClick={async () => {
                                  setTestingReminderSlot(slotPrayerKey);
                                  try {
                                    await playPrePrayerVoiceAlert(
                                      lang,
                                      slotCfg.audioUrl || draftPrayerCfg.prepVoiceUrl,
                                      slotCfg.phraseAr || draftPrayerCfg.prepVoicePhraseAr,
                                      slotPrayerKey,
                                      localPreviewBlobs[audioSlotKey]
                                    );
                                  } finally {
                                    setTestingReminderSlot(null);
                                  }
                                }}
                                className="min-h-[36px] px-3 rounded-lg bg-[#276866] hover:bg-[#1e5351] dark:bg-[#93D2CF] dark:text-[#003736] text-white text-[11px] font-bold inline-flex items-center gap-1"
                              >
                                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">play_arrow</span>
                                <span>{lang === 'ar' ? 'تشغيل' : 'Play'}</span>
                              </button>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <span className="text-[#554245] dark:text-[#DBC0C3] truncate">
                              {slotCfg.assetId
                                ? `${slotCfg.fileName || slotPrayerKey} (${lang === 'ar' ? 'ملف مرفوع' : 'Uploaded'})`
                                : slotCfg.audioUrl
                                ? lang === 'ar'
                                  ? 'رابط HTTPS مخصص'
                                  : 'Custom HTTPS URL'
                                : lang === 'ar'
                                ? 'يستخدم صوت الاستعداد العام عند عدم التخصيص'
                                : 'Uses global readiness voice'}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <label className="min-h-[36px] px-3 rounded-lg bg-[#6C1530] hover:bg-[#8A2D46] dark:bg-[#FFB2BF] dark:text-[#620C29] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer">
                                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">upload_file</span>
                                <span>
                                  {uploadingAudioSlot === audioSlotKey
                                    ? `${formatNumber(uploadAudioPct, lang)}%`
                                    : lang === 'ar'
                                    ? 'رفع صوت'
                                    : 'Upload'}
                                </span>
                                <input
                                  type="file"
                                  accept="audio/*,.mp3,.m4a,.wav,.ogg,.aac,.flac"
                                  disabled={uploadingAudioSlot !== null}
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    e.currentTarget.value = '';
                                    void handleUploadPrayerAudioFile(audioSlotKey, file);
                                  }}
                                  className="sr-only"
                                />
                              </label>
                              {(slotCfg.assetId || slotCfg.audioUrl) && (
                                <button
                                  type="button"
                                  onClick={() => handleClearPrayerAudioSlot(audioSlotKey)}
                                  className="min-h-[36px] px-2.5 rounded-lg border border-[#BA1A1A]/35 text-[#93000A] dark:text-[#FFB4AB] text-[11px] font-bold"
                                >
                                  {lang === 'ar' ? 'حذف' : 'Remove'}
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="text"
                              maxLength={160}
                              value={slotCfg.phraseAr}
                              onChange={(e) => updateSlot({ phraseAr: e.target.value })}
                              placeholder={
                                lang === 'ar'
                                  ? 'عبارة تذكير مخصصة لهذه الصلاة (اختياري)'
                                  : 'Optional reminder phrase'
                              }
                              className="w-full min-h-[40px] px-3 rounded-lg bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/60 dark:border-white/12 text-xs text-[#1C1B1C] dark:text-[#E6E1E2] focus:outline-none"
                            />
                            <input
                              type="url"
                              dir="ltr"
                              value={slotCfg.audioUrl}
                              onChange={(e) =>
                                updateSlot({
                                  audioUrl: e.target.value,
                                  assetId: e.target.value.trim() ? '' : slotCfg.assetId,
                                })
                              }
                              placeholder={lang === 'ar' ? 'أو رابط HTTPS (اختياري)' : 'Or HTTPS URL (optional)'}
                              className="w-full min-h-[40px] px-3 rounded-lg bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/60 dark:border-white/12 text-xs text-[#1C1B1C] dark:text-[#E6E1E2] focus:outline-none"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Live Broadcast / Announcement in Worship */}
                <div className="rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/55 dark:border-white/12 p-4 space-y-3">
                  <label className="flex items-center justify-between gap-2 cursor-pointer">
                    <div className="flex items-center gap-2 text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                      <span className="material-symbols-outlined text-[18px] text-[#6C1530] dark:text-[#FFB2BF]" aria-hidden="true">
                        campaign
                      </span>
                      <span>{lang === 'ar' ? 'إظهار توجيه / إعلان صلاة لجميع المصلين' : 'Show Live Prayer Notice Banner'}</span>
                    </div>
                    <input
                      type="checkbox"
                      checked={draftPrayerCfg.announcementEnabled}
                      onChange={(e) =>
                        setDraftPrayerCfg((prev) => ({ ...prev, announcementEnabled: e.target.checked }))
                      }
                      className="w-5 h-5 rounded accent-[#6C1530] dark:accent-[#FFB2BF]"
                    />
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <textarea
                      rows={2}
                      maxLength={500}
                      value={draftPrayerCfg.announcementAr}
                      onChange={(e) =>
                        setDraftPrayerCfg((prev) => ({ ...prev, announcementAr: e.target.value }))
                      }
                      placeholder={lang === 'ar' ? 'مثال: لا تنسوا قراءة سورة الكهف والإكثار من الصلاة على النبي ﷺ...' : 'Arabic notice...'}
                      className="w-full p-3 rounded-xl bg-white dark:bg-[#141314] border border-[#DBC0C3]/65 dark:border-white/15 text-xs text-[#1C1B1C] dark:text-[#E6E1E2] focus:outline-none focus:ring-2 focus:ring-[#6C1530]/20"
                    />
                    <textarea
                      rows={2}
                      maxLength={500}
                      dir="ltr"
                      value={draftPrayerCfg.announcementEn}
                      onChange={(e) =>
                        setDraftPrayerCfg((prev) => ({ ...prev, announcementEn: e.target.value }))
                      }
                      placeholder="English prayer readiness notice..."
                      className="w-full p-3 rounded-xl bg-white dark:bg-[#141314] border border-[#DBC0C3]/65 dark:border-white/15 text-xs text-[#1C1B1C] dark:text-[#E6E1E2] focus:outline-none focus:ring-2 focus:ring-[#6C1530]/20"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={savingPrayerCfg}
                    onClick={() => void handleSavePrayerConfig()}
                    className="min-h-[46px] px-6 rounded-xl bg-[#6C1530] hover:bg-[#8A2D46] dark:bg-[#FFB2BF] dark:hover:bg-[#FFA8B9] text-white dark:text-[#620C29] text-xs font-bold inline-flex items-center gap-2 disabled:opacity-60 shadow-sm transition-colors"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">sync</span>
                    <span>
                      {savingPrayerCfg
                        ? lang === 'ar'
                          ? 'جاري المزامنة...'
                          : 'Syncing...'
                        : lang === 'ar'
                        ? 'حفظ ومزامنة فورية لجميع الأجهزة (بدون إنترنت)'
                        : 'Save & Sync Offline to All Devices'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDraftPrayerCfg(DEFAULT_PRAYER_REMOTE_CONFIG)}
                    className="min-h-[46px] px-5 rounded-xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/65 dark:border-white/15 text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2] inline-flex items-center gap-1.5 hover:border-[#6C1530]/40"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">restart_alt</span>
                    <span>{lang === 'ar' ? 'استعادة الافتراضي' : 'Reset Default'}</span>
                  </button>
                </div>
              </div>

              {/* Live Prayer Alert Preview */}
              <div className="lg:col-span-5 space-y-3">
                <p className="text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                  {lang === 'ar' ? 'معاينة الإشعار وتنبيه الاستعداد على أجهزة المستخدمين:' : 'Live User Device Alert Preview:'}
                </p>
                <div className="rounded-3xl bg-[#1C1B1C] dark:bg-[#0E0D0E] p-5 border border-[#6C1530]/30 dark:border-white/15 space-y-3 shadow-lg">
                  <div className="rounded-2xl bg-white/95 dark:bg-[#201F20] border border-[#F8DCDF]/80 dark:border-white/12 p-4 space-y-2.5 shadow-md">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <img
                          src={nourLogoImg}
                          alt="نور"
                          referrerPolicy="no-referrer"
                          className="w-6 h-6 rounded-full object-contain bg-white dark:bg-[#2A2829] p-0.5 shrink-0"
                        />
                        <span className="text-[11px] font-bold text-[#6C1530] dark:text-[#FFB2BF] truncate">
                          {lang === 'ar' ? 'اقتربت الصلاة — باقي ' : 'Prayer Approaching — '}
                          {formatNumber(draftPrayerCfg.prepMinutesFirst, lang)}{' '}
                          {lang === 'ar'
                            ? `دقيقة على صلاة ${getPrayerLabel('dhuhr', lang, new Date())}`
                            : `min left for ${getPrayerLabel('dhuhr', lang, new Date())}`}
                        </span>
                      </div>
                      <span className="text-[10px] font-bold text-[#2E6E6C] dark:text-[#93D2CF] shrink-0">
                        {draftPrayerCfg.prepVoiceEnabled
                          ? lang === 'ar'
                            ? 'صوت بشري'
                            : 'Voice'
                          : lang === 'ar'
                          ? 'صامت'
                          : 'Silent'}
                      </span>
                    </div>
                    <p className="text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2] flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[16px] text-[#276866] dark:text-[#93D2CF]" aria-hidden="true">
                        record_voice_over
                      </span>
                      <span>{draftPrayerCfg.prepVoicePhraseAr || 'تجهزوا للصلاة يا عباد الله'}</span>
                    </p>
                    <p className="text-[11px] text-[#554245] dark:text-[#DBC0C3] leading-relaxed">
                      {lang === 'ar'
                        ? `الدعاء: «${draftPrayerCfg.customPrePrayerDuaAr || 'اللهم أعنّي على ذكرك وشكرك وحسن عبادتك'}»`
                        : `Dua: "${draftPrayerCfg.customPrePrayerDuaEn || 'O Allah, help me remember You and worship You well.'}"`}
                    </p>
                    <div className="pt-2 border-t border-[#DBC0C3]/35 dark:border-white/10 text-[11px] text-[#554245] dark:text-[#DBC0C3] flex flex-wrap items-center justify-between gap-2">
                      <span>
                        {lang === 'ar'
                          ? `الجمعة تلقائياً: ${getPrayerLabel('jumuah', lang)}`
                          : `Friday Auto: ${getPrayerLabel('jumuah', lang)}`}
                      </span>
                      <span>
                        {draftPrayerCfg.fajrAlarmEnabled
                          ? lang === 'ar'
                            ? `منبه الفجر: ${draftPrayerCfg.fajrAlarmLabel || 'مفعّل'}`
                            : `Fajr Alarm: ${draftPrayerCfg.fajrAlarmLabel || 'On'}`
                          : lang === 'ar'
                          ? 'منبه الفجر: افتراضي'
                          : 'Fajr Alarm: Default'}
                      </span>
                    </div>
                  </div>

                  {draftPrayerCfg.announcementEnabled &&
                    (draftPrayerCfg.announcementAr.trim() || draftPrayerCfg.announcementEn.trim()) && (
                      <div className="rounded-2xl bg-[#6C1530]/25 border border-[#FFB2BF]/35 p-3.5 text-xs text-white space-y-1">
                        <p className="font-bold text-[#FFB2BF]">
                          {lang === 'ar' ? 'توجيه وتنبيه الصلاة' : 'Prayer Readiness Notice'}
                        </p>
                        <p className="leading-relaxed text-white/90">
                          {lang === 'ar'
                            ? draftPrayerCfg.announcementAr || draftPrayerCfg.announcementEn
                            : draftPrayerCfg.announcementEn || draftPrayerCfg.announcementAr}
                        </p>
                      </div>
                    )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB: APP UPDATES & RELEASED VERSIONS REGISTRY */}
        {activeTab === 'updates' && (
          <div className="space-y-5">
            {/* Mode Selector & Quick Tools Card */}
            <div className="rounded-3xl bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.12)] dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.55)] p-5 sm:p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <span className="w-10 h-10 rounded-xl bg-[#F8DCDF] dark:bg-[#8A2D46]/45 text-[#6C1530] dark:text-[#FFA8B9] inline-flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">rocket_launch</span>
                  </span>
                  <div className="min-w-0 space-y-0.5">
                    <h2 className="text-base font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                      {lang === 'ar'
                        ? 'إدارة التحديثات والنسخ الصادرة للتطبيق'
                        : 'App Updates & Released Versions Manager'}
                    </h2>
                    <p className="text-xs text-[#554245] dark:text-[#DBC0C3]">
                      {lang === 'ar'
                        ? 'أصدر نسخاً جديدة، أرسل إشعار تحديث اختياري أو إجباري، وزامن النسخ الصادرة مع صفحة التحميل تلقائياً.'
                        : 'Publish releases, send optional or mandatory updates, and manage the version history.'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <span className="px-3.5 py-1 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/60 dark:border-white/12 text-xs font-bold tabular-nums text-[#1C1B1C] dark:text-[#E6E1E2]">
                    {lang === 'ar'
                      ? `المبنية: v${CURRENT_APP_VERSION} (بناء ${formatNumber(CURRENT_BUILD_NUMBER, lang)})`
                      : `Build: v${CURRENT_APP_VERSION} (B${CURRENT_BUILD_NUMBER})`}
                  </span>
                  <span
                    className={`px-3.5 py-1 rounded-full text-xs font-bold ${
                      currentAppUpdate.enabled && currentAppUpdate.forceUpdate
                        ? 'bg-[#FFDAD6] dark:bg-[#93000A]/45 text-[#93000A] dark:text-[#FFB4AB]'
                        : currentAppUpdate.enabled
                        ? 'bg-[#AEEEEB] dark:bg-[#00504E] text-[#2E6E6C] dark:text-[#93D2CF]'
                        : 'bg-[#AEEEEB]/75 dark:bg-[#00504E]/75 text-[#2E6E6C] dark:text-[#93D2CF]'
                    }`}
                  >
                    {currentAppUpdate.enabled && currentAppUpdate.forceUpdate
                      ? lang === 'ar'
                        ? 'تحديث إجباري مفعّل'
                        : 'Force Update Active'
                      : currentAppUpdate.enabled
                      ? lang === 'ar'
                        ? 'إشعار اختياري مفعّل'
                        : 'Optional Banner Active'
                      : lang === 'ar'
                      ? 'التلقائي متوقف'
                      : 'Auto Inactive'}
                  </span>
                </div>
              </div>

              {updateNotice && (
                <div
                  className={`rounded-2xl px-4 py-3 text-xs font-semibold border ${
                    updateNotice.type === 'ok'
                      ? 'bg-[#AEEEEB]/55 dark:bg-[#00504E]/45 border-[#276866]/35 dark:border-[#93D2CF]/35 text-[#2E6E6C] dark:text-[#93D2CF]'
                      : 'bg-[#FFDAD6]/80 dark:bg-[#93000A]/35 border-[#BA1A1A]/35 text-[#93000A] dark:text-[#FFB4AB]'
                  }`}
                >
                  {updateNotice.text}
                </div>
              )}

              {/* 3-Mode Rollout Mode Selector */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {[
                  {
                    id: 'off' as const,
                    titleAr: 'إيقاف التنبيه',
                    titleEn: 'Disabled',
                    descAr: 'لا تظهر تنبيهات تحديث',
                    descEn: 'No update prompt',
                    active: !draftUpdate.enabled,
                    onSelect: () => setDraftUpdate((p) => ({ ...p, enabled: false, forceUpdate: false })),
                  },
                  {
                    id: 'optional' as const,
                    titleAr: 'تحديث اختياري انسيابي',
                    titleEn: 'Optional Banner',
                    descAr: 'شريط أنيق مع زر تحديث وتخطي',
                    descEn: 'Dismissible in-app banner',
                    active: draftUpdate.enabled && !draftUpdate.forceUpdate,
                    onSelect: () => setDraftUpdate((p) => ({ ...p, enabled: true, forceUpdate: false })),
                  },
                  {
                    id: 'force' as const,
                    titleAr: 'تحديث إجباري عبر رابط',
                    titleEn: 'Forced Update (HTTPS Link)',
                    descAr: 'يوجّه النسخ الأقدم للرابط الإجباري الذي تحدده',
                    descEn: 'Requires your HTTPS update link',
                    active: draftUpdate.enabled && draftUpdate.forceUpdate,
                    onSelect: () => setDraftUpdate((p) => ({ ...p, enabled: true, forceUpdate: true })),
                  },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={opt.onSelect}
                    className={`p-4 rounded-2xl text-start flex flex-col gap-0.5 transition-colors ${
                      opt.active
                        ? 'bg-[#276866] dark:bg-[#93D2CF] text-white dark:text-[#003736] shadow-sm'
                        : 'bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/60 dark:border-white/12 text-[#1C1B1C] dark:text-[#E6E1E2] hover:border-[#6C1530]/40'
                    }`}
                  >
                    <span className="text-sm font-bold">{lang === 'ar' ? opt.titleAr : opt.titleEn}</span>
                    <span className={`text-xs ${opt.active ? 'opacity-90' : 'text-[#554245] dark:text-[#DBC0C3]'}`}>
                      {lang === 'ar' ? opt.descAr : opt.descEn}
                    </span>
                  </button>
                ))}
              </div>

              {draftUpdate.enabled && draftUpdate.forceUpdate && !isValidHttpsUpdateLink(draftUpdate.updateUrl) && (
                <div className="rounded-2xl bg-[#FFDAD6]/80 dark:bg-[#93000A]/35 border border-[#BA1A1A]/35 px-4 py-3 text-xs font-semibold text-[#93000A] dark:text-[#FFB4AB]">
                  {lang === 'ar'
                    ? 'ملاحظة: التحديث الإجباري لن يحجب المستخدمين إلا بعد وضع رابط HTTPS صحيح في خانة «رابط التحديث الإجباري» أدناه.'
                    : 'Note: Forced update requires a valid https:// update URL below before activating.'}
                </div>
              )}

              {/* Quick Auto-Sync & Version Bump Toolbar */}
              <div className="p-4 rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/50 dark:border-white/10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                <span className="text-xs font-bold text-[#554245] dark:text-[#DBC0C3]">
                  {lang === 'ar' ? 'أدوات الإصدار السريعة:' : 'Quick Version Tools:'}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSyncDraftUpdateFromDownload}
                    className="px-3.5 py-1.5 rounded-full bg-[#AEEEEB] dark:bg-[#00504E] text-[#2E6E6C] dark:text-[#93D2CF] text-xs font-bold hover:opacity-90 transition-opacity"
                  >
                    {lang === 'ar' ? 'سحب من رابط التحميل' : 'Sync from Download Link'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setDraftUpdate((p) => ({
                        ...p,
                        latestVersion: bumpVersionString(p.latestVersion || CURRENT_APP_VERSION, 'patch'),
                      }))
                    }
                    className="px-3 py-1.5 rounded-full bg-white dark:bg-[#141314] border border-[#DBC0C3]/60 dark:border-white/15 font-mono text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2] hover:border-[#6C1530]/45"
                  >
                    Patch+
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setDraftUpdate((p) => ({
                        ...p,
                        latestVersion: bumpVersionString(p.latestVersion || CURRENT_APP_VERSION, 'minor'),
                      }))
                    }
                    className="px-3 py-1.5 rounded-full bg-white dark:bg-[#141314] border border-[#DBC0C3]/60 dark:border-white/15 font-mono text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2] hover:border-[#6C1530]/45"
                  >
                    Minor+
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setDraftUpdate((p) => ({
                        ...p,
                        updateUrl: 'https://nouralqran.vercel.app/download',
                      }))
                    }
                    className="px-3.5 py-1.5 rounded-full bg-[#F8DCDF] dark:bg-[#8A2D46]/45 text-xs font-bold text-[#6C1530] dark:text-[#FFA8B9] hover:opacity-90"
                  >
                    {lang === 'ar' ? 'توجيه لصفحة /download' : 'Use /download URL'}
                  </button>
                </div>
              </div>
            </div>

            {/* Release Form & Detected Versions + Live Preview Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
              {/* Left Card: Release Form */}
              <div className="rounded-3xl bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.12)] dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.55)] p-5 sm:p-6 space-y-4">
                <h2 className="text-base font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                  {lang === 'ar' ? 'تفاصيل الإصدار الجديد' : 'New Release Details'}
                </h2>

                <div className="grid grid-cols-2 gap-3">
                  <label className="space-y-1.5 text-xs">
                    <span className="font-bold text-[#1C1B1C] dark:text-[#E6E1E2] block">
                      {lang === 'ar' ? 'أحدث إصدار متاح' : 'Latest Version'}
                    </span>
                    <input
                      type="text"
                      value={draftUpdate.latestVersion}
                      onChange={(e) =>
                        setDraftUpdate((prev) => ({ ...prev, latestVersion: e.target.value }))
                      }
                      placeholder={CURRENT_APP_VERSION}
                      dir="ltr"
                      className="w-full min-h-[40px] px-3.5 rounded-xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/60 dark:border-white/12 font-mono text-xs text-[#1C1B1C] dark:text-[#E6E1E2] focus:outline-none focus:ring-2 focus:ring-[#6C1530]/25"
                    />
                  </label>

                  <label className="space-y-1.5 text-xs">
                    <span className="font-bold text-[#1C1B1C] dark:text-[#E6E1E2] block">
                      {lang === 'ar' ? 'أقل إصدار مسموح' : 'Min Version'}
                    </span>
                    <input
                      type="text"
                      value={draftUpdate.minVersion}
                      onChange={(e) =>
                        setDraftUpdate((prev) => ({ ...prev, minVersion: e.target.value }))
                      }
                      placeholder={CURRENT_APP_VERSION}
                      dir="ltr"
                      className="w-full min-h-[40px] px-3.5 rounded-xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/60 dark:border-white/12 font-mono text-xs text-[#1C1B1C] dark:text-[#E6E1E2] focus:outline-none focus:ring-2 focus:ring-[#6C1530]/25"
                    />
                  </label>

                  <label className="space-y-1.5 text-xs">
                    <span className="font-bold text-[#1C1B1C] dark:text-[#E6E1E2] block">
                      {lang === 'ar' ? 'أقل بناء مسموح' : 'Min Build'}
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={1000000}
                      value={draftUpdate.minBuildNumber}
                      onChange={(e) =>
                        setDraftUpdate((prev) => ({
                          ...prev,
                          minBuildNumber: Math.max(1, Number(e.target.value) || 1),
                        }))
                      }
                      className="w-full min-h-[40px] px-3.5 rounded-xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/60 dark:border-white/12 font-mono text-xs text-[#1C1B1C] dark:text-[#E6E1E2] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#6C1530]/25"
                    />
                  </label>

                  <label className="space-y-1.5 text-xs">
                    <span className="font-bold text-[#1C1B1C] dark:text-[#E6E1E2] block">
                      {lang === 'ar' ? 'قناة الإصدار' : 'Release Channel'}
                    </span>
                    <select
                      value={releaseChannel}
                      onChange={(e) => setReleaseChannel(e.target.value as AppReleaseChannel)}
                      className="w-full min-h-[40px] px-3.5 rounded-xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/60 dark:border-white/12 text-xs font-semibold text-[#1C1B1C] dark:text-[#E6E1E2] focus:outline-none focus:ring-2 focus:ring-[#6C1530]/25"
                    >
                      <option value="stable">{lang === 'ar' ? 'مستقرة (Stable)' : 'Stable'}</option>
                      <option value="hotfix">{lang === 'ar' ? 'عاجلة (Hotfix)' : 'Hotfix'}</option>
                      <option value="beta">{lang === 'ar' ? 'تجريبية (Beta)' : 'Beta'}</option>
                    </select>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="sm:col-span-2 space-y-1.5 text-xs">
                    <span className="font-bold text-[#1C1B1C] dark:text-[#E6E1E2] block">
                      {lang === 'ar' ? 'رابط التحديث (APK / /download)' : 'Update URL (APK / /download)'}
                    </span>
                    <input
                      type="url"
                      value={draftUpdate.updateUrl}
                      onChange={(e) =>
                        setDraftUpdate((prev) => ({ ...prev, updateUrl: e.target.value }))
                      }
                      placeholder="https://nouralqran.vercel.app/download"
                      dir="ltr"
                      className="w-full min-h-[40px] px-3.5 rounded-xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/60 dark:border-white/12 font-mono text-xs text-[#1C1B1C] dark:text-[#E6E1E2] focus:outline-none focus:ring-2 focus:ring-[#6C1530]/25"
                    />
                  </label>

                  <label className="space-y-1.5 text-xs">
                    <span className="font-bold text-[#1C1B1C] dark:text-[#E6E1E2] block">
                      {lang === 'ar' ? 'رقم البناء الصادر' : 'Release Build #'}
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={1000000}
                      value={releaseBuildNum}
                      onChange={(e) => setReleaseBuildNum(Math.max(1, Number(e.target.value) || 1))}
                      className="w-full min-h-[40px] px-3.5 rounded-xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/60 dark:border-white/12 font-mono text-xs text-[#1C1B1C] dark:text-[#E6E1E2] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#6C1530]/25"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1.5 text-xs">
                    <span className="font-bold text-[#1C1B1C] dark:text-[#E6E1E2] block">
                      {lang === 'ar' ? 'العنوان (عربي)' : 'Title (Arabic)'}
                    </span>
                    <input
                      type="text"
                      maxLength={120}
                      value={draftUpdate.titleAr}
                      onChange={(e) =>
                        setDraftUpdate((prev) => ({ ...prev, titleAr: e.target.value }))
                      }
                      className="w-full min-h-[40px] px-3.5 rounded-xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/60 dark:border-white/12 text-xs text-[#1C1B1C] dark:text-[#E6E1E2] focus:outline-none focus:ring-2 focus:ring-[#6C1530]/25"
                    />
                  </label>
                  <label className="space-y-1.5 text-xs">
                    <span className="font-bold text-[#1C1B1C] dark:text-[#E6E1E2] block">
                      {lang === 'ar' ? 'العنوان (إنجليزي)' : 'Title (English)'}
                    </span>
                    <input
                      type="text"
                      maxLength={120}
                      value={draftUpdate.titleEn}
                      onChange={(e) =>
                        setDraftUpdate((prev) => ({ ...prev, titleEn: e.target.value }))
                      }
                      dir="ltr"
                      className="w-full min-h-[40px] px-3.5 rounded-xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/60 dark:border-white/12 text-xs text-[#1C1B1C] dark:text-[#E6E1E2] focus:outline-none focus:ring-2 focus:ring-[#6C1530]/25"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1.5 text-xs">
                    <span className="font-bold text-[#1C1B1C] dark:text-[#E6E1E2] block">
                      {lang === 'ar' ? 'ملاحظات الإصدار (عربي)' : 'Release Notes (Arabic)'}
                    </span>
                    <textarea
                      rows={3}
                      maxLength={1000}
                      value={draftUpdate.messageAr}
                      onChange={(e) =>
                        setDraftUpdate((prev) => ({ ...prev, messageAr: e.target.value }))
                      }
                      className="w-full p-3 rounded-xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/60 dark:border-white/12 text-xs text-[#1C1B1C] dark:text-[#E6E1E2] focus:outline-none focus:ring-2 focus:ring-[#6C1530]/25"
                    />
                  </label>
                  <label className="space-y-1.5 text-xs">
                    <span className="font-bold text-[#1C1B1C] dark:text-[#E6E1E2] block">
                      {lang === 'ar' ? 'ملاحظات الإصدار (إنجليزي)' : 'Release Notes (English)'}
                    </span>
                    <textarea
                      rows={3}
                      maxLength={1000}
                      value={draftUpdate.messageEn}
                      onChange={(e) =>
                        setDraftUpdate((prev) => ({ ...prev, messageEn: e.target.value }))
                      }
                      dir="ltr"
                      className="w-full p-3 rounded-xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/60 dark:border-white/12 text-xs text-[#1C1B1C] dark:text-[#E6E1E2] focus:outline-none focus:ring-2 focus:ring-[#6C1530]/25"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={savingRelease || savingUpdate}
                    onClick={() => void handlePublishAndLogRelease(draftUpdate.forceUpdate ? 'force' : 'optional')}
                    className="flex-1 min-h-[42px] px-4 rounded-full bg-[#276866] hover:bg-[#1e5351] dark:bg-[#93D2CF] dark:text-[#003736] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-60 transition-colors"
                  >
                    <span className="material-symbols-outlined text-[17px]" aria-hidden="true">rocket_launch</span>
                    <span>
                      {savingRelease
                        ? lang === 'ar'
                          ? 'جاري الإصدار...'
                          : 'Publishing...'
                        : lang === 'ar'
                        ? 'إصدار نسخة جديدة'
                        : 'Publish Release'}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={savingUpdate}
                    onClick={handlePublishOptionalUpdateNow}
                    className="min-h-[42px] px-4 rounded-full bg-[#6C1530] hover:bg-[#8A2D46] dark:bg-[#FFB2BF] dark:text-[#620C29] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-60 transition-colors"
                  >
                    <span className="material-symbols-outlined text-[17px]" aria-hidden="true">notifications</span>
                    <span>{lang === 'ar' ? 'نشر إشعار اختياري' : 'Push Optional'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={savingUpdate}
                    onClick={handlePublishForcedUpdateNow}
                    className="min-h-[40px] px-3.5 rounded-full bg-[#F8DCDF] dark:bg-[#8A2D46]/45 text-[#6C1530] dark:text-[#FFA8B9] text-xs font-bold inline-flex items-center gap-1.5 hover:opacity-90 disabled:opacity-60"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">shield_lock</span>
                    <span>{lang === 'ar' ? 'نشر كإجباري الآن' : 'Force Now'}</span>
                  </button>

                  {(currentAppUpdate.enabled || draftUpdate.enabled) && (
                    <button
                      type="button"
                      disabled={savingUpdate}
                      onClick={handleDisableForcedUpdate}
                      className="min-h-[40px] px-3.5 rounded-full bg-[#FFDAD6] dark:bg-[#93000A]/45 text-[#93000A] dark:text-[#FFB4AB] text-xs font-bold inline-flex items-center gap-1.5 hover:opacity-90 disabled:opacity-60"
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">power_settings_new</span>
                      <span>{lang === 'ar' ? 'إيقاف التحديث' : 'Disable'}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Right Column: Detected Versions + User Update Preview */}
              <div className="flex flex-col gap-5">
                {/* Detected Versions Card */}
                <div className="rounded-3xl bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.12)] dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.55)] p-5 sm:p-6 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm sm:text-base font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                      {lang === 'ar'
                        ? 'النسخ المرصودة فعلياً لدى المستخدمين'
                        : 'Detected App Versions from Users'}
                    </h2>
                    <span className="text-xs text-[#554245] dark:text-[#DBC0C3] tabular-nums shrink-0">
                      {lang === 'ar'
                        ? `من آخر ${formatNumber(visits.length, lang)} زيارة`
                        : `From last ${visits.length} visits`}
                    </span>
                  </div>

                  {versionStats.detected.length === 0 && versionStats.legacyCount === 0 ? (
                    <p className="text-xs text-[#554245] dark:text-[#DBC0C3] py-2">
                      {lang === 'ar'
                        ? 'لم تُسجَّل زيارات برقم الإصدار بعد؛ ستظهر هنا تلقائياً عند دخول المستخدمين.'
                        : 'No version-tagged visits recorded yet; active versions will appear here automatically.'}
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {versionStats.detected.map((ver) => {
                        const totalTracked = Math.max(1, visits.length);
                        const sharePct = Math.max(4, Math.round((ver.count / totalTracked) * 100));
                        const blockThisAndOlderMinVer =
                          compareSemver(ver.version, CURRENT_APP_VERSION) === 0
                            ? CURRENT_APP_VERSION
                            : bumpVersionString(ver.version, 'patch');
                        const blockThisAndOlderMinBuild =
                          compareSemver(ver.version, CURRENT_APP_VERSION) === 0
                            ? ver.buildNumber + 1
                            : Math.max(1, ver.buildNumber);

                        return (
                          <div
                            key={ver.key}
                            className="p-4 rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20] space-y-2.5"
                          >
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-sm font-bold tabular-nums text-[#1C1B1C] dark:text-[#E6E1E2]">
                                  v{ver.version} ·{' '}
                                  {lang === 'ar'
                                    ? `بناء ${formatNumber(ver.buildNumber, lang)}`
                                    : `B${ver.buildNumber}`}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                    ver.isOlder
                                      ? 'bg-[#FFDAD6] dark:bg-[#93000A]/45 text-[#93000A] dark:text-[#FFB4AB]'
                                      : ver.isCurrent
                                      ? 'bg-[#AEEEEB] dark:bg-[#00504E] text-[#2E6E6C] dark:text-[#93D2CF]'
                                      : 'bg-[#F8DCDF] dark:bg-[#8A2D46]/45 text-[#6C1530] dark:text-[#FFA8B9]'
                                  }`}
                                >
                                  {ver.isOlder
                                    ? lang === 'ar'
                                      ? 'أقدم'
                                      : 'Older'
                                    : ver.isCurrent
                                    ? lang === 'ar'
                                      ? 'الحالية'
                                      : 'Current'
                                    : lang === 'ar'
                                    ? 'أحدث'
                                    : 'Newer'}
                                </span>
                              </div>
                              <span className="font-mono text-xs font-bold text-[#276866] dark:text-[#93D2CF] tabular-nums">
                                {lang === 'ar'
                                  ? `${formatNumber(ver.count, lang)} زيارة (${formatNumber(sharePct, lang)}٪)`
                                  : `${ver.count} visits (${sharePct}%)`}
                              </span>
                            </div>

                            <div className="w-full h-2 rounded-full bg-[#E6E1E2] dark:bg-white/10 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-[#276866] dark:bg-[#93D2CF]"
                                style={{ width: `${sharePct}%` }}
                              />
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                              {ver.isOlder && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDraftUpdate((prev) => ({
                                      ...prev,
                                      minVersion: blockThisAndOlderMinVer,
                                      minBuildNumber: blockThisAndOlderMinBuild,
                                      latestVersion: CURRENT_APP_VERSION,
                                    }))
                                  }
                                  className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#FFDAD6] dark:bg-[#93000A]/45 text-[#93000A] dark:text-[#FFB4AB] hover:opacity-90"
                                >
                                  {lang === 'ar' ? 'حجب هذه وما قبلها' : 'Block this & older'}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  setDraftUpdate((prev) => ({
                                    ...prev,
                                    minVersion: ver.version,
                                    minBuildNumber: ver.buildNumber,
                                    latestVersion: CURRENT_APP_VERSION,
                                  }))
                                }
                                className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#F8DCDF] dark:bg-[#8A2D46]/45 text-[#6C1530] dark:text-[#FFA8B9] hover:opacity-90"
                              >
                                {lang === 'ar' ? 'حجب الأقدم منها فقط' : 'Block strictly older'}
                              </button>
                            </div>
                          </div>
                        );
                      })}

                      {versionStats.legacyCount > 0 && (
                        <div className="p-4 rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20] flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-xs font-bold text-[#6C1530] dark:text-[#FFB2BF] tabular-nums">
                            {lang === 'ar'
                              ? `نسخ قديمة سابقة (${formatNumber(versionStats.legacyCount, lang)} زيارة)`
                              : `Legacy builds (${versionStats.legacyCount} visits)`}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setDraftUpdate((prev) => ({
                                ...prev,
                                minVersion: CURRENT_APP_VERSION,
                                minBuildNumber: CURRENT_BUILD_NUMBER,
                                latestVersion: CURRENT_APP_VERSION,
                              }))
                            }
                            className="px-3.5 py-1.5 rounded-full bg-[#6C1530] hover:bg-[#8A2D46] dark:bg-[#FFB2BF] dark:text-[#620C29] text-white text-xs font-bold transition-colors"
                          >
                            {lang === 'ar'
                              ? `حجبها (< v${CURRENT_APP_VERSION})`
                              : `Block (< v${CURRENT_APP_VERSION})`}
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* User Update Modal Preview Card */}
                <div className="rounded-3xl bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.12)] dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.55)] p-5 sm:p-6 space-y-4">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <h2 className="text-sm sm:text-base font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                      {lang === 'ar' ? 'معاينة تجربة التحديث للمستخدم' : 'User Update Preview'}
                    </h2>
                    <span className="px-3 py-0.5 rounded-full bg-[#AEEEEB] dark:bg-[#00504E] text-[#2E6E6C] dark:text-[#93D2CF] font-mono text-xs font-bold tabular-nums">
                      v{CURRENT_APP_VERSION} ← v{draftUpdate.latestVersion}
                    </span>
                  </div>

                  {/* Optional Banner Strip Preview */}
                  <div className="rounded-2xl bg-gradient-to-r from-[#6C1530] to-[#276866] text-white px-4 py-3 space-y-1 shadow-sm">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-[#FFA8B9] truncate">
                        {(lang === 'ar' ? draftUpdate.titleAr : draftUpdate.titleEn) ||
                          (lang === 'ar' ? DEFAULT_APP_UPDATE_CONFIG.titleAr : DEFAULT_APP_UPDATE_CONFIG.titleEn)}
                      </p>
                      <span className="px-2 py-0.5 rounded-full bg-white/15 text-[10px] font-bold shrink-0">
                        {doesAppRequireUpdate(draftUpdate)
                          ? lang === 'ar'
                            ? 'إجباري'
                            : 'Forced'
                          : draftUpdate.enabled
                          ? lang === 'ar'
                            ? 'شريط اختياري'
                            : 'Optional'
                          : lang === 'ar'
                          ? 'متوقف'
                          : 'Off'}
                      </span>
                    </div>
                    <p className="text-[11px] opacity-90 line-clamp-1">
                      {(lang === 'ar' ? draftUpdate.messageAr : draftUpdate.messageEn) ||
                        (lang === 'ar' ? DEFAULT_APP_UPDATE_CONFIG.messageAr : DEFAULT_APP_UPDATE_CONFIG.messageEn)}
                    </p>
                  </div>

                  {/* Modal Card Preview */}
                  <div className="p-5 rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/60 dark:border-white/12 flex flex-col items-center text-center gap-3">
                    <span className="w-11 h-11 rounded-full bg-[#F8DCDF] dark:bg-[#8A2D46]/45 text-[#6C1530] dark:text-[#FFA8B9] inline-flex items-center justify-center">
                      <span className="material-symbols-outlined text-[22px]" aria-hidden="true">rocket_launch</span>
                    </span>
                    <h3 className="text-sm font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                      {(lang === 'ar' ? draftUpdate.titleAr : draftUpdate.titleEn) ||
                        (lang === 'ar' ? DEFAULT_APP_UPDATE_CONFIG.titleAr : DEFAULT_APP_UPDATE_CONFIG.titleEn)}
                    </h3>
                    <p className="text-xs text-[#554245] dark:text-[#DBC0C3] leading-relaxed">
                      {(lang === 'ar' ? draftUpdate.messageAr : draftUpdate.messageEn) ||
                        (lang === 'ar' ? DEFAULT_APP_UPDATE_CONFIG.messageAr : DEFAULT_APP_UPDATE_CONFIG.messageEn)}
                    </p>
                    <span className="w-full min-h-[42px] px-5 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] text-xs font-bold inline-flex items-center justify-center gap-1.5">
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        {draftUpdate.updateUrl.trim() ? 'open_in_new' : 'sync'}
                      </span>
                      <span>{lang === 'ar' ? 'تحديث التطبيق الآن' : 'Update App Now'}</span>
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* PUBLISHED RELEASES HISTORY REGISTRY (النسخ الصادرة) */}
            <div className="rounded-3xl bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.12)] dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.55)] p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-[#1C1B1C] dark:text-[#E6E1E2] flex items-center gap-2">
                    <span className="material-symbols-outlined text-[20px] text-[#276866] dark:text-[#93D2CF]" aria-hidden="true">
                      history
                    </span>
                    <span>{lang === 'ar' ? 'سجل النسخ الصادرة للتطبيق' : 'Published App Releases History'}</span>
                  </h3>
                  <p className="text-xs text-[#554245] dark:text-[#DBC0C3]">
                    {lang === 'ar'
                      ? 'كل نسخة تصدرها أو تُحدّث رابطها تُحفظ هنا ويمكنك تفعيل أي نسخة منها أو ترقيتها فوراً.'
                      : 'Every published build and release link is tracked here for one-click promotion or archiving.'}
                  </p>
                </div>
                <span className="text-xs font-bold text-[#6C1530] dark:text-[#FFB2BF] tabular-nums">
                  {lang === 'ar'
                    ? `${formatNumber(appReleases.length, lang)} إصدار مسجل`
                    : `${appReleases.length} releases`}
                </span>
              </div>

              {appReleases.length === 0 ? (
                <div className="rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/55 dark:border-white/12 p-6 text-center text-xs text-[#554245] dark:text-[#DBC0C3]">
                  {lang === 'ar'
                    ? 'لا توجد نسخ مسجلة بعد. اضغط «إصدار نسخة جديدة» أعلاه لتوثيق النسخ وروابطها تلقائياً.'
                    : 'No logged releases yet. Click "Publish Release" above to log a version.'}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {appReleases.map((rel) => {
                    const isLiveVer =
                      currentAppUpdate.latestVersion === rel.version &&
                      rel.status === 'published';
                    return (
                      <div
                        key={rel.releaseId}
                        className={`rounded-2xl border p-4 space-y-2.5 ${
                          isLiveVer
                            ? 'bg-[#AEEEEB]/30 dark:bg-[#00504E]/35 border-[#276866]/55 dark:border-[#93D2CF]/50'
                            : 'bg-[#F7F2F3] dark:bg-[#201F20] border-[#DBC0C3]/55 dark:border-white/12'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-extrabold tabular-nums text-[#6C1530] dark:text-[#FFB2BF]">
                              v{rel.version}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-white dark:bg-[#141314] border border-[#DBC0C3]/60 dark:border-white/15 text-[10px] font-bold tabular-nums">
                              {lang === 'ar' ? `بناء ${formatNumber(rel.buildNumber, lang)}` : `B${rel.buildNumber}`}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-[#F8DCDF] dark:bg-[#8A2D46]/45 text-[#6C1530] dark:text-[#FFA8B9] text-[10px] font-bold uppercase">
                              {rel.channel}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                rel.rolloutMode === 'force'
                                  ? 'bg-[#FFDAD6] dark:bg-[#93000A]/45 text-[#93000A] dark:text-[#FFB4AB]'
                                  : rel.rolloutMode === 'optional'
                                  ? 'bg-[#AEEEEB] dark:bg-[#00504E] text-[#2E6E6C] dark:text-[#93D2CF]'
                                  : 'bg-[#ECE7E8] dark:bg-white/10 text-[#554245] dark:text-[#DBC0C3]'
                              }`}
                            >
                              {rel.rolloutMode === 'force'
                                ? lang === 'ar'
                                  ? 'إجباري'
                                  : 'Force'
                                : rel.rolloutMode === 'optional'
                                ? lang === 'ar'
                                  ? 'اختياري'
                                  : 'Optional'
                                : lang === 'ar'
                                ? 'صامت'
                                : 'Silent'}
                            </span>
                            {rel.status === 'archived' && (
                              <span className="px-2 py-0.5 rounded-full bg-[#FFDAD6] text-[#93000A] text-[10px] font-bold">
                                {lang === 'ar' ? 'مؤرشفة' : 'Archived'}
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] text-[#554245] dark:text-[#DBC0C3]">
                            {new Date(rel.createdAt).toLocaleDateString(lang === 'ar' ? 'ar-SA' : 'en-US')}
                          </span>
                        </div>

                        {rel.downloadUrl && (
                          <p className="text-[11px] font-semibold text-[#554245] dark:text-[#DBC0C3] truncate flex items-center gap-1.5" dir="ltr">
                            <span className="material-symbols-outlined text-[15px] text-[#276866] dark:text-[#93D2CF]" aria-hidden="true">
                              link
                            </span>
                            <span className="truncate">{rel.downloadUrl}</span>
                          </p>
                        )}

                        <p className="text-xs text-[#1C1B1C] dark:text-[#E6E1E2] leading-relaxed line-clamp-2">
                          {(lang === 'ar' ? rel.notesAr : rel.notesEn) || rel.notesAr || rel.notesEn}
                        </p>

                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          <button
                            type="button"
                            disabled={savingRelease}
                            onClick={() => void handlePromoteRelease(rel)}
                            className="px-3.5 py-1.5 rounded-full bg-[#6C1530] hover:bg-[#8A2D46] dark:bg-[#FFB2BF] dark:text-[#620C29] text-white text-[11px] font-bold disabled:opacity-60"
                          >
                            {lang === 'ar' ? 'اعتماد ونشر هذه النسخة' : 'Promote Live'}
                          </button>
                          <button
                            type="button"
                            disabled={savingRelease}
                            onClick={() => void handleToggleArchiveRelease(rel)}
                            className="px-3 py-1.5 rounded-full bg-white dark:bg-[#141314] border border-[#DBC0C3]/65 dark:border-white/15 text-[11px] font-semibold text-[#1C1B1C] dark:text-[#E6E1E2] inline-flex items-center gap-1 hover:border-[#6C1530]/40 disabled:opacity-60"
                          >
                            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">inventory_2</span>
                            <span>
                              {rel.status === 'archived'
                                ? lang === 'ar'
                                  ? 'إلغاء الأرشفة'
                                  : 'Restore'
                                : lang === 'ar'
                                ? 'أرشفة'
                                : 'Archive'}
                            </span>
                          </button>
                          <button
                            type="button"
                            disabled={savingRelease}
                            onClick={() => void handleDeleteAppReleaseItem(rel)}
                            aria-label="Delete release"
                            className="w-8 h-8 rounded-full bg-[#FFDAD6] dark:bg-[#93000A]/45 text-[#93000A] dark:text-[#FFB4AB] hover:opacity-90 flex items-center justify-center disabled:opacity-60"
                          >
                            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">delete</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB: APP DOWNLOAD (DIRECT HTTPS LINK) */}
        {activeTab === 'appDownload' && (
          <div className="rounded-3xl bg-white/92 dark:bg-[#1C1B1C]/92 border border-[#DBC0C3]/55 dark:border-white/12 p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#1C1B1C] dark:text-[#E6E1E2] flex items-center gap-2">
                  <span className="material-symbols-outlined text-[20px] text-[#6C1530] dark:text-[#FFB2BF]" aria-hidden="true">
                    link
                  </span>
                  <span>
                    {lang === 'ar'
                      ? 'إدارة رابط تحميل التطبيق المباشر للزوار (HTTPS)'
                      : 'Public App Download Link Manager (HTTPS)'}
                  </span>
                </h2>
                <p className="text-xs text-[#554245] dark:text-[#DBC0C3]">
                  {lang === 'ar'
                    ? 'تم إلغاء رفع ملفات APK لتخفيف قاعدة البيانات؛ ضع رابط التحميل الرسمي المباشر (Uptodown أو GitHub Releases أو Google Play أو رابط مباشر) وسيظهر لزوار الموقع ورابط التحديث الإجباري.'
                    : 'APK file upload is retired; provide the official HTTPS download link for web visitors and forced update redirects.'}
                </p>
              </div>

              <span
                className={`px-3.5 py-1.5 rounded-xl text-[11px] font-bold border ${
                  isAppDownloadAvailable(currentAppDownload)
                    ? 'bg-[#AEEEEB] dark:bg-[#00504E] border-[#276866]/35 dark:border-[#93D2CF]/35 text-[#2E6E6C] dark:text-[#93D2CF]'
                    : 'bg-[#F8DCDF] dark:bg-[#8A2D46]/45 border-[#6C1530]/25 text-[#6C1530] dark:text-[#FFA8B9]'
                }`}
              >
                {isAppDownloadAvailable(currentAppDownload)
                  ? lang === 'ar'
                    ? 'الرابط متاح للزوار'
                    : 'Live for Visitors'
                  : lang === 'ar'
                  ? 'غير مفعّل'
                  : 'Inactive'}
              </span>
            </div>

            {appDownloadNotice && (
              <div
                className={`rounded-2xl px-4 py-3 text-xs font-semibold border ${
                  appDownloadNotice.type === 'ok'
                    ? 'bg-[#AEEEEB]/55 dark:bg-[#00504E]/45 border-[#276866]/35 dark:border-[#93D2CF]/35 text-[#2E6E6C] dark:text-[#93D2CF]'
                    : 'bg-[#FFDAD6]/80 dark:bg-[#93000A]/35 border-[#BA1A1A]/35 text-[#93000A] dark:text-[#FFB4AB]'
                }`}
              >
                {appDownloadNotice.text}
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-7 space-y-4">
                <label className="rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/55 dark:border-white/12 p-4 flex items-center justify-between gap-3 cursor-pointer">
                  <div className="space-y-0.5">
                    <p className="text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                      {lang === 'ar' ? 'إظهار زر تحميل التطبيق لزوار المتصفح' : 'Show App Download Button on Website'}
                    </p>
                    <p className="text-[11px] text-[#554245] dark:text-[#DBC0C3]">
                      {lang === 'ar'
                        ? 'يظهر للزوار على الويب ويفتح الرابط الرسمي المباشر الذي تحدده.'
                        : 'Shown to web browser visitors and links directly to your official HTTPS release URL.'}
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={draftAppDownload.enabled}
                    onChange={(e) =>
                      setDraftAppDownload((prev) => ({
                        ...prev,
                        sourceType: 'link',
                        enabled: e.target.checked,
                      }))
                    }
                    className="w-5 h-5 accent-[#6C1530] shrink-0"
                  />
                </label>

                <label className="space-y-1.5 text-xs block">
                  <span className="font-bold block text-[#1C1B1C] dark:text-[#E6E1E2]">
                    {lang === 'ar'
                      ? 'رابط تحميل التطبيق الرسمي المباشر (HTTPS)'
                      : 'Official App Download Link (HTTPS)'}
                  </span>
                  <input
                    type="url"
                    value={draftAppDownload.downloadUrl}
                    onChange={(e) =>
                      setDraftAppDownload((prev) => ({ ...prev, sourceType: 'link', downloadUrl: e.target.value }))
                    }
                    placeholder="https://..."
                    dir="ltr"
                    className="w-full min-h-[44px] px-4 rounded-xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/65 dark:border-white/15 text-xs text-[#1C1B1C] dark:text-[#E6E1E2]"
                  />
                </label>

                <label className="rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/55 dark:border-white/12 p-4 flex items-center justify-between gap-3 cursor-pointer">
                  <div className="space-y-0.5">
                    <p className="text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                      {lang === 'ar'
                        ? 'مزامنة الرابط تلقائياً مع قسم التحديثات وسجل النسخ'
                        : 'Auto-Sync Link with App Updates & Releases'}
                    </p>
                    <p className="text-[11px] text-[#554245] dark:text-[#DBC0C3]">
                      {lang === 'ar'
                        ? 'عند حفظ رابط التحميل، يتم تحديث رابط الترقية ورقم النسخة في التحديثات تلقائياً.'
                        : 'Automatically updates the release registry and update link when saving.'}
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={autoSyncApkToUpdate}
                    onChange={(e) => setAutoSyncApkToUpdate(e.target.checked)}
                    className="w-5 h-5 accent-[#276866] shrink-0"
                  />
                </label>

                <div className="rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/55 dark:border-white/12 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#554245] dark:text-[#DBC0C3] break-all" dir="ltr">
                    https://nouralqran.vercel.app/download
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText('https://nouralqran.vercel.app/download');
                      setCopiedDlLink(true);
                      window.setTimeout(() => setCopiedDlLink(false), 2000);
                    }}
                    className="min-h-[34px] px-3 rounded-xl bg-white dark:bg-[#141314] border border-[#DBC0C3]/65 dark:border-white/15 font-bold text-[11px] text-[#1C1B1C] dark:text-[#E6E1E2] inline-flex items-center gap-1.5 hover:border-[#6C1530]/45"
                  >
                    <span className="material-symbols-outlined text-[14px] text-[#6C1530] dark:text-[#FFB2BF]" aria-hidden="true">
                      content_copy
                    </span>
                    <span>
                      {copiedDlLink
                        ? lang === 'ar'
                          ? 'تم النسخ ✓'
                          : 'Copied ✓'
                        : lang === 'ar'
                        ? 'نسخ رابط التحميل العام'
                        : 'Copy Public URL'}
                    </span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1 text-xs">
                    <span className="font-bold block text-[#1C1B1C] dark:text-[#E6E1E2]">
                      {lang === 'ar' ? 'رقم الإصدار المعروض' : 'Displayed Version'}
                    </span>
                    <input
                      type="text"
                      maxLength={32}
                      value={draftAppDownload.versionLabel}
                      onChange={(e) =>
                        setDraftAppDownload((prev) => ({ ...prev, versionLabel: e.target.value }))
                      }
                      placeholder={CURRENT_APP_VERSION}
                      dir="ltr"
                      className="w-full min-h-[40px] px-3.5 rounded-xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/65 dark:border-white/15 text-xs tabular-nums text-[#1C1B1C] dark:text-[#E6E1E2]"
                    />
                  </label>

                  <label className="space-y-1 text-xs">
                    <span className="font-bold block text-[#1C1B1C] dark:text-[#E6E1E2]">
                      {lang === 'ar' ? 'رقم البناء (Build #)' : 'Build Number'}
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={1000000}
                      value={apkReleaseBuildNum}
                      onChange={(e) => setApkReleaseBuildNum(Math.max(1, Number(e.target.value) || 1))}
                      className="w-full min-h-[40px] px-3.5 rounded-xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/65 dark:border-white/15 text-xs tabular-nums text-[#1C1B1C] dark:text-[#E6E1E2]"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1 text-xs">
                    <span className="font-bold block text-[#1C1B1C] dark:text-[#E6E1E2]">
                      {lang === 'ar' ? 'وصف التحميل (عربي)' : 'Download Note (Arabic)'}
                    </span>
                    <textarea
                      rows={3}
                      maxLength={500}
                      value={draftAppDownload.notesAr}
                      onChange={(e) =>
                        setDraftAppDownload((prev) => ({ ...prev, notesAr: e.target.value }))
                      }
                      className="w-full p-3 rounded-xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/65 dark:border-white/15 text-xs text-[#1C1B1C] dark:text-[#E6E1E2]"
                    />
                  </label>
                  <label className="space-y-1 text-xs">
                    <span className="font-bold block text-[#1C1B1C] dark:text-[#E6E1E2]">
                      {lang === 'ar' ? 'وصف التحميل (إنجليزي)' : 'Download Note (English)'}
                    </span>
                    <textarea
                      rows={3}
                      maxLength={500}
                      value={draftAppDownload.notesEn}
                      onChange={(e) =>
                        setDraftAppDownload((prev) => ({ ...prev, notesEn: e.target.value }))
                      }
                      dir="ltr"
                      className="w-full p-3 rounded-xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/65 dark:border-white/15 text-xs text-[#1C1B1C] dark:text-[#E6E1E2]"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-2">
                  <button
                    type="button"
                    disabled={savingAppDownload}
                    onClick={() => void handleSaveAppDownload()}
                    className="min-h-[46px] px-5 rounded-xl bg-[#6C1530] hover:bg-[#8A2D46] dark:bg-[#FFB2BF] dark:text-[#620C29] text-white text-xs font-bold flex items-center gap-2 disabled:opacity-60 shadow-sm"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">check_circle</span>
                    <span>
                      {savingAppDownload
                        ? lang === 'ar'
                          ? 'جاري الحفظ...'
                          : 'Saving...'
                        : lang === 'ar'
                        ? 'حفظ ونشر رابط التحميل'
                        : 'Save & Publish Link'}
                    </span>
                  </button>

                  {draftAppDownload.enabled && (
                    <button
                      type="button"
                      disabled={savingAppDownload}
                      onClick={() =>
                        void handleSaveAppDownload(
                          { ...draftAppDownload, enabled: false },
                          lang === 'ar' ? 'تم إخفاء زر تحميل التطبيق عن الزوار.' : 'App download hidden.'
                        )
                      }
                      className="min-h-[46px] px-4 rounded-xl bg-[#FFDAD6] dark:bg-[#93000A]/45 text-[#93000A] dark:text-[#FFB4AB] text-xs font-bold flex items-center gap-1.5 hover:opacity-90 disabled:opacity-60"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">power_settings_new</span>
                      <span>{lang === 'ar' ? 'إخفاء التحميل' : 'Disable Download'}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Visitor Preview */}
              <div className="lg:col-span-5 space-y-2.5">
                <p className="text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                  {lang === 'ar' ? 'معاينة بطاقة التحميل للزوار:' : 'Visitor Download Card Preview:'}
                </p>
                <div className="rounded-3xl bg-gradient-to-br from-[#6C1530] via-[#4A1C33] to-[#276866] text-white p-5 border border-white/20 space-y-3.5 shadow-xl">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <img
                        src={adminLogoSlot.src || nourLogoImg}
                        alt="نور"
                        className={`${getAppLogoSizeClass(currentLogoScale, 'headerDesktop')} rounded-2xl object-contain p-1 border border-white/25 bg-white/15 shrink-0 transition-all`}
                      />
                      <div>
                        <p className="text-sm font-bold">
                          {lang === 'ar' ? 'تحميل تطبيق نور للقرآن' : 'Download Nour Quran App'}
                        </p>
                        <p className="text-[11px] text-[#AEEEEB] tabular-nums font-semibold">
                          v{draftAppDownload.versionLabel || CURRENT_APP_VERSION}
                        </p>
                      </div>
                    </div>
                    <span className="w-9 h-9 rounded-xl bg-white/12 flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-[20px] text-[#FFB2BF]" aria-hidden="true">smartphone</span>
                    </span>
                  </div>
                  <p className="text-xs text-white/90 leading-relaxed">
                    {(lang === 'ar' ? draftAppDownload.notesAr : draftAppDownload.notesEn) ||
                      (lang === 'ar' ? DEFAULT_APP_DOWNLOAD_CONFIG.notesAr : DEFAULT_APP_DOWNLOAD_CONFIG.notesEn)}
                  </p>
                  <div className="pt-1">
                    <span className="w-full min-h-[42px] px-4 rounded-xl bg-white text-[#6C1530] text-xs font-bold inline-flex items-center justify-center gap-2 shadow-sm">
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">open_in_new</span>
                      <span>{lang === 'ar' ? 'الانتقال لرابط التحميل الرسمي' : 'Open Download Link'}</span>
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB: DIRECT SUPPORT TICKETS */}
        {activeTab === 'support' && (
          <div className="space-y-4">
            {!(isRootAdmin || adminPermissions.support) ? (
              <div className="rounded-3xl bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.12)] p-8 text-center text-xs text-[#554245] dark:text-[#DBC0C3]">
                {lang === 'ar'
                  ? 'عرض والرد على تذاكر الدعم المباشر يتطلب صلاحية «تذاكر الدعم المباشر» لحماية خصوصية المستخدمين.'
                  : 'Viewing and replying to user support tickets requires the Support Desk permission scope.'}
              </div>
            ) : (
              <>
                {supportNotice && (
                  <div
                    className={`rounded-2xl px-4 py-3 text-xs font-semibold border ${
                      supportNotice.type === 'ok'
                        ? 'bg-[#AEEEEB]/55 dark:bg-[#00504E]/45 border-[#276866]/35 dark:border-[#93D2CF]/35 text-[#2E6E6C] dark:text-[#93D2CF]'
                        : 'bg-[#FFDAD6]/80 dark:bg-[#93000A]/35 border-[#BA1A1A]/35 text-[#93000A] dark:text-[#FFB4AB]'
                    }`}
                  >
                    {supportNotice.text}
                  </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
                  {/* Tickets Queue */}
                  <div className="rounded-3xl bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.12)] dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.55)] p-5 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-base font-bold text-[#1C1B1C] dark:text-[#E6E1E2] flex items-center gap-2">
                        <span className="material-symbols-outlined text-[20px] text-[#276866] dark:text-[#93D2CF]" aria-hidden="true">
                          support_agent
                        </span>
                        <span>
                          {lang === 'ar'
                            ? `تذاكر الدعم (${formatNumber(filteredSupportTickets.length, lang)})`
                            : `Support Queue (${filteredSupportTickets.length})`}
                        </span>
                      </h2>
                    </div>

                    <div className="relative">
                      <span className="material-symbols-outlined text-[18px] text-[#554245] dark:text-[#DBC0C3] absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" aria-hidden="true">
                        search
                      </span>
                      <input
                        type="text"
                        value={ticketSearch}
                        onChange={(e) => setTicketSearch(e.target.value)}
                        placeholder={
                          lang === 'ar'
                            ? 'ابحث برقم التذكرة (#NOUR-...) أو العنوان أو البريد...'
                            : 'Search by ticket #NOUR-..., title, or email...'
                        }
                        className="w-full min-h-[40px] ps-10 pe-3 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/65 dark:border-white/15 text-xs text-[#1C1B1C] dark:text-[#E6E1E2] focus:outline-none focus:border-[#276866] dark:focus:border-[#93D2CF]"
                      />
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {(['all', 'open', 'answered', 'closed'] as const).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setTicketStatusFilter(st)}
                          className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors ${
                            ticketStatusFilter === st
                              ? 'bg-[#276866] dark:bg-[#93D2CF] text-white dark:text-[#003736]'
                              : 'bg-[#F7F2F3] dark:bg-[#201F20] text-[#554245] dark:text-[#DBC0C3] hover:text-[#1C1B1C] dark:hover:text-white'
                          }`}
                        >
                          {st === 'all'
                            ? lang === 'ar'
                              ? 'الكل'
                              : 'All'
                            : st === 'open'
                            ? lang === 'ar'
                              ? 'مفتوحة'
                              : 'Open'
                            : st === 'answered'
                            ? lang === 'ar'
                              ? 'تم الرد'
                              : 'Answered'
                            : lang === 'ar'
                            ? 'مغلقة'
                            : 'Closed'}
                        </button>
                      ))}
                    </div>

                    {filteredSupportTickets.length === 0 ? (
                      <p className="text-xs text-[#554245] dark:text-[#DBC0C3] py-8 text-center">
                        {lang === 'ar' ? 'لا توجد تذاكر مطابقة حالياً.' : 'No matching support tickets.'}
                      </p>
                    ) : (
                      <div className="space-y-2.5 max-h-[540px] overflow-y-auto">
                        {filteredSupportTickets.map((tkt) => {
                          const stMeta = getTicketStatusMeta(tkt.status, lang);
                          const selected = tkt.id === selectedSupportTicket?.id;
                          return (
                            <button
                              key={tkt.id}
                              type="button"
                              onClick={() => setSelectedTicketId(tkt.id)}
                              className={`w-full text-start rounded-2xl p-4 transition-colors space-y-1.5 ${
                                selected
                                  ? 'bg-[#AEEEEB]/25 dark:bg-[#00504E]/35 border-2 border-[#276866] dark:border-[#93D2CF]'
                                  : 'bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/55 dark:border-white/12 hover:border-[#6C1530]/40'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-sm text-[#1C1B1C] dark:text-[#E6E1E2] truncate">
                                  {tkt.title}
                                </span>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {tkt.ticketNumber && (
                                    <span
                                      dir="ltr"
                                      className="px-2 py-0.5 rounded-full bg-white dark:bg-[#141314] border border-[#6C1530]/25 dark:border-[#FFB2BF]/30 font-mono text-[10px] font-extrabold text-[#6C1530] dark:text-[#FFB2BF]"
                                    >
                                      #{tkt.ticketNumber}
                                    </span>
                                  )}
                                  <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${stMeta.className}`}>
                                    {stMeta.label}
                                  </span>
                                </div>
                              </div>
                              <p className="font-mono text-xs text-[#554245] dark:text-[#DBC0C3] break-all">
                                {tkt.userName} · {tkt.userEmail || tkt.uid}
                              </p>
                              <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                                <span className="text-[#6C1530] dark:text-[#FFB2BF] truncate">
                                  {getTicketCategoryLabel(tkt.category, lang)}
                                </span>
                                <span className="shrink-0 font-mono tabular-nums text-[#276866] dark:text-[#93D2CF]">
                                  {formatNumber(tkt.description.length, lang)} {lang === 'ar' ? 'حرف' : 'ch'}
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Selected Ticket Conversation + Admin Close Control */}
                  <div className="rounded-3xl bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.12)] dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.55)] flex flex-col overflow-hidden min-h-[540px] max-h-[680px]">
                    {!selectedSupportTicket ? (
                      <div className="flex-1 flex items-center justify-center p-8 text-xs text-[#554245] dark:text-[#DBC0C3]">
                        {lang === 'ar' ? 'اختر تذكرة من القائمة لعرضها والرد عليها.' : 'Select a ticket to view and reply.'}
                      </div>
                    ) : (
                      <>
                        <div className="p-4 sm:p-5 border-b border-[#DBC0C3]/45 dark:border-white/10 bg-[#F7F2F3] dark:bg-[#201F20] flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1 min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-sm sm:text-base font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                                {selectedSupportTicket.title}
                              </h3>
                              {selectedSupportTicket.ticketNumber && (
                                <span
                                  dir="ltr"
                                  className="px-2.5 py-0.5 rounded-full bg-white dark:bg-[#141314] border border-[#6C1530]/30 dark:border-[#FFB2BF]/35 font-mono text-xs font-extrabold text-[#6C1530] dark:text-[#FFB2BF]"
                                >
                                  #{selectedSupportTicket.ticketNumber}
                                </span>
                              )}
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                                  getTicketStatusMeta(selectedSupportTicket.status, lang).className
                                }`}
                              >
                                {getTicketStatusMeta(selectedSupportTicket.status, lang).label}
                              </span>
                            </div>
                            <p className="text-xs text-[#554245] dark:text-[#DBC0C3] break-all">
                              {selectedSupportTicket.userName} ({selectedSupportTicket.userEmail || selectedSupportTicket.uid}) ·{' '}
                              {getTicketCategoryLabel(selectedSupportTicket.category, lang)}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {selectedSupportTicket.status === 'closed' ? (
                              <button
                                type="button"
                                disabled={updatingTicketStatus}
                                onClick={() => void handleToggleTicketStatus(selectedSupportTicket, 'open')}
                                className="min-h-[38px] px-4 rounded-full bg-[#AEEEEB] hover:bg-[#93e2de] dark:bg-[#00504E] dark:hover:bg-[#006966] text-[#2E6E6C] dark:text-[#93D2CF] text-xs font-bold flex items-center gap-1.5 disabled:opacity-60 transition-colors"
                              >
                                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">refresh</span>
                                <span>{lang === 'ar' ? 'إعادة فتح التذكرة' : 'Reopen Ticket'}</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={updatingTicketStatus}
                                onClick={() => void handleToggleTicketStatus(selectedSupportTicket, 'closed')}
                                className="min-h-[38px] px-4 rounded-full bg-[#FFDAD6] dark:bg-[#93000A]/45 text-[#93000A] dark:text-[#FFB4AB] text-xs font-bold flex items-center gap-1.5 hover:opacity-90 disabled:opacity-60"
                              >
                                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">power_settings_new</span>
                                <span>{lang === 'ar' ? 'إغلاق التذكرة' : 'Close Ticket'}</span>
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3">
                          {ticketMessages.map((msg) => {
                            const isAdminMsg = msg.senderRole === 'admin';
                            return (
                              <div
                                key={msg.id}
                                className={`flex flex-col ${isAdminMsg ? 'items-end' : 'items-start'} gap-1`}
                              >
                                <span className="text-[11px] font-bold text-[#554245] dark:text-[#DBC0C3] px-1">
                                  {isAdminMsg
                                    ? lang === 'ar'
                                      ? `أنت (المشرف)`
                                      : `You (Admin)`
                                    : msg.senderName}{' '}
                                  · {new Date(msg.createdAt).toLocaleString(lang === 'ar' ? 'ar-SA' : 'en-US')}
                                </span>
                                <div
                                  className={`max-w-[88%] rounded-2xl px-4 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                                    isAdminMsg
                                      ? 'bg-[#276866] dark:bg-[#00504E] text-white rounded-ee-sm shadow-xs'
                                      : 'bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/55 dark:border-white/12 text-[#1C1B1C] dark:text-[#E6E1E2] rounded-es-sm'
                                  }`}
                                >
                                  {msg.text}
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {selectedSupportTicket.status === 'closed' ? (
                          <div className="p-3.5 bg-[#F7F2F3] dark:bg-[#201F20] border-t border-[#DBC0C3]/45 dark:border-white/10 text-xs text-[#554245] dark:text-[#DBC0C3] flex items-center justify-center gap-2 font-semibold">
                            <span className="material-symbols-outlined text-[16px] text-[#6C1530] dark:text-[#FFB2BF]" aria-hidden="true">
                              lock
                            </span>
                            <span>
                              {lang === 'ar'
                                ? 'هذه التذكرة مغلقة. أعد فتحها إذا أردت إرسال رد جديد.'
                                : 'This ticket is closed. Reopen it to send another reply.'}
                            </span>
                          </div>
                        ) : (
                          <div className="bg-[#F7F2F3] dark:bg-[#201F20] border-t border-[#DBC0C3]/45 dark:border-white/10">
                            <div className="px-3.5 pt-3 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                              <input
                                type="text"
                                maxLength={240}
                                value={ticketAiHint}
                                onChange={(e) => setTicketAiHint(e.target.value)}
                                placeholder={
                                  lang === 'ar'
                                    ? 'توجيه اختياري للذكاء الاصطناعي (مثلاً: اعتذر وأكد إصلاح الميزة)'
                                    : 'Optional AI reply hint...'
                                }
                                className="flex-1 min-h-[38px] px-3.5 rounded-xl bg-white dark:bg-[#141314] border border-[#DBC0C3]/55 dark:border-white/12 text-[11px] text-[#1C1B1C] dark:text-[#E6E1E2]"
                              />
                              <button
                                type="button"
                                disabled={ticketAiDrafting}
                                onClick={() => void handleDraftTicketReplyAi()}
                                className="min-h-[38px] px-4 rounded-xl bg-[#6C1530]/12 dark:bg-[#FFB2BF]/15 text-[#6C1530] dark:text-[#FFB2BF] text-[11px] font-bold inline-flex items-center justify-center gap-1.5 hover:bg-[#6C1530]/20 disabled:opacity-60 shrink-0"
                              >
                                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">auto_awesome</span>
                                <span>
                                  {ticketAiDrafting
                                    ? lang === 'ar'
                                      ? 'جاري صياغة الرد...'
                                      : 'Drafting...'
                                    : lang === 'ar'
                                    ? 'اقتراح رد بالذكاء الاصطناعي'
                                    : 'Suggest AI Reply'}
                                </span>
                              </button>
                            </div>
                            <form
                              onSubmit={handleAdminReplySubmit}
                              className="p-3.5 flex items-center gap-2"
                            >
                              <input
                                type="text"
                                maxLength={3000}
                                value={adminReplyText}
                                onChange={(e) => setAdminReplyText(e.target.value)}
                                disabled={sendingAdminReply}
                                placeholder={lang === 'ar' ? 'اكتب رد المشرف المباشر هنا...' : 'Write admin reply...'}
                                className="flex-1 min-h-[42px] px-4 rounded-xl bg-white dark:bg-[#141314] border border-[#DBC0C3]/65 dark:border-white/15 text-xs text-[#1C1B1C] dark:text-[#E6E1E2] focus:outline-none focus:border-[#276866] dark:focus:border-[#93D2CF]"
                              />
                              <button
                                type="submit"
                                disabled={sendingAdminReply || !adminReplyText.trim()}
                                className="min-h-[42px] px-5 rounded-xl bg-[#276866] hover:bg-[#1e5351] dark:bg-[#93D2CF] dark:text-[#003736] text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 shrink-0 transition-colors"
                              >
                                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">send</span>
                                <span>{lang === 'ar' ? 'إرسال الرد' : 'Send Reply'}</span>
                              </button>
                            </form>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* TAB 4: CO-ADMINS ACCESS CONTROL & SEPARATED SCOPES (ROOT ADMIN ONLY) */}
        {activeTab === 'admins' && isRootAdmin && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
            <div className="rounded-3xl bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.12)] dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.55)] p-5 sm:p-6 space-y-4">
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-xl bg-[#AEEEEB] dark:bg-[#00504E] text-[#2E6E6C] dark:text-[#93D2CF] inline-flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">person_add</span>
                </span>
                <div className="min-w-0">
                  <h2 className="text-base font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                    {lang === 'ar' ? 'إضافة مشرف مساعد بصلاحيات منفصلة' : 'Add Scoped Co-Admin'}
                  </h2>
                  <p className="text-xs text-[#554245] dark:text-[#DBC0C3]">
                    {lang === 'ar'
                      ? 'حدّد الدور الجاهز أو اختر الأقسام المسموحة لكل مشرف على حدة.'
                      : 'Choose a role preset or toggle separated domain scopes individually.'}
                  </p>
                </div>
              </div>

              {adminActionNotice && (
                <div
                  className={`rounded-2xl px-4 py-3 text-xs font-semibold border ${
                    adminActionNotice.type === 'ok'
                      ? 'bg-[#AEEEEB]/55 dark:bg-[#00504E]/45 border-[#276866]/35 dark:border-[#93D2CF]/35 text-[#2E6E6C] dark:text-[#93D2CF]'
                      : 'bg-[#FFDAD6]/80 dark:bg-[#93000A]/35 border-[#BA1A1A]/35 text-[#93000A] dark:text-[#FFB4AB]'
                  }`}
                >
                  {adminActionNotice.text}
                </div>
              )}

              <form onSubmit={handleAddAdmin} className="space-y-3.5">
                <label className="block space-y-1.5">
                  <span className="block text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                    {lang === 'ar' ? 'معرّف المستخدم (User UID)' : 'User UID'}
                  </span>
                  <input
                    type="text"
                    required
                    dir="ltr"
                    value={newAdminUid}
                    onChange={(e) => setNewAdminUid(e.target.value)}
                    placeholder="e.g. 9xK3mP..."
                    className="w-full min-h-[42px] px-4 rounded-xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/65 dark:border-white/15 font-mono text-xs text-[#1C1B1C] dark:text-[#E6E1E2] focus:outline-none focus:border-[#276866] dark:focus:border-[#93D2CF]"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="block text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                    {lang === 'ar' ? 'البريد الإلكتروني الموثق' : 'Verified Email'}
                  </span>
                  <input
                    type="email"
                    required
                    dir="ltr"
                    value={newAdminEmail}
                    onChange={(e) => setNewAdminEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full min-h-[42px] px-4 rounded-xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/65 dark:border-white/15 text-xs text-[#1C1B1C] dark:text-[#E6E1E2] focus:outline-none focus:border-[#276866] dark:focus:border-[#93D2CF]"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="block text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                    {lang === 'ar' ? 'قالب الصلاحية (Role Preset)' : 'Role Preset'}
                  </span>
                  <select
                    value={newAdminPreset}
                    onChange={(e) => {
                      const nextPreset = e.target.value as AdminRolePreset;
                      setNewAdminPreset(nextPreset);
                      if (nextPreset !== 'custom') {
                        setNewAdminPerms(getPresetAdminPermissions(nextPreset));
                      }
                    }}
                    className="w-full min-h-[42px] px-4 rounded-xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/65 dark:border-white/15 text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2] focus:outline-none focus:border-[#276866] dark:focus:border-[#93D2CF]"
                  >
                    {ADMIN_ROLE_PRESETS.map((preset) => (
                      <option key={preset.id} value={preset.id}>
                        {lang === 'ar' ? preset.labelAr : preset.labelEn}
                      </option>
                    ))}
                    <option value="custom">
                      {lang === 'ar' ? 'تخصيص يدوي للصلاحيات' : 'Custom Scopes'}
                    </option>
                  </select>
                </label>

                <div className="space-y-2 pt-1">
                  <span className="block text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                    {lang === 'ar' ? 'نطاقات الصلاحية المنفصلة:' : 'Separated Domain Scopes:'}
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {ADMIN_PERMISSION_SCOPES.map((scope) => {
                      const checked = Boolean(newAdminPerms[scope.key]);
                      return (
                        <label
                          key={scope.key}
                          className={`p-2.5 rounded-xl border text-xs cursor-pointer transition-colors flex items-start gap-2 ${
                            checked
                              ? 'bg-[#AEEEEB]/30 dark:bg-[#00504E]/40 border-[#276866]/55 dark:border-[#93D2CF]/55'
                              : 'bg-[#F7F2F3] dark:bg-[#201F20] border-[#DBC0C3]/55 dark:border-white/12'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {
                              setNewAdminPreset('custom');
                              setNewAdminPerms((prev) => ({
                                ...prev,
                                [scope.key]: !prev[scope.key],
                              }));
                            }}
                            className="mt-0.5 rounded border-[#DBC0C3] text-[#276866] focus:ring-[#276866]"
                          />
                          <span className="min-w-0">
                            <span className="block font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                              {lang === 'ar' ? scope.labelAr : scope.labelEn}
                            </span>
                            <span className="block text-[10px] text-[#554245] dark:text-[#DBC0C3] leading-snug">
                              {lang === 'ar' ? scope.descAr : scope.descEn}
                            </span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={savingAdminRole}
                  className="w-full min-h-[44px] rounded-full bg-[#276866] hover:bg-[#1e5351] dark:bg-[#93D2CF] dark:text-[#003736] text-white text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-60 transition-colors"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">verified_user</span>
                  <span>
                    {savingAdminRole
                      ? lang === 'ar'
                        ? 'جاري الحفظ...'
                        : 'Saving...'
                      : lang === 'ar'
                      ? 'منح صلاحية المشرف'
                      : 'Grant Admin Role'}
                  </span>
                </button>
              </form>
            </div>

            <div className="rounded-3xl bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.12)] dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.55)] p-5 sm:p-6 space-y-4">
              <h2 className="text-base font-bold text-[#1C1B1C] dark:text-[#E6E1E2] flex items-center gap-2">
                <span className="material-symbols-outlined text-[20px] text-[#6C1530] dark:text-[#FFB2BF]" aria-hidden="true">
                  shield_person
                </span>
                <span>{lang === 'ar' ? 'قائمة المشرفين المعتمدين' : 'Authorized Admins'}</span>
              </h2>

              <div className="rounded-2xl bg-[#F8DCDF]/35 dark:bg-[#8A2D46]/25 border border-[#6C1530]/30 dark:border-[#FFB2BF]/30 p-4 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <p className="font-bold text-[#6C1530] dark:text-[#FFB2BF] truncate" dir="ltr">
                    {ROOT_ADMIN_EMAIL}
                  </p>
                  <p className="text-[11px] text-[#554245] dark:text-[#DBC0C3]">
                    {lang === 'ar' ? 'المشرف الرئيسي الدائم · جميع الصلاحيات (Tier 0)' : 'Permanent Root Administrator · Full Access'}
                  </p>
                </div>
                <span className="w-10 h-10 rounded-full bg-[#F8DCDF] dark:bg-[#8A2D46]/45 text-[#6C1530] dark:text-[#FFA8B9] inline-flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">verified_user</span>
                </span>
              </div>

              {adminRoles.length === 0 ? (
                <p className="text-xs text-[#554245] dark:text-[#DBC0C3] py-6 text-center">
                  {lang === 'ar' ? 'لا يوجد مشرفون مساعدون مضافون حالياً.' : 'No co-admins added yet.'}
                </p>
              ) : (
                <div className="space-y-3">
                  {adminRoles.map((role) => {
                    const isEditing = editingAdminUid === role.uid;
                    const activeScopeLabels = ADMIN_PERMISSION_SCOPES.filter((s) =>
                      role.permissions ? role.permissions[s.key] : DEFAULT_LEGACY_COADMIN_PERMISSIONS[s.key]
                    );
                    const presetMeta = ADMIN_ROLE_PRESETS.find((p) => p.id === role.rolePreset);
                    return (
                      <div
                        key={role.uid}
                        className={`rounded-2xl border p-4 space-y-3 text-xs ${
                          role.suspended
                            ? 'bg-[#FFDAD6]/35 dark:bg-[#93000A]/20 border-[#BA1A1A]/40'
                            : 'bg-[#F7F2F3] dark:bg-[#201F20] border-[#DBC0C3]/55 dark:border-white/12'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="font-bold text-[#1C1B1C] dark:text-[#E6E1E2] truncate" dir="ltr">
                                {role.email}
                              </p>
                              <span
                                className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                                  role.suspended
                                    ? 'bg-[#FFDAD6] dark:bg-[#93000A]/55 text-[#93000A] dark:text-[#FFB4AB]'
                                    : 'bg-[#AEEEEB] dark:bg-[#00504E] text-[#2E6E6C] dark:text-[#93D2CF]'
                                }`}
                              >
                                {role.suspended
                                  ? lang === 'ar'
                                    ? 'موقوف مؤقتاً'
                                    : 'Suspended'
                                  : presetMeta
                                  ? lang === 'ar'
                                    ? presetMeta.labelAr
                                    : presetMeta.labelEn
                                  : lang === 'ar'
                                  ? 'صلاحيات مخصصة'
                                  : 'Custom Scopes'}
                              </span>
                            </div>
                            <p className="text-[11px] text-[#554245] dark:text-[#DBC0C3] font-mono truncate" dir="ltr">
                              {role.uid}
                            </p>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                isEditing ? setEditingAdminUid(null) : handleStartEditAdmin(role)
                              }
                              className="h-9 px-3 rounded-xl bg-white dark:bg-[#141314] border border-[#DBC0C3]/65 dark:border-white/15 text-[#1C1B1C] dark:text-[#E6E1E2] text-[11px] font-bold hover:border-[#276866]"
                            >
                              {isEditing
                                ? lang === 'ar'
                                  ? 'إلغاء'
                                  : 'Cancel'
                                : lang === 'ar'
                                ? 'الصلاحيات'
                                : 'Scopes'}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleToggleAdminSuspend(role)}
                              title={role.suspended ? 'Reactivate' : 'Suspend'}
                              className="w-9 h-9 rounded-xl bg-white dark:bg-[#141314] border border-[#DBC0C3]/65 dark:border-white/15 text-[#554245] dark:text-[#DBC0C3] hover:text-[#6C1530] flex items-center justify-center"
                            >
                              <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                                {role.suspended ? 'play_circle' : 'pause_circle'}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleRemoveAdmin(role.uid)}
                              className="w-9 h-9 rounded-xl bg-[#FFDAD6] dark:bg-[#93000A]/45 text-[#93000A] dark:text-[#FFB4AB] hover:opacity-90 flex items-center justify-center"
                              aria-label="Remove co-admin"
                            >
                              <span className="material-symbols-outlined text-[17px]" aria-hidden="true">delete</span>
                            </button>
                          </div>
                        </div>

                        {!isEditing && (
                          <div className="flex flex-wrap gap-1.5">
                            {activeScopeLabels.length === 0 ? (
                              <span className="text-[11px] text-[#BA1A1A] dark:text-[#FFB4AB]">
                                {lang === 'ar' ? 'لا توجد صلاحيات مفعلة' : 'No scopes enabled'}
                              </span>
                            ) : (
                              activeScopeLabels.map((s) => (
                                <span
                                  key={s.key}
                                  className="px-2 py-0.5 rounded-md bg-white/90 dark:bg-[#141314] border border-[#DBC0C3]/55 dark:border-white/12 text-[10px] font-bold text-[#1C1B1C] dark:text-[#E6E1E2]"
                                >
                                  {lang === 'ar' ? s.labelAr : s.labelEn}
                                </span>
                              ))
                            )}
                          </div>
                        )}

                        {isEditing && (
                          <div className="pt-2 border-t border-[#DBC0C3]/45 dark:border-white/10 space-y-3">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                              {ADMIN_PERMISSION_SCOPES.map((scope) => {
                                const checked = Boolean(editingAdminPerms[scope.key]);
                                return (
                                  <label
                                    key={scope.key}
                                    className="p-2 rounded-xl bg-white dark:bg-[#141314] border border-[#DBC0C3]/55 dark:border-white/12 flex items-center gap-2 cursor-pointer"
                                  >
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={() => {
                                        setEditingAdminPreset('custom');
                                        setEditingAdminPerms((prev) => ({
                                          ...prev,
                                          [scope.key]: !prev[scope.key],
                                        }));
                                      }}
                                      className="rounded border-[#DBC0C3] text-[#276866] focus:ring-[#276866]"
                                    />
                                    <span className="font-bold text-[11px] text-[#1C1B1C] dark:text-[#E6E1E2]">
                                      {lang === 'ar' ? scope.labelAr : scope.labelEn}
                                    </span>
                                  </label>
                                );
                              })}
                            </div>

                            <label className="flex items-center gap-2 text-[11px] font-bold text-[#93000A] dark:text-[#FFB4AB] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={editingAdminSuspended}
                                onChange={(e) => setEditingAdminSuspended(e.target.checked)}
                                className="rounded border-[#BA1A1A] text-[#BA1A1A] focus:ring-[#BA1A1A]"
                              />
                              <span>
                                {lang === 'ar'
                                  ? 'تعليق حساب المشرف مؤقتاً (يمنع أي قراءة أو كتابة إدارية)'
                                  : 'Suspend co-admin account temporarily'}
                              </span>
                            </label>

                            <button
                              type="button"
                              disabled={savingAdminEdit}
                              onClick={() => void handleSaveAdminEdit(role.uid)}
                              className="w-full min-h-[38px] rounded-xl bg-[#276866] hover:bg-[#1e5351] dark:bg-[#93D2CF] dark:text-[#003736] text-white text-xs font-bold disabled:opacity-60"
                            >
                              {savingAdminEdit
                                ? lang === 'ar'
                                  ? 'جاري الحفظ...'
                                  : 'Saving...'
                                : lang === 'ar'
                                ? 'حفظ الصلاحيات المنفصلة'
                                : 'Save Separated Scopes'}
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
        {/* TAB: SURVEYS & SHAREABLE POLLS */}
        {activeTab === 'surveys' && (
          <AdminSurveysPanel lang={lang} onPreviewSurvey={(srv) => setPreviewSurvey(srv)} />
        )}
        {/* TAB: OFFICIAL STATIONERY & CALLIGRAPHY PRINT STUDIO */}
        {activeTab === 'stationery' && <AdminStationeryStudio lang={lang} />}

        {/* TAB: AI ASSISTANT DIRECTIVES, COMMANDS & TYPOGRAPHY */}
        {activeTab === 'aiAssistant' && (
          <div className="space-y-5">
            {aiConfigNotice && (
              <div
                className={`rounded-2xl px-4 py-3 text-xs font-semibold border ${
                  aiConfigNotice.type === 'ok'
                    ? 'bg-[#AEEEEB]/55 dark:bg-[#00504E]/45 border-[#276866]/35 dark:border-[#93D2CF]/35 text-[#2E6E6C] dark:text-[#93D2CF]'
                    : 'bg-[#FFDAD6]/80 dark:bg-[#93000A]/35 border-[#BA1A1A]/35 text-[#93000A] dark:text-[#FFB4AB]'
                }`}
              >
                {aiConfigNotice.text}
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Left Column: Directives & Commands */}
              <div className="lg:col-span-7 rounded-3xl bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.12)] dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.55)] p-5 sm:p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-10 h-10 rounded-xl bg-[#F8DCDF] dark:bg-[#8A2D46]/45 text-[#6C1530] dark:text-[#FFA8B9] inline-flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-[20px]" aria-hidden="true">psychology</span>
                    </span>
                    <div className="min-w-0">
                      <h2 className="text-base font-bold text-[#1C1B1C] dark:text-[#E6E1E2] truncate">
                        {lang === 'ar' ? 'توجيهات وأوامر الذكاء الاصطناعي' : 'AI Assistant Directives & Commands'}
                      </h2>
                      <p className="text-xs text-[#554245] dark:text-[#DBC0C3]">
                        {lang === 'ar'
                          ? 'أعطِ «رفيق نور الذكي» أوامر سلوكية، تنبيهات للمستخدمين، أو قواعد أسلوب يلتزم بها في جميع الردود.'
                          : 'Configure live directives, announcements, and behavioral commands applied to every AI response.'}
                      </p>
                    </div>
                  </div>

                  <label className="inline-flex items-center gap-2 cursor-pointer px-3.5 py-2 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/55 dark:border-white/12">
                    <input
                      type="checkbox"
                      checked={draftAiConfig.enabled}
                      onChange={(e) =>
                        setDraftAiConfig((prev) => ({ ...prev, enabled: e.target.checked }))
                      }
                      className="w-4 h-4 accent-[#276866]"
                    />
                    <span className="text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                      {draftAiConfig.enabled
                        ? lang === 'ar'
                          ? 'التوجيهات مفعّلة'
                          : 'Directives Active'
                        : lang === 'ar'
                        ? 'التوجيهات معطّلة'
                        : 'Directives Paused'}
                    </span>
                  </label>
                </div>

                {/* Structured Admin Commands */}
                <div className="space-y-3 rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/50 dark:border-white/10 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                      {lang === 'ar'
                        ? `قائمة الأوامر المباشرة (${formatNumber(draftAiConfig.quickCommands.length, lang)} / ١٠)`
                        : `Active Command Rules (${draftAiConfig.quickCommands.length}/10)`}
                    </p>
                    <span className="text-[11px] text-[#554245] dark:text-[#DBC0C3]">
                      {lang === 'ar' ? 'تُنفّذ كأوامر ملزمة للمساعد' : 'Applied directly to system prompt'}
                    </span>
                  </div>

                  {/* Quick Preset Command Chips */}
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      'رتّب الإجابة على شكل نقاط واضحة ومختصرة.',
                      'اذكر اسم السورة ورقم الآية بدقة عند الاستشهاد بالقرآن.',
                      'أضف تذكيراً لطيفاً بميزة تنزيل السور للهاتف عند السؤال عن الاستماع.',
                      'اختم الإجابة بدعاء قصير أو كلمة طيبة مناسبة للموضوع.',
                      'وجّه المستخدم لزر الدعم المباشر فوراً إذا كان سؤاله عن عطل فني.',
                    ].map((presetCmd) => {
                      const alreadyAdded = draftAiConfig.quickCommands.includes(presetCmd);
                      return (
                        <button
                          key={presetCmd}
                          type="button"
                          disabled={alreadyAdded || draftAiConfig.quickCommands.length >= 10}
                          onClick={() => handleAddQuickAiCommand(presetCmd)}
                          className={`px-3 py-1.5 rounded-full text-[11px] font-semibold border transition-all text-start ${
                            alreadyAdded
                              ? 'bg-[#AEEEEB]/55 dark:bg-[#00504E]/55 border-[#276866]/40 text-[#2E6E6C] dark:text-[#93D2CF] opacity-75'
                              : 'bg-white dark:bg-[#141314] border-[#DBC0C3]/65 dark:border-white/15 text-[#1C1B1C] dark:text-[#E6E1E2] hover:border-[#6C1530]'
                          }`}
                        >
                          + {presetCmd}
                        </button>
                      );
                    })}
                  </div>

                  {/* Custom Command Adder */}
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      maxLength={120}
                      value={newAiCommandInput}
                      onChange={(e) => setNewAiCommandInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddQuickAiCommand(newAiCommandInput);
                        }
                      }}
                      placeholder={
                        lang === 'ar'
                          ? 'اكتب أمراً مخصصاً (مثال: ابدأ الترحيب باسم التطبيق ونبّه على تحديث النسخة)...'
                          : 'Add custom command (e.g., Always highlight Surah numbers)...'
                      }
                      className="flex-1 min-w-0 min-h-[40px] px-3.5 rounded-xl bg-white dark:bg-[#141314] border border-[#DBC0C3]/65 dark:border-white/15 text-xs text-[#1C1B1C] dark:text-[#E6E1E2]"
                    />
                    <button
                      type="button"
                      disabled={!newAiCommandInput.trim() || draftAiConfig.quickCommands.length >= 10}
                      onClick={() => handleAddQuickAiCommand(newAiCommandInput)}
                      className="min-h-[40px] px-4 rounded-xl bg-[#276866] hover:bg-[#1e5351] dark:bg-[#93D2CF] dark:text-[#003736] text-white text-xs font-bold shrink-0 disabled:opacity-50"
                    >
                      {lang === 'ar' ? 'إضافة أمر' : 'Add'}
                    </button>
                  </div>

                  {/* Active Commands List */}
                  {draftAiConfig.quickCommands.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {draftAiConfig.quickCommands.map((cmd, idx) => (
                        <span
                          key={`${cmd}_${idx}`}
                          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#6C1530] dark:bg-[#8A2D46] text-white text-[11px] font-semibold shadow-xs"
                        >
                          <span>{cmd}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveQuickAiCommand(cmd)}
                            aria-label={lang === 'ar' ? 'حذف الأمر' : 'Remove command'}
                            className="w-4 h-4 rounded-full bg-white/20 hover:bg-white/35 flex items-center justify-center text-[11px] leading-none"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Arabic Directives Textarea */}
                <label className="block space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                      {lang === 'ar'
                        ? 'التوجيهات والأوامر التفصيلية (عربي)'
                        : 'Detailed Admin Directives (Arabic)'}
                    </span>
                    <span className="font-mono text-[11px] text-[#554245] dark:text-[#DBC0C3]">
                      {draftAiConfig.directivesAr.length} / 2500
                    </span>
                  </div>
                  <textarea
                    rows={5}
                    maxLength={2500}
                    value={draftAiConfig.directivesAr}
                    onChange={(e) =>
                      setDraftAiConfig((prev) => ({ ...prev, directivesAr: e.target.value }))
                    }
                    placeholder={
                      lang === 'ar'
                        ? 'اكتب هنا أي توجيهات أو أوامر تفصيلية يلتزم بها المساعد الذكي، مثل:\n- عند السؤال عن الميزات الجديدة اذكر إمكانية تنزيل السور مباشرة للهاتف.\n- خاطب المستخدم بأسلوب هادئ ومُشجع.\n- اجعل الفقرات قصيرة وواضحة.'
                        : 'Write custom instructions/commands for the Arabic AI assistant...'
                    }
                    className="w-full p-3.5 rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/65 dark:border-white/15 text-xs leading-relaxed text-[#1C1B1C] dark:text-[#E6E1E2] focus:outline-none focus:border-[#6C1530]"
                  />
                </label>

                {/* English Directives Textarea */}
                <label className="block space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                      {lang === 'ar'
                        ? 'التوجيهات والأوامر بالإنجليزية (اختياري)'
                        : 'Detailed Admin Directives (English — Optional)'}
                    </span>
                    <span className="font-mono text-[11px] text-[#554245] dark:text-[#DBC0C3]">
                      {draftAiConfig.directivesEn.length} / 2500
                    </span>
                  </div>
                  <textarea
                    rows={3}
                    maxLength={2500}
                    dir="ltr"
                    value={draftAiConfig.directivesEn}
                    onChange={(e) =>
                      setDraftAiConfig((prev) => ({ ...prev, directivesEn: e.target.value }))
                    }
                    placeholder="Optional English directives/instructions when users chat in English..."
                    className="w-full p-3.5 rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/65 dark:border-white/15 text-xs leading-relaxed text-[#1C1B1C] dark:text-[#E6E1E2] focus:outline-none focus:border-[#276866]"
                  />
                </label>
              </div>

              {/* Right Column: AI Typography Controls + Live Preview + Save */}
              <div className="lg:col-span-5 rounded-3xl bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.12)] dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.55)] p-5 sm:p-6 space-y-5">
                <div className="flex items-center gap-3">
                  <span className="w-10 h-10 rounded-xl bg-[#AEEEEB]/70 dark:bg-[#00504E]/55 text-[#276866] dark:text-[#93D2CF] inline-flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">text_fields</span>
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-[#1C1B1C] dark:text-[#E6E1E2] truncate">
                      {lang === 'ar' ? 'خط ومقروئية الذكاء الاصطناعي' : 'AI Assistant Typography'}
                    </h3>
                    <p className="text-xs text-[#554245] dark:text-[#DBC0C3]">
                      {lang === 'ar'
                        ? 'تحكم بنوع الخط وحجمه الافتراضي في محادثات «رفيق نور الذكي».'
                        : 'Set the default font family and reading scale inside Nour AI chat.'}
                    </p>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <p className="text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                    {lang === 'ar' ? 'نوع خط المحادثة:' : 'Chat Font Family:'}
                  </p>
                  <div className="space-y-2">
                    {AI_FONT_FAMILY_OPTIONS.map((fontOpt) => {
                      const active = draftAiConfig.fontFamily === fontOpt.id;
                      return (
                        <button
                          key={fontOpt.id}
                          type="button"
                          onClick={() =>
                            setDraftAiConfig((prev) => ({ ...prev, fontFamily: fontOpt.id }))
                          }
                          className={`w-full text-start p-3 rounded-2xl border transition-all space-y-1 ${
                            active
                              ? 'border-2 border-[#6C1530] dark:border-[#FFB2BF] bg-[#F8DCDF]/40 dark:bg-[#8A2D46]/25'
                              : 'border-[#DBC0C3]/55 dark:border-white/12 bg-[#F7F2F3] dark:bg-[#201F20] hover:border-[#6C1530]/45'
                          }`}
                        >
                          <p className={`text-sm font-bold text-[#1C1B1C] dark:text-[#E6E1E2] ${fontOpt.cssClass}`}>
                            {lang === 'ar' ? fontOpt.labelAr : fontOpt.labelEn}
                          </p>
                          <p className="text-[11px] text-[#554245] dark:text-[#DBC0C3]">
                            {lang === 'ar' ? fontOpt.descAr : fontOpt.descEn}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                    {lang === 'ar' ? 'حجم الخط الافتراضي:' : 'Default Font Scale:'}
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {AI_FONT_SCALE_OPTIONS.map((scaleOpt) => {
                      const active = draftAiConfig.fontScale === scaleOpt.id;
                      return (
                        <button
                          key={scaleOpt.id}
                          type="button"
                          onClick={() =>
                            setDraftAiConfig((prev) => ({ ...prev, fontScale: scaleOpt.id }))
                          }
                          className={`min-h-[40px] px-2.5 rounded-xl border text-xs font-bold transition-all ${
                            active
                              ? 'bg-[#276866] dark:bg-[#93D2CF] text-white dark:text-[#003736] border-transparent shadow-xs'
                              : 'bg-[#F7F2F3] dark:bg-[#201F20] border-[#DBC0C3]/55 dark:border-white/12 text-[#1C1B1C] dark:text-[#E6E1E2]'
                          }`}
                        >
                          {lang === 'ar' ? scaleOpt.labelAr : scaleOpt.labelEn}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Live Typography Preview Bubble */}
                <div className="space-y-2">
                  <p className="text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                    {lang === 'ar' ? 'معاينة حية لخط ردود المساعد:' : 'Live Assistant Typography Preview:'}
                  </p>
                  <div className="rounded-2xl border border-[#DBC0C3]/55 dark:border-white/12 bg-[#FDF8F9] dark:bg-[#141314] p-4 space-y-2.5">
                    <div
                      className={`${getAiFontClass(draftAiConfig.fontFamily)} ${getAiTextSizeClass(
                        draftAiConfig.fontScale
                      )} text-[#1C1B1C] dark:text-[#E6E1E2] space-y-2`}
                    >
                      <p className="font-bold text-[#6C1530] dark:text-[#FFB2BF]">
                        {lang === 'ar' ? 'فضل تلاوة القرآن وتدبره:' : 'Virtue of Reciting & Reflecting:'}
                      </p>
                      <p>
                        {lang === 'ar' ? 'قال الله تعالى:' : 'Allah says:'}{' '}
                        <span className="font-quran text-[#276866] dark:text-[#93D2CF] bg-[#AEEEEB]/35 dark:bg-[#00504E]/45 px-2 py-0.5 rounded-lg inline-block">
                          ﴿وَرَتِّلِ الْقُرْآنَ تَرْتِيلًا﴾
                        </span>
                      </p>
                      <ul className="space-y-1 ps-4 list-disc">
                        <li>
                          {lang === 'ar'
                            ? 'توضيح مريح للقراءة مع تباين متوازن بين العناوين والآيات.'
                            : 'Balanced spacing between headings, bullets, and Quranic text.'}
                        </li>
                      </ul>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={savingAiConfig}
                    onClick={() => void handleSaveAiConfig()}
                    className="flex-1 min-h-[46px] px-5 rounded-full bg-[#6C1530] hover:bg-[#8A2D46] dark:bg-[#FFB2BF] dark:text-[#620C29] text-white text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-60 shadow-sm transition-colors"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">check_circle</span>
                    <span>
                      {savingAiConfig
                        ? lang === 'ar'
                          ? 'جاري الحفظ...'
                          : 'Saving...'
                        : lang === 'ar'
                        ? 'حفظ وتطبيق التوجيهات والخط'
                        : 'Save & Apply Directives & Font'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDraftAiConfig(DEFAULT_AI_CONFIG)}
                    className="min-h-[46px] px-4 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/65 dark:border-white/15 text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2] hover:border-[#6C1530]/45"
                  >
                    {lang === 'ar' ? 'الافتراضي' : 'Reset'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB: OFFICIAL PLATFORMS LINKS EDITOR */}
        {activeTab === 'officialPlatforms' && (
          <div className="space-y-5">
            {platformsNotice && (
              <div
                className={`rounded-2xl px-4 py-3 text-xs font-semibold border ${
                  platformsNotice.type === 'ok'
                    ? 'bg-[#AEEEEB]/55 dark:bg-[#00504E]/45 border-[#276866]/35 dark:border-[#93D2CF]/35 text-[#2E6E6C] dark:text-[#93D2CF]'
                    : 'bg-[#FFDAD6]/80 dark:bg-[#93000A]/35 border-[#BA1A1A]/35 text-[#93000A] dark:text-[#FFB4AB]'
                }`}
              >
                {platformsNotice.text}
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Left Column: 6 Official Platforms URL Form */}
              <form
                onSubmit={(e) => void handleSaveOfficialPlatforms(e)}
                className="lg:col-span-7 rounded-3xl bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.12)] dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.55)] p-5 sm:p-6 space-y-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-10 h-10 rounded-xl bg-[#F8DCDF] dark:bg-[#8A2D46]/45 text-[#6C1530] dark:text-[#FFA8B9] inline-flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-[20px]" aria-hidden="true">share</span>
                    </span>
                    <div className="min-w-0">
                      <h2 className="text-base font-bold text-[#1C1B1C] dark:text-[#E6E1E2] truncate">
                        {lang === 'ar' ? 'إدارة روابط وأيقونات صفحاتنا الرسمية' : 'Manage Official Platforms'}
                      </h2>
                      <p className="text-xs text-[#554245] dark:text-[#DBC0C3]">
                        {lang === 'ar'
                          ? 'تحكم بالروابط، صورة أيقونة كل منصة، وإخفاء أو إظهار أي منصة بشكل فردي.'
                          : 'Edit URLs, customize each platform icon image, or hide any individual platform.'}
                      </p>
                    </div>
                  </div>

                  <label className="inline-flex items-center gap-2 cursor-pointer px-3.5 py-2 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/55 dark:border-white/12">
                    <input
                      type="checkbox"
                      checked={draftPlatforms.enabled}
                      onChange={(e) =>
                        setDraftPlatforms((prev) => ({ ...prev, enabled: e.target.checked }))
                      }
                      className="w-4 h-4 accent-[#276866]"
                    />
                    <span className="text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                      {draftPlatforms.enabled
                        ? lang === 'ar'
                          ? 'القسم ظاهر للجميع'
                          : 'Section Visible'
                        : lang === 'ar'
                        ? 'القسم مخفي بالكامل'
                        : 'Section Hidden'}
                    </span>
                  </label>
                </div>

                <div className="space-y-3.5">
                  {OFFICIAL_PLATFORMS_CATALOG.map((item) => {
                    const currentVal = draftPlatforms[item.urlField] || '';
                    const cleanTestUrl = sanitizeOfficialPlatformUrl(currentVal);
                    const currentIconVal = draftPlatforms[item.iconField] || '';
                    const isUploadedDataUrl = currentIconVal.startsWith('data:image/');
                    const isPlatformHidden = Boolean(draftPlatforms[item.hiddenField]);

                    return (
                      <div
                        key={item.key}
                        className={`rounded-2xl border p-4 space-y-3 transition-colors ${
                          isPlatformHidden
                            ? 'bg-[#F7F2F3]/60 dark:bg-[#201F20]/55 border-dashed border-[#BA1A1A]/40 dark:border-[#FFB4AB]/30'
                            : 'bg-[#F7F2F3]/90 dark:bg-[#201F20]/90 border-[#DBC0C3]/50 dark:border-white/10'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <OfficialPlatformLogo
                              platform={item.key}
                              customIconUrl={currentIconVal}
                              className="w-9 h-9 shrink-0"
                            />
                            <div className="min-w-0">
                              <span className="text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2] block">
                                {lang === 'ar' ? item.nameAr : item.nameEn}
                              </span>
                              <span className="text-[11px] font-medium text-[#554245] dark:text-[#DBC0C3]">
                                {isPlatformHidden
                                  ? lang === 'ar'
                                    ? 'مخفية عن المستخدمين'
                                    : 'Hidden from users'
                                  : lang === 'ar'
                                  ? 'ظاهرة في الحساب الشخصي'
                                  : 'Visible in profile'}
                              </span>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setDraftPlatforms((prev) => ({
                                  ...prev,
                                  [item.hiddenField]: !prev[item.hiddenField],
                                }))
                              }
                              className={`min-h-[36px] px-3 rounded-xl text-[11px] font-bold inline-flex items-center gap-1.5 border transition-colors ${
                                isPlatformHidden
                                  ? 'bg-[#AEEEEB]/70 dark:bg-[#00504E]/60 border-[#276866]/35 dark:border-[#93D2CF]/35 text-[#276866] dark:text-[#93D2CF]'
                                  : 'bg-[#FFDAD6]/70 dark:bg-[#93000A]/35 border-[#BA1A1A]/30 text-[#93000A] dark:text-[#FFB4AB]'
                              }`}
                            >
                              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                {isPlatformHidden ? 'visibility' : 'visibility_off'}
                              </span>
                              <span>
                                {isPlatformHidden
                                  ? lang === 'ar'
                                    ? 'إظهار المنصة'
                                    : 'Show'
                                  : lang === 'ar'
                                  ? 'إخفاء المنصة'
                                  : 'Hide'}
                              </span>
                            </button>

                            {cleanTestUrl && (
                              <a
                                href={cleanTestUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="min-h-[36px] px-3 rounded-xl bg-[#AEEEEB]/65 dark:bg-[#00504E]/55 text-[#276866] dark:text-[#93D2CF] text-[11px] font-bold inline-flex items-center gap-1 hover:brightness-95"
                              >
                                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">open_in_new</span>
                                <span>{lang === 'ar' ? 'تجربة' : 'Test'}</span>
                              </a>
                            )}

                            {currentVal && (
                              <button
                                type="button"
                                onClick={() =>
                                  setDraftPlatforms((prev) => ({ ...prev, [item.urlField]: '' }))
                                }
                                className="min-h-[36px] px-3 rounded-xl bg-white dark:bg-[#141314] border border-[#DBC0C3]/60 dark:border-white/15 text-[#93000A] dark:text-[#FFB4AB] text-[11px] font-bold hover:brightness-95"
                              >
                                {lang === 'ar' ? 'مسح الرابط' : 'Clear URL'}
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="space-y-1">
                          <label className="block text-[11px] font-bold text-[#554245] dark:text-[#DBC0C3]">
                            {lang === 'ar' ? 'رابط الصفحة الرسمي' : 'Official Page URL'}
                          </label>
                          <input
                            type="url"
                            dir="ltr"
                            maxLength={500}
                            value={currentVal}
                            onChange={(e) =>
                              setDraftPlatforms((prev) => ({
                                ...prev,
                                [item.urlField]: e.target.value,
                              }))
                            }
                            placeholder={item.placeholder}
                            className="w-full min-h-[42px] px-3.5 rounded-xl bg-white dark:bg-[#141314] border border-[#DBC0C3]/65 dark:border-white/15 text-xs text-[#1C1B1C] dark:text-[#E6E1E2] focus:outline-none focus:border-[#6C1530] dark:focus:border-[#FFB2BF]"
                          />
                        </div>

                        <div className="space-y-1.5 pt-1 border-t border-[#DBC0C3]/35 dark:border-white/8">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-[#554245] dark:text-[#DBC0C3]">
                              {lang === 'ar' ? 'صورة / أيقونة المنصة' : 'Custom Platform Icon / Photo'}
                            </span>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <label className="cursor-pointer min-h-[36px] px-3 rounded-xl bg-[#F8DCDF] dark:bg-[#8A2D46]/45 text-[#6C1530] dark:text-[#FFA8B9] text-[11px] font-bold inline-flex items-center gap-1.5 hover:brightness-95 transition-all">
                                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">upload_file</span>
                                <span>{lang === 'ar' ? 'رفع صورة' : 'Upload Photo'}</span>
                                <input
                                  type="file"
                                  accept="image/png,image/jpeg,image/webp"
                                  className="hidden"
                                  onChange={(e) => {
                                    const file = e.target.files?.[0] || null;
                                    void handleUploadPlatformIcon(item, file);
                                    e.currentTarget.value = '';
                                  }}
                                />
                              </label>

                              {currentIconVal && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDraftPlatforms((prev) => ({ ...prev, [item.iconField]: '' }))
                                  }
                                  className="min-h-[36px] px-3 rounded-xl bg-white dark:bg-[#141314] border border-[#DBC0C3]/60 dark:border-white/15 text-[11px] font-bold text-[#554245] dark:text-[#DBC0C3] hover:text-[#1C1B1C] dark:hover:text-white"
                                >
                                  {lang === 'ar' ? 'استعادة الأيقونة الافتراضية' : 'Use Default Icon'}
                                </button>
                              )}
                            </div>
                          </div>

                          {isUploadedDataUrl ? (
                            <p className="text-[11px] font-semibold text-[#276866] dark:text-[#93D2CF]">
                              {lang === 'ar'
                                ? 'يتم حالياً استخدام صورة مخصصة مرفوعة لهذه المنصة (اضغط «استعادة الأيقونة الافتراضية» للعودة لأيقونة نور البلورية).'
                                : 'Using custom uploaded photo for this platform.'}
                            </p>
                          ) : (
                            <input
                              type="url"
                              dir="ltr"
                              maxLength={120000}
                              value={currentIconVal}
                              onChange={(e) =>
                                setDraftPlatforms((prev) => ({
                                  ...prev,
                                  [item.iconField]: e.target.value,
                                }))
                              }
                              placeholder={
                                lang === 'ar'
                                  ? 'أو الصق رابط صورة https://... للأيقونة (اتركه فارغاً للأيقونة الافتراضية)'
                                  : 'Or paste custom icon image URL https://... (blank for default)'
                              }
                              className="w-full min-h-[40px] px-3.5 rounded-xl bg-white dark:bg-[#141314] border border-[#DBC0C3]/65 dark:border-white/15 text-xs text-[#1C1B1C] dark:text-[#E6E1E2] focus:outline-none focus:border-[#6C1530] dark:focus:border-[#FFB2BF]"
                            />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={savingPlatforms}
                    className="flex-1 min-h-[46px] px-5 rounded-full bg-[#6C1530] hover:bg-[#8A2D46] dark:bg-[#FFB2BF] dark:text-[#620C29] text-white text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-60 shadow-sm transition-colors"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">check_circle</span>
                    <span>
                      {savingPlatforms
                        ? lang === 'ar'
                          ? 'جاري الحفظ...'
                          : 'Saving...'
                        : lang === 'ar'
                        ? 'حفظ وتحديث المنصات'
                        : 'Save & Sync Platforms'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setDraftPlatforms(currentOfficialPlatforms || DEFAULT_OFFICIAL_PLATFORMS_CONFIG)
                    }
                    className="min-h-[46px] px-4 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/65 dark:border-white/15 text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2] hover:border-[#6C1530]/45"
                  >
                    {lang === 'ar' ? 'تراجع' : 'Reset'}
                  </button>
                </div>
              </form>

              {/* Right Column: Live Crystal Card Preview */}
              <div className="lg:col-span-5 space-y-3">
                <div className="rounded-3xl bg-white/85 dark:bg-[#1C1B1C]/86 backdrop-blur-xl border border-white/90 dark:border-white/12 shadow-[0_20px_50px_-12px_rgba(108,21,48,0.12)] dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.55)] p-5 space-y-3">
                  <div className="flex items-center gap-2.5">
                    <span className="w-8 h-8 rounded-xl bg-[#AEEEEB]/70 dark:bg-[#00504E]/55 text-[#276866] dark:text-[#93D2CF] inline-flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">visibility</span>
                    </span>
                    <div>
                      <h3 className="text-sm font-bold text-[#1C1B1C] dark:text-[#E6E1E2]">
                        {lang === 'ar' ? 'معاينة حية داخل الحساب الشخصي' : 'Live Profile Section Preview'}
                      </h3>
                      <p className="text-[11px] text-[#554245] dark:text-[#DBC0C3]">
                        {lang === 'ar'
                          ? 'المنصات المخفية لا تظهر للمستخدمين، والروابط الفارغة تظهر بحالة «قريباً».'
                          : 'Hidden platforms do not render for users; blank URLs display as Soon.'}
                      </p>
                    </div>
                  </div>
                </div>

                <OfficialPlatformsSection lang={lang} config={draftPlatforms} isPreview />
              </div>
            </div>
          </div>
        )}
          </div>
        </div>
      </main>

      {previewSurvey && (
        <SurveyResponderModal
          lang={lang}
          survey={previewSurvey}
          mode="app"
          defaultUserName={user?.displayName || ''}
          onClose={() => setPreviewSurvey(null)}
        />
      )}
    </div>
  );
};
