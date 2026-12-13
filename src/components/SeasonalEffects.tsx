import React from 'react';
import { SeasonalEffectType } from '../types/nour';

export interface SeasonalEffectOptionMeta {
  id: SeasonalEffectType;
  labelAr: string;
  labelEn: string;
  descriptionAr: string;
  descriptionEn: string;
  badgeIcon: string;
  accentClass: string;
}

export const SEASONAL_EFFECT_OPTIONS: readonly SeasonalEffectOptionMeta[] = [
  {
    id: 'none',
    labelAr: 'بدون تأثير (الافتراضي)',
    labelEn: 'None (Default)',
    descriptionAr: 'الواجهة الكريستالية الافتراضية دون زينة أو تأثيرات موسمية.',
    descriptionEn: 'Clean default crystal interface with no seasonal overlays.',
    badgeIcon: 'auto_awesome_mosaic',
    accentClass: 'bg-[#F7F2F3] dark:bg-[#201F20] text-[#554245] dark:text-[#DBC0C3]',
  },
  {
    id: 'winter_snow',
    labelAr: 'تأثير الشتاء والثلج',
    labelEn: 'Winter Snowfall',
    descriptionAr: 'ندفات ثلج متساقطة بانسيابية مع تراكم ثلجي أنيق على البحث والشريط والرفيق.',
    descriptionEn: 'Gentle falling snowflakes with crisp sculpted snow caps on controls.',
    badgeIcon: 'ac_unit',
    accentClass: 'bg-[#E0F2FE] dark:bg-[#0C4A6E]/55 text-[#0369A1] dark:text-[#7DD3FC]',
  },
  {
    id: 'ramadan',
    labelAr: 'زينة شهر رمضان',
    labelEn: 'Ramadan Lights',
    descriptionAr: 'فوانيس متدلية وأهلة ونجوم مضيئة في الزوايا وفوق البحث وشريط التنقل.',
    descriptionEn: 'Hanging lanterns, crescents, and warm starlight trims.',
    badgeIcon: 'nights_stay',
    accentClass: 'bg-[#F8DCDF] dark:bg-[#8A2D46]/45 text-[#6C1530] dark:text-[#FFB2BF]',
  },
  {
    id: 'shaban',
    labelAr: 'زينة شهر شعبان',
    labelEn: "Sha'ban Ornaments",
    descriptionAr: 'وريدات هندسية ثمانية وعقود لؤلؤ وأهلة ناعمة بطابع كريستالي.',
    descriptionEn: '8-pointed geometric rosettes, pearl festoons, and waxing crescents.',
    badgeIcon: 'brightness_5',
    accentClass: 'bg-[#AEEEEB]/70 dark:bg-[#00504E]/60 text-[#276866] dark:text-[#93D2CF]',
  },
  {
    id: 'rajab',
    labelAr: 'زينة شهر رجب',
    labelEn: 'Rajab Starlight',
    descriptionAr: 'أقواس محراب ونجوم رباعية متلألئة وعقود سماوية دقيقة.',
    descriptionEn: 'Mihrab archways, celestial four-point stars, and dotted constellations.',
    badgeIcon: 'flare',
    accentClass: 'bg-[#E0E7FF] dark:bg-[#312E81]/50 text-[#3730A3] dark:text-[#A5B4FC]',
  },
  {
    id: 'eid_adha',
    labelAr: 'زينة عيد الأضحى',
    labelEn: 'Eid al-Adha Bunting',
    descriptionAr: 'أعلام مثلثة احتفالية ومعينات مذهبة مستوحاة من الزخارف الإسلامية.',
    descriptionEn: 'Festive triangular pennants and golden-burgundy diamond medallions.',
    badgeIcon: 'celebration',
    accentClass: 'bg-[#FEF3C7] dark:bg-[#78350F]/45 text-[#92400E] dark:text-[#FCD34D]',
  },
  {
    id: 'eid_fitr',
    labelAr: 'زينة عيد الفطر',
    labelEn: 'Eid al-Fitr Florals',
    descriptionAr: 'ورود احتفالية بست بتلات وشرائط مبهجة وهلال شوال.',
    descriptionEn: 'Six-petal floral rosettes, joyful ribbons, and Shawwal crescent.',
    badgeIcon: 'local_florist',
    accentClass: 'bg-[#FCE7F3] dark:bg-[#831843]/45 text-[#9D174D] dark:text-[#F9A8D4]',
  },
  {
    id: 'syrian_national',
    labelAr: 'زينة اليوم الوطني السوري',
    labelEn: 'Syrian National Day',
    descriptionAr: 'أعلام سورية متدلية في الزوايا وشرائط ثلاثية الألوان بالنجوم الحمراء الثلاث فوق البحث والتنقل والرفيق.',
    descriptionEn: 'Hanging Syrian tricolor flags, three red stars ribbons, and badge crown.',
    badgeIcon: 'flag',
    accentClass: 'bg-[#DCFCE7] dark:bg-[#007A3D]/40 text-[#007A3D] dark:text-[#6EE7B7]',
  },
];

interface SnowFlakeSpec {
  left: string;
  duration: string;
  delay: string;
  sizePx?: number;
  orbPx?: number;
  kind: 'crystal' | 'orb';
  opacityClass?: string;
}

const WINTER_SNOWFLAKES: readonly SnowFlakeSpec[] = [
  { left: '4%', duration: '8.2s', delay: '-1.5s', sizePx: 11, kind: 'crystal' },
  { left: '11%', duration: '9.8s', delay: '-4.2s', orbPx: 4, kind: 'orb', opacityClass: 'opacity-80' },
  { left: '18%', duration: '7.1s', delay: '-2.1s', sizePx: 12, kind: 'crystal' },
  { left: '25%', duration: '10.6s', delay: '-6.0s', orbPx: 5, kind: 'orb', opacityClass: 'opacity-70' },
  { left: '32%', duration: '7.9s', delay: '-0.8s', sizePx: 9, kind: 'crystal' },
  { left: '39%', duration: '9.2s', delay: '-3.4s', orbPx: 6, kind: 'orb', opacityClass: 'opacity-85' },
  { left: '46%', duration: '6.8s', delay: '-5.1s', sizePx: 13, kind: 'crystal' },
  { left: '53%', duration: '8.9s', delay: '-2.7s', orbPx: 4, kind: 'orb', opacityClass: 'opacity-75' },
  { left: '61%', duration: '10.1s', delay: '-4.8s', sizePx: 10, kind: 'crystal' },
  { left: '68%', duration: '7.5s', delay: '-1.2s', orbPx: 5, kind: 'orb', opacityClass: 'opacity-80' },
  { left: '75%', duration: '8.6s', delay: '-5.9s', sizePx: 12, kind: 'crystal' },
  { left: '82%', duration: '9.4s', delay: '-3.0s', orbPx: 4, kind: 'orb', opacityClass: 'opacity-75' },
  { left: '89%', duration: '7.3s', delay: '-0.4s', sizePx: 10, kind: 'crystal' },
  { left: '95%', duration: '10.4s', delay: '-6.8s', orbPx: 5, kind: 'orb', opacityClass: 'opacity-85' },
  { left: '15%', duration: '8.4s', delay: '-3.9s', sizePx: 9, kind: 'crystal' },
  { left: '36%', duration: '9.6s', delay: '-7.2s', sizePx: 11, kind: 'crystal' },
  { left: '57%', duration: '7.8s', delay: '-2.3s', sizePx: 9, kind: 'crystal' },
  { left: '79%', duration: '10.2s', delay: '-5.4s', sizePx: 11, kind: 'crystal' },
  { left: '7%', duration: '8.8s', delay: '-4.1s', orbPx: 3.5, kind: 'orb', opacityClass: 'opacity-70' },
  { left: '92%', duration: '7.7s', delay: '-1.9s', orbPx: 4.5, kind: 'orb', opacityClass: 'opacity-80' },
];

export const SeasonalGlobalOverlay: React.FC<{ effect?: SeasonalEffectType }> = React.memo(({ effect = 'none' }) => {
  if (effect === 'none') return null;

  if (effect === 'winter_snow') {
    return (
      <div
        id="seasonal-snow-overlay"
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-30 overflow-hidden"
      >
        {WINTER_SNOWFLAKES.map((flake, idx) => (
          <span
            key={idx}
            className="home-snow-flake absolute top-0 select-none"
            style={
              {
                left: flake.left,
                '--snow-dur': flake.duration,
                animationDelay: flake.delay,
              } as React.CSSProperties
            }
          >
            {flake.kind === 'crystal' ? (
              <span
                className="material-symbols-outlined text-[#CBD5E1] dark:text-white/85 drop-shadow-[0_1px_2px_rgba(39,104,102,0.35)] dark:drop-shadow-[0_1px_3px_rgba(147,210,207,0.55)]"
                style={{ fontSize: `${flake.sizePx}px` }}
              >
                ac_unit
              </span>
            ) : (
              <span
                className={`block rounded-full bg-white dark:bg-[#E0F2FE] shadow-[0_0_5px_rgba(39,104,102,0.38)] dark:shadow-[0_0_6px_rgba(147,210,207,0.65)] ${flake.opacityClass || ''}`}
                style={{ width: `${flake.orbPx}px`, height: `${flake.orbPx}px` }}
              />
            )}
          </span>
        ))}
      </div>
    );
  }

  if (effect === 'ramadan') {
    return (
      <div
        id="seasonal-ramadan-corners"
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 z-30 overflow-hidden"
      >
        <div className="fixed top-0 start-4 sm:start-8 lg:start-[17.5rem] xl:start-[19.5rem] z-30 pointer-events-none select-none flex items-start gap-2.5 opacity-90">
          <div className="flex flex-col items-center">
            <div className="w-px h-4 bg-[#6C1530]/30 dark:bg-[#FFB2BF]/35" />
            <span className="material-symbols-outlined text-[#276866] dark:text-[#93D2CF] text-[13px] drop-shadow-xs">
              light
            </span>
          </div>
          <div className="flex flex-col items-center">
            <div className="w-px h-7 bg-[#276866]/30 dark:bg-[#93D2CF]/35" />
            <span className="material-symbols-outlined material-symbol-filled text-[#6C1530] dark:text-[#FFB2BF] text-[12px] drop-shadow-xs">
              nights_stay
            </span>
          </div>
        </div>

        <div className="fixed top-0 end-4 sm:end-8 z-30 pointer-events-none select-none flex items-start gap-2.5 opacity-90">
          <div className="flex flex-col items-center">
            <div className="w-px h-5 bg-[#6C1530]/25 dark:bg-[#FFB2BF]/35" />
            <span className="material-symbols-outlined text-[#276866] dark:text-[#93D2CF] text-[11px] drop-shadow-xs">
              auto_awesome
            </span>
          </div>
          <div className="flex flex-col items-center">
            <div className="w-px h-8 bg-[#276866]/30 dark:bg-[#93D2CF]/35" />
            <span className="material-symbols-outlined text-[#6C1530] dark:text-[#FFB2BF] text-[14px] drop-shadow-xs">
              light
            </span>
          </div>
        </div>
      </div>
    );
  }

  if (effect === 'shaban') {
    return (
      <div
        id="seasonal-shaban-corners"
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 z-30 overflow-hidden"
      >
        <div className="fixed top-0 start-0 lg:start-64 xl:start-72 z-30 pointer-events-none select-none opacity-85">
          <svg width="74" height="58" viewBox="0 0 74 58" fill="none">
            <path d="M0 1 C24 18, 48 16, 70 0" stroke="currentColor" className="text-[#276866]/30 dark:text-[#93D2CF]/40" strokeWidth="1" />
            <line x1="22" y1="10" x2="22" y2="30" stroke="currentColor" className="text-[#276866]/35 dark:text-[#93D2CF]/45" strokeWidth="1" />
            <g transform="translate(22, 36)" className="text-[#276866] dark:text-[#93D2CF]">
              <rect x="-5.5" y="-5.5" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="1.3" />
              <rect x="-5.5" y="-5.5" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="1.3" transform="rotate(45)" />
              <circle cx="0" cy="0" r="2" fill="currentColor" className="text-[#6C1530] dark:text-[#FFB2BF]" />
            </g>
            <line x1="48" y1="8" x2="48" y2="22" stroke="currentColor" className="text-[#6C1530]/35 dark:text-[#FFB2BF]/40" strokeWidth="1" />
            <circle cx="48" cy="14" r="1.4" fill="currentColor" className="text-[#276866]/70 dark:text-[#93D2CF]" />
            <circle cx="48" cy="19" r="1.4" fill="currentColor" className="text-[#6C1530]/70 dark:text-[#FFB2BF]" />
            <path d="M51 24 C47 25, 45 29, 47 33 C49 36, 53 36, 55 34 C51 35, 48 32, 49 28 C49.5 26, 51 24.5, 51 24 Z" fill="currentColor" className="text-[#6C1530] dark:text-[#FFB2BF]" />
          </svg>
        </div>

        <div className="fixed top-0 end-0 z-30 pointer-events-none select-none opacity-85">
          <svg width="74" height="58" viewBox="0 0 74 58" fill="none">
            <path d="M74 1 C50 18, 26 16, 4 0" stroke="currentColor" className="text-[#6C1530]/30 dark:text-[#FFB2BF]/40" strokeWidth="1" />
            <line x1="52" y1="10" x2="52" y2="30" stroke="currentColor" className="text-[#6C1530]/35 dark:text-[#FFB2BF]/40" strokeWidth="1" />
            <g transform="translate(52, 36)" className="text-[#6C1530] dark:text-[#FFB2BF]">
              <rect x="-5.5" y="-5.5" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="1.3" />
              <rect x="-5.5" y="-5.5" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="1.3" transform="rotate(45)" />
              <circle cx="0" cy="0" r="2" fill="currentColor" className="text-[#276866] dark:text-[#93D2CF]" />
            </g>
            <line x1="26" y1="8" x2="26" y2="24" stroke="currentColor" className="text-[#276866]/35 dark:text-[#93D2CF]/40" strokeWidth="1" />
            <circle cx="26" cy="14" r="1.4" fill="currentColor" className="text-[#6C1530]/70 dark:text-[#FFB2BF]" />
            <circle cx="26" cy="26" r="2.2" fill="currentColor" className="text-[#276866] dark:text-[#93D2CF]" />
          </svg>
        </div>
      </div>
    );
  }

  if (effect === 'rajab') {
    return (
      <div
        id="seasonal-rajab-corners"
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 z-30 overflow-hidden"
      >
        <div className="fixed top-0 start-0 lg:start-64 xl:start-72 z-30 pointer-events-none select-none opacity-85">
          <svg width="76" height="58" viewBox="0 0 76 58" fill="none">
            <path d="M0 1 C26 16, 52 14, 72 0" stroke="currentColor" className="text-[#276866]/35 dark:text-[#93D2CF]/45" strokeWidth="1" strokeDasharray="2 2" />
            <line x1="22" y1="10" x2="22" y2="26" stroke="currentColor" className="text-[#276866]/40 dark:text-[#93D2CF]/45" strokeWidth="1" />
            <path d="M13 38 C13 30, 22 26, 22 26 C22 26, 31 30, 31 38" stroke="currentColor" className="text-[#276866] dark:text-[#93D2CF]" strokeWidth="1.2" fill="none" />
            <polygon points="22,31 23.5,35 27.5,36.5 23.5,38 22,42 20.5,38 16.5,36.5 20.5,35" fill="currentColor" className="text-[#6C1530] dark:text-[#FFB2BF]" />
            <line x1="48" y1="8" x2="48" y2="22" stroke="currentColor" className="text-[#6C1530]/35 dark:text-[#FFB2BF]/40" strokeWidth="1" />
            <path d="M51 23 C47 24, 45 28, 47 32 C49 35, 53 35, 55 33 C51 34, 48 31, 49 27 C49.5 25, 51 23.5, 51 23 Z" fill="currentColor" className="text-[#6C1530] dark:text-[#FFB2BF]" />
            <circle cx="36" cy="21" r="1.3" fill="currentColor" className="text-[#276866] dark:text-[#93D2CF]" />
          </svg>
        </div>

        <div className="fixed top-0 end-0 z-30 pointer-events-none select-none opacity-85">
          <svg width="76" height="58" viewBox="0 0 76 58" fill="none">
            <path d="M76 1 C50 16, 24 14, 4 0" stroke="currentColor" className="text-[#6C1530]/35 dark:text-[#FFB2BF]/45" strokeWidth="1" strokeDasharray="2 2" />
            <line x1="54" y1="10" x2="54" y2="26" stroke="currentColor" className="text-[#6C1530]/40 dark:text-[#FFB2BF]/45" strokeWidth="1" />
            <path d="M63 38 C63 30, 54 26, 54 26 C54 26, 45 30, 45 38" stroke="currentColor" className="text-[#6C1530] dark:text-[#FFB2BF]" strokeWidth="1.2" fill="none" />
            <polygon points="54,31 55.5,35 59.5,36.5 55.5,38 54,42 52.5,38 48.5,36.5 52.5,35" fill="currentColor" className="text-[#276866] dark:text-[#93D2CF]" />
            <line x1="28" y1="8" x2="28" y2="20" stroke="currentColor" className="text-[#276866]/35 dark:text-[#93D2CF]/40" strokeWidth="1" />
            <polygon points="28,21 29,23.5 31.5,24.5 29,25.5 28,28 27,25.5 24.5,24.5 27,23.5" fill="currentColor" className="text-[#276866] dark:text-[#93D2CF]" />
            <circle cx="41" cy="19" r="1.3" fill="currentColor" className="text-[#6C1530] dark:text-[#FFB2BF]" />
          </svg>
        </div>
      </div>
    );
  }

  if (effect === 'eid_adha') {
    return (
      <div
        id="seasonal-eid-adha-corners"
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 z-30 overflow-hidden"
      >
        <div className="fixed top-0 start-0 lg:start-64 xl:start-72 z-30 pointer-events-none select-none opacity-90">
          <svg width="82" height="58" viewBox="0 0 82 58" fill="none">
            <path d="M0 2 C25 18, 52 16, 78 0" stroke="currentColor" className="text-[#6C1530]/40 dark:text-[#FFB2BF]/45" strokeWidth="1.2" />
            <polygon points="10,7 18,11 12,18" fill="currentColor" className="text-[#6C1530] dark:text-[#FFB2BF]" />
            <polygon points="23,12 31,14 25,22" fill="#D4A853" />
            <polygon points="36,13 44,14 39,22" fill="currentColor" className="text-[#276866] dark:text-[#93D2CF]" />
            <polygon points="49,11 57,10 53,18" fill="currentColor" className="text-[#6C1530] dark:text-[#FFB2BF]" />
            <line x1="27" y1="18" x2="27" y2="30" stroke="#D4A853" strokeWidth="1" />
            <g transform="translate(27, 36)">
              <rect x="-5" y="-5" width="10" height="10" fill="currentColor" className="text-[#6C1530] dark:text-[#FFB2BF]" stroke="#D4A853" strokeWidth="1.1" transform="rotate(45)" />
              <circle cx="0" cy="0" r="1.8" fill="#D4A853" />
            </g>
          </svg>
        </div>

        <div className="fixed top-0 end-0 z-30 pointer-events-none select-none opacity-90">
          <svg width="82" height="58" viewBox="0 0 82 58" fill="none">
            <path d="M82 2 C57 18, 30 16, 4 0" stroke="currentColor" className="text-[#276866]/40 dark:text-[#93D2CF]/45" strokeWidth="1.2" />
            <polygon points="72,7 64,11 70,18" fill="currentColor" className="text-[#276866] dark:text-[#93D2CF]" />
            <polygon points="59,12 51,14 57,22" fill="#D4A853" />
            <polygon points="46,13 38,14 43,22" fill="currentColor" className="text-[#6C1530] dark:text-[#FFB2BF]" />
            <polygon points="33,11 25,10 29,18" fill="currentColor" className="text-[#276866] dark:text-[#93D2CF]" />
            <line x1="55" y1="18" x2="55" y2="30" stroke="#D4A853" strokeWidth="1" />
            <g transform="translate(55, 36)">
              <rect x="-5" y="-5" width="10" height="10" fill="currentColor" className="text-[#276866] dark:text-[#93D2CF]" stroke="#D4A853" strokeWidth="1.1" transform="rotate(45)" />
              <circle cx="0" cy="0" r="1.8" fill="#D4A853" />
            </g>
          </svg>
        </div>
      </div>
    );
  }

  if (effect === 'syrian_national') {
    return (
      <div
        id="seasonal-syrian-national-corners"
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 z-30 overflow-hidden"
      >
        <div className="fixed top-0 start-0 lg:start-64 xl:start-72 px-2 sm:px-3 z-30 pointer-events-none select-none opacity-95">
          <svg width="86" height="58" viewBox="0 0 86 58" fill="none" className="drop-shadow-sm">
            <path d="M4 4 Q42 14 82 6" stroke="#007A3D" strokeOpacity="0.55" strokeWidth="1.3" />
            <circle cx="64" cy="9" r="2.2" fill="#007A3D" />
            <circle cx="74" cy="7.5" r="2" fill="#CE1126" />
            <line x1="28" y1="8" x2="28" y2="14" stroke="currentColor" className="text-[#111111]/45 dark:text-white/45" strokeWidth="1.1" />
            <g transform="translate(8,14)">
              <rect x="0" y="0" width="42" height="27" rx="3" fill="#FFFFFF" stroke="currentColor" className="text-[#111111]/20 dark:text-white/30" strokeWidth="0.8" />
              <path d="M0 3 C0 1.34 1.34 0 3 0 H39 C40.66 0 42 1.34 42 3 V9 H0 V3 Z" fill="#007A3D" />
              <rect x="0" y="9" width="42" height="9" fill="#FFFFFF" />
              <path d="M0 18 H42 V24 C42 25.66 40.66 27 39 27 H3 C1.34 27 0 25.66 0 24 V18 Z" fill="#111111" />
              <polygon points="10.5,10.5 11.3,12.7 13.6,12.7 11.7,14.1 12.4,16.3 10.5,14.9 8.6,16.3 9.3,14.1 7.4,12.7 9.7,12.7" fill="#CE1126" />
              <polygon points="21,10.5 21.8,12.7 24.1,12.7 22.2,14.1 22.9,16.3 21,14.9 19.1,16.3 19.8,14.1 17.9,12.7 20.2,12.7" fill="#CE1126" />
              <polygon points="31.5,10.5 32.3,12.7 34.6,12.7 32.7,14.1 33.4,16.3 31.5,14.9 29.6,16.3 30.3,14.1 28.4,12.7 30.7,12.7" fill="#CE1126" />
            </g>
          </svg>
        </div>

        <div className="fixed top-0 end-0 px-2 sm:px-3 z-30 pointer-events-none select-none opacity-95">
          <svg width="86" height="58" viewBox="0 0 86 58" fill="none" className="drop-shadow-sm">
            <path d="M4 6 Q44 14 82 4" stroke="#007A3D" strokeOpacity="0.55" strokeWidth="1.3" />
            <circle cx="22" cy="9" r="2.2" fill="#007A3D" />
            <circle cx="12" cy="7.5" r="2" fill="#CE1126" />
            <line x1="58" y1="8" x2="58" y2="14" stroke="currentColor" className="text-[#111111]/45 dark:text-white/45" strokeWidth="1.1" />
            <g transform="translate(36,14)">
              <rect x="0" y="0" width="42" height="27" rx="3" fill="#FFFFFF" stroke="currentColor" className="text-[#111111]/20 dark:text-white/30" strokeWidth="0.8" />
              <path d="M0 3 C0 1.34 1.34 0 3 0 H39 C40.66 0 42 1.34 42 3 V9 H0 V3 Z" fill="#007A3D" />
              <rect x="0" y="9" width="42" height="9" fill="#FFFFFF" />
              <path d="M0 18 H42 V24 C42 25.66 40.66 27 39 27 H3 C1.34 27 0 25.66 0 24 V18 Z" fill="#111111" />
              <polygon points="10.5,10.5 11.3,12.7 13.6,12.7 11.7,14.1 12.4,16.3 10.5,14.9 8.6,16.3 9.3,14.1 7.4,12.7 9.7,12.7" fill="#CE1126" />
              <polygon points="21,10.5 21.8,12.7 24.1,12.7 22.2,14.1 22.9,16.3 21,14.9 19.1,16.3 19.8,14.1 17.9,12.7 20.2,12.7" fill="#CE1126" />
              <polygon points="31.5,10.5 32.3,12.7 34.6,12.7 32.7,14.1 33.4,16.3 31.5,14.9 29.6,16.3 30.3,14.1 28.4,12.7 30.7,12.7" fill="#CE1126" />
            </g>
          </svg>
        </div>
      </div>
    );
  }

  // eid_fitr
  return (
    <div
      id="seasonal-eid-fitr-corners"
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-30 overflow-hidden"
    >
      <div className="fixed top-0 start-0 lg:start-64 xl:start-72 z-30 pointer-events-none select-none opacity-90">
        <svg width="82" height="58" viewBox="0 0 82 58" fill="none">
          <path d="M0 3 C24 18, 52 14, 78 0" stroke="currentColor" className="text-[#6C1530]/35 dark:text-[#FFB2BF]/40" strokeWidth="1.2" />
          <g transform="translate(22, 16)" className="text-[#6C1530] dark:text-[#FFB2BF]">
            <circle cx="0" cy="-4.5" r="2.8" fill="currentColor" />
            <circle cx="4" cy="-2" r="2.8" fill="currentColor" opacity="0.85" />
            <circle cx="4" cy="2.5" r="2.8" fill="currentColor" />
            <circle cx="0" cy="4.5" r="2.8" fill="currentColor" opacity="0.85" />
            <circle cx="-4" cy="2.5" r="2.8" fill="currentColor" />
            <circle cx="-4" cy="-2" r="2.8" fill="currentColor" opacity="0.85" />
            <circle cx="0" cy="0" r="2.2" fill="#D4A853" />
          </g>
          <path d="M52 10 C49 12, 48 16, 51 19 C54 21, 57 20, 58 18 C55 19, 52 17, 52.5 13 C52.8 11.5, 53.5 10.5, 52 10 Z" fill="currentColor" className="text-[#276866] dark:text-[#93D2CF]" />
          <line x1="22" y1="22" x2="22" y2="34" stroke="currentColor" className="text-[#276866]/45 dark:text-[#93D2CF]/50" strokeWidth="1" />
          <g transform="translate(22, 38)" className="text-[#276866] dark:text-[#93D2CF]">
            <circle cx="0" cy="-3.5" r="2.2" fill="currentColor" />
            <circle cx="3.5" cy="0" r="2.2" fill="currentColor" />
            <circle cx="0" cy="3.5" r="2.2" fill="currentColor" />
            <circle cx="-3.5" cy="0" r="2.2" fill="currentColor" />
            <circle cx="0" cy="0" r="1.6" fill="#D4A853" />
          </g>
          <circle cx="38" cy="24" r="1.8" fill="#E87A90" />
        </svg>
      </div>

      <div className="fixed top-0 end-0 z-30 pointer-events-none select-none opacity-90">
        <svg width="82" height="58" viewBox="0 0 82 58" fill="none">
          <path d="M82 3 C58 18, 30 14, 4 0" stroke="currentColor" className="text-[#276866]/35 dark:text-[#93D2CF]/40" strokeWidth="1.2" />
          <g transform="translate(60, 16)" className="text-[#276866] dark:text-[#93D2CF]">
            <circle cx="0" cy="-4.5" r="2.8" fill="currentColor" />
            <circle cx="4" cy="-2" r="2.8" fill="currentColor" opacity="0.85" />
            <circle cx="4" cy="2.5" r="2.8" fill="currentColor" />
            <circle cx="0" cy="4.5" r="2.8" fill="currentColor" opacity="0.85" />
            <circle cx="-4" cy="2.5" r="2.8" fill="currentColor" />
            <circle cx="-4" cy="-2" r="2.8" fill="currentColor" opacity="0.85" />
            <circle cx="0" cy="0" r="2.2" fill="#D4A853" />
          </g>
          <path d="M30 10 C33 12, 34 16, 31 19 C28 21, 25 20, 24 18 C27 19, 30 17, 29.5 13 C29.2 11.5, 28.5 10.5, 30 10 Z" fill="currentColor" className="text-[#6C1530] dark:text-[#FFB2BF]" />
          <line x1="60" y1="22" x2="60" y2="34" stroke="currentColor" className="text-[#6C1530]/45 dark:text-[#FFB2BF]/50" strokeWidth="1" />
          <g transform="translate(60, 38)" className="text-[#6C1530] dark:text-[#FFB2BF]">
            <circle cx="0" cy="-3.5" r="2.2" fill="currentColor" />
            <circle cx="3.5" cy="0" r="2.2" fill="currentColor" />
            <circle cx="0" cy="3.5" r="2.2" fill="currentColor" />
            <circle cx="-3.5" cy="0" r="2.2" fill="currentColor" />
            <circle cx="0" cy="0" r="1.6" fill="#D4A853" />
          </g>
          <circle cx="44" cy="24" r="1.8" fill="#E87A90" />
        </svg>
      </div>
    </div>
  );
});

export const SeasonalSearchTrim: React.FC<{ effect?: SeasonalEffectType }> = React.memo(({ effect = 'none' }) => {
  if (effect === 'none') return null;

  if (effect === 'winter_snow') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-2.5 inset-x-3 h-3 overflow-visible z-10 snow-cap-grow"
      >
        <svg viewBox="0 0 260 12" preserveAspectRatio="none" className="w-full h-full drop-shadow-[0_1px_2px_rgba(39,104,102,0.22)]">
          <path
            d="M4,12 C14,4 32,7 48,10 C64,5 86,2 104,9 C125,3 145,5 162,10 C180,4 205,6 222,9 C236,5 248,6 256,12 Z"
            fill="#FFFFFF"
            fillOpacity="0.96"
            stroke="rgba(39,104,102,0.16)"
            strokeWidth="0.6"
          />
        </svg>
        <span className="material-symbols-outlined text-[#276866]/70 dark:text-[#93D2CF] text-[8px] absolute -top-0.5 start-5">
          ac_unit
        </span>
      </div>
    );
  }

  if (effect === 'ramadan') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-2 inset-x-5 h-2.5 flex items-center justify-between z-10"
      >
        <div className="flex items-center gap-1">
          <span className="material-symbols-outlined material-symbol-filled text-[#6C1530] dark:text-[#FFB2BF] text-[9px]">
            nights_stay
          </span>
          <span className="w-1.5 h-1.5 rounded-full bg-[#276866]/55 dark:bg-[#93D2CF]/70" />
        </div>
        <div className="flex-1 mx-2 h-px bg-gradient-to-r from-transparent via-[#6C1530]/30 dark:via-[#FFB2BF]/35 to-transparent" />
        <div className="flex items-center gap-1">
          <span className="w-1.5 h-1.5 rounded-full bg-[#6C1530]/55 dark:bg-[#FFB2BF]/70" />
          <span className="material-symbols-outlined text-[#276866] dark:text-[#93D2CF] text-[9px]">
            auto_awesome
          </span>
        </div>
      </div>
    );
  }

  if (effect === 'shaban') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-2.5 inset-x-4 h-3 z-10 flex items-center justify-between"
      >
        <svg viewBox="0 0 240 14" preserveAspectRatio="none" className="w-full h-full">
          <path d="M12,12 Q45,3 78,12 Q120,2 162,12 Q195,3 228,12" stroke="currentColor" className="text-[#6C1530]/35 dark:text-[#FFB2BF]/40" strokeWidth="1" fill="none" />
          <g transform="translate(120, 6)" className="text-[#276866] dark:text-[#93D2CF]">
            <rect x="-3" y="-3" width="6" height="6" fill="none" stroke="currentColor" strokeWidth="1" />
            <rect x="-3" y="-3" width="6" height="6" fill="none" stroke="currentColor" strokeWidth="1" transform="rotate(45)" />
            <circle cx="0" cy="0" r="1.2" fill="currentColor" className="text-[#6C1530] dark:text-[#FFB2BF]" />
          </g>
          <circle cx="45" cy="7.5" r="1.8" fill="currentColor" className="text-[#6C1530] dark:text-[#FFB2BF]" />
          <circle cx="195" cy="7.5" r="1.8" fill="currentColor" className="text-[#276866] dark:text-[#93D2CF]" />
        </svg>
      </div>
    );
  }

  if (effect === 'rajab') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-2.5 inset-x-4 h-3 z-10 flex items-center justify-between"
      >
        <svg viewBox="0 0 240 14" preserveAspectRatio="none" className="w-full h-full">
          <path d="M14,11 Q120,2 226,11" stroke="currentColor" className="text-[#276866]/30 dark:text-[#93D2CF]/40" strokeWidth="1" strokeDasharray="2 3" fill="none" />
          <polygon points="36,4 37.2,6.5 39.8,7.5 37.2,8.5 36,11 34.8,8.5 32.2,7.5 34.8,6.5" fill="currentColor" className="text-[#276866] dark:text-[#93D2CF]" />
          <path d="M122 2.5 C119 3.5, 118 6.5, 120 9 C121.5 11, 124 11, 125.5 9.5 C122.5 10, 120.5 8, 121 5.5 C121.3 4, 122 3, 122 2.5 Z" fill="currentColor" className="text-[#6C1530] dark:text-[#FFB2BF]" />
          <polygon points="204,4 205.2,6.5 207.8,7.5 205.2,8.5 204,11 202.8,8.5 200.2,7.5 202.8,6.5" fill="currentColor" className="text-[#6C1530] dark:text-[#FFB2BF]" />
        </svg>
      </div>
    );
  }

  if (effect === 'eid_adha') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-2.5 inset-x-4 h-3 z-10 flex items-center justify-between"
      >
        <svg viewBox="0 0 240 14" preserveAspectRatio="none" className="w-full h-full">
          <path d="M10,11 Q120,3 230,11" stroke="#D4A853" strokeOpacity="0.65" strokeWidth="1" fill="none" />
          <polygon points="30,8 38,8 34,13.5" fill="currentColor" className="text-[#6C1530] dark:text-[#FFB2BF]" />
          <polygon points="62,6 70,6 66,11.5" fill="#D4A853" />
          <polygon points="94,5 102,5 98,10.5" fill="currentColor" className="text-[#276866] dark:text-[#93D2CF]" />
          <polygon points="138,5 146,5 142,10.5" fill="currentColor" className="text-[#6C1530] dark:text-[#FFB2BF]" />
          <polygon points="170,6 178,6 174,11.5" fill="#D4A853" />
          <polygon points="202,8 210,8 206,13.5" fill="currentColor" className="text-[#276866] dark:text-[#93D2CF]" />
          <rect x="117" y="4" width="6" height="6" fill="currentColor" className="text-[#6C1530] dark:text-[#FFB2BF]" stroke="#D4A853" strokeWidth="1" transform="rotate(45 120 7)" />
        </svg>
      </div>
    );
  }

  if (effect === 'syrian_national') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-2.5 inset-x-4 h-4 z-10 flex items-center justify-center"
      >
        <svg className="w-full h-4 overflow-visible" viewBox="0 0 240 16" preserveAspectRatio="none" fill="none">
          <rect x="8" y="2" width="224" height="3" rx="1.5" fill="#007A3D" />
          <rect x="8" y="5" width="224" height="4" fill="#FFFFFF" stroke="rgba(17,17,17,0.14)" strokeWidth="0.5" />
          <rect x="8" y="9" width="224" height="3" rx="1.5" fill="#111111" stroke="rgba(255,255,255,0.22)" strokeWidth="0.35" />
          <polygon points="88,4.6 88.6,6.3 90.4,6.3 88.9,7.3 89.5,9 88,8 86.5,9 87.1,7.3 85.6,6.3 87.4,6.3" fill="#CE1126" />
          <polygon points="120,4.6 120.6,6.3 122.4,6.3 120.9,7.3 121.5,9 120,8 118.5,9 119.1,7.3 117.6,6.3 119.4,6.3" fill="#CE1126" />
          <polygon points="152,4.6 152.6,6.3 154.4,6.3 152.9,7.3 153.5,9 152,8 150.5,9 151.1,7.3 149.6,6.3 151.4,6.3" fill="#CE1126" />
        </svg>
      </div>
    );
  }

  // eid_fitr
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute -top-2.5 inset-x-4 h-3 z-10 flex items-center justify-between"
    >
      <svg viewBox="0 0 240 14" preserveAspectRatio="none" className="w-full h-full">
        <path d="M14,11 Q120,3 226,11" stroke="currentColor" className="text-[#6C1530]/30 dark:text-[#FFB2BF]/35" strokeWidth="1" fill="none" />
        <g transform="translate(40, 8)" className="text-[#6C1530] dark:text-[#FFB2BF]">
          <circle cx="0" cy="-2.5" r="1.6" fill="currentColor" />
          <circle cx="2.5" cy="0" r="1.6" fill="currentColor" />
          <circle cx="0" cy="2.5" r="1.6" fill="currentColor" />
          <circle cx="-2.5" cy="0" r="1.6" fill="currentColor" />
          <circle cx="0" cy="0" r="1.2" fill="#D4A853" />
        </g>
        <g transform="translate(120, 6)" className="text-[#276866] dark:text-[#93D2CF]">
          <circle cx="0" cy="-2.8" r="1.8" fill="currentColor" />
          <circle cx="2.8" cy="0" r="1.8" fill="currentColor" />
          <circle cx="0" cy="2.8" r="1.8" fill="currentColor" />
          <circle cx="-2.8" cy="0" r="1.8" fill="currentColor" />
          <circle cx="0" cy="0" r="1.3" fill="#D4A853" />
        </g>
        <g transform="translate(200, 8)" className="text-[#6C1530] dark:text-[#FFB2BF]">
          <circle cx="0" cy="-2.5" r="1.6" fill="currentColor" />
          <circle cx="2.5" cy="0" r="1.6" fill="currentColor" />
          <circle cx="0" cy="2.5" r="1.6" fill="currentColor" />
          <circle cx="-2.5" cy="0" r="1.6" fill="currentColor" />
          <circle cx="0" cy="0" r="1.2" fill="#D4A853" />
        </g>
        <circle cx="80" cy="7" r="1.4" fill="#E87A90" />
        <circle cx="160" cy="7" r="1.4" fill="#E87A90" />
      </svg>
    </div>
  );
});

export const SeasonalDockTrim: React.FC<{ effect?: SeasonalEffectType }> = React.memo(({ effect = 'none' }) => {
  if (effect === 'none') return null;

  if (effect === 'winter_snow') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-[10px] inset-x-4 h-3 z-10 snow-cap-grow"
      >
        <svg viewBox="0 0 300 14" preserveAspectRatio="none" className="w-full h-full drop-shadow-[0_1px_2px_rgba(39,104,102,0.2)]">
          <path
            d="M4,14 C22,5 48,8 68,12 C88,6 116,4 142,10 C166,4 195,6 218,11 C242,5 272,7 296,14 Z"
            fill="#FFFFFF"
            fillOpacity="0.96"
            stroke="rgba(39,104,102,0.16)"
            strokeWidth="0.6"
          />
        </svg>
      </div>
    );
  }

  if (effect === 'ramadan') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-[9px] inset-x-6 h-2.5 flex items-center justify-between z-10"
      >
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-[#6C1530] dark:text-[#FFB2BF] text-[9px]">light</span>
          <span className="w-1 h-1 rounded-full bg-[#276866]/55 dark:bg-[#93D2CF]/70" />
          <span className="material-symbols-outlined text-[#276866] dark:text-[#93D2CF] text-[8px]">auto_awesome</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined material-symbol-filled text-[#6C1530] dark:text-[#FFB2BF] text-[9px]">
            nights_stay
          </span>
          <span className="w-1 h-1 rounded-full bg-[#6C1530]/55 dark:bg-[#FFB2BF]/70" />
          <span className="material-symbols-outlined text-[#276866] dark:text-[#93D2CF] text-[9px]">light</span>
        </div>
      </div>
    );
  }

  if (effect === 'shaban') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-[10px] inset-x-6 h-3 z-10"
      >
        <svg viewBox="0 0 280 14" preserveAspectRatio="none" className="w-full h-full">
          <path d="M8,13 Q50,4 95,13 Q140,3 185,13 Q230,4 272,13" stroke="currentColor" className="text-[#276866]/35 dark:text-[#93D2CF]/40" strokeWidth="1" fill="none" />
          <g transform="translate(50, 8)" className="text-[#6C1530] dark:text-[#FFB2BF]">
            <rect x="-2.5" y="-2.5" width="5" height="5" fill="none" stroke="currentColor" strokeWidth="0.9" />
            <rect x="-2.5" y="-2.5" width="5" height="5" fill="none" stroke="currentColor" strokeWidth="0.9" transform="rotate(45)" />
          </g>
          <g transform="translate(140, 7)" className="text-[#276866] dark:text-[#93D2CF]">
            <rect x="-3" y="-3" width="6" height="6" fill="none" stroke="currentColor" strokeWidth="1" />
            <rect x="-3" y="-3" width="6" height="6" fill="none" stroke="currentColor" strokeWidth="1" transform="rotate(45)" />
            <circle cx="0" cy="0" r="1.2" fill="currentColor" className="text-[#6C1530] dark:text-[#FFB2BF]" />
          </g>
          <g transform="translate(230, 8)" className="text-[#6C1530] dark:text-[#FFB2BF]">
            <rect x="-2.5" y="-2.5" width="5" height="5" fill="none" stroke="currentColor" strokeWidth="0.9" />
            <rect x="-2.5" y="-2.5" width="5" height="5" fill="none" stroke="currentColor" strokeWidth="0.9" transform="rotate(45)" />
          </g>
        </svg>
      </div>
    );
  }

  if (effect === 'rajab') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-[10px] inset-x-6 h-3 z-10"
      >
        <svg viewBox="0 0 280 14" preserveAspectRatio="none" className="w-full h-full">
          <path d="M12,12 Q140,3 268,12" stroke="currentColor" className="text-[#6C1530]/25 dark:text-[#FFB2BF]/35" strokeWidth="1" strokeDasharray="2 3" fill="none" />
          <polygon points="52,5 53,7.5 55.5,8.5 53,9.5 52,12 51,9.5 48.5,8.5 51,7.5" fill="currentColor" className="text-[#6C1530] dark:text-[#FFB2BF]" />
          <path d="M142 3 C139 4, 138 7, 140 9.5 C141.5 11.5, 144 11.5, 145.5 10 C142.5 10.5, 140.5 8.5, 141 6 C141.3 4.5, 142 3.5, 142 3 Z" fill="currentColor" className="text-[#276866] dark:text-[#93D2CF]" />
          <polygon points="228,5 229,7.5 231.5,8.5 229,9.5 228,12 227,9.5 224.5,8.5 227,7.5" fill="currentColor" className="text-[#276866] dark:text-[#93D2CF]" />
        </svg>
      </div>
    );
  }

  if (effect === 'eid_adha') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-[10px] inset-x-6 h-3 z-10"
      >
        <svg viewBox="0 0 280 14" preserveAspectRatio="none" className="w-full h-full">
          <path d="M8,12 Q140,3 272,12" stroke="#D4A853" strokeOpacity="0.6" strokeWidth="1" fill="none" />
          <polygon points="36,8 44,8 40,13.5" fill="currentColor" className="text-[#276866] dark:text-[#93D2CF]" />
          <polygon points="74,6 82,6 78,11.5" fill="currentColor" className="text-[#6C1530] dark:text-[#FFB2BF]" />
          <polygon points="112,5 120,5 116,10.5" fill="#D4A853" />
          <polygon points="160,5 168,5 164,10.5" fill="#D4A853" />
          <polygon points="198,6 206,6 202,11.5" fill="currentColor" className="text-[#276866] dark:text-[#93D2CF]" />
          <polygon points="236,8 244,8 240,13.5" fill="currentColor" className="text-[#6C1530] dark:text-[#FFB2BF]" />
          <rect x="137" y="4" width="6" height="6" fill="currentColor" className="text-[#276866] dark:text-[#93D2CF]" stroke="#D4A853" strokeWidth="1" transform="rotate(45 140 7)" />
        </svg>
      </div>
    );
  }

  if (effect === 'syrian_national') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-2.5 inset-x-4 h-4 z-10 flex items-center justify-center"
      >
        <svg className="w-full h-4 overflow-visible" viewBox="0 0 280 16" preserveAspectRatio="none" fill="none">
          <rect x="8" y="2" width="264" height="3" rx="1.5" fill="#007A3D" />
          <rect x="8" y="5" width="264" height="4" fill="#FFFFFF" stroke="rgba(17,17,17,0.14)" strokeWidth="0.5" />
          <rect x="8" y="9" width="264" height="3" rx="1.5" fill="#111111" stroke="rgba(255,255,255,0.22)" strokeWidth="0.35" />
          <polygon points="104,4.6 104.6,6.3 106.4,6.3 104.9,7.3 105.5,9 104,8 102.5,9 103.1,7.3 101.6,6.3 103.4,6.3" fill="#CE1126" />
          <polygon points="140,4.6 140.6,6.3 142.4,6.3 140.9,7.3 141.5,9 140,8 138.5,9 139.1,7.3 137.6,6.3 139.4,6.3" fill="#CE1126" />
          <polygon points="176,4.6 176.6,6.3 178.4,6.3 176.9,7.3 177.5,9 176,8 174.5,9 175.1,7.3 173.6,6.3 175.4,6.3" fill="#CE1126" />
        </svg>
      </div>
    );
  }

  // eid_fitr
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute -top-[10px] inset-x-6 h-3 z-10"
    >
      <svg viewBox="0 0 280 14" preserveAspectRatio="none" className="w-full h-full">
        <path d="M12,12 Q140,3 268,12" stroke="currentColor" className="text-[#276866]/30 dark:text-[#93D2CF]/35" strokeWidth="1" fill="none" />
        <g transform="translate(52, 8)" className="text-[#276866] dark:text-[#93D2CF]">
          <circle cx="0" cy="-2.5" r="1.6" fill="currentColor" />
          <circle cx="2.5" cy="0" r="1.6" fill="currentColor" />
          <circle cx="0" cy="2.5" r="1.6" fill="currentColor" />
          <circle cx="-2.5" cy="0" r="1.6" fill="currentColor" />
          <circle cx="0" cy="0" r="1.2" fill="#D4A853" />
        </g>
        <g transform="translate(140, 6.5)" className="text-[#6C1530] dark:text-[#FFB2BF]">
          <circle cx="0" cy="-2.8" r="1.8" fill="currentColor" />
          <circle cx="2.8" cy="0" r="1.8" fill="currentColor" />
          <circle cx="0" cy="2.8" r="1.8" fill="currentColor" />
          <circle cx="-2.8" cy="0" r="1.8" fill="currentColor" />
          <circle cx="0" cy="0" r="1.3" fill="#D4A853" />
        </g>
        <g transform="translate(228, 8)" className="text-[#276866] dark:text-[#93D2CF]">
          <circle cx="0" cy="-2.5" r="1.6" fill="currentColor" />
          <circle cx="2.5" cy="0" r="1.6" fill="currentColor" />
          <circle cx="0" cy="2.5" r="1.6" fill="currentColor" />
          <circle cx="-2.5" cy="0" r="1.6" fill="currentColor" />
          <circle cx="0" cy="0" r="1.2" fill="#D4A853" />
        </g>
        <circle cx="96" cy="7" r="1.4" fill="#E87A90" />
        <circle cx="184" cy="7" r="1.4" fill="#E87A90" />
      </svg>
    </div>
  );
});

export const SeasonalCompanionCrown: React.FC<{ effect?: SeasonalEffectType }> = React.memo(({ effect = 'none' }) => {
  if (effect === 'none') return null;

  if (effect === 'winter_snow') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-1.5 inset-x-1 h-3 z-20 snow-cap-grow"
      >
        <svg viewBox="0 0 48 14" className="w-full h-full drop-shadow-[0_1px_2px_rgba(39,104,102,0.28)]">
          <path
            d="M4,13 C11,4 21,6 26,9 C32,4 40,5 44,13 Z"
            fill="#FFFFFF"
            fillOpacity="0.98"
            stroke="rgba(39,104,102,0.18)"
            strokeWidth="0.6"
          />
        </svg>
      </div>
    );
  }

  if (effect === 'ramadan') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-2.5 inset-x-0 flex justify-center z-20"
      >
        <span className="material-symbols-outlined material-symbol-filled text-[#6C1530] dark:text-[#FFB2BF] text-[14px] drop-shadow-xs">
          nights_stay
        </span>
      </div>
    );
  }

  if (effect === 'shaban') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-[-6px] flex items-center justify-center z-20"
      >
        <svg width="68" height="68" viewBox="0 0 68 68" className="w-[68px] h-[68px]">
          <circle cx="34" cy="34" r="31" fill="none" stroke="currentColor" className="text-[#276866]/35 dark:text-[#93D2CF]/45" strokeWidth="1" strokeDasharray="3 3" />
          <g transform="translate(34, 4)" className="text-[#6C1530] dark:text-[#FFB2BF]">
            <rect x="-3" y="-3" width="6" height="6" fill="none" stroke="currentColor" strokeWidth="1.2" />
            <rect x="-3" y="-3" width="6" height="6" fill="none" stroke="currentColor" strokeWidth="1.2" transform="rotate(45)" />
            <circle cx="0" cy="0" r="1.2" fill="currentColor" className="text-[#276866] dark:text-[#93D2CF]" />
          </g>
        </svg>
      </div>
    );
  }

  if (effect === 'rajab') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-[-6px] flex items-center justify-center z-20"
      >
        <svg width="68" height="68" viewBox="0 0 68 68" className="w-[68px] h-[68px]">
          <circle cx="34" cy="34" r="31" fill="none" stroke="currentColor" className="text-[#6C1530]/25 dark:text-[#FFB2BF]/35" strokeWidth="1" strokeDasharray="2 4" />
          <polygon points="34,0 35.6,3.5 39,5 35.6,6.5 34,10 32.4,6.5 29,5 32.4,3.5" fill="currentColor" className="text-[#276866] dark:text-[#93D2CF]" />
          <circle cx="24" cy="6" r="1.2" fill="currentColor" className="text-[#6C1530] dark:text-[#FFB2BF]" />
          <circle cx="44" cy="6" r="1.2" fill="currentColor" className="text-[#6C1530] dark:text-[#FFB2BF]" />
        </svg>
      </div>
    );
  }

  if (effect === 'eid_adha') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-[-6px] flex items-center justify-center z-20"
      >
        <svg width="68" height="68" viewBox="0 0 68 68" className="w-[68px] h-[68px]">
          <circle cx="34" cy="34" r="31" fill="none" stroke="#D4A853" strokeOpacity="0.6" strokeWidth="1" strokeDasharray="3 3" />
          <rect x="30.5" y="2.5" width="7" height="7" fill="currentColor" className="text-[#6C1530] dark:text-[#FFB2BF]" stroke="#D4A853" strokeWidth="1.1" transform="rotate(45 34 6)" />
          <circle cx="34" cy="6" r="1.3" fill="#D4A853" />
          <circle cx="24" cy="7" r="1.2" fill="currentColor" className="text-[#276866] dark:text-[#93D2CF]" />
          <circle cx="44" cy="7" r="1.2" fill="currentColor" className="text-[#276866] dark:text-[#93D2CF]" />
        </svg>
      </div>
    );
  }

  if (effect === 'syrian_national') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-[-6px] flex items-center justify-center z-20"
      >
        <svg width="68" height="68" viewBox="0 0 68 68" fill="none" className="w-[68px] h-[68px] overflow-visible">
          <g transform="translate(21,-2)">
            <rect x="0" y="0" width="26" height="16" rx="2.5" fill="#FFFFFF" stroke="currentColor" className="text-[#111111]/20 dark:text-white/30" strokeWidth="0.7" />
            <path d="M0 2.5 C0 1.12 1.12 0 2.5 0 H23.5 C24.88 0 26 1.12 26 2.5 V5.3 H0 V2.5 Z" fill="#007A3D" />
            <rect x="0" y="5.3" width="26" height="5.4" fill="#FFFFFF" />
            <path d="M0 10.7 H26 V13.5 C26 14.88 24.88 16 23.5 16 H2.5 C1.12 16 0 14.88 0 13.5 V10.7 Z" fill="#111111" />
            <polygon points="6.5,6.4 7,7.7 8.4,7.7 7.3,8.5 7.7,9.8 6.5,9 5.3,9.8 5.7,8.5 4.6,7.7 6,7.7" fill="#CE1126" />
            <polygon points="13,6.4 13.5,7.7 14.9,7.7 13.8,8.5 14.2,9.8 13,9 11.8,9.8 12.2,8.5 11.1,7.7 12.5,7.7" fill="#CE1126" />
            <polygon points="19.5,6.4 20,7.7 21.4,7.7 20.3,8.5 20.7,9.8 19.5,9 18.3,9.8 18.7,8.5 17.6,7.7 19,7.7" fill="#CE1126" />
          </g>
        </svg>
      </div>
    );
  }

  // eid_fitr
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-[-6px] flex items-center justify-center z-20"
    >
      <svg width="68" height="68" viewBox="0 0 68 68" className="w-[68px] h-[68px]">
        <circle cx="34" cy="34" r="31" fill="none" stroke="currentColor" className="text-[#6C1530]/25 dark:text-[#FFB2BF]/35" strokeWidth="1" strokeDasharray="2 3" />
        <g transform="translate(34, 5)" className="text-[#6C1530] dark:text-[#FFB2BF]">
          <circle cx="0" cy="-2.8" r="1.8" fill="currentColor" />
          <circle cx="2.8" cy="0" r="1.8" fill="currentColor" />
          <circle cx="0" cy="2.8" r="1.8" fill="currentColor" />
          <circle cx="-2.8" cy="0" r="1.8" fill="currentColor" />
          <circle cx="0" cy="0" r="1.3" fill="#D4A853" />
        </g>
        <g transform="translate(21, 9)" className="text-[#276866] dark:text-[#93D2CF]">
          <circle cx="0" cy="-1.8" r="1.2" fill="currentColor" />
          <circle cx="1.8" cy="0" r="1.2" fill="currentColor" />
          <circle cx="0" cy="1.8" r="1.2" fill="currentColor" />
          <circle cx="-1.8" cy="0" r="1.2" fill="currentColor" />
        </g>
        <g transform="translate(47, 9)" className="text-[#276866] dark:text-[#93D2CF]">
          <circle cx="0" cy="-1.8" r="1.2" fill="currentColor" />
          <circle cx="1.8" cy="0" r="1.2" fill="currentColor" />
          <circle cx="0" cy="1.8" r="1.2" fill="currentColor" />
          <circle cx="-1.8" cy="0" r="1.2" fill="currentColor" />
        </g>
      </svg>
    </div>
  );
});
