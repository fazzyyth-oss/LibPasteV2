import { spin, type Pose } from "./dance.ts";
import { NORMAL, stand } from "./limbs.ts";
import { add, qmul, rotate, times, type V3 } from "./math.ts";
import { fade, type Mesh2D, type Rgba } from "./mesh.ts";

const N = 5;
/** A line with round ends and a soft edge. Both ends can have another size. */
export function pill(m: Mesh2D, ax: number, ay: number, bx: number, by: number, ra: number, rb: number, c: Rgba, edge = 1) {
  const a = Math.atan2(by - ay, bx - ax), none = fade(c, 0), base = m.count, half = edge / 2; let n = 0;
  for (const [x, y, r, from] of [[bx, by, rb, a - Math.PI / 2], [ax, ay, ra, a + Math.PI / 2]] as const) for (let i = 0; i <= N; i++) { const t = from + (i / N) * Math.PI, cos = Math.cos(t), sin = Math.sin(t); m.vert(x + cos * (r - half), y + sin * (r - half), c); m.vert(x + cos * (r + half), y + sin * (r + half), none); n++; }
  for (let i = 1; i < n - 1; i++) m.tri(base, base + (i + 1) * 2, base + i * 2);
  for (let i = 0; i < n; i++) { const p = base + i * 2, o = base + ((i + 1) % n) * 2; m.tri(p, o, o + 1); m.tri(p, o + 1, p + 1); }
}

export interface Coat { fur: Rgba; skin: Rgba; line: Rgba }
/** A tiny flat gorilla that does a dance. x and y are the middle of it and k is how many units a meter has. Yellow things in its hands are bananas. */
export function monke(m: Mesh2D, p: Pose, x: number, y: number, k: number, c: Coat, bananas = false) {
  const s = stand(NORMAL, p), at = (v: V3): V3 => { const w = add(s.body.pos, rotate(s.body.rot, v)); return [x - w[0] * k, y + (w[1] - 0.8) * k, w[2]]; }, turn = qmul(s.body.rot, spin(p.head)), line = 0.03 * k;
  /** Everything with how close it is to you. Close things go on top. */
  const parts: { z: number; draw: (wide: number, c: Rgba | null) => void }[] = [];
  const bone = (a: V3, b: V3, ra: number, rb: number, color: Rgba, lift = 0) => parts.push({ z: (a[2] + b[2]) / 2 + lift, draw: (w, o) => pill(m, a[0], a[1], b[0], b[1], ra * k + w, rb * k + w, o ?? color) });
  const low = at([0, 0.07, 0]), high = at([0, 0.27, -0.01]), chest = [at([0, 0.09, 0.09]), at([0, 0.25, 0.09])], front = rotate(s.body.rot, [0, 0, 1])[2];
  parts.push({ z: (low[2] + high[2]) / 2, draw: (w, o) => { pill(m, low[0], low[1], high[0], high[1], 0.15 * k + w, 0.155 * k + w, o ?? c.fur); if (!o && front > 0.1) pill(m, chest[0][0], chest[0][1], chest[1][0], chest[1][1], 0.085 * k * Math.sqrt(front), 0.095 * k * Math.sqrt(front), c.skin); } });
  for (const [side, arm] of [[NORMAL.left, s.left], [NORMAL.right, s.right]] as const) {
    const a = at(side.root), e = at(arm.elbow), w = at(arm.wrist), left = arm === s.left, h = left ? p.left : p.right, out = p.rel ? rotate(s.body.rot, h.out) : h.out, tip = add(times([-out[0] * k, out[1] * k, out[2]], 0.12 - 0.05 * h.curl[0]), w);
    bone(a, e, 0.075, 0.07, c.fur, 0.02); bone(e, w, 0.07, 0.055, c.fur, 0.03); bone(w, tip, 0.055, 0.045, c.skin, 0.031);
    if (bananas) { const up = tip[1] + 0.05 * k, s2 = left ? -1 : 1; parts.push({ z: tip[2] + 0.06, draw: (wd, o) => { const y0: Rgba = o ?? [1, 0.84, 0.2, 1]; pill(m, tip[0], tip[1] - 0.03 * k, tip[0] + 0.02 * k * s2, up + 0.05 * k, 0.035 * k + wd, 0.045 * k + wd, y0); pill(m, tip[0] + 0.02 * k * s2, up + 0.05 * k, tip[0] - 0.02 * k * s2, up + 0.15 * k, 0.045 * k + wd, 0.02 * k + wd, y0); } }); }
  }
  const neck = add(s.body.pos, rotate(s.body.rot, NORMAL.neck)), on = (v: V3): V3 => { const w = add(neck, rotate(turn, v)); return [x - w[0] * k, y + (w[1] - 0.8) * k, w[2]]; }, look = rotate(turn, [0, 0, 1])[2];
  const mid = on([0, 0.115, 0.01]), mouth = on([0, 0.055, 0.11]), brow = on([0, 0.135, 0.1]), ears = [on([-0.13, 0.115, 0]), on([0.13, 0.115, 0])], eyes = [on([-0.045, 0.13, 0.13]), on([0.045, 0.13, 0.13])];
  parts.push({ z: mid[2] + 0.05, draw: (w, o) => {
    for (const e of ears) pill(m, e[0], e[1], e[0], e[1], 0.036 * k + w, 0.036 * k + w, o ?? c.skin);
    pill(m, mid[0], mid[1], mid[0], mid[1], 0.13 * k + w, 0.13 * k + w, o ?? c.fur);
    if (o || look < 0.05) return;
    const f = Math.sqrt(look); pill(m, brow[0], brow[1], mouth[0], mouth[1], 0.08 * k * f, 0.065 * k * f, c.skin);
    for (const e of eyes) pill(m, e[0], e[1], e[0], e[1], 0.021 * k * f, 0.021 * k * f, c.line);
  } });
  parts.sort((a, b) => a.z - b.z);
  for (const q of parts) q.draw(line, c.line);
  for (const q of parts) { q.draw(line * 0.45, c.line); q.draw(0, null); }
}
