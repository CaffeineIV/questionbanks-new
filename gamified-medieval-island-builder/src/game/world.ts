import { THEMES, type Kind } from "./themes";
import { clamp, hash2, mulberry32 } from "./util";

export const MAX_TILES = 120;
export const BRIDGE_GAP = 2.75; // distance (in tiles) between the two landing tiles of a bridge

export type Cell = {
  x: number;
  y: number;
  i: number;
  kind: Kind;
  rank: number; // 0 = centre … 1 = rim
  jit: number;
  variant: number;
  nb: [number, number, number, number]; // +x -x +y -y neighbour cell index (-1 = none)
};

const N4: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
export const ck = (x: number, y: number) => `${x},${y}`;

const shapes = new Map<number, Cell[]>();

/** Grows an organic blob outward from (0,0). The first n cells are always the island with n tiles. */
export function shapeOf(island: number): Cell[] {
  const hit = shapes.get(island);
  if (hit) return hit;
  const th = THEMES[island];
  const seed = th.seed;
  const rnd = mulberry32(seed * 977 + 3);
  const aniso = 0.84 + rnd() * 0.32;
  const lobes = 3 + Math.floor(rnd() * 3);
  const phase = rnd() * 6.28;
  const amp = 0.12 + rnd() * 0.12;
  const prio = (x: number, y: number) => {
    const a = Math.atan2(y, x);
    const rs = 1 + amp * Math.sin(lobes * a + phase) + 0.08 * Math.sin(2 * a + phase * 2);
    return Math.hypot(x, y * aniso) / rs + (hash2(x, y, seed) - 0.5) * 0.95;
  };
  const open = new Map<string, { x: number; y: number; p: number }>();
  const seen = new Set<string>();
  const cells: Cell[] = [];
  const idx = new Map<string, number>();
  open.set("0,0", { x: 0, y: 0, p: 0 });
  seen.add("0,0");
  while (cells.length < MAX_TILES && open.size) {
    let best: { x: number; y: number; p: number } | null = null;
    let bk = "";
    for (const [k, v] of open) {
      if (!best || v.p < best.p) {
        best = v;
        bk = k;
      }
    }
    if (!best) break;
    open.delete(bk);
    idx.set(bk, cells.length);
    cells.push({ x: best.x, y: best.y, i: cells.length, kind: "empty", rank: 0, jit: hash2(best.x, best.y, seed + 5), variant: Math.floor(hash2(best.x, best.y, seed + 9) * 1000), nb: [-1, -1, -1, -1] });
    for (const [dx, dy] of N4) {
      const nx = best.x + dx;
      const ny = best.y + dy;
      const k = ck(nx, ny);
      if (seen.has(k)) continue;
      seen.add(k);
      open.set(k, { x: nx, y: ny, p: prio(nx, ny) });
    }
  }
  // neighbours
  for (const c of cells) {
    N4.forEach(([dx, dy], n) => {
      const j = idx.get(ck(c.x + dx, c.y + dy));
      c.nb[n] = j === undefined ? -1 : j;
    });
  }
  // roles
  let s = 0;
  const SP: Record<number, Kind> = { 0: "house", 1: "chapel", 2: "house", 3: "tree", 4: "market", 7: "work", 10: "tower", 14: "chapel", 20: "market", 24: "tower", 31: "work", 40: "chapel", 46: "tower", 58: "market", 66: "tower" };
  for (const c of cells) {
    c.rank = clamp(Math.hypot(c.x, c.y) / 7, 0, 1);
    if (c.i === 0) {
      c.kind = "keep";
      continue;
    }
    if (c.x === 0 || c.y === 0) {
      c.kind = "road";
      continue;
    }
    const r = hash2(c.x, c.y, seed + 31);
    let k: Kind;
    if (SP[s]) k = SP[s];
    else if (c.rank < 0.34) k = r < 0.6 ? "house" : r < 0.82 ? "tree" : r < 0.92 ? "bush" : "rock";
    else if (c.rank < 0.7) k = r < 0.44 ? "house" : r < 0.72 ? "tree" : r < 0.82 ? "farm" : r < 0.91 ? "bush" : "rock";
    else k = r < 0.2 ? "house" : r < 0.55 ? "tree" : r < 0.76 ? "farm" : r < 0.88 ? "rock" : "bush";
    c.kind = k;
    s++;
  }
  shapes.set(island, cells);
  return cells;
}

/* ───────── progress → numbers ───────── */
export const tilesFor = (lectures: number) => Math.min(MAX_TILES, Math.round(7 + 4.6 * Math.pow(Math.max(0, lectures), 0.92)));
export const prosperity = (xp: number) => Math.sqrt(Math.max(0, xp) / 25);
export const townLevel = (xp: number) => 1 + Math.floor(prosperity(xp) * 1.4);
/** xp needed to reach town level L (inverse of townLevel) */
export const xpForTown = (lvl: number) => 25 * Math.pow((lvl - 1) / 1.4, 2);

export const xpForPlayer = (lvl: number) => Math.round(60 * Math.pow(lvl - 1, 1.75) + (lvl > 1 ? 40 : 0)); // total xp to *reach* lvl
export function playerLevel(total: number) {
  let l = 1;
  while (xpForPlayer(l + 1) <= total) l++;
  return l;
}
const RANKS = ["Peasant", "Squire", "Knight", "Baron", "Count", "Duke", "Archduke", "King", "Emperor"];
const RANK_AT = [1, 3, 6, 9, 13, 18, 24, 31, 40];
export function rankTitle(level: number) {
  let r = 0;
  RANK_AT.forEach((l, i) => {
    if (level >= l) r = i;
  });
  return RANKS[r];
}

const MAXTIER: Partial<Record<Kind, number>> = { tree: 3, bush: 3, rock: 3 };
export function tierOf(c: Cell, P: number): number {
  const max = MAXTIER[c.kind] ?? 5;
  if (c.kind === "keep") return clamp(1 + Math.floor(P / 1.4), 1, 5);
  const w = c.rank * 5.2 + c.jit * 1.6;
  const step = max === 3 ? 2.6 : 1.5;
  return clamp(1 + Math.floor((P - w) / step), 1, max);
}

/* ───────── layout ───────── */
export type Bridge = { a: number; ai: number; b: number; bi: number; len: number };
export type Layout = { pos: { x: number; y: number }[]; bridges: Bridge[]; landing: Set<string> };

/** pairs that are connected by bridges (hub-and-spoke + a ring around it) */
export function bonds(count: number): { a: number; b: number; spoke: boolean }[] {
  const out: { a: number; b: number; spoke: boolean }[] = [];
  const seen = new Set<string>();
  const push = (a: number, b: number, spoke: boolean) => {
    const x = Math.min(a, b);
    const y = Math.max(a, b);
    const k = `${x}-${y}`;
    if (x === y || seen.has(k)) return;
    seen.add(k);
    out.push({ a: x, b: y, spoke });
  };
  for (let k = 1; k < count; k++) push(0, k, true);
  for (let k = 1; k < count; k++) push(k, k + 1 <= count - 1 ? k + 1 : 1, false);
  return out;
}

function boundary(island: number, n: number) {
  const cells = shapeOf(island);
  const out: Cell[] = [];
  for (let i = 0; i < n && i < cells.length; i++) {
    const c = cells[i];
    if (c.nb.some((j) => j < 0 || j >= n)) out.push(c);
  }
  return out;
}

function nearest(ba: Cell[], pa: { x: number; y: number }, bb: Cell[], pb: { x: number; y: number }) {
  let best = Infinity;
  let ai = 0;
  let bi = 0;
  for (const a of ba) {
    const ax = pa.x + a.x;
    const ay = pa.y + a.y;
    for (const b of bb) {
      const d = Math.hypot(ax - pb.x - b.x, ay - pb.y - b.y);
      if (d < best) {
        best = d;
        ai = a.i;
        bi = b.i;
      }
    }
  }
  return { d: best, ai, bi };
}

const radius = (n: number) => Math.sqrt(n / Math.PI) + 0.7;

export function solveLayout(counts: number[], prev: { x: number; y: number }[], prevBridges: Bridge[]): Layout {
  const n = counts.length;
  const pos = prev.slice(0, n).map((p) => ({ ...p }));
  // place brand new islands next to the hub, in their own direction
  for (let k = pos.length; k < n; k++) {
    const ang = THEMES[k].angle;
    const d = radius(counts[0]) + radius(counts[k]) + BRIDGE_GAP;
    pos.push({ x: Math.round(Math.cos(ang) * d * 10) / 10, y: Math.round(Math.sin(ang) * d * 10) / 10 });
  }
  if (n === 0) return { pos, bridges: [], landing: new Set() };
  pos[0] = { x: 0, y: 0 };
  const bds = counts.map((c, i) => boundary(i, c));
  const bl = bonds(n);
  for (let it = 0; it < 70; it++) {
    for (let a = 0; a < n; a++) {
      for (let b = a + 1; b < n; b++) {
        const bond = bl.find((q) => q.a === a && q.b === b);
        const nr = nearest(bds[a], pos[a], bds[b], pos[b]);
        let err = 0;
        if (bond?.spoke) err = nr.d - BRIDGE_GAP;
        else if (bond) err = nr.d > BRIDGE_GAP + 0.9 ? (nr.d - (BRIDGE_GAP + 0.9)) * 0.35 : nr.d < BRIDGE_GAP - 0.3 ? nr.d - (BRIDGE_GAP - 0.3) : 0;
        else err = nr.d < BRIDGE_GAP - 0.2 ? nr.d - (BRIDGE_GAP - 0.2) : 0;
        if (Math.abs(err) < 0.01) continue;
        let dx = pos[b].x - pos[a].x;
        let dy = pos[b].y - pos[a].y;
        const L = Math.hypot(dx, dy) || 1;
        dx /= L;
        dy /= L;
        const f = 0.55;
        if (a === 0) {
          pos[b].x -= dx * err * f;
          pos[b].y -= dy * err * f;
        } else {
          pos[b].x -= dx * err * f * 0.5;
          pos[b].y -= dy * err * f * 0.5;
          pos[a].x += dx * err * f * 0.5;
          pos[a].y += dy * err * f * 0.5;
        }
      }
    }
    pos[0].x = 0;
    pos[0].y = 0;
  }
  // bridges
  const bridges: Bridge[] = [];
  const landing = new Set<string>();
  for (const q of bl) {
    const nr = nearest(bds[q.a], pos[q.a], bds[q.b], pos[q.b]);
    if (nr.d > BRIDGE_GAP + 1.0) continue;
    let { ai, bi } = nr;
    const old = prevBridges.find((p) => p.a === q.a && p.b === q.b);
    if (old) {
      const A = shapeOf(q.a)[old.ai];
      const B = shapeOf(q.b)[old.bi];
      if (old.ai < counts[q.a] && old.bi < counts[q.b]) {
        const d = Math.hypot(pos[q.a].x + A.x - pos[q.b].x - B.x, pos[q.a].y + A.y - pos[q.b].y - B.y);
        if (d <= nr.d + 0.45) {
          ai = old.ai;
          bi = old.bi;
        }
      }
    }
    const A = shapeOf(q.a)[ai];
    const B = shapeOf(q.b)[bi];
    const len = Math.hypot(pos[q.a].x + A.x - pos[q.b].x - B.x, pos[q.a].y + A.y - pos[q.b].y - B.y);
    bridges.push({ a: q.a, ai, b: q.b, bi, len });
    landing.add(`${q.a}:${ai}`);
    landing.add(`${q.b}:${bi}`);
  }
  return { pos, bridges, landing };
}

export const islandRadius = radius;
