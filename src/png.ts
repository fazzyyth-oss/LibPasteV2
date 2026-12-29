/** Opens the small PNG files that come with the script. Only gets used when the game cannot do that on its own. */
export interface Picture { w: number; h: number; /** Four numbers per dot and the lowest row goes first like Unity wants it. */ rgba: Uint8Array }

const CODES = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
export function fromBase64(text: string): Uint8Array {
  const at = new Uint8Array(128);
  for (let i = 0; i < 64; i++) at[CODES.charCodeAt(i)] = i;
  let n = text.length;
  while (n && text[n - 1] === "=") n--;
  const out = new Uint8Array((n * 3) >> 2);
  for (let i = 0, o = 0; i < n; i += 4) {
    const v = (at[text.charCodeAt(i)] << 18) | (at[text.charCodeAt(i + 1)] << 12) | ((i + 2 < n ? at[text.charCodeAt(i + 2)] : 0) << 6) | (i + 3 < n ? at[text.charCodeAt(i + 3)] : 0);
    out[o++] = v >> 16;
    if (o < out.length) out[o++] = v >> 8;
    if (o < out.length) out[o++] = v;
  }
  return out;
}

const u32 = (b: Uint8Array, i: number) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
const isPng = (b: Uint8Array) => b.length > 33 && u32(b, 0) === 0x89504e47;

/** Width and height of a PNG or a JPG without opening it. Null when it is something else. */
export function sizeOf(b: Uint8Array): { w: number; h: number } | null {
  if (isPng(b)) return { w: u32(b, 16), h: u32(b, 20) };
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  for (let i = 2; i + 9 < b.length;) {
    if (b[i] !== 0xff) return null;
    const kind = b[i + 1];
    if (kind === 0xff) { i++; continue; }
    if (kind >= 0xc0 && kind <= 0xcf && kind !== 0xc4 && kind !== 0xc8 && kind !== 0xcc) return { w: (b[i + 7] << 8) | b[i + 8], h: (b[i + 5] << 8) | b[i + 6] };
    i += kind === 0x01 || (kind >= 0xd0 && kind <= 0xd9) ? 2 : 2 + ((b[i + 2] << 8) | b[i + 3]);
  }
  return null;
}

interface Tree { count: Uint16Array; symbol: Uint16Array }
function tree(lengths: Uint8Array): Tree {
  const count = new Uint16Array(16), symbol = new Uint16Array(lengths.length), at = new Uint16Array(16);
  for (const l of lengths) count[l]++;
  count[0] = 0;
  for (let i = 1; i < 16; i++) at[i] = at[i - 1] + count[i - 1];
  lengths.forEach((l, i) => { if (l) symbol[at[l]++] = i; });
  return { count, symbol };
}

const BASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], MORE = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const FAR = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577], WIDE = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
const ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];

/** Unpacks zlib data into exactly this many bytes. */
export function inflate(from: Uint8Array, size: number): Uint8Array {
  const out = new Uint8Array(size);
  let at = 2, bit = 0, have = 0, o = 0;
  const bits = (n: number) => { if (at > from.length + 4) throw new Error("broken picture"); while (have < n) { bit |= (from[at++] ?? 0) << have; have += 8; } const v = bit & ((1 << n) - 1); bit >>>= n; have -= n; return v; };
  const next = (t: Tree) => {
    let code = 0, first = 0, index = 0;
    for (let l = 1; l < 16; l++) {
      code |= bits(1);
      const n = t.count[l];
      if (code - n < first) return t.symbol[index + code - first];
      index += n; first = (first + n) << 1; code <<= 1;
    }
    throw new Error("broken picture");
  };
  for (let last = 0; !last;) {
    last = bits(1);
    const kind = bits(2);
    if (kind === 0) {
      bit = have = 0;
      const n = from[at] | (from[at + 1] << 8);
      out.set(from.subarray(at + 4, at + 4 + n), o);
      at += 4 + n; o += n;
      continue;
    }
    if (kind === 3) throw new Error("broken picture");
    let letters: Tree, far: Tree;
    if (kind === 1) {
      const l = new Uint8Array(288).fill(8); l.fill(9, 144, 256); l.fill(7, 256, 280);
      letters = tree(l); far = tree(new Uint8Array(30).fill(5));
    } else {
      const a = bits(5) + 257, b = bits(5) + 1, c = bits(4) + 4, small = new Uint8Array(19), all = new Uint8Array(a + b);
      for (let i = 0; i < c; i++) small[ORDER[i]] = bits(3);
      const t = tree(small);
      for (let i = 0; i < a + b;) {
        const s = next(t);
        if (s < 16) { all[i++] = s; continue; }
        const value = s === 16 ? all[i - 1] : 0, n = s === 16 ? 3 + bits(2) : s === 17 ? 3 + bits(3) : 11 + bits(7);
        all.fill(value, i, i + n); i += n;
      }
      letters = tree(all.subarray(0, a)); far = tree(all.subarray(a));
    }
    for (;;) {
      const s = next(letters);
      if (s === 256) break;
      if (s < 256) { out[o++] = s; continue; }
      const n = BASE[s - 257] + bits(MORE[s - 257]), d = next(far), back = FAR[d] + bits(WIDE[d]);
      for (let i = 0; i < n; i++, o++) out[o] = out[o - back];
    }
    if (o > size) throw new Error("broken picture");
  }
  return out;
}

/** Knows the kind with a colour list that all of ours are and the two that Android makes. */
export function openPng(b: Uint8Array): Picture {
  const step = b[25] === 3 ? 1 : b[25] === 2 ? 3 : b[25] === 6 ? 4 : 0;
  if (!isPng(b) || b[24] !== 8 || !step || b[28] !== 0) throw new Error("not one of our pictures");
  const w = u32(b, 16), h = u32(b, 20), wide = w * step, parts: Uint8Array[] = [];
  let colors = new Uint8Array(0);
  for (let i = 8; i < b.length;) {
    const n = u32(b, i), kind = String.fromCharCode(b[i + 4], b[i + 5], b[i + 6], b[i + 7]), data = b.subarray(i + 8, i + 8 + n);
    if (kind === "PLTE") colors = Uint8Array.from(data);
    if (kind === "IDAT") parts.push(data);
    i += 12 + n;
  }
  const packed = new Uint8Array(parts.reduce((a, p) => a + p.length, 0));
  let o = 0;
  for (const p of parts) { packed.set(p, o); o += p.length; }
  const raw = inflate(packed, (wide + 1) * h), rgba = new Uint8Array(w * h * 4);
  let before = new Uint8Array(wide);
  for (let y = 0; y < h; y++) {
    const kind = raw[y * (wide + 1)], row = raw.subarray(y * (wide + 1) + 1, (y + 1) * (wide + 1));
    for (let x = 0; x < wide && kind; x++) {
      const a = x >= step ? row[x - step] : 0, u = before[x], c = x >= step ? before[x - step] : 0, p = a + u - c, pa = Math.abs(p - a), pb = Math.abs(p - u), pc = Math.abs(p - c);
      row[x] += kind === 1 ? a : kind === 2 ? u : kind === 3 ? (a + u) >> 1 : pa <= pb && pa <= pc ? a : pb <= pc ? u : c;
    }
    before = row as Uint8Array<ArrayBuffer>;
    for (let x = 0, t = (h - 1 - y) * w * 4, k = 0; x < w; x++, t += 4, k += step) { const from = step === 1 ? colors : row, i = step === 1 ? row[x] * 3 : k; rgba[t] = from[i]; rgba[t + 1] = from[i + 1]; rgba[t + 2] = from[i + 2]; rgba[t + 3] = step === 4 ? row[k + 3] : 255; }
  }
  return { w, h, rgba };
}
