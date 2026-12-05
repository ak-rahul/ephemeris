'use client';

import { useEffect } from 'react';
import { RATES } from '@/lib/rates';
import { clock } from '@/lib/clock';
import { useApp } from '@/lib/store';

function isTyping(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  return !!el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));
}

export function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const app = useApp.getState();
      // The sky view covers everything and handles its own keys: Escape there closes it, not the selection.
      if (app.skyViewOpen) return;
      // A dialog or popover that closed on this key has already handled it (Radix marks it so):
      // Escape there closes the window, and must not then clear the selection too.
      if (e.defaultPrevented) return;

      if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !isTyping(e.target))) {
        e.preventDefault();
        app.setSearchOpen(!app.searchOpen);
        return;
      }
      if (isTyping(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      // Leave keys alone while a dialog is open; it handles its own.
      if (app.searchOpen || app.locationOpen) return;

      if (e.key === 'Escape') app.select(null);
      else if (e.key === ' ' && (e.target as HTMLElement)?.tagName !== 'BUTTON') {
        e.preventDefault();
        clock.togglePaused();
      } else if (e.key === 'l' || e.key === 'L') clock.goLive();
      else if ((e.key === 'f' || e.key === 'F') && app.selected !== null) app.setFollow(!app.follow);
      else if ((e.key === 's' || e.key === 'S') && app.selected !== null) {
        const sat = app.satellites[app.selected];
        if (sat) app.toggleFavourite(sat.noradId);
      } else if (e.key === 'v' || e.key === 'V') app.setSkyViewOpen(true);
      else if (/^[1-5]$/.test(e.key)) clock.setRate(RATES[Number(e.key) - 1]);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
