import { MP3 } from "./mp3c.ts";

/** Samples of the biggest frame with both channels. */
const FRAME = 1152 * 2;
const CODE = `#include <stdint.h>
int memcmp(const void *, const void *, unsigned long); void *memcpy(void *, const void *, unsigned long); void *memmove(void *, const void *, unsigned long); void *memset(void *, int, unsigned long);
${MP3}
int need(void) { return sizeof(mp3dec_t); }
void start(mp3dec_t *d) { mp3dec_init(d); }
/* info gets the bytes that were used and the channels and the speed. */
int next(mp3dec_t *d, const uint8_t *at, int left, short *out, int *info) {
  mp3dec_frame_info_t f; int n;
  f.frame_bytes = 0; f.channels = 0; f.hz = 0;
  n = mp3dec_decode_frame(d, at, left, out, &f);
  info[0] = f.frame_bytes; info[1] = f.channels; info[2] = f.hz;
  return n;
}
`;
interface Code { next: (d: NativePointer, at: NativePointer, left: number, out: NativePointer, info: NativePointer) => number; start: (d: NativePointer) => void; size: number; module: CModule }
let code: Code | null = null;
function build(): Code {
  if (code) return code;
  const module = new CModule(CODE, Object.fromEntries(["memcpy", "memmove", "memset", "memcmp"].map(n => [n, Module.getGlobalExportByName(n)])));
  return (code = { module, size: (new NativeFunction(module.need, "int", []) as any)(), start: new NativeFunction(module.start, "void", ["pointer"]) as any, next: new NativeFunction(module.next, "int", ["pointer", "pointer", "int", "pointer", "pointer"]) as any });
}

/** Opens an MP3 a few pieces at a time and mixes it down to one channel. */
export class Mp3 {
  private c = build();
  private state = Memory.alloc(this.c.size);
  private file: NativePointer;
  private out = Memory.alloc(FRAME * 2);
  private info = Memory.alloc(12);
  private pcm = new Int16Array(ArrayBuffer.wrap(this.out, FRAME * 2));
  private at = 0;
  private length: number;
  private data: Float32Array | null = null;
  private count = 0;
  private rate = 0;

  constructor(bytes: Uint8Array, private seconds: number) {
    this.length = bytes.length;
    this.file = Memory.alloc(Math.max(16, bytes.length));
    new Uint8Array(ArrayBuffer.wrap(this.file, bytes.length)).set(bytes);
    // Titles and cover pictures come first.
    if (bytes.length > 10 && bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) this.at = Math.min(bytes.length, 10 + ((bytes[6] & 127) << 21) + ((bytes[7] & 127) << 14) + ((bytes[8] & 127) << 7) + (bytes[9] & 127));
    this.c.start(this.state);
  }

  /** Works for about this many milliseconds. True once it is done. */
  step(ms: number): boolean {
    const end = Date.now() + ms;
    do {
      if (this.at >= this.length || (this.data && this.count >= this.data.length)) return true;
      const n = this.c.next(this.state, this.file.add(this.at), this.length - this.at, this.out, this.info), used = this.info.readS32(), channels = this.info.add(4).readS32(), rate = this.info.add(8).readS32();
      if (used <= 0) return true;
      this.at += used;
      if (n <= 0) continue;
      if (!this.data) { this.rate = rate; this.data = new Float32Array(rate * this.seconds); }
      if (rate !== this.rate) return true;
      const many = Math.min(n, this.data.length - this.count);
      for (let i = 0; i < many; i++) this.data[this.count + i] = (channels === 2 ? (this.pcm[i * 2] + this.pcm[i * 2 + 1]) / 2 : this.pcm[i]) / 32768;
      this.count += many;
    } while (Date.now() < end);
    return false;
  }

  get result() { return this.data && this.count ? { data: this.data.subarray(0, this.count), rate: this.rate } : null; }
}
