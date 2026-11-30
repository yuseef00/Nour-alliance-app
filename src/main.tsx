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
          void registration.unregister();
        });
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
