'use client';

import { CircleCheck, Loader2, RotateCw, TriangleAlert } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export type LoadStep = 'catalog' | 'propagator' | 'done';

const STEPS: { id: Exclude<LoadStep, 'done'>; label: string }[] = [
  { id: 'catalog', label: 'Downloading orbital elements from CelesTrak' },
  { id: 'propagator', label: 'Starting the SGP4 propagator' },
];

export function LoadingScreen({ step, error, onRetry }: { step: LoadStep; error: string | null; onRetry: () => void }) {
  const current = STEPS.findIndex((s) => s.id === step);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-space p-6" role="status" aria-live="polite">
      <div className="w-full max-w-md space-y-8">
        <div className="border-b border-rule-2 pb-5">
          <h1 className="font-display text-[clamp(3.5rem,12vw,5.5rem)] leading-none tracking-(--tracking-display)">Ephemeris</h1>
          <p className="mt-3 font-display text-xl italic text-ink-2">Every active satellite, where it is now.</p>
        </div>

        {error ? (
          <Alert variant="destructive">
            <TriangleAlert />
            <AlertTitle>Couldn&apos;t load satellite data</AlertTitle>
            <AlertDescription>
              <p>{error}</p>
              <Button size="sm" variant="secondary" className="mt-2" onClick={onRetry}>
                <RotateCw /> Try again
              </Button>
            </AlertDescription>
          </Alert>
        ) : (
          <ol className="space-y-2.5">
            {STEPS.map((s, i) => {
              const done = step === 'done' || i < current;
              const active = i === current;
              return (
                <li key={s.id} className={cn('flex items-center gap-2.5 text-sm', !done && !active && 'text-ink-3')}>
                  {done ? (
                    <CircleCheck className="size-4 text-wada-green" />
                  ) : active ? (
                    <Loader2 className="size-4 text-wada-cinnamon motion-safe:animate-spin" />
                  ) : (
                    <span className="size-4 rounded-full border border-current" />
                  )}
                  {s.label}
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </div>
  );
}
