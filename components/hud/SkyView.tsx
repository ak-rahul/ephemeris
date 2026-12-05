'use client';

import { X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { CATEGORY_BY_ID } from '@/lib/catalog/groups';
import { compass } from '@/lib/format';
import { clock } from '@/lib/clock';
import { satellitesOverhead, type Overhead } from '@/lib/overhead';
import { skyObjects, type SkyObject } from '@/lib/sky';
import {
  alphaFromHeading,
  basisFromLook,
  basisFromOrientation,
  lookOf,
  project,
  screenAngle,
  skyVector,
  type ViewBasis,
} from '@/lib/sky-view';
import { isLandmark } from '@/lib/tonight';
import { useApp } from '@/lib/store';
import { getSwarm } from '@/lib/swarm';
import { lookAnglesFromEci, gmstAt } from '@/lib/orbit/propagate';
import { SUN_DARK_DEG } from '@/lib/orbit/passes';
import { sunPositionEciKm } from '@/lib/orbit/sun';

const FOV_DEG = 60;
const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
/** Satellites named in the words for screen readers; the rest are counted. */
const SAID_LIMIT = 15;
/** Degrees an arrow key turns the view; with Shift, a finer step. */
const KEY_STEP_DEG = 10;

/** A look set by hand: any bearing, and from just below the horizon to just short of straight up. */
function levelLook(azimuthDeg: number, elevationDeg: number) {
  return { azimuthDeg: ((azimuthDeg % 360) + 360) % 360, elevationDeg: Math.max(-10, Math.min(89, elevationDeg)) };
}

type OrientationWithCompass = DeviceOrientationEvent & { webkitCompassHeading?: number };
type PermissionRequester = { requestPermission?: () => Promise<'granted' | 'denied'> };

/**
 * Ask for the phone's orientation, where the browser asks first (iOS). Must
 * run in the tap that opens the view.
 */
export async function askForOrientation(): Promise<boolean> {
  const request = (globalThis.DeviceOrientationEvent as unknown as PermissionRequester | undefined)?.requestPermission;
  if (!request) return true;
  try {
    return (await request()) === 'granted';
  } catch {
    return false;
  }
}

/**
 * The sky drawn as seen through the phone held up to it: satellites above the
 * horizon, the Moon, planets and Sun, the horizon and its compass points.
 * With no orientation sensor (or none allowed) the view is turned by
 * dragging. Tap a satellite to show it on the globe.
 */
export function SkyView() {
  const open = useApp((s) => s.skyViewOpen);
  const setOpen = useApp((s) => s.setSkyViewOpen);
  const observer = useApp((s) => s.observer);
  const canvas = useRef<HTMLCanvasElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const [sensor, setSensor] = useState(false);
  const sensorOn = useRef(false);
  const basis = useRef<ViewBasis>(basisFromLook(180, 30));
  const look = useRef({ azimuthDeg: 180, elevationDeg: 30 });
  const drawn = useRef<{ x: number; y: number; index: number }[]>([]);
  // What is in view, in words, for screen readers: the canvas itself says nothing.
  const [said, setSaid] = useState<{ looking: string; items: string[] }>({ looking: '', items: [] });

  // Take the focus while open, and give it back after: keys meant for the sky
  // must not also reach what was focused behind it (the time ruler would turn with the arrows).
  useEffect(() => {
    if (!open) return;
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    panel.current?.focus();
    return () => {
      if (before?.isConnected) before.focus();
    };
  }, [open]);

  // Escape closes; without a sensor, the arrow keys look around as dragging does.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return setOpen(false);
      // The close button is the only control: Tab stays on it rather than wandering behind the view.
      if (e.key === 'Tab') {
        e.preventDefault();
        closeButton.current?.focus();
        return;
      }
      const turn = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
      if (!turn || sensorOn.current) return;
      e.preventDefault();
      const step = e.shiftKey ? KEY_STEP_DEG / 5 : KEY_STEP_DEG;
      look.current = levelLook(look.current.azimuthDeg + turn[0] * step, look.current.elevationDeg + turn[1] * step);
      basis.current = basisFromLook(look.current.azimuthDeg, look.current.elevationDeg);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setOpen]);

  // The phone's orientation, absolute (compass-referenced) where the browser gives it.
  useEffect(() => {
    if (!open) return;
    let absolute = false;
    const handle = (e: OrientationWithCompass, isAbsolute: boolean) => {
      if (e.beta === null || e.gamma === null) return;
      let alpha: number | null = null;
      if (typeof e.webkitCompassHeading === 'number') alpha = alphaFromHeading(e.webkitCompassHeading);
      else if (isAbsolute || e.absolute) alpha = e.alpha;
      if (alpha === null) return;
      basis.current = basisFromOrientation(alpha, e.beta, e.gamma, screenAngle());
      sensorOn.current = true;
      setSensor(true);
    };
    const onAbsolute = (e: Event) => {
      absolute = true;
      handle(e as OrientationWithCompass, true);
    };
    const onRelative = (e: Event) => !absolute && handle(e as OrientationWithCompass, false);
    window.addEventListener('deviceorientationabsolute', onAbsolute);
    window.addEventListener('deviceorientation', onRelative);
    return () => {
      window.removeEventListener('deviceorientationabsolute', onAbsolute);
      window.removeEventListener('deviceorientation', onRelative);
      sensorOn.current = false;
    };
  }, [open]);

  // Draw at the display's rate; the positions themselves are refreshed once a second.
  useEffect(() => {
    if (!open || !observer) return;
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx) return;
    let sats: Overhead[] = [];
    let objects: SkyObject[] = [];
    let sun = { azimuthDeg: 0, elevationDeg: -90 };
    const refresh = () => {
      const t = clock.now();
      const swarm = getSwarm();
      if (swarm) {
        if (Math.abs(t - swarm.time) > 2000) swarm.update(t);
        sats = satellitesOverhead(swarm, observer, swarm.time, 0);
      }
      objects = skyObjects(observer, t);
      sun = lookAnglesFromEci(observer, sunPositionEciKm(t), gmstAt(t));
    };
    refresh();
    const timer = setInterval(refresh, 1000);

    // Every few seconds, the view in words: where it points, then the Sun, Moon, planets and satellites in it.
    const describe = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      const inView = (az: number, elev: number) => {
        const p = project(skyVector(az, elev), basis.current, w, h, FOV_DEG);
        return !!p && p.x >= 0 && p.x <= w && p.y >= 0 && p.y <= h;
      };
      const where = (az: number, elev: number) => `${Math.round(elev)}° up, ${compass(az)}`;
      const { satellites } = useApp.getState();
      const dark = sun.elevationDeg <= SUN_DARK_DEG;
      const items: string[] = [];
      if (sun.elevationDeg > -5 && inView(sun.azimuthDeg, sun.elevationDeg))
        items.push(`The Sun, ${where(sun.azimuthDeg, sun.elevationDeg)}: do not look at it`);
      for (const o of objects)
        if (o.elevationDeg > -5 && inView(o.azimuthDeg, o.elevationDeg))
          items.push(`${o.name}, ${where(o.azimuthDeg, o.elevationDeg)}`);
      const shown = sats.filter((s) => satellites[s.index] && inView(s.azimuthDeg, s.elevationDeg));
      for (const s of shown.slice(0, SAID_LIMIT))
        items.push(
          `${satellites[s.index].name}, ${where(s.azimuthDeg, s.elevationDeg)}${dark ? (s.sunlit ? ', sunlit' : ', in shadow') : ''}`,
        );
      if (shown.length > SAID_LIMIT) items.push(`and ${shown.length - SAID_LIMIT} more satellites`);
      const centre = lookOf(basis.current);
      setSaid({ looking: `Looking ${where(centre.azimuthDeg, centre.elevationDeg)}.`, items });
    };
    const first = setTimeout(describe, 500);
    const words = setInterval(describe, 5000);

    const css = getComputedStyle(document.documentElement);
    const color = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
    const ink = color('--color-ink', '#eee');
    const ink3 = color('--color-ink-3', '#889');
    const rule = color('--color-rule-2', '#445');
    const naples = color('--color-wada-naples', '#f3e19a');
    const cinnamon = color('--color-wada-cinnamon', '#e9b07a');
    const sans = getComputedStyle(document.body).fontFamily;

    let frame = 0;
    const draw = () => {
      frame = requestAnimationFrame(draw);
      const dpr = window.devicePixelRatio || 1;
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (el.width !== Math.round(w * dpr)) el.width = Math.round(w * dpr);
      if (el.height !== Math.round(h * dpr)) el.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const b = basis.current;
      const at = (az: number, el2: number) => project(skyVector(az, el2), b, w, h, FOV_DEG);

      // The ground, shaded below the horizon, and the horizon itself with its compass points.
      ctx.strokeStyle = rule;
      ctx.lineWidth = 1;
      for (const elev of [0, 30, 60]) {
        ctx.setLineDash(elev ? [2, 6] : []);
        ctx.beginPath();
        let pen = false;
        for (let az = 0; az <= 360; az += 2) {
          const p = at(az, elev);
          if (!p) {
            pen = false;
            continue;
          }
          if (pen) ctx.lineTo(p.x, p.y);
          else ctx.moveTo(p.x, p.y);
          pen = true;
        }
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.font = `italic 16px ${sans}`;
      ctx.textAlign = 'center';
      ctx.fillStyle = ink3;
      COMPASS.forEach((label, i) => {
        const p = at(i * 45, 0);
        if (p) ctx.fillText(label, p.x, p.y + 20);
      });

      // Satellites: a dot each, named if they are the ones people look for. In a dark sky,
      // those in Earth's shadow cannot be seen and are drawn faint.
      const { satellites, selected } = useApp.getState();
      const dark = sun.elevationDeg <= SUN_DARK_DEG;
      const hits: { x: number; y: number; index: number }[] = [];
      ctx.font = `12px ${sans}`;
      ctx.textAlign = 'left';
      for (const s of sats) {
        const p = at(s.azimuthDeg, s.elevationDeg);
        if (!p || p.x < -10 || p.x > w + 10 || p.y < -10 || p.y > h + 10) continue;
        const sat = satellites[s.index];
        if (!sat) continue;
        const named = isLandmark(sat) || s.index === selected;
        ctx.globalAlpha = dark && !s.sunlit ? 0.3 : 1;
        ctx.fillStyle = CATEGORY_BY_ID.get(sat.category)?.color ?? ink;
        ctx.beginPath();
        ctx.arc(p.x, p.y, named ? 4 : 2, 0, Math.PI * 2);
        ctx.fill();
        if (named) {
          ctx.fillStyle = s.index === selected ? cinnamon : ink;
          ctx.fillText(dark && !s.sunlit ? `${sat.name} (in shadow)` : sat.name, p.x + 7, p.y + 4);
        }
        ctx.globalAlpha = 1;
        hits.push({ x: p.x, y: p.y, index: s.index });
      }
      drawn.current = hits;

      // The Moon, planets and Sun, over the satellites.
      ctx.font = `italic 14px ${sans}`;
      for (const o of objects) {
        if (o.elevationDeg < -5) continue;
        const p = at(o.azimuthDeg, o.elevationDeg);
        if (!p) continue;
        ctx.fillStyle = naples;
        ctx.beginPath();
        ctx.arc(p.x, p.y, o.kind === 'moon' ? 9 : 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillText(o.name, p.x + (o.kind === 'moon' ? 13 : 8), p.y + 4);
      }
      const sp = sun.elevationDeg > -5 ? at(sun.azimuthDeg, sun.elevationDeg) : null;
      if (sp) {
        ctx.strokeStyle = cinnamon;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 14, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = cinnamon;
        ctx.fillText('Sun: do not look at it', sp.x + 18, sp.y + 4);
      }

      // A cross at the centre, and where it points.
      const centre = lookOf(b);
      ctx.strokeStyle = ink3;
      ctx.beginPath();
      ctx.moveTo(w / 2 - 8, h / 2);
      ctx.lineTo(w / 2 + 8, h / 2);
      ctx.moveTo(w / 2, h / 2 - 8);
      ctx.lineTo(w / 2, h / 2 + 8);
      ctx.stroke();
      ctx.fillStyle = ink3;
      ctx.textAlign = 'center';
      ctx.font = `12px ${sans}`;
      ctx.fillText(
        `${Math.round(centre.azimuthDeg)}° ${COMPASS[Math.round(centre.azimuthDeg / 45) % 8]}, ${Math.round(centre.elevationDeg)}° up`,
        w / 2,
        h - 24,
      );
    };
    draw();
    return () => {
      cancelAnimationFrame(frame);
      clearInterval(timer);
      clearTimeout(first);
      clearInterval(words);
    };
  }, [open, observer]);

  if (!open) return null;

  // Without a sensor, drag to look around: across turns the bearing, up and down the elevation.
  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const start = { x: e.clientX, y: e.clientY, ...look.current };
    let moved = false;
    const h = e.currentTarget.clientHeight;
    const perPixel = FOV_DEG / h;
    const move = (m: PointerEvent) => {
      if (Math.hypot(m.clientX - start.x, m.clientY - start.y) > 4) moved = true;
      if (sensor) return;
      look.current = levelLook(
        start.azimuthDeg - (m.clientX - start.x) * perPixel,
        start.elevationDeg + (m.clientY - start.y) * perPixel,
      );
      basis.current = basisFromLook(look.current.azimuthDeg, look.current.elevationDeg);
    };
    const up = (u: PointerEvent) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      if (moved) return;
      // A tap: the nearest satellite within reach is shown on the globe.
      const rect = canvas.current!.getBoundingClientRect();
      const x = u.clientX - rect.left;
      const y = u.clientY - rect.top;
      let best: { index: number; d: number } | null = null;
      for (const p of drawn.current) {
        const d = Math.hypot(p.x - x, p.y - y);
        if (d < 24 && (!best || d < best.d)) best = { index: p.index, d };
      }
      if (best) {
        useApp.getState().select(best.index);
        setOpen(false);
      }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  return (
    <div
      ref={panel}
      tabIndex={-1}
      className="fixed inset-0 z-50 bg-space outline-none"
      role="dialog"
      aria-modal="true"
      aria-label="Sky view"
    >
      <canvas ref={canvas} className="size-full touch-none" onPointerDown={onPointerDown} aria-hidden />
      <div className="sr-only">
        <p>{said.looking}</p>
        {said.items.length > 0 ? (
          <ul aria-label="In view, highest satellites first">
            {said.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        ) : (
          <p>Nothing above the horizon in view.</p>
        )}
      </div>
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between p-4">
        <div>
          <p className="font-display text-2xl italic">Sky view</p>
          <p className="max-w-72 text-xs text-ink-3">
            {!observer
              ? 'Set your location first.'
              : sensor
                ? 'Hold the phone up to the sky. The compass can be off by a few degrees: wave the phone in a figure of eight to settle it.'
                : 'Drag or use the arrow keys to look around. On a phone, the view follows it as you hold it up.'}{' '}
            Faint dots are in Earth’s shadow after dark, and cannot be seen. Tap a satellite to show it on the globe.
          </p>
        </div>
        <Button
          ref={closeButton}
          variant="outline"
          size="icon"
          className="pointer-events-auto rounded-full bg-transparent"
          onClick={() => setOpen(false)}
          aria-label="Close the sky view"
        >
          <X />
        </Button>
      </div>
    </div>
  );
}
