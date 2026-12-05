/**
 * Two-body (Keplerian) motion for a whole catalog at once.
 *
 * Built from state vectors (positions and velocities, packed x, y, z per
 * object) at one instant, it gives every object's position any time later
 * or earlier by following its ellipse. Unlike a polynomial in time it stays
 * on the orbit however far it runs: hours of drift come only from the
 * perturbations SGP4 models (Earth's oblateness, drag), a few tens of
 * kilometres an hour in low orbit.
 */
export class KeplerSet {
  readonly count: number;
  /** Per object: semi-major axis, eccentricity, mean anomaly at the epoch, mean motion (rad/s). */
  private a: Float64Array;
  private e: Float64Array;
  private m0: Float64Array;
  private n: Float64Array;
  /** Unit vector toward periapsis (P), and 90 degrees ahead of it in the orbit plane times the semi-minor axis (Q). */
  private p: Float64Array;
  private q: Float64Array;
  /** Objects that are not on a closed orbit (or not there at all): left where they are. */
  private open: Uint8Array;

  constructor(positions: ArrayLike<number>, velocities: ArrayLike<number>, mu: number) {
    const count = Math.floor(positions.length / 3);
    this.count = count;
    this.a = new Float64Array(count);
    this.e = new Float64Array(count);
    this.m0 = new Float64Array(count);
    this.n = new Float64Array(count);
    this.p = new Float64Array(count * 3);
    this.q = new Float64Array(count * 3);
    this.open = new Uint8Array(count);

    for (let i = 0; i < count; i++) {
      const o = i * 3;
      const rx = positions[o];
      const ry = positions[o + 1];
      const rz = positions[o + 2];
      const vx = velocities[o];
      const vy = velocities[o + 1];
      const vz = velocities[o + 2];
      const r = Math.hypot(rx, ry, rz);
      const v2 = vx * vx + vy * vy + vz * vz;
      const a = 1 / (2 / r - v2 / mu);
      // Angular momentum h = r x v.
      const hx = ry * vz - rz * vy;
      const hy = rz * vx - rx * vz;
      const hz = rx * vy - ry * vx;
      const h = Math.hypot(hx, hy, hz);
      if (!(r > 0) || !(a > 0) || !(h > 0)) {
        this.open[i] = 1;
        continue;
      }
      // Eccentricity vector e = (v x h) / mu - r / |r|, pointing to periapsis.
      const ex = (vy * hz - vz * hy) / mu - rx / r;
      const ey = (vz * hx - vx * hz) / mu - ry / r;
      const ez = (vx * hy - vy * hx) / mu - rz / r;
      const e = Math.hypot(ex, ey, ez);
      if (e >= 0.99) {
        this.open[i] = 1;
        continue;
      }
      // On a (near) circle periapsis is undefined: measure from the object itself.
      const round = e < 1e-9;
      const px = round ? rx / r : ex / e;
      const py = round ? ry / r : ey / e;
      const pz = round ? rz / r : ez / e;
      // Q = h^ x P.
      const qx = (hy * pz - hz * py) / h;
      const qy = (hz * px - hx * pz) / h;
      const qz = (hx * py - hy * px) / h;
      // Eccentric anomaly now, from where the object is along P and Q.
      const b = a * Math.sqrt(1 - e * e);
      const E0 = Math.atan2((rx * qx + ry * qy + rz * qz) / b, (rx * px + ry * py + rz * pz) / a + e);

      this.a[i] = a;
      this.e[i] = e;
      this.m0[i] = E0 - e * Math.sin(E0);
      this.n[i] = Math.sqrt(mu / (a * a * a));
      // Q scaled by the semi-minor axis, so a position is a cos-term along P plus a sin-term along Q.
      this.p[o] = px;
      this.p[o + 1] = py;
      this.p[o + 2] = pz;
      this.q[o] = qx * b;
      this.q[o + 1] = qy * b;
      this.q[o + 2] = qz * b;
    }
  }

  /** Whether object `i` follows an ellipse here (false: it is left at its epoch position). */
  isClosed(i: number): boolean {
    return this.open[i] === 0;
  }

  /** Position of object `i`, `dt` seconds after the epoch, written to `out` at `offset`. */
  positionAt(i: number, dt: number, out: Float32Array | Float64Array, offset: number) {
    const e = this.e[i];
    const a = this.a[i];
    const M = this.m0[i] + this.n[i] * dt;
    // Kepler's equation E - e sin E = M by Newton's method, from a start good to O(e^2).
    let E = M + e * Math.sin(M);
    for (let k = 0; k < 8; k++) {
      const d = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
      E -= d;
      if (Math.abs(d) < 1e-12) break;
    }
    const x = a * (Math.cos(E) - e);
    const y = Math.sin(E);
    const o = i * 3;
    out[offset] = x * this.p[o] + y * this.q[o];
    out[offset + 1] = x * this.p[o + 1] + y * this.q[o + 1];
    out[offset + 2] = x * this.p[o + 2] + y * this.q[o + 2];
  }
}
