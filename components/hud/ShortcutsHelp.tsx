import { Kbd } from '@/components/ui/kbd';
import { Separator } from '@/components/ui/separator';

const SHORTCUTS: [string, string][] = [
  ['/', 'Search satellites'],
  ['Space', 'Pause or resume time'],
  ['L', 'Back to live time'],
  ['1 – 5', 'Time speed 1× to 3600×'],
  ['F', 'Close-up of the selected satellite'],
  ['S', 'Star or unstar the selected satellite'],
  ['V', 'Sky view: the sky as seen from here'],
  ['Esc', 'Clear selection, or close the sky view'],
];

export function ShortcutsHelp() {
  return (
    <div className="space-y-3 text-sm">
      <div>
        <h2 className="font-display text-xl">How to use Ephemeris</h2>
        <p className="mt-1 text-ink-2">
          Drag to rotate, scroll or pinch to zoom, click a dot to select it. Dim dots are in Earth&apos;s shadow.
        </p>
      </div>
      <Separator />
      <ul className="space-y-1.5">
        {SHORTCUTS.map(([key, label]) => (
          <li key={key} className="flex items-center justify-between">
            <span className="text-ink-2">{label}</span>
            <Kbd>{key}</Kbd>
          </li>
        ))}
      </ul>
      <Separator />
      <p className="text-xs text-ink-2">
        Orbital elements from{' '}
        <a
          className="underline underline-offset-2 hover:text-foreground"
          href="https://celestrak.org"
          target="_blank"
          rel="noreferrer"
        >
          CelesTrak
        </a>
        , propagated with SGP4 in your browser.
      </p>
    </div>
  );
}
