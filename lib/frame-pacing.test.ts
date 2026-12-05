import { describe, expect, it } from 'vitest';
import { createPacer } from './frame-pacing';

function feed(pacer: ReturnType<typeof createPacer>, deltas: number[]) {
  return deltas.map((d) => pacer.sample(d)).filter((v) => v !== null);
}

describe('createPacer', () => {
  it('says nothing until a full window has been seen', () => {
    const pacer = createPacer(10);
    expect(feed(pacer, Array(9).fill(16.7))).toEqual([]);
  });

  it('calls a 60 Hz display holding 30 fps slow', () => {
    const pacer = createPacer(10);
    // One frame on time establishes the refresh interval, then every frame takes two.
    expect(feed(pacer, [16.7, ...Array(9).fill(33.4)])).toEqual(['slow']);
  });

  it('calls it fast only after four good windows in a row', () => {
    const pacer = createPacer(10);
    expect(feed(pacer, Array(30).fill(16.7))).toEqual([]);
    expect(feed(pacer, Array(10).fill(16.7))).toEqual(['fast']);
  });

  it('starts the count of good windows again after a bad one', () => {
    const pacer = createPacer(10);
    feed(pacer, Array(30).fill(16.7));
    feed(pacer, Array(10).fill(22)); // 1.3x: neither slow nor good
    expect(feed(pacer, Array(30).fill(16.7))).toEqual([]);
  });

  it('adapts to a 120 Hz display', () => {
    const pacer = createPacer(10);
    feed(pacer, Array(10).fill(8.33));
    // 60 fps on a 120 Hz screen is half the rate it could show.
    expect(feed(pacer, Array(10).fill(16.7))).toEqual(['slow']);
  });

  it('ignores pauses, zero and nonsense gaps', () => {
    const pacer = createPacer(10);
    expect(feed(pacer, [1000, 0, -5, Number.NaN, 300])).toEqual([]);
    expect(feed(pacer, Array(10).fill(16.7))).toEqual([]);
  });
});
