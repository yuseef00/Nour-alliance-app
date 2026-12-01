import React from 'react';
import { AppAppearance } from '../types/nour';
import { DEFAULT_APP_APPEARANCE } from '../services/firebase';

interface AppBackdropProps {
  appearance?: AppAppearance;
}

export const AppBackdrop: React.FC<AppBackdropProps> = ({
  appearance = DEFAULT_APP_APPEARANCE,
}) => {
  if (appearance.backgroundType === 'none' || !appearance.backgroundUrl) return null;
  const isDefaultMosque = appearance.backgroundType === 'default_mosque';
  const safeOpacity = Math.min(0.14, Math.max(0.04, appearance.backgroundOpacity ?? 0.12));
  const safeBlur = Math.max(2, appearance.backgroundBlur ?? 2);

  return (
    <div className="fixed inset-0 z-0 pointer-events-none select-none overflow-hidden" aria-hidden="true">
      <img
        src={appearance.backgroundUrl}
        alt=""
        referrerPolicy="no-referrer"
        style={{
          opacity: safeOpacity,
          filter: `blur(${safeBlur}px)`,
        }}
        className={`w-full h-full ${
          isDefaultMosque
            ? 'object-contain object-bottom mx-auto mix-blend-multiply dark:mix-blend-screen'
            : 'object-cover object-center'
        }`}
      />
      <div className="absolute inset-0 bg-[#f7f3ea]/35 dark:bg-[#0b1411]/45" />
    </div>
  );
};
