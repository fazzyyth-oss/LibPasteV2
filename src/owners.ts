/** Tag codes of the people who own this client. A code is made from the player id that the game's server gives out so a name or a shared note is not enough to get one. */
export const OWNERS = new Map<string, { /** The cape that everyone sees on this owner even without the menu. */ cape?: string }>([["7MQ7-2DDT-SLG9", {}], ["FXF4-DNXM-WKAU", {}], ["UMJM-W54N-8527", {}]]);

const K: number[] = [], H: number[] = [];
for (let n = 2; K.length < 64; n++) {
  let prime = true;
  for (let i = 2; i * i <= n; i++) if (n % i === 0) { prime = false; break; }
  if (!prime) continue;
  if (H.length < 8) H.push((Math.sqrt(n) * 2 ** 32) | 0);
  K.push((Math.cbrt(n) * 2 ** 32) | 0);
}

/** SHA-256 of plain text as eight numbers. */
export function sha256(text: string): number[] {
  const bytes = [...unescape(encodeURIComponent(text))].map(c => c.charCodeAt(0)), bits = bytes.length * 8, h = H.slice(), w = new Int32Array(64);
  bytes.push(0x80);
  while (bytes.length % 64 !== 56) bytes.push(0);
  bytes.push(0, 0, 0, 0, bits >>> 24, (bits >>> 16) & 255, (bits >>> 8) & 255, bits & 255);
  const turn = (v: number, n: number) => (v >>> n) | (v << (32 - n));
  for (let at = 0; at < bytes.length; at += 64) {
    for (let i = 0; i < 16; i++) w[i] = (bytes[at + i * 4] << 24) | (bytes[at + i * 4 + 1] << 16) | (bytes[at + i * 4 + 2] << 8) | bytes[at + i * 4 + 3];
    for (let i = 16; i < 64; i++) w[i] = w[i - 16] + w[i - 7] + (turn(w[i - 15], 7) ^ turn(w[i - 15], 18) ^ (w[i - 15] >>> 3)) + (turn(w[i - 2], 17) ^ turn(w[i - 2], 19) ^ (w[i - 2] >>> 10));
    const v = h.slice();
    for (let i = 0; i < 64; i++) {
      const a = (v[7] + (turn(v[4], 6) ^ turn(v[4], 11) ^ turn(v[4], 25)) + ((v[4] & v[5]) ^ (~v[4] & v[6])) + K[i] + w[i]) | 0;
      const b = ((turn(v[0], 2) ^ turn(v[0], 13) ^ turn(v[0], 22)) + ((v[0] & v[1]) ^ (v[0] & v[2]) ^ (v[1] & v[2]))) | 0;
      v.pop(); v[3] = (v[3] + a) | 0; v.unshift((a + b) | 0);
    }
    for (let i = 0; i < 8; i++) h[i] = (h[i] + v[i]) | 0;
  }
  return h.map(v => v >>> 0);
}

/** No letters that look like numbers because people read this from a headset. */
const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", known = new Map<string, string>();

/** Null for everyone who is no owner or has no cape of their own. */
export const ownerCape = (id: string): string | null => (OWNERS.size ? OWNERS.get(codeOf(id))?.cape ?? null : null);

/** Twelve letters that belong to one account. Nobody can turn them back into the player id. */
export function codeOf(id: string): string {
  if (!id) return "";
  let code = known.get(id);
  if (!code) {
    const h = sha256(`LibPaste Client V2|${id}`);
    code = [h[0], h[1]].map(v => [0, 1, 2, 3, 4, 5].map(i => LETTERS[(v >>> (i * 5)) & 31]).join("")).join("").replace(/(.{4})(?=.)/g, "$1-");
    if (known.size > 200) known.clear();
    known.set(id, code);
  }
  return code;
}
export const isOwner = (id: string): boolean => OWNERS.size > 0 && OWNERS.has(codeOf(id));
