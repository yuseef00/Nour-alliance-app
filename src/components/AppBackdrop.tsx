import React from 'react';
import { AppAppearance } from '../types/nour';
import { DEFAULT_APP_APPEARANCE } from '../services/firebase';
import crystalBackdropImg from '../assets/images/crystal_player_backdrop_1796480054499.jpg';

interface AppBackdropProps {
  appearance?: AppAppearance;
}

export const AppBackdrop: React.FC<AppBackdropProps> = ({
  appearance = DEFAULT_APP_APPEARANCE,
}) => {
  const hasCustomImage =
    appearance.backgroundType !== 'none' &&
    appearance.backgroundType !== 'default_mosque' &&
    Boolean(appearance.backgroundUrl);
  const safeOpacity = Math.min(0.22, Math.max(0.06, appearance.backgroundOpacity ?? 0.14));
  const safeBlur = Math.max(2, appearance.backgroundBlur ?? 3);

  return (
    <div className="fixed inset-0 z-0 pointer-events-none select-none overflow-hidden" aria-hidden="true">
      {/* Base Crystal ("بلور") Atmospheric Artwork */}
      <img
        src={hasCustomImage ? appearance.backgroundUrl : crystalBackdropImg}
        alt=""
        referrerPolicy="no-referrer"
        style={
          hasCustomImage
            ? {
                opacity: safeOpacity,
                filter: `blur(${safeBlur}px)`,
              }
            : undefined
        }
        className={`w-full h-full object-cover object-center ${
          hasCustomImage ? '' : 'opacity-28 dark:opacity-18 scale-105'
        }`}
      />
      <div className="absolute inset-0 bg-gradient-to-b from-[#FDF8F9]/82 via-[#FDF8F9]/76 to-[#F7F2F3]/90 dark:from-[#141314]/88 dark:via-[#141314]/86 dark:to-[#1C1B1C]/95" />
      <div className="absolute -top-24 -start-24 w-80 h-80 rounded-full bg-[#F8DCDF]/55 dark:bg-[#8A2D46]/20 blur-3xl" />
      <div className="absolute -bottom-24 -end-24 w-96 h-96 rounded-full bg-[#AEEEEB]/40 dark:bg-[#00504E]/22 blur-3xl" />
    </div>
  );
};

