import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * One line of a table: the label, a dotted leader and the figure, as an
 * almanac prints them. A hint, if any, sits under the figure.
 */
export function Stat({
  label,
  value,
  hint,
  words,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  /** The value is a word, not a figure: set it in the body face. */
  words?: boolean;
}) {
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline py-1.5 text-sm">
      <dt className="text-ink-2">{label}</dt>
      <dd className="flex min-w-0 items-baseline">
        <span aria-hidden className="leader" />
        <span className={cn('truncate', !words && 'font-mono tabular-nums')}>{value}</span>
      </dd>
      {hint && <dd className="col-span-2 truncate text-right text-xs text-ink-3">{hint}</dd>}
    </div>
  );
}

export function StatGrid({ children, className }: { children: ReactNode; className?: string }) {
  return <dl className={cn('flex flex-col', className)}>{children}</dl>;
}

/** A reading set large in the display face: the figures a panel leads with. */
export function Figure({ label, value, unit, hint }: { label: string; value: string; unit: string; hint?: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-ink-2">{label}</dt>
      <dd className="mt-1 flex items-baseline gap-1.5">
        <span className="font-display text-figure tabular-nums">{value}</span>
        <span className="text-sm text-ink-2">{unit}</span>
      </dd>
      {hint && <dd className="text-xs text-ink-3">{hint}</dd>}
    </div>
  );
}
