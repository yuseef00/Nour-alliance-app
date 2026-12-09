import React from 'react';
import { Capacitor } from '@capacitor/core';
import { ExternalLink, Pencil, Share2 } from 'lucide-react';
import { Language, OfficialPlatformKey, OfficialPlatformsConfig } from '../types/nour';
import { openExternalBrowserUrl } from '../services/nourNativeBridge';

export interface OfficialPlatformMeta {
  key: OfficialPlatformKey;
  urlField: keyof Pick<
    OfficialPlatformsConfig,
    'facebookUrl' | 'telegramUrl' | 'instagramUrl' | 'tiktokUrl' | 'whatsappUrl' | 'chachatUrl'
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
    nameAr: 'فيسبوك',
    nameEn: 'Facebook',
    placeholder: 'https://facebook.com/nourapp',
    accentBg: 'from-[#1877F2]/16 to-[#1877F2]/6 dark:from-[#1877F2]/28 dark:to-[#1877F2]/12',
    accentRing: 'border-[#1877F2]/25 dark:border-[#60A5FA]/30',
  },
  {
    key: 'telegram',
    urlField: 'telegramUrl',
    nameAr: 'تلجرام',
    nameEn: 'Telegram',
    placeholder: 'https://t.me/nourapp',
    accentBg: 'from-[#229ED9]/16 to-[#229ED9]/6 dark:from-[#229ED9]/28 dark:to-[#229ED9]/12',
    accentRing: 'border-[#229ED9]/25 dark:border-[#38BDF8]/30',
  },
  {
    key: 'instagram',
    urlField: 'instagramUrl',
    nameAr: 'انستغرام',
    nameEn: 'Instagram',
    placeholder: 'https://instagram.com/nourapp',
    accentBg: 'from-[#E1306C]/15 via-[#F77737]/10 to-[#833AB4]/12 dark:from-[#E1306C]/26 dark:to-[#833AB4]/16',
    accentRing: 'border-[#E1306C]/25 dark:border-[#F472B6]/30',
  },
  {
    key: 'tiktok',
    urlField: 'tiktokUrl',
    nameAr: 'تيك توك',
    nameEn: 'TikTok',
    placeholder: 'https://tiktok.com/@nourapp',
    accentBg: 'from-[#1C1B1C]/12 via-[#EE1D52]/8 to-[#69C9D0]/12 dark:from-white/15 dark:to-[#69C9D0]/16',
    accentRing: 'border-[#1C1B1C]/20 dark:border-white/20',
  },
  {
    key: 'whatsapp',
    urlField: 'whatsappUrl',
    nameAr: 'واتساب',
    nameEn: 'WhatsApp',
    placeholder: 'https://wa.me/1234567890',
    accentBg: 'from-[#25D366]/18 to-[#128C7E]/8 dark:from-[#25D366]/28 dark:to-[#128C7E]/15',
    accentRing: 'border-[#25D366]/25 dark:border-[#4ADE80]/30',
  },
  {
    key: 'chachat',
    urlField: 'chachatUrl',
    nameAr: 'ChaChat',
    nameEn: 'ChaChat',
    placeholder: 'https://chachat.app/nour',
    accentBg: 'from-[#7C3AED]/16 to-[#A855F7]/8 dark:from-[#7C3AED]/28 dark:to-[#A855F7]/15',
    accentRing: 'border-[#7C3AED]/25 dark:border-[#C084FC]/30',
  },
];

export function OfficialPlatformLogo({
  platform,
  className = 'w-7 h-7',
}: {
  platform: OfficialPlatformKey;
  className?: string;
}) {
  switch (platform) {
    case 'facebook':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <rect width="32" height="32" rx="10" fill="#1877F2" />
          <path
            fill="#FFFFFF"
            d="M21.2 17.5l.7-4.5h-4.3v-2.9c0-1.2.6-2.4 2.5-2.4H22V3.9s-1.8-.3-3.5-.3c-3.6 0-5.9 2.2-5.9 6.1V13h-4v4.5h4V29h5V17.5h3.6z"
          />
        </svg>
      );
    case 'telegram':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="tg-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#37AEE2" />
              <stop offset="100%" stopColor="#1E96C8" />
            </linearGradient>
          </defs>
          <rect width="32" height="32" rx="10" fill="url(#tg-grad)" />
          <path
            fill="#FFFFFF"
            d="M24.2 8.7L6.7 15.5c-1.2.5-1.2 1.2-.2 1.5l4.5 1.4 10.4-6.6c.5-.3.9-.1.5.2l-8.4 7.6-.3 4.6c.5 0 .7-.2 1-.5l2.3-2.2 4.8 3.5c.9.5 1.5.2 1.7-.8l3.1-14.5c.3-1.2-.5-1.7-1.9-1z"
          />
        </svg>
      );
    case 'instagram':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="ig-grad" x1="0" y1="1" x2="1" y2="0">
              <stop offset="0%" stopColor="#F58529" />
              <stop offset="50%" stopColor="#DD2A7B" />
              <stop offset="100%" stopColor="#515BD4" />
            </linearGradient>
          </defs>
          <rect width="32" height="32" rx="10" fill="url(#ig-grad)" />
          <rect x="7" y="7" width="18" height="18" rx="5.5" fill="none" stroke="#FFFFFF" strokeWidth="2.1" />
          <circle cx="16" cy="16" r="4.2" fill="none" stroke="#FFFFFF" strokeWidth="2.1" />
          <circle cx="21.5" cy="10.5" r="1.25" fill="#FFFFFF" />
        </svg>
      );
    case 'tiktok':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <rect width="32" height="32" rx="10" fill="#141314" />
          <path
            fill="#25F4EE"
            d="M21.2 10.7a5 5 0 0 1-2.9-3.9h-2.9v12.8a2.7 2.7 0 1 1-1.9-2.6v-3a5.7 5.7 0 1 0 4.9 5.6V13a7.8 7.8 0 0 0 4.4 1.4v-2.9c-.6 0-1.1-.3-1.6-.8z"
            transform="translate(-0.7,-0.5)"
          />
          <path
            fill="#FE2C55"
            d="M21.2 10.7a5 5 0 0 1-2.9-3.9h-2.9v12.8a2.7 2.7 0 1 1-1.9-2.6v-3a5.7 5.7 0 1 0 4.9 5.6V13a7.8 7.8 0 0 0 4.4 1.4v-2.9c-.6 0-1.1-.3-1.6-.8z"
            transform="translate(0.7,0.5)"
          />
          <path
            fill="#FFFFFF"
            d="M21.2 10.7a5 5 0 0 1-2.9-3.9h-2.9v12.8a2.7 2.7 0 1 1-1.9-2.6v-3a5.7 5.7 0 1 0 4.9 5.6V13a7.8 7.8 0 0 0 4.4 1.4v-2.9c-.6 0-1.1-.3-1.6-.8z"
          />
        </svg>
      );
    case 'whatsapp':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <rect width="32" height="32" rx="10" fill="#25D366" />
          <path
            fill="#FFFFFF"
            d="M16 6.2a9.7 9.7 0 0 0-8.4 14.5l-1.1 4.1 4.2-1.1a9.7 9.7 0 1 0 5.3-17.5zm0 17.7a7.9 7.9 0 0 1-4-.1l-.3-.2-2.5.7.7-2.4-.2-.3a8 8 0 1 1 6.3 12.3z"
          />
          <path
            fill="#FFFFFF"
            d="M20.3 18.2c-.2-.1-1.4-.7-1.6-.8-.2-.1-.4-.1-.6.1-.2.2-.7.8-.8.9-.1.2-.3.2-.5.1-.3-.1-1.1-.4-2.1-1.3-.8-.7-1.3-1.5-1.4-1.8-.2-.2 0-.4.1-.5.1-.1.2-.3.4-.4.1-.1.2-.2.3-.4.1-.1.1-.3.1-.4 0-.1-.6-1.4-.8-1.9-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.4.1-.7.3-.2.3-.9.9-.9 2.2s.9 2.5 1.1 2.7c.1.2 1.8 2.8 4.4 3.9.6.3 1.1.4 1.5.5.6.2 1.2.2 1.6.1.5-.1 1.4-.6 1.6-1.2.2-.6.2-1.1.1-1.2 0-.1-.2-.2-.5-.3z"
          />
        </svg>
      );
    case 'chachat':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="cc-grad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#7C3AED" />
              <stop offset="100%" stopColor="#4F46E5" />
            </linearGradient>
          </defs>
          <rect width="32" height="32" rx="10" fill="url(#cc-grad)" />
          <path
            fill="#FFFFFF"
            d="M16 7.4c-5 0-9 3.4-9 7.7 0 2.3 1.2 4.3 3.1 5.7l-.7 3.6 3.5-1.8c1 .3 2 .4 3.1.4 5 0 9-3.4 9-7.7S21 7.4 16 7.4z"
          />
          <circle cx="12.6" cy="15.1" r="1.35" fill="#6D28D9" />
          <circle cx="16" cy="15.1" r="1.35" fill="#6D28D9" />
          <circle cx="19.4" cy="15.1" r="1.35" fill="#6D28D9" />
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
  if (!config.enabled && !isPreview && !onEditInAdmin) {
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
          {!config.enabled && (isPreview || onEditInAdmin) && (
            <span className="text-[11px] font-bold text-[#93000A] dark:text-[#FFB4AB]">
              {lang === 'ar' ? 'مخفي عن المستخدمين' : 'Hidden from users'}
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

      <div className="grid grid-cols-3 gap-2.5 sm:gap-3.5">
        {OFFICIAL_PLATFORMS_CATALOG.map((item) => {
          const url = (config[item.urlField] || '').trim();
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
                className="group min-h-[104px] sm:min-h-[112px] p-3 rounded-2xl border border-[#DBC0C3]/45 dark:border-white/12 bg-[#FDF8F9]/90 dark:bg-[#201F20]/90 hover:border-[#6C1530]/45 dark:hover:border-[#FFB2BF]/45 hover:-translate-y-0.5 active:scale-[0.98] transition-all flex flex-col items-center justify-center gap-2 shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6C1530] dark:focus-visible:ring-[#FFB2BF]"
              >
                <span
                  className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${item.accentBg} border ${item.accentRing} flex items-center justify-center shadow-xs group-hover:scale-105 transition-transform`}
                >
                  <OfficialPlatformLogo platform={item.key} className="w-8 h-8" />
                </span>
                <span className="text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2] flex items-center gap-1 whitespace-nowrap">
                  <span>{label}</span>
                  <ExternalLink className="w-3 h-3 opacity-45 group-hover:opacity-90 transition-opacity" aria-hidden="true" />
                </span>
              </a>
            );
          }

          return (
            <div
              key={item.key}
              aria-label={`${label} - ${lang === 'ar' ? 'قريباً' : 'Soon'}`}
              className="min-h-[104px] sm:min-h-[112px] p-3 rounded-2xl border border-[#DBC0C3]/30 dark:border-white/8 bg-[#F7F2F3]/75 dark:bg-[#201F20]/55 flex flex-col items-center justify-center gap-1.5 opacity-65"
            >
              <span
                className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${item.accentBg} border ${item.accentRing} flex items-center justify-center grayscale-[35%]`}
              >
                <OfficialPlatformLogo platform={item.key} className="w-8 h-8" />
              </span>
              <span className="text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2] whitespace-nowrap">
                {label}
              </span>
              <span className="text-[10px] font-medium text-[#554245] dark:text-[#DBC0C3]">
                {lang === 'ar' ? 'قريباً' : 'Soon'}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
};
