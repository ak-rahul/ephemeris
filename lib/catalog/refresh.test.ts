import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ISS_2008 } from '@/lib/orbit/fixtures';

const HOUR = 60 * 60 * 1000;

/** CelesTrak stand-in: every file holds the ISS, under a name that says which round of downloads it came from. */
function fakeCelesTrak() {
  const state = { calls: 0, round: 1, fail: false, gate: Promise.resolve() };
  vi.stubGlobal('fetch', async () => {
    state.calls++;
    await state.gate;
    if (state.fail) throw new Error('network down');
    return new Response(JSON.stringify([{ ...ISS_2008.omm, OBJECT_NAME: `ISS round ${state.round}` }]));
  });
  return state;
}

async function loadModule() {
  vi.resetModules();
  return import('./celestrak');
}

describe('getCatalog', () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'ephemeris-test-'));
    vi.stubEnv('EPHEMERIS_CACHE_DIR', dir);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now());
  });

  afterEach(async () => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    await rm(dir, { recursive: true, force: true });
  });

  it('serves an expired catalog at once and refreshes it in the background', async () => {
    const celestrak = fakeCelesTrak();
    const { getCatalog, catalogRefresh } = await loadModule();
    const first = await getCatalog();
    expect(first.satellites[0][1]).toBe('ISS round 1');
    expect(catalogRefresh()).toBeNull();

    vi.setSystemTime(Date.now() + 2 * HOUR + 60_000);
    celestrak.round = 2;
    let release!: () => void;
    celestrak.gate = new Promise((r) => (release = r));

    // CelesTrak is slow to answer, yet the request does not wait for it.
    expect(await getCatalog()).toBe(first);
    const refreshing = catalogRefresh();
    expect(refreshing).not.toBeNull();

    release();
    await refreshing;
    expect((await getCatalog()).satellites[0][1]).toBe('ISS round 2');
  });

  it('backs off after a failed refresh instead of retrying on every request', async () => {
    const celestrak = fakeCelesTrak();
    const { getCatalog, catalogRefresh } = await loadModule();
    const first = await getCatalog();

    // Past the file cache's week of grace too, so nothing can stand in for CelesTrak.
    vi.setSystemTime(Date.now() + 8 * 24 * HOUR);
    celestrak.fail = true;
    expect(await getCatalog()).toBe(first);
    await catalogRefresh();
    const callsAfterFailure = celestrak.calls;

    expect(await getCatalog()).toBe(first);
    expect(catalogRefresh()).toBeNull();
    expect(celestrak.calls).toBe(callsAfterFailure);

    vi.setSystemTime(Date.now() + 11 * 60_000);
    await getCatalog();
    expect(catalogRefresh()).not.toBeNull();
    await catalogRefresh();
  });

  it('fails the first request when CelesTrak is down and nothing is cached', async () => {
    fakeCelesTrak().fail = true;
    const { getCatalog } = await loadModule();
    await expect(getCatalog()).rejects.toThrow(/CelesTrak unavailable/);
  });
});
