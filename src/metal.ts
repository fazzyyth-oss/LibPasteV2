import { folded, type Stay } from "./flips.ts";
import { build, KINDS, Sketch, type Model, type Paint } from "./knives.ts";
import { conj, length, rotate, sub, times, type Quat, type V3 } from "./math.ts";
import { alive, type Ref } from "./il2.ts";
import { Layer } from "./unity.ts";

const LIGHT: V3 = [0.37, 0.86, 0.35];
const models: Model[] = [];
export const modelOf = (kind: number) => (models[kind] ??= build(KINDS[kind]));
const same = (a: Quat, b: Quat, angle: number) => 1 - Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]) < (angle * angle) / 8;

/** One knife that you can see. Where it is and why is up to somebody else. */
export class Metal {
  readonly sketch: Sketch; readonly layer: Layer; readonly gloss: Layer | null;
  /** What it looked like from the eye when it was drawn. */
  private from: { eye: V3; rot: Quat; fold: Stay["fold"] } | null = null;
  constructor(readonly kind: number, readonly skin: string, public paint: Paint, readonly picture: Ref | null, mirror: Ref | null) {
    this.sketch = new Sketch(modelOf(kind), paint, !!picture);
    this.layer = new Layer("LibPasteKnife", -2, 2960, picture ?? undefined); this.gloss = picture ? new Layer("LibPasteShine", -2, 2961, mirror!) : null;
  }
  get alive() { return this.layer.alive && (!this.gloss || this.gloss.alive) && (!this.picture || alive(this.picture)); }
  repaint(p: Paint) { if (p !== this.paint) { this.sketch.paint(this.paint = p); this.from = null; } }
  destroy() { this.layer.destroy(); this.gloss?.destroy(); }

  /** small is how far the light may be off before it gets drawn again. Zero draws it in every frame. */
  draw(at: V3, rot: Quat, full: number, eye: V3, fold: Stay["fold"], small: number) {
    for (const l of [this.layer, this.gloss]) if (l) { l.tf.position = at; l.tf.rotation = rot; l.tf.scale = full; }
    const back = conj(rot), look = times(rotate(back, sub(eye, at)), 1 / full), was = this.from;
    if (was && small && was.fold[0] === fold[0] && was.fold[1] === fold[1] && same(was.rot, rot, small) && length(sub(was.eye, look)) < length(look) * small) return;
    this.from = { eye: look, rot, fold };
    const drawn = this.sketch.draw(look, rotate(back, LIGHT), rotate(back, [1, 0, 0]), rotate(back, [0, 1, 0]), rotate(back, [0, 0, 1]), folded(this.kind, ...fold), KINDS[this.kind].cover);
    this.layer.upload(drawn.base); this.layer.visible = true;
    if (this.gloss) { this.gloss.upload(drawn.gloss!); this.gloss.visible = true; }
  }
}
