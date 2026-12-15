import { THEMES } from "./themes";
import { clamp, hash2, mulberry32, vnoise } from "./util";

/* ───────────── progression maths ───────────── */
export const MAX_TILES = 200;
export const MAX_LEVEL = 15;
export const BASE_TILES = 12;
export const TILES_PER_LECTURE = 4;

/** Lectures grow the LAND. */
export const tilesFor = (lectures: number) => Math.min(MAX_TILES, BASE_TILES + Math.max(0, lectures) * TILES_PER_LECTURE);
/** XP grows the BUILDINGS. */
export const xpForTown = (l: number) => (l <= 1 ? 0 : Math.round(70 * Math.pow(l - 1, 1.55)));
export const townLevel = (xp: number) => {
  let l = 1;
  while (l < MAX_LEVEL && xp >= xpForTown(l + 1)) l++;
  return l;
};
export const xpForPlayer = (l: number) => (l <= 1 ? 0 : Math.round(140 * Math.pow(l - 1, 1.7)));
export const playerLevel = (total: number) => {
  let l = 1;
  while (l < 99 && total >= xpForPlayer(l + 1)) l++;
  return l;
};
const RANKS = ["Peasant", "Squire", "Page", "Knight", "Baron", "Count", "Duke", "Prince", "King", "Emperor"];
export const rankTitle = (lv: number) => RANKS[Math.min(RANKS.length - 1, Math.floor((lv - 1) / 2.5))];

/* ───────────── island plan ───────────── */
export type PlotKind = "keep" | "farm" | "house" | "market" | "chapel" | "tower" | "forge" | "hall" | "library" | "harbor";
export type Tile = { i: number; j: number; k: number; v: number };
export type Plot = {
  id: number;
  kind: PlotKind;
  fp: number;
  ci: number;
  cj: number;
  tiles: number[];
  maxK: number;
  /** town level at which it is first built */
  build: number;
  maxTier: number;
  /** levels between tier-ups */
  step: number;
  dir: 0 | 1;
};
export type DecorKind = "tree" | "bush" | "rock" | "flower" | "spec" | "pond";
export type Decor = { tile: number; kind: DecorKind; v: number; ox: number; oy: number };
export type Plan = {
  seed: number;
  tiles: Tile[];
  at: Map<number, number>;
  plots: Plot[];
  plotAt: Map<number, number>;
  road: Map<number, number>;
  decor: Map<number, Decor>;
};

export const tkey = (i: number, j: number) => (i + 64) * 256 + (j + 64);

const N4: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const SEQ: { kind: PlotKind; fp: number; target: number; max: number; step: number }[] = [
  { kind: "house", fp: 1, target: 15, max: 3, step: 2 },
  { kind: "farm", fp: 2, target: 28, max: 3, step: 2 },
  { kind: "tower", fp: 1, target: 38, max: 4, step: 2 },
  { kind: "library", fp: 2, target: 52, max: 4, step: 2 },
  { kind: "market", fp: 2, target: 68, max: 4, step: 2 },
  { kind: "forge", fp: 1, target: 84, max: 3, step: 2 },
  { kind: "chapel", fp: 2, target: 104, max: 4, step: 2 },
  { kind: "hall", fp: 2, target: 126, max: 4, step: 2 },
  { kind: "harbor", fp: 1, target: 170, max: 3, step: 2 },
];
export const KEEP_TIER_LEVELS = [1, 3, 6, 9, 12, 15];

const plans = new Map<number, Plan>();

export function planOf(island: number): Plan {
  const hit = plans.get(island);
  if (hit) return hit;
  const th = THEMES[island];
  const seed = th.seed;
  const rnd = mulberry32(seed * 977 + 3);
  const aniso = 0.86 + rnd() * 0.28;
  const lobes = 3 + Math.floor(rnd() * 3);
  const phase = rnd() * 6.28;
  const amp = 0.09 + rnd() * 0.09;

  /* 1 ─ organic blob, best-first. the first n tiles are always "the island with n tiles" */
  const prio = (x: number, y: number) => {
    if (Math.abs(x) <= 1 && Math.abs(y) <= 1) return Math.hypot(x, y) * 0.2;
    const a = Math.atan2(y, x);
    const rs = 1 + amp * Math.sin(lobes * a + phase) + 0.06 * Math.sin(2 * a + phase * 2);
    return Math.hypot(x, y * aniso) / rs + (hash2(x, y, seed) - 0.5) * 0.85;
  };
  const open = new Map<number, { x: number; y: number; p: number }>();
  const seen = new Set<number>();
  const tiles: Tile[] = [];
  const at = new Map<number, number>();
  open.set(tkey(0, 0), { x: 0, y: 0, p: 0 });
  seen.add(tkey(0, 0));
  while (tiles.length < MAX_TILES && open.size) {
    let best: { x: number; y: number; p: number } | null = null;
    let bk = 0;
    for (const [k, v] of open) {
      if (!best || v.p < best.p) {
        best = v;
        bk = k;
      }
    }
    if (!best) break;
    open.delete(bk);
    at.set(bk, tiles.length);
    tiles.push({ i: best.x, j: best.y, k: tiles.length, v: Math.floor(hash2(best.x, best.y, seed + 9) * 1000) });
    for (const [dx, dy] of N4) {
      const nx = best.x + dx;
      const ny = best.y + dy;
      const kk = tkey(nx, ny);
      if (seen.has(kk)) continue;
      seen.add(kk);
      open.set(kk, { x: nx, y: ny, p: prio(nx, ny) });
    }
  }

  /* 2 ─ landmark plots */
  const blocked = new Set<number>();
  const plotAt = new Map<number, number>();
  for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) {
    blocked.add(tkey(x, y));
    plotAt.set(tkey(x, y), 0);
  }
  const keepTiles: number[] = [];
  for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) keepTiles.push(at.get(tkey(x, y))!);
  const plots: Plot[] = [
    { id: 0, kind: "keep", fp: 3, ci: 0, cj: 0, tiles: keepTiles, maxK: Math.max(...keepTiles), build: 1, maxTier: 6, step: 3, dir: 0 },
  ];
  const nearBlocked = (x: number, y: number) => {
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) if (blocked.has(tkey(x + dx, y + dy))) return true;
    return false;
  };
  SEQ.forEach((s, n) => {
    let best: { score: number; a: number; b: number; dir: 0 | 1; maxK: number } | null = null;
    for (const t of tiles) {
      const a = t.i;
      const b = t.j;
      const ts: number[] = [];
      let ok = true;
      let maxK = 0;
      for (let dx = 0; dx < s.fp && ok; dx++) for (let dy = 0; dy < s.fp && ok; dy++) {
        const k = at.get(tkey(a + dx, b + dy));
        if (k === undefined || blocked.has(tkey(a + dx, b + dy)) || nearBlocked(a + dx, b + dy)) ok = false;
        else {
          ts.push(k);
          maxK = Math.max(maxK, k);
        }
      }
      if (!ok) continue;
      let dir: 0 | 1 = 0;
      if (s.kind === "harbor") {
        const w0 = !at.has(tkey(a + 1, b)) && !at.has(tkey(a + 2, b)) && !at.has(tkey(a + 1, b - 1)) && !at.has(tkey(a + 1, b + 1));
        const w1 = !at.has(tkey(a, b + 1)) && !at.has(tkey(a, b + 2)) && !at.has(tkey(a - 1, b + 1)) && !at.has(tkey(a + 1, b + 1));
        if (!w0 && !w1) continue;
        dir = w0 ? 0 : 1;
      }
      const ci = a + (s.fp - 1) / 2;
      const cj = b + (s.fp - 1) / 2;
      let sep = 9;
      for (const p of plots) sep = Math.min(sep, Math.hypot(p.ci - ci, p.cj - cj) - p.fp / 2 - s.fp / 2);
      const radial = Math.hypot(ci, cj);
      const score = Math.abs(maxK + 1 - s.target) * 0.9 - Math.min(sep, 5) * 1.7 + (hash2(a, b, seed + n * 7) - 0.5) * 3 + (s.kind === "harbor" ? -radial * 0.3 : 0);
      if (!best || score < best.score) best = { score, a, b, dir, maxK };
    }
    if (!best) return;
    const ts: number[] = [];
    for (let dx = 0; dx < s.fp; dx++) for (let dy = 0; dy < s.fp; dy++) {
      const kk = tkey(best.a + dx, best.b + dy);
      ts.push(at.get(kk)!);
      blocked.add(kk);
      plotAt.set(kk, plots.length);
    }
    // 1-tile breathing room around every landmark
    plots.push({
      id: plots.length,
      kind: s.kind,
      fp: s.fp,
      ci: best.a + (s.fp - 1) / 2,
      cj: best.b + (s.fp - 1) / 2,
      tiles: ts,
      maxK: best.maxK,
      build: Math.min(12, n + 1 + (n > 5 ? 1 : 0)),
      maxTier: s.max,
      step: s.step,
      dir: best.dir,
    });
  });

  /* 3 ─ short, readable roads from every landmark back to the keep */
  const road = new Map<number, number>();
  const net = new Set<number>(keepTiles.map((k) => tkey(tiles[k].i, tiles[k].j)));
  for (const p of plots) {
    if (p.id === 0) continue;
    const own = new Set(p.tiles.map((k) => tkey(tiles[k].i, tiles[k].j)));
    const prev = new Map<number, number>();
    const q: number[] = [];
    for (const k of net) {
      prev.set(k, -1);
      q.push(k);
    }
    let found = -1;
    for (let h = 0; h < q.length && found < 0; h++) {
      const cur = q[h];
      const cx = Math.floor(cur / 256) - 64;
      const cy = (cur % 256) - 64;
      for (const [dx, dy] of N4) {
        const nx = cx + dx;
        const ny = cy + dy;
        const kk = tkey(nx, ny);
        if (prev.has(kk)) continue;
        if (own.has(kk)) {
          found = cur;
          break;
        }
        const ti = at.get(kk);
        if (ti === undefined || ti > p.maxK || blocked.has(kk)) continue;
        prev.set(kk, cur);
        q.push(kk);
      }
    }
    if (found >= 0) {
      let c = found;
      while (c !== -1 && !keepTiles.some((k) => tkey(tiles[k].i, tiles[k].j) === c)) {
        const ti = at.get(c)!;
        if (!road.has(ti)) road.set(ti, p.id);
        net.add(c);
        c = prev.get(c) ?? -1;
      }
    }
  }

  /* 4 ─ sparse nature: groves, rocks, flowers & the odd pond. never crowded. */
  const decor = new Map<number, Decor>();
  let ponds = 0;
  for (const t of tiles) {
    const kk = tkey(t.i, t.j);
    if (blocked.has(kk) || road.has(t.k)) continue;
    const r = hash2(t.i, t.j, seed + 31);
    const r2 = hash2(t.i, t.j, seed + 57);
    const n = vnoise(t.i * 0.42 + 40, t.j * 0.42 + 40, seed);
    const interior = N4.every(([dx, dy]) => at.has(tkey(t.i + dx, t.j + dy)));
    const edge = !interior;
    const ox = (r2 - 0.5) * 0.3;
    const oy = (hash2(t.i, t.j, seed + 77) - 0.5) * 0.3;
    let d: Decor | null = null;
    if (interior && ponds < 2 && n < 0.2 && t.k > 30 && !nearBlocked(t.i, t.j) && r < 0.5) {
      ponds++;
      d = { tile: t.k, kind: "pond", v: 0, ox: 0, oy: 0 };
    } else if (n > 0.6 && r < 0.5) d = { tile: t.k, kind: "tree", v: Math.floor(r2 * 3), ox, oy };
    else if (r < 0.035) d = { tile: t.k, kind: "spec", v: Math.floor(r2 * 3), ox, oy };
    else if (r < 0.075) d = { tile: t.k, kind: "rock", v: Math.floor(r2 * 3), ox, oy };
    else if (r < 0.125) d = { tile: t.k, kind: "flower", v: Math.floor(r2 * 3), ox, oy };
    else if (r < 0.16) d = { tile: t.k, kind: "bush", v: Math.floor(r2 * 3), ox, oy };
    else if (edge && r < 0.26) d = { tile: t.k, kind: r2 < 0.5 ? "rock" : "bush", v: Math.floor(r2 * 3), ox, oy };
    if (d) decor.set(t.k, d);
  }

  const plan: Plan = { seed, tiles, at, plots, plotAt, road, decor };
  plans.set(island, plan);
  return plan;
}

/* ───────────── tiers ───────────── */
export function tierOf(p: Plot, level: number): number {
  if (p.kind === "keep") {
    let t = 0;
    KEEP_TIER_LEVELS.forEach((l, i) => {
      if (level >= l) t = i + 1;
    });
    return t;
  }
  if (level < p.build) return 0;
  return clamp(1 + Math.floor((level - p.build) / p.step), 1, p.maxTier);
}

/* ───────────── layout: islands touch each other through tiny 2-tile bridges ───────────── */
export const BRIDGE_LEN = 2;
/** parent & direction (in tile space) for every island index */
export const LINKS: { parent: number; di: number; dj: number }[] = [
  { parent: -1, di: 0, dj: 0 },
  { parent: 0, di: 1, dj: 0 },
  { parent: 0, di: -1, dj: 0 },
  { parent: 0, di: 0, dj: 1 },
  { parent: 0, di: 0, dj: -1 },
  { parent: 1, di: 1, dj: 0 },
];

/** furthest land along the centre row/column, in direction (di,dj) */
export function extent(plan: Plan, n: number, di: number, dj: number): number {
  let m = 0;
  for (let k = 0; k < Math.min(n, plan.tiles.length); k++) {
    const t = plan.tiles[k];
    if (di !== 0 ? t.j === 0 : t.i === 0) m = Math.max(m, di !== 0 ? t.i * di : t.j * dj);
  }
  return m;
}
export function radius(plan: Plan, n: number): number {
  let m = 0;
  for (let k = 0; k < Math.min(n, plan.tiles.length); k++) m = Math.max(m, Math.hypot(plan.tiles[k].i, plan.tiles[k].j));
  return m + 0.7;
}

export type Layout = { pos: [number, number][]; bridge: [number, number][][] };
export function layoutIslands(ns: number[]): Layout {
  const pos: [number, number][] = [];
  const bridge: [number, number][][] = [];
  const rad: number[] = [];
  for (let k = 0; k < ns.length; k++) {
    const plan = planOf(k);
    rad[k] = radius(plan, ns[k]);
    if (k === 0) {
      pos.push([0, 0]);
      bridge.push([]);
      continue;
    }
    const L = LINKS[k];
    const par = L.parent;
    const ep = extent(planOf(par), ns[par], L.di, L.dj);
    const ec = extent(plan, ns[k], -L.di, -L.dj);
    let d = ep + BRIDGE_LEN + 1 + ec;
    let cx = pos[par][0] + L.di * d;
    let cy = pos[par][1] + L.dj * d;
    // never let non-parent islands overlap (rare, only when sizes are very uneven)
    for (let guard = 0; guard < 40; guard++) {
      let clash = false;
      for (let m = 0; m < k; m++) {
        if (m === par) continue;
        if (Math.hypot(cx - pos[m][0], cy - pos[m][1]) < rad[k] + rad[m] + 1.2) clash = true;
      }
      if (!clash) break;
      d += 1;
      cx = pos[par][0] + L.di * d;
      cy = pos[par][1] + L.dj * d;
    }
    pos.push([cx, cy]);
    // the bridge belongs to the child island: tiles between its shore and the parent's
    const real = d - ep - 1 - ec;
    const bt: [number, number][] = [];
    for (let t = 1; t <= Math.round(real); t++) bt.push([-L.di * (ec + t), -L.dj * (ec + t)]);
    bridge.push(bt);
  }
  return { pos, bridge };
}
