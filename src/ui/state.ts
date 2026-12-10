import { signal } from '@preact/signals';
import type { AirportIndex } from '../model/airports';
import type { Leg } from '../model/types';
import * as store from '../store/legs';

export const airports = signal<AirportIndex | null>(null);
export const legs = signal<Leg[]>([]);
export const legsLoaded = signal(false);
export const route = signal<string>(location.hash || '#/');

export interface Toast {
  message: string;
  action?: { label: string; run: () => void };
}
export const toast = signal<Toast | null>(null);
let toastTimer: ReturnType<typeof setTimeout> | undefined;
export function showToast(t: Toast, ms = 6000) {
  toast.value = t;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toast.value = null), ms);
}

window.addEventListener('hashchange', () => {
  route.value = location.hash || '#/';
  window.scrollTo(0, 0);
});
export function navigate(hash: string) {
  location.hash = hash;
}

export async function reloadLegs() {
  legs.value = await store.listLegs();
  legsLoaded.value = true;
}
export async function saveLeg(leg: Leg) {
  await store.putLeg(leg);
  await reloadLegs();
}
export async function removeLeg(leg: Leg) {
  await store.deleteLeg(leg.id);
  await reloadLegs();
  showToast({
    message: `Deleted ${leg.from} → ${leg.to}`,
    action: {
      label: 'Undo',
      run: () => {
        toast.value = null;
        void saveLeg(leg);
      },
    },
  });
}
