/** What every board game has to know. Side 0 always starts. Moves are short texts so a whole game fits into one line. */
export interface Rules<P = any> {
  /** Letters per move. */
  readonly stride: number;
  readonly max: number;
  start(): P;
  turn(p: P): 0 | 1;
  /** The position after a move. Null when that move is not allowed. */
  play(p: P, move: string): P | null;
  /** Null while the game goes on. winner is null for a draw. */
  over(p: P): { winner: 0 | 1 | null; why: string } | null;
  /** Thinks in small steps and returns a move at the end. */
  think(p: P, level: number): Generator<void, string>;
}

export const EMPTY = 0, PAWN = 1, KNIGHT = 2, BISHOP = 3, ROOK = 4, QUEEN = 5, KING = 6;
/** White pieces are positive and black ones negative. Square 0 is a1 and 63 is h8. */
export interface Position { board: Int8Array; side: 1 | -1; /** 1 2 4 8 are white short and long and black short and long. */ castle: number; ep: number; quiet: number; seen: string[] }
export interface Step { from: number; to: number }

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
export const pack = (from: number, to: number) => LETTERS[from] + LETTERS[to];
export const unpack = (move: string): Step => ({ from: LETTERS.indexOf(move[0]), to: LETTERS.indexOf(move[1]) });

const JUMPS = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]], AROUND = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]], STRAIGHT = AROUND.slice(0, 4), SLANTED = AROUND.slice(4);

/** True when side by could capture on this square. */
export function attacked(b: Int8Array, sq: number, by: number): boolean {
  const x = sq & 7, y = sq >> 3, py = y - by;
  if (py >= 0 && py < 8) { if (x > 0 && b[py * 8 + x - 1] === by * PAWN) return true; if (x < 7 && b[py * 8 + x + 1] === by * PAWN) return true; }
  for (const [dx, dy] of JUMPS) { const u = x + dx, v = y + dy; if (u >= 0 && u < 8 && v >= 0 && v < 8 && b[v * 8 + u] === by * KNIGHT) return true; }
  for (let i = 0; i < 8; i++) {
    const [dx, dy] = AROUND[i];
    for (let u = x + dx, v = y + dy, n = 1; u >= 0 && u < 8 && v >= 0 && v < 8; u += dx, v += dy, n++) {
      const p = b[v * 8 + u] * by;
      if (!p) continue;
      if (p === QUEEN || p === (i < 4 ? ROOK : BISHOP) || (p === KING && n === 1)) return true;
      break;
    }
  }
  return false;
}
export const inCheck = (p: Position, side: number = p.side) => { const k = p.board.indexOf(side * KING); return k >= 0 && attacked(p.board, k, -side); };

/** Every move without looking at whether your own king is safe after it. only is one square to start from. */
function rough(p: Position, only = -1, loud = false): number[] {
  const { board: b, side } = p, out: number[] = [];
  for (let from = only < 0 ? 0 : only, end = only < 0 ? 64 : only + 1; from < end; from++) {
    const kind = b[from] * side;
    if (kind <= 0) continue;
    const x = from & 7, y = from >> 3, put = (u: number, v: number) => {
      if (u < 0 || u > 7 || v < 0 || v > 7) return false;
      const to = v * 8 + u, there = b[to] * side;
      if (there > 0) return false;
      if (there < 0 || !loud) out.push(from | (to << 6));
      return there === 0;
    };
    if (kind === PAWN) {
      const v = y + side, one = v * 8 + x;
      if (v < 0 || v > 7) continue;
      if (b[one] === 0 && (!loud || v === 0 || v === 7)) { out.push(from | (one << 6)); if (!loud && y === (side > 0 ? 1 : 6) && b[one + side * 8] === 0) out.push(from | ((one + side * 8) << 6)); }
      for (const u of [x - 1, x + 1]) if (u >= 0 && u < 8) { const to = v * 8 + u; if (b[to] * side < 0 || to === p.ep) out.push(from | (to << 6)); }
    } else if (kind === KNIGHT) for (const [dx, dy] of JUMPS) put(x + dx, y + dy);
    else if (kind === KING) {
      for (const [dx, dy] of AROUND) put(x + dx, y + dy);
      const home = side > 0 ? 4 : 60, rights = side > 0 ? p.castle & 3 : p.castle >> 2;
      if (!loud && from === home && rights && !attacked(b, home, -side)) {
        if (rights & 1 && !b[home + 1] && !b[home + 2] && !attacked(b, home + 1, -side)) out.push(from | ((home + 2) << 6));
        if (rights & 2 && !b[home - 1] && !b[home - 2] && !b[home - 3] && !attacked(b, home - 1, -side)) out.push(from | ((home - 2) << 6));
      }
    } else for (const [dx, dy] of kind === ROOK ? STRAIGHT : kind === BISHOP ? SLANTED : AROUND) for (let n = 1; put(x + dx * n, y + dy * n); n++);
  }
  return out;
}

const KEEP = (() => { const k = new Uint8Array(64).fill(15); k[0] = 13; k[4] = 12; k[7] = 14; k[56] = 7; k[60] = 3; k[63] = 11; return k; })();
/** Does a move without asking if it is allowed. A pawn at the end always turns into a queen. */
function apply(p: Position, from: number, to: number): Position {
  const board = p.board.slice(), piece = board[from], kind = piece * p.side, hit = board[to] !== 0 || (kind === PAWN && to === p.ep);
  board[to] = piece; board[from] = 0;
  if (kind === PAWN) { if (to === p.ep) board[to - p.side * 8] = 0; if (to >> 3 === 0 || to >> 3 === 7) board[to] = p.side * QUEEN; }
  else if (kind === KING && Math.abs(to - from) === 2) { const short = to > from; board[(from + to) >> 1] = p.side * ROOK; board[short ? from + 3 : from - 4] = 0; }
  return { board, side: -p.side as 1 | -1, castle: p.castle & KEEP[from] & KEEP[to], ep: kind === PAWN && Math.abs(to - from) === 16 ? (from + to) >> 1 : -1, quiet: hit || kind === PAWN ? 0 : p.quiet + 1, seen: p.seen };
}

/** Every move that is really allowed. */
export function legal(p: Position, only = -1): Step[] {
  const out: Step[] = [];
  for (const m of rough(p, only)) { const from = m & 63, to = m >> 6; if (!inCheck(apply(p, from, to), p.side)) out.push({ from, to }); }
  return out;
}

const stuck = (p: Position) => !rough(p).some(m => !inCheck(apply(p, m & 63, m >> 6), p.side));

/** Two positions only count as the same when the same moves are possible. */
const nameOf = (p: Position) => `${p.board.join("")}${p.side}${p.castle}${p.ep >= 0 && rough(p).some(m => m >> 6 === p.ep && Math.abs(p.board[m & 63]) === PAWN) ? p.ep : ""}`;

const WORTH = [0, 100, 310, 325, 500, 900, 20000];
/** Pieces in the middle do more and pawns want to run. The king hides until only a few are left. */
function judge(p: Position): number {
  let sum = 0, heavy = 0;
  for (let i = 0; i < 64; i++) { const v = p.board[i], k = v < 0 ? -v : v; if (k > PAWN && k < KING) heavy += WORTH[k]; }
  for (let i = 0; i < 64; i++) {
    const v = p.board[i];
    if (!v) continue;
    const side = v < 0 ? -1 : 1, k = v * side, x = i & 7, y = side > 0 ? i >> 3 : 7 - (i >> 3), mid = 3.5 - Math.max(Math.abs(x - 3.5), Math.abs(y - 3.5));
    let s = WORTH[k];
    if (k === PAWN) s += y * y * 1.6 + (x > 1 && x < 6 ? mid * 7 : 0); else if (k === KNIGHT) s += mid * 14; else if (k === BISHOP) s += mid * 7 + (y ? 8 : 0); else if (k === ROOK) s += y === 6 ? 18 : 0; else if (k === QUEEN) s += mid * 2; else s += heavy > 2600 ? (y === 0 && (x < 3 || x > 5) ? 34 : -y * 14 - mid * 8) : mid * 12;
    sum += s * side;
  }
  return sum * p.side;
}

const GONE = 15000;
/** The best result for the side to move. It hands the time back every few positions. */
function* look(p: Position, depth: number, low: number, high: number, calm: number): Generator<void, number> {
  if (p.board.indexOf(p.side * KING) < 0) return -20000 - depth;
  let best = -1e9;
  if (depth <= 0) { best = judge(p); if (calm <= 0 || best >= high) return best; if (best > low) low = best; }
  yield;
  const b = p.board, moves = rough(p, -1, depth <= 0).sort((m, n) => Math.abs(b[n >> 6]) * 10 - Math.abs(b[n & 63]) - (Math.abs(b[m >> 6]) * 10 - Math.abs(b[m & 63])));
  for (const m of moves) {
    const got = -(yield* look(apply(p, m & 63, m >> 6), depth - 1, -high, -low, depth <= 0 ? calm - 1 : calm));
    if (got > best) best = got;
    if (got > low) low = got;
    if (low >= high) break;
  }
  // Nobody can move. Without a check that is a draw and with one it is over.
  if (depth > 0 && best < -GONE && !inCheck(p) && stuck(p)) return 0;
  return best;
}

export const chess: Rules<Position> = {
  stride: 2, max: 300,
  start: () => {
    const back = [ROOK, KNIGHT, BISHOP, QUEEN, KING, BISHOP, KNIGHT, ROOK], board = new Int8Array(64);
    for (let x = 0; x < 8; x++) { board[x] = back[x]; board[8 + x] = PAWN; board[48 + x] = -PAWN; board[56 + x] = -back[x]; }
    const p: Position = { board, side: 1, castle: 15, ep: -1, quiet: 0, seen: [] };
    p.seen = [nameOf(p)];
    return p;
  },
  turn: p => (p.side > 0 ? 0 : 1),
  play(p, move) {
    const { from, to } = unpack(move);
    if (move.length !== 2 || from < 0 || to < 0 || !legal(p, from).some(m => m.to === to)) return null;
    const next = apply(p, from, to), name = nameOf(next);
    next.seen = next.quiet ? [...p.seen, name] : [name];
    return next;
  },
  over(p) {
    if (stuck(p)) return inCheck(p) ? { winner: p.side > 0 ? 1 : 0, why: "CHECKMATE" } : { winner: null, why: "STALEMATE" };
    if (p.quiet >= 100) return { winner: null, why: "50 MOVES" };
    const last = p.seen[p.seen.length - 1];
    if (p.seen.filter(s => s === last).length >= 3) return { winner: null, why: "SAME 3 TIMES" };
    const left: number[] = []; for (const v of p.board) if (v && Math.abs(v) !== KING) left.push(Math.abs(v));
    if (!left.length || (left.length === 1 && (left[0] === KNIGHT || left[0] === BISHOP))) return { winner: null, why: "NOT ENOUGH LEFT" };
    return null;
  },
  *think(p, level) {
    const all = legal(p), rated: { m: Step; v: number }[] = [];
    for (const m of all) {
      const next = apply(p, m.from, m.to), name = nameOf(next), again = p.seen.filter(s => s === name).length;
      let v = -(yield* look(next, level === 0 ? 0 : 1, -1e9, 1e9, level === 2 ? 4 : level === 1 ? 1 : 0));
      if (again) v = v > 0 ? v / 4 : v + 20;
      rated.push({ m, v: v + Math.random() * [140, 30, 8][level] });
    }
    // The easy one sometimes just does something.
    const best = level === 0 && Math.random() < 0.25 ? rated[Math.floor(Math.random() * rated.length)] : rated.reduce((a, b) => (b.v > a.v ? b : a));
    return pack(best.m.from, best.m.to);
  },
};

// ---- tic tac toe ---

/** 0 is empty and 1 belongs to the side that starts. */
export type Grid = readonly number[];
const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
export const lineOf = (g: Grid) => LINES.find(([a, b, c]) => g[a] && g[a] === g[b] && g[a] === g[c]) ?? null;
const used = (g: Grid) => g.filter(Boolean).length;
export const tictac: Rules<Grid> = {
  stride: 1, max: 9,
  start: () => [0, 0, 0, 0, 0, 0, 0, 0, 0],
  turn: g => (used(g) % 2) as 0 | 1,
  play(g, move) { const n = "012345678".indexOf(move); if (move.length !== 1 || n < 0 || g[n] || lineOf(g)) return null; const next = [...g]; next[n] = (used(g) % 2) + 1; return next; },
  over(g) { const line = lineOf(g); return line ? { winner: (g[line[0]] - 1) as 0 | 1, why: "THREE IN A ROW" } : used(g) === 9 ? { winner: null, why: "DRAW" } : null; },
  *think(g, level) {
    const free = g.map((v, i) => (v ? -1 : i)).filter(i => i >= 0), rate = (p: Grid): number => { const end = tictac.over(p); if (end) return end.winner === null ? 0 : -10 + used(p); let best = -99; for (let i = 0; i < 9; i++) if (!p[i]) best = Math.max(best, -rate(tictac.play(p, `${i}`)!)); return best; };
    let best: number[] = [], top = -99;
    if (Math.random() >= [0.55, 0.2, 0][level]) for (const i of free) { yield; const v = free.length === 9 ? 0 : -rate(tictac.play(g, `${i}`)!); if (v > top) { top = v; best = [i]; } else if (v === top) best.push(i); } else best = free;
    return `${best[Math.floor(Math.random() * best.length)]}`;
  },
};
