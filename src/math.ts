export type V3 = [number, number, number];
export type Quat = [number, number, number, number];

export function qmul(a: Quat, b: Quat): Quat {
  const [ax, ay, az, aw] = a, [bx, by, bz, bw] = b;
  return [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  ];
}

export function rotate(q: Quat, v: V3): V3 {
  const [x, y, z, w] = q;
  const tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]);
  return [
    v[0] + w * tx + (y * tz - z * ty),
    v[1] + w * ty + (z * tx - x * tz),
    v[2] + w * tz + (x * ty - y * tx),
  ];
}

export const conj = (q: Quat): Quat => [-q[0], -q[1], -q[2], q[3]];
export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const times = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const length = (a: V3): number => Math.hypot(a[0], a[1], a[2]);

/** Turns the flat side toward a direction without tilting sideways. */
export function lookAlong(d: V3): Quat {
  const yaw = Math.atan2(d[0], d[2]) / 2, pitch = -Math.atan2(d[1], Math.hypot(d[0], d[2])) / 2;
  const sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch);
  return [cy * sp, sy * cp, -sy * sp, cy * cp];
}

/** Moves a bit from one rotation to another. Good enough for small steps. */
export function toward(a: Quat, b: Quat, t: number): Quat {
  const sign = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1;
  const q = a.map((v, i) => v + (b[i] * sign - v) * t) as Quat, n = Math.hypot(...q) || 1;
  return q.map(v => v / n) as Quat;
}

/** Follows a pointing direction without the shaking of a hand. */
export function steady(old: V3 | null, now: V3, dt: number): V3 {
  if (!old) return now;
  const mixed = add(old, times(sub(now, old), 1 - Math.exp(-dt * 28)));
  return times(mixed, 1 / (length(mixed) || 1));
}

/** A rotation that puts x along a line and turns z away from the eye as far as that goes. Both have to be unit long. */
export function ribbon(x: V3, away: V3): Quat {
  const d = x[0] * away[0] + x[1] * away[1] + x[2] * away[2];
  let z = sub(away, times(x, d)), n = length(z);
  if (n < 1e-4) { z = Math.abs(x[1]) < 0.9 ? [-x[0] * x[1], 1 - x[1] * x[1], -x[2] * x[1]] : [1 - x[0] * x[0], -x[1] * x[0], -x[2] * x[0]]; n = length(z); }
  z = times(z, 1 / n);
  const y: V3 = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
  // The biggest part goes first so nothing gets divided by almost zero.
  const parts = [1 + x[0] - y[1] - z[2], 1 - x[0] + y[1] - z[2], 1 - x[0] - y[1] + z[2], 1 + x[0] + y[1] + z[2]], big = parts.indexOf(Math.max(...parts)), p = parts[big];
  const q: Quat = big === 3 ? [y[2] - z[1], z[0] - x[2], x[1] - y[0], p] : big === 0 ? [p, x[1] + y[0], z[0] + x[2], y[2] - z[1]]
    : big === 1 ? [x[1] + y[0], p, y[2] + z[1], z[0] - x[2]] : [z[0] + x[2], y[2] + z[1], p, x[1] - y[0]];
  return times4(q, 0.5 / Math.sqrt(p));
}
const times4 = (q: Quat, k: number): Quat => [q[0] * k, q[1] * k, q[2] * k, q[3] * k];

// Lays the flat menu against the hand. Its up axis follows the hand's forward axis
// and its face points out of the inner side of the hand (+x on the left and -x on the right).
const FACE_LEFT: Quat = [0.5, -0.5, -0.5, 0.5];
const FLIP_Z: Quat = [0, 0, 1, 0];
export const MENU_ROTATION = { left: FACE_LEFT, right: qmul(FLIP_Z, FACE_LEFT) };
