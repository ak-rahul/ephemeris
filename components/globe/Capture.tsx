'use client';

import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { setGlobeGrab } from '@/lib/capture';

/**
 * Answers requests for a picture of the globe: asks for a frame, and once
 * it is drawn (effects included) copies the canvas before the browser clears
 * it. The copy is made in a microtask queued from the frame, which runs
 * after every renderer of that frame and before the frame is shown.
 */
export function Capture() {
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  const waiting = useRef<((canvas: HTMLCanvasElement) => void)[]>([]);

  useEffect(() => {
    setGlobeGrab(
      () =>
        new Promise((resolve) => {
          waiting.current.push(resolve);
          invalidate();
        }),
    );
    return () => setGlobeGrab(null);
  }, [invalidate]);

  useFrame(() => {
    if (!waiting.current.length) return;
    const done = waiting.current;
    waiting.current = [];
    queueMicrotask(() => {
      const source = gl.domElement;
      const copy = document.createElement('canvas');
      copy.width = source.width;
      copy.height = source.height;
      copy.getContext('2d')?.drawImage(source, 0, 0);
      done.forEach((resolve) => resolve(copy));
    });
  });

  return null;
}
