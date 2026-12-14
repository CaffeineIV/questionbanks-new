import { COURSES, courseById } from "./curriculum";

export type TileKind = "land" | "bridge";
export type TileLike = { x: number; y: number; island: string; kind: TileKind; building: string | null };
export type Grid = Map<string, TileLike>;

export const ISLAND_RADIUS = 7;
export const key = (x: number, y: number) => `${x},${y}`;
export const toGrid = (tiles: TileLike[]): Grid => new Map(tiles.map((t) => [key(t.x, t.y), t]));

export function hash2(x: number, y: number, s = 0) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

export function mulberry32(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const N4: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const N8: [number, number][] = [...N4, [1, 1], [1, -1], [-1, 1], [-1, -1]];

/* ───────────── Buildings ───────────── */
export type BuildingDef = { id: string; name: string; emoji: string; cost: number; unlock: number; blurb: string; special?: boolean };
export const BUILDINGS: BuildingDef[] = [
  { id: "tree", name: "Tree", emoji: "🌳", cost: 3, unlock: 0, blurb: "Shade for reading outdoors." },
  { id: "flowers", name: "Flower Bed", emoji: "🌷", cost: 4, unlock: 0, blurb: "A splash of colour." },
  { id: "campfire", name: "Campfire", emoji: "🔥", cost: 6, unlock: 0, blurb: "Glows warmly after dark." },
  { id: "cottage", name: "Cottage", emoji: "🏡", cost: 14, unlock: 0, blurb: "A cosy home for a villager." },
  { id: "well", name: "Wishing Well", emoji: "⛲", cost: 12, unlock: 2, blurb: "Make a wish, learn a lot." },
  { id: "farm", name: "Farm Plot", emoji: "🌾", cost: 16, unlock: 3, blurb: "Feeds the whole island." },
  { id: "market", name: "Market Stall", emoji: "🛒", cost: 26, unlock: 4, blurb: "Trade fruit for stories." },
  { id: "windmill", name: "Windmill", emoji: "🌬️", cost: 34, unlock: 6, blurb: "Spins in the sea breeze." },
  { id: "fountain", name: "Fountain", emoji: "⛲", cost: 42, unlock: 8, blurb: "The heart of any plaza." },
  { id: "lighthouse", name: "Lighthouse", emoji: "🗼", cost: 60, unlock: 11, blurb: "Guides ships all night." },
  { id: "library", name: "Library", emoji: "📚", cost: 64, unlock: 14, blurb: "Pillars of knowledge." },
  { id: "observatory", name: "Observatory", emoji: "🔭", cost: 90, unlock: 18, blurb: "Study the stars." },
  { id: "balloon", name: "Hot-air Balloon", emoji: "🎈", cost: 80, unlock: 22, blurb: "See your archipelago from above." },
  { id: "castle", name: "Castle", emoji: "🏰", cost: 140, unlock: 28, blurb: "Rule the isles." },
  { id: "monument", name: "Mastery Monument", emoji: "🗿", cost: 0, unlock: 999, blurb: "Awarded for finishing a course.", special: true },
];
export const buildingById = (id: string) => BUILDINGS.find((b) => b.id === id);
export const expandCost = (islandSize: number) => 6 + Math.floor(islandSize * 0.6);
export const refund = (id: string) => Math.floor((buildingById(id)?.cost ?? 0) / 2);

/* ───────────── Terrain ───────────── */
export function islandCenter(island: string): [number, number] {
  return courseById(island).pos;
}

export function levelAt(island: string, x: number, y: number) {
  const [cx, cy] = islandCenter(island);
  const d = Math.hypot(x - cx, y - cy);
  const n = hash2(x, y, 7);
  const v = 2.5 - d * 0.5 + (n - 0.5) * 1.2;
  return Math.max(0, Math.min(3, Math.floor(v)));
}

export const landOf = (grid: Grid, island: string) => [...grid.values()].filter((t) => t.kind === "land" && t.island === island);

export function seedIsland(island: string): TileLike[] {
  const [cx, cy] = islandCenter(island);
  const cells: [number, number][] = [[0, 0], ...N4];
  const diag: [number, number][] = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  const a = Math.floor(hash2(cx, cy, 3) * 4);
  cells.push(diag[a], diag[(a + 2) % 4]);
  return cells.map(([dx, dy]) => ({ x: cx + dx, y: cy + dy, island, kind: "land" as const, building: null }));
}

/** Water cells where an island could grow next. */
export function frontier(grid: Grid, island: string): [number, number][] {
  const [cx, cy] = islandCenter(island);
  const seen = new Set<string>();
  const out: [number, number][] = [];
  for (const t of grid.values()) {
    if (t.kind !== "land" || t.island !== island) continue;
    for (const [dx, dy] of N4) {
      const x = t.x + dx;
      const y = t.y + dy;
      const k = key(x, y);
      if (seen.has(k) || grid.has(k)) continue;
      seen.add(k);
      if (Math.hypot(x - cx, y - cy) > ISLAND_RADIUS) continue;
      let blocked = false;
      for (const [ex, ey] of N8) {
        const o = grid.get(key(x + ex, y + ey));
        if (o && o.kind === "land" && o.island !== island) {
          blocked = true;
          break;
        }
      }
      if (!blocked) out.push([x, y]);
    }
  }
  return out;
}

/** Grows an island by `count` tiles, preferring compact, organic blobs. Mutates grid. */
export function growTiles(grid: Grid, island: string, count: number, seed: number): TileLike[] {
  const rnd = mulberry32(seed);
  const [cx, cy] = islandCenter(island);
  const added: TileLike[] = [];
  for (let i = 0; i < count; i++) {
    const cands = frontier(grid, island);
    if (!cands.length) break;
    let best: [number, number] | null = null;
    let bestScore = -Infinity;
    for (const [x, y] of cands) {
      let nb = 0;
      for (const [dx, dy] of N8) {
        const o = grid.get(key(x + dx, y + dy));
        if (o && o.kind === "land" && o.island === island) nb++;
      }
      const sc = nb * 1.0 + rnd() * 2.4 - Math.hypot(x - cx, y - cy) * 0.3;
      if (sc > bestScore) {
        bestScore = sc;
        best = [x, y];
      }
    }
    if (!best) break;
    const t: TileLike = { x: best[0], y: best[1], island, kind: "land", building: null };
    grid.set(key(t.x, t.y), t);
    added.push(t);
  }
  return added;
}

/** Bridges from a new island to its nearest neighbours already discovered. Does not mutate grid. */
export function bridgeCells(grid: Grid, island: string): TileLike[] {
  const mine = landOf(grid, island);
  const [cx, cy] = islandCenter(island);
  const others = COURSES.filter((c) => c.id !== island && landOf(grid, c.id).length > 0)
    .map((c) => ({ id: c.id, d: Math.hypot(c.pos[0] - cx, c.pos[1] - cy) }))
    .filter((o) => o.d <= 26)
    .sort((a, b) => a.d - b.d)
    .slice(0, 2);
  const result = new Map<string, TileLike>();
  for (const o of others) {
    const theirs = landOf(grid, o.id);
    let best: [TileLike, TileLike] | null = null;
    let bd = Infinity;
    for (const a of mine) {
      for (const b of theirs) {
        const d = Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
        if (d < bd) {
          bd = d;
          best = [a, b];
        }
      }
    }
    if (!best) continue;
    const [a, b] = best;
    const dx = Math.sign(b.x - a.x);
    const dy = Math.sign(b.y - a.y);
    let x = a.x;
    let y = a.y;
    const horizFirst = Math.abs(b.x - a.x) >= Math.abs(b.y - a.y);
    const step = (axis: "x" | "y") => {
      if (axis === "x") x += dx;
      else y += dy;
      if (x === b.x && y === b.y) return;
      const k = key(x, y);
      if (!grid.has(k) && !result.has(k)) result.set(k, { x, y, island, kind: "bridge", building: null });
    };
    const first = horizFirst ? "x" : "y";
    const second = horizFirst ? "y" : "x";
    const n1 = Math.abs(horizFirst ? b.x - a.x : b.y - a.y);
    const n2 = Math.abs(horizFirst ? b.y - a.y : b.x - a.x);
    for (let i = 0; i < n1; i++) step(first);
    for (let i = 0; i < n2; i++) step(second);
  }
  return [...result.values()];
}

export function discoverIsland(grid: Grid, island: string): TileLike[] {
  const seeds = seedIsland(island);
  for (const t of seeds) grid.set(key(t.x, t.y), t);
  const bridges = bridgeCells(grid, island);
  for (const t of bridges) grid.set(key(t.x, t.y), t);
  return [...seeds, ...bridges];
}

/** Free land tile closest to island centre (for the mastery monument). */
export function bestFreeTile(grid: Grid, island: string): TileLike | null {
  const [cx, cy] = islandCenter(island);
  let best: TileLike | null = null;
  let bd = Infinity;
  for (const t of landOf(grid, island)) {
    if (t.building) continue;
    const d = Math.hypot(t.x - cx, t.y - cy) + hash2(t.x, t.y, 1) * 0.5;
    if (d < bd) {
      bd = d;
      best = t;
    }
  }
  return best;
}

/** A pretty ready-made archipelago for the landing page. */
export function demoTiles(): TileLike[] {
  const grid: Grid = new Map();
  const sizes: Record<string, number> = { math: 30, science: 22, languages: 16, history: 12, art: 18, music: 9, code: 0 };
  const order = ["math", "science", "languages", "history", "art", "music"];
  for (const id of order) {
    discoverIsland(grid, id);
    growTiles(grid, id, sizes[id], id.length * 77);
  }
  const rnd = mulberry32(42);
  const picks = ["cottage", "tree", "flowers", "windmill", "campfire", "well", "farm", "market", "fountain", "lighthouse", "library", "observatory", "balloon", "castle", "cottage", "tree"];
  const centerBuild: Record<string, string> = { math: "castle", science: "observatory", languages: "market", history: "library", art: "fountain", music: "balloon" };
  for (const id of order) {
    const land = landOf(grid, id);
    const [cx, cy] = islandCenter(id);
    const c = land.find((t) => t.x === cx && t.y === cy);
    if (c) c.building = centerBuild[id];
    for (const t of land) {
      if (t === c) continue;
      if (rnd() < 0.34) t.building = picks[Math.floor(rnd() * picks.length)] === "castle" ? "tree" : picks[Math.floor(rnd() * 9)];
    }
  }
  return [...grid.values()];
}
