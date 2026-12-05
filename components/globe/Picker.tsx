'use client';

import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { pickSatellite } from '@/lib/picking';
import { useApp } from '@/lib/store';
import type { Swarm } from '@/lib/swarm';

/** Hover and click selection for the point cloud. */
export function Picker({ swarm }: { swarm: Swarm }) {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);

  useEffect(() => {
    const el = gl.domElement;
    let down: { x: number; y: number } | null = null;
    let frame = 0;

    const pick = (e: PointerEvent, radius: number) => {
      const rect = el.getBoundingClientRect();
      return pickSatellite(swarm, camera, e.clientX - rect.left, e.clientY - rect.top, rect.width, rect.height, radius);
    };

    const onMove = (e: PointerEvent) => {
      if (down || e.pointerType !== 'mouse') return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const hit = pick(e, 10);
        useApp.getState().setHovered(hit);
        el.style.cursor = hit === null ? '' : 'pointer';
      });
    };

    const onDown = (e: PointerEvent) => {
      down = { x: e.clientX, y: e.clientY };
    };

    const onUp = (e: PointerEvent) => {
      const start = down;
      down = null;
      if (!start || Math.hypot(e.clientX - start.x, e.clientY - start.y) > 5) return;
      // Fingers are less precise than a mouse pointer.
      const hit = pick(e, e.pointerType === 'mouse' ? 10 : 22);
      const { select, selected } = useApp.getState();
      if (hit !== null) select(hit);
      else if (selected !== null && e.pointerType === 'mouse') select(null);
    };

    const onLeave = () => useApp.getState().setHovered(null);

    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointerleave', onLeave);
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointerleave', onLeave);
    };
  }, [gl, camera, swarm]);

  return null;
}
