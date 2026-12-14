import { COURSES, courseById, type Palette } from "../curriculum";
import type { TileDTO } from "../types";
import { ISLAND_RADIUS, frontier, hash2, islandCenter, key, levelAt, toGrid } from "../world";
import { HH, HW, clamp, easeInOut, easeOutBack, lerp, mix, rgba, shade } from "./color";
import { SPRITES, SPRITE_H, box, disc, poly, px, type Light, type S } from "./sprites";

const LV = 7;
const BASE = 9;
const DEPTH = 16;
const DECK = BASE - 1;

export type Tool = { mode: "explore" | "build" | "demolish" | "expand"; building: string | null; ok: boolean };
export type HoverInfo = { kind: "tile" | "ghost"; x: number; y: number; sx: number; sy: number; tile?: TileDTO; island?: string };
export type TourStep = { title: string; sub: string } | null;
export type EngineOptions = {
  interactive: boolean;
  showFog?: boolean;
  onHover?: (h: HoverInfo | null) => void;
  onClick?: (h: HoverInfo) => void;
  onTour?: (s: TourStep) => void;
  onInteract?: () => void;
};

type RT = {
  x: number; y: number; island: string; kind: "land" | "bridge"; building: string | null;
  pal: Palette; level: number; z: number; depth: number; sx: number; sy: number;
  lift: number; vel: number; target: number; pend: number; applyAt: number;
  spawnAt: number; popAt: number; fx: boolean;
  beach: boolean; nx: RT | null; ny: RT | null; wx: boolean; wy: boolean;
  conn: [boolean, boolean, boolean, boolean];
  deco: string | null; seed: number; top: string; lipL: string; lipR: string; rockL: string; rockR: string; under: string;
};

type Particle = { x: number; y: number; vx: number; vy: number; g: number; t0: number; life: number; size: number; color: string; rect: boolean };
type Ripple = { x: number; y: number; t0: number; color: string };
type Ghost = { x: number; y: number; island: string; depth: number };
type Cam = { x: number; y: number; z: number };

const lightFor = (b: string | null) => b;

export class IslandEngine {
  private c: CanvasRenderingContext2D;
  private W = 0;
  private H = 0;
  private dpr = 1;
  private raf = 0;
  private last = 0;
  private cam: Cam = { x: 0, y: 0, z: 0.7 };
  private goal: Cam = { x: 0, y: 0, z: 0.7 };
  private pad = { l: 0, r: 0, t: 0, b: 0 };
  private list: RT[] = [];
  private map = new Map<string, RT>();
  private ghosts: Ghost[] = [];
  private particles: Particle[] = [];
  private ripples: Ripple[] = [];
  private lights: Light[] = [];
  private tool: Tool = { mode: "explore", building: null, ok: true };
  private hover: HoverInfo | null = null;
  private hoverTile: RT | null = null;
  private hoverGhost: Ghost | null = null;
  private pointer = { x: -1, y: -1, inside: false };
  private intensity = 0.6;
  private themeMode: "day" | "night" | "auto" = "day";
  private night = 0;
  private nightGoal = 0;
  private first = true;
  private islands: { id: string; n: number; cx: number; cy: number; sx: number; sy: number; top: number; r: number; builds: number }[] = [];
  private flies: { x: number; y: number; p: number }[] = [];
  private glints: { x: number; y: number; p: number; l: number; s: number }[] = [];
  private clouds: { x: number; y: number; s: number; v: number }[] = [];
  private tourTimer: ReturnType<typeof setTimeout> | null = null;
  private touring = false;
  private pointers = new Map<number, { x: number; y: number }>();
  private drag = { active: false, moved: false, sx: 0, sy: 0, cx: 0, cy: 0, pinch: 0 };
  private cleanup: (() => void)[] = [];
  private idle = 0;
  private time0 = performance.now();
  private bounds = { minX: -300, maxX: 300, minY: -200, maxY: 300 };

  constructor(private canvas: HTMLCanvasElement, private o: EngineOptions) {
    this.c = canvas.getContext("2d")!;
    const rnd = (a: number) => hash2(a, 17, 99);
    for (let i = 0; i < 320; i++) {
      this.glints.push({ x: -2600 + rnd(i) * 5200, y: -900 + rnd(i + 400) * 2600, p: rnd(i + 800) * 20, l: 7 + rnd(i + 1200) * 13, s: 0.6 + rnd(i + 1600) * 1.2 });
    }
    for (let i = 0; i < 7; i++) this.clouds.push({ x: -1800 + rnd(i + 55) * 3600, y: -500 + rnd(i + 77) * 1400, s: 0.8 + rnd(i + 33) * 0.9, v: 5 + rnd(i + 11) * 7 });
    this.bind();
    this.resize();
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  /* ───────────── public API ───────────── */
  setPadding(p: { l: number; r: number; t: number; b: number }) {
    this.pad = p;
  }
  setIntensity(v: number) {
    this.intensity = v;
  }
  setTheme(m: "day" | "night" | "auto") {
    this.themeMode = m;
    this.nightGoal = m === "night" ? 1 : m === "day" ? 0 : this.autoNight();
  }
  private autoNight() {
    const h = new Date().getHours() + new Date().getMinutes() / 60;
    return h >= 19.5 || h < 6 ? 1 : h >= 18 ? 0.6 : 0;
  }
  setTool(t: Tool) {
    this.tool = t;
    this.refreshGhosts();
    this.updateHover();
  }
  getZoom() {
    return this.cam.z;
  }

  setWorld(tiles: TileDTO[]) {
    const now = this.now();
    const incoming = new Map(tiles.map((t) => [key(t.x, t.y), t]));
    const fresh: RT[] = [];
    const grid = toGrid(tiles);
    // update / create
    for (const [k, t] of incoming) {
      let r = this.map.get(k);
      if (!r) {
        const course = courseById(t.island);
        r = {
          x: t.x, y: t.y, island: t.island, kind: t.kind, building: t.building, pal: course.pal, level: 0, z: BASE,
          depth: t.x + t.y, sx: (t.x - t.y) * HW, sy: (t.x + t.y + 1) * HH,
          lift: 0, vel: 0, target: 0, pend: 0, applyAt: 0, spawnAt: 0, popAt: -99, fx: false,
          beach: false, nx: null, ny: null, wx: true, wy: true, conn: [false, false, false, false],
          deco: null, seed: hash2(t.x, t.y, 13), top: "", lipL: "", lipR: "", rockL: "", rockR: "", under: "",
        };
        this.map.set(k, r);
        fresh.push(r);
      } else {
        if (r.building !== t.building) {
          if (!t.building) this.puff(r);
          r.popAt = t.building ? now : -99;
          r.building = t.building;
        }
        r.kind = t.kind;
        r.island = t.island;
      }
    }
    // neighbours & colours
    for (const r of this.map.values()) {
      const course = courseById(r.island);
      r.pal = course.pal;
      r.level = r.kind === "land" ? levelAt(r.island, r.x, r.y) : 0;
      r.z = BASE + r.level * LV;
      const nx = this.map.get(key(r.x + 1, r.y));
      const ny = this.map.get(key(r.x, r.y + 1));
      r.nx = nx && nx.kind === "land" ? nx : null;
      r.ny = ny && ny.kind === "land" ? ny : null;
      const isWaterAt = (x: number, y: number) => !grid.has(key(x, y));
      r.wx = !nx || nx.kind !== "land";
      r.wy = !ny || ny.kind !== "land";
      r.beach = r.kind === "land" && r.level === 0 && (isWaterAt(r.x + 1, r.y) || isWaterAt(r.x - 1, r.y) || isWaterAt(r.x, r.y + 1) || isWaterAt(r.x, r.y - 1));
      const has = (x: number, y: number) => grid.has(key(x, y));
      r.conn = [has(r.x + 1, r.y), has(r.x - 1, r.y), has(r.x, r.y + 1), has(r.x, r.y - 1)];
      const p = r.pal;
      r.top = r.beach ? mix(p.sand, shade(p.sand, -0.08), hash2(r.x, r.y, 3)) : shade(mix(p.grass, p.grassAlt, hash2(r.x, r.y, 3)), r.level * 0.045);
      r.lipL = r.beach ? shade(p.sand, -0.12) : shade(p.lip, -0.02);
      r.lipR = r.beach ? shade(p.sand, -0.3) : shade(p.lip, -0.24);
      r.rockL = shade(p.rock, 0);
      r.rockR = shade(p.rock, -0.28);
      r.under = mix(p.rock, "#0a5f96", 0.62);
      const d = hash2(r.x, r.y, 9);
      r.deco = null;
      if (r.kind === "land" && !r.building) {
        if (r.beach) r.deco = d < 0.1 ? "palm" : d < 0.16 ? "rocks" : null;
        else r.deco = d < 0.2 ? "tree" : d < 0.29 ? "tuft" : d < 0.33 ? "rocks" : d < 0.37 ? "mushroom" : d < 0.41 ? "flowers" : null;
      }
    }
    // spawn animation for fresh tiles
    if (fresh.length) {
      fresh.sort((a, b) => a.depth - b.depth);
      const minD = fresh[0].depth;
      fresh.forEach((r, i) => {
        r.spawnAt = this.first ? now + 0.2 + (r.depth - minD) * 0.028 + r.seed * 0.15 : now + 0.15 + i * 0.16;
        if (r.building) r.popAt = r.spawnAt + 0.55 + r.seed * 0.3;
      });
    }
    this.first = false;
    this.list = [...this.map.values()].sort((a, b) => a.depth - b.depth || a.x - b.x);
    this.rebuildMeta();
    this.refreshGhosts();
    this.updateHover();
  }

  fit(animate = true) {
    this.stopTour();
    const g = this.fitCam();
    this.goal = g;
    if (!animate) this.cam = { ...g };
  }

  focusIsland(id: string, zoom = 1.1) {
    const isl = this.islands.find((i) => i.id === id);
    if (!isl) return;
    this.goCenter(isl.sx, isl.sy - 26, zoom);
  }

  startTour() {
    this.stopTour();
    const ids = this.islands.filter((i) => i.n > 0).map((i) => i.id);
    if (!ids.length) return;
    this.touring = true;
    let i = 0;
    const next = () => {
      if (!this.touring) return;
      if (i < ids.length) {
        const id = ids[i++];
        const isl = this.islands.find((x) => x.id === id)!;
        const course = courseById(id);
        this.focusIsland(id, 1.05);
        this.o.onTour?.({ title: `${course.island} · ${course.name}`, sub: `${isl.n} tiles of land · ${isl.builds} buildings` });
        this.tourTimer = setTimeout(next, 3400);
      } else {
        this.goal = this.fitCam();
        this.o.onTour?.({ title: "Your archipelago", sub: `${this.islands.filter((x) => x.n > 0).length} islands, one bridge at a time` });
        this.tourTimer = setTimeout(() => this.stopTour(), 3600);
      }
    };
    next();
  }
  stopTour() {
    if (this.tourTimer) clearTimeout(this.tourTimer);
    this.tourTimer = null;
    if (this.touring) {
      this.touring = false;
      this.o.onTour?.(null);
    }
  }
  get isTouring() {
    return this.touring;
  }

  celebrate(island: string, big = true) {
    const isl = this.islands.find((i) => i.id === island);
    if (!isl) return;
    const pal = courseById(island).pal;
    const cols = [pal.accent, pal.roof, "#ffd23f", "#ffffff", pal.grassAlt, "#ff6b9d"];
    const n = big ? 90 : 30;
    const now = this.now();
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 60 + Math.random() * 190;
      this.particles.push({
        x: isl.sx + (Math.random() - 0.5) * 60, y: isl.sy - 20, vx: Math.cos(a) * sp, vy: -120 - Math.random() * 220 + Math.sin(a) * 40,
        g: 330, t0: now, life: 1.6 + Math.random() * 1.2, size: 3 + Math.random() * 3.5, color: cols[i % cols.length], rect: i % 3 !== 0,
      });
    }
  }

  burstAt(tx: number, ty: number, colors: string[], n = 22) {
    const r = this.map.get(key(tx, ty));
    const x = r ? r.sx : (tx - ty) * HW;
    const y = (r ? r.sy : (tx + ty + 1) * HH) - (r ? r.z : BASE) - 6;
    const now = this.now();
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 40 + Math.random() * 110;
      this.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.6 - 90, g: 260, t0: now, life: 0.8 + Math.random() * 0.7, size: 2 + Math.random() * 2.5, color: colors[i % colors.length], rect: false });
    }
    this.ripples.push({ x, y: (r ? r.sy : (tx + ty + 1) * HH), t0: now, color: "#ffffff" });
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.stopTour();
    this.cleanup.forEach((f) => f());
  }

  /* ───────────── internals ───────────── */
  private now() {
    return (performance.now() - this.time0) / 1000;
  }

  private puff(r: RT) {
    const now = this.now();
    for (let i = 0; i < 14; i++) {
      this.particles.push({
        x: r.sx + (Math.random() - 0.5) * 20, y: r.sy - r.z - 4, vx: (Math.random() - 0.5) * 70, vy: -30 - Math.random() * 50, g: 20,
        t0: now, life: 0.7 + Math.random() * 0.4, size: 4 + Math.random() * 4, color: "#e8edf5", rect: false,
      });
    }
  }

  private rebuildMeta() {
    this.islands = COURSES.map((c) => {
      const mine = this.list.filter((t) => t.kind === "land" && t.island === c.id);
      const [cx, cy] = islandCenter(c.id);
      let top = Infinity;
      let r = 0;
      let builds = 0;
      for (const t of mine) {
        const h = t.building ? SPRITE_H[t.building] ?? 20 : t.deco === "tree" ? 28 : 0;
        top = Math.min(top, t.sy - t.z - h);
        r = Math.max(r, Math.hypot(t.x - cx, t.y - cy));
        if (t.building) builds++;
      }
      return { id: c.id, n: mine.length, cx, cy, sx: (cx - cy) * HW, sy: (cx + cy + 1) * HH - BASE, top, r, builds };
    });
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const t of this.list) {
      const h = t.building ? SPRITE_H[t.building] ?? 20 : 0;
      minX = Math.min(minX, t.sx - HW);
      maxX = Math.max(maxX, t.sx + HW);
      minY = Math.min(minY, t.sy - HH * 2 - t.z - h - 40);
      maxY = Math.max(maxY, t.sy + HH + DEPTH * 0.4);
    }
    if (isFinite(minX)) this.bounds = { minX, maxX, minY, maxY };
    // fireflies
    const land = this.list.filter((t) => t.kind === "land" && !t.beach);
    this.flies = [];
    for (let i = 0; i < Math.min(60, land.length * 2); i++) {
      const t = land[Math.floor(hash2(i, 5, 31) * land.length)];
      this.flies.push({ x: t.sx + (hash2(i, 6, 31) - 0.5) * 50, y: t.sy - t.z - 8 - hash2(i, 7, 31) * 22, p: hash2(i, 8, 31) * 10 });
    }
  }

  private refreshGhosts() {
    this.ghosts = [];
    if (this.tool.mode !== "expand") return;
    const grid = toGrid(this.list.map((t) => ({ x: t.x, y: t.y, island: t.island, kind: t.kind, building: t.building })));
    for (const c of COURSES) {
      if (!this.islands.find((i) => i.id === c.id && i.n > 0)) continue;
      for (const [x, y] of frontier(grid, c.id)) this.ghosts.push({ x, y, island: c.id, depth: x + y });
    }
    this.ghosts.sort((a, b) => a.depth - b.depth);
  }

  private fitCam(): Cam {
    const b = this.bounds;
    const aw = Math.max(200, this.W - this.pad.l - this.pad.r);
    const ah = Math.max(200, this.H - this.pad.t - this.pad.b);
    const bw = b.maxX - b.minX + 160;
    const bh = b.maxY - b.minY + 160;
    const z = clamp(Math.min(aw / bw, ah / bh), 0.28, 1.2);
    return this.centerOn((b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2, z);
  }
  private centerOn(wx: number, wy: number, z: number): Cam {
    const acx = this.pad.l + (this.W - this.pad.l - this.pad.r) / 2;
    const acy = this.pad.t + (this.H - this.pad.t - this.pad.b) / 2;
    return { x: wx - (acx - this.W / 2) / z, y: wy - (acy - this.H / 2) / z, z };
  }
  private goCenter(wx: number, wy: number, z: number) {
    this.goal = this.centerOn(wx, wy, z);
  }

  private resize = () => {
    const r = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.W = Math.max(1, r.width);
    this.H = Math.max(1, r.height);
    this.canvas.width = Math.round(this.W * this.dpr);
    this.canvas.height = Math.round(this.H * this.dpr);
  };
  refit() {
    this.resize();
    if (!this.drag.moved) this.goal = this.fitCam();
  }

  private toWorld(sx: number, sy: number) {
    return { x: (sx - this.W / 2) / this.cam.z + this.cam.x, y: (sy - this.H / 2) / this.cam.z + this.cam.y };
  }

  private contains(tx: number, ty: number, wx: number, wy: number, z: number) {
    const u = wx / HW;
    const v = (wy + z) / HH;
    return Math.floor((v + u) / 2) === tx && Math.floor((v - u) / 2) === ty;
  }

  /** Hit testing always uses the rest pose, never the lifted one. */
  private pick(sx: number, sy: number): HoverInfo | null {
    const w = this.toWorld(sx, sy);
    if (this.tool.mode === "expand") {
      for (let i = this.ghosts.length - 1; i >= 0; i--) {
        const g = this.ghosts[i];
        if (this.contains(g.x, g.y, w.x, w.y, 1)) return { kind: "ghost", x: g.x, y: g.y, sx, sy, island: g.island };
      }
    }
    for (let i = this.list.length - 1; i >= 0; i--) {
      const t = this.list[i];
      const h = t.building ? SPRITE_H[t.building] ?? 0 : 0;
      const zz = t.kind === "bridge" ? DECK : t.z;
      if ((h > 18 && this.contains(t.x, t.y, w.x, w.y, zz + h * 0.5)) || this.contains(t.x, t.y, w.x, w.y, zz)) {
        return { kind: "tile", x: t.x, y: t.y, sx, sy, tile: { x: t.x, y: t.y, island: t.island, kind: t.kind, building: t.building } };
      }
    }
    return null;
  }

  private updateHover() {
    if (!this.pointer.inside) return this.setHover(null);
    this.setHover(this.drag.active && this.drag.moved ? null : this.pick(this.pointer.x, this.pointer.y));
  }

  private setHover(h: HoverInfo | null) {
    const prev = this.hover;
    const prevKey = prev ? `${prev.kind}${prev.x},${prev.y}` : "";
    const nk = h ? `${h.kind}${h.x},${h.y}` : "";
    this.hover = h;
    this.hoverTile = h && h.kind === "tile" ? this.map.get(key(h.x, h.y)) ?? null : null;
    this.hoverGhost = h && h.kind === "ghost" ? this.ghosts.find((g) => g.x === h.x && g.y === h.y) ?? null : null;
    if (prevKey !== nk) {
      const now = this.now();
      const hx = h ? h.x : prev?.x ?? 0;
      const hy = h ? h.y : prev?.y ?? 0;
      for (const t of this.list) {
        if (t.kind !== "land") continue;
        const d = Math.hypot(t.x - hx, t.y - hy);
        const f = h && h.kind === "tile" ? (d > 4.4 ? 0 : Math.exp(-((d / 1.75) ** 2))) : 0;
        t.pend = clamp(f, 0, 1) * 15 * this.intensity;
        t.applyAt = now + d * 0.045;
      }
    }
    this.o.onHover?.(h);
  }

  private bind() {
    const cv = this.canvas;
    const rectOf = () => cv.getBoundingClientRect();
    const local = (e: PointerEvent | WheelEvent) => {
      const r = rectOf();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const down = (e: PointerEvent) => {
      const p = local(e);
      this.pointers.set(e.pointerId, p);
      cv.setPointerCapture(e.pointerId);
      this.pointer = { x: p.x, y: p.y, inside: true };
      if (!this.o.interactive) return;
      this.o.onInteract?.();
      this.stopTour();
      this.drag = { active: true, moved: false, sx: p.x, sy: p.y, cx: this.cam.x, cy: this.cam.y, pinch: 0 };
      if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        this.drag.pinch = Math.hypot(a.x - b.x, a.y - b.y);
        this.drag.moved = true;
      }
    };
    const move = (e: PointerEvent) => {
      const p = local(e);
      this.pointer = { x: p.x, y: p.y, inside: true };
      if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, p);
      if (this.o.interactive && this.drag.active) {
        if (this.pointers.size >= 2 && this.drag.pinch > 0) {
          const [a, b] = [...this.pointers.values()];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          this.zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, (d / this.drag.pinch) * this.goal.z, true);
          this.drag.pinch = d;
          return;
        }
        const dx = p.x - this.drag.sx;
        const dy = p.y - this.drag.sy;
        if (!this.drag.moved && Math.hypot(dx, dy) > 6) this.drag.moved = true;
        if (this.drag.moved) {
          this.goal.x = this.cam.x = this.drag.cx - dx / this.cam.z;
          this.goal.y = this.cam.y = this.drag.cy - dy / this.cam.z;
          this.setHover(null);
          return;
        }
      }
      this.updateHover();
    };
    const up = (e: PointerEvent) => {
      const p = local(e);
      this.pointers.delete(e.pointerId);
      const wasClick = this.o.interactive && this.drag.active && !this.drag.moved && this.pointers.size === 0;
      if (this.pointers.size === 0) this.drag.active = false;
      if (e.pointerType !== "mouse") this.pointer.inside = false;
      if (wasClick) {
        const h = this.pick(p.x, p.y);
        if (h) {
          this.o.onClick?.(h);
          const r = this.map.get(key(h.x, h.y));
          this.ripples.push({ x: (h.x - h.y) * HW, y: (h.x + h.y + 1) * HH - (r?.z ?? 0) + (r ? 0 : 0), t0: this.now(), color: "#ffffff" });
        }
      }
      if (e.pointerType !== "mouse") this.setHover(null);
      else this.updateHover();
    };
    const leave = () => {
      this.pointer.inside = false;
      this.setHover(null);
    };
    const wheel = (e: WheelEvent) => {
      if (!this.o.interactive) return;
      e.preventDefault();
      this.stopTour();
      this.o.onInteract?.();
      const p = local(e);
      this.zoomAt(p.x, p.y, this.goal.z * Math.exp(-e.deltaY * 0.0014), false);
    };
    cv.addEventListener("pointerdown", down);
    cv.addEventListener("pointermove", move);
    cv.addEventListener("pointerup", up);
    cv.addEventListener("pointercancel", up);
    cv.addEventListener("pointerleave", leave);
    cv.addEventListener("wheel", wheel, { passive: false });
    cv.addEventListener("contextmenu", (e) => e.preventDefault());
    const ro = new ResizeObserver(() => this.refit());
    ro.observe(cv);
    this.cleanup.push(() => {
      cv.removeEventListener("pointerdown", down);
      cv.removeEventListener("pointermove", move);
      cv.removeEventListener("pointerup", up);
      cv.removeEventListener("pointercancel", up);
      cv.removeEventListener("pointerleave", leave);
      cv.removeEventListener("wheel", wheel);
      ro.disconnect();
    });
  }

  private zoomAt(sx: number, sy: number, nz: number, instant: boolean) {
    const z = clamp(nz, 0.28, 2.6);
    // keep the world point under the cursor fixed (relative to the goal camera)
    const wx = (sx - this.W / 2) / this.goal.z + this.goal.x;
    const wy = (sy - this.H / 2) / this.goal.z + this.goal.y;
    this.goal = { z, x: wx - (sx - this.W / 2) / z, y: wy - (sy - this.H / 2) / z };
    if (instant) this.cam = { ...this.goal };
  }

  /* ───────────── loop ───────────── */
  private frame = (t: number) => {
    this.raf = requestAnimationFrame(this.frame);
    const dt = Math.min(0.05, (t - this.last) / 1000);
    this.last = t;
    const now = this.now();
    this.update(dt, now);
    this.draw(now);
  };

  private update(dt: number, now: number) {
    const k = 1 - Math.exp(-dt * 5.5);
    this.cam.x += (this.goal.x - this.cam.x) * k;
    this.cam.y += (this.goal.y - this.cam.y) * k;
    this.cam.z += (this.goal.z - this.cam.z) * k;
    if (this.themeMode === "auto") this.nightGoal = this.autoNight();
    this.night += (this.nightGoal - this.night) * (1 - Math.exp(-dt * 2.2));
    // idle drift for non-interactive hero
    if (!this.o.interactive) {
      this.idle += dt;
    }
    const K = 150;
    const Cc = 2 * Math.sqrt(K) * 0.62;
    for (const t of this.list) {
      if (now >= t.applyAt) t.target = t.pend;
      if (!t.fx && now >= t.spawnAt) {
        t.fx = true;
        const intro = now < 4 && t.spawnAt < 4;
        this.ripples.push({ x: t.sx, y: t.sy, t0: now, color: "#ffffff" });
        if (!intro && t.kind === "land") {
          const pal = t.pal;
          for (let i = 0; i < 10; i++) {
            const a = Math.random() * Math.PI * 2;
            this.particles.push({ x: t.sx, y: t.sy - t.z, vx: Math.cos(a) * 60, vy: -60 - Math.random() * 90, g: 260, t0: now, life: 0.9 + Math.random() * 0.5, size: 2.5 + Math.random() * 2.5, color: [pal.grassAlt, "#ffffff", pal.accent][i % 3], rect: i % 2 === 0 });
          }
        }
      }
      const a = K * (t.target - t.lift) - Cc * t.vel;
      t.vel += a * dt;
      t.lift += t.vel * dt;
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      const age = now - p.t0;
      if (age > p.life) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    for (let i = this.ripples.length - 1; i >= 0; i--) if (now - this.ripples[i].t0 > 1.6) this.ripples.splice(i, 1);
  }

  private draw(now: number) {
    const { c, W, H, dpr } = this;
    const cam = this.cam;
    const ik = this.intensity;
    this.lights = [];
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    // sea
    const sea = c.createLinearGradient(0, 0, W * 0.3, H);
    sea.addColorStop(0, "#35c9e8");
    sea.addColorStop(0.55, "#1c9bd6");
    sea.addColorStop(1, "#1368b8");
    c.fillStyle = sea;
    c.fillRect(0, 0, W, H);
    const sun = c.createRadialGradient(W * 0.3, H * 0.2, 10, W * 0.3, H * 0.2, Math.max(W, H) * 0.8);
    sun.addColorStop(0, "rgba(190,255,245,0.45)");
    sun.addColorStop(1, "rgba(190,255,245,0)");
    c.fillStyle = sun;
    c.fillRect(0, 0, W, H);

    let camX = cam.x;
    let camY = cam.y;
    if (!this.o.interactive) {
      camX += Math.sin(this.idle * 0.12) * 40;
      camY += Math.cos(this.idle * 0.09) * 14;
    }
    const z = cam.z;
    c.setTransform(dpr * z, 0, 0, dpr * z, dpr * (W / 2 - camX * z), dpr * (H / 2 - camY * z));
    const vx0 = camX - W / 2 / z - 140;
    const vx1 = camX + W / 2 / z + 140;
    const vy0 = camY - H / 2 / z - 160;
    const vy1 = camY + H / 2 / z + 100;

    this.drawWater(now, vx0, vx1, vy0, vy1, ik);

    // tiles + boats in painter's order
    const boats = this.boatList(now);
    let bi = 0;
    for (const t of this.list) {
      while (bi < boats.length && boats[bi].depth <= t.depth) this.drawBoat(boats[bi++], now);
      if (t.sx < vx0 || t.sx > vx1 || t.sy < vy0 || t.sy - 200 > vy1) continue;
      if (now < t.spawnAt) continue;
      if (t.kind === "bridge") this.drawBridge(t, now);
      else this.drawLand(t, now);
    }
    while (bi < boats.length) this.drawBoat(boats[bi++], now);

    this.drawHoverExtras(now);
    this.drawParticles(now);
    this.drawBirds(now);
    this.drawClouds(now, vx0, vx1, vy0, vy1);

    // night
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (this.night > 0.01) {
      c.globalCompositeOperation = "multiply";
      c.fillStyle = mix("#ffffff", "#5163a8", this.night);
      c.fillRect(0, 0, W, H);
      c.globalCompositeOperation = "source-over";
    }
    c.setTransform(dpr * z, 0, 0, dpr * z, dpr * (W / 2 - camX * z), dpr * (H / 2 - camY * z));
    this.drawLights(now);
    if (this.o.showFog) this.drawFog(now);
    this.drawLabels(now);
    // vignette
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const vg = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.45, W / 2, H / 2, Math.max(W, H) * 0.85);
    vg.addColorStop(0, "rgba(4,30,70,0)");
    vg.addColorStop(1, `rgba(4,24,60,${0.35 + this.night * 0.2})`);
    c.fillStyle = vg;
    c.fillRect(0, 0, W, H);
  }

  private drawWater(now: number, vx0: number, vx1: number, vy0: number, vy1: number, ik: number) {
    const c = this.c;
    // shallow halo around land
    const diamond = (t: RT, s: number) => {
      const w = HW * s;
      const h = HH * s;
      c.moveTo(t.sx, t.sy - h);
      c.lineTo(t.sx + w, t.sy);
      c.lineTo(t.sx, t.sy + h);
      c.lineTo(t.sx - w, t.sy);
      c.closePath();
    };
    const vis = this.list.filter((t) => t.fx && t.sx > vx0 - 120 && t.sx < vx1 + 120 && t.sy > vy0 - 120 && t.sy < vy1 + 220);
    c.beginPath();
    for (const t of vis) diamond(t, 3.0);
    c.fillStyle = "rgba(120,240,230,0.12)";
    c.fill();
    c.beginPath();
    for (const t of vis) diamond(t, 2.2);
    c.fillStyle = "rgba(150,250,235,0.17)";
    c.fill();
    c.beginPath();
    for (const t of vis) diamond(t, 1.5);
    c.fillStyle = "rgba(190,255,240,0.22)";
    c.fill();
    // glints
    c.lineCap = "round";
    for (const g of this.glints) {
      if (g.x < vx0 || g.x > vx1 || g.y < vy0 || g.y > vy1) continue;
      const a = Math.pow(Math.max(0, Math.sin(now * g.s + g.p)), 3) * (0.35 + ik * 0.45);
      if (a < 0.02) continue;
      c.strokeStyle = `rgba(255,255,255,${a})`;
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(g.x, g.y);
      c.lineTo(g.x + g.l, g.y + Math.sin(now + g.p) * 1.2);
      c.stroke();
    }
    // spawn ripples
    for (const r of this.ripples) {
      const age = (now - r.t0) / 1.5;
      for (let i = 0; i < 2; i++) {
        const p = age - i * 0.18;
        if (p < 0 || p > 1) continue;
        c.strokeStyle = `rgba(255,255,255,${(1 - p) * 0.7})`;
        c.lineWidth = 2.2 * (1 - p) + 0.5;
        c.beginPath();
        c.ellipse(r.x, r.y, 14 + p * 80, (14 + p * 80) * 0.5, 0, 0, Math.PI * 2);
        c.stroke();
      }
    }
    // expansion ghosts
    if (this.ghosts.length) {
      for (const g of this.ghosts) {
        const sx = (g.x - g.y) * HW;
        const sy = (g.x + g.y + 1) * HH;
        if (sx < vx0 || sx > vx1 || sy < vy0 || sy > vy1) continue;
        const pal = courseById(g.island).pal;
        const hot = this.hoverGhost === g;
        const pulse = 0.5 + Math.sin(now * 2.4 + g.depth * 0.5) * 0.5;
        const zz = 1 + (hot ? 2 : 0);
        c.beginPath();
        c.moveTo(sx, sy - HH + 0 - zz);
        c.lineTo(sx + HW, sy - zz);
        c.lineTo(sx, sy + HH - zz);
        c.lineTo(sx - HW, sy - zz);
        c.closePath();
        c.fillStyle = hot ? rgba(this.tool.ok ? pal.grassAlt : "#ff6b6b", 0.75) : rgba(pal.grassAlt, 0.16 + pulse * 0.16);
        c.fill();
        c.setLineDash([5, 4]);
        c.lineDashOffset = -now * 12;
        c.strokeStyle = hot ? "#ffffff" : rgba("#ffffff", 0.55 + pulse * 0.3);
        c.lineWidth = hot ? 2.2 : 1.5;
        c.stroke();
        c.setLineDash([]);
        if (!hot) {
          c.strokeStyle = rgba("#ffffff", 0.7);
          c.lineWidth = 2;
          c.beginPath();
          c.moveTo(sx - 5, sy);
          c.lineTo(sx + 5, sy);
          c.moveTo(sx, sy - 3);
          c.lineTo(sx, sy + 3);
          c.stroke();
        }
      }
    }
  }

  private drawLand(t: RT, now: number) {
    const c = this.c;
    const sp = clamp((now - t.spawnAt) / 0.75, 0, 1);
    const e = easeOutBack(sp);
    const zTop = lerp(-26, t.z, clamp(e, 0, 1.08)) + t.lift;
    const alpha = clamp(sp * 3, 0, 1);
    if (alpha < 1) c.globalAlpha = alpha;
    const X = t.x;
    const Y = t.y;
    const sxF = (x: number, y: number) => (x - y) * HW;
    const syF = (x: number, y: number, z: number) => (x + y) * HH - z;
    const face = (right: boolean) => {
      const nb = right ? t.nx : t.ny;
      const zBot = nb ? Math.min(zTop, nb.z + nb.lift) : -DEPTH;
      if (zBot >= zTop - 0.01) return;
      const [x0, y0, x1, y1] = right ? [X + 1, Y, X + 1, Y + 1] : [X, Y + 1, X + 1, Y + 1];
      const quad = (za: number, zb: number, col: string, a = 1) => {
        if (za <= zb) return;
        c.beginPath();
        c.moveTo(sxF(x0, y0), syF(x0, y0, za));
        c.lineTo(sxF(x1, y1), syF(x1, y1, za));
        c.lineTo(sxF(x1, y1), syF(x1, y1, zb));
        c.lineTo(sxF(x0, y0), syF(x0, y0, zb));
        c.closePath();
        if (a < 1) c.globalAlpha = alpha * a;
        c.fillStyle = col;
        c.fill();
        c.strokeStyle = col;
        c.lineWidth = 0.6;
        c.stroke();
        if (a < 1) c.globalAlpha = alpha;
      };
      const lipH = 4.5;
      const rock = right ? t.rockR : t.rockL;
      const lip = right ? t.lipR : t.lipL;
      quad(zTop, Math.max(zBot, zTop - lipH), lip);
      quad(zTop - lipH, Math.max(zBot, 0), rock);
      if (zBot < 0) {
        quad(Math.min(zTop - lipH, 0), zBot, right ? shade(t.under, -0.2) : t.under, 0.82);
      }
      // strata
      if (zTop - lipH > 4 && zBot < zTop - lipH - 4) {
        c.strokeStyle = "rgba(0,0,0,0.10)";
        c.lineWidth = 1;
        const zs = Math.max(zBot, 0) + (zTop - lipH - Math.max(zBot, 0)) * 0.45;
        c.beginPath();
        c.moveTo(sxF(x0, y0), syF(x0, y0, zs));
        c.lineTo(sxF(x1, y1), syF(x1, y1, zs));
        c.stroke();
      }
      // foam where the face meets water
      const nbr = right ? this.map.get(key(X + 1, Y)) : this.map.get(key(X, Y + 1));
      if (!nb && !nbr) {
        const wob = 1 + this.intensity;
        for (let pass = 0; pass < 2; pass++) {
          c.beginPath();
          for (let i = 0; i <= 8; i++) {
            const f = i / 8;
            const x = lerp(sxF(x0, y0), sxF(x1, y1), f);
            const y = lerp(syF(x0, y0, 0), syF(x1, y1, 0), f) + Math.sin(now * 2.2 + f * 7 + X + Y + pass * 2) * 0.9 * wob + pass * 2.5;
            if (i === 0) c.moveTo(x, y);
            else c.lineTo(x, y);
          }
          c.strokeStyle = `rgba(255,255,255,${pass ? 0.28 : 0.75 - Math.sin(now * 1.7 + X * 0.7 + Y) * 0.15})`;
          c.lineWidth = pass ? 3.5 : 2;
          c.stroke();
        }
      }
    };
    face(true);
    face(false);
    // top
    const hot = this.hoverTile === t;
    c.beginPath();
    c.moveTo(sxF(X, Y), syF(X, Y, zTop));
    c.lineTo(sxF(X + 1, Y), syF(X + 1, Y, zTop));
    c.lineTo(sxF(X + 1, Y + 1), syF(X + 1, Y + 1, zTop));
    c.lineTo(sxF(X, Y + 1), syF(X, Y + 1, zTop));
    c.closePath();
    c.fillStyle = t.top;
    c.fill();
    c.strokeStyle = t.top;
    c.lineWidth = 0.8;
    c.stroke();
    // texture
    if (!t.beach) {
      c.strokeStyle = "rgba(0,0,0,0.07)";
      c.lineWidth = 1.2;
      const ox = t.sx;
      const oy = t.sy - zTop;
      for (let i = 0; i < 3; i++) {
        const a = hash2(X, Y, 20 + i) - 0.5;
        const b = hash2(X, Y, 30 + i) - 0.5;
        c.beginPath();
        c.moveTo(ox + a * 36, oy + b * 14);
        c.lineTo(ox + a * 36 + 4, oy + b * 14);
        c.stroke();
      }
    } else {
      c.fillStyle = "rgba(255,255,255,0.25)";
      for (let i = 0; i < 3; i++) c.fillRect(t.sx + (hash2(X, Y, 40 + i) - 0.5) * 36, t.sy - zTop + (hash2(X, Y, 50 + i) - 0.5) * 12, 2, 1.2);
    }
    if (hot) {
      const ok = this.tool.mode === "build" ? !t.building && this.tool.ok : this.tool.mode === "demolish" ? !!t.building && t.building !== "monument" : true;
      c.fillStyle = this.tool.mode === "explore" ? "rgba(255,255,255,0.2)" : ok ? "rgba(120,255,160,0.32)" : "rgba(255,90,90,0.34)";
      c.fill();
      c.strokeStyle = this.tool.mode === "explore" ? "#ffffff" : ok ? "#b8ffcf" : "#ffb3b3";
      c.lineWidth = 2.2;
      c.stroke();
    }
    // sprite
    const name = t.building ?? t.deco;
    if (name && SPRITES[name]) {
      const popT = t.building ? clamp((now - t.popAt) / 0.6, 0, 1) : 1;
      if (popT > 0 || !t.building) {
        const sc = t.building ? easeOutBack(popT) : clamp(e, 0, 1);
        this.sprite(name, t, t.sx, t.sy - zTop, sc, now, 1);
      }
    }
    c.globalAlpha = 1;
  }

  private sprite(name: string, t: { pal: Palette; seed: number }, ox: number, oy: number, scale: number, now: number, alpha: number, lights: Light[] = this.lights) {
    const c = this.c;
    const fn = SPRITES[name];
    if (!fn) return;
    // soft ground shadow
    const tall = name === "tree" || name === "balloon" ? 1 : 0.8;
    if (name !== "farm" && name !== "flowers" && name !== "tuft") {
      c.fillStyle = `rgba(0,30,40,${0.16 * alpha})`;
      c.beginPath();
      c.ellipse(ox + 3, oy + 2, 18 * tall * scale, 8 * tall * scale, 0, 0, Math.PI * 2);
      c.fill();
    }
    c.save();
    c.translate(ox, oy);
    c.scale(scale, scale);
    if (alpha < 1) c.globalAlpha *= alpha;
    const s: S = { c, now, seed: t.seed, pal: t.pal, night: this.night, lights, ox, oy, speed: 0.4 + this.intensity * 1.2 };
    fn(s);
    c.restore();
  }

  private drawBridge(t: RT, now: number) {
    const c = this.c;
    const sp = clamp((now - t.spawnAt) / 0.6, 0, 1);
    const e = easeOutBack(sp);
    const dz = (1 - clamp(e, 0, 1)) * -24;
    c.globalAlpha = clamp(sp * 3, 0, 1);
    c.save();
    c.translate(t.sx, t.sy + dz);
    const [px_, nx_, py_, ny_] = t.conn;
    const hot = this.hoverTile === t;
    // posts
    c.strokeStyle = "#5b3a20";
    c.lineWidth = 2.6;
    c.lineCap = "round";
    for (const [u, v] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]] as const) {
      const [x, y] = px(u, v, DECK - 2);
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x, y + 14 + DEPTH * 0.5);
      c.stroke();
    }
    const wood = "#cf9a5e";
    const woodDark = "#a8723f";
    const rail = "#8b5a35";
    const z0 = DECK - 2.6;
    const xs = px_ || nx_;
    const ys = py_ || ny_;
    // back rails
    if (xs && !ny_) box(c, nx_ ? -0.5 : 0, -0.24, px_ ? 0.5 : 0, -0.2, DECK, DECK + 4.5, rail);
    if (ys && !nx_) box(c, -0.24, ny_ ? -0.5 : 0, -0.2, py_ ? 0.5 : 0, DECK, DECK + 4.5, rail);
    // deck
    if (nx_) box(c, -0.5, -0.2, 0, 0.2, z0, DECK, wood);
    if (ny_) box(c, -0.2, -0.5, 0.2, 0, z0, DECK, wood);
    box(c, -0.2, -0.2, 0.2, 0.2, z0, DECK, hot ? shade(wood, 0.2) : wood);
    if (px_) box(c, 0, -0.2, 0.5, 0.2, z0, DECK, wood);
    if (py_) box(c, -0.2, 0, 0.2, 0.5, z0, DECK, wood);
    // plank lines
    c.strokeStyle = woodDark;
    c.lineWidth = 1;
    const plank = (u0: number, v0: number, u1: number, v1: number) => {
      const a = px(u0, v0, DECK);
      const b = px(u1, v1, DECK);
      c.beginPath();
      c.moveTo(a[0], a[1]);
      c.lineTo(b[0], b[1]);
      c.stroke();
    };
    if (xs) for (let i = -2; i <= 2; i++) plank(i * 0.2, -0.2, i * 0.2, 0.2);
    else if (ys) for (let i = -2; i <= 2; i++) plank(-0.2, i * 0.2, 0.2, i * 0.2);
    // front rails
    if (xs && !py_) box(c, nx_ ? -0.5 : 0, 0.2, px_ ? 0.5 : 0, 0.24, DECK, DECK + 4.5, rail);
    if (ys && !px_) box(c, 0.2, -0.5 * (ny_ ? 1 : 0), 0.24, py_ ? 0.5 : 0, DECK, DECK + 4.5, rail);
    // lantern
    if ((t.x + t.y) % 3 === 0 && (xs !== ys || (xs && ys))) {
      const [lx, ly] = px(xs && !py_ ? 0 : 0.22, xs && !py_ ? 0.22 : 0, DECK + 11);
      c.strokeStyle = "#5b3a20";
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(lx, ly + 10);
      c.lineTo(lx, ly);
      c.stroke();
      disc(c, lx, ly - 1, 3, mix("#ffe9a8", "#ffd24a", this.night));
      this.lights.push({ x: t.sx + lx, y: t.sy + dz + ly - 1, r: 38, color: "#ffd479", a: this.night });
    }
    c.restore();
    c.globalAlpha = 1;
  }

  private drawHoverExtras(now: number) {
    const c = this.c;
    const t = this.hoverTile;
    if (this.tool.mode === "build" && this.tool.building && t && t.kind === "land" && !t.building) {
      const bob = Math.sin(now * 4) * 1.5;
      c.globalAlpha = 0.72;
      this.sprite(this.tool.building, t, t.sx, t.sy - t.z - t.lift - 2 + bob, 1, now, 0.9, []);
      c.globalAlpha = 1;
    }
    const g = this.hoverGhost;
    if (g) {
      const pal = courseById(g.island).pal;
      const sx = (g.x - g.y) * HW;
      const sy = (g.x + g.y + 1) * HH;
      const h = 11 + Math.sin(now * 5) * 1.5;
      c.globalAlpha = 0.8;
      const top = this.tool.ok ? pal.grassAlt : "#ff8a8a";
      poly(c, [[sx + HW, sy - h], [sx + HW, sy], [sx, sy + HH], [sx, sy + HH - h]], shade(pal.rock, -0.28));
      poly(c, [[sx - HW, sy - h], [sx - HW, sy], [sx, sy + HH], [sx, sy + HH - h]], shade(pal.rock, 0));
      poly(c, [[sx, sy - HH - h], [sx + HW, sy - h], [sx, sy + HH - h], [sx - HW, sy - h]], top);
      c.globalAlpha = 1;
    }
  }

  private drawParticles(now: number) {
    const c = this.c;
    for (const p of this.particles) {
      const a = 1 - (now - p.t0) / p.life;
      c.globalAlpha = clamp(a * 1.4, 0, 1);
      c.fillStyle = p.color;
      if (p.rect) {
        c.save();
        c.translate(p.x, p.y);
        c.rotate((now - p.t0) * 8 + p.size);
        c.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        c.restore();
      } else {
        c.beginPath();
        c.arc(p.x, p.y, p.size * (0.6 + a * 0.5), 0, Math.PI * 2);
        c.fill();
      }
    }
    c.globalAlpha = 1;
  }

  private boatList(now: number) {
    const out: { x: number; y: number; depth: number; ang: number; col: string; sail: string; bob: number }[] = [];
    let i = 0;
    for (const isl of this.islands) {
      if (isl.n < 5) continue;
      const pal = courseById(isl.id).pal;
      const r = Math.min(ISLAND_RADIUS + 3, isl.r + 3.2);
      const a = now * (0.07 + (i % 3) * 0.015) * (i % 2 ? 1 : -1) + i * 2.1;
      const u = isl.cx + 0.5 + Math.cos(a) * r;
      const v = isl.cy + 0.5 + Math.sin(a) * r;
      const blocked = this.map.has(key(Math.floor(u), Math.floor(v))) || this.map.has(key(Math.floor(u + 0.8), Math.floor(v))) || this.map.has(key(Math.floor(u), Math.floor(v + 0.8)));
      if (!blocked) out.push({ x: (u - v) * HW, y: (u + v) * HH, depth: u + v - 1, ang: a, col: pal.roof, sail: "#ffffff", bob: i });
      i++;
    }
    return out.sort((a, b) => a.depth - b.depth);
  }

  private drawBoat(b: { x: number; y: number; ang: number; col: string; sail: string; bob: number }, now: number) {
    const c = this.c;
    const bob = Math.sin(now * 2 + b.bob) * 1.4;
    const dir = Math.sign(Math.cos(b.ang)) || 1;
    c.save();
    c.translate(b.x, b.y + bob);
    // wake
    c.strokeStyle = "rgba(255,255,255,0.45)";
    c.lineWidth = 2;
    c.beginPath();
    c.ellipse(-dir * 16, 3, 15, 4.5, 0, 0, Math.PI * 2);
    c.stroke();
    c.fillStyle = "rgba(0,30,50,0.18)";
    c.beginPath();
    c.ellipse(0, 4, 13, 4, 0, 0, Math.PI * 2);
    c.fill();
    c.scale(dir, 1);
    poly(c, [[-12, -2], [12, -2], [8, 5], [-8, 5]], "#8b5a35");
    poly(c, [[-12, -2], [12, -2], [11, 0], [-11, 0]], b.col);
    c.strokeStyle = "#5b3a20";
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(0, -2);
    c.lineTo(0, -24);
    c.stroke();
    const flap = Math.sin(now * 2.5 + b.bob) * 1.2;
    poly(c, [[1, -23], [1, -5], [14 + flap, -5]], b.sail);
    poly(c, [[-1, -20], [-1, -5], [-9, -5]], shade(b.sail, -0.12));
    c.restore();
  }

  private drawBirds(now: number) {
    const c = this.c;
    const span = 3600;
    for (let i = 0; i < 5; i++) {
      const bx = ((now * 38 + i * 70) % span) - span / 2 + this.bounds.minX * 0.2;
      const by = this.bounds.minY + 120 + Math.sin(now * 0.2 + i) * 40 + i * 22 + ((now * 38 + i * 70) % span) * 0.06;
      const w = Math.sin(now * 8 + i * 1.7) * 5;
      c.strokeStyle = "rgba(20,40,70,0.55)";
      c.lineWidth = 1.8;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(bx - 8, by - w);
      c.quadraticCurveTo(bx - 3, by - 3, bx, by);
      c.quadraticCurveTo(bx + 3, by - 3, bx + 8, by - w);
      c.stroke();
    }
  }

  private drawClouds(now: number, vx0: number, vx1: number, vy0: number, vy1: number) {
    const c = this.c;
    const fade = clamp(1.6 - this.cam.z, 0, 1);
    if (fade <= 0.02) return;
    const span = 4200;
    for (const cl of this.clouds) {
      const x = ((cl.x + now * cl.v + span / 2) % span) - span / 2;
      const y = cl.y;
      if (x < vx0 - 300 || x > vx1 + 300 || y < vy0 - 300 || y > vy1 + 300) continue;
      c.globalAlpha = 0.1 * fade;
      c.fillStyle = "#04304f";
      this.blob(x + 70, y + 130, cl.s);
      c.globalAlpha = 0.5 * fade;
      c.fillStyle = "#ffffff";
      this.blob(x, y - 20, cl.s);
    }
    c.globalAlpha = 1;
  }
  private blob(x: number, y: number, s: number) {
    const c = this.c;
    c.beginPath();
    for (const [dx, dy, r] of [[0, 0, 46], [44, -10, 38], [-44, 6, 32], [80, 8, 28], [-76, 14, 22], [20, -26, 30]] as const) {
      c.moveTo(x + dx * s + r * s, y + dy * s);
      c.ellipse(x + dx * s, y + dy * s, r * s, r * s * 0.62, 0, 0, Math.PI * 2);
    }
    c.fill();
  }

  private drawLights(now: number) {
    const c = this.c;
    const base = 0.2 + 0.8 * this.night;
    c.globalCompositeOperation = "lighter";
    for (const l of this.lights) {
      const a = l.a * (l.beam !== undefined ? this.night : base);
      if (a < 0.02) continue;
      if (l.beam !== undefined) {
        c.save();
        c.translate(l.x, l.y);
        c.scale(1, 0.5);
        for (let k = 0; k < 2; k++) {
          c.save();
          c.rotate(l.beam + k * Math.PI);
          const g = c.createLinearGradient(0, 0, l.r, 0);
          g.addColorStop(0, rgba(l.color, 0.55 * a));
          g.addColorStop(1, rgba(l.color, 0));
          c.fillStyle = g;
          c.beginPath();
          c.moveTo(0, 0);
          c.lineTo(l.r, -l.r * 0.12);
          c.lineTo(l.r, l.r * 0.12);
          c.closePath();
          c.fill();
          c.restore();
        }
        c.restore();
        continue;
      }
      const g = c.createRadialGradient(l.x, l.y, 0, l.x, l.y, l.r);
      g.addColorStop(0, rgba(l.color, 0.42 * a));
      g.addColorStop(1, rgba(l.color, 0));
      c.fillStyle = g;
      c.fillRect(l.x - l.r, l.y - l.r, l.r * 2, l.r * 2);
    }
    if (this.night > 0.1) {
      for (const f of this.flies) {
        const x = f.x + Math.sin(now * 0.7 + f.p) * 14;
        const y = f.y + Math.cos(now * 0.9 + f.p * 2) * 8;
        const a = (0.5 + Math.sin(now * 2.2 + f.p * 3) * 0.5) * this.night;
        const g = c.createRadialGradient(x, y, 0, x, y, 9);
        g.addColorStop(0, `rgba(220,255,140,${a})`);
        g.addColorStop(1, "rgba(220,255,140,0)");
        c.fillStyle = g;
        c.fillRect(x - 9, y - 9, 18, 18);
      }
    }
    c.globalCompositeOperation = "source-over";
  }

  private drawFog(now: number) {
    const c = this.c;
    for (const course of COURSES) {
      const isl = this.islands.find((i) => i.id === course.id);
      if (!isl || isl.n > 0) continue;
      const [cx, cy] = course.pos;
      const sx = (cx - cy) * HW;
      const sy = (cx + cy + 1) * HH - 10;
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2 + now * 0.08 * (i % 2 ? 1 : -1);
        const r = 70 + (i % 3) * 40;
        const x = sx + Math.cos(a) * r * 0.9;
        const y = sy + Math.sin(a) * r * 0.45 + Math.sin(now * 0.8 + i) * 4;
        const g = c.createRadialGradient(x, y, 0, x, y, 85);
        g.addColorStop(0, "rgba(255,255,255,0.55)");
        g.addColorStop(1, "rgba(255,255,255,0)");
        c.fillStyle = g;
        c.fillRect(x - 85, y - 85, 170, 170);
      }
      const k = clamp(1 / this.cam.z, 0.8, 2.2);
      const bob = Math.sin(now * 1.4 + cx) * 3;
      c.font = `700 ${34 * k}px ui-sans-serif, system-ui, sans-serif`;
      c.textAlign = "center";
      c.fillStyle = "rgba(255,255,255,0.85)";
      c.fillText("?", sx, sy - 4 + bob);
      c.font = `600 ${11 * k}px ui-monospace, SFMono-Regular, monospace`;
      c.fillStyle = "rgba(255,255,255,0.8)";
      c.fillText(`${course.island.toUpperCase()} · ${course.name.toUpperCase()}`, sx, sy + 20 * k + bob);
    }
  }

  private drawLabels(now: number) {
    const c = this.c;
    const k = clamp(1 / this.cam.z, 0.75, 2.4);
    const fade = clamp(2.2 - this.cam.z, 0.25, 1);
    for (const isl of this.islands) {
      if (isl.n === 0) continue;
      const course = courseById(isl.id);
      const y = isl.top - 22 * k + Math.sin(now * 1.3 + isl.cx) * 2.5;
      const x = isl.sx;
      c.font = `700 ${13 * k}px ui-sans-serif, system-ui, sans-serif`;
      const text = course.island;
      const sub = `${isl.n} tiles`;
      const tw = c.measureText(text).width;
      c.font = `500 ${10 * k}px ui-monospace, SFMono-Regular, monospace`;
      const sw = c.measureText(sub).width;
      const w = 16 * k + 26 * k + tw + sw + 22 * k;
      const h = 26 * k;
      c.globalAlpha = fade;
      c.fillStyle = "rgba(8,20,48,0.62)";
      c.beginPath();
      c.roundRect(x - w / 2, y - h / 2, w, h, h / 2);
      c.fill();
      c.strokeStyle = rgba(course.pal.accent, 0.9);
      c.lineWidth = 1.5 * k;
      c.stroke();
      c.font = `${13 * k}px ui-sans-serif, system-ui, sans-serif`;
      c.textAlign = "left";
      c.textBaseline = "middle";
      c.fillStyle = "#fff";
      c.fillText(course.emoji, x - w / 2 + 10 * k, y + 1);
      c.font = `700 ${13 * k}px ui-sans-serif, system-ui, sans-serif`;
      c.fillText(text, x - w / 2 + 32 * k, y + 1);
      c.font = `500 ${10 * k}px ui-monospace, SFMono-Regular, monospace`;
      c.fillStyle = rgba("#ffffff", 0.65);
      c.fillText(sub, x - w / 2 + 32 * k + tw + 10 * k, y + 1);
      // pin
      c.fillStyle = course.pal.accent;
      c.beginPath();
      c.moveTo(x - 4 * k, y + h / 2 - 1);
      c.lineTo(x + 4 * k, y + h / 2 - 1);
      c.lineTo(x, y + h / 2 + 6 * k);
      c.fill();
      c.textBaseline = "alphabetic";
      c.textAlign = "center";
      c.globalAlpha = 1;
    }
    void lightFor;
  }
}
