import { attempt, log } from "./il2.ts";
import type { Rgba, Soft } from "./mesh.ts";

/** The two loops that run for every single point. The script engine is way slower at that than C. */
export const FAST = `
typedef struct { int count, corners, rings, pad; float *points, *normals; int *tris, *sizes; } Shape;
typedef struct { float *verts, *colors; int *tris; } Mesh;
void soft(Mesh *m, Shape *s, int base, int at, float x, float y, float k, float half, float r, float g, float b, float a) {
  float *v = m->verts + base * 3, *c = m->colors + base * 4, *p = s->points, *n = s->normals;
  int *t = m->tris + at, i, j, from = base;
  for (i = 0; i < s->count; i++) {
    float px = x + p[0] * k, py = y + p[1] * k, nx = n[0] * half, ny = n[1] * half;
    v[0] = px - nx; v[1] = py - ny; v[2] = 0; v[3] = px + nx; v[4] = py + ny; v[5] = 0;
    c[0] = r; c[1] = g; c[2] = b; c[3] = a; c[4] = r; c[5] = g; c[6] = b; c[7] = 0;
    v += 6; c += 8; p += 2; n += 2;
  }
  for (i = 0; i < s->corners; i++) *t++ = base + s->tris[i] * 2;
  for (i = 0; i < s->rings; i++) {
    int size = s->sizes[i];
    for (j = 0; j < size; j++) {
      int a1 = from + j * 2, b1 = from + (j + 1 == size ? 0 : j * 2 + 2);
      t[0] = a1; t[1] = a1 + 1; t[2] = b1 + 1; t[3] = a1; t[4] = b1 + 1; t[5] = b1; t += 6;
    }
    from += size * 2;
  }
}
void shift(float *v, float *c, int count, float x, float y, float size, float dx, float dy, float alpha) {
  int i;
  for (i = 0; i < count; i++) { v[0] = x + (v[0] - x) * size + dx; v[1] = y + (v[1] - y) * size + dy; c[3] = c[3] * alpha; v += 3; c += 4; }
}
void linear(float *in, float *out, int count, float *lut) {
  int i, j;
  for (i = 0; i < count; i++) {
    for (j = 0; j < 3; j++) { float c = in[j], v; int k; if (c <= 0) { out[j] = lut[0]; continue; } if (c >= 1) { out[j] = 1; continue; } v = c * 1024; k = (int) v; out[j] = lut[k] + (lut[k + 1] - lut[k]) * (v - k); }
    out[3] = in[3]; in += 4; out += 4;
  }
}
`;

type Raw = (...args: any[]) => void;
let soft: Raw | null = null, linear: Raw | null = null, move: Raw | null = null, lut: NativePointer | null = null, code: CModule | null = null, tried = false;
/** Frida frees the memory once nobody holds the pointer anymore. */
const shapes = new WeakMap<Soft, NativePointer>();
const at = (view: { buffer: ArrayBufferLike }): NativePointer => (view.buffer as any).unwrap();

/** Builds it once. It stays off when the results are not exactly what the script would have made. */
export function warmUp() {
  if (tried) return;
  tried = true;
  attempt("fast drawing", () => {
    code = new CModule(FAST);
    const f = "float", p = "pointer", i = "int";
    soft = new NativeFunction(code.soft, "void", [p, p, i, i, f, f, f, f, f, f, f, f]) as any;
    linear = new NativeFunction(code.linear, "void", [p, p, i, p]) as any;
    move = new NativeFunction(code.shift, "void", [p, p, i, f, f, f, f, f, f]) as any;
    const s: Soft = { sizes: [3], points: new Float32Array([0, 0, 10, 0, 0, 20]), normals: new Float32Array([-1, -1, 1, 0, 0, 1]), tris: new Int32Array([0, 1, 2]) };
    const mesh = { verts: new Float32Array(300), colors: new Float32Array(400), tris: new Int32Array(300) };
    softly(mesh, s, 2, 6, 5, 6, 0.5, 0.25, [0.5, 0.25, 0.75, 0.125]);
    const good = mesh.verts.subarray(6, 24).join() === "5.25,6.25,0,4.75,5.75,0,9.75,6,0,10.25,6,0,5,15.75,0,5,16.25,0" && mesh.colors.subarray(8, 16).join() === "0.5,0.25,0.75,0.125,0.5,0.25,0.75,0"
      && mesh.tris.subarray(6, 27).join() === "2,4,6,2,3,5,2,5,4,4,5,7,4,7,6,6,7,3,6,3,2" && mesh.verts[24] === 0 && mesh.verts[5] === 0 && mesh.tris[27] === 0;
    const spot = { verts: new Float32Array([9, 9, 9, 3, 4, 0, 9, 9, 9]), colors: new Float32Array([1, 1, 1, 1, 1, 1, 1, 0.5, 1, 1, 1, 1]) };
    shift(spot, 1, 1, 1, 2, 0.5, 10, 20, 0.5);
    const moved = spot.verts.join() === "9,9,9,12,23,0,9,9,9" && spot.colors.join() === "1,1,1,1,1,1,1,0.25,1,1,1,1";
    if (good && moved) log("fast drawing is on"); else { soft = linear = move = null; log("fast drawing is off so pages take a bit longer"); }
    return true;
  }) ?? (soft = linear = move = null);
}

let last: { verts: Float32Array; colors: Float32Array; tris: Int32Array } | null = null, lastAt: NativePointer | null = null;
let off = false;
/** Only for tests that compare both ways. */
export function turnOff(value: boolean) { off = value; }

/** False when the script has to do it. */
export function softly(m: { verts: Float32Array; colors: Float32Array; tris: Int32Array }, s: Soft, base: number, from: number, x: number, y: number, k: number, half: number, c: Rgba): boolean {
  if (!soft || off) return false;
  let shape = shapes.get(s);
  if (!shape) {
    const n = s.points.length, size = 48 + n * 8 + s.tris.length * 4 + s.sizes.length * 4;
    shape = Memory.alloc(size);
    const view = ArrayBuffer.wrap(shape, size), points = 48, normals = points + n * 4, tris = normals + n * 4, sizes = tris + s.tris.length * 4;
    new Int32Array(view, 0, 4).set([n / 2, s.tris.length, s.sizes.length, 0]);
    [points, normals, tris, sizes].forEach((o, i) => shape!.add(16 + i * 8).writePointer(shape!.add(o)));
    new Float32Array(view, points, n).set(s.points); new Float32Array(view, normals, n).set(s.normals);
    new Int32Array(view, tris, s.tris.length).set(s.tris); new Int32Array(view, sizes, s.sizes.length).set(s.sizes);
    shapes.set(s, shape);
  }
  if (!last || last.verts !== m.verts || last.colors !== m.colors || last.tris !== m.tris) {
    lastAt ??= Memory.alloc(24);
    lastAt.writePointer(at(m.verts)); lastAt.add(8).writePointer(at(m.colors)); lastAt.add(16).writePointer(at(m.tris));
    last = { verts: m.verts, colors: m.colors, tris: m.tris };
  }
  soft(lastAt, shape, base, from, x, y, k, half, c[0], c[1], c[2], c[3]);
  return true;
}

/** Moves and scales and fades a few points of a mesh. */
export function shift(m: { verts: Float32Array; colors: Float32Array }, from: number, count: number, x: number, y: number, size: number, dx: number, dy: number, alpha: number) {
  if (move && !off) { move(at(m.verts).add(from * 12), at(m.colors).add(from * 16), count, x, y, size, dx, dy, alpha); return; }
  const { verts: v, colors: c } = m;
  for (let i = from; i < from + count; i++) { v[i * 3] = x + (v[i * 3] - x) * size + dx; v[i * 3 + 1] = y + (v[i * 3 + 1] - y) * size + dy; c[i * 4 + 3] *= alpha; }
}

/** Colors for games that use the linear color space. False when the script has to do it. */
export function linearly(from: Float32Array, out: Float32Array, count: number, steps: Float32Array): boolean {
  if (!linear) return false;
  if (!lut) { lut = Memory.alloc(steps.length * 4); new Float32Array(ArrayBuffer.wrap(lut, steps.length * 4)).set(steps); }
  linear(at(from), at(out).add(out.byteOffset), count, lut);
  return true;
}
