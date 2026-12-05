import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, WifiOff } from 'lucide-react';
import { Language } from '../types/nour';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

interface OfflineIndicatorProps {
  lang: Language;
  hasAudioBar?: boolean;
}

export const OfflineIndicator: React.FC<OfflineIndicatorProps> = ({ lang, hasAudioBar = false }) => {
  const isOnline = useOnlineStatus();
  const wasOfflineRef = useRef(false);
  const [showReconnected, setShowReconnected] = useState(false);

  useEffect(() => {
    if (!isOnline) {
      wasOfflineRef.current = true;
      setShowReconnected(false);
      return;
    }
    if (wasOfflineRef.current) {
      wasOfflineRef.current = false;
      setShowReconnected(true);
      const timer = window.setTimeout(() => setShowReconnected(false), 3500);
      return () => window.clearTimeout(timer);
    }
  }, [isOnline]);

  if (isOnline && !showReconnected) {
    return null;
  }

  const bottomOffset = hasAudioBar ? 'bottom-48 lg:bottom-28' : 'bottom-24 lg:bottom-6';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed ${bottomOffset} start-4 z-40 max-w-xs sm:max-w-sm rounded-full px-4 py-2 text-xs font-bold shadow-xl border flex items-center gap-2 transition-all ${
        !isOnline
          ? 'bg-[#6C1530]/95 dark:bg-[#8A2D46]/95 text-white border-white/25 backdrop-blur-md'
          : 'bg-[#276866] dark:bg-[#93D2CF] text-white dark:text-[#003736] border-white/25'
      }`}
    >
      {!isOnline ? (
        <>
          <span className="w-6 h-6 rounded-full bg-white/15 text-[#FFA8B9] flex items-center justify-center shrink-0">
            <WifiOff className="w-3.5 h-3.5" />
          </span>
          <span>
            {lang === 'ar'
              ? 'وضع عدم الاتصال · المصحف والأذكار والملفات المحفوظة متاحة'
              : 'Offline mode · Cached Quran, adhkar & downloads active'}
          </span>
        </>
      ) : (
        <>
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>
            {lang === 'ar'
              ? 'عاد الاتصال بالإنترنت · تم استئناف المزامنة'
              : 'Back online · Cloud sync resumed'}
          </span>
        </>
      )}
    </div>
  );
};
