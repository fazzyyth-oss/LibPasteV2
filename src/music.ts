import { join } from "./accents.ts";
import type { Settings } from "./state.ts";

/** Something that plays outside of the game. */
export interface Song { title: string; artist: string; app: string; playing: boolean; /** Milliseconds into the song. Not there when the app does not say. */ place?: number; /** Title and artist and album the way Android wrote them. */ all?: string }
/** What the helper found out about one song. */
export interface Cover { ask: number; length: number; title: string; artist: string; file: Uint8Array | null }
export interface Files { read(name: string): string | undefined; write(name: string, text: string): void; bytes?(name: string): Uint8Array | undefined }

const INFO = "libpaste-music.txt", ORDER = "libpaste-music.cmd", COVER = "libpaste-cover.bin";
const HEAD = "LIBPASTE MUSIC", END = "END MUSIC";
const BEAT = 2500, LOOK = 700, QUIET = 9000;
/** Milliseconds between the tries to get a picture. Some apps need a moment until they have one. */
const TRIES = [3500, 6000, 15000], PEEK = 280;
export type Order = "play-pause" | "next" | "previous";

const APPS: [RegExp, string][] = [[/spotify/i, "Spotify"], [/oculus\.browser|vrshell/i, "Browser"], [/chrome|chromium|firefox|wolvic|browser/i, "Browser"], [/youtube\.music|ytmusic/i, "YouTube Music"], [/youtube/i, "YouTube"], [/soundcloud/i, "SoundCloud"], [/deezer/i, "Deezer"], [/tidal/i, "TIDAL"], [/vlc/i, "VLC"]];
const appName = (id: string) => APPS.find(([r]) => r.test(id))?.[1] ?? id.split(".").at(-1)!.replace(/^./, c => c.toUpperCase()).slice(0, 20);

/** Other apps write whatever they want in here so it only ever becomes short plain text. */
const plain = (t: string, max = 80) => { const c = join(t.normalize("NFKC")).replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\ufeff]/g, "").trim(); return c === "null" ? "" : c.slice(0, max); };

const tight = (t: string) => t.replace(/\s+/g, "");

/** Reads what Android says about every player. The loudest one wins which is the one that plays right now. */
export function parseSessions(text: string): Song | null {
  const songs: (Song & { active: boolean; state: number })[] = [];
  let now: (typeof songs)[number] | null = null;
  // Android counts from the moment the headset started.
  const clock = Number(/^clock=([\d.]+)/m.exec(text)?.[1] ?? NaN) * 1000;
  for (const line of text.split("\n")) {
    const pack = /^\s*package=(\S+)/.exec(line);
    if (pack) { songs.push(now = { title: "", artist: "", app: appName(pack[1]), playing: false, active: false, state: 0 }); continue; }
    if (!now) continue;
    if (/^\s*active=true/.test(line)) now.active = true;
    // Newer versions write PLAYING(3) and older ones only write 3.
    const state = /state=PlaybackState\s*\{state=(?:[A-Z_]+\()?(\d+)/.exec(line);
    if (state) {
      now.state = +state[1]; now.playing = now.state === 3 || now.state === 6;
      const at = /[ ,{]position=(\d+),.*?speed=(\d+(?:\.\d+)?), updated=(\d+)/.exec(line);
      if (at && clock > 0) now.place = Math.round(+at[1] + (now.state === 3 ? Math.max(0, clock - +at[3]) * +at[2] : 0));
    }
    const info = /^\s*metadata:.*?description=(.*)$/.exec(line);
    if (info) {
      // The three parts are title and artist and album. A title can have a comma in it too.
      const parts = info[1].split(", ");
      now.all = plain(info[1], 400);
      if (parts.length >= 3) { parts.pop(); now.artist = plain(parts.pop()!); }
      now.title = plain(parts.join(", "));
    }
  }
  const best = songs.filter(s => s.title && s.state).sort((a, b) => +b.playing - +a.playing || +b.active - +a.active)[0];
  return best ? { title: best.title, artist: best.artist, app: best.app, playing: best.playing, all: best.all, ...(best.place === undefined ? {} : { place: best.place }) } : null;
}

const letters = (b: Uint8Array) => { try { return decodeURIComponent(Array.from(b, c => `%${c.toString(16).padStart(2, "0")}`).join("")); } catch { return ""; } };
/** A few lines of text and then the picture. Null while it is still being written. */
export function readCover(b: Uint8Array | undefined): Cover | null {
  const lines: string[] = [];
  let from = 0;
  if (b) for (let i = 0; i < b.length && i < 4000 && lines.length < 6; i++) if (b[i] === 10) { lines.push(letters(b.subarray(from, i))); from = i + 1; }
  const [head, ask, length, size] = [lines[0], ...lines.slice(1, 4).map(Number)] as [string, number, number, number];
  if (!b || lines.length < 6 || head !== "LIBPASTE COVER" || !(size >= 0) || b.length < from + size) return null;
  return { ask, length: length > 0 && length < 864e5 ? length : 0, title: plain(lines[4]), artist: plain(lines[5]), file: size ? b.slice(from, from + size) : null };
}

/** Talks to the little helper in run-android.sh through two files. The helper asks Android what is playing. */
export class Music {
  song: Song | null = null;
  /** False when the helper never answered. */
  helper = false;
  private beatAt = 0;
  private lookAt = 0;
  private beat = 0;
  private count = 0;
  private order: Order | "none" = "none";
  private answered = 0;
  private last = "";
  private on = false;
  private readAt = 0;
  /** The picture of the song. A new song brings a new object. */
  cover: { file: Uint8Array } | null = null;
  /** How long the song is in milliseconds. 0 while nobody knows. */
  length = 0;
  private seen: Song | null = null;
  private key = "";
  /** Goes up every time the menu asks for a picture. */
  private ask = 0;
  private askAt = 0;
  private tries = 0;
  private peekAt = 0;
  private waiting = false;
  /** The right names. A comma in one of them makes it impossible to tell them apart in what Android writes. */
  private exact: { all: string; title: string; artist: string } | null = null;

  constructor(private s: Settings, private files: Files) {}

  private tell() { this.files.write(ORDER, `${++this.beat} ${this.count} ${this.order} ${this.ask}\n`); }

  /** Milliseconds into the song right now. Null when nobody knows. */
  place(now: number): number | null {
    const { song } = this;
    if (song?.place === undefined) return null;
    const at = song.place + (song.playing ? now - this.readAt : 0);
    return this.length ? Math.min(this.length, at) : at;
  }

  /** Asks for the picture of a new song. */
  private look(now: number) {
    const { song } = this;
    if (song !== this.seen) {
      this.seen = song;
      const key = song ? `${song.app}|${song.all}` : "";
      if (key !== this.key) { this.key = key; this.cover = null; this.length = this.tries = 0; this.waiting = false; this.askAt = now + 200; }
    }
    if (!song || !this.s.watch || !this.files.bytes) return;
    if (this.waiting && now >= this.peekAt) {
      this.peekAt = now + PEEK;
      const c = readCover(this.files.bytes(COVER));
      // It can be the one of the song before when you skip fast.
      if (c && c.ask === this.ask) {
        this.waiting = false;
        const all = tight(song.all ?? ""), title = tight(c.title);
        if (title && all && (all.startsWith(title) || title.startsWith(all))) { this.length = c.length || this.length; this.exact = { all: song.all!, title: c.title, artist: c.artist }; if (c.file) this.cover = { file: c.file }; }
      }
    }
    if (this.exact && this.exact.all === song.all) { song.title = this.exact.title; song.artist = this.exact.artist; }
    if (this.cover || this.tries >= TRIES.length || now < this.askAt) return;
    this.askAt = now + TRIES[this.tries++]; this.peekAt = now + PEEK; this.ask++; this.waiting = true;
    this.tell();
  }

  frame(now: number) {
    if (!this.s.music) { if (this.on) { this.on = false; this.song = this.cover = this.seen = null; this.key = ""; this.helper = false; this.files.write(ORDER, "0 0 off\n"); } return; }
    if (!this.on) {
      this.on = true;
      this.order = "none"; this.count = 0; this.last = "";
      this.answered = now; this.beatAt = this.lookAt = 0;
      // The game owns the file this way so it is allowed to read what the helper writes into it.
      this.files.write(INFO, "waiting\n"); this.files.write(COVER, "waiting\n");
    }
    // The helper sleeps when this stops.
    if (now >= this.beatAt) { this.beatAt = now + BEAT; this.tell(); }
    if (now < this.lookAt) return this.look(now);
    this.lookAt = now + LOOK;
    const text = this.files.read(INFO) ?? "";
    // Half a file means that it is being written right now.
    if (text.startsWith(HEAD) && text.trimEnd().endsWith(END)) {
      if (text !== this.last) { this.last = text; this.answered = this.readAt = now; this.helper = true; this.song = parseSessions(text); }
    }
    if (now - this.answered > QUIET) { this.helper = false; this.song = null; }
    this.look(now);
  }

  press(order: Order, now: number): boolean {
    if (!this.helper) return false;
    this.order = order;
    this.count++;
    this.tell();
    this.beatAt = now + BEAT;
    this.lookAt = Math.min(this.lookAt, now + 400);
    // Feels instant. The real answer comes a moment later.
    if (order === "play-pause" && this.song) { const place = this.place(now); this.readAt = now; this.song = { ...this.song, playing: !this.song.playing, ...(place === null ? {} : { place }) }; }
    return true;
  }
}
