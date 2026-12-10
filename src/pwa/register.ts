import { signal } from '@preact/signals';
import { registerSW } from 'virtual:pwa-register';

/** Set when a new version has been downloaded and is waiting. */
export const updateReady = signal<null | (() => void)>(null);
export const offlineReady = signal(false);
export const online = signal(typeof navigator === 'undefined' ? true : navigator.onLine);

export function initPwa() {
  window.addEventListener('online', () => (online.value = true));
  window.addEventListener('offline', () => (online.value = false));
  if (!('serviceWorker' in navigator)) return;
  const update = registerSW({
    onNeedRefresh() {
      updateReady.value = () => void update(true);
    },
    onOfflineReady() {
      offlineReady.value = true;
    },
  });
}
