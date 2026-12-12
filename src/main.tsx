import {createRoot} from 'react-dom/client';
import {Capacitor} from '@capacitor/core';
import App from './App.tsx';
import './index.css';

if (typeof window !== 'undefined' && !Capacitor.isNativePlatform()) {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker
      .getRegistrations()
      .then((registrations) => {
        registrations.forEach((registration) => {
          const scriptUrl =
            registration.active?.scriptURL ||
            registration.installing?.scriptURL ||
            registration.waiting?.scriptURL ||
            '';
          if (!scriptUrl.endsWith('/sw-prayer.js')) {
            void registration.unregister();
          }
        });
      })
      .catch(() => {});

    navigator.serviceWorker
      .register('/sw-prayer.js', { scope: '/' })
      .then((registration) => {
        void registration.update().catch(() => {});
      })
      .catch(() => {});
  }
  if ('caches' in window) {
    caches
      .keys()
      .then((keys) => {
        keys
          .filter((k) => k.includes('workbox') || k.includes('precache'))
          .forEach((k) => {
            void caches.delete(k).catch(() => false);
          });
      })
      .catch(() => {});
  }
}

createRoot(document.getElementById('root')!).render(<App />);
