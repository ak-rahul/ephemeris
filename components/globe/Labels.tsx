'use client';

import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { occludedByEarth } from '@/lib/picking';
import { cn } from '@/lib/utils';

const projected = new THREE.Vector3();

/** Set like the annotations on a star chart: the display face in italic, on a slip of the page's paper. */
const BASE =
  'pointer-events-none absolute left-0 top-0 z-[1] flex items-center gap-1.5 whitespace-nowrap rounded-sm border px-2 py-0.5 font-display text-[15px] italic leading-snug transition-opacity duration-150 will-change-transform';

/**
 * A DOM label pinned to a moving 3D point. `getPosition` runs every frame;
 * the label hides when the point goes behind the Earth or the camera.
 *
 * The element is plain DOM, created here and placed beside the canvas, and
 * moved with a transform each frame. drei's <Html> gave every label its own
 * React root, which React 19 warns about when it unmounts mid-render, and
 * cost more per frame than a transform.
 */
export function SceneLabel({
  getPosition,
  text,
  swatch,
  placement = 'right',
  className,
}: {
  getPosition: () => readonly [number, number, number] | null;
  text: string;
  /** A colour key drawn before the text: the satellite's colour on the globe. */
  swatch?: string;
  /** Beside the point, or centred under it. */
  placement?: 'right' | 'below';
  className?: string;
}) {
  const parent = useThree((s) => s.gl.domElement.parentElement);
  const ref = useRef<HTMLDivElement | null>(null);

  // Rebuilt when the text changes, which is rare (a new hover or selection).
  useEffect(() => {
    if (!parent) return;
    const el = document.createElement('div');
    el.className = cn(BASE, 'border-rule-2 bg-paper/90 text-ink', className);
    el.style.opacity = '0';
    el.setAttribute('aria-hidden', 'true');
    if (swatch) {
      const dot = document.createElement('span');
      dot.className = 'inline-block size-2 shrink-0';
      dot.style.background = swatch;
      el.appendChild(dot);
    }
    el.appendChild(document.createTextNode(text));
    parent.appendChild(el);
    ref.current = el;
    return () => {
      el.remove();
      ref.current = null;
    };
  }, [parent, text, swatch, className]);

  useFrame(({ camera, size }) => {
    const el = ref.current;
    if (!el) return;
    const p = getPosition();
    if (!p || !p.every(Number.isFinite)) {
      el.style.opacity = '0';
      return;
    }
    const c = camera.position;
    projected.set(p[0], p[1], p[2]).project(camera);
    // Behind the camera, off screen or behind the planet.
    const hidden =
      projected.z > 1 ||
      Math.abs(projected.x) > 1.2 ||
      Math.abs(projected.y) > 1.2 ||
      occludedByEarth(c.x, c.y, c.z, p[0], p[1], p[2]);
    el.style.opacity = hidden ? '0' : '1';
    if (hidden) return;
    const x = Math.round((projected.x * 0.5 + 0.5) * size.width);
    const y = Math.round((-projected.y * 0.5 + 0.5) * size.height);
    el.style.transform =
      placement === 'right'
        ? `translate3d(${x}px, ${y}px, 0) translate(12px, -50%)`
        : `translate3d(${x}px, ${y}px, 0) translate(-50%, 10px)`;
  });

  return null;
}
