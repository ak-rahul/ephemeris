import { afterEach, describe, expect, it, vi } from 'vitest';
import { alphaFromHeading, basisFromLook, basisFromOrientation, lookOf, project, screenAngle, skyVector } from './sky-view';

const close = (a: number[], b: number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 6));

describe('sky view', () => {
  it('points a phone held upright, top to the sky, at the horizon in the north', () => {
    const b = basisFromOrientation(0, 90, 0);
    close(b.forward, [0, 1, 0]);
    close(b.up, [0, 0, 1]);
    close(b.right, [1, 0, 0]);
  });

  it('keeps the sky upright with the phone turned into landscape', () => {
    // Turned a quarter anticlockwise, held up facing north: the right edge to the sky, the top pointing west.
    const portrait = basisFromOrientation(90, 0, -90);
    close(portrait.forward, [0, 1, 0]);
    close(portrait.up, [-1, 0, 0]);
    const b = basisFromOrientation(90, 0, -90, 90);
    close(b.forward, [0, 1, 0]);
    close(b.up, [0, 0, 1]);
    close(b.right, [1, 0, 0]);
    // And upright in portrait, a screen angle of 0 changes nothing.
    close(basisFromOrientation(30, 70, 10, 0).up, basisFromOrientation(30, 70, 10).up);
  });

  it('turns the view west as alpha grows, and up as the phone tilts back', () => {
    expect(lookOf(basisFromOrientation(90, 90, 0)).azimuthDeg).toBeCloseTo(270, 6);
    expect(lookOf(basisFromOrientation(0, 135, 0)).elevationDeg).toBeCloseTo(45, 6);
    // Flat on its back, screen up: the camera looks at the ground.
    expect(lookOf(basisFromOrientation(0, 0, 0)).elevationDeg).toBeCloseTo(-90, 6);
  });

  it('agrees with a look set by hand', () => {
    const b = basisFromLook(135, 30);
    expect(lookOf(b).azimuthDeg).toBeCloseTo(135, 6);
    expect(lookOf(b).elevationDeg).toBeCloseTo(30, 6);
  });

  it('projects the view centre to the screen centre, east of it to the right, and drops what is behind', () => {
    const b = basisFromLook(0, 0);
    const centre = project(skyVector(0, 0), b, 400, 800, 60)!;
    expect(centre.x).toBeCloseTo(200, 6);
    expect(centre.y).toBeCloseTo(400, 6);
    expect(project(skyVector(10, 0), b, 400, 800, 60)!.x).toBeGreaterThan(200);
    expect(project(skyVector(0, 10), b, 400, 800, 60)!.y).toBeLessThan(400);
    // At the edge of the field of view: half its height.
    expect(project(skyVector(0, 30), b, 400, 800, 60)!.y).toBeCloseTo(0, 6);
    expect(project(skyVector(180, 0), b, 400, 800, 60)).toBeNull();
  });

  it('turns a compass heading into alpha', () => {
    expect(alphaFromHeading(0)).toBe(0);
    expect(alphaFromHeading(90)).toBe(270);
  });

  describe('screenAngle', () => {
    afterEach(() => vi.unstubAllGlobals());

    it('reads screen.orientation, then the older window.orientation, then assumes upright', () => {
      vi.stubGlobal('screen', { orientation: { angle: 90 } });
      expect(screenAngle()).toBe(90);
      vi.stubGlobal('screen', {});
      vi.stubGlobal('orientation', -90);
      expect(screenAngle()).toBe(270);
      vi.stubGlobal('orientation', undefined);
      expect(screenAngle()).toBe(0);
    });
  });
});
