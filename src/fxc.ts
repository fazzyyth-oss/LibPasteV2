import { hex, type Rgba } from "./mesh.ts";
import { FX } from "./state.ts";

export const MAX_VERTS = 14000, STEPS = 96, RAMP = { fx: 0, trail: 1, rainbow: 2, fire: 3, gun: 4 };
/** Every number that goes into the C code. The names are the same on both sides. */
export const INPUT = [
  "now", "dt", "size", "headX", "headY", "headZ", "rightX", "rightY", "rightZ", "upX", "upY", "upZ", "frontX", "frontY", "frontZ",
  "leftTipX", "leftTipY", "leftTipZ", "rightTipX", "rightTipY", "rightTipZ", "leftTouch", "rightTouch", "pressed", "pressX", "pressY", "pressZ", "restart", "linear", "quality",
  ...FX, "trailStyle", "trailColor", "trailLength", "trailWidth", "hitStyle", "fxAmount", "petKind",
  "gun", "gunX", "gunY", "gunZ", "aimX", "aimY", "aimZ", "spin", "found", "markX", "markY", "markZ", "markSize", "markR", "markG", "markB",
  "bendX", "bendY", "bendZ", "lock",
] as const;
export const OUTPUT = ["verts", "corners", "touched", "loose", "trail"] as const;

const rgb = (c: Rgba) => `{${c.slice(0, 3).map(v => `${v.toFixed(4)}f`).join(",")}}`;
const color = (name: string, c: string) => `static const float ${name}[3] = ${rgb(hex(c))};`;
const colors = (name: string, list: string[]) => `static const float ${name}[${list.length}][3] = {${list.map(c => rgb(hex(c))).join(",")}};`;

/** Turns a small pixel picture into rows of x and y and length and color. All in half pixels from the middle. */
function sprite(name: string, rows: readonly string[], letters: string) {
  const out: number[] = [];
  rows.forEach((row, r) => { for (const m of row.matchAll(/([^.])\1*/g)) out.push(2 * m.index! + m[0].length - row.length, rows.length - 2 * r - 1, m[0].length, letters.indexOf(m[1])); });
  return `static const signed char ${name}[] = {${out.join(",")}}; enum { ${name}_n = ${out.length / 4} };`;
}
/** Picture and colors. The first color is the body. In a blink the eyes in one row turn into the body. */
const PETS: [rows: string[], colors: Record<string, string>, eyes: string, row: number][] = [
  [["...wwwww...", "..wwwwwww..", ".wwwwwwwww.", ".wwkkwkkww.", ".wwkkwkkww.", ".wpwwwwwpw.", ".wwwwkwwww.", ".wwwwwwwww.", ".wwwwwwwww.", ".wwwwwwwww.", ".w.ww.ww.w."], { w: "#f4f2ff", k: "#2a2340", p: "#ffa9c9" }, "k", 3],
  [["...........", "...........", "...ggggg...", "..gwgggggg.", ".gwgggggggg", ".ggkkggkkgg", ".ggkkggkkgg", ".gggggggggg", ".ggggkkgggg", ".gggggggggg", "..dddddddd."], { g: "#7df08a", w: "#e9ffe9", k: "#1d3a24", d: "#45b85a" }, "k", 5],
  [["....yyyy...", "...yyyyyy..", "...ykyyky..", "...ykyyky..", "....oooo...", "....oooo...", "..yyyyyyyy.", ".yyydyydyyy", ".yyydddddyy", "..yyyyyyyy.", "...oo..oo.."], { y: "#ffe45c", k: "#2b2410", o: "#ff9a2e", d: "#f0c22f" }, "k", 2],
  [[".k.......k.", ".kk.....kk.", ".kpkkkkkpk.", ".kkkkkkkkk.", ".kkyykyykk.", ".kkyykyykk.", ".kwwwpwwwk.", ".kkwwwwwkk.", "..kkkkkkk..", "..kkkkkkk..", "..kk...kk.."], { k: "#3b3550", p: "#ff9fc0", y: "#ffe45c", w: "#e8e4f5" }, "y", 4],
];
const pets = PETS.map(([rows, c, eyes, line], i) => {
  const letters = Object.keys(c).join("");
  return [sprite(`pet${i}a`, rows, letters), sprite(`pet${i}b`, rows.map((r, n) => (n === line ? r.replaceAll(eyes, letters[0]) : r)), letters), colors(`pet${i}c`, Object.values(c))].join("\n");
}).join("\n");

/**
 * All visuals in C. The script engine is far too slow for thousands of moving corners in every frame.
 * Structs are never passed by value and every big thing lives in memory from the script because of the tiny compiler.
 */
export const SOURCE = `
typedef float F;
extern float sinf(float); extern float cosf(float); extern float sqrtf(float);
extern F I[]; extern int O[]; extern F V[]; extern F C[]; extern int T[]; extern F RAMP[]; extern F LUT[];
enum { ${INPUT.map(i => `i_${i}`).join(", ")} };
enum { ${OUTPUT.map(o => `out_${o}`).join(", ")} };
enum { VERTS = ${MAX_VERTS}, STEPS = ${STEPS}, BITS = 1100, BUGS = 60, PATH = 48, LINE = 150 };
enum { snow, petal, leaf, bubble, heart, note, firefly, twinkle, spark, flame, confetti, pixel, streak, rocket, meteor, shock, hoop };
#define TAU 6.2831853f
#define PI 3.1415927f
#define EACH int i; for (i = 0; i < 3; i++)

${color("WHITE", "#ffffff")} ${color("INK", "#1b1226")} ${color("GOLD", "#ffd95c")} ${color("GOLD2", "#fff3b8")} ${color("GREEN", "#4dffb0")} ${color("TEAL", "#4dd8ff")} ${color("VIOLET", "#a35bff")}
${color("FIREFLY", "#d9ff66")} ${color("SMOKE", "#55343a")} ${color("LEAF_TIP", "#7a2a12")} ${color("PETAL_TIP", "#ff7fb2")} ${color("RED", "#ff4d7d")} ${color("PINK", "#ff9ad5")}
${colors("LEAF", ["#ff8a2b", "#e0521f", "#ffc23d", "#b83b1d"])} ${colors("PETAL", ["#ffc4dd", "#ffabcf", "#ffe1ee"])}
${sprite("heartArt", [".##.##.", "#o#####", "#######", ".#####.", "..###..", "...#..."], "#o")}
${sprite("noteA", ["...##..", "...###.", "...#.##", "...#..#", "...#...", ".###...", "####...", ".##...."], "#")}
${sprite("noteB", ["..######", "..#....#", "..######", "..#....#", "..#....#", ".##...##", "###..###", ".#....#."], "#")}
${pets}

typedef struct { int kind; F p[3], v[3], x[3], y[3], age, span, big, hue, spin, seed; } Bit;
typedef struct { F p[3], v[3], goal[3], seed, hue, next, big; } Bug;
typedef struct { F path[PATH][3], at[PATH], last[3], speed, fast, hitAt; int n, touch, known; } Hand;
typedef struct {
  Bit bits[BITS]; Bug bugs[BUGS]; Hand hands[2];
  F path[LINE][3], wide[LINE], paint[LINE][3], alpha[LINE], work[LINE][3];
  F home[3], pet[3], was[3], rocketAt, meteorAt, hoopAt, eye[3], r[3], u[3];
  int nbits, nbugs, started, hasPet, nv, ni, before, cap; unsigned int seed;
} State;
extern State S;
int need(void) { return (int) sizeof(State); }

/* ---- numbers ---- */
static F rnd(F a, F b) { S.seed ^= S.seed << 13; S.seed ^= S.seed >> 17; S.seed ^= S.seed << 5; return a + (b - a) * (F) (S.seed >> 8) / 16777216.0f; }
static F low(F a, F b) { return a < b ? a : b; }
static F high(F a, F b) { return a > b ? a : b; }
static F pos(F a) { return a < 0 ? -a : a; }
static int down(F a) { int k = (int) a; return a < (F) k ? k - 1 : k; }
static F frac(F a) { return a - (F) down(a); }
static F len(const F *a) { return sqrtf(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]); }
static F gap(const F *a, const F *b) { F d[3]; EACH d[i] = a[i] - b[i]; return len(d); }
static void put3(F *o, F x, F y, F z) { o[0] = x; o[1] = y; o[2] = z; }
static void copy(F *o, const F *a) { EACH o[i] = a[i]; }
static void plus(F *o, const F *a, const F *b, F k) { EACH o[i] = a[i] + b[i] * k; }
static void mix(F *o, const F *a, const F *b, F k) { EACH o[i] = a[i] + (b[i] - a[i]) * k; }
static void ball(F *o) { F z = rnd(-1, 1), a = rnd(0, TAU), r = sqrtf(1 - z * z); put3(o, r * cosf(a), z, r * sinf(a)); }
static const F *ramp(int which, F at) { int k = (int) (frac(at) * STEPS); return &RAMP[(which * STEPS + (k < STEPS ? k : STEPS - 1)) * 3]; }
static const F *tone(F at) { return ramp(${RAMP.fx}, at); }
/* The same number for the same seed so lightning holds still for a moment. */
static F noise(int seed, int i) { unsigned int h = (unsigned int) seed * 374761393u + (unsigned int) i * 668265263u; h = (h ^ (h >> 13)) * 1274126177u; h ^= h >> 16; return (F) (h & 65535) / 32767.5f - 1; }
static F amount(void) { int k = (int) I[i_fxAmount]; return (k == 0 ? 0.45f : k == 1 ? 1 : k == 2 ? 1.8f : 3) * I[i_quality]; }
static int many(F n) { int k = (int) (n * amount() + 0.5f); return k < 1 ? 1 : k; }

/* ---- shapes ---- */
static int room(int n) { return S.nv + n <= S.cap; }
static F light(F c) { F v; int k; if (I[i_linear] == 0) return c; if (c <= 0) return 0; if (c >= 1) return 1; v = c * 1024; k = (int) v; return LUT[k] + (LUT[k + 1] - LUT[k]) * (v - k); }
static int vert(F x, F y, F z, const F *c, F a) {
  F *v = &V[S.nv * 3], *k = &C[S.nv * 4];
  v[0] = x - S.eye[0]; v[1] = y - S.eye[1]; v[2] = z - S.eye[2];
  k[0] = light(c[0]); k[1] = light(c[1]); k[2] = light(c[2]); k[3] = a;
  return S.nv++;
}
/* A corner that is moved on the plane that faces you. */
static int face(const F *p, F x, F y, const F *c, F a) { return vert(p[0] + S.r[0] * x + S.u[0] * y, p[1] + S.r[1] * x + S.u[1] * y, p[2] + S.r[2] * x + S.u[2] * y, c, a); }
static void tri(int a, int b, int c) { T[S.ni++] = a; T[S.ni++] = b; T[S.ni++] = c; }
static void quad(int b) { tri(b, b + 1, b + 2); tri(b, b + 2, b + 3); }

static void glow(const F *p, F r, const F *c, F inner, F outer, int n) {
  int mid, i;
  if (!room(n + 1)) return;
  mid = face(p, 0, 0, c, inner);
  for (i = 0; i < n; i++) face(p, cosf(i * TAU / n) * r, sinf(i * TAU / n) * r, c, outer);
  for (i = 0; i < n; i++) tri(mid, mid + 1 + i, mid + 1 + (i + 1) % n);
}
static void star(const F *p, F r, const F *c, F a, F spin) {
  int mid, i;
  if (!room(9)) return;
  mid = face(p, 0, 0, WHITE, a);
  for (i = 0; i < 8; i++) { F g = spin + i * PI / 4, k = i & 1 ? r * 0.2f : r; face(p, cosf(g) * k, sinf(g) * k, c, i & 1 ? a : a * 0.25f); }
  for (i = 0; i < 8; i++) tri(mid, mid + 1 + i, mid + 1 + (i + 1) % 8);
}
static int turned(const F *p, F x, F y, F s, F o, const F *c, F a) { return face(p, x * o - y * s, x * s + y * o, c, a); }
static void box(const F *p, F w, F h, const F *c, F a, F spin) {
  F s = sinf(spin), o = cosf(spin); int b;
  if (!room(4)) return;
  b = turned(p, -w, h, s, o, c, a); turned(p, w, h, s, o, c, a); turned(p, w, -h, s, o, c, a); turned(p, -w, -h, s, o, c, a); quad(b);
}
static void flake(const F *p, F l, F w, const F *c, const F *tip, F a, F spin) {
  F s = sinf(spin), o = cosf(spin); int b, i;
  if (!room(6)) return;
  b = turned(p, 0, l, s, o, tip, a); turned(p, w, l * 0.3f, s, o, c, a); turned(p, w * 0.7f, -l * 0.5f, s, o, c, a);
  turned(p, 0, -l, s, o, tip, a); turned(p, -w * 0.7f, -l * 0.5f, s, o, c, a); turned(p, -w, l * 0.3f, s, o, c, a);
  for (i = 1; i < 5; i++) tri(b, b + i, b + i + 1);
}
/* Joins rows of three corners. */
static void strip(int base, int rows) { int i, j; for (i = 0; i < rows - 1; i++) for (j = 0; j < 2; j++) { int q = base + i * 3 + j; tri(q, q + 1, q + 4); tri(q, q + 4, q + 3); } }
/* Circle outline on the plane of x and y. Without a color it takes one from the ramp. */
static void ring(const F *p, F r, F w, const F *one, F hue, F a, int n, const F *x, const F *y, F soft) {
  int base = S.nv, i, j;
  if (!room((n + 1) * 3)) return;
  for (i = 0; i <= n; i++) {
    F g = i * TAU / n, s = cosf(g), o = sinf(g); const F *c = one ? one : tone(hue + (F) i / n);
    for (j = -1; j < 2; j++) { F far = r + w * j; vert(p[0] + (x[0] * s + y[0] * o) * far, p[1] + (x[1] * s + y[1] * o) * far, p[2] + (x[2] * s + y[2] * o) * far, c, j ? a * soft : a); }
  }
  strip(base, n + 1);
}
/* Band along path that turns its wide side to you. The arrays wide and paint and alpha have to be filled before. */
static void ribbon(F (*path)[3], int n, F edge) {
  int base = S.nv, i; F side[3];
  if (n < 2 || !room(n * 3)) return;
  put3(side, 0, 1, 0);
  for (i = 0; i < n; i++) {
    F *p = path[i], *a = path[i ? i - 1 : 0], *b = path[i < n - 1 ? i + 1 : i], d[3], e[3], x[3], l, w = S.wide[i], o = S.alpha[i];
    int j; for (j = 0; j < 3; j++) { d[j] = b[j] - a[j]; e[j] = p[j] - S.eye[j]; }
    put3(x, d[1] * e[2] - d[2] * e[1], d[2] * e[0] - d[0] * e[2], d[0] * e[1] - d[1] * e[0]);
    l = len(x);
    if (l > 1e-7f) put3(side, x[0] / l, x[1] / l, x[2] / l);
    vert(p[0] - side[0] * w, p[1] - side[1] * w, p[2] - side[2] * w, S.paint[i], o * edge);
    vert(p[0], p[1], p[2], S.paint[i], o);
    vert(p[0] + side[0] * w, p[1] + side[1] * w, p[2] + side[2] * w, S.paint[i], o * edge);
  }
  strip(base, n);
}
/* A band that only gets thinner and fades. */
static void tail(F (*path)[3], int n, F w0, F w1, const F *c, F a0, F a1, F edge) {
  int i; for (i = 0; i < n; i++) { F k = (F) i / (n - 1); S.wide[i] = w0 + (w1 - w0) * k; S.alpha[i] = a0 + (a1 - a0) * k; copy(S.paint[i], c); }
  ribbon(path, n, edge);
}
static void picture(const signed char *art, int n, const F *p, F px, const F (*colors)[3], F a, F flip) {
  int i; px *= 0.5f;
  if (!room(n * 4)) return;
  for (i = 0; i < n; i++) {
    const signed char *q = &art[i * 4]; const F *c = colors[q[3]]; F l = (q[0] - q[2]) * px * flip, r = (q[0] + q[2]) * px * flip, t = (q[1] + 1) * px, d = (q[1] - 1) * px;
    int b = face(p, l, t, c, a); face(p, r, t, c, a); face(p, r, d, c, a); face(p, l, d, c, a); quad(b);
  }
}
/* Flat shape from the points in work. */
static void fan(int n, F a) { int b = S.nv, i; if (!room(n)) return; for (i = 0; i < n; i++) vert(S.work[i][0], S.work[i][1], S.work[i][2], S.paint[i], a); for (i = 1; i < n - 1; i++) tri(b, b + i, b + i + 1); }

/* ---- loose things ---- */
static Bit *add(int kind, const F *p, const F *v, F k, F span, F big, F hue) {
  Bit *b;
  if (S.nbits >= BITS) return 0;
  b = &S.bits[S.nbits++]; b->kind = kind; copy(b->p, p); EACH b->v[i] = v[i] * k;
  b->age = 0; b->span = span; b->big = big; b->hue = hue; b->spin = rnd(0, TAU); b->seed = rnd(0, 100);
  return b;
}
static void explode(const F *p, F hue) {
  int n = many(46), flat = rnd(0, 1) < 0.3f, j; F d[3];
  for (j = 0; j < n; j++) { ball(d); if (flat) put3(d, cosf(j * TAU / n), 0.15f * d[1], sinf(j * TAU / n)); add(streak, p, d, rnd(5, 6.5f), rnd(1.1f, 1.7f), 0.085f, hue + rnd(0, 0.15f)); }
}
static void around(void) {
  static const int flags[8] = { i_fxSnow, i_fxPetals, i_fxLeaves, i_fxBubbles, i_fxHearts, i_fxNotes, i_fxFireflies, i_fxStars }, kinds[8] = { snow, petal, leaf, bubble, heart, note, firefly, twinkle };
  static const F counts[8] = { 60, 34, 24, 12, 9, 8, 26, 34 }, spans[8] = { 7, 7, 7, 7, 5, 5, 8, 3 };
  F size = I[i_size]; int j;
  for (j = 0; j < 8; j++) {
    F due;
    if (I[flags[j]] == 0) continue;
    /* Spread over time so they do not all show up and vanish together. */
    for (due = many(counts[j]) / spans[j] * I[i_dt] + rnd(0, 1); due >= 1; due -= 1) {
      int kind = kinds[j]; F a = rnd(0, TAU), r = sqrtf(rnd(0.03f, 1)) * 4.2f * size, p[3], v[3], big = 0, lift = kind <= leaf ? rnd(0.2f, 2.6f) : kind <= note ? rnd(-1, 0.3f) : rnd(-0.8f, 1.8f);
      put3(p, I[i_headX] + cosf(a) * r, I[i_headY] + lift * size, I[i_headZ] + sinf(a) * r);
      put3(v, 0, 0.03f, 0);
      switch (kind) {
        case snow: put3(v, rnd(-0.1f, 0.1f), -rnd(0.22f, 0.4f), rnd(-0.1f, 0.1f)); big = rnd(0.01f, 0.022f); break;
        case petal: put3(v, 0.14f, -rnd(0.2f, 0.35f), 0.05f); big = rnd(0.03f, 0.05f); break;
        case leaf: put3(v, 0.18f, -rnd(0.28f, 0.45f), -0.06f); big = rnd(0.045f, 0.07f); break;
        case bubble: v[1] = rnd(0.12f, 0.25f); big = rnd(0.025f, 0.075f); break;
        case heart: v[1] = rnd(0.18f, 0.3f); big = rnd(0.008f, 0.014f); break;
        case note: v[1] = rnd(0.15f, 0.3f); big = rnd(0.012f, 0.018f); break;
        case firefly: ball(v); EACH v[i] *= 0.15f; big = rnd(0.018f, 0.03f); break;
        default: big = rnd(0.018f, 0.05f);
      }
      add(kind, p, v, size, spans[j] * rnd(0.8f, 1.2f), big * size, rnd(0, 1));
    }
  }
}
/* Moves and draws everything that has a life of its own. */
static void move(void) {
  F dt = I[i_dt], size = I[i_size], q[3], c[3]; int kept = 0, first = S.nbits, j;
  for (j = 0; j < first; j++) {
    Bit *b = &S.bits[j]; F *p = b->p, *v = b->v, k, a, t, big = b->big; int kind = b->kind;
    b->age += dt;
    if (b->age >= b->span) { if (kind == rocket) explode(p, b->hue); continue; }
    if (kind != rocket && kind != streak && kind != meteor && pos(p[0] - I[i_headX]) + pos(p[2] - I[i_headZ]) > 10.5f * size) continue;
    k = b->age / b->span; a = low(1, low(k * 8, (1 - k) * 4)); t = b->age + b->seed;
    plus(p, p, v, dt);
    switch (kind) {
      case snow: p[0] += sinf(t * 1.3f) * 0.12f * dt * size; glow(p, big * 1.5f, WHITE, a * 0.95f, a * 0.12f, 6); break;
      case petal: case leaf:
        p[0] += sinf(t * 1.7f) * 0.35f * dt * size; p[2] += cosf(t * 1.1f) * 0.25f * dt * size;
        flake(p, big, big * (0.12f + 0.5f * pos(sinf(t * 2.1f))), kind == leaf ? LEAF[(int) (b->hue * 3.99f)] : PETAL[(int) (b->hue * 2.99f)], kind == leaf ? LEAF_TIP : PETAL_TIP, a, b->spin + t * 0.9f); break;
      case bubble: {
        /* Gets big for a moment and then it is gone. */
        F r = big * (k > 0.96f ? 1 + (k - 0.96f) * 12 : 1), o = k > 0.96f ? (1 - k) * 25 : low(1, k * 8);
        p[0] += sinf(t * 1.5f) * 0.12f * dt * size;
        glow(p, r, TEAL, 0.03f * o, 0.2f * o, 16); ring(p, r, r * 0.07f, 0, t * 0.15f, 0.8f * o, 16, S.r, S.u, 0);
        plus(q, p, S.r, -r * 0.4f); plus(q, q, S.u, r * 0.42f); glow(q, r * 0.2f, WHITE, 0.9f * o, 0.1f * o, 6); break; }
      case heart: {
        F two[2][3]; mix(two[0], RED, PINK, frac(b->hue)); copy(two[1], WHITE);
        v[1] += (0.25f * size - v[1]) * dt * 2; v[0] *= 1 - dt; v[2] *= 1 - dt; p[0] += sinf(t * 2.2f) * 0.12f * dt * size;
        picture(heartArt, heartArt_n, p, big * 1.1f * (1 + high(0, sinf(t * 7)) * 0.12f), (const F (*)[3]) two, a, 1); break; }
      case note: { F one[1][3]; copy(one[0], tone(b->hue + t * 0.1f)); p[0] += sinf(t * 3) * 0.25f * dt * size; if (b->seed < 50) picture(noteA, noteA_n, p, big, (const F (*)[3]) one, a, 1); else picture(noteB, noteB_n, p, big, (const F (*)[3]) one, a, 1); break; }
      case firefly: {
        F on = a * (0.25f + 0.75f * high(0, sinf(t * 2.4f)));
        EACH v[i] = v[i] * (1 - dt * 0.6f) + sinf(t * (1.1f + i * 0.7f) + b->seed * i) * 0.22f * dt * size;
        glow(p, big * 2.6f, FIREFLY, on * 0.4f, 0, 8); glow(p, big * 0.5f, WHITE, on, on * 0.7f, 6); break; }
      case twinkle: star(p, big * sinf(k * PI) * (0.7f + 0.3f * sinf(t * 6)), tone(b->hue), a, 0); break;
      case spark: v[1] -= 0.5f * dt * size; star(p, big * (1 - k * 0.6f) * 1.6f, tone(b->hue), 1 - k, b->spin + t * 2); break;
      case flame:
        if (b->hue >= 0) copy(c, ramp(${RAMP.trail}, b->hue * 0.2f + k * 0.6f)); else if (k < 0.7f) copy(c, ramp(${RAMP.fire}, k)); else mix(c, ramp(${RAMP.fire}, 0.7f), SMOKE, (k - 0.7f) / 0.3f);
        glow(p, big * (1 - k * 0.75f), c, (1 - k) * 0.75f, 0, 6); break;
      case confetti: v[1] -= 1.6f * dt * size; v[0] *= 1 - dt * 1.5f; v[2] *= 1 - dt * 1.5f; box(p, big * 0.8f, big * 0.8f * pos(cosf(t * 9)) + 0.0005f, ramp(${RAMP.rainbow}, b->hue * 5), 1 - k * k, b->spin + t * 3); break;
      case pixel: v[1] -= 2 * dt * size; box(p, big * 0.6f * (1 - k), big * 0.6f * (1 - k), tone(b->hue), 1, 0); break;
      case shock: ring(p, big * sqrtf(k) + 0.001f, big * 0.16f * (1 - k), 0, b->hue, 1 - k, 40, S.r, S.u, 0); break;
      case hoop: ring(p, big * (1 + k * 0.7f), big * 0.09f * (1 - k * 0.5f), 0, b->hue, (1 - k) * 0.7f, 40, b->x, b->y, 0); break;
      case rocket: v[1] -= 3 * dt; copy(S.work[0], p); plus(S.work[1], p, v, -0.09f); tail(S.work, 2, 0.09f, 0, GOLD, 1, 0, 0); break;
      case streak: {
        F slow = 1 - dt * 1.3f; v[1] -= 2.4f * dt; EACH v[i] *= slow;
        mix(c, tone(b->hue), WHITE, 0.3f); copy(S.work[0], p); plus(S.work[1], p, v, -0.12f); tail(S.work, 2, big, big * 0.3f, c, 1 - k, 0, 0); break; }
      default: copy(S.work[0], p); plus(S.work[1], p, v, -0.3f); tail(S.work, 2, big, 0, TEAL, a, 0, 0); star(p, big * 3.5f, WHITE, a, 0);
    }
    if (kept != j) S.bits[kept] = *b;
    kept++;
  }
  /* New ones from an explosion sit behind the old ones. */
  for (j = first; j < S.nbits; j++) S.bits[kept++] = S.bits[j];
  S.nbits = kept;
}

/* ---- hands ---- */
static void bolt(const F *a, const F *b, F wild, int seed, F w, const F *c, F alpha) {
  int j; for (j = 0; j < 12; j++) { F k = j / 11.0f, r = wild * sinf(k * PI); mix(S.work[j], a, b, k); EACH S.work[j][i] += noise(seed, j + i * 40) * r; }
  tail(S.work, 12, w * 2.4f, w * 2.4f, c, alpha * 0.6f, alpha * 0.6f, 0); tail(S.work, 12, w * 0.35f, w * 0.35f, WHITE, alpha, alpha, 0.6f);
}
static void hit(const F *p) {
  static const int kinds[5] = { spark, shock, heart, confetti, pixel }; static const F still[3] = { 0, 0, 0 };
  int style = (int) I[i_hitStyle], n = many(18), j; F hue = rnd(0, 1), size = I[i_size], v[3];
  if (style == 1) { add(shock, p, still, 0, 0.55f, 0.42f * size, hue); add(shock, p, still, 0, 0.8f, 0.26f * size, hue + 0.4f); return; }
  if (style == 2) n = n / 3 + 1;
  for (j = 0; j < n; j++) { F k = rnd(0.5f, 1.4f); ball(v); EACH v[i] *= k; v[1] += 0.7f; add(kinds[style], p, v, size, rnd(0.4f, 0.9f), rnd(0.01f, 0.022f) * size, hue + rnd(0, 0.3f)); }
}
static void trail(Hand *h, const F *tip) {
  static const F widths[3] = { 0.012f, 0.024f, 0.045f };
  F now_ = I[i_now], w = widths[(int) I[i_trailWidth]] * I[i_size], at = now_ / 1.4f, n1; F (*path)[3] = S.path; int n = h->n + 1, style = (int) I[i_trailStyle], j, m, seed;
  if (style == 4) {
    /* Fire comes out of the hand instead of a line. */
    F due; for (due = many(4) * I[i_dt] * 30 + rnd(0, 1); due >= 1; due -= 1) {
      F p[3], v[3]; mix(p, tip, h->n > 1 ? h->path[1] : tip, rnd(0, 1)); ball(v); plus(p, p, v, w * 0.5f); put3(v, rnd(-0.1f, 0.1f), rnd(0.2f, 0.55f), rnd(-0.1f, 0.1f));
      add(flame, p, v, I[i_size], rnd(0.3f, 0.6f) * (1 + I[i_trailLength] * 0.4f), w * rnd(1.3f, 2.4f), I[i_trailColor] > 0 ? rnd(0, 1) : -1);
    }
    return;
  }
  if (n < 3) return;
  copy(path[0], tip); for (j = 1; j < n; j++) copy(path[j], h->path[j - 1]);
  n1 = (F) (n - 1);
  #define TONE(k) ramp(${RAMP.trail}, at - (k) * 0.9f)
  switch (style) {
    case 1:
      seed = (int) (now_ * 20);
      for (m = 0; m < 2; m++) {
        int c = 0; for (j = 0; j < n; j += 3) { copy(S.work[c], path[j]); if (j) { EACH S.work[c][i] += noise(seed + m * 7, c + i * 30) * w * 1.7f; } c++; }
        if (c < 2) return;
        for (j = 0; j < c; j++) { F k = (F) j / (c - 1); S.wide[j] = w * (1.2f - k); S.alpha[j] = 0.75f * (1 - k); copy(S.paint[j], TONE(k)); }
        ribbon(S.work, c, 0); tail(S.work, c, w * 0.16f, w * 0.16f, WHITE, 1, 0, 0.7f);
      }
      break;
    case 2:
      for (m = 0; m < 2; m++) {
        for (j = 0; j < n; j++) { F k = j / n1, a = j * 0.55f - now_ * 7.7f + m * PI, r = w * 1.5f * low(1, k * 5) * (1 - k * 0.5f); put3(S.work[j], path[j][0] + cosf(a) * r, path[j][1] + sinf(a) * r, path[j][2] + sinf(a + 1.6f) * r); S.wide[j] = w * 0.55f * (1 - k) + w * 0.08f; S.alpha[j] = 1 - k; copy(S.paint[j], TONE(k + m * 0.5f)); }
        ribbon(S.work, n, 0.25f);
      }
      break;
    case 3: for (j = 0; j < n; j += 3) { F k = j / n1; glow(path[j], w * 1.3f * (1 - k), TONE(k), 1 - k, (1 - k) * 0.35f, 8); } break;
    case 5: for (j = 0; j < n; j += 2) { F k = j / n1, r = w * 0.55f * (1 - k), q[3]; EACH q[i] = path[j][i] + noise(j, i) * w * k * 0.6f; box(q, r, r, TONE(k), 1 - k, 0); } break;
    default:
      for (j = 0; j < n; j++) { F k = j / n1; S.wide[j] = w * 1.6f * (1 - k) * low(1, 0.25f + k * 9); S.alpha[j] = 0.75f * (1 - k); copy(S.paint[j], TONE(k)); }
      ribbon(path, n, 0);
      for (j = 0; j < n; j++) { F k = j / n1; S.wide[j] *= 0.25f; S.alpha[j] = 0.95f * (1 - k); mix(S.paint[j], S.paint[j], WHITE, 0.65f); }
      ribbon(path, n, 0.6f);
  }
}
static void hands(void) {
  static const F keep[3] = { 0.26f, 0.6f, 1.2f };
  F dt = I[i_dt], size = I[i_size], at = I[i_now], stay = keep[(int) I[i_trailLength]], d; int m, j;
  for (m = 0; m < 2; m++) {
    Hand *h = &S.hands[m]; const F *p = &I[m ? i_rightTipX : i_leftTipX]; F told = I[m ? i_rightTouch : i_leftTouch], q[3], v[3]; int touch;
    if (dt > 0) h->speed = h->known ? gap(p, h->last) / dt / size : 0;
    h->fast = high(h->speed, h->fast * (1 - low(1, dt * 11)));
    touch = told >= 0 ? told > 0 : h->speed < 0.35f && h->fast > 0.9f;
    if (I[i_fxHit] && touch && !h->touch && h->fast > 0.5f && at - h->hitAt > 0.16f) { h->hitAt = at; hit(p); }
    h->touch = touch; h->known = 1; copy(h->last, p);
    if (I[i_fxTrail]) {
      if (!h->n || at - h->at[0] >= stay / 44) {
        if (h->n < PATH) h->n++;
        for (j = h->n - 1; j > 0; j--) { copy(h->path[j], h->path[j - 1]); h->at[j] = h->at[j - 1]; }
        copy(h->path[0], p); h->at[0] = at;
      }
      while (h->n && at - h->at[h->n - 1] > stay) h->n--;
      trail(h, p);
    } else h->n = 0;
    if (I[i_fxSparkle] && rnd(0, 1) < dt * (10 + low(4, h->speed) * 22) * amount()) { ball(q); plus(q, p, q, 0.03f * size); ball(v); add(spark, q, v, 0.12f * size, rnd(0.4f, 1.1f), rnd(0.008f, 0.02f) * size, at * 0.3f + rnd(0, 0.3f)); }
    if (I[i_fxGlow]) { F k = (1 + sinf(at * 4 + m) * 0.12f) * size; glow(p, 0.13f * k, tone(at * 0.2f + m * 0.5f), 0.4f, 0, 12); glow(p, 0.045f * k, WHITE, 0.55f, 0, 8); }
  }
  d = gap(&I[i_leftTipX], &I[i_rightTipX]) / size;
  if (I[i_fxLink] && d < 0.75f) for (m = 0; m < 3; m++) bolt(&I[i_leftTipX], &I[i_rightTipX], 0.09f * low(1, d * 3) * size, (int) (at * 22) + m * 91, 0.012f * size, tone(at * 0.4f + m / 3.0f), 0.95f - d);
}

/* ---- creatures ---- */
static void wing(const F *body, const F *side, const F *f, F o, F up, F w, const F *shape, int n, const F *c) {
  F deep[3], pale[3]; int j; mix(deep, c, INK, 0.55f); mix(pale, c, WHITE, 0.6f);
  for (j = 0; j < n; j++) {
    F x = shape[j * 3], y = shape[j * 3 + 1];
    put3(S.work[j], body[0] + (side[0] * o * x + f[0] * y) * w, body[1] + (up * x + f[1] * y) * w, body[2] + (side[2] * o * x + f[2] * y) * w);
    copy(S.paint[j], shape[j * 3 + 2] == 0 ? pale : shape[j * 3 + 2] == 1 ? c : deep);
  }
  fan(n, 0.95f);
}
static void butterflies(void) {
  static const F top[21] = { 0.45f, 0.45f, 0, 0, 0.1f, 1, 0.3f, 0.95f, 2, 0.95f, 1.25f, 2, 1.2f, 0.85f, 2, 0.95f, 0.25f, 1, 0, 0.05f, 1 };
  static const F low_[21] = { 0.35f, -0.3f, 0, 0, 0.05f, 1, 0.8f, 0.05f, 1, 0.85f, -0.5f, 2, 0.45f, -0.95f, 2, 0.1f, -0.4f, 1, 0, 0, 1 };
  F dt = I[i_dt], size = I[i_size], t = I[i_now], to[3], q[3]; int want = I[i_fxButterflies] ? many(20) : 0, j, m;
  if (want > BUGS) want = BUGS;
  if (S.nbugs > want) S.nbugs = want;
  while (S.nbugs < want) { Bug *b = &S.bugs[S.nbugs++]; ball(q); plus(b->p, &I[i_headX], q, rnd(1.2f, 2.4f) * size); put3(b->v, 0, 0, 0); b->seed = rnd(0, 100); b->hue = rnd(0, 1); b->next = 0; b->big = rnd(0.7f, 1.25f); }
  for (j = 0; j < S.nbugs; j++) {
    Bug *b = &S.bugs[j]; F far, pull, l, f[3], side[3], body[3], beat = sinf(t * 15 + b->seed), flap = beat * 0.95f + 0.35f, w = 0.062f * size * b->big; const F *c = tone(b->hue);
    if (t >= b->next) { F a = rnd(0, TAU), r = rnd(0.8f, 2.4f); b->next = t + rnd(0.9f, 2.6f); put3(b->goal, cosf(a) * r, rnd(-0.45f, 0.75f), sinf(a) * r); }
    EACH to[i] = S.home[i] + b->goal[i] * size - b->p[i];
    far = len(to);
    if (far > 7 * size) { ball(q); plus(b->p, &I[i_headX], q, 2 * size); put3(b->v, 0, 0, 0); continue; }
    pull = low(1.1f, far / size) * 1.7f * size / (far > 1e-4f ? far : 1);
    for (m = 0; m < 3; m++) b->v[m] += (to[m] * pull - b->v[m] * 1.5f + sinf(t * (3 + m) + b->seed * (m + 1)) * 0.7f * size) * dt;
    plus(b->p, b->p, b->v, dt);
    /* Wings swing around the direction it flies to. */
    l = sqrtf(b->v[0] * b->v[0] + b->v[2] * b->v[2]); if (l < 1e-4f) l = 1;
    put3(f, b->v[0] / l * 0.75f, 0.7f, b->v[2] / l * 0.75f); put3(side, b->v[2] / l, 0, -b->v[0] / l);
    copy(body, b->p); body[1] -= beat * 0.006f * size;
    for (m = -1; m < 2; m += 2) { wing(body, side, f, cosf(flap) * m, sinf(flap), w, top, 7, c); wing(body, side, f, cosf(flap) * m, sinf(flap), w, low_, 7, c); }
    plus(S.work[0], body, f, w * 0.55f); copy(S.work[1], body); plus(S.work[2], body, f, -w * 0.5f); tail(S.work, 3, w * 0.075f, w * 0.015f, INK, 1, 1, 1);
  }
}
static void dragonAt(F *o, F at) { F s = I[i_size]; put3(o, S.home[0] + cosf(at) * (1.75f + 0.35f * sinf(at * 0.7f)) * s, S.home[1] + (0.35f + sinf(at * 1.7f) * 0.42f) * s, S.home[2] + sinf(at) * (1.75f + 0.35f * cosf(at * 0.6f)) * s); }
static F girth(F k) { return 0.062f * I[i_size] * (k < 0.08f ? 0.75f + k * 3 : 1) * (1 - k * 0.92f); }
static void skull(int k, const F *side, const F *dir, F x, F y, F z) { F u = 0.075f * I[i_size], *top = S.path[0]; put3(S.work[k], top[0] + (side[0] * x + dir[0] * z) * u, top[1] + (y + dir[1] * z) * u, top[2] + (side[2] * x + dir[2] * z) * u); }
static void plates(int n, const F *first, const F *rest) { int j; for (j = 0; j < n; j++) copy(S.paint[j], j ? rest : first); fan(n, 1); }
static void dragon(void) {
  enum { N = 44 }; F t = I[i_now], size = I[i_size], dir[3], side[3], l, flat, u = 0.075f * size, a[3], b[3], c[3]; int j, m;
  #define SKIN(k) tone((k) * 0.8f - t * 0.12f)
  for (j = 0; j < N; j++) { dragonAt(S.path[j], t * 0.95f - j * 0.036f); S.path[j][1] += sinf(t * 5 - j * 0.42f) * 0.035f * size; }
  for (j = 0; j < N; j++) { F k = j / (N - 1.0f); S.wide[j] = girth(k) * 2.6f; S.alpha[j] = 0.3f * (1 - k); copy(S.paint[j], SKIN(k)); } ribbon(S.path, N, 0);
  for (j = 0; j < N; j++) { S.wide[j] = girth(j / (N - 1.0f)); S.alpha[j] = 1; mix(S.paint[j], S.paint[j], INK, 0.12f); } ribbon(S.path, N, 1);
  for (j = 0; j < N; j++) { S.wide[j] *= 0.45f; S.alpha[j] = 0.9f; mix(S.paint[j], SKIN(j / (N - 1.0f)), WHITE, 0.6f); copy(S.work[j], S.path[j]); S.work[j][1] -= 0.012f * size; } ribbon(S.work, N, 0.4f);
  for (j = 2; j < N - 4; j += 2) {
    F k = (F) j / N, g = girth(k); mix(c, SKIN(k), WHITE, 0.35f);
    copy(S.work[0], S.path[j]); mix(S.work[1], S.path[j], S.path[j + 1], 1.3f); copy(S.work[2], S.path[j + 1]); S.work[0][1] += g * 0.7f; S.work[1][1] += g * 1.95f; S.work[2][1] += g * 0.7f; plates(3, c, c);
  }
  /* The face looks where it flies. */
  EACH dir[i] = S.path[0][i] - S.path[2][i];
  l = len(dir); if (l < 1e-5f) l = 1; for (j = 0; j < 3; j++) dir[j] /= l;
  flat = sqrtf(dir[0] * dir[0] + dir[2] * dir[2]); if (flat < 1e-4f) flat = 1; put3(side, dir[2] / flat, 0, -dir[0] / flat);
  for (m = -1; m < 2; m += 2) {
    copy(c, SKIN(0)); mix(a, c, WHITE, 0.3f); mix(b, c, INK, 0.5f);
    skull(0, side, dir, 0, 0.75f, 0.6f); skull(1, side, dir, 0, 0.5f, 2.2f); skull(2, side, dir, m * 0.45f, 0.2f, 2.1f); skull(3, side, dir, m * 0.85f, 0.35f, 0.6f); skull(4, side, dir, m * 0.75f, 0.3f, -0.5f); skull(5, side, dir, 0, 0.7f, -0.5f); plates(6, a, c);
    mix(a, c, INK, 0.25f);
    skull(0, side, dir, 0, -0.6f, 0.5f); skull(1, side, dir, 0, -0.35f, 2); skull(2, side, dir, m * 0.45f, 0.2f, 2.1f); skull(3, side, dir, m * 0.85f, 0.35f, 0.6f); skull(4, side, dir, m * 0.75f, 0.3f, -0.5f); skull(5, side, dir, 0, -0.6f, -0.5f); plates(6, b, a);
    skull(0, side, dir, m * 0.35f, 0.6f, 0); skull(1, side, dir, m * 0.75f, 1.9f, -1.7f); skull(2, side, dir, m * 0.65f, 0.5f, -0.4f); plates(3, GOLD, GOLD2);
    skull(0, side, dir, m * 0.72f, 0.55f, 1); glow(S.work[0], u * 0.24f, GOLD2, 1, 1, 8); skull(0, side, dir, m * 0.76f, 0.55f, 1.05f); glow(S.work[0], u * 0.11f, INK, 1, 1, 6);
    skull(0, side, dir, m * 0.4f, 0.2f, 2); skull(1, side, dir, m * 1.3f, 0.3f + sinf(t * 4) * 0.2f, 1.5f); skull(2, side, dir, m * 1.9f, 0.6f + sinf(t * 4 - 1) * 0.35f, 0.3f); skull(3, side, dir, m * 2.1f, 0.5f + sinf(t * 4 - 2) * 0.45f, -1.2f);
    tail(S.work, 4, u * 0.1f, 0, GOLD2, 1, 1, 0.6f);
  }
}
static void friend_(void) {
  F size = I[i_size], t = I[i_now], l = sqrtf(I[i_frontX] * I[i_frontX] + I[i_frontZ] * I[i_frontZ]), x, z, goal[3], p[3], q[3], flip = sinf(t * 0.5f) > 0 ? 1 : -1; int blink = frac(t / 3.7f) < 0.04f;
  if (l < 1e-3f) l = 1; x = I[i_frontX] / l; z = I[i_frontZ] / l;
  /* Next to your right shoulder where you can see it. */
  put3(goal, I[i_headX] + (z * 0.5f + x * 0.85f) * size, I[i_headY] - 0.02f * size, I[i_headZ] + (-x * 0.5f + z * 0.85f) * size);
  if (S.hasPet) mix(S.pet, S.pet, goal, low(1, I[i_dt] * 3)); else copy(S.pet, goal);
  S.hasPet = 1; copy(p, S.pet); p[1] += sinf(t * 2.4f) * 0.025f * size; plus(q, p, &I[i_frontX], 0.02f * size);
  switch ((int) I[i_petKind]) {
${PETS.map((_, i) => `    ${i === PETS.length - 1 ? "default" : `case ${i}`}: glow(q, 0.15f * size, pet${i}c[0], 0.28f, 0, 20); if (blink) picture(pet${i}b, pet${i}b_n, p, 0.0135f * size, pet${i}c, 1, flip); else picture(pet${i}a, pet${i}a_n, p, 0.0135f * size, pet${i}c, 1, flip); break;`).join("\n")}
  }
}

/* ---- big things ---- */
static const F X[3] = { 1, 0, 0 }, Z[3] = { 0, 0, 1 };
static void halo(void) {
  F t = I[i_now], size = I[i_size], p[3], x[3], tilt = 0.12f * sinf(t * 1.3f);
  put3(p, I[i_headX], I[i_headY] + (0.3f + sinf(t * 2) * 0.012f) * size, I[i_headZ]); put3(x, cosf(tilt), sinf(tilt), 0);
  ring(p, 0.17f * size, 0.05f * size, GOLD, 0, 0.45f, 40, x, Z, 0); ring(p, 0.17f * size, 0.013f * size, GOLD2, 0, 1, 40, x, Z, 0.8f);
}
static void orbs(void) {
  F t = I[i_now], size = I[i_size]; int m, j;
  for (m = 0; m < 5; m++) {
    const F *c = tone(m / 5.0f + t * 0.05f);
    for (j = 0; j < 12; j++) { F a = t * 1.5f - j * 0.07f + m * TAU / 5; put3(S.work[j], S.home[0] + cosf(a) * 0.72f * size, S.home[1] + (-0.18f + sinf(a * 2 + m) * 0.12f) * size, S.home[2] + sinf(a) * 0.72f * size); }
    tail(S.work, 12, 0.022f * size, 0, c, 0.7f, 0, 0); glow(S.work[0], 0.065f * size, c, 0.6f, 0, 12); glow(S.work[0], 0.024f * size, WHITE, 1, 0.5f, 8);
  }
}
static void spoke(int k, const F *p, F a, F r) { put3(S.work[k], p[0] + cosf(a) * r * I[i_size], p[1], p[2] + sinf(a) * r * I[i_size]); }
static void circle(void) {
  F t = I[i_now], size = I[i_size], p[3], spin = t * 0.5f, hue = t * 0.15f; int m, j;
  put3(p, I[i_headX], I[i_headY] - 0.62f * size, I[i_headZ]);
  ring(p, 0.75f * size, 0.05f * size, 0, hue, 0.4f, 64, X, Z, 0); ring(p, 0.75f * size, 0.009f * size, 0, hue, 1, 64, X, Z, 0.8f); ring(p, 0.64f * size, 0.006f * size, 0, hue, 0.9f, 64, X, Z, 0.8f); ring(p, 0.26f * size, 0.008f * size, 0, hue, 0.9f, 40, X, Z, 0.8f);
  for (m = 0; m < 2; m++) for (j = 0; j < 3; j++) { F a = spin + m * PI / 3 + j * TAU / 3; spoke(0, p, a, 0.64f); spoke(1, p, a + TAU / 3, 0.64f); tail(S.work, 2, 0.011f * size, 0.011f * size, tone(hue + j / 3.0f), 0.85f, 0.85f, 0.3f); }
  for (j = 0; j < 24; j++) { F a = -spin * 1.6f + j * TAU / 24; spoke(0, p, a, 0.665f); spoke(1, p, a, j % 3 ? 0.7f : 0.73f); tail(S.work, 2, 0.01f * size, 0.01f * size, tone(hue + j / 24.0f), 0.9f, 0.9f, 0.6f); }
}
static void aurora(void) {
  enum { N = 44 }; F t = I[i_now], c[3]; int m, j;
  for (m = 0; m < 3; m++) {
    int base = S.nv; if (!room(N * 3)) return;
    for (j = 0; j < N; j++) {
      F k = j / (N - 1.0f), a = k * 2.6f + m * 2.1f + t * 0.012f, r = 26 + m * 4 + sinf(j * 0.35f + t * 0.4f + m) * 3, h = 8 + sinf(k * 19 + t * 0.9f + m) * 2.6f, e = low(1, low(k * 5, (1 - k) * 5));
      F x = S.home[0] + cosf(a) * r, y = S.home[1] + 11 + m * 1.5f + sinf(j * 0.22f + t * 0.3f) * 1.6f, z = S.home[2] + sinf(a) * r;
      mix(c, GREEN, TEAL, 0.5f + 0.5f * sinf(k * 7 + t * 0.5f + m));
      vert(x, y, z, c, 0); vert(x, y + h * 0.2f, z, c, e * e * (3 - 2 * e) * (0.36f + 0.16f * sinf(k * 31 + t * 1.7f))); vert(x, y + h, z, VIOLET, 0);
    }
    strip(base, N);
  }
}
static void galaxy(void) {
  F t = I[i_now], mid[3], p[3], c[3]; int n = many(150), j; if (n > 320) n = 320;
  put3(mid, S.home[0], S.home[1] + 9.5f, S.home[2]); glow(mid, 2.4f, tone(0.1f), 0.5f, 0, 20); glow(mid, 0.8f, WHITE, 0.8f, 0, 20);
  for (j = 0; j < n; j++) {
    F k = (j + 0.5f) / n, r = 0.8f + k * 7.5f, a = (j % 3) * TAU / 3 + r * 0.62f - t * 0.35f / (0.6f + k) + noise(j, 1) * 0.28f;
    put3(p, mid[0] + cosf(a) * r, mid[1] + noise(j, 2) * 0.4f + sinf(a) * r * 0.22f, mid[2] + sinf(a) * r); mix(c, tone(k * 0.8f), WHITE, 0.35f);
    glow(p, 0.07f + 0.09f * pos(noise(j, 3)), c, 0.75f + 0.25f * sinf(t * 3 + j), 0.05f, 4);
  }
}
static void sky(void) {
  F t = I[i_now], p[3], v[3], a = rnd(0, TAU), r;
  if (I[i_fxFireworks] && t >= S.rocketAt) { S.rocketAt = t + rnd(0.5f, 1.5f) / amount(); r = rnd(14, 24); put3(p, S.home[0] + cosf(a) * r, S.home[1], S.home[2] + sinf(a) * r); put3(v, rnd(-1, 1), rnd(9.5f, 12), rnd(-1, 1)); add(rocket, p, v, 1, rnd(1.1f, 1.4f), 0.1f, rnd(0, 1)); }
  if (I[i_fxMeteors] && t >= S.meteorAt) { S.meteorAt = t + rnd(0.35f, 1.4f) / amount(); r = rnd(10, 30); put3(p, S.home[0] + cosf(a) * r, S.home[1] + rnd(13, 22), S.home[2] + sinf(a) * r); a = rnd(0, TAU); put3(v, cosf(a) * 17, -rnd(3, 7), sinf(a) * 17); add(meteor, p, v, 1, rnd(0.6f, 1.1f), 0.09f, 0); }
}
static void hoops(const F *v) {
  static const F still[3] = { 0, 0, 0 }; F speed = len(v), f[3], x[3], p[3], flat; Bit *b;
  if (speed < 3.2f * I[i_size] || I[i_now] < S.hoopAt) return;
  S.hoopAt = I[i_now] + 0.13f; EACH f[i] = v[i] / speed;
  flat = sqrtf(f[0] * f[0] + f[2] * f[2]); if (flat > 0.05f) put3(x, f[2] / flat, 0, -f[0] / flat); else copy(x, X);
  plus(p, &I[i_headX], f, 1.6f * I[i_size]); b = add(hoop, p, still, 0, 0.9f, 0.7f * I[i_size], I[i_now] / 1.5f);
  if (b) { copy(b->x, x); put3(b->y, f[1] * x[2] - f[2] * x[1], f[2] * x[0] - f[0] * x[2], f[0] * x[1] - f[1] * x[0]); }
}

/* ---- checker gun ---- */
/* One strand from the hand to the dot. curl goes from a straight line to a full spiral. It starts where the hand points and bends over to the one it holds on to. */
static void strand(const F *a, const F *d, const F *x, const F *y, F far, F curl, F turn, F hue, F wide, F bright) {
  F t = I[i_now], size = I[i_size], turns = low(11, 2.5f + far / size * 1.1f); const F *bend = &I[i_bendX]; int n = curl > 0.01f ? LINE : 24 + (int) low(24, len(bend) * 12 / size), j;
  for (j = 0; j < n; j++) {
    F q = (F) j / (n - 1), away = q * (0.3f + 0.7f * q) * far, on = low(1, high(0, curl * 1.7f - q * 0.7f)), ends = low(1, low(q * 7, (1 - q) * 7));
    F r = (0.028f * size + 0.014f * away) * on * ends * (1 + 0.18f * sinf(q * 19 - t * 7)), g = turn + q * turns * TAU - t * 8, c = cosf(g) * r, s = sinf(g) * r, u = away / far;
    u *= 1 - u; EACH S.work[j][i] = a[i] + d[i] * away + x[i] * c + y[i] * s + bend[i] * u;
    /* Gets wider with the distance so the far end does not turn into a hair. */
    S.wide[j] = (0.0035f * size + 0.0016f * away) * wide; S.alpha[j] = bright * low(1, 0.25f + q * 6);
    copy(S.paint[j], ramp(${RAMP.gun}, hue + q * 0.8f - t * 0.45f));
  }
  ribbon(S.work, n, 0);
  for (j = 0; j < n; j++) { S.wide[j] *= 0.3f; mix(S.paint[j], S.paint[j], WHITE, 0.75f); }
  ribbon(S.work, n, 0.6f);
}
static void gun_(void) {
  F t = I[i_now], size = I[i_size], curl = I[i_spin], d[3], x[3], y[3], p[3], c[3], far, flat, big, near_; const F *a = &I[i_gunX], *b = &I[i_aimX]; int j;
  for (j = 0; j < 3; j++) d[j] = b[j] - a[j];
  far = len(d); if (far < 0.01f * size) return;
  for (j = 0; j < 3; j++) d[j] /= far;
  flat = sqrtf(d[0] * d[0] + d[2] * d[2]); if (flat > 0.05f) put3(x, d[2] / flat, 0, -d[0] / flat); else copy(x, X);
  put3(y, d[1] * x[2] - d[2] * x[1], d[2] * x[0] - d[0] * x[2], d[0] * x[1] - d[1] * x[0]);
  if (I[i_found]) {
    /* The player you point at lights up in their own color. */
    F m = I[i_markSize], beat = 1 + 0.05f * sinf(t * 6);
    mix(c, &I[i_markR], WHITE, 0.25f); copy(p, &I[i_markX]);
    glow(p, 0.62f * m, c, 0.28f, 0, 24); ring(p, 0.46f * m * beat, 0.05f * m, c, 0, 0.5f, 48, S.r, S.u, 0); ring(p, 0.46f * m * beat, 0.012f * m, c, 0, 1, 48, S.r, S.u, 0.7f);
    for (j = 0; j < 3; j++) { F g = t * (2 + curl * 5) + j * TAU / 3; EACH S.work[0][i] = p[i] + (S.r[i] * cosf(g) + S.u[i] * sinf(g)) * 0.46f * m * beat; star(S.work[0], 0.075f * m, WHITE, 1, g); }
    /* Four corners close in on the one that it holds on to. */
    if (I[i_lock] > 0) {
      F k = 1 - I[i_lock], r = (0.5f + 0.75f * k * k) * m, turn = k * 1.5f, cut = 0.3f; int q;
      for (q = 0; q < 4; q++) {
        F sx = q & 1 ? 1 : -1, sy = q & 2 ? 1 : -1, w = sx * sy;
        for (j = 0; j < 3; j++) { F u = sx * r * (j == 0 ? 1 - cut : 1), v = sy * r * (j == 2 ? 1 - cut : 1), h = u * cosf(turn * w) - v * sinf(turn * w); v = u * sinf(turn * w) + v * cosf(turn * w); EACH S.work[j][i] = p[i] + S.r[i] * h + S.u[i] * v; }
        tail(S.work, 3, 0.034f * m, 0.034f * m, WHITE, 1 - 0.6f * k, 1 - 0.6f * k, 0.2f);
      }
    }
  }
  strand(a, d, x, y, far, curl, 0, 0, 2.6f, 0.75f);
  if (curl > 0.01f) { strand(a, d, x, y, far, curl, PI, 0.5f, 2.6f * curl, 0.75f * curl); strand(a, d, x, y, far, 0, 0, 0.25f, 1.1f, 0.45f * curl); }
  /* The dot sits a bit in front of the wall so the wall does not cut it. */
  for (j = 0; j < 3; j++) y[j] = S.eye[j] - b[j];
  near_ = len(y); big = 0.012f * size + 0.007f * near_;
  plus(p, b, y, near_ > 0.01f ? low(big * 1.5f, near_ * 0.4f) / near_ : 0);
  copy(c, ramp(${RAMP.gun}, 0.8f - t * 0.45f));
  glow(p, big * (2.6f + curl), c, 0.55f, 0, 16); glow(p, big, WHITE, 1, 0.85f, 14); ring(p, big * 1.35f, big * 0.3f, c, 0, 1, 24, S.r, S.u, 0.4f);
  if (curl > 0.01f) {
    for (j = 0; j < 2; j++) { F k = frac(t * 1.6f + j * 0.5f); ring(p, big * (1.5f + k * 5), big * 0.35f * (1 - k), 0, t * 0.3f + j * 0.5f, (1 - k) * curl, 32, S.r, S.u, 0); }
    for (j = 0; j < 4; j++) { F g = -t * 6 + j * TAU / 4; EACH S.work[0][i] = p[i] + (S.r[i] * cosf(g) + S.u[i] * sinf(g)) * big * 3.2f * curl; star(S.work[0], big * 0.9f * curl, ramp(${RAMP.gun}, j * 0.25f), 1, g); }
  }
}

/* ---- one frame ---- */
static void forget(void) { S.nbits = S.nbugs = S.hasPet = S.started = 0; S.hands[0].n = S.hands[1].n = S.hands[0].known = S.hands[1].known = S.hands[0].touch = S.hands[1].touch = 0; S.hands[0].fast = S.hands[1].fast = 0; S.hands[0].hitAt = S.hands[1].hitAt = S.rocketAt = S.meteorAt = S.hoopAt = 0; }
void frame(void) {
  const F *head = &I[i_headX]; F size = I[i_size], moved[3]; int j;
  if (!S.seed) S.seed = 88172645u;
  /* Going through a map or getting moved by the game would draw one long line through everything. */
  if (I[i_restart] || (S.started && gap(head, S.was) > 4 * size)) forget();
  if (!S.started) { copy(S.home, head); copy(S.was, head); S.started = 1; }
  put3(moved, 0, 0, 0); if (I[i_dt] > 0) { EACH moved[i] = (head[i] - S.was[i]) / I[i_dt]; }
  copy(S.was, head); mix(S.home, S.home, head, low(1, I[i_dt] * 2.5f)); if (gap(S.home, head) > 7 * size) copy(S.home, head);
  /* The checker line always gets its share. */
  S.cap = I[i_gun] ? VERTS - 3400 : VERTS;
  S.nv = S.ni = 0; copy(S.eye, head); copy(S.r, &I[i_rightX]); copy(S.u, &I[i_upX]);
  if (I[i_pressed]) { int n = many(14); F v[3]; for (j = 0; j < n; j++) { ball(v); add(j % 3 ? spark : confetti, &I[i_pressX], v, rnd(0.15f, 0.5f) * size, rnd(0.3f, 0.7f), rnd(0.006f, 0.014f) * size, rnd(0, 1)); } }
  if (I[i_fxAurora]) aurora();
  if (I[i_fxGalaxy]) galaxy();
  sky();
  if (I[i_fxCircle]) circle();
  if (I[i_fxHalo]) halo();
  if (I[i_fxOrbs]) orbs();
  if (I[i_fxDragon]) dragon();
  around();
  butterflies();
  hands();
  if (I[i_fxHoops]) hoops(moved);
  move();
  if (I[i_fxPet]) friend_(); else S.hasPet = 0;
  S.cap = VERTS;
  if (I[i_gun]) gun_();
  /* Old corners behind the new ones turn into empty triangles. */
  for (j = S.ni; j < S.before; j++) T[j] = 0;
  O[out_verts] = S.nv; O[out_corners] = S.ni; O[out_touched] = S.ni > S.before ? S.ni : S.before; O[out_loose] = S.nbits; O[out_trail] = S.hands[0].n;
  S.before = S.ni;
}
`;
