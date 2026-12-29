#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
typedef struct { float x, y, z; } V;
static V v(float x, float y, float z) { V r = { x, y, z }; return r; }
static V add(V a, V b) { return v(a.x + b.x, a.y + b.y, a.z + b.z); }
static V mul(V a, float s) { return v(a.x * s, a.y * s, a.z * s); }
static float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static float cl(float x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
static float st(float a, float b, float x) { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); }
static V mix(V a, V b, float t) { return add(mul(a, 1 - t), mul(b, t)); }
static unsigned h3(int x, int y, int z) { unsigned h = x * 374761393u + y * 668265263u + z * 2147483647u; h = (h ^ (h >> 13)) * 1274126177u; h ^= h >> 16; h *= 2246822519u; return h ^ (h >> 13); }
static float hf(int x, int y, int z) { return h3(x, y, z) / 4294967295.f; }
static float noise(V p) {
  int X = floorf(p.x), Y = floorf(p.y), Z = floorf(p.z); float x = p.x - X, y = p.y - Y, z = p.z - Z;
  x = x * x * x * (x * (x * 6 - 15) + 10); y = y * y * y * (y * (y * 6 - 15) + 10); z = z * z * z * (z * (z * 6 - 15) + 10);
#define L(a, b, t) ((a) + ((b) - (a)) * (t))
  return L(L(L(hf(X, Y, Z), hf(X + 1, Y, Z), x), L(hf(X, Y + 1, Z), hf(X + 1, Y + 1, Z), x), y), L(L(hf(X, Y, Z + 1), hf(X + 1, Y, Z + 1), x), L(hf(X, Y + 1, Z + 1), hf(X + 1, Y + 1, Z + 1), x), y), z);
}
static float fbm(V p, int n) { float a = .5f, s = 0, w = 0; for (int i = 0; i < n; i++) { s += a * noise(p); w += a; a *= .5f; p = add(v(p.y * 2.03f, p.z * 2.03f, p.x * 2.03f), v(7.1f, 3.7f, 5.3f)); } return s / w; }
static const float TAU = 6.2831853f;
/* Everything moves on circles so the last frame runs into the first one. */
static V loop(float t, float r, float o) { r *= .6f; return v(r * cosf(TAU * t + o), r * sinf(TAU * t + o), r * .6f * sinf(TAU * t + o + 1.3f)); }
typedef struct { float r, g, b, w, o; } S;
static S *cache[3]; static _Thread_local int px;
static V stars(V d, float scale, float much, float t, float big) { if (scale < 200) return v(0,0,0);
  int id = scale < 100 ? 0 : scale < 200 ? 1 : 2; S *s = &cache[id][px];
  if (s->w < 0) {
    V p = mul(d, scale); int X = floorf(p.x), Y = floorf(p.y), Z = floorf(p.z); float best = 0; memset(s, 0, sizeof *s);
    for (int i = -1; i < 2; i++) for (int j = -1; j < 2; j++) for (int k = -1; k < 2; k++) {
      int a = X + i, b = Y + j, e = Z + k; if (hf(a, b, e) > much) continue;
      V q = v(a + hf(a, b, e + 99), b + hf(a + 99, b, e), e + hf(a, b + 99, e)); float l = sqrtf(dot(q, q)); if (fabsf(l - scale) > .5f) continue;
      V u = mul(q, 1 / l), df = add(u, mul(d, -1)); float x = dot(df, df) * .5f; if (x > .0006f) continue;
      float m = hf(a + 5, b + 7, e), size = big * (.35f + m * m * m), g = expf(-x / (size * size)) * (.2f + 1.7f * m * m * m); V c = mul(mix(v(.65f, .78f, 1), v(1, .82f, .66f), hf(e, a, b)), g);
      s->r += c.x; s->g += c.y; s->b += c.z; if (g > best) { best = g; s->w = 1 + (int)(m * 4); s->o = hf(b, e, a); }
    } }
  if (s->r + s->g + s->b < .002f) return v(0, 0, 0);
  return mul(v(s->r, s->g, s->b), .72f + .28f * sinf(TAU * (t * s->w + s->o)));
}
static V nebula(V d, float t) {
  V p = mul(d, 1.7f), m = loop(t, .28f, 0); V w = v(fbm(add(p, m), 4), fbm(add(add(p, v(5, 2, 8)), loop(t, .28f, 2)), 4), fbm(add(p, v(9, 4, 1)), 4));
  V q = add(p, mul(add(w, v(-.5f, -.5f, -.5f)), 2.6f)); float a = fbm(add(q, loop(t, .12f, 1)), 6), b = fbm(add(mul(q, 1.3f), v(20, 3, 7)), 5), dust = st(.5f, .68f, fbm(add(mul(q, 1.6f), v(3, 30, 9)), 5));
  float g = st(.4f, .78f, a), k = st(.48f, .74f, b); V c = v(.012f, .006f, .035f);
  c = add(c, mul(v(.42f, .08f, .8f), g * .95f)); c = add(c, mul(v(1, .2f, .62f), k * g * 1.2f)); c = add(c, mul(v(.1f, .3f, .95f), st(.5f, .8f, w.x) * .4f)); c = add(c, mul(v(1, .75f, .9f), powf(g * k, 3) * .9f)); c = mul(c, 1 - .72f * dust);
  return add(c, mul(add(stars(d, 60, .06f, t, .0045f), stars(d, 130, .06f, t, .0022f)), 1 - .5f * dust));
}
static V aurora(V d, float t) {
  float up = d.y; V c = mix(v(.02f, .05f, .1f), v(.004f, .008f, .035f), st(-.05f, .7f, up)); c = add(c, mul(add(stars(d, 60, .09f, t, .0042f), stars(d, 130, .1f, t, .002f)), st(-.02f, .15f, up)));
  if (up > .02f) {
    V sum = v(0, 0, 0); for (int i = 0; i < 26; i++) {
      float hgt = 1 + i * .055f, s = hgt / (up + .12f); V g = v(d.x * s * .55f, 0, d.z * s * .55f); V m = loop(t, .16f, 0);
      float wob = fbm(add(mul(g, .8f), m), 3), n = fbm(add(v(g.x + wob * 2.4f, 11, g.z + wob * 2.4f), mul(m, .6f)), 3), line = 1 - fabsf(n - .5f) * 13; if (line <= 0) continue;
      float ray = .55f + .45f * noise(add(mul(g, 9), loop(t, .5f, 2))), f = i / 25.f; V col = f < .45f ? mix(v(.08f, 1, .5f), v(.05f, .8f, .8f), f / .45f) : mix(v(.05f, .8f, .8f), v(.75f, .15f, .95f), (f - .45f) / .55f);
      sum = add(sum, mul(col, line * line * ray * (1 - f * .75f) * .15f)); }
    c = add(c, mul(sum, st(.02f, .22f, up)));
  }
  float az = atan2f(d.x, d.z), ridge = .05f + .1f * fbm(v(cosf(az) * 3, 4, sinf(az) * 3), 5) + .03f * fbm(v(cosf(az) * 11, 9, sinf(az) * 11), 3) - .05f;
  float snow = st(ridge + .003f, ridge - .003f, up); return mix(c, mix(v(.01f, .02f, .035f), v(.02f, .06f, .07f), cl(1 + up * 2)), snow);
}
static V sunset(V d, float t) {
  V sun = v(0, .1f, .995f); float up = d.y, s = cl(dot(d, sun)); V c = mix(v(1, .48f, .24f), v(.62f, .2f, .5f), st(-.02f, .28f, up)); c = mix(c, v(.13f, .09f, .36f), st(.18f, .85f, up)); c = mix(c, v(.3f, .1f, .28f), st(.02f, -.5f, up));
  c = add(c, mul(v(1, .55f, .22f), powf(s, 9) * .5f)); float disc = st(.9972f, .9979f, dot(d, sun));
  float sc = 1 / (fabsf(up) + .16f); V p = v(d.x * sc * .9f, up < 0 ? 40 : 0, d.z * sc * .9f), m = loop(t, .2f, 0); V w = v(fbm(add(p, m), 4), 0, fbm(add(add(p, v(8, 3, 1)), m), 4)); V q = add(p, mul(w, 1.5f));
  float n = fbm(add(q, mul(m, .5f)), 6), n2 = fbm(add(add(q, v(d.x * -.16f, .1f, -.16f)), mul(m, .5f)), 5), dens = up < 0 ? st(.36f, .6f, n) : st(.47f, .7f, n), lit = cl(.5f + (n - n2) * 5);
  c = add(c, mul(v(1, .85f, .6f), disc * (1 - dens * .7f))); V cloud = mix(v(.42f, .17f, .42f), v(1, .62f, .5f), lit); cloud = add(cloud, mul(v(1, .5f, .2f), powf(s, 5) * .4f)); c = add(c, mul(stars(d, 60, .07f, t, .0036f), st(.35f, .8f, up) * .6f * (1 - dens))); return mix(c, cloud, dens * .88f);
}
static V meteors(V d, float t) {
  V n = v(.35f, .85f, .39f); n = mul(n, 1 / sqrtf(dot(n, n))); float b = dot(d, n), wob = fbm(add(mul(d, 2.2f), loop(t, .06f, 0)), 5), band = expf(-powf((b + (wob - .5f) * .28f) / .2f, 2)), core = expf(-(b * b) / .012f) * st(-.4f, 1, d.x), dust = st(.5f, .66f, fbm(add(mul(d, 4.5f), v(4, 9, 2)), 6)) * expf(-(b * b) / .02f);
  V c = mix(v(.004f, .008f, .03f), v(.01f, .02f, .06f), wob); c = add(c, mul(mix(v(.12f, .2f, .5f), v(.5f, .3f, .6f), wob), band * .8f)); c = add(c, mul(v(1, .75f, .5f), core * .6f)); c = mul(c, 1 - .75f * dust);
  c = add(c, add(stars(d, 60, .06f, t, .0044f), stars(d, 130, .08f, t, .0021f))); if (band > .1f) c = add(c, mul(stars(d, 210, .3f, t, .0013f), band * (1 - .6f * dust)));
  for (int i = 0; i < 0; i++) {
    float go = hf(i, 1, 1), life = .06f + .05f * hf(i, 2, 1), k = t - go; k -= floorf(k); if (k > life) continue; k /= life;
    float az = TAU * hf(i, 3, 1), el = .25f + .85f * hf(i, 4, 1); V a = v(cosf(el) * sinf(az), sinf(el), cosf(el) * cosf(az)), r = v(-cosf(az) * .8f, -.55f, sinf(az) * .8f); r = add(r, mul(a, -dot(r, a))); r = mul(r, 1 / sqrtf(dot(r, r)));
    V side = v(a.y * r.z - a.z * r.y, a.z * r.x - a.x * r.z, a.x * r.y - a.y * r.x); float o = dot(d, side), along = atan2f(dot(d, r), dot(d, a)), head = k * .75f, tail = head - along; if (fabsf(o) > .02f || tail < -.01f || tail > .4f) continue;
    float fade = sinf(3.14159f * k), g = tail < 0 ? expf(-(tail * tail) / 5e-6f) : expf(-tail * 13); c = add(c, mul(mix(v(1, 1, 1), v(.4f, .7f, 1), cl(tail * 6)), fade * g * (expf(-(o * o) / 3.2e-6f) * 1.6f + .22f * expf(-(o * o) / 5e-5f)))); }
  return c;
}
int main(int n, char **a) {
  int kind = atoi(a[1]), W = atoi(a[2]), H = W / 2, F = atoi(a[3]), from = n > 4 ? atoi(a[4]) : 0, to = n > 5 ? atoi(a[5]) : F; unsigned char *o = malloc(W * H * 3); V (*f[])(V, float) = { nebula, aurora, sunset, meteors };
  for (int k = 0; k < 3; k++) { cache[k] = malloc(sizeof(S) * W * H); for (int i = 0; i < W * H; i++) cache[k][i].w = -1; }
  for (int i = from; i < to; i++) {
#pragma omp parallel for schedule(dynamic, 8)
    for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) {
      px = y * W + x; float az = TAU * ((x + .5f) / W - .5f), el = 3.14159265f * (.5f - (y + .5f) / H); V d = v(cosf(el) * sinf(az), sinf(el), cosf(el) * cosf(az)), c = f[kind](d, (float)i / F); float dit = (hf(x, y, i & 7) - .5f) * 1.4f, q[3] = { c.x, c.y, c.z };
      for (int k = 0; k < 3; k++) { float e = kind == 2 ? q[k] / (1 + .12f * q[k] * q[k]) : 1 - expf(-1.45f * q[k]); e = kind == 2 ? e : powf(cl(e), .78f); o[(y * W + x) * 3 + k] = (unsigned char)(cl(e) * 254 + .5f + dit * (e > .004f)); } }
    fwrite(o, 1, W * H * 3, stdout); }
}
