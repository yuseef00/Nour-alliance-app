import React from 'react';

export const CRYSTAL_MATERIAL_ICONS: Record<string, string> = {
  home: 'home',
  quran: 'menu_book',
  listen: 'headphones',
  library: 'library_music',
  worship: 'mosque',
  profile: 'person',
  tafsir: 'auto_stories',
  qibla: 'explore',
  adhkar: 'favorite',
  ruqyah: 'favorite',
  radios: 'radio',
  prayerTimes: 'schedule',
  prayer: 'mosque',
  downloads: 'download_for_offline',
  appDownload: 'install_mobile',
  tasbih: 'brightness_high',
  bookmarks: 'bookmark',
  mushaf_offline: 'menu_book',
  reciters: 'headphones',
  baqarah: 'menu_book',
  kahf: 'menu_book',
  yasin: 'menu_book',
  mulk: 'menu_book',
  assistant: 'auto_awesome',
  general: 'auto_awesome',
  dream: 'nights_stay',
  religious: 'menu_book',
  support: 'support_agent',
  technical: 'build',
  quran_audio: 'headphones',
  prayer_notifications: 'notifications_active',
  account_sync: 'cloud_sync',
  suggestion: 'lightbulb',
};

export function getCrystalSymbolName(key: string): string {
  return CRYSTAL_MATERIAL_ICONS[key] ?? 'auto_awesome';
}

interface CrystalSlotIconProps {
  iconKey?: string;
  iconName?: string;
  filled?: boolean;
  className?: string;
}

export const CrystalSlotIcon: React.FC<CrystalSlotIconProps> = ({
  iconKey,
  iconName,
  filled = false,
  className = 'text-[20px]',
}) => {
  const glyph = iconName ?? (iconKey ? getCrystalSymbolName(iconKey) : 'auto_awesome');
  return (
    <span
      aria-hidden="true"
      className={`material-symbols-outlined shrink-0 leading-none select-none ${
        filled ? 'material-symbol-filled' : ''
      } ${className}`}
    >
      {glyph}
    </span>
  );
};
