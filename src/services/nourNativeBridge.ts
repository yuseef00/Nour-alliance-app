import { Capacitor, PluginListenerHandle, registerPlugin } from '@capacitor/core';

export type NativeMediaActionType = 'toggle' | 'prev' | 'next' | 'stop' | 'seek';
export type NativeAthanActionType = 'stop' | 'stop_flip';
export type NativePrayerActionType = 'refresh';

export interface NativePinnedPrayerBarOptions {
  title: string;
  body: string;
  subText?: string;
  summaryText?: string;
  refreshLabel?: string;
  stopAthanLabel?: string;
  showStopAthan?: boolean;
  headerTitle?: string;
  badgeLabel?: string;
  city?: string;
  nextTitleLabel?: string;
  nextLabel?: string;
  nextTimeStr?: string;
  nextPrayerKey?: string;
  remainingLabel?: string;
  nowBadgeText?: string;
  isPrayerNow?: boolean;
  nextTriggerMs?: number;
  progressPercent?: number;
  fajrLabel?: string;
  fajrTime?: string;
  dhuhrLabel?: string;
  dhuhrTime?: string;
  asrLabel?: string;
  asrTime?: string;
  maghribLabel?: string;
  maghribTime?: string;
  ishaLabel?: string;
  ishaTime?: string;
}

export interface NativePrayerWidgetOptions {
  title: string;
  city: string;
  nextPill: string;
  nextKey: string;
  fajrLabel: string;
  fajrTime: string;
  dhuhrLabel: string;
  dhuhrTime: string;
  asrLabel: string;
  asrTime: string;
  maghribLabel: string;
  maghribTime: string;
  ishaLabel: string;
  ishaTime: string;
}

export interface NativeAdhanOverlayAlarmItem {
  triggerAtMs: number;
  prayerKey: string;
  title: string;
  timeStr: string;
  city: string;
  dua: string;
  soundKey: string;
  customSlotKey?: string;
  isPrepReminder?: boolean;
}

interface NourNativePluginInterface {
  showPinnedPrayerNotification(options: NativePinnedPrayerBarOptions): Promise<void>;
  clearPinnedPrayerNotification(): Promise<void>;
  stopNativeAthanNotification(): Promise<void>;
  setAthanFlipMonitor(options: { active: boolean; enabled: boolean }): Promise<void>;
  updatePrayerWidget(options: NativePrayerWidgetOptions): Promise<void>;
  canDrawOverlays(): Promise<{ granted?: boolean; canUseFullScreenIntent?: boolean }>;
  requestOverlayPermission(): Promise<void>;
  requestFullScreenIntentPermission(): Promise<void>;
  scheduleAdhanOverlays(options: { alarmsJson: string; flipEnabled: boolean }): Promise<{ scheduled?: number }>;
  cancelAdhanOverlays(): Promise<void>;
  testAdhanOverlay(options: {
    title: string;
    timeStr: string;
    city: string;
    dua: string;
    soundKey: string;
    customSlotKey?: string;
    flipEnabled: boolean;
  }): Promise<void>;
  stopAdhanOverlay(): Promise<void>;
  savePrayerAudioFile(options: {
    slotKey: string;
    base64Data?: string;
    downloadUrl?: string;
  }): Promise<{ saved?: boolean; path?: string }>;
  clearPrayerAudioFile(options: { slotKey: string }): Promise<{ cleared?: boolean }>;
  syncMediaPlayback(options: {
    active: boolean;
    playing: boolean;
    canSkip: boolean;
    title: string;
    subtitle: string;
    album?: string;
    artworkPath?: string;
    positionMs?: number;
    durationMs?: number;
  }): Promise<void>;
  openExternalUrl(options: { url: string }): Promise<void>;
  consumePendingAuthCallback(): Promise<{ url?: string | null }>;
  downloadAudioToDevice(options: {
    url: string;
    fileName: string;
    title: string;
    subtitle?: string;
  }): Promise<{ queued?: boolean; downloadId?: number; fileName?: string; folder?: string }>;
  addListener(
    eventName: 'mediaAction',
    listenerFunc: (event: { action?: NativeMediaActionType; seekMs?: number }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'athanAction',
    listenerFunc: (event: { action?: NativeAthanActionType }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'prayerAction',
    listenerFunc: (event: { action?: NativePrayerActionType }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'nativeAuthCallback',
    listenerFunc: (event: { url?: string }) => void
  ): Promise<PluginListenerHandle>;
}

const NourNative = registerPlugin<NourNativePluginInterface>('NourNative');

export async function showNativePinnedPrayerBar(
  options: NativePinnedPrayerBarOptions
): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;
  try {
    await NourNative.showPinnedPrayerNotification(options);
    return true;
  } catch {
    return false;
  }
}

export async function clearNativePinnedPrayerBar(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await NourNative.clearPinnedPrayerNotification();
  } catch {
    // ignore native cleanup errors
  }
}

export async function stopNativeAthanNotification(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await NourNative.stopNativeAthanNotification();
  } catch {
    // ignore native notification cancel warnings
  }
}

export async function setNativeAthanFlipMonitor(active: boolean, enabled: boolean): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await NourNative.setAthanFlipMonitor({ active, enabled });
  } catch {
    // ignore sensor monitor errors on restricted devices
  }
}

export async function syncNativeMediaPlayback(options: {
  active: boolean;
  playing: boolean;
  canSkip: boolean;
  title: string;
  subtitle: string;
  album?: string;
  artworkPath?: string;
  positionMs?: number;
  durationMs?: number;
}): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await NourNative.syncMediaPlayback(options);
  } catch {
    // ignore foreground service bridge warnings
  }
}

export async function updateNativePrayerWidget(options: NativePrayerWidgetOptions): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await NourNative.updatePrayerWidget(options);
  } catch {
    // ignore widget update warnings on unsupported platforms
  }
}

export function addNativeMediaActionListener(
  callback: (action: NativeMediaActionType, seekMs?: number) => void
): () => void {
  if (!Capacitor.isNativePlatform()) return () => {};
  let handle: PluginListenerHandle | null = null;
  let cancelled = false;

  void NourNative.addListener('mediaAction', (event) => {
    if (!cancelled && event?.action) {
      callback(event.action, event.seekMs);
    }
  })
    .then((h) => {
      if (cancelled) {
        void h.remove();
      } else {
        handle = h;
      }
    })
    .catch(() => {});

  return () => {
    cancelled = true;
    if (handle) {
      void handle.remove();
      handle = null;
    }
  };
}

export function addNativeAthanActionListener(
  callback: (action: NativeAthanActionType) => void
): () => void {
  if (!Capacitor.isNativePlatform()) return () => {};
  let handle: PluginListenerHandle | null = null;
  let cancelled = false;

  void NourNative.addListener('athanAction', (event) => {
    if (!cancelled && event?.action) {
      callback(event.action);
    }
  })
    .then((h) => {
      if (cancelled) {
        void h.remove();
      } else {
        handle = h;
      }
    })
    .catch(() => {});

  return () => {
    cancelled = true;
    if (handle) {
      void handle.remove();
      handle = null;
    }
  };
}

export function addNativePrayerActionListener(
  callback: (action: NativePrayerActionType) => void
): () => void {
  if (!Capacitor.isNativePlatform()) return () => {};
  let handle: PluginListenerHandle | null = null;
  let cancelled = false;

  void NourNative.addListener('prayerAction', (event) => {
    if (!cancelled && event?.action) {
      callback(event.action);
    }
  })
    .then((h) => {
      if (cancelled) {
        void h.remove();
      } else {
        handle = h;
      }
    })
    .catch(() => {});

  return () => {
    cancelled = true;
    if (handle) {
      void handle.remove();
      handle = null;
    }
  };
}

export async function openExternalBrowserUrl(url: string): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;
  try {
    await NourNative.openExternalUrl({ url });
    return true;
  } catch {
    return false;
  }
}

export async function consumePendingNativeAuthCallback(): Promise<string | null> {
  if (!Capacitor.isNativePlatform()) return null;
  try {
    const res = await NourNative.consumePendingAuthCallback();
    return res?.url ? String(res.url) : null;
  } catch {
    return null;
  }
}

export function addNativeAuthCallbackListener(callback: (url: string) => void): () => void {
  if (!Capacitor.isNativePlatform()) return () => {};
  let handle: PluginListenerHandle | null = null;
  let cancelled = false;

  void NourNative.addListener('nativeAuthCallback', (event) => {
    if (!cancelled && event?.url) {
      callback(String(event.url));
    }
  })
    .then((h) => {
      if (cancelled) {
        void h.remove();
      } else {
        handle = h;
      }
    })
    .catch(() => {});

  return () => {
    cancelled = true;
    if (handle) {
      void handle.remove();
      handle = null;
    }
  };
}

export async function getNativeOverlayPermissionsStatus(): Promise<{
  granted: boolean;
  canUseFullScreenIntent: boolean;
}> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') {
    return { granted: false, canUseFullScreenIntent: false };
  }
  try {
    const res = await NourNative.canDrawOverlays();
    return {
      granted: Boolean(res?.granted),
      canUseFullScreenIntent: res?.canUseFullScreenIntent !== false,
    };
  } catch {
    return { granted: false, canUseFullScreenIntent: false };
  }
}

export async function requestNativeOverlayPermission(): Promise<void> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return;
  try {
    await NourNative.requestOverlayPermission();
  } catch {
    // ignore OS intent errors
  }
}

export async function requestNativeFullScreenIntentPermission(): Promise<void> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return;
  try {
    await NourNative.requestFullScreenIntentPermission();
  } catch {
    // ignore OS intent errors
  }
}

export async function scheduleNativeAdhanOverlays(
  alarms: NativeAdhanOverlayAlarmItem[],
  flipEnabled: boolean
): Promise<number> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return 0;
  try {
    const res = await NourNative.scheduleAdhanOverlays({
      alarmsJson: JSON.stringify(alarms),
      flipEnabled,
    });
    return typeof res?.scheduled === 'number' ? res.scheduled : 0;
  } catch {
    return 0;
  }
}

export async function cancelNativeAdhanOverlays(): Promise<void> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return;
  try {
    await NourNative.cancelAdhanOverlays();
  } catch {
    // ignore alarm cancel warnings
  }
}

export async function testNativeAdhanOverlay(options: {
  title: string;
  timeStr: string;
  city: string;
  dua: string;
  soundKey: string;
  customSlotKey?: string;
  flipEnabled: boolean;
}): Promise<boolean> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return false;
  try {
    await NourNative.testAdhanOverlay(options);
    return true;
  } catch {
    return false;
  }
}

export async function stopNativeAdhanOverlay(): Promise<void> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return;
  try {
    await NourNative.stopAdhanOverlay();
  } catch {
    // ignore stop overlay warnings
  }
}

export async function saveNativePrayerAudioFile(options: {
  slotKey: string;
  base64Data?: string;
  downloadUrl?: string;
}): Promise<boolean> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return false;
  try {
    const res = await NourNative.savePrayerAudioFile(options);
    return Boolean(res?.saved);
  } catch {
    return false;
  }
}

export async function clearNativePrayerAudioFile(slotKey: string): Promise<void> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return;
  try {
    await NourNative.clearPrayerAudioFile({ slotKey });
  } catch {
    // ignore native file cleanup errors
  }
}

export async function downloadNativeAudioToDevice(options: {
  url: string;
  fileName: string;
  title: string;
  subtitle?: string;
}): Promise<{ queued: boolean; fileName?: string; folder?: string }> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') {
    return { queued: false };
  }
  try {
    const res = await NourNative.downloadAudioToDevice(options);
    return {
      queued: Boolean(res?.queued),
      fileName: res?.fileName,
      folder: res?.folder,
    };
  } catch {
    return { queued: false };
  }
}

