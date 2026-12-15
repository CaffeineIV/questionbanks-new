import { THEMES, occupantName, type Kind, type Theme } from "./themes";
import { MAX_TILES, prosperity, shapeOf, solveLayout, tierOf, tilesFor, townLevel, type Bridge, type Cell } from "./world";
import { getSprite, spriteCount, type Sprite } from "./sprites";
import { clamp, easeInOut, easeOutBack, easeOutCubic, easeOutElastic, hash2, lerp, mix, rgb, rgba, shade } from "./util";

/* ═════════════════════════ public types ═════════════════════════ */
export type IslandInput = { lectures: number; xp: number };
export type EngineEvent =
  | { type: "grow"; island: number; added: number }
  | { type: "upgrade"; island: number; count: number; keep: number }
  | { type: "discover"; island: number };
export type Stats = { fps: number; quality: number; tiles: number; buildings: number; sprites: number; zoom: number; islands: number };
export type Callbacks = { onSelect?: (i: number) => void; onEvent?: (e: EngineEvent) => void; onStats?: (s: Stats) => void };
export type TimeOfDay = "day" | "dusk" | "night";
export type QualityMode = "auto" | 0 | 1 | 2;

const SPRITE_KINDS = new Set<Kind>(["keep", "house", "tower", "market", "chapel", "work", "farm", "tree", "rock", "bush"]);

type Occ = { kind: Kind; tier: number; prev: number; tierAt: number; spawnAt: number; sp: Sprite | null; psp: Sprite | null; hov: number; seed: number; dust: boolean };

type RI = {
  idx: number;
  th: Theme;
  cells: Cell[];
  order: number[];
  n: number;
  lectures: number;
  xp: number;
  P: number;
  level: number;
  pos: { x: number; y: number };
  tgt: { x: number; y: number };
  born: number;
  leaveAt: number;
  spawnAt: Float64Array;
  inLayer: Uint8Array;
  roadTier: Uint8Array;
  occ: (Occ | null)[];
  layer: HTMLCanvasElement | null;
  lctx: CanvasRenderingContext2D | null;
  lx: number;
  ly: number;
  lw: number;
  lh: number;
  ls: number;
  capN: number;
  dirty: boolean;
  lastBuild: number;
  foam: Path2D | null;
  pending: number[];
  hover: number;
  sel: number;
  landingKey: string;
  landing: Set<number>;
  top: number;
  bottom: number;
  cx: number;
};

type BridgeRT = Bridge & { born: number; key: string };
type Particle = { x: number; y: number; vx: number; vy: number; g: number; t0: number; life: number; size: number; color: string; kind: 0 | 1 | 2 | 3 };
// kind: 0 puff, 1 spark, 2 confetti, 3 ring
type FloatText = { island: number; text: string; color: string; t0: number };

const DUR_TILE = 620;
const GLOW_CACHE = new Map<string, HTMLCanvasElement>();
function glowSprite(col: string) {
  let g = GLOW_CACHE.get(col);
  if (g) return g;
  g = document.createElement("canvas");
  g.width = g.height = 64;
  const c = g.getContext("2d")!;
  const gr = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, rgba(col, 0.95));
  gr.addColorStop(0.35, rgba(col, 0.35));
  gr.addColorStop(1, rgba(col, 0));
  c.fillStyle = gr;
  c.fillRect(0, 0, 64, 64);
  GLOW_CACHE.set(col, g);
  return g;
}

const SEA = {
  day: ["#1f86a6", "#0c3752"],
  dusk: ["#6a4a8c", "#1d2250"],
  night: ["#122c57", "#050b1d"],
};
const TINT = { day: "#ffffff", dusk: "#ffcfae", night: "#6f82c4" };

/* ═════════════════════════ the engine ═════════════════════════ */
export class RealmEngine {
  private c: CanvasRenderingContext2D;
  private W = 0;
  private H = 0;
  private dpr = 1;
  private raf = 0;
  private last = 0;
  private islands: RI[] = [];
  private dying: RI[] = [];
  private bridges: BridgeRT[] = [];
  private particles: Particle[] = [];
  private texts: FloatText[] = [];
  private cam = { x: 0, y: 0, z: 0.8 };
  private goal = { x: 0, y: 0, z: 0.8 };
  private pad = { l: 24, r: 24, t: 24, b: 24 };
  private boundsDirty = true;
  private selected = 0;
  private tod = 0;
  private todGoal = 0;
  private ptr = { x: -999, y: -999, in: false };
  private hov: { island: number; cell: number } | null = null;
  private clickPulse: { island: number; cell: number; t: number } | null = null;
  private ro: ResizeObserver | null = null;
  private cleanup: (() => void)[] = [];
  private glints: { x: number; y: number; p: number; l: number; s: number }[] = [];
  private clouds: { x: number; y: number; s: number; v: number }[] = [];
  // quality / perf
  private qMode: QualityMode = "auto";
  private q = 2;
  private frames: number[] = [];
  private fps = 60;
  private slowFor = 0;
  private lastDown = 0;
  private fastFor = 0;
  private statT = 0;
  private budget = 0;
  private glowPool: { x: number; y: number; sc: number; o: Occ; alpha: number }[] = [];
  private glowN = 0;
  private shipCenter = { x: 0, y: 0, rx: 10, ry: 10 };
  private totalTiles = 0;
  private totalBuild = 0;
  private reduced = false;

  constructor(private canvas: HTMLCanvasElement, private cb: Callbacks = {}) {
    this.c = canvas.getContext("2d", { alpha: false })!;
    for (let i = 0; i < 160; i++) this.glints.push({ x: -2400 + hash2(i, 1, 5) * 4800, y: -1300 + hash2(i, 2, 5) * 2800, p: hash2(i, 3, 5) * 30, l: 8 + hash2(i, 4, 5) * 16, s: 0.5 + hash2(i, 5, 5) });
    for (let i = 0; i < 6; i++) this.clouds.push({ x: hash2(i, 9, 3), y: hash2(i, 7, 3), s: 0.7 + hash2(i, 6, 3) * 1.1, v: 0.004 + hash2(i, 8, 3) * 0.006 });
    this.reduced = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.bind();
    this.resize();
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  /* ───────────── public API ───────────── */
  setPadding(p: { l: number; r: number; t: number; b: number }) {
    this.pad = p;
    this.boundsDirty = true;
  }
  setSelected(i: number) {
    this.selected = i;
  }
  setTime(t: TimeOfDay) {
    this.todGoal = t === "day" ? 0 : t === "dusk" ? 0.5 : 1;
  }
  setQuality(m: QualityMode) {
    this.qMode = m;
    if (m !== "auto") this.q = m;
    this.resize(true);
  }
  popText(island: number, text: string, color: string) {
    this.texts.push({ island, text, color, t0: performance.now() });
    if (this.texts.length > 12) this.texts.shift();
  }
  celebrate(island: number) {
    const r = this.islands[island];
    if (!r) return;
    const [ox, oy] = this.origin(r);
    const cols = [r.th.ui, "#ffd25e", "#ffffff", r.th.banner, r.th.banner2];
    const now = performance.now();
    for (let i = 0; i < 46; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 70 + Math.random() * 170;
      this.particles.push({ x: ox, y: oy - 30, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.6 - 150, g: 380, t0: now, life: 1300 + Math.random() * 600, size: 2.4 + Math.random() * 2.4, color: cols[i % cols.length], kind: 2 });
    }
    this.ring(ox, oy + 6, r.th.ui);
  }
  destroy() {
    cancelAnimationFrame(this.raf);
    this.cleanup.forEach((f) => f());
    this.ro?.disconnect();
  }

  /** Sink every island and start over. */
  reset() {
    const now = performance.now();
    for (const r of this.islands) {
      r.leaveAt = now;
      this.dying.push(r);
    }
    this.islands = [];
    this.bridges = [];
    this.firstPlaced.clear();
    this.timers = [];
    this.totalTiles = 0;
  }

  /** Feed the engine the student's real progress. Safe to call as often as you like. */
  setProgress(inputs: IslandInput[]) {
    const now = performance.now();
    // islands that are gone (reset) sail away
    while (this.islands.length > inputs.length) {
      const r = this.islands.pop()!;
      this.firstPlaced.delete(r.idx);
      r.leaveAt = now;
      this.dying.push(r);
    }
    const counts = inputs.map((p) => tilesFor(p.lectures));
    let discovered = -1;
    for (let k = 0; k < inputs.length; k++) {
      let r = this.islands[k];
      const isNew = !r;
      if (!r) {
        r = this.makeIsland(k, now);
        this.islands[k] = r;
        if (k > 0) discovered = k;
      }
      const oldN = r.n;
      r.n = counts[k];
      for (let i = r.n; i < oldN; i++) {
        r.occ[i] = null;
        r.spawnAt[i] = Infinity;
      }
      r.lectures = inputs[k].lectures;
      r.xp = inputs[k].xp;
      r.P = prosperity(r.xp);
      const lv = townLevel(r.xp);
      const leveled = lv > r.level && !isNew;
      r.level = lv;
      const base = isNew ? now + (k > 0 ? 500 : 150) : now + 40;
      for (let i = oldN; i < r.n; i++) {
        r.spawnAt[i] = base + (i - oldN) * (isNew ? 55 : 85);
        r.inLayer[i] = 0;
        r.pending.push(i);
        const ts = r.spawnAt[i];
        const cell = r.cells[i];
        const [sx, sy] = this.cellXY(cell);
        this.later(ts + 120, () => this.ringAt(r!, sx, sy, r!.th.shallow));
      }
      if (r.n > oldN && !isNew) this.cb.onEvent?.({ type: "grow", island: k, added: r.n - oldN });
      // tiers
      let up = 0;
      let keepT = 0;
      for (let i = 0; i < r.n; i++) {
        const cell = r.cells[i];
        if (cell.kind === "road") {
          const t = tierOf(cell, r.P);
          if (t !== r.roadTier[i]) {
            r.roadTier[i] = t;
            r.dirty = true;
          }
          continue;
        }
        if (!SPRITE_KINDS.has(cell.kind)) continue;
        const t = tierOf(cell, r.P);
        let o = r.occ[i];
        if (!o) {
          o = { kind: cell.kind, tier: t, prev: t, tierAt: 0, spawnAt: (i < oldN ? now : r.spawnAt[i]) + 360, sp: null, psp: null, hov: 0, seed: cell.variant, dust: false };
          r.occ[i] = o;
        } else if (o.tier !== t) {
          o.prev = o.tier;
          o.psp = o.sp;
          o.tier = t;
          o.sp = null;
          o.tierAt = now + 80 + cell.rank * 650 + cell.jit * 160;
          up++;
          if (cell.kind === "keep") keepT = t;
          this.later(o.tierAt + 120, () => this.sparkle(r!, cell));
        }
      }
      if (up > 0 && !isNew) this.cb.onEvent?.({ type: "upgrade", island: k, count: up, keep: keepT });
      if (leveled) this.later(now + 200, () => this.pulse(r!));
      r.dirty = true;
    }
    // layout
    const placed = this.islands.filter((r) => this.firstPlaced.has(r.idx));
    const lay = solveLayout(counts, placed.map((r) => r.tgt), this.bridges);
    this.islands.forEach((r, i) => {
      const p = lay.pos[i];
      r.tgt = { x: p.x, y: p.y };
      if (!this.firstPlaced.has(r.idx)) {
        r.pos = { ...r.tgt };
        this.firstPlaced.add(r.idx);
      }
      const set = new Set<number>();
      lay.landing.forEach((s) => {
        const [a, b] = s.split(":");
        if (+a === r.idx) set.add(+b);
      });
      const key = [...set].sort((a, b) => a - b).join(",");
      if (key !== r.landingKey) {
        r.landingKey = key;
        r.landing = set;
        r.dirty = true;
      }
    });
    const nb: BridgeRT[] = lay.bridges.map((b) => {
      const key = `${b.a}-${b.b}:${b.ai}-${b.bi}`;
      const old = this.bridges.find((o) => o.key === key);
      return { ...b, key, born: old ? old.born : now + (this.islands[b.b] && this.islands[b.b].born >= now - 1 ? 1300 : 250) };
    });
    this.bridges = nb;
    if (discovered >= 0) {
      this.cb.onEvent?.({ type: "discover", island: discovered });
      this.later(now + 700, () => this.celebrate(discovered));
    }
    this.boundsDirty = true;
    this.totalTiles = counts.reduce((a, b) => a + b, 0);
  }

  /* ───────────── internals: setup ───────────── */
  private firstPlaced = new Set<number>();
  private timers: { at: number; fn: () => void }[] = [];
  private later(at: number, fn: () => void) {
    this.timers.push({ at, fn });
  }

  private makeIsland(k: number, now: number): RI {
    const cells = shapeOf(k);
    const order = cells.map((c) => c.i).sort((a, b) => cells[a].x + cells[a].y - (cells[b].x + cells[b].y) || cells[a].x - cells[b].x);
    return {
      idx: k,
      th: THEMES[k],
      cells,
      order,
      n: 0,
      lectures: 0,
      xp: 0,
      P: 0,
      level: 0,
      pos: { x: 0, y: 0 },
      tgt: { x: 0, y: 0 },
      born: now,
      leaveAt: 0,
      spawnAt: new Float64Array(MAX_TILES).fill(Infinity),
      inLayer: new Uint8Array(MAX_TILES),
      roadTier: new Uint8Array(MAX_TILES),
      occ: new Array(MAX_TILES).fill(null),
      layer: null,
      lctx: null,
      lx: 0,
      ly: 0,
      lw: 0,
      lh: 0,
      ls: 1.5,
      capN: 0,
      dirty: true,
      lastBuild: 0,
      foam: null,
      pending: [],
      hover: 0,
      sel: 0,
      landingKey: "",
      landing: new Set<number>(),
      top: 0,
      bottom: 0,
      cx: 0,
    };
  }

  private bind() {
    const cv = this.canvas;
    const move = (e: PointerEvent) => {
      const r = cv.getBoundingClientRect();
      this.ptr.x = e.clientX - r.left;
      this.ptr.y = e.clientY - r.top;
      this.ptr.in = true;
    };
    const leave = () => {
      this.ptr.in = false;
      this.ptr.x = -999;
      this.ptr.y = -999;
    };
    const click = (e: MouseEvent) => {
      const r = cv.getBoundingClientRect();
      this.ptr.x = e.clientX - r.left;
      this.ptr.y = e.clientY - r.top;
      const h = this.pick();
      if (h) {
        this.cb.onSelect?.(h.island);
        this.clickPulse = { island: h.island, cell: h.cell, t: performance.now() };
        const r2 = this.islands[h.island];
        if (r2) this.sparkle(r2, r2.cells[h.cell]);
      }
    };
    cv.addEventListener("pointermove", move);
    cv.addEventListener("pointerdown", move);
    cv.addEventListener("pointerleave", leave);
    cv.addEventListener("click", click);
    this.cleanup.push(() => {
      cv.removeEventListener("pointermove", move);
      cv.removeEventListener("pointerdown", move);
      cv.removeEventListener("pointerleave", leave);
      cv.removeEventListener("click", click);
    });
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(cv);
  }

  private resize(force = false) {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    const cap = this.q >= 2 ? 2 : this.q === 1 ? 1.5 : 1;
    const dpr = Math.min(window.devicePixelRatio || 1, cap);
    if (!force && w === this.W && h === this.H && dpr === this.dpr) return;
    this.W = w;
    this.H = h;
    this.dpr = dpr;
    this.canvas.width = Math.max(1, Math.round(w * dpr));
    this.canvas.height = Math.max(1, Math.round(h * dpr));
    this.boundsDirty = true;
  }

  /* ───────────── helpers ───────────── */
  private cellXY(c: Cell): [number, number] {
    return [(c.x - c.y) * 32, (c.x + c.y) * 16];
  }
  private origin(r: RI): [number, number] {
    return [(r.pos.x - r.pos.y) * 32, (r.pos.x + r.pos.y) * 16];
  }
  private vis(r: RI, now: number) {
    if (r.leaveAt) return 1 - easeInOut(clamp((now - r.leaveAt) / 800, 0, 1));
    return easeOutBack(clamp((now - r.born) / 1100, 0, 1));
  }

  private ring(x: number, y: number, color: string) {
    this.particles.push({ x, y, vx: 0, vy: 0, g: 0, t0: performance.now(), life: 1100, size: 18, color, kind: 3 });
  }
  private ringAt(r: RI, sx: number, sy: number, color: string) {
    const [ox, oy] = this.origin(r);
    this.ring(ox + sx, oy + sy + 14, color);
    const now = performance.now();
    if (this.q === 0) return;
    for (let i = 0; i < 5; i++) {
      const a = Math.random() * 6.28;
      this.particles.push({ x: ox + sx, y: oy + sy + 6, vx: Math.cos(a) * 26, vy: -20 - Math.random() * 26, g: 90, t0: now, life: 650, size: 2 + Math.random() * 2, color: "rgba(255,255,255,.85)", kind: 0 });
    }
  }
  private sparkle(r: RI, cell: Cell) {
    const [ox, oy] = this.origin(r);
    const [sx, sy] = this.cellXY(cell);
    const now = performance.now();
    for (let i = 0; i < (this.q === 0 ? 5 : 12); i++) {
      const a = Math.random() * 6.28;
      this.particles.push({ x: ox + sx, y: oy + sy - 14, vx: Math.cos(a) * (30 + Math.random() * 40), vy: Math.sin(a) * 30 - 40, g: 60, t0: now, life: 800, size: 1.6 + Math.random() * 2, color: i % 2 ? "#ffd25e" : "#ffffff", kind: 1 });
    }
    this.ring(ox + sx, oy + sy + 10, "#ffd25e");
  }
  private pulse(r: RI) {
    // a wave of light rolls over the island
    const [ox, oy] = this.origin(r);
    this.ring(ox, oy + 10, r.th.ui);
    this.later(performance.now() + 180, () => this.ring(ox, oy + 10, "#ffffff"));
  }

  /* ───────────── bounds & camera ───────────── */
  private computeBounds() {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const r of this.islands) {
      const ox = (r.tgt.x - r.tgt.y) * 32;
      const oy = (r.tgt.x + r.tgt.y) * 16;
      for (let i = 0; i < r.n; i++) {
        const c = r.cells[i];
        const sx = ox + (c.x - c.y) * 32;
        const sy = oy + (c.x + c.y) * 16;
        const o = r.occ[i];
        const t = o ? o.tier : 1;
        const h = c.kind === "keep" ? 44 + t * 24 : c.kind === "tower" ? 36 + t * 15 : c.kind === "chapel" ? 38 + t * 14 : c.kind === "work" ? 44 + t * 9 : SPRITE_KINDS.has(c.kind) ? 26 + t * 5 : 8;
        if (sx - 34 < minX) minX = sx - 34;
        if (sx + 34 > maxX) maxX = sx + 34;
        if (sy - 16 - h < minY) minY = sy - 16 - h;
        if (sy + 40 > maxY) maxY = sy + 40;
      }
    }
    if (!isFinite(minX)) return;
    const bw = maxX - minX;
    const bh = maxY - minY;
    const aw = Math.max(50, this.W - this.pad.l - this.pad.r);
    const ah = Math.max(50, this.H - this.pad.t - this.pad.b);
    const z = clamp(Math.min(aw / bw, ah / bh), 0.16, 1.5);
    this.goal.z = z;
    this.goal.x = (minX + maxX) / 2;
    this.goal.y = (minY + maxY) / 2;
    // ships sail around everything
    let cx = 0;
    let cy = 0;
    this.islands.forEach((r) => {
      cx += r.tgt.x;
      cy += r.tgt.y;
    });
    cx /= Math.max(1, this.islands.length);
    cy /= Math.max(1, this.islands.length);
    let rad = 4;
    this.islands.forEach((r) => (rad = Math.max(rad, Math.hypot(r.tgt.x - cx, r.tgt.y - cy) + Math.sqrt(r.n / 3.14) + 2.8)));
    this.shipCenter = { x: cx, y: cy, rx: rad, ry: rad };
    this.boundsDirty = false;
  }

  /* ───────────── picking ───────────── */
  private toWorld(px: number, py: number): [number, number] {
    const cx = this.pad.l + (this.W - this.pad.l - this.pad.r) / 2;
    const cy = this.pad.t + (this.H - this.pad.t - this.pad.b) / 2;
    return [(px - cx) / this.cam.z + this.cam.x, (py - cy) / this.cam.z + this.cam.y];
  }
  private pick(): { island: number; cell: number; occ: boolean } | null {
    if (!this.ptr.in) return null;
    const [wx, wy] = this.toWorld(this.ptr.x, this.ptr.y);
    const list = this.islands.slice().sort((a, b) => b.pos.x + b.pos.y - (a.pos.x + a.pos.y));
    const now = performance.now();
    for (const r of list) {
      if (this.vis(r, now) < 0.6) continue;
      const [ox, oy] = this.origin(r);
      const lift = r.hover * 4 + r.sel * 3;
      const lx = wx - ox;
      const ly = wy - oy + lift;
      for (let k = r.order.length - 1; k >= 0; k--) {
        const i = r.order[k];
        if (i >= r.n || now < r.spawnAt[i] + 200) continue;
        const c = r.cells[i];
        const [sx, sy] = this.cellXY(c);
        const o = r.occ[i];
        if (o && o.sp && now > o.spawnAt + 300) {
          const sp = o.sp;
          const x0 = sx + sp.ox;
          const y0 = sy + sp.oy;
          // tighten the box a bit for tall sprites
          const shrink = c.kind === "tree" ? 0.2 : 0.12;
          if (lx > x0 + sp.w * shrink && lx < x0 + sp.w * (1 - shrink) && ly > y0 + sp.h * 0.08 && ly < y0 + sp.h + 4) return { island: r.idx, cell: i, occ: true };
        }
        if (Math.abs(lx - sx) / 32 + Math.abs(ly - sy) / 16 <= 1) return { island: r.idx, cell: i, occ: false };
      }
    }
    return null;
  }

  /* ───────────── terrain ───────────── */
  private cornerD(ix: number, iy: number, seed: number) {
    return 20 + hash2(ix, iy, seed + 77) * 17;
  }

  /** Draws a single tile (sides + top + ground decoration) with its centre at (sx, sy). */
  private drawTile(c: CanvasRenderingContext2D, r: RI, cell: Cell, sx: number, sy: number, inL: (j: number) => boolean) {
    const th = r.th;
    const seed = th.seed;
    const exR = cell.nb[0] < 0 || !inL(cell.nb[0]); // +x neighbour → lower-right edge
    const exL = cell.nb[2] < 0 || !inL(cell.nb[2]); // +y neighbour → lower-left edge
    const x = cell.x;
    const y = cell.y;
    const top: [number, number] = [sx, sy - 16];
    const right: [number, number] = [sx + 32, sy];
    const bottom: [number, number] = [sx, sy + 16];
    const left: [number, number] = [sx - 32, sy];
    const dB = this.cornerD(x + 1, y + 1, seed);
    const dR = this.cornerD(x + 1, y, seed);
    const dL = this.cornerD(x, y + 1, seed);
    const LIP = 7;
    if (exR) {
      const g = c.createLinearGradient(0, sy, 0, sy + Math.max(dB, dR));
      g.addColorStop(0, shade(th.rock1, -0.18));
      g.addColorStop(0.55, shade(th.rock2, -0.05));
      g.addColorStop(1, rgba(th.rock2, 0));
      c.beginPath();
      c.moveTo(bottom[0], bottom[1]);
      c.lineTo(right[0], right[1]);
      c.lineTo(right[0], right[1] + dR);
      c.lineTo(bottom[0], bottom[1] + dB);
      c.closePath();
      c.fillStyle = g;
      c.fill();
      c.beginPath();
      c.moveTo(bottom[0], bottom[1]);
      c.lineTo(right[0], right[1]);
      c.lineTo(right[0], right[1] + LIP);
      c.lineTo(bottom[0], bottom[1] + LIP);
      c.closePath();
      c.fillStyle = shade(th.lip, -0.2);
      c.fill();
    }
    if (exL) {
      const g = c.createLinearGradient(0, sy, 0, sy + Math.max(dB, dL));
      g.addColorStop(0, shade(th.rock1, 0.02));
      g.addColorStop(0.55, th.rock2);
      g.addColorStop(1, rgba(th.rock2, 0));
      c.beginPath();
      c.moveTo(left[0], left[1]);
      c.lineTo(bottom[0], bottom[1]);
      c.lineTo(bottom[0], bottom[1] + dB);
      c.lineTo(left[0], left[1] + dL);
      c.closePath();
      c.fillStyle = g;
      c.fill();
      c.beginPath();
      c.moveTo(left[0], left[1]);
      c.lineTo(bottom[0], bottom[1]);
      c.lineTo(bottom[0], bottom[1] + LIP);
      c.lineTo(left[0], left[1] + LIP);
      c.closePath();
      c.fillStyle = th.lip;
      c.fill();
      // strata
      c.strokeStyle = "rgba(0,0,0,.12)";
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(left[0] + 6, left[1] + 14 + (hash2(x, y, 3) - 0.5) * 4);
      c.lineTo(bottom[0] - 4, bottom[1] + 15);
      c.stroke();
    }
    // top
    const n = hash2(x, y, seed + 2);
    const base = mix(th.topA, th.topB, n);
    c.beginPath();
    c.moveTo(top[0], top[1]);
    c.lineTo(right[0], right[1]);
    c.lineTo(bottom[0], bottom[1]);
    c.lineTo(left[0], left[1]);
    c.closePath();
    c.fillStyle = base;
    c.fill();
    // light edge on the two back edges, dark lip on the front ones
    c.lineWidth = 1.2;
    c.strokeStyle = "rgba(255,255,255,.2)";
    c.beginPath();
    c.moveTo(left[0], left[1]);
    c.lineTo(top[0], top[1]);
    c.lineTo(right[0], right[1]);
    c.stroke();
    if (exR || exL) {
      c.strokeStyle = shade(th.lip, -0.1);
      c.lineWidth = 1.6;
      c.beginPath();
      if (exL) {
        c.moveTo(left[0], left[1]);
        c.lineTo(bottom[0], bottom[1]);
      }
      if (exR) {
        c.moveTo(bottom[0], bottom[1]);
        c.lineTo(right[0], right[1]);
      }
      c.stroke();
    }
    this.decorate(c, r, cell, sx, sy);
    this.drawRoad(c, r, cell, sx, sy, inL);
  }

  private decorate(c: CanvasRenderingContext2D, r: RI, cell: Cell, sx: number, sy: number) {
    const th = r.th;
    const h = (k: number) => hash2(cell.x * 7 + k, cell.y * 13 - k, th.seed + 40);
    const pt = (k: number): [number, number] => {
      const a = (h(k) - 0.5) * 0.7;
      const b = (h(k + 50) - 0.5) * 0.7;
      return [sx + (a - b) * 32, sy + (a + b) * 16];
    };
    switch (th.style) {
      case "timber":
        for (let k = 0; k < 3; k++) {
          const [x, y] = pt(k);
          c.strokeStyle = k % 2 ? "rgba(30,120,40,.45)" : "rgba(210,255,170,.5)";
          c.lineWidth = 1.2;
          c.beginPath();
          c.moveTo(x - 2, y);
          c.lineTo(x - 1, y - 3);
          c.moveTo(x, y);
          c.lineTo(x, y - 4);
          c.moveTo(x + 2, y);
          c.lineTo(x + 1.5, y - 3);
          c.stroke();
        }
        if (h(9) > 0.65) {
          const [x, y] = pt(9);
          c.fillStyle = h(10) > 0.5 ? "#fff6a8" : "#ffd0e8";
          c.beginPath();
          c.arc(x, y - 1, 1.6, 0, 7);
          c.fill();
        }
        break;
      case "nordic":
        for (let k = 0; k < 2; k++) {
          const [x, y] = pt(k);
          c.fillStyle = "rgba(255,255,255,.9)";
          c.beginPath();
          c.ellipse(x, y, 6, 2.4, 0, 0, 7);
          c.fill();
          c.fillStyle = "rgba(120,170,215,.35)";
          c.beginPath();
          c.ellipse(x + 1, y + 1.4, 5, 1.4, 0, 0, 7);
          c.fill();
        }
        break;
      case "desert":
        for (let k = 0; k < 2; k++) {
          const [x, y] = pt(k);
          c.strokeStyle = "rgba(160,110,40,.3)";
          c.lineWidth = 1.2;
          c.beginPath();
          c.moveTo(x - 8, y + 1);
          c.quadraticCurveTo(x - 3, y - 3, x + 2, y);
          c.quadraticCurveTo(x + 5, y + 2, x + 9, y - 1);
          c.stroke();
        }
        break;
      case "forge":
        if (h(1) > 0.35) {
          const [x, y] = pt(1);
          const pts: [number, number][] = [[x - 10, y - 3], [x - 4, y + 1], [x, y - 2], [x + 6, y + 2], [x + 11, y - 1]];
          c.beginPath();
          pts.forEach(([a, b], i) => (i ? c.lineTo(a, b) : c.moveTo(a, b)));
          c.strokeStyle = "rgba(255,110,40,.28)";
          c.lineWidth = 5;
          c.lineJoin = "round";
          c.stroke();
          c.strokeStyle = "#ff9a3c";
          c.lineWidth = 1.6;
          c.stroke();
          c.strokeStyle = "#ffe08a";
          c.lineWidth = 0.7;
          c.stroke();
        }
        break;
      case "fey":
        for (let k = 0; k < 4; k++) {
          const [x, y] = pt(k);
          c.fillStyle = k % 2 ? "rgba(150,255,235,.85)" : "rgba(255,255,255,.7)";
          c.beginPath();
          c.arc(x, y, 1 + h(k + 20) * 0.9, 0, 7);
          c.fill();
        }
        break;
      case "royal": {
        c.strokeStyle = "rgba(190,150,60,.45)";
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(sx, sy - 11);
        c.lineTo(sx + 21, sy);
        c.lineTo(sx, sy + 11);
        c.lineTo(sx - 21, sy);
        c.closePath();
        c.stroke();
        const [x, y] = pt(2);
        c.strokeStyle = "rgba(120,130,160,.22)";
        c.beginPath();
        c.moveTo(x - 7, y + 1);
        c.lineTo(x, y - 1);
        c.lineTo(x + 8, y + 2);
        c.stroke();
        break;
      }
    }
  }

  private drawRoad(c: CanvasRenderingContext2D, r: RI, cell: Cell, sx: number, sy: number, inL: (j: number) => boolean) {
    const th = r.th;
    const landing = r.landing.has(cell.i);
    const isKeep = cell.kind === "keep";
    if (cell.kind !== "road" && !isKeep && !landing) return;
    const tier = isKeep ? 3 : Math.max(1, r.roadTier[cell.i]);
    const col = tier >= 3 ? th.road : mix(th.road, th.topA, 0.25);
    const dark = th.roadB;
    const poly = (pts: [number, number][], fill: string, stroke?: string) => {
      c.beginPath();
      pts.forEach(([u, v], i) => {
        const X = sx + (u - v) * 32;
        const Y = sy + (u + v) * 16;
        i ? c.lineTo(X, Y) : c.moveTo(X, Y);
      });
      c.closePath();
      c.fillStyle = fill;
      c.fill();
      if (stroke) {
        c.strokeStyle = stroke;
        c.lineWidth = 0.9;
        c.stroke();
      }
    };
    if (isKeep) {
      poly([[-0.46, -0.46], [0.46, -0.46], [0.46, 0.46], [-0.46, 0.46]], shade(col, 0.1), "rgba(0,0,0,.18)");
      poly([[-0.36, -0.36], [0.36, -0.36], [0.36, 0.36], [-0.36, 0.36]], col);
    } else {
      const w = 0.17;
      poly([[-w - 0.03, -w - 0.03], [w + 0.03, -w - 0.03], [w + 0.03, w + 0.03], [-w - 0.03, w + 0.03]], dark);
      poly([[-w, -w], [w, -w], [w, w], [-w, w]], col);
      const dirs: [number, number, number][] = [[1, 0, 0], [-1, 0, 1], [0, 1, 2], [0, -1, 3]];
      for (const [dx, dy, n] of dirs) {
        const j = cell.nb[n];
        if (j < 0 || !inL(j)) {
          // open end of the road: a tiny jetty / dock on the coast
          continue;
        }
        const nk = r.cells[j].kind;
        if (nk !== "road" && nk !== "keep") continue;
        const L = 0.5;
        const ww = w + 0.03;
        const quad = (wd: number): [number, number][] => (dx !== 0 ? [[0, -wd], [dx * L, -wd], [dx * L, wd], [0, wd]] : [[-wd, 0], [-wd, dy * L], [wd, dy * L], [wd, 0]]);
        poly(quad(ww), dark);
        poly(quad(w), col);
      }
    }
    if (tier >= 3) {
      c.strokeStyle = "rgba(0,0,0,.13)";
      c.lineWidth = 0.8;
      for (let k = -2; k <= 2; k++) {
        c.beginPath();
        c.moveTo(sx + (k * 0.07 - -0.15) * 32, sy + (k * 0.07 + -0.15) * 16);
        c.lineTo(sx + (k * 0.07 - 0.15) * 32, sy + (k * 0.07 + 0.15) * 16);
        c.stroke();
      }
    }
    if (th.style === "forge" && !isKeep) {
      c.strokeStyle = "rgba(255,140,50,.55)";
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(sx - 8, sy);
      c.lineTo(sx + 8, sy);
      c.stroke();
    }
  }

  private rebuildLayer(r: RI, now: number) {
    const cells = r.cells;
    const capN = Math.min(MAX_TILES, r.n + 16);
    const ls = r.n < 30 ? 2 : r.n < 70 ? 1.6 : 1.3;
    if (!r.layer || capN > r.capN || r.ls !== ls) {
      r.capN = Math.min(MAX_TILES, capN + (r.layer ? 14 : 0));
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (let i = 0; i < r.capN; i++) {
        const [sx, sy] = this.cellXY(cells[i]);
        minX = Math.min(minX, sx);
        maxX = Math.max(maxX, sx);
        minY = Math.min(minY, sy);
        maxY = Math.max(maxY, sy);
      }
      r.lx = minX - 130;
      r.ly = minY - 70;
      r.lw = maxX - minX + 260;
      r.lh = maxY - minY + 70 + 150;
      r.ls = ls;
      if (!r.layer) r.layer = document.createElement("canvas");
      r.layer.width = Math.ceil(r.lw * ls);
      r.layer.height = Math.ceil(r.lh * ls);
      r.lctx = r.layer.getContext("2d")!;
    }
    const c = r.lctx!;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, r.layer!.width, r.layer!.height);
    c.setTransform(r.ls, 0, 0, r.ls, -r.lx * r.ls, -r.ly * r.ls);
    // which tiles are in this layer
    const inL = (j: number) => j >= 0 && j < r.n && r.inLayer[j] === 1;
    for (let i = 0; i < MAX_TILES; i++) {
      r.inLayer[i] = i < r.n && now >= r.spawnAt[i] + DUR_TILE ? 1 : 0;
    }
    const diamond = (scale: number, dy: number) => {
      const p = new Path2D();
      for (let i = 0; i < r.n; i++) {
        if (!r.inLayer[i]) continue;
        const [sx, sy] = this.cellXY(cells[i]);
        p.moveTo(sx, sy - 16 * scale + dy);
        p.lineTo(sx + 32 * scale, sy + dy);
        p.lineTo(sx, sy + 16 * scale + dy);
        p.lineTo(sx - 32 * scale, sy + dy);
        p.closePath();
      }
      return p;
    };
    // deep shadow, then shallows
    c.save();
    c.fillStyle = "rgba(2,14,30,.32)";
    c.shadowColor = "rgba(2,14,30,.5)";
    c.shadowBlur = 22 * r.ls;
    c.fill(diamond(1.25, 26));
    c.restore();
    c.save();
    c.shadowColor = rgba(r.th.shallow, 0.7);
    c.shadowBlur = 34 * r.ls;
    c.fillStyle = rgba(r.th.shallow, 0.2);
    c.fill(diamond(2.3, 15));
    c.shadowBlur = 16 * r.ls;
    c.fillStyle = rgba(r.th.shallow, 0.3);
    c.fill(diamond(1.55, 15));
    c.restore();
    // tiles back → front
    const foam = new Path2D();
    for (const i of r.order) {
      if (!r.inLayer[i]) continue;
      const cell = cells[i];
      const [sx, sy] = this.cellXY(cell);
      this.drawTile(c, r, cell, sx, sy, inL);
      if (cell.nb[2] < 0 || !inL(cell.nb[2])) {
        foam.moveTo(sx - 32, sy + 15);
        foam.lineTo(sx, sy + 31);
      }
      if (cell.nb[0] < 0 || !inL(cell.nb[0])) {
        foam.moveTo(sx, sy + 31);
        foam.lineTo(sx + 32, sy + 15);
      }
    }
    r.foam = foam;
    r.dirty = false;
    r.lastBuild = now;
    r.pending = r.pending.filter((i) => !r.inLayer[i] && i < r.n);
    // vertical extent for labels
    let top = Infinity;
    let bottom = -Infinity;
    let cx = 0;
    for (let i = 0; i < r.n; i++) {
      const [sx, sy] = this.cellXY(cells[i]);
      top = Math.min(top, sy);
      bottom = Math.max(bottom, sy);
      cx += sx;
    }
    r.top = top;
    r.bottom = bottom;
    r.cx = cx / Math.max(1, r.n);
  }

  /* ───────────── frame ───────────── */
  private frame = (t: number) => {
    this.raf = requestAnimationFrame(this.frame);
    const dt = Math.min(0.05, (t - this.last) / 1000);
    this.last = t;
    // adaptive quality
    this.frames.push(dt * 1000);
    if (this.frames.length > 40) this.frames.shift();
    const avg = this.frames.reduce((a, b) => a + b, 0) / this.frames.length;
    if (t - this.statT > 500) {
      this.statT = t;
      this.fps = Math.min(120, Math.round(1000 / Math.max(1, avg)));
      this.cb.onStats?.({ fps: this.fps, quality: this.q, tiles: this.totalTiles, buildings: this.totalBuild, sprites: spriteCount, zoom: this.cam.z, islands: this.islands.length });
    }
    if (this.qMode === "auto" && this.frames.length >= 30) {
      if (avg > 28) {
        this.slowFor++;
        this.fastFor = 0;
        if (this.slowFor > 80 && this.q > 0) {
          this.q--;
          this.lastDown = t;
          this.slowFor = 0;
          this.frames = [];
          this.resize(true);
        }
      } else if (avg < 12 && this.q < 2) {
        this.fastFor++;
        this.slowFor = 0;
        if (this.fastFor > 900 && t - this.lastDown > 25000) {
          this.q++;
          this.fastFor = 0;
          this.frames = [];
          this.resize(true);
        }
      } else {
        this.slowFor = Math.max(0, this.slowFor - 1);
        this.fastFor = 0;
      }
    }
    this.update(t, dt);
    this.render(t);
  };

  private update(now: number, dt: number) {
    if (this.canvas.clientWidth !== this.W || this.canvas.clientHeight !== this.H) this.resize();
    // timers
    if (this.timers.length) {
      const due = this.timers.filter((x) => x.at <= now);
      if (due.length) {
        this.timers = this.timers.filter((x) => x.at > now);
        due.forEach((x) => x.fn());
      }
    }
    this.dying = this.dying.filter((r) => now - r.leaveAt < 900);
    if (this.boundsDirty) this.computeBounds();
    const kz = 1 - Math.exp(-dt * 3.4);
    this.cam.z += (this.goal.z - this.cam.z) * kz;
    this.cam.x += (this.goal.x - this.cam.x) * kz;
    this.cam.y += (this.goal.y - this.cam.y) * kz;
    this.tod += (this.todGoal - this.tod) * (1 - Math.exp(-dt * 2.2));
    const hit = this.pick();
    this.hov = hit ? { island: hit.island, cell: hit.cell } : null;
    this.canvas.style.cursor = hit ? "pointer" : "default";
    let builds = 0;
    for (const r of this.islands) {
      const kp = 1 - Math.exp(-dt * 9);
      r.pos.x += (r.tgt.x - r.pos.x) * (1 - Math.exp(-dt * 2.6));
      r.pos.y += (r.tgt.y - r.pos.y) * (1 - Math.exp(-dt * 2.6));
      r.hover += ((this.hov?.island === r.idx ? 1 : 0) - r.hover) * kp;
      r.sel += ((this.selected === r.idx ? 1 : 0) - r.sel) * kp;
      for (let i = 0; i < r.n; i++) {
        const o = r.occ[i];
        if (!o) continue;
        builds++;
        const tgt = this.hov && this.hov.island === r.idx && this.hov.cell === i ? 1 : 0;
        if (o.hov !== tgt) o.hov += (tgt - o.hov) * kp;
        if (Math.abs(o.hov - tgt) < 0.01) o.hov = tgt;
      }
      // settle tiles → rebuild the cached layer (throttled)
      let need = r.dirty;
      if (!need && r.pending.length) {
        for (const i of r.pending) {
          if (i < r.n && !r.inLayer[i] && now >= r.spawnAt[i] + DUR_TILE) {
            need = true;
            break;
          }
        }
      }
      if (need && (!r.layer || now - r.lastBuild > 110 || r.dirty)) this.rebuildLayer(r, now);
    }
    this.totalBuild = builds;
    this.particles = this.particles.filter((p) => now - p.t0 < p.life);
    this.texts = this.texts.filter((t) => now - t.t0 < 1900);
    if (this.particles.length > 600) this.particles.splice(0, this.particles.length - 600);
    this.budget = this.q === 0 ? 2 : 4;
  }

  private sprite(r: RI, o: Occ, tier: number): Sprite | null {
    let sp = getSprite(r.idx, o.kind, tier, o.seed, false);
    if (!sp && this.budget > 0) {
      this.budget--;
      sp = getSprite(r.idx, o.kind, tier, o.seed, true);
    }
    return sp;
  }

  /* ───────────── rendering ───────────── */
  private render(now: number) {
    const c = this.c;
    const { W, H, dpr } = this;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.drawSea(c, now);
    const z = this.cam.z;
    const cx = this.pad.l + (W - this.pad.l - this.pad.r) / 2;
    const cy = this.pad.t + (H - this.pad.t - this.pad.b) / 2;
    const tx = cx - this.cam.x * z;
    const ty = cy - this.cam.y * z;
    c.setTransform(dpr * z, 0, 0, dpr * z, dpr * tx, dpr * ty);
    // viewport in world units
    const vx0 = -tx / z;
    const vy0 = -ty / z;
    const vx1 = vx0 + W / z;
    const vy1 = vy0 + H / z;

    if (this.q >= 1) this.drawGlints(c, now, vx0, vy0, vx1, vy1);
    this.glowN = 0;

    // ships behind
    const ships = this.q === 0 ? 0 : Math.min(5, 1 + Math.floor(this.totalTiles / 70));
    const shipPos: { x: number; y: number; a: number; i: number; front: boolean }[] = [];
    for (let i = 0; i < ships; i++) {
      const a = now * 0.00004 * (i % 2 ? -1 : 1) * (1 - i * 0.1) + (i / Math.max(1, ships)) * 6.28 + 1.2;
      const px = this.shipCenter.x + Math.cos(a) * this.shipCenter.rx * (1 + (i % 3) * 0.08);
      const py = this.shipCenter.y + Math.sin(a) * this.shipCenter.ry * (1 + (i % 3) * 0.08);
      const sx = (px - py) * 32;
      const sy = (px + py) * 16;
      shipPos.push({ x: sx, y: sy, a: a + (i % 2 ? -Math.PI / 2 : Math.PI / 2), i, front: Math.sin(a) + Math.cos(a) > 0 });
    }
    shipPos.filter((s) => !s.front).forEach((s) => this.drawShip(c, s.x, s.y, s.a, s.i, now));

    // islands + bridges, back to front
    type Item = { k: number; r?: RI; b?: BridgeRT };
    const items: Item[] = [];
    for (const r of this.islands) items.push({ k: r.pos.x + r.pos.y, r });
    for (const r of this.dying) items.push({ k: r.pos.x + r.pos.y, r });
    for (const b of this.bridges) {
      const A = this.islands[b.a];
      const B = this.islands[b.b];
      if (!A || !B) continue;
      const ca = A.cells[b.ai];
      const cb = B.cells[b.bi];
      items.push({ k: (A.pos.x + A.pos.y + ca.x + ca.y + B.pos.x + B.pos.y + cb.x + cb.y) / 2 + 0.6, b });
    }
    items.sort((a, b) => a.k - b.k);
    for (const it of items) {
      if (it.r) this.drawIsland(c, it.r, now, vx0, vy0, vx1, vy1);
      else if (it.b) this.drawBridge(c, it.b, now);
    }

    shipPos.filter((s) => s.front).forEach((s) => this.drawShip(c, s.x, s.y, s.a, s.i, now));
    this.drawParticles(c, now);
    if (this.q >= 1 && !this.reduced) this.drawBirds(c, now);

    // time of day tint
    this.drawTint(c, now, dpr, tx, ty, z);

    // screen-space UI
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.drawLabels(c, now, tx, ty, z);
    this.drawTexts(c, now, tx, ty, z);
    this.drawTooltip(c, now);
  }

  private seaColors() {
    const t = this.tod;
    const a = t < 0.5 ? SEA.day : SEA.dusk;
    const b = t < 0.5 ? SEA.dusk : SEA.night;
    const k = t < 0.5 ? t * 2 : (t - 0.5) * 2;
    return [mix(a[0], b[0], k), mix(a[1], b[1], k)];
  }
  private tintColor() {
    const t = this.tod;
    return t < 0.5 ? mix(TINT.day, TINT.dusk, t * 2) : mix(TINT.dusk, TINT.night, (t - 0.5) * 2);
  }

  private drawSea(c: CanvasRenderingContext2D, now: number) {
    const { W, H } = this;
    const [c0, c1] = this.seaColors();
    const g = c.createRadialGradient(W * 0.5, H * 0.52, 20, W * 0.5, H * 0.52, Math.max(W, H) * 0.75);
    g.addColorStop(0, c0);
    g.addColorStop(1, c1);
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
    // slow light shafts
    if (this.q >= 1) {
      c.save();
      c.globalCompositeOperation = "lighter";
      for (let i = 0; i < 3; i++) {
        const x = W * (0.2 + i * 0.3) + Math.sin(now * 0.0002 + i * 2) * 40;
        const gg = c.createLinearGradient(x, 0, x + 120, H);
        gg.addColorStop(0, `rgba(160,230,255,${0.05 * (1 - this.tod * 0.8)})`);
        gg.addColorStop(1, "rgba(160,230,255,0)");
        c.fillStyle = gg;
        c.beginPath();
        c.moveTo(x, 0);
        c.lineTo(x + 140, 0);
        c.lineTo(x + 40, H);
        c.lineTo(x - 140, H);
        c.closePath();
        c.fill();
      }
      c.restore();
    }
  }

  private drawGlints(c: CanvasRenderingContext2D, now: number, x0: number, y0: number, x1: number, y1: number) {
    c.lineCap = "round";
    const n = this.q >= 2 ? this.glints.length : 70;
    const alphaBase = 0.28 * (1 - this.tod * 0.55);
    for (let i = 0; i < n; i++) {
      const g = this.glints[i];
      if (g.x < x0 - 30 || g.x > x1 + 30 || g.y < y0 - 30 || g.y > y1 + 30) continue;
      const ph = ((now * 0.00055 * g.s + g.p) % 3) / 3;
      const a = Math.sin(ph * Math.PI) * alphaBase;
      if (a < 0.01) continue;
      c.strokeStyle = `rgba(210,245,255,${a})`;
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(g.x - g.l * ph, g.y);
      c.lineTo(g.x + g.l * (1 - ph) * 0.6, g.y);
      c.stroke();
    }
  }

  private drawShip(c: CanvasRenderingContext2D, x: number, y: number, a: number, i: number, now: number) {
    const bob = Math.sin(now * 0.002 + i) * 1.4;
    const dir = Math.cos(a) - Math.sin(a) >= 0 ? 1 : -1;
    c.save();
    c.translate(x, y + bob);
    c.scale(dir, 1);
    // wake
    c.strokeStyle = "rgba(255,255,255,.28)";
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(-14, 4);
    c.quadraticCurveTo(-32, 7, -52, 5);
    c.moveTo(-10, 6);
    c.quadraticCurveTo(-28, 11, -44, 10);
    c.stroke();
    c.fillStyle = "rgba(0,10,25,.25)";
    c.beginPath();
    c.ellipse(0, 7, 18, 4, 0, 0, 7);
    c.fill();
    // hull
    c.beginPath();
    c.moveTo(-16, -1);
    c.lineTo(16, -1);
    c.lineTo(11, 7);
    c.lineTo(-11, 7);
    c.closePath();
    c.fillStyle = "#7a4a2a";
    c.fill();
    c.strokeStyle = "rgba(20,10,30,.4)";
    c.lineWidth = 0.9;
    c.stroke();
    c.fillStyle = "#a5693b";
    c.fillRect(-14, -1, 28, 2.4);
    // mast + sails
    c.strokeStyle = "#4a2f1d";
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(0, -1);
    c.lineTo(0, -26);
    c.stroke();
    const th = THEMES[i % THEMES.length];
    c.beginPath();
    c.moveTo(1, -24);
    c.quadraticCurveTo(15 + Math.sin(now * 0.003 + i) * 1.5, -15, 11, -5);
    c.lineTo(1, -5);
    c.closePath();
    c.fillStyle = "#fbf4e2";
    c.fill();
    c.stroke();
    c.beginPath();
    c.moveTo(-1, -22);
    c.quadraticCurveTo(-10, -14, -9, -6);
    c.lineTo(-1, -6);
    c.closePath();
    c.fillStyle = th.banner;
    c.fill();
    c.stroke();
    c.restore();
  }

  private drawBirds(c: CanvasRenderingContext2D, now: number) {
    c.strokeStyle = "rgba(255,255,255,.55)";
    c.lineWidth = 1.3;
    for (let i = 0; i < 4; i++) {
      const t = ((now * 0.00003 * (1 + i * 0.2) + i * 0.27) % 1);
      const x = lerp(this.cam.x - 700 / this.cam.z, this.cam.x + 700 / this.cam.z, t);
      const y = this.cam.y - (260 + i * 40) / this.cam.z + Math.sin(t * 9 + i) * 14;
      const f = Math.sin(now * 0.012 + i * 2) * 3;
      c.beginPath();
      c.moveTo(x - 6, y - f);
      c.quadraticCurveTo(x - 2, y - 3, x, y);
      c.quadraticCurveTo(x + 2, y - 3, x + 6, y - f);
      c.stroke();
    }
  }

  private drawTint(c: CanvasRenderingContext2D, now: number, dpr: number, tx: number, ty: number, z: number) {
    // glows (additive, over the tint so lights actually light things up)
    if (this.tod > 0.02) {
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.globalCompositeOperation = "multiply";
      c.fillStyle = this.tintColor();
      c.fillRect(0, 0, this.W, this.H);
      c.globalCompositeOperation = "source-over";
    }
    c.setTransform(dpr * z, 0, 0, dpr * z, dpr * tx, dpr * ty);
    if (this.q >= 1) {
      c.globalCompositeOperation = "lighter";
      const night = this.tod;
      const pulse = 0.82 + Math.sin(now * 0.004) * 0.18;
      for (let k = 0; k < this.glowN; k++) {
        const g = this.glowPool[k];
        const m = g.o;
        const sp = m.sp;
        if (!sp) continue;
        const meta = sp.meta;
        for (const gl of meta.glow) {
          const a = (0.16 + night * 0.7) * pulse * g.alpha;
          const r = gl.r * g.sc * (1 + night * 0.7);
          c.globalAlpha = Math.min(1, a);
          c.drawImage(glowSprite(gl.col), g.x + gl.x * g.sc - r, g.y + gl.y * g.sc - r, r * 2, r * 2);
        }
        if (night > 0.08) {
          for (const L of meta.lights) {
            c.globalAlpha = Math.min(1, night * 1.2) * g.alpha;
            const r = L.r * 1.6 * g.sc;
            c.drawImage(glowSprite("#ffc861"), g.x + L.x * g.sc - r, g.y + L.y * g.sc - r, r * 2, r * 2);
            c.fillStyle = "#ffdf8a";
            c.fillRect(g.x + (L.x - 1.4) * g.sc, g.y + (L.y - 2) * g.sc, 2.8 * g.sc, 4 * g.sc);
          }
        }
      }
      c.globalAlpha = 1;
      c.globalCompositeOperation = "source-over";
    }
  }

  private drawIsland(c: CanvasRenderingContext2D, r: RI, now: number, vx0: number, vy0: number, vx1: number, vy1: number) {
    const e = this.vis(r, now);
    if (e <= 0.002 || !r.layer) return;
    const [ox, oy] = this.origin(r);
    // cull
    if (ox + r.lx + r.lw < vx0 - 50 || ox + r.lx > vx1 + 50 || oy + r.ly + r.lh < vy0 - 200 || oy + r.ly - 200 > vy1 + 50) {
      return;
    }
    const lift = r.hover * 4 + r.sel * 3;
    const ent = 1 - Math.min(1, e);
    const sc = 0.8 + 0.2 * Math.min(1, e);
    const leaving = r.leaveAt > 0;
    c.save();
    c.translate(ox, oy - lift + ent * 70 + (leaving ? (1 - e) * 40 : 0));
    c.scale(sc, sc);
    c.globalAlpha = clamp(e * 1.5, 0, 1);

    // selected aura
    if (r.sel > 0.01 && this.q >= 1) {
      const pr = 0.75 + Math.sin(now * 0.003) * 0.25;
      const rad = (Math.sqrt(r.n) * 38 + 80) * (1 + 0.04 * pr);
      const g = c.createRadialGradient(r.cx, r.top * 0.5 + r.bottom * 0.5 + 8, 10, r.cx, r.top * 0.5 + r.bottom * 0.5 + 8, rad);
      g.addColorStop(0, rgba(r.th.ui, 0.26 * r.sel * pr));
      g.addColorStop(1, rgba(r.th.ui, 0));
      c.save();
      c.scale(1, 0.55);
      c.fillStyle = g;
      c.beginPath();
      c.arc(r.cx, (r.top * 0.5 + r.bottom * 0.5 + 8) / 0.55, rad, 0, 7);
      c.fill();
      c.restore();
    }
    c.drawImage(r.layer, r.lx, r.ly, r.lw, r.lh);
    // animated foam on the shoreline
    if (r.foam && this.q >= 1) {
      c.save();
      c.setLineDash([9, 13]);
      c.lineDashOffset = -now * 0.012;
      c.strokeStyle = `rgba(255,255,255,${0.32 - this.tod * 0.12})`;
      c.lineWidth = 2;
      c.lineCap = "round";
      c.stroke(r.foam);
      if (this.q >= 2 && this.cam.z > 0.3) {
        c.setLineDash([4, 22]);
        c.lineDashOffset = now * 0.016;
        c.strokeStyle = "rgba(255,255,255,.2)";
        c.lineWidth = 1.2;
        c.translate(0, 3);
        c.stroke(r.foam);
      }
      c.restore();
    }

    const landing = r.landing;
    const inL = r.inLayer;
    const lod = this.cam.z < 0.4 || this.q === 0;
    for (const i of r.order) {
      if (i >= r.n) continue;
      const cell = r.cells[i];
      const sa = r.spawnAt[i];
      if (now < sa) continue;
      const [sx, sy] = this.cellXY(cell);
      // tile still animating in
      if (!inL[i]) {
        const p = clamp((now - sa) / DUR_TILE, 0, 1);
        const k = easeOutBack(p);
        c.save();
        c.translate(sx, sy + (1 - k) * 34);
        const s = 0.5 + 0.5 * Math.min(1, k);
        c.scale(s, s);
        c.globalAlpha *= Math.min(1, p * 3);
        this.drawTile(c, r, cell, 0, 0, (j) => j >= 0 && j < r.n && (inL[j] === 1 || now >= r.spawnAt[j] + 0));
        c.restore();
      }
      const o = r.occ[i];
      if (!o) continue;
      if (landing.has(i)) continue;
      this.drawOcc(c, r, o, i, sx, sy, now, lod);
    }
    c.restore();
  }

  private drawOcc(c: CanvasRenderingContext2D, r: RI, o: Occ, ci: number, sx: number, sy: number, now: number, lod: boolean) {
    const p = (now - o.spawnAt) / 800;
    if (p <= 0) return;
    if (!o.sp) o.sp = this.sprite(r, o, o.tier);
    const sp = o.sp;
    if (!sp) {
      if (o.psp) {
        c.save();
        c.translate(sx, sy);
        c.drawImage(o.psp.cv, o.psp.ox, o.psp.oy, o.psp.w, o.psp.h);
        c.restore();
      }
      return;
    }
    if (!o.dust && p > 0.02) {
      o.dust = true;
      if (this.q > 0 && p < 0.5) {
        const [ox, oy] = this.origin(r);
        const t = performance.now();
        for (let k = 0; k < 4; k++) {
          const a = Math.random() * 6.28;
          this.particles.push({ x: ox + sx, y: oy + sy + 6, vx: Math.cos(a) * 22, vy: -10 - Math.random() * 16, g: 20, t0: t, life: 650, size: 3 + Math.random() * 3, color: "rgba(235,225,205,.7)", kind: 0 });
        }
      }
    }
    let sY = 1;
    let sX = 1;
    let alpha = 1;
    if (p < 1) {
      const el = easeOutElastic(clamp(p, 0, 1));
      sY = Math.max(0.01, el);
      sX = 0.65 + 0.35 * Math.min(1, el);
      alpha = clamp(p * 5, 0, 1);
    }
    const lift = o.hov * 5 + (this.clickPulse && this.clickPulse.island === r.idx && this.clickPulse.cell === ci ? Math.max(0, 1 - (now - this.clickPulse.t) / 500) * Math.sin((now - this.clickPulse.t) * 0.02) * 4 : 0);
    // tier-up transition
    const tp = o.tierAt ? (now - o.tierAt) / 650 : 1;
    c.save();
    c.translate(sx, sy - lift);
    c.globalAlpha *= alpha;
    if (tp < 1 && o.psp) {
      if (tp < 0) {
        // not yet: still show old
        c.scale(sX, sY);
        c.drawImage(o.psp.cv, o.psp.ox, o.psp.oy, o.psp.w, o.psp.h);
        c.restore();
        return;
      }
      const fo = 1 - clamp(tp * 1.8, 0, 1);
      if (fo > 0) {
        c.save();
        c.globalAlpha *= fo;
        c.scale(1 + (1 - fo) * 0.08, 1 + (1 - fo) * 0.12);
        c.drawImage(o.psp.cv, o.psp.ox, o.psp.oy, o.psp.w, o.psp.h);
        c.restore();
      }
      const k = easeOutBack(clamp(tp, 0, 1));
      c.globalAlpha *= clamp(tp * 2.4, 0, 1);
      c.scale(0.7 + 0.3 * k, 0.55 + 0.45 * k);
      c.drawImage(sp.cv, sp.ox, sp.oy, sp.w, sp.h);
      c.restore();
      return;
    }
    if (tp >= 1 && o.psp) o.psp = null;
    c.scale(sX, sY);
    c.drawImage(sp.cv, sp.ox, sp.oy, sp.w, sp.h);
    // living details
    if (!lod && sY > 0.96) this.drawMeta(c, sp, now, ci + r.idx * 200);
    c.restore();
    if (this.q >= 1 && this.glowN < 2000 && (sp.meta.glow.length || sp.meta.lights.length)) {
      let g = this.glowPool[this.glowN];
      if (!g) {
        g = { x: 0, y: 0, sc: 1, o, alpha: 1 };
        this.glowPool[this.glowN] = g;
      }
      this.glowN++;
      this.pushGlowWorld(g, c, sx, sy - lift, o, alpha * c.globalAlpha);
    }
  }

  /** store the glow anchor in world coordinates (ctx currently is island-space) */
  private pushGlowWorld(g: { x: number; y: number; sc: number; o: Occ; alpha: number }, c: CanvasRenderingContext2D, sx: number, sy: number, o: Occ, alpha: number) {
    const m = c.getTransform();
    const z = this.cam.z * this.dpr;
    // island space → world: world = (device - dpr*t) / (dpr*z)   (island transform has uniform scale `a`)
    const cx = this.pad.l + (this.W - this.pad.l - this.pad.r) / 2;
    const cy = this.pad.t + (this.H - this.pad.t - this.pad.b) / 2;
    const tx = cx - this.cam.x * this.cam.z;
    const ty = cy - this.cam.y * this.cam.z;
    const s = m.a / z;
    g.x = (m.e - this.dpr * tx) / z + sx * s;
    g.y = (m.f - this.dpr * ty) / z + sy * s;
    g.sc = s;
    g.o = o;
    g.alpha = alpha;
  }

  private drawMeta(c: CanvasRenderingContext2D, sp: Sprite, now: number, seed: number) {
    const m = sp.meta;
    const t = now * 0.001;
    if (m.blades) {
      const b = m.blades;
      c.save();
      c.translate(b.x, b.y);
      c.rotate(t * 0.9 + seed);
      for (let k = 0; k < b.n; k++) {
        c.rotate((Math.PI * 2) / b.n);
        c.fillStyle = "#6b4a2d";
        c.fillRect(0, -1, b.r, 2);
        c.fillStyle = b.col;
        c.strokeStyle = "rgba(60,40,30,.5)";
        c.lineWidth = 0.7;
        c.beginPath();
        c.rect(b.r * 0.22, -b.r * 0.2, b.r * 0.76, b.r * 0.18);
        c.fill();
        c.stroke();
      }
      c.restore();
    }
    for (const f of m.flags) {
      const w = 9 * f.s;
      const h = 5.5 * f.s;
      const ph = t * 4 + f.x * 0.2 + seed;
      c.beginPath();
      c.moveTo(f.x, f.y - h);
      c.bezierCurveTo(f.x + w * 0.35, f.y - h + Math.sin(ph) * 1.6, f.x + w * 0.7, f.y - h - Math.sin(ph + 1) * 1.6, f.x + w, f.y - h * 0.5 + Math.sin(ph + 2) * 1.2);
      c.bezierCurveTo(f.x + w * 0.7, f.y - Math.sin(ph) * 1.4, f.x + w * 0.35, f.y + Math.sin(ph + 1) * 1.4, f.x, f.y);
      c.closePath();
      c.fillStyle = f.col;
      c.fill();
      c.strokeStyle = "rgba(20,10,30,.35)";
      c.lineWidth = 0.7;
      c.stroke();
    }
    if (this.q >= 2 && this.cam.z > 0.6) {
      for (const s of m.smoke) {
        for (let k = 0; k < 3; k++) {
          const ph = (t * 0.32 + k / 3 + s.x * 0.013 + seed * 0.07) % 1;
          const a = (1 - ph) * 0.34 * (1 - this.tod * 0.3);
          c.fillStyle = s.col ? `rgba(90,90,100,${a})` : `rgba(235,235,240,${a})`;
          c.beginPath();
          c.arc(s.x + ph * 10 + Math.sin(ph * 6 + k) * 2, s.y - ph * 30, 1.6 + ph * 5, 0, 7);
          c.fill();
        }
      }
    }
  }

  private drawBridge(c: CanvasRenderingContext2D, b: BridgeRT, now: number) {
    const A = this.islands[b.a];
    const B = this.islands[b.b];
    if (!A || !B) return;
    const va = this.vis(A, now);
    const vb = this.vis(B, now);
    const prog = easeOutCubic(clamp((now - b.born) / 900, 0, 1));
    if (prog <= 0 || va < 0.5 || vb < 0.5) return;
    const ca = A.cells[b.ai];
    const cb = B.cells[b.bi];
    const ax = A.pos.x + ca.x;
    const ay = A.pos.y + ca.y;
    const bx = B.pos.x + cb.x;
    const by = B.pos.y + cb.y;
    const len = Math.hypot(bx - ax, by - ay);
    if (len < 0.01) return;
    const dx = (bx - ax) / len;
    const dy = (by - ay) / len;
    const nx = -dy;
    const ny = dx;
    const P = (u: number, v: number, z: number): [number, number] => [(u - v) * 32, (u + v) * 16 - z];
    const n = Math.max(4, Math.round(len * 5));
    const visible = Math.floor(n * prog);
    const wood = ["#c79a62", "#b88955"];
    // under-deck shadow
    c.save();
    c.globalAlpha = 0.18;
    c.strokeStyle = "#000";
    c.lineWidth = 7;
    const s0 = P(ax, ay, -12);
    const s1 = P(ax + dx * len * prog, ay + dy * len * prog, -12);
    c.beginPath();
    c.moveTo(s0[0], s0[1]);
    c.lineTo(s1[0], s1[1]);
    c.stroke();
    c.restore();
    const pts: { u: number; v: number; z: number }[] = [];
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      pts.push({ u: ax + dx * len * t, v: ay + dy * len * t, z: Math.sin(t * Math.PI) * 4 });
    }
    // planks
    const hw = 0.19;
    for (let k = 0; k < Math.min(visible, n); k++) {
      const p0 = pts[k];
      const p1 = pts[k + 1];
      const q = [P(p0.u + nx * hw, p0.v + ny * hw, p0.z), P(p1.u + nx * hw, p1.v + ny * hw, p1.z), P(p1.u - nx * hw, p1.v - ny * hw, p1.z), P(p0.u - nx * hw, p0.v - ny * hw, p0.z)];
      c.beginPath();
      c.moveTo(q[0][0], q[0][1] + 3);
      c.lineTo(q[1][0], q[1][1] + 3);
      c.lineTo(q[2][0], q[2][1] + 3);
      c.lineTo(q[3][0], q[3][1] + 3);
      c.fillStyle = "#6e4a2b";
      c.fill();
      c.beginPath();
      q.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.closePath();
      c.fillStyle = wood[k % 2];
      c.fill();
      c.strokeStyle = "rgba(60,30,10,.4)";
      c.lineWidth = 0.8;
      c.stroke();
    }
    // rails + posts
    c.lineCap = "round";
    for (const side of [1, -1]) {
      c.beginPath();
      for (let k = 0; k <= Math.min(visible, n); k++) {
        const p = pts[k];
        const [x, y] = P(p.u + nx * hw * side, p.v + ny * hw * side, p.z + 6);
        k ? c.lineTo(x, y) : c.moveTo(x, y);
      }
      c.strokeStyle = "#5b3a20";
      c.lineWidth = 1.5;
      c.stroke();
      for (let k = 0; k <= Math.min(visible, n); k += 2) {
        const p = pts[k];
        const a = P(p.u + nx * hw * side, p.v + ny * hw * side, p.z);
        const bb = P(p.u + nx * hw * side, p.v + ny * hw * side, p.z + 7);
        c.beginPath();
        c.moveTo(a[0], a[1]);
        c.lineTo(bb[0], bb[1]);
        c.strokeStyle = "#4a2f1a";
        c.lineWidth = 2;
        c.stroke();
      }
    }
    // end gates with banners (appear when the bridge is complete)
    if (prog > 0.95) {
      const ends: [{ u: number; v: number }, RI][] = [[pts[0], A], [pts[n], B]];
      ends.forEach(([p, ri], ei) => {
        const [x, y] = P(p.u, p.v, 6);
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x, y - 22);
        c.strokeStyle = "#4a3a2e";
        c.lineWidth = 1.6;
        c.stroke();
        const w = 9;
        const ph = now * 0.004 + ei * 2;
        c.beginPath();
        c.moveTo(x, y - 22);
        c.bezierCurveTo(x + 3, y - 22 + Math.sin(ph) * 1.5, x + 6, y - 22 - Math.sin(ph + 1) * 1.5, x + w, y - 19 + Math.sin(ph + 2));
        c.lineTo(x + w, y - 14);
        c.bezierCurveTo(x + 6, y - 14 + Math.sin(ph) * 1.4, x + 3, y - 15, x, y - 14);
        c.closePath();
        c.fillStyle = ri.th.banner;
        c.fill();
        c.strokeStyle = "rgba(20,10,30,.35)";
        c.lineWidth = 0.7;
        c.stroke();
      });
    }
  }

  private drawParticles(c: CanvasRenderingContext2D, now: number) {
    for (const p of this.particles) {
      const t = (now - p.t0) / 1000;
      const k = (now - p.t0) / p.life;
      if (p.kind === 3) {
        const rr = p.size + k * 70;
        c.strokeStyle = rgba(p.color.startsWith("#") ? p.color : "#ffffff", (1 - k) * 0.7);
        c.lineWidth = 2.4 * (1 - k) + 0.4;
        c.beginPath();
        c.ellipse(p.x, p.y, rr, rr * 0.5, 0, 0, 7);
        c.stroke();
        continue;
      }
      const x = p.x + p.vx * t;
      const y = p.y + p.vy * t + 0.5 * p.g * t * t;
      if (p.kind === 0) {
        c.globalAlpha = (1 - k) * 0.8;
        c.fillStyle = p.color;
        c.beginPath();
        c.arc(x, y, p.size * (0.6 + k), 0, 7);
        c.fill();
      } else if (p.kind === 1) {
        c.globalAlpha = 1 - k;
        c.fillStyle = p.color;
        const s = p.size * (1 - k * 0.5);
        c.beginPath();
        c.moveTo(x, y - s * 2);
        c.lineTo(x + s * 0.6, y - s * 0.6);
        c.lineTo(x + s * 2, y);
        c.lineTo(x + s * 0.6, y + s * 0.6);
        c.lineTo(x, y + s * 2);
        c.lineTo(x - s * 0.6, y + s * 0.6);
        c.lineTo(x - s * 2, y);
        c.lineTo(x - s * 0.6, y - s * 0.6);
        c.closePath();
        c.fill();
      } else {
        c.globalAlpha = clamp(1 - (k - 0.7) / 0.3, 0, 1);
        c.fillStyle = p.color;
        c.save();
        c.translate(x, y);
        c.rotate(t * 7 + p.size);
        c.fillRect(-p.size, -p.size * 0.5, p.size * 2, p.size);
        c.restore();
      }
    }
    c.globalAlpha = 1;
  }

  /* ───────────── screen-space overlays ───────────── */
  private proj(wx: number, wy: number, tx: number, ty: number, z: number): [number, number] {
    return [wx * z + tx, wy * z + ty];
  }

  private pill(c: CanvasRenderingContext2D, x: number, y: number, title: string, sub: string, color: string, emph: number, alpha = 1) {
    c.save();
    c.globalAlpha = alpha;
    c.font = "800 12px Nunito, system-ui, sans-serif";
    const w1 = c.measureText(title).width;
    c.font = "800 10px Nunito, system-ui, sans-serif";
    const w2 = sub ? c.measureText(sub).width + 14 : 0;
    const W = w1 + w2 + 24;
    const H = 24;
    const sc = 1 + emph * 0.06;
    c.translate(x, y);
    c.scale(sc, sc);
    const rx = -W / 2;
    c.beginPath();
    c.roundRect(rx, -H / 2, W, H, 12);
    c.fillStyle = `rgba(20,23,29,${0.78 + emph * 0.14})`;
    c.shadowColor = "rgba(0,0,0,.4)";
    c.shadowBlur = 10;
    c.shadowOffsetY = 3;
    c.fill();
    c.shadowColor = "transparent";
    c.lineWidth = 1.5;
    c.strokeStyle = rgba(color, 0.35 + emph * 0.55);
    c.stroke();
    c.beginPath();
    c.arc(rx + 11, 0, 3.4, 0, 7);
    c.fillStyle = color;
    c.fill();
    c.fillStyle = "#eef0f4";
    c.textBaseline = "middle";
    c.font = "800 12px Nunito, system-ui, sans-serif";
    c.fillText(title, rx + 19, 0.5);
    if (sub) {
      c.font = "800 10px Nunito, system-ui, sans-serif";
      const bx = rx + 19 + w1 + 7;
      c.beginPath();
      c.roundRect(bx, -8, w2 - 3, 16, 8);
      c.fillStyle = rgba(color, 0.2);
      c.fill();
      c.fillStyle = color;
      c.fillText(sub, bx + 6, 0.5);
    }
    c.restore();
  }

  private drawLabels(c: CanvasRenderingContext2D, now: number, tx: number, ty: number, z: number) {
    for (const r of this.islands) {
      const e = this.vis(r, now);
      if (e < 0.7 || r.n === 0) continue;
      const [ox, oy] = this.origin(r);
      const [x, y] = this.proj(ox + r.cx, oy + r.bottom + 58, tx, ty, z);
      const emph = Math.max(r.hover, r.sel);
      this.pill(c, x, y - r.hover * 3, r.th.name, `Lv ${r.level}`, r.th.ui, emph, clamp((e - 0.7) * 3.3, 0, 1) * (0.78 + emph * 0.22));
    }
  }

  private drawTexts(c: CanvasRenderingContext2D, now: number, tx: number, ty: number, z: number) {
    for (const t of this.texts) {
      const r = this.islands[t.island];
      if (!r) continue;
      const k = (now - t.t0) / 1900;
      const [ox, oy] = this.origin(r);
      const [x, y] = this.proj(ox + r.cx, oy + r.top - 30, tx, ty, z);
      const a = k < 0.12 ? k / 0.12 : 1 - clamp((k - 0.55) / 0.45, 0, 1);
      c.save();
      c.globalAlpha = a;
      c.font = "900 20px Nunito, system-ui, sans-serif";
      c.textAlign = "center";
      c.lineWidth = 5;
      c.strokeStyle = "rgba(10,12,18,.8)";
      c.lineJoin = "round";
      const yy = y - easeOutCubic(k) * 54;
      const s = 0.8 + Math.min(1, k * 6) * 0.2 + (k < 0.15 ? Math.sin(k * 20) * 0.08 : 0);
      c.translate(x, yy);
      c.scale(s, s);
      c.strokeText(t.text, 0, 0);
      c.fillStyle = t.color;
      c.fillText(t.text, 0, 0);
      c.restore();
    }
  }

  private tip = { a: 0, text: "", sub: "", color: "#fff", x: 0, y: 0, tier: 0, max: 5 };
  private drawTooltip(c: CanvasRenderingContext2D, _now: number) {
    const tp = this.tip;
    const h = this.hov;
    let show = false;
    if (h) {
      const r = this.islands[h.island];
      const o = r?.occ[h.cell];
      const cell = r?.cells[h.cell];
      if (r && o && cell && SPRITE_KINDS.has(cell.kind)) {
        tp.text = occupantName(r.th, o.kind, o.tier);
        tp.sub = `${r.th.name} · tier ${o.tier}`;
        tp.color = r.th.ui;
        tp.tier = o.tier;
        tp.max = o.kind === "tree" || o.kind === "rock" || o.kind === "bush" ? 3 : 5;
        show = true;
      } else if (r && cell) {
        tp.text = r.th.name;
        tp.sub = `${r.th.subject} · ${r.lectures} lectures`;
        tp.color = r.th.ui;
        tp.tier = 0;
        tp.max = 0;
        show = true;
      }
    }
    tp.a += ((show ? 1 : 0) - tp.a) * 0.22;
    if (show) {
      tp.x += (this.ptr.x - tp.x) * (tp.a < 0.3 ? 1 : 0.35);
      tp.y += (this.ptr.y - tp.y) * (tp.a < 0.3 ? 1 : 0.35);
    }
    if (tp.a < 0.02) return;
    c.save();
    c.globalAlpha = tp.a;
    c.font = "800 13px Nunito, system-ui, sans-serif";
    const w = Math.max(c.measureText(tp.text).width, (c.font = "700 11px Nunito, system-ui, sans-serif", c.measureText(tp.sub).width)) + 24;
    const H = tp.max ? 52 : 42;
    let x = tp.x + 16;
    let y = tp.y - H - 10 + (1 - tp.a) * 6;
    if (x + w > this.W - 8) x = tp.x - w - 16;
    if (y < 8) y = tp.y + 18;
    c.translate(x, y);
    c.beginPath();
    c.roundRect(0, 0, w, H, 12);
    c.fillStyle = "rgba(20,23,29,.94)";
    c.shadowColor = "rgba(0,0,0,.5)";
    c.shadowBlur = 16;
    c.shadowOffsetY = 5;
    c.fill();
    c.shadowColor = "transparent";
    c.strokeStyle = rgba(tp.color, 0.55);
    c.lineWidth = 1.5;
    c.stroke();
    c.textBaseline = "top";
    c.fillStyle = "#eef0f4";
    c.font = "800 13px Nunito, system-ui, sans-serif";
    c.fillText(tp.text, 12, 9);
    c.fillStyle = "#8b92a1";
    c.font = "700 11px Nunito, system-ui, sans-serif";
    c.fillText(tp.sub, 12, 26);
    if (tp.max) {
      for (let i = 0; i < tp.max; i++) {
        c.beginPath();
        c.roundRect(12 + i * 15, 42, 12, 4, 2);
        c.fillStyle = i < tp.tier ? tp.color : "#343a46";
        c.fill();
      }
    }
    c.restore();
  }
}

void rgb;
