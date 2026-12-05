'use client';

import { DEG } from '@/lib/orbit/constants';
import type { TrackPoint } from '@/lib/orbit/passes';
import { compass, formatLocalTime } from '@/lib/format';
import { skyObjects, visibleSkyObjects } from '@/lib/sky';
import { useApp } from '@/lib/store';

const SIZE = 168;
const R = 66;
const C = SIZE / 2;

/** Sky position to chart coordinates: zenith in the middle, horizon on the rim, north up, east right. */
function xy(azimuthDeg: number, elevationDeg: number): [number, number] {
  const r = (R * (90 - elevationDeg)) / 90;
  return [C + r * Math.sin(azimuthDeg * DEG), C - r * Math.cos(azimuthDeg * DEG)];
}

type Kind = 'visible' | 'sunlit' | 'shadow';
const STYLE: Record<Kind, { stroke: string; width: number; dash?: string }> = {
  visible: { stroke: 'var(--color-wada-green)', width: 3 },
  sunlit: { stroke: 'var(--color-wada-cinnamon)', width: 2 },
  shadow: { stroke: 'var(--color-ink-3)', width: 1.5, dash: '3 3' },
};

const kindOf = (p: TrackPoint): Kind => (p.visible ? 'visible' : p.sunlit ? 'sunlit' : 'shadow');

/** Split the track into runs of one kind, sharing end points so the line is continuous. */
function runs(track: TrackPoint[]): { kind: Kind; points: TrackPoint[] }[] {
  const out: { kind: Kind; points: TrackPoint[] }[] = [];
  for (const p of track) {
    const kind = kindOf(p);
    const last = out.at(-1);
    if (last && last.kind === kind) last.points.push(p);
    else {
      if (last) last.points.push(p);
      out.push({ kind, points: [p] });
    }
  }
  return out;
}

/** Polar sky chart of one pass: where to look, and which part can be seen. */
export function SkyPlot({
  track,
  peak,
  zone,
}: {
  track: TrackPoint[];
  peak: TrackPoint | undefined;
  /** Time zone for the times in the title; undefined for the browser's own. */
  zone?: string;
}) {
  const observer = useApp((s) => s.observer);
  if (track.length < 2) return null;
  const first = track[0];
  // The Moon and planets at the peak: bright points near the path that are not the satellite.
  const others = observer && peak ? visibleSkyObjects(skyObjects(observer, peak.time), 0) : [];
  const last = track.at(-1)!;
  const [sx, sy] = xy(first.azimuthDeg, first.elevationDeg);
  const peakXY = peak ? xy(peak.azimuthDeg, peak.elevationDeg) : null;
  const kinds = new Set(track.map(kindOf));

  return (
    <figure className="flex flex-col items-center gap-2">
      <svg
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        className="size-52"
        role="img"
        aria-label={`Sky chart: rises in the ${compass(first.azimuthDeg)}, highest ${peak?.elevationDeg.toFixed(0) ?? '?'}° in the ${compass(peak?.azimuthDeg ?? 0)}, sets in the ${compass(last.azimuthDeg)}`}
      >
        <circle cx={C} cy={C} r={R} className="fill-space/50 stroke-rule-2" />
        {/* The rim graduated like an astrolabe's: every 10° of bearing, longer every 30°. */}
        {Array.from({ length: 36 }, (_, i) => {
          const a = i * 10 * DEG;
          const len = i % 3 === 0 ? 5 : 2.5;
          return (
            <line
              key={i}
              x1={C + R * Math.sin(a)}
              y1={C - R * Math.cos(a)}
              x2={C + (R - len) * Math.sin(a)}
              y2={C - (R - len) * Math.cos(a)}
              className="stroke-rule-2"
            />
          );
        })}
        {[30, 60].map((el) => (
          <circle key={el} cx={C} cy={C} r={(R * (90 - el)) / 90} className="fill-none stroke-rule" strokeDasharray="1 3" />
        ))}
        <line x1={C - R} y1={C} x2={C + R} y2={C} className="stroke-rule" />
        <line x1={C} y1={C - R} x2={C} y2={C + R} className="stroke-rule" />
        {(
          [
            ['N', C, C - R - 6],
            ['E', C + R + 7, C],
            ['S', C, C + R + 7],
            ['W', C - R - 7, C],
          ] as const
        ).map(([label, x, y]) => (
          <text
            key={label}
            x={x}
            y={y}
            textAnchor="middle"
            dominantBaseline="middle"
            className="fill-ink-2 font-display text-[12px] italic"
          >
            {label}
          </text>
        ))}
        <text x={C + 3} y={C - (R * 60) / 90 + 9} className="fill-ink-3 text-[9px]">
          30°
        </text>
        <text x={C + 3} y={C - (R * 30) / 90 + 9} className="fill-ink-3 text-[9px]">
          60°
        </text>

        {runs(track).map((run, i) => {
          const s = STYLE[run.kind];
          return (
            <polyline
              key={i}
              points={run.points.map((p) => xy(p.azimuthDeg, p.elevationDeg).join(',')).join(' ')}
              fill="none"
              stroke={s.stroke}
              strokeWidth={s.width}
              strokeDasharray={s.dash}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          );
        })}
        {others.map((o) => {
          const [x, y] = xy(o.azimuthDeg, o.elevationDeg);
          return (
            <g key={o.name}>
              <circle cx={x} cy={y} r={o.kind === 'moon' ? 3.5 : 2} className="fill-wada-naples stroke-none" />
              <text x={x + 4.5} y={y + 3} className="fill-ink-3 text-[8px] italic">
                {o.name}
              </text>
            </g>
          );
        })}
        <circle cx={sx} cy={sy} r={3} className="fill-foreground" />
        {peakXY && <circle cx={peakXY[0]} cy={peakXY[1]} r={2.5} className="fill-none stroke-foreground" />}
        <ArrowHead from={track.at(-2)!} to={last} />
        <title>{`Rises ${formatLocalTime(first.time, false, zone)}, sets ${formatLocalTime(last.time, false, zone)}`}</title>
      </svg>
      <figcaption className="flex flex-wrap justify-center gap-x-3 gap-y-1 text-xs text-ink-3">
        {kinds.has('visible') && <Legend kind="visible" label="Visible" />}
        {kinds.has('sunlit') && <Legend kind="sunlit" label="Sunlit, sky too bright" />}
        {kinds.has('shadow') && <Legend kind="shadow" label="In Earth's shadow" />}
        {others.length > 0 && (
          <span className="flex items-center gap-1">
            <svg width="8" height="8" aria-hidden>
              <circle cx="4" cy="4" r="2.5" className="fill-wada-naples" />
            </svg>
            {others.some((o) => o.kind === 'moon')
              ? others.some((o) => o.kind === 'planet')
                ? 'Moon and planets at the peak'
                : 'The Moon at the peak'
              : 'Planets at the peak'}
          </span>
        )}
      </figcaption>
    </figure>
  );
}

function ArrowHead({ from, to }: { from: TrackPoint; to: TrackPoint }) {
  const [x1, y1] = xy(from.azimuthDeg, from.elevationDeg);
  const [x2, y2] = xy(to.azimuthDeg, to.elevationDeg);
  const a = Math.atan2(y2 - y1, x2 - x1);
  const l = 6;
  const p = (da: number) => `${x2 - l * Math.cos(a + da)},${y2 - l * Math.sin(a + da)}`;
  return <polygon points={`${x2},${y2} ${p(0.45)} ${p(-0.45)}`} fill={STYLE[kindOf(to)].stroke} />;
}

function Legend({ kind, label }: { kind: Kind; label: string }) {
  const s = STYLE[kind];
  return (
    <span className="flex items-center gap-1">
      <svg width="14" height="6" aria-hidden>
        <line x1="1" y1="3" x2="13" y2="3" stroke={s.stroke} strokeWidth={s.width} strokeDasharray={s.dash} />
      </svg>
      {label}
    </span>
  );
}
