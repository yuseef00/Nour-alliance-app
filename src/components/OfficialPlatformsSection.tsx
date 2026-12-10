import React from 'react';
import { Capacitor } from '@capacitor/core';
import { ExternalLink, EyeOff, Pencil, Share2 } from 'lucide-react';
import { Language, OfficialPlatformKey, OfficialPlatformsConfig } from '../types/nour';
import { openExternalBrowserUrl } from '../services/nourNativeBridge';
import { sanitizeOfficialPlatformIconUrl } from '../services/firebase';

export interface OfficialPlatformMeta {
  key: OfficialPlatformKey;
  urlField: keyof Pick<
    OfficialPlatformsConfig,
    'facebookUrl' | 'telegramUrl' | 'instagramUrl' | 'tiktokUrl' | 'whatsappUrl' | 'chachatUrl'
  >;
  hiddenField: keyof Pick<
    OfficialPlatformsConfig,
    'facebookHidden' | 'telegramHidden' | 'instagramHidden' | 'tiktokHidden' | 'whatsappHidden' | 'chachatHidden'
  >;
  iconField: keyof Pick<
    OfficialPlatformsConfig,
    'facebookIconUrl' | 'telegramIconUrl' | 'instagramIconUrl' | 'tiktokIconUrl' | 'whatsappIconUrl' | 'chachatIconUrl'
  >;
  nameAr: string;
  nameEn: string;
  placeholder: string;
  accentBg: string;
  accentRing: string;
}

export const OFFICIAL_PLATFORMS_CATALOG: readonly OfficialPlatformMeta[] = [
  {
    key: 'facebook',
    urlField: 'facebookUrl',
    hiddenField: 'facebookHidden',
    iconField: 'facebookIconUrl',
    nameAr: 'فيسبوك',
    nameEn: 'Facebook',
    placeholder: 'https://facebook.com/nourapp',
    accentBg: 'from-[#1877F2]/16 to-[#1877F2]/6 dark:from-[#1877F2]/28 dark:to-[#1877F2]/12',
    accentRing: 'border-[#1877F2]/25 dark:border-[#60A5FA]/30',
  },
  {
    key: 'telegram',
    urlField: 'telegramUrl',
    hiddenField: 'telegramHidden',
    iconField: 'telegramIconUrl',
    nameAr: 'تلجرام',
    nameEn: 'Telegram',
    placeholder: 'https://t.me/nourapp',
    accentBg: 'from-[#229ED9]/16 to-[#229ED9]/6 dark:from-[#229ED9]/28 dark:to-[#229ED9]/12',
    accentRing: 'border-[#229ED9]/25 dark:border-[#38BDF8]/30',
  },
  {
    key: 'instagram',
    urlField: 'instagramUrl',
    hiddenField: 'instagramHidden',
    iconField: 'instagramIconUrl',
    nameAr: 'انستغرام',
    nameEn: 'Instagram',
    placeholder: 'https://instagram.com/nourapp',
    accentBg: 'from-[#E1306C]/15 via-[#F77737]/10 to-[#833AB4]/12 dark:from-[#E1306C]/26 dark:to-[#833AB4]/16',
    accentRing: 'border-[#E1306C]/25 dark:border-[#F472B6]/30',
  },
  {
    key: 'tiktok',
    urlField: 'tiktokUrl',
    hiddenField: 'tiktokHidden',
    iconField: 'tiktokIconUrl',
    nameAr: 'تيك توك',
    nameEn: 'TikTok',
    placeholder: 'https://tiktok.com/@nourapp',
    accentBg: 'from-[#1C1B1C]/12 via-[#EE1D52]/8 to-[#69C9D0]/12 dark:from-white/15 dark:to-[#69C9D0]/16',
    accentRing: 'border-[#1C1B1C]/20 dark:border-white/20',
  },
  {
    key: 'whatsapp',
    urlField: 'whatsappUrl',
    hiddenField: 'whatsappHidden',
    iconField: 'whatsappIconUrl',
    nameAr: 'واتساب',
    nameEn: 'WhatsApp',
    placeholder: 'https://wa.me/1234567890',
    accentBg: 'from-[#25D366]/18 to-[#128C7E]/8 dark:from-[#25D366]/28 dark:to-[#128C7E]/15',
    accentRing: 'border-[#25D366]/25 dark:border-[#4ADE80]/30',
  },
  {
    key: 'chachat',
    urlField: 'chachatUrl',
    hiddenField: 'chachatHidden',
    iconField: 'chachatIconUrl',
    nameAr: 'ChaChat',
    nameEn: 'ChaChat',
    placeholder: 'https://chachat.app/nour',
    accentBg: 'from-[#1E6091]/15 to-[#38BDF8]/8 dark:from-[#38BDF8]/22 dark:to-[#0B3C6D]/18',
    accentRing: 'border-[#1D70B8]/25 dark:border-[#38BDF8]/30',
  },
];

const PLATFORM_LABELS: Record<OfficialPlatformKey, string> = {
  facebook: 'فيسبوك',
  telegram: 'تلجرام',
  instagram: 'انستغرام',
  tiktok: 'تيك توك',
  whatsapp: 'واتساب',
  chachat: 'ChaChat',
};

export function OfficialPlatformLogo({
  platform,
  customIconUrl,
  className = 'w-12 h-12',
}: {
  platform: OfficialPlatformKey;
  customIconUrl?: string;
  className?: string;
}) {
  const uid = React.useId().replace(/:/g, '');
  const cleanCustomUrl = sanitizeOfficialPlatformIconUrl(customIconUrl);
  const [imgFailed, setImgFailed] = React.useState(false);

  React.useEffect(() => {
    setImgFailed(false);
  }, [cleanCustomUrl]);

  if (cleanCustomUrl && !imgFailed) {
    return (
      <img
        src={cleanCustomUrl}
        alt={PLATFORM_LABELS[platform]}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${className} rounded-2xl object-cover shadow-xs`}
      />
    );
  }

  switch (platform) {
    case 'facebook':
      return (
        <svg viewBox="0 0 64 64" className={className} role="img" aria-label="فيسبوك">
          <defs>
            <linearGradient id={`fb-grad-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#4A90E2" />
              <stop offset="55%" stopColor="#1877F2" />
              <stop offset="100%" stopColor="#0D47A1" />
            </linearGradient>
          </defs>
          <rect x="4" y="4" width="56" height="56" rx="16" fill={`url(#fb-grad-${uid})`} />
          <rect x="5.5" y="5.5" width="53" height="53" rx="14.5" fill="none" stroke="#FFFFFF" strokeOpacity="0.35" strokeWidth="1.5" />
          <path
            d="M36.5 52V34.5H42.2L43.1 27.8H36.5V23.5C36.5 21.5 37.1 20.2 39.9 20.2H43.3V14.2C42.7 14.1 40.6 14 38.2 14C33.1 14 29.6 17.1 29.6 22.8V27.8H24V34.5H29.6V52H36.5Z"
            fill="#FFFFFF"
          />
        </svg>
      );
    case 'telegram':
      return (
        <svg viewBox="0 0 64 64" className={className} role="img" aria-label="تلجرام">
          <defs>
            <linearGradient id={`tg-grad-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#5BC8FA" />
              <stop offset="55%" stopColor="#2AABEE" />
              <stop offset="100%" stopColor="#1B7FBB" />
            </linearGradient>
          </defs>
          <rect x="4" y="4" width="56" height="56" rx="16" fill={`url(#tg-grad-${uid})`} />
          <rect x="5.5" y="5.5" width="53" height="53" rx="14.5" fill="none" stroke="#FFFFFF" strokeOpacity="0.35" strokeWidth="1.5" />
          <path
            d="M46.8 18.4L16.2 30.2C14.1 31 14.1 32.2 15.8 32.7L23.6 35.1L41.8 23.6C42.7 23.1 43.5 23.4 42.8 24L28.1 37.3L27.5 45.6C28.3 45.6 28.7 45.2 29.2 44.7L33.1 40.9L41.1 46.8C42.6 47.6 43.6 47.2 44 45.4L49.2 20.9C49.7 18.7 48.4 17.7 46.8 18.4Z"
            fill="#FFFFFF"
          />
        </svg>
      );
    case 'instagram':
      return (
        <svg viewBox="0 0 64 64" className={className} role="img" aria-label="انستغرام">
          <defs>
            <linearGradient id={`ig-grad-${uid}`} x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#FEDA75" />
              <stop offset="35%" stopColor="#FA7E1E" />
              <stop offset="68%" stopColor="#D62976" />
              <stop offset="100%" stopColor="#962FBF" />
            </linearGradient>
          </defs>
          <rect x="4" y="4" width="56" height="56" rx="16" fill={`url(#ig-grad-${uid})`} />
          <rect x="5.5" y="5.5" width="53" height="53" rx="14.5" fill="none" stroke="#FFFFFF" strokeOpacity="0.35" strokeWidth="1.5" />
          <rect x="17" y="17" width="30" height="30" rx="9" fill="none" stroke="#FFFFFF" strokeWidth="3.2" />
          <circle cx="32" cy="32" r="7.5" fill="none" stroke="#FFFFFF" strokeWidth="3.2" />
          <circle cx="41.2" cy="22.8" r="2.1" fill="#FFFFFF" />
        </svg>
      );
    case 'tiktok':
      return (
        <svg viewBox="0 0 64 64" className={className} role="img" aria-label="تيك توك">
          <defs>
            <linearGradient id={`tt-grad-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#27272A" />
              <stop offset="100%" stopColor="#09090B" />
            </linearGradient>
          </defs>
          <rect x="4" y="4" width="56" height="56" rx="16" fill={`url(#tt-grad-${uid})`} />
          <rect x="5.5" y="5.5" width="53" height="53" rx="14.5" fill="none" stroke="#FFFFFF" strokeOpacity="0.22" strokeWidth="1.5" />
          <path
            d="M37.5 16H32.5V36.8C32.5 39.6 30.2 41.8 27.4 41.8C24.6 41.8 22.3 39.5 22.3 36.7C22.3 33.9 24.6 31.6 27.4 31.6C28 31.6 28.6 31.7 29.1 31.9V26.7C28.5 26.6 28 26.5 27.4 26.5C21.8 26.5 17.2 31.1 17.2 36.7C17.2 42.3 21.8 46.9 27.4 46.9C33 46.9 37.6 42.3 37.6 36.7V26.1C39.8 27.7 42.5 28.6 45.4 28.6V23.5C41.2 23.5 37.5 20.1 37.5 16Z"
            fill="#25F4EE"
            transform="translate(-1.5, -1.2)"
          />
          <path
            d="M37.5 16H32.5V36.8C32.5 39.6 30.2 41.8 27.4 41.8C24.6 41.8 22.3 39.5 22.3 36.7C22.3 33.9 24.6 31.6 27.4 31.6C28 31.6 28.6 31.7 29.1 31.9V26.7C28.5 26.6 28 26.5 27.4 26.5C21.8 26.5 17.2 31.1 17.2 36.7C17.2 42.3 21.8 46.9 27.4 46.9C33 46.9 37.6 42.3 37.6 36.7V26.1C39.8 27.7 42.5 28.6 45.4 28.6V23.5C41.2 23.5 37.5 20.1 37.5 16Z"
            fill="#FE2C55"
            transform="translate(1.5, 1.2)"
          />
          <path
            d="M37.5 16H32.5V36.8C32.5 39.6 30.2 41.8 27.4 41.8C24.6 41.8 22.3 39.5 22.3 36.7C22.3 33.9 24.6 31.6 27.4 31.6C28 31.6 28.6 31.7 29.1 31.9V26.7C28.5 26.6 28 26.5 27.4 26.5C21.8 26.5 17.2 31.1 17.2 36.7C17.2 42.3 21.8 46.9 27.4 46.9C33 46.9 37.6 42.3 37.6 36.7V26.1C39.8 27.7 42.5 28.6 45.4 28.6V23.5C41.2 23.5 37.5 20.1 37.5 16Z"
            fill="#FFFFFF"
          />
        </svg>
      );
    case 'whatsapp':
      return (
        <svg viewBox="0 0 64 64" className={className} role="img" aria-label="واتساب">
          <defs>
            <linearGradient id={`wa-grad-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#5DF07A" />
              <stop offset="55%" stopColor="#25D366" />
              <stop offset="100%" stopColor="#128C7E" />
            </linearGradient>
          </defs>
          <rect x="4" y="4" width="56" height="56" rx="16" fill={`url(#wa-grad-${uid})`} />
          <rect x="5.5" y="5.5" width="53" height="53" rx="14.5" fill="none" stroke="#FFFFFF" strokeOpacity="0.35" strokeWidth="1.5" />
          <path
            d="M32 16C23.2 16 16 23.1 16 31.8C16 34.9 16.9 37.9 18.5 40.4L16.5 47.6L23.9 45.7C26.3 47 29.1 47.7 32 47.7C40.8 47.7 48 40.6 48 31.8C48 23.1 40.8 16 32 16ZM40.9 38.4C40.5 39.5 38.7 40.4 37.7 40.5C36.8 40.6 35.6 40.7 32.5 39.4C28.1 37.6 25.3 33.1 25.1 32.8C24.9 32.5 23.3 30.4 23.3 28.2C23.3 26 24.4 24.9 24.9 24.4C25.3 24 25.8 23.9 26.2 23.9H27.1C27.4 23.9 27.9 23.8 28.3 24.8C28.7 25.8 29.8 28.5 29.9 28.8C30.1 29.1 30.2 29.4 30 29.8C29.8 30.2 29.6 30.4 29.3 30.8C28.9 31.2 28.6 31.5 28.3 31.8C28 32.1 27.7 32.4 28 33C28.4 33.6 29.6 35.6 31.5 37.3C33.9 39.4 35.9 40.1 36.5 40.4C37.1 40.7 37.5 40.6 37.8 40.2C38.2 39.8 39.3 38.5 39.7 37.9C40.1 37.3 40.5 37.4 41 37.6C41.5 37.8 44.3 39.2 44.8 39.4C45.3 39.7 45.7 39.8 45.8 40.1C45.9 40.4 45.9 41.7 45.5 42.8Z"
            fill="#FFFFFF"
          />
        </svg>
      );
    case 'chachat':
      return (
        <svg viewBox="0 0 64 64" className={className} role="img" aria-label="ChaChat">
          <defs>
            <linearGradient id={`chachat-frame-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#1E6091" />
              <stop offset="55%" stopColor="#0B3C6D" />
              <stop offset="100%" stopColor="#062343" />
            </linearGradient>
            <linearGradient id={`chachat-c-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#38BDF8" />
              <stop offset="50%" stopColor="#1D70B8" />
              <stop offset="100%" stopColor="#0B3C6D" />
            </linearGradient>
          </defs>
          <rect x="4" y="4" width="56" height="56" rx="16" fill="#FDF8F9" />
          <rect x="8" y="8" width="48" height="48" rx="14" fill="none" stroke={`url(#chachat-frame-${uid})`} strokeWidth="5.5" />
          <path
            d="M40.5 23.2A12.5 12.5 0 1 0 40.5 40.8"
            fill="none"
            stroke={`url(#chachat-c-${uid})`}
            strokeWidth="7"
            strokeLinecap="round"
          />
          <circle cx="43.5" cy="19.5" r="3" fill="#0B3C6D" />
        </svg>
      );
  }
}

interface OfficialPlatformsSectionProps {
  lang: Language;
  config: OfficialPlatformsConfig;
  isPreview?: boolean;
  onEditInAdmin?: () => void;
}

export const OfficialPlatformsSection: React.FC<OfficialPlatformsSectionProps> = ({
  lang,
  config,
  isPreview = false,
  onEditInAdmin,
}) => {
  const showAdminState = Boolean(isPreview || onEditInAdmin);
  const visiblePlatforms = showAdminState
    ? OFFICIAL_PLATFORMS_CATALOG
    : OFFICIAL_PLATFORMS_CATALOG.filter((item) => !config[item.hiddenField]);

  if (!showAdminState && (!config.enabled || visiblePlatforms.length === 0)) {
    return null;
  }

  const handleOpenPlatform = (e: React.MouseEvent<HTMLAnchorElement>, url: string) => {
    if (isPreview) {
      e.preventDefault();
      return;
    }
    if (Capacitor.isNativePlatform()) {
      e.preventDefault();
      void openExternalBrowserUrl(url);
    }
  };

  const gridClass =
    visiblePlatforms.length === 1
      ? 'grid grid-cols-1 max-w-[180px] mx-auto gap-2.5 sm:gap-3.5'
      : visiblePlatforms.length === 2
      ? 'grid grid-cols-2 gap-2.5 sm:gap-3.5'
      : 'grid grid-cols-3 gap-2.5 sm:gap-3.5';

  return (
    <section
      aria-label={lang === 'ar' ? 'صفحاتنا الرسمية' : 'Our Official Platforms'}
      className="crystal-card card-lift rounded-3xl border border-white/90 dark:border-white/12 p-5 sm:p-6 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-9 h-9 rounded-full bg-[#F8DCDF] dark:bg-[#8A2D46]/40 text-[#6C1530] dark:text-[#FFB2BF] flex items-center justify-center shrink-0">
            <Share2 className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <h3 className="text-base font-bold text-[#1C1B1C] dark:text-[#E6E1E2] truncate">
              {lang === 'ar' ? 'صفحاتنا الرسمية' : 'Our Official Platforms'}
            </h3>
            <p className="text-[11px] font-medium text-[#554245] dark:text-[#DBC0C3]">
              {lang === 'ar'
                ? 'تابع منصات نور الرسمية للتحديثات والورد اليومي'
                : 'Follow official Nour channels for updates & daily reminders'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!config.enabled && showAdminState && (
            <span className="text-[11px] font-bold text-[#93000A] dark:text-[#FFB4AB]">
              {lang === 'ar' ? 'القسم مخفي' : 'Section hidden'}
            </span>
          )}
          {onEditInAdmin && (
            <button
              type="button"
              onClick={onEditInAdmin}
              className="min-h-[38px] px-3.5 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/60 dark:border-white/15 text-xs font-bold text-[#6C1530] dark:text-[#FFB2BF] flex items-center gap-1.5 hover:bg-[#F8DCDF]/60 dark:hover:bg-white/10 transition-colors"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>{lang === 'ar' ? 'تحديث الروابط' : 'Edit Links'}</span>
            </button>
          )}
        </div>
      </div>

      <div className={gridClass}>
        {visiblePlatforms.map((item) => {
          const url = (config[item.urlField] || '').trim();
          const customIcon = config[item.iconField] || '';
          const isHidden = Boolean(config[item.hiddenField]);
          const label = lang === 'ar' ? item.nameAr : item.nameEn;

          if (url) {
            return (
              <a
                key={item.key}
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => handleOpenPlatform(e, url)}
                aria-label={label}
                className={`group min-h-[104px] sm:min-h-[112px] p-3 rounded-2xl border transition-all flex flex-col items-center justify-center gap-2 shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6C1530] dark:focus-visible:ring-[#FFB2BF] ${
                  isHidden
                    ? 'border-dashed border-[#BA1A1A]/45 dark:border-[#FFB4AB]/35 bg-[#F7F2F3]/60 dark:bg-[#201F20]/50 opacity-55'
                    : 'border-[#DBC0C3]/45 dark:border-white/12 bg-[#FDF8F9]/90 dark:bg-[#201F20]/90 hover:border-[#6C1530]/45 dark:hover:border-[#FFB2BF]/45 hover:-translate-y-0.5 active:scale-[0.98]'
                }`}
              >
                <span className="flex items-center justify-center drop-shadow-sm group-hover:scale-105 transition-transform">
                  <OfficialPlatformLogo
                    platform={item.key}
                    customIconUrl={customIcon}
                    className="w-13 h-13 sm:w-14 sm:h-14"
                  />
                </span>
                <span className="text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2] flex items-center gap-1 whitespace-nowrap">
                  <span>{label}</span>
                  {isHidden ? (
                    <EyeOff className="w-3 h-3 text-[#93000A] dark:text-[#FFB4AB]" aria-hidden="true" />
                  ) : (
                    <ExternalLink className="w-3 h-3 opacity-45 group-hover:opacity-90 transition-opacity" aria-hidden="true" />
                  )}
                </span>
                {isHidden && showAdminState && (
                  <span className="text-[10px] font-bold text-[#93000A] dark:text-[#FFB4AB]">
                    {lang === 'ar' ? 'مخفية' : 'Hidden'}
                  </span>
                )}
              </a>
            );
          }

          return (
            <div
              key={item.key}
              aria-label={`${label} - ${lang === 'ar' ? 'قريباً' : 'Soon'}`}
              className={`min-h-[104px] sm:min-h-[112px] p-3 rounded-2xl border flex flex-col items-center justify-center gap-1.5 ${
                isHidden
                  ? 'border-dashed border-[#BA1A1A]/45 dark:border-[#FFB4AB]/35 bg-[#F7F2F3]/50 dark:bg-[#201F20]/40 opacity-50'
                  : 'border-[#DBC0C3]/30 dark:border-white/8 bg-[#F7F2F3]/75 dark:bg-[#201F20]/55 opacity-70'
              }`}
            >
              <span className="flex items-center justify-center grayscale-[30%]">
                <OfficialPlatformLogo
                  platform={item.key}
                  customIconUrl={customIcon}
                  className="w-13 h-13 sm:w-14 sm:h-14"
                />
              </span>
              <span className="text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2] whitespace-nowrap">
                {label}
              </span>
              <span className={`text-[10px] font-medium ${isHidden ? 'text-[#93000A] dark:text-[#FFB4AB] font-bold' : 'text-[#554245] dark:text-[#DBC0C3]'}`}>
                {isHidden ? (lang === 'ar' ? 'مخفية' : 'Hidden') : lang === 'ar' ? 'قريباً' : 'Soon'}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
};
