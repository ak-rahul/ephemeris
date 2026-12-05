'use client';

import { useEffect } from 'react';
import { toast } from 'sonner';
import { useApp } from '@/lib/store';

/**
 * Register the service worker (public/sw.js) in production, so the app opens
 * and runs without a connection, and say when the connection comes and goes.
 * In development any worker left by a production build is removed: it would
 * answer from its caches and hide edits.
 */
export function useServiceWorker() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    if (process.env.NODE_ENV !== 'production') {
      void navigator.serviceWorker.getRegistrations().then((all) => all.forEach((r) => r.unregister()));
      return;
    }
    navigator.serviceWorker.register('/sw.js').catch((err: Error) => console.warn('Offline support unavailable:', err.message));
    // A tapped pass alert asks the open page to show its satellite.
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; noradId?: unknown } | null;
      if (data?.type === 'select' && typeof data.noradId === 'number') useApp.getState().selectByNorad(data.noradId);
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, []);

  useEffect(() => {
    const offline = () =>
      toast('You are offline', {
        id: 'connection',
        description: 'Satellites keep moving from the elements already downloaded, and passes can still be predicted.',
      });
    const online = () => toast.success('Back online', { id: 'connection' });
    window.addEventListener('offline', offline);
    window.addEventListener('online', online);
    return () => {
      window.removeEventListener('offline', offline);
      window.removeEventListener('online', online);
    };
  }, []);
}
