'use client';

import { useSyncExternalStore } from 'react';

/** Chromium's offer to install the page as an app; not in the DOM typings. */
interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let offer: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());

// Listened for as soon as this module loads: the browser makes its offer
// early, often while the catalog is still downloading and before any
// component that would show the button is on screen.
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    offer = event as InstallPromptEvent;
    changed();
  });
  window.addEventListener('appinstalled', () => {
    offer = null;
    changed();
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * A function that offers to install Ephemeris as an app, or null where the
 * browser makes no such offer (already installed, or Safari and Firefox,
 * which install from their own menus).
 */
export function useInstallPrompt(): (() => Promise<void>) | null {
  const current = useSyncExternalStore(
    subscribe,
    () => offer,
    () => null,
  );
  if (!current) return null;
  return async () => {
    await current.prompt();
    await current.userChoice;
    // An offer can be used once; the browser makes a new one if it is dismissed.
    offer = null;
    changed();
  };
}
