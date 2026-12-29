import { Fist, joints, type Bones, type Finger } from "./fist.ts";
import { alive, attempt, call, classOf, cls, get, log, type Ref } from "./il2.ts";
import { add, conj, length, qmul, rotate, sub, times, toward, type Quat, type V3 } from "./math.ts";
import { transformOf, type Tf } from "./unity.ts";
import type { Side } from "./world.ts";

/** The game keeps its angles in degrees and turns around z and then x and then y. */
export function euler([x, y, z]: number[]): Quat {
  const on = (axis: 0 | 1 | 2, d: number): Quat => { const q: Quat = [0, 0, 0, Math.cos((d * Math.PI) / 360)]; q[axis] = Math.sin((d * Math.PI) / 360); return q; };
  return qmul(qmul(on(1, y), on(0, x)), on(2, z));
}

interface Real { map: Ref; bones: Tf[]; open: Quat[]; closed: Quat[]; finger: Finger }

/** One hand of a gorilla with its real finger bones. Only how it looks changes and nobody else gets to see that. */
export class Hand {
  readonly fist: Fist;
  /** Where the game wants the tip that presses its buttons. */
  private tip: Finger | null = null;
  closed = false;

  private constructor(readonly rig: Ref, readonly palm: Tf, private fingers: (Real | null)[], fist: Fist) { this.fist = fist; }

  /** size is how big the gorilla is right now. Null when the game does not show its fingers like that. */
  static find(rig: Ref, side: Side, size: number): Hand | null {
    const pins: Tf[] = [], keep = <T extends Tf | null>(tf: T): T => { if (tf) pins.push(tf); return tf; };
    const lost = (why: string) => { for (const p of pins) p.release(); log(`! ${side} fingers: ${why}`); return null; };
    const read = (name: string, count: number): Omit<Real, "finger"> | null => {
      const map = get(rig, `${side}${name}`);
      if (!map) return null;
      const bones: Tf[] = [], open: Quat[] = [], closed: Quat[] = [];
      for (let i = 1; i <= count; i++) {
        const bone = keep(transformOf(get(map, `fingerBone${i}`)));
        if (!bone) return null;
        const a = get(map, `startingAngle${i}`), b = get(map, `closedAngle${i}`);
        if (!Array.isArray(a) || !Array.isArray(b) || a.length !== 3 || b.length !== 3) return null;
        bones.push(bone); open.push(euler(a)); closed.push(euler(b));
      }
      return { map, bones, open, closed };
    };
    const index = read("Index", 3), middle = read("Middle", 3), thumb = read("Thumb", 2);
    if (!index || !middle) return lost("there are no bones");
    const palm = keep(index.bones[0].parent);
    if (!palm) return lost("there is no palm");
    const at = palm.position, back = conj(palm.rotation), from = (p: V3): V3 => times(rotate(back, sub(p, at)), 1 / size);
    const shape = (f: Omit<Real, "finger">): Finger | null => {
      const places = f.bones.map(b => b.position), turns = f.bones.map(b => b.rotation), root = keep(f.bones[0].parent), steps: V3[] = [];
      if (!root) return null;
      for (let i = 0; i + 1 < places.length; i++) {
        steps.push(times(rotate(conj(turns[i]), sub(places[i + 1], places[i])), 1 / size));
        // A bone in between would make all of this wrong.
        const up = keep(f.bones[i + 1].parent);
        if (!up?.obj.equals(f.bones[i].obj)) return null;
      }
      // The tip is often a bone without a job. All bones of a finger point the same way.
      const before = steps[steps.length - 1], end = (call(f.bones[f.bones.length - 1].obj, "get_childCount") as number) > 0 ? keep(transformOf(call(f.bones[f.bones.length - 1].obj, "GetChild", 0))) : null;
      const last = places.length - 1, way = end && times(rotate(conj(turns[last]), sub(end.position, places[last])), 1 / size), ok = way && length(way) > length(before) * 0.4 && length(way) < length(before) * 1.6;
      steps.push(ok ? way : times(before, 0.85));
      return { start: from(places[0]), base: qmul(back, root.rotation), steps, open: f.open, closed: f.closed };
    };
    const a = shape(index), b = shape(middle), c = thumb && shape(thumb);
    if (!a || !b) return lost("they are built another way");
    const bones: Bones = { index: a, middle: b, thumb: c }, fist = Fist.of(bones);
    if (!fist) return lost(`they do not close like a hand ${JSON.stringify([a.start, a.steps, b.start, b.steps].flat(2).map(v => Math.round(v * 1000)))}`);
    const used = new Set([palm, ...index.bones, ...middle.bones, ...(c ? thumb!.bones : [])]);
    for (const p of pins) if (!used.has(p)) p.release();
    log(`${side} fingers are ${Math.round(a.steps.reduce((n, s) => n + length(s), 0) * 1000)} mm long and ${Math.round(fist.half * 2000)} mm apart`);
    return new Hand(rig, palm, [{ ...index, finger: a }, { ...middle, finger: b }, c ? { ...thumb!, finger: c } : null], fist);
  }

  /** Bones of the index and the middle finger and the thumb with how they turn. */
  get digits() { return this.fingers.map(f => f && { bones: f.bones, open: f.open, closed: f.closed }); }
  get alive() { return alive(this.rig) && this.palm.alive && this.fingers.every(f => !f || f.bones.every(b => b.alive)); }
  release() { this.palm.release(); for (const f of this.fingers) for (const b of f?.bones ?? []) b.release(); }

  /** How far the game itself wants a finger to be closed. */
  private wish(f: Real): number { const v = get(f.map, "calcT"); return typeof v === "number" ? Math.max(0, Math.min(1, v)) : 0; }

  /** Index and middle finger and thumb. Null gives them back. */
  close(all: V3 | null) {
    if (!all && !this.closed) return;
    this.fingers.forEach((f, i) => { if (!f) return; const k = all ? all[i] : this.wish(f); f.bones.forEach((b, j) => { b.bend = toward(f.open[j], f.closed[j], k); }); });
    this.closed = !!all;
  }

  /** The game puts the thing that presses buttons on the tip of the index finger. This finds out how it sits there. */
  learn(tip: Tf) {
    const f = this.fingers[0]!, bone = f.bones[2], size = this.sizeNow();
    const where = attempt("finger button", () => {
      const kind = cls("TransformFollow"), own = kind && classOf(tip.obj).fn("GetComponent", ["System.Type"]), follow = own ? own.call(tip.obj, kind.typeObject) : null, to = alive(follow) ? transformOf(get(follow, "transformToFollow")) : null;
      if (!to) return null;
      const off = get(follow, "offset"), at = add(to.position, rotate(to.rotation, Array.isArray(off) && off.length === 3 ? off as V3 : [0, 0, 0]));
      to.release();
      return at;
    }) ?? tip.position;
    const way = times(rotate(conj(bone.rotation), sub(where, bone.position)), 1 / size);
    if (length(way) < 0.12) this.tip = { ...f.finger, steps: [f.finger.steps[0], f.finger.steps[1], way] };
  }
  private sizeNow() { const v = get(this.rig, "scaleFactor"); return typeof v === "number" && v > 0 ? v : 1; }

  /** Where that thing would be if the finger was not closed by us. */
  point(): V3 | null { return this.tip && add(this.palm.position, rotate(this.palm.rotation, times(joints(this.tip, this.wish(this.fingers[0]!))[3], this.sizeNow()))); }
}
