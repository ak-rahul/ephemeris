import { Masthead } from './Masthead';
import { TimeBar } from './TimeBar';

const CORNERS = [
  ['top', 'left'],
  ['top', 'right'],
  ['bottom', 'left'],
  ['bottom', 'right'],
] as const;

/**
 * The chrome laid over the globe: a hairline frame with crop marks at its
 * corners, as a printed plate has, the masthead inside its top edge and the
 * time instrument along its foot. Two still gradients keep the type legible
 * where the globe runs under it; nothing here redraws while the globe moves.
 */
export function Plate() {
  return (
    <div className="plate pointer-events-none z-10 [--frame:0.75rem] sm:[--frame:1.25rem]">
      <div aria-hidden className="absolute inset-x-0 top-0 h-40 bg-linear-to-b from-space/85 to-transparent" />
      <div aria-hidden className="absolute inset-x-0 bottom-0 h-52 bg-linear-to-t from-space via-space/75 to-transparent" />

      <div aria-hidden className="absolute inset-(--frame) border border-rule" />
      {CORNERS.map(([v, h]) => (
        <span key={`${v}-${h}`} aria-hidden>
          {/* The horizontal mark carries on the frame's top or bottom line; the vertical one its side. */}
          <span className="absolute h-px w-[calc(var(--frame)-6px)] bg-rule-2" style={{ [v]: 'var(--frame)', [h]: 0 }} />
          <span className="absolute h-[calc(var(--frame)-6px)] w-px bg-rule-2" style={{ [v]: 0, [h]: 'var(--frame)' }} />
        </span>
      ))}

      <div className="absolute inset-x-(--frame) top-(--frame) p-3 sm:p-5">
        <Masthead />
      </div>
      {/* The colophon, set on the frame's top rule as a plate's caption is. */}
      <p className="absolute right-[calc(var(--frame)+1.25rem)] top-(--frame) hidden -translate-y-1/2 bg-space px-2 font-display text-sm italic text-ink-3 md:block">
        Colours after Sanzo Wada, combination 139
      </p>

      <div className="absolute inset-x-(--frame) bottom-(--frame) px-3 pb-2 sm:px-5 sm:pb-3">
        <TimeBar />
      </div>
    </div>
  );
}
