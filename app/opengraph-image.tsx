import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';

export const alt = 'Ephemeris: every active satellite, live, on a 3D globe';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const INK = '#f5ecc2';
const GRAY = '#b6bfc1';
const RULE = 'rgba(151, 172, 200, 0.55)';
const FRAME = 28;

/**
 * Social preview card, set like the app: a framed plate with crop marks, the
 * title in Instrument Serif, Wada's combination 139. Satori cannot read
 * WOFF2, so the TTFs (OFL) live in assets/fonts.
 */
export default async function OpengraphImage() {
  const [serif, italic] = await Promise.all([
    readFile(join(process.cwd(), 'assets/fonts/InstrumentSerif-Regular.ttf')),
    readFile(join(process.cwd(), 'assets/fonts/InstrumentSerif-Italic.ttf')),
  ]);
  const marks = [
    { top: FRAME, left: 0, width: FRAME - 8, height: 1 },
    { top: 0, left: FRAME, width: 1, height: FRAME - 8 },
    { top: FRAME, right: 0, width: FRAME - 8, height: 1 },
    { top: 0, right: FRAME, width: 1, height: FRAME - 8 },
    { bottom: FRAME, left: 0, width: FRAME - 8, height: 1 },
    { bottom: 0, left: FRAME, width: 1, height: FRAME - 8 },
    { bottom: FRAME, right: 0, width: FRAME - 8, height: 1 },
    { bottom: 0, right: FRAME, width: 1, height: FRAME - 8 },
  ];
  const dots = Array.from({ length: 140 }, (_, i) => {
    const a = (i * 137.5 * Math.PI) / 180;
    const r = 250 + ((i * 53) % 90);
    return {
      x: 880 + Math.cos(a) * r,
      y: 315 + Math.sin(a) * r * 0.85,
      c: ['#97acc8', '#87c540', '#f99d1b', '#78cdd0', '#f8ed43'][i % 5],
    };
    // Only the dots inside the frame, clear of its rule and the caption on it.
  }).filter((d) => d.x > FRAME + 8 && d.x < size.width - FRAME - 14 && d.y > FRAME + 22 && d.y < size.height - FRAME - 14);

  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        background: '#02060f',
        position: 'relative',
        fontFamily: 'Instrument Serif',
      }}
    >
      {dots.map((d, i) => (
        <div
          key={i}
          style={{
            position: 'absolute',
            left: d.x,
            top: d.y,
            width: 6,
            height: 6,
            borderRadius: 3,
            background: d.c,
            opacity: 0.85,
          }}
        />
      ))}
      <div
        style={{
          position: 'absolute',
          left: 660,
          top: 75,
          width: 480,
          height: 480,
          borderRadius: 240,
          background: 'radial-gradient(circle at 35% 35%, #97acc8, #12354e 70%)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          top: FRAME,
          left: FRAME,
          right: FRAME,
          bottom: FRAME,
          border: `1px solid ${RULE}`,
        }}
      />
      {marks.map((m, i) => (
        <div key={i} style={{ position: 'absolute', background: RULE, ...m }} />
      ))}
      <div
        style={{
          position: 'absolute',
          top: FRAME - 14,
          right: 80,
          padding: '0 12px',
          background: '#02060f',
          fontSize: 22,
          fontStyle: 'italic',
          color: GRAY,
        }}
      >
        Colours after Sanzo Wada, combination 139
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: 88, width: 660 }}>
        <div style={{ fontSize: 132, color: INK, lineHeight: 1, letterSpacing: -1 }}>Ephemeris</div>
        <div style={{ width: 420, height: 1, background: RULE, marginTop: 28 }} />
        <div style={{ fontSize: 40, fontStyle: 'italic', color: GRAY, marginTop: 24, lineHeight: 1.2 }}>
          Every active satellite, where it is now, and when the next one passes over you.
        </div>
      </div>
    </div>,
    {
      ...size,
      fonts: [
        { name: 'Instrument Serif', data: serif, style: 'normal', weight: 400 },
        { name: 'Instrument Serif', data: italic, style: 'italic', weight: 400 },
      ],
    },
  );
}
