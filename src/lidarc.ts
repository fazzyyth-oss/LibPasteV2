/** Dots in one piece of the cloud and in the part that moves all the time. Four corners each and that is a size that the arrays of the game have on their own. */
export const CHUNK = 1536, MOVING = 768;
export const MAX_DOTS = CHUNK * 26;
/** Colors from near to far. */
export const SHADES = 64;
/** Balls that other players are made of. */
export const MAX_BALLS = 200;
/** Every number that goes into the C code. The names are the same on both sides. */
export const INPUT = [
  "now", "size", "headX", "headY", "headZ", "rightX", "rightY", "rightZ", "upX", "upY", "upZ", "frontX", "frontY", "frontZ",
  /** How many dots there can be and how big one is. */
  "cap", "dot", "far", "kind", "span", "balls",
  /** Rays in this frame. The first ones go everywhere and the second ones where you look and the third ones to other players. */
  "around", "view", "people",
  /** One scan from the top to the bottom goes from one dot to another one. */
  "from", "to", "of",
  "leftX", "leftY", "leftZ", "leftDX", "leftDY", "leftDZ", "left", "rightHX", "rightHY", "rightHZ", "rightDX", "rightDY", "rightDZ", "right", "spread",
  "lineR", "lineG", "lineB",
] as const;
export const OUTPUT = ["head", "count", "hits", "broken", "tries"] as const;

/**
 * Asks the game where a lot of lines end and remembers a dot for each of them. All of it in C because there are thousands.
 * A dot always looks at you. Only one or two pieces get turned per frame so the rest costs nothing.
 */
export const SOURCE = `
typedef float F;
extern F sinf(F); extern F cosf(F); extern F sqrtf(F); extern F asinf(F); extern F floorf(F);
extern void *il2cpp_runtime_invoke (void *, void *, void **, void **);
extern F I[]; extern int O[]; extern F D[]; extern F V[]; extern F C[]; extern F RAMP[]; extern F B[]; extern void *METHOD[]; extern int WHERE[];
enum { ${INPUT.map(i => `i_${i}`).join(", ")} };
enum { ${OUTPUT.map(o => `out_${o}`).join(", ")} };
enum { CHUNK = ${CHUNK}, MAX = ${MAX_DOTS}, LIVE = 500, LINES = 96, FIST = 48 };
#define TAU 6.2831853f
#define ROW 0.0279253f
#define EACH int i; for (i = 0; i < 3; i++)
/* x y z size and then a color or how far and how high and how bright and in the end when it was born */
#define DOT 8
static unsigned aU, aV, vU, vV, sU, sV, seed;
static int head, count, soon, lines;
static F line[LINES * 6], fists[6], hit[16], from[3], dir[3], far_; static int mask, ignore, fisted; static void *args[6];

static F rnd(void) { seed = seed * 1664525u + 1013904223u; return (int) (seed >> 8) * (1.0f / 16777216); }
/* The next spot of an even pattern that never repeats. */
static F even(unsigned *at, unsigned step) { *at += step; return (int) (*at >> 8) * (1.0f / 16777216); }
static F dot(const F *a, const F *b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }

static int cast(void) {
  void *wrong = 0, *r;
  r = il2cpp_runtime_invoke(METHOD[0], 0, args, &wrong);
  O[out_tries]++;
  if (wrong) { O[out_broken] = 1; return 0; }
  return r && *((unsigned char *) r + 16);
}
static void put(F *d, const F *p, F size, const F *c, F light) {
  { EACH d[i] = p[i]; } d[3] = size; { EACH d[4 + i] = c[i] * light; } d[7] = I[i_now];
}
/* line is 1 when the way there should be seen and only is the player that it has to hit. */
static void shoot(const F *at, const F *way, int line_, int only) {
  F l = sqrtf(dot(way, way)), end, b, q, p[3], n[3], t, r, light; int got, j, who = -1; const F *ball;
  if (O[out_broken] || l < 0.0001f) return;
  { EACH { from[i] = at[i]; dir[i] = way[i] / l; } }
  far_ = I[i_far];
  got = cast(); end = got ? *(F *) ((char *) hit + WHERE[2]) : far_;
  for (j = 0, ball = B; j < (int) I[i_balls]; j++, ball += 8) {
    F to[3]; EACH to[i] = ball[i] - at[i];
    b = dot(to, dir); if (b <= 0 || b - ball[3] > end) continue;
    q = dot(to, to) - b * b; r = ball[3] * ball[3] - q; if (r < 0) continue;
    t = b - sqrtf(r); if (t > 0.05f && t < end) { end = t; who = j; }
  }
  /* Looking for a player and finding a wall must not tell where the player is. */
  if (only && who < 0) return;
  if (who >= 0) {
    ball = B + who * 8; { EACH p[i] = at[i] + dir[i] * (end - 0.01f); }
    put(D + (MAX + soon) * DOT, p, I[i_dot] * 1.1f, ball + 4, 0.8f + 0.2f * rnd());
    soon = (soon + 1) % LIVE;
  } else if (got) {
    F *point = (F *) ((char *) hit + WHERE[0]), *side = (F *) ((char *) hit + WHERE[1]), c[3]; int cap = (int) I[i_cap];
    { EACH { p[i] = point[i]; n[i] = side[i]; } }
    /* Far away ones are bigger so they do not flicker. A dot sits on the wall like a little ball. */
    r = I[i_dot] + end * 0.0013f;
    { EACH p[i] += n[i] * r; }
    b = dot(n, dir); light = (0.62f + 0.38f * (b < 0 ? -b : b)) * (0.85f + 0.15f * rnd());
    c[0] = end / I[i_size]; c[1] = (p[1] - I[i_headY]) / I[i_size]; c[2] = light;
    if (head >= cap) head = 0;
    put(D + head * DOT, p, r, c, 1);
    head = (head + 1) % cap; if (count < cap) count++;
    O[out_hits]++;
  } else return;
  if (line_ && lines < LINES) { F *w = line + lines++ * 6; EACH { w[i] = at[i]; w[3 + i] = p[i]; } }
}
static void ahead(F *d, const F *f, const F *r, const F *u, F a, F b, F wide) { F k = sqrtf(a) * wide, c = cosf(b * TAU) * k, s = sinf(b * TAU) * k; EACH d[i] = f[i] + r[i] * c + u[i] * s; }
/* Two directions that stand on another one. */
static void frame_(const F *f, F *r, F *u) {
  F flat = sqrtf(f[0] * f[0] + f[2] * f[2]);
  if (flat > 0.05f) { r[0] = f[2] / flat; r[1] = 0; r[2] = -f[0] / flat; } else { r[0] = 1; r[1] = r[2] = 0; }
  u[0] = f[1] * r[2] - f[2] * r[1]; u[1] = f[2] * r[0] - f[0] * r[2]; u[2] = f[0] * r[1] - f[1] * r[0];
}
/* Moves a direction onto the closest line around you. Lines show the shape of things a lot better than dots that are everywhere. */
static void snap(F *d) {
  F l = sqrtf(dot(d, d)), y = d[1] / l, flat, up, k; if (y > 0.98f || y < -0.98f) return;
  up = (floorf(asinf(y) / ROW) + 0.5f + (rnd() - 0.5f) * 0.1f) * ROW; flat = sqrtf(d[0] * d[0] + d[2] * d[2]); k = cosf(up) / flat; d[0] *= k; d[1] = sinf(up); d[2] *= k;
}
static void ball(F *d, F y, F turn) { F f = sqrtf(1 - y * y); d[0] = f * cosf(turn); d[1] = y; d[2] = f * sinf(turn); }

void setup(void) {
  mask = WHERE[3]; ignore = 1; if (!seed) seed = 88172645u;
  args[0] = from; args[1] = dir; args[2] = hit; args[3] = &far_; args[4] = &mask; args[5] = &ignore;
}
void clear(void) { int i; for (i = 0; i < (MAX + LIVE) * DOT; i++) D[i] = 0; head = count = soon = lines = 0; }
void scan(void) {
  const F *eye = &I[i_headX]; F d[3], r[3], u[3], a, b; int j, n, side;
  O[out_hits] = O[out_tries] = 0; lines = 0; mask = WHERE[3];
  for (j = 0; j < (int) I[i_around]; j++) { a = even(&aU, 3242174889u); b = even(&aV, 2447445414u); ball(d, a * 2 - 1, b * TAU); snap(d); shoot(eye, d, 0, 0); }
  for (j = 0; j < (int) I[i_view]; j++) { a = even(&vU, 3242174889u); b = even(&vV, 2447445414u); ahead(d, &I[i_frontX], &I[i_rightX], &I[i_upX], a, b, 1.35f); snap(d); shoot(eye, d, 0, 0); }
  for (j = (int) I[i_from]; j < (int) I[i_to]; j++) { ball(d, 1 - 2 * (j + 0.5f) / I[i_of], (F) (j % 100000) * 2.3999632f); snap(d); shoot(eye, d, 0, 0); }
  if (I[i_balls] > 0) for (j = 0; j < (int) I[i_people]; j++) {
    const F *w = B + (int) (rnd() * 0.9999f * I[i_balls]) * 8; { EACH d[i] = w[i] + (rnd() * 2 - 1) * w[3] * 0.8f - eye[i]; }
    /* Only the ones in front of you. */
    if (dot(d, &I[i_frontX]) > 0.45f * sqrtf(dot(d, d))) shoot(eye, d, 0, 1);
  }
  for (side = 0; side < 2; side++) {
    const F *at = side ? &I[i_rightHX] : &I[i_leftX], *way = at + 3; n = (int) at[6]; { EACH fists[side * 3 + i] = at[i]; }
    if (n <= 0) continue;
    frame_(way, r, u);
    for (j = 0; j < n; j++) { a = even(&sU, 3242174889u); b = even(&sV, 2447445414u); ahead(d, way, r, u, a, b, I[i_spread]); shoot(at, d, 1, 0); }
  }
  O[out_head] = head; O[out_count] = count;
}

static F *v, *c;
static void corner(F x, F y, F z, const F *k, F a) { v[0] = x; v[1] = y; v[2] = z; v += 3; c[0] = k[0]; c[1] = k[1]; c[2] = k[2]; c[3] = a; c += 4; }
static void none(int n) { int i; for (i = 0; i < n * 12; i++) v[i] = 0; for (i = 0; i < n * 16; i++) c[i] = 0; v += n * 12; c += n * 16; }
/* One dot that looks at you. */
static void face(const F *p, F r, const F *k, F a) {
  const F *eye = &I[i_headX]; F e[3], x[3], y[3], far, flat; EACH e[i] = eye[i] - p[i];
  far = sqrtf(dot(e, e)); if (far < 0.02f) { none(1); return; }
  for (i = 0; i < 3; i++) e[i] /= far;
  flat = sqrtf(e[0] * e[0] + e[2] * e[2]); if (flat > 0.02f) { x[0] = e[2] / flat; x[1] = 0; x[2] = -e[0] / flat; } else { x[0] = 1; x[1] = x[2] = 0; }
  y[0] = e[1] * x[2] - e[2] * x[1]; y[1] = e[2] * x[0] - e[0] * x[2]; y[2] = e[0] * x[1] - e[1] * x[0];
  { F low = far * 0.0014f, m[3]; if (r < low) r = low; if (r > far * 0.03f) r = far * 0.03f; for (i = 0; i < 3; i++) { x[i] *= r; y[i] *= r; m[i] = p[i] + e[i] * far * 0.002f; }
    corner(m[0] - x[0] - y[0], m[1] - x[1] - y[1], m[2] - x[2] - y[2], k, a); corner(m[0] + x[0] - y[0], m[1] + x[1] - y[1], m[2] + x[2] - y[2], k, a);
    corner(m[0] + x[0] + y[0], m[1] + x[1] + y[1], m[2] + x[2] + y[2], k, a); corner(m[0] - x[0] + y[0], m[1] - x[1] + y[1], m[2] - x[2] + y[2], k, a); }
}
/* Turns one piece of the cloud to you and gives back how many dots are in it. */
int draw(int piece) {
  int i, j, n = 0, cap = (int) I[i_cap]; v = V; c = C;
  for (i = piece * CHUNK; i < (piece + 1) * CHUNK; i++) {
    const F *d = D + i * DOT, *s; F age, t, k[3], a = 1, r = d[3]; int old, m;
    if (i >= cap || r <= 0) { none(1); continue; }
    old = (head - 1 - i + cap) % cap; if (old > cap * 0.8f) a = (cap - old) / (cap * 0.2f);
    t = I[i_kind] < 0.5f ? d[4] / (d[4] + I[i_span]) : 0.5f + d[5] / I[i_span];
    m = (int) (t * ${SHADES}); if (m < 0) m = 0; if (m > ${SHADES - 1}) m = ${SHADES - 1}; s = RAMP + m * 3;
    for (j = 0; j < 3; j++) k[j] = s[j] * d[6];
    age = (I[i_now] - d[7]) / 0.4f; if (age < 1) { F w = 1 - age; r *= 1 + 0.9f * w; for (j = 0; j < 3; j++) k[j] += (1 - k[j]) * w * 0.85f; }
    face(d, r, k, a); n++;
  }
  return n;
}
/* Everything that moves. Other players and the way of the rays and your own hands. */
int live(void) {
  int i, j, n = 0; const F *eye = &I[i_headX], *k = &I[i_lineR]; F size = I[i_size]; v = V; c = C;
  for (i = 0; i < LIVE; i++) { const F *d = D + (MAX + i) * DOT; F t = (I[i_now] - d[7]) / 0.5f; if (d[3] > 0 && t >= 0 && t < 1) { face(d, d[3], d + 4, 1 - t * t); n++; } else none(1); }
  for (i = 0; i < lines; i++) {
    /* A thin line whose flat side looks at you. */
    const F *a = line + i * 6, *b = a + 3; F w[3], e[3], x[3], l, r0 = 0.0009f * size, r1; for (j = 0; j < 3; j++) { w[j] = b[j] - a[j]; e[j] = eye[j] - (a[j] + b[j]) * 0.5f; }
    x[0] = w[1] * e[2] - w[2] * e[1]; x[1] = w[2] * e[0] - w[0] * e[2]; x[2] = w[0] * e[1] - w[1] * e[0]; l = sqrtf(dot(x, x)); if (l < 0.0001f) { none(1); continue; }
    for (j = 0; j < 3; j++) x[j] /= l; r1 = r0 + sqrtf(dot(w, w)) * 0.0012f;
    corner(a[0] - x[0] * r0, a[1] - x[1] * r0, a[2] - x[2] * r0, k, 0.5f); corner(a[0] + x[0] * r0, a[1] + x[1] * r0, a[2] + x[2] * r0, k, 0.5f);
    corner(b[0] + x[0] * r1, b[1] + x[1] * r1, b[2] + x[2] * r1, k, 0.06f); corner(b[0] - x[0] * r1, b[1] - x[1] * r1, b[2] - x[2] * r1, k, 0.06f); n++;
  }
  none(LINES - lines);
  for (i = 0; i < 2; i++) for (j = 0; j < FIST; j++) { F d[3], p[3]; int m; ball(d, 1 - 2 * (j + 0.5f) / FIST, j * 2.3999632f); for (m = 0; m < 3; m++) p[m] = fists[i * 3 + m] + d[m] * 0.055f * size; face(p, 0.0032f * size, k, 0.95f); n++; }
  none(${MOVING} - LIVE - LINES - FIST * 2);
  return n;
}
`;
