import { THEMES, type Theme } from "./themes";
import { HX, HY, Q, SIDE } from "./prims";
import {
  bridgeSprite, buildingSprite, decorSprite, foundationSprite, purgeSprites, queueJob, queueWarmup, roadSprite, runWarmup, tileSprite, warmRemaining, type Sprite,
} from "./sprites";
import { LINKS, layoutIslands, planOf, tierOf, tilesFor, tkey, townLevel, type Plan } from "./world";
import { clamp, easeInCubic, easeOutBack, easeOutCubic, easeOutElastic, mix, rgba } from "./util";

export type IslandInput = { lectures: number; xp: number };
export type QualityMode = "auto" | "high" | "low";
export type TimeOfDay = "day" | "dusk" | "night";
export type Stats = { fps: number; buildings: number; tiles: number; drawn: number; quality: number };
export type EngineEvent =
  | { type: "grow"; island: number; added: number }
  | { type: "upgrade"; island: number; count: number; keep?: number }
  | { type: "new"; island: number };
export type Callbacks = { onSelect: (i: number) => void; onStats: (s: Stats) => void; onEvent: (e: EngineEvent) => void };

type Item = {
  id: string; spr: Sprite; x: number; y: number; key: number; layer: 0 | 1; ti: number; tj: number; k: number;
  born: number; delay: number; dur: number; lift: number; upT: number; sc: number; plot: number; vis: number; cy: number;
  /** upgrade choreography */
  prev: Sprite | null; upFx: number; fxT: number; landed: boolean; upCol: string; upLabel: string;
};
type Cache = { c: HTMLCanvasElement; w: number; h: number };
type Anc = { a: Sprite["anchors"][number]; it: Item; seed: number };
type Isl = {
  idx: number; th: Theme; plan: Plan; N: number; lectures: number; xp: number; level: number;
  items: Map<string, Item>; tiles: Item[]; objs: Item[]; anchors: Anc[];
  bnds: { x0: number; y0: number; x1: number; y1: number }; bottom: number;
  pos: [number, number]; target: [number, number]; bridge: [number, number][]; bridgeSig: string;
  under: Cache | null; over: Cache | null; cacheScale: number; wantScale: number;
  animUntil: number; dirty: boolean; cacheDirty: boolean; first: boolean; shownN: number; tiers: number[];
  hl: number; sl: number; maxLift: number; hp: [number, number]; exit: number; exitStart: number; born: number;
};
type Particle = { kind: "dust" | "spark" | "ring" | "chip" | "beam"; x: number; y: number; vx: number; vy: number; t0: number; life: number; r: number; col: string };
type Pop = { x: number; y: number; t0: number; text: string; col: string };

const lerpv = (a: number, b: number, k: number) => a + (b - a) * k;
/** total length of the construction sequence (seconds) */
const UP = 2.3;
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const whiteCache = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();
/** a flat warm-white silhouette of a sprite, used for the "it's done!" flash */
function whiteOf(sp: Sprite) {
  let w = whiteCache.get(sp.c);
  if (!w) {
    w = document.createElement("canvas");
    w.width = sp.c.width;
    w.height = sp.c.height;
    const x = w.getContext("2d")!;
    x.drawImage(sp.c, 0, 0);
    x.globalCompositeOperation = "source-in";
    x.fillStyle = "#fff4d0";
    x.fillRect(0, 0, w.width, w.height);
    whiteCache.set(sp.c, w);
  }
  return w;
}
const MAXQ = [1, 1.25, 1.5];

export class RealmEngine {
  private cv: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private cb: Callbacks;
  private W = 800;
  private H = 500;
  private dpr = 1;
  private isl: Isl[] = [];
  private ghosts: Isl[] = [];
  private now = 0;
  private raf = 0;
  private last = 0;
  private cam = { z: 1.2, x: 0, y: 0 };
  private camT = { z: 1.2, x: 0, y: 0 };
  private pad = { l: 24, r: 24, t: 90, b: 100 };
  private fitDirty = true;
  private sel = 0;
  private ptr: { x: number; y: number; in: boolean } = { x: 0, y: 0, in: false };
  private hover = -1;
  private hoverLost = 0;
  private downAt: [number, number] | null = null;
  private tod: TimeOfDay = "day";
  private todN = 0;
  private todD = 0;
  private qMode: QualityMode = "auto";
  private q = 2;
  private ema = 16;
  private slow = 0;
  private parts: Particle[] = [];
  private pops: Pop[] = [];
  private bg: HTMLCanvasElement | null = null;
  private wave: HTMLCanvasElement;
  private clouds: { x: number; y: number; s: number; v: number; k: number }[] = [];
  private cloudSpr: HTMLCanvasElement[] = [];
  private birds: { ph: number; r: number; sp: number; cy: number }[] = [];
  private glowCache = new Map<string, HTMLCanvasElement>();
  private labelW = new Map<string, number>();
  private drawn = 0;
  private frames = 0;
  private pat: CanvasPattern | null = null;
  private wall = 0;
  private statWall = 0;
  private ro: ResizeObserver;
  private io: IntersectionObserver | null = null;
  private visible = true;
  private lastDraw = 0;
  private pickTick = 0;
  private hit: { idx: number; i: number; j: number } | null = null;
  private destroyed = false;
  private introDone = false;
  private sparkles: { x: number; y: number; ph: number }[] = [];

  constructor(canvas: HTMLCanvasElement, cb: Callbacks) {
    this.cv = canvas;
    this.ctx = canvas.getContext("2d", { alpha: false })!;
    this.cb = cb;
    this.wave = this.makeWave();
    this.cloudSpr = [0, 1, 2].map((k) => this.makeCloud(k));
    for (let k = 0; k < 6; k++) this.clouds.push({ x: Math.random(), y: Math.random(), s: 0.7 + Math.random() * 0.8, v: 5 + Math.random() * 8, k: k % 3 });
    for (let k = 0; k < 5; k++) this.birds.push({ ph: Math.random() * 6.28, r: 0.25 + Math.random() * 0.2, sp: 0.12 + Math.random() * 0.1, cy: 0.2 + Math.random() * 0.4 });
    for (let k = 0; k < 40; k++) this.sparkles.push({ x: Math.random(), y: Math.random(), ph: Math.random() * 6.28 });
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas.parentElement ?? canvas);
    if (typeof IntersectionObserver !== "undefined") {
      this.io = new IntersectionObserver((en) => (this.visible = en[en.length - 1].isIntersecting));
      this.io.observe(canvas);
    }
    canvas.addEventListener("pointermove", this.onMove);
    canvas.addEventListener("pointerleave", this.onLeave);
    canvas.addEventListener("pointerdown", this.onDown);
    canvas.addEventListener("pointerup", this.onUp);
    this.resize();
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  /* ───────────── public API ───────────── */
  setProgress(list: IslandInput[]) {
    list.forEach((inp, i) => {
      if (i >= THEMES.length) return;
      let s = this.isl[i];
      if (!s) {
        const th = THEMES[i];
        s = {
          idx: i, th, plan: planOf(i), N: tilesFor(inp.lectures), lectures: inp.lectures, xp: inp.xp, level: townLevel(inp.xp),
          items: new Map(), tiles: [], objs: [], anchors: [], bnds: { x0: -50, y0: -50, x1: 50, y1: 50 }, bottom: 0,
          pos: [0, 0], target: [0, 0], bridge: [], bridgeSig: "", under: null, over: null, cacheScale: 1, wantScale: 1,
          animUntil: 0, dirty: true, cacheDirty: false, first: true, shownN: 0, tiers: [], hl: 0, sl: 0, maxLift: 0, hp: [0, 0],
          exit: -1, exitStart: 0, born: this.now,
        };
        this.isl[i] = s;
        if (this.introDone) this.cb.onEvent({ type: "new", island: i });
        this.relayout(true);
        if (this.introDone) {
          const p = this.worldOf(s, 0, 0);
          this.ring(p[0], p[1], 2.2, th.ui);
          this.ring(p[0], p[1], 3.6, "#ffffff");
        }
      } else if (s.lectures !== inp.lectures || s.xp !== inp.xp) {
        s.lectures = inp.lectures;
        s.xp = inp.xp;
        s.N = tilesFor(inp.lectures);
        s.level = townLevel(inp.xp);
        s.dirty = true;
      }
    });
    while (this.isl.length > list.length) {
      const g = this.isl.pop()!;
      g.exit = 0;
      g.exitStart = this.now;
      this.ghosts.push(g);
    }
    this.relayout(false);
    queueWarmup(this.isl.map((s) => s.idx));
  }
  setSelected(i: number) {
    this.sel = i;
  }
  setTime(t: TimeOfDay) {
    this.tod = t;
  }
  setQuality(m: QualityMode) {
    this.qMode = m;
    this.q = m === "low" ? 0 : 2;
    this.slow = 0;
    this.resize();
  }
  setPadding(p: { l: number; r: number; t: number; b: number }) {
    this.pad = p;
    this.fitDirty = true;
  }
  popText(i: number, text: string, col: string) {
    const s = this.isl[i];
    if (!s) return;
    const w = this.worldOf(s, 0, 0);
    this.pops.push({ x: w[0], y: w[1] + s.bnds.y0 * 0.55, t0: this.now, text, col });
    if (this.pops.length > 12) this.pops.shift();
  }
  celebrate(i: number) {
    const s = this.isl[i] ?? this.isl[0];
    if (!s) return;
    const cols = ["#ffd25e", "#ff8a5b", "#6cc8ff", "#ff7eb0", "#a98bff", "#6fd35b"];
    for (let k = 0; k < 14; k++) {
      const p = s.plan.plots[k % s.plan.plots.length];
      const w = this.worldOf(s, (p.ci - p.cj) * HX, (p.ci + p.cj) * HY - 60);
      for (let n = 0; n < 8; n++) this.spark(w[0], w[1], cols[(k + n) % cols.length], 1 + k * 0.05);
    }
  }
  reset() {
    for (const s of this.isl) {
      s.exit = 0;
      s.exitStart = this.now;
      this.ghosts.push(s);
    }
    this.isl = [];
    this.introDone = false;
    setTimeout(() => (this.introDone = true), 1200);
    setTimeout(() => {
      if (!this.destroyed) purgeSprites(new Set(this.isl.filter(Boolean).map((s) => s.th.id)));
    }, 2200);
  }
  destroy() {
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.io?.disconnect();
    this.cv.removeEventListener("pointermove", this.onMove);
    this.cv.removeEventListener("pointerleave", this.onLeave);
    this.cv.removeEventListener("pointerdown", this.onDown);
    this.cv.removeEventListener("pointerup", this.onUp);
  }

  /* ───────────── input ───────────── */
  private onMove = (e: PointerEvent) => {
    const r = this.cv.getBoundingClientRect();
    this.ptr = { x: e.clientX - r.left, y: e.clientY - r.top, in: true };
  };
  private onLeave = () => {
    this.ptr.in = false;
  };
  private onDown = (e: PointerEvent) => {
    this.onMove(e);
    this.downAt = [e.clientX, e.clientY];
  };
  private onUp = (e: PointerEvent) => {
    if (!this.downAt) return;
    const moved = Math.hypot(e.clientX - this.downAt[0], e.clientY - this.downAt[1]);
    this.downAt = null;
    if (moved > 8) return;
    const h = this.pick();
    if (h) {
      this.cb.onSelect(h.idx);
      const s = this.isl[h.idx];
      const w = this.worldOf(s, (h.i - h.j) * HX, (h.i + h.j) * HY);
      this.ring(w[0], w[1], 1.3, s.th.ui);
    }
  };
  private pick(): { idx: number; i: number; j: number } | null {
    if (!this.ptr.in) return null;
    const order = this.isl.filter(Boolean).sort((a, b) => b.pos[0] + b.pos[1] - (a.pos[0] + a.pos[1]));
    const z = this.cam.z;
    for (const dy of [0, 22, 44, 70, 100]) {
      const wx = (this.ptr.x - this.cam.x) / z;
      const wy = (this.ptr.y + dy - this.cam.y) / z;
      for (const s of order) {
        const cx = (s.pos[0] - s.pos[1]) * HX;
        const cy = (s.pos[0] + s.pos[1]) * HY;
        const lx = wx - cx;
        const ly = wy - cy;
        const fi = (lx / HX + ly / HY) / 2;
        const fj = (ly / HY - lx / HX) / 2;
        const ti = Math.round(fi);
        const tj = Math.round(fj);
        const k = s.plan.at.get(tkey(ti, tj));
        if ((k !== undefined && k < s.N) || s.bridge.some((b) => b[0] === ti && b[1] === tj)) return { idx: s.idx, i: fi, j: fj };
      }
    }
    return null;
  }

  /* ───────────── layout ───────────── */
  private relayout(snap: boolean) {
    const L = layoutIslands(this.isl.map((s) => s.N));
    this.isl.forEach((s, i) => {
      s.target = L.pos[i];
      if (snap && s.first && s.shownN === 0) s.pos = [L.pos[i][0], L.pos[i][1]];
      const sig = L.bridge[i].map((b) => b.join(",")).join(";");
      if (sig !== s.bridgeSig) {
        s.bridgeSig = sig;
        s.bridge = L.bridge[i];
        s.dirty = true;
      }
    });
    this.fitDirty = true;
  }
  private worldOf(s: Isl, lx: number, ly: number): [number, number] {
    return [(s.pos[0] - s.pos[1]) * HX + lx, (s.pos[0] + s.pos[1]) * HY + ly];
  }

  /* ───────────── island build ───────────── */
  private rebuild(s: Isl) {
    const now = this.now;
    const { plan, th, N, level } = s;
    const wanted = new Map<string, Item>();
    const prevN = s.shownN;
    const tierNow: number[] = plan.plots.map((p) => (p.maxK < N ? tierOf(p, level) : 0));
    const keepT = tierNow[0];
    const dly = (k: number) => (s.first ? k * 0.008 + 0.1 : k >= prevN ? Math.min(1.8, (k - prevN) * 0.06) : 0);
    const put = (id: string, spr: Sprite, x: number, y: number, key: number, layer: 0 | 1, ti: number, tj: number, k: number, sc = 1, plot = -1) => {
      let it = s.items.get(id);
      if (it) {
        if (it.spr !== spr) {
          if (plot >= 0 && !s.first) {
            // a different sprite on a plot = construction / upgrade. Keep the old one for the choreography.
            it.prev = it.spr;
            it.upT = now;
            it.upFx = 0;
            it.fxT = 0;
          }
          it.spr = spr;
        }
        it.x = x; it.y = y; it.key = key; it.sc = sc;
      } else {
        const d = dly(k) + (layer ? 0.28 : 0);
        it = {
          id, spr, x, y, key, layer, ti, tj, k, born: now, delay: d, dur: layer ? 0.85 : 0.6, lift: 0, upT: -9, sc, plot, vis: 0, cy: y,
          prev: null, upFx: 2, fxT: 0, landed: s.first, upCol: "#ffd25e", upLabel: "",
        };
      }
      wanted.set(id, it);
    };
    const roadOn = (k: number) => {
      const o = plan.road.get(k);
      if (o === undefined) return false;
      const p = plan.plots[o];
      return p.maxK < N && tierNow[o] > 0;
    };
    const pathy = (i: number, j: number) => {
      const k = plan.at.get(tkey(i, j));
      if (k === undefined || k >= N) return false;
      if (roadOn(k)) return true;
      const po = plan.plotAt.get(tkey(i, j));
      return po !== undefined && tierNow[po] > 0;
    };
    for (let k = 0; k < N; k++) {
      const t = plan.tiles[k];
      const x = (t.i - t.j) * HX;
      const y = (t.i + t.j) * HY;
      const po = plan.plotAt.get(tkey(t.i, t.j));
      const dec = plan.decor.get(k);
      let spr: Sprite;
      if (po === 0 && keepT >= 3) spr = tileSprite(th, "plaza", 0);
      else if (dec && dec.kind === "pond") spr = tileSprite(th, "pond", 0);
      else if (roadOn(k)) {
        const m = (pathy(t.i + 1, t.j) ? 1 : 0) | (pathy(t.i, t.j + 1) ? 2 : 0) | (pathy(t.i - 1, t.j) ? 4 : 0) | (pathy(t.i, t.j - 1) ? 8 : 0);
        spr = roadSprite(th, m);
      } else spr = tileSprite(th, "g", t.v);
      put(`t${k}`, spr, x, y, t.i + t.j, 0, t.i, t.j, k);
      if (dec && dec.kind !== "pond") {
        const sc = dec.kind === "tree" ? 1.3 : dec.kind === "bush" ? 1.2 : 1.15;
        const gx = ((t.i + dec.ox) - (t.j + dec.oy)) * HX;
        const gy = ((t.i + dec.ox) + (t.j + dec.oy)) * HY;
        put(`d${k}`, decorSprite(th, dec.kind, dec.v), gx, gy, t.i + t.j + dec.ox + dec.oy - 1, 1, t.i, t.j, k, sc);
      }
    }
    s.bridge.forEach(([bi, bj], n) => {
      const axis = LINKS[s.idx].di !== 0 ? "i" : "j";
      put(`b${n}`, bridgeSprite(th, axis), (bi - bj) * HX, (bi + bj) * HY, bi + bj, 0, bi, bj, 0 + n);
    });
    plan.plots.forEach((p, n) => {
      if (p.maxK >= N) return;
      const tier = tierNow[n];
      const x = (p.ci - p.cj) * HX;
      const y = (p.ci + p.cj) * HY;
      const spr = tier > 0 ? buildingSprite(th, p.kind, tier, p.dir) : foundationSprite(th, p.fp);
      put(`p${n}`, spr, x, y, p.ci + p.cj - p.fp, 1, p.ci, p.cj, p.maxK, 1, n);
    });
    // events + particles
    const oldTiers = s.tiers;
    if (!s.first) {
      if (N > prevN) {
        this.cb.onEvent({ type: "grow", island: s.idx, added: N - prevN });
        const w = this.worldOf(s, 0, 0);
        this.ring(w[0], w[1], Math.sqrt(N) * 0.34, s.th.ui);
      }
      let count = 0;
      let keep: number | undefined;
      tierNow.forEach((t, n) => {
        if (t > (oldTiers[n] ?? 0)) {
          count++;
          if (n === 0) keep = t;
          const p = plan.plots[n];
          const w = this.worldOf(s, (p.ci - p.cj) * HX, (p.ci + p.cj) * HY);
          // upgrades cascade across the island instead of landing in lockstep
          const wait = Math.min(1.1, (count - 1) * 0.28);
          const it = wanted.get(`p${n}`);
          // anticipation: the ground rumbles and a dust skirt hides the swap
          const fx = () => {
            if (this.destroyed) return;
            this.dust(w[0], w[1]);
            this.dust(w[0], w[1] + 4);
            this.ring(w[0], w[1], 0.7 + p.fp * 0.4, "#f4ecdc");
          };
          if (wait > 0) setTimeout(fx, wait * 1000);
          else fx();
          if (it) {
            if (it.prev) it.upT = now + wait;
            it.upCol = th.ui;
            it.upLabel = n === 0 ? th.keepNames[t - 1] ?? "Keep" : `${th.names[p.kind] ?? p.kind} · Tier ${t}`;
          }
        }
      });
      if (count) this.cb.onEvent({ type: "upgrade", island: s.idx, count, keep });
    }
    s.tiers = tierNow;
    if (warmRemaining() < 60)
      plan.plots.forEach((p, n) => {
        if (p.maxK < N && tierNow[n] < p.maxTier) queueJob(() => void buildingSprite(th, p.kind, tierNow[n] + 1, p.dir));
      });
    s.items = wanted;
    s.tiles = [];
    s.objs = [];
    let maxEnd = 0;
    let bottom = -1e9;
    const b = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 };
    for (const it of wanted.values()) {
      (it.layer ? s.objs : s.tiles).push(it);
      maxEnd = Math.max(maxEnd, it.born + it.delay + it.dur);
      if (it.prev && it.upT > 0) maxEnd = Math.max(maxEnd, it.upT + UP);
      const sp = it.spr;
      b.x0 = Math.min(b.x0, it.x - sp.ox * it.sc);
      b.x1 = Math.max(b.x1, it.x + (sp.w - sp.ox) * it.sc);
      b.y0 = Math.min(b.y0, it.y - sp.oy * it.sc);
      b.y1 = Math.max(b.y1, it.y + (sp.h - sp.oy) * it.sc);
      if (!it.layer) bottom = Math.max(bottom, it.y + HY + SIDE);
    }
    const m = 34;
    s.bnds = { x0: b.x0 - m, y0: b.y0 - m * 0.6, x1: b.x1 + m, y1: b.y1 + m };
    s.bottom = bottom;
    const srt = (a: Item, c: Item) => a.key - c.key || a.ti - c.ti;
    s.tiles.sort(srt);
    s.objs.sort(srt);
    s.anchors = [];
    for (const it of s.objs) it.spr.anchors.forEach((a, n) => s.anchors.push({ a, it, seed: (it.k * 7 + n * 13) % 17 }));
    s.animUntil = maxEnd + 0.8;
    s.shownN = N;
    s.first = false;
    s.dirty = false;
    this.buildCache(s);
    this.fitDirty = true;
    if (!this.introDone) this.introDone = true;
  }
  private desiredScale() {
    return clamp(this.camT.z * this.dpr * 1.12, 0.5, Q);
  }
  private buildCache(s: Isl) {
    const b = s.bnds;
    let cs = this.desiredScale();
    s.wantScale = cs;
    const w0 = b.x1 - b.x0;
    const h0 = b.y1 - b.y0;
    // shared pixel budget: the more islands, the less each cache may hold (keeps total RAM roughly constant)
    const budget = clamp(5.5e6 / Math.max(1, this.isl.length), 1.3e6, 2.3e6);
    cs = Math.min(cs, Math.sqrt(budget / (w0 * h0)));
    const mk = (k = 1) => {
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.ceil(w0 * cs * k));
      c.height = Math.max(1, Math.ceil(h0 * cs * k));
      const x = c.getContext("2d")!;
      x.scale(cs * k, cs * k);
      x.translate(-b.x0, -b.y0);
      x.imageSmoothingQuality = "high";
      return { c, x };
    };
    // the soft shoreline glow is blurry by nature → a quarter of the pixels is plenty
    const u = mk(0.5);
    const th = s.th;
    const dia = (x: number, y: number, k: number) => {
      u.x.beginPath();
      u.x.moveTo(x, y - HY * k);
      u.x.lineTo(x + HX * k, y);
      u.x.lineTo(x, y + HY * k);
      u.x.lineTo(x - HX * k, y);
      u.x.closePath();
      u.x.fill();
    };
    for (const [k, a, col] of [[2.3, 0.05, th.shallow], [1.75, 0.07, th.shallow], [1.4, 0.1, th.shallow], [1.18, 0.16, "#ffffff"]] as [number, number, string][]) {
      u.x.fillStyle = rgba(col, a);
      for (const it of s.tiles) dia(it.x, it.y + SIDE + 2, k);
    }
    const o = mk();
    for (const it of s.tiles) this.blit(o.x, it);
    for (const it of s.objs) this.blit(o.x, it);
    for (const old of [s.under, s.over]) if (old) { old.c.width = 0; old.c.height = 0; }
    s.under = { c: u.c, w: w0, h: h0 };
    s.over = { c: o.c, w: w0, h: h0 };
    s.cacheScale = cs;
    s.cacheDirty = false;
  }
  private blit(c: CanvasRenderingContext2D, it: Item) {
    const sp = it.spr;
    c.drawImage(sp.c, it.x - sp.ox * it.sc, it.y - sp.oy * it.sc, sp.w * it.sc, sp.h * it.sc);
  }

  /* ───────────── effects ───────────── */
  private ring(x: number, y: number, r: number, col: string) {
    this.parts.push({ kind: "ring", x, y, vx: 0, vy: 0, t0: this.now, life: 1.1, r, col });
  }
  private dust(x: number, y: number) {
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * 6.28 + Math.random();
      this.parts.push({ kind: "dust", x: x + Math.cos(a) * 8, y: y + Math.sin(a) * 4, vx: Math.cos(a) * 26, vy: Math.sin(a) * 12 - 8, t0: this.now, life: 0.9 + Math.random() * 0.3, r: 6 + Math.random() * 6, col: "#f4ecdc" });
    }
  }
  private spark(x: number, y: number, col: string, sp = 1) {
    for (let k = 0; k < 6; k++) {
      const a = Math.random() * 6.28;
      this.parts.push({ kind: "spark", x, y, vx: Math.cos(a) * 40 * sp, vy: -50 - Math.random() * 60 * sp, t0: this.now, life: 1 + Math.random() * 0.6, r: 2 + Math.random() * 2.5, col });
    }
    if (this.parts.length > 400) this.parts.splice(0, this.parts.length - 400);
  }

  /* ───────────── sizing / assets ───────────── */
  private resize() {
    const r = (this.cv.parentElement ?? this.cv).getBoundingClientRect();
    this.W = Math.max(200, r.width);
    this.H = Math.max(160, r.height);
    const want = Math.min(window.devicePixelRatio || 1, MAXQ[this.q]);
    this.dpr = want;
    this.cv.width = Math.round(this.W * want);
    this.cv.height = Math.round(this.H * want);
    this.bg = null;
    this.pat = null;
    this.fitDirty = true;
    for (const s of this.isl) if (s) s.cacheDirty = true;
  }
  private makeBg() {
    const c = document.createElement("canvas");
    c.width = Math.round(this.W * this.dpr);
    c.height = Math.round(this.H * this.dpr);
    const x = c.getContext("2d")!;
    x.scale(this.dpr, this.dpr);
    const g = x.createLinearGradient(0, 0, 0, this.H);
    g.addColorStop(0, "#14587a");
    g.addColorStop(0.55, "#0e4262");
    g.addColorStop(1, "#092f48");
    x.fillStyle = g;
    x.fillRect(0, 0, this.W, this.H);
    const r = x.createRadialGradient(this.W * 0.42, this.H * 0.42, 10, this.W * 0.5, this.H * 0.5, Math.max(this.W, this.H) * 0.7);
    r.addColorStop(0, "rgba(120,230,230,.30)");
    r.addColorStop(0.5, "rgba(60,170,200,.10)");
    r.addColorStop(1, "rgba(0,0,0,.0)");
    x.fillStyle = r;
    x.fillRect(0, 0, this.W, this.H);
    return c;
  }
  private makeWave() {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 128;
    const x = c.getContext("2d")!;
    x.strokeStyle = "rgba(190,245,255,.5)";
    x.lineWidth = 1.4;
    x.lineCap = "round";
    for (let k = 0; k < 9; k++) {
      const px = ((k * 97) % 256), py = ((k * 53) % 128);
      for (const dx of [-256, 0, 256]) {
        x.beginPath();
        x.moveTo(px + dx - 14, py);
        x.quadraticCurveTo(px + dx - 7, py - 3, px + dx, py);
        x.quadraticCurveTo(px + dx + 7, py + 3, px + dx + 14, py);
        x.stroke();
      }
    }
    return c;
  }
  private makeCloud(k: number) {
    const c = document.createElement("canvas");
    c.width = 260;
    c.height = 110;
    const x = c.getContext("2d")!;
    const blobs = [[[60, 70, 34], [105, 52, 44], [152, 62, 38], [196, 74, 28], [120, 78, 40]], [[70, 66, 30], [112, 46, 40], [160, 66, 34], [100, 76, 34]], [[50, 72, 26], [95, 56, 36], [140, 48, 38], [185, 66, 32], [130, 78, 36]]][k];
    for (const [bx, by, br] of blobs) {
      const g = x.createRadialGradient(bx, by, 2, bx, by, br);
      g.addColorStop(0, "rgba(255,255,255,.95)");
      g.addColorStop(0.7, "rgba(255,255,255,.55)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      x.fillStyle = g;
      x.beginPath();
      x.arc(bx, by, br, 0, 7);
      x.fill();
    }
    return c;
  }
  private glow(col: string) {
    let c = this.glowCache.get(col);
    if (!c) {
      c = document.createElement("canvas");
      c.width = c.height = 64;
      const x = c.getContext("2d")!;
      const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, rgba(col.startsWith("#") ? col : "#ffd27a", 0.95));
      g.addColorStop(0.35, rgba(col.startsWith("#") ? col : "#ffd27a", 0.35));
      g.addColorStop(1, rgba(col.startsWith("#") ? col : "#ffd27a", 0));
      x.fillStyle = g;
      x.fillRect(0, 0, 64, 64);
      this.glowCache.set(col, c);
    }
    return c;
  }

  /* ───────────── camera ───────────── */
  private fit() {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const s of this.isl) {
      if (!s) continue;
      const cx = (s.target[0] - s.target[1]) * HX;
      const cy = (s.target[0] + s.target[1]) * HY;
      x0 = Math.min(x0, cx + s.bnds.x0 + 24);
      x1 = Math.max(x1, cx + s.bnds.x1 - 24);
      y0 = Math.min(y0, cy + s.bnds.y0 + 20);
      y1 = Math.max(y1, cy + s.bnds.y1 - 20);
    }
    if (x1 < x0) return;
    const aw = Math.max(80, this.W - this.pad.l - this.pad.r);
    const ah = Math.max(80, this.H - this.pad.t - this.pad.b);
    const z = clamp(Math.min(aw / (x1 - x0), ah / (y1 - y0)), 0.14, 1.7);
    this.camT.z = z;
    this.camT.x = this.pad.l + aw / 2 - z * (x0 + x1) / 2;
    this.camT.y = this.pad.t + ah / 2 - z * (y0 + y1) / 2;
    this.fitDirty = false;
  }

  /* ───────────── frame ───────────── */
  private loop = (ts: number) => {
    if (this.destroyed) return;
    this.raf = requestAnimationFrame(this.loop);
    if (!this.visible || document.hidden) {
      this.last = ts;
      return;
    }
    // "Light" mode runs at ~30fps: half the CPU/GPU work and battery
    if (this.q === 0 && ts - this.lastDraw < 30) return;
    this.lastDraw = ts;
    const raw = (ts - this.last) / 1000;
    const dt = Math.min(0.05, raw);
    this.last = ts;
    this.wall += raw;
    this.now += dt;
    const t0 = performance.now();
    this.frame(dt);
    const ms = performance.now() - t0 + dt * 0; // cpu cost of our frame
    // adaptive quality: use the real frame interval
    const real = Math.min(raw, 0.5) * 1000;
    this.ema = lerpv(this.ema, real, 0.04);
    if (this.qMode === "auto" && this.q > 0 && this.now > 3) {
      if (this.ema > 40) this.slow += Math.min(raw, 0.5);
      else this.slow = Math.max(0, this.slow - dt * 0.5);
      if (this.slow > 2.5) {
        this.q--;
        this.slow = 0;
        this.ema = 16;
        this.resize();
      }
    }
    this.frames++;
    if (this.wall - this.statWall > 0.6) {
      let b = 0, tl = 0;
      for (const s of this.isl) if (s) { b += s.tiers.filter((t) => t > 0).length; tl += s.N; }
      this.cb.onStats({ fps: Math.round(this.frames / Math.max(0.01, this.wall - this.statWall)), buildings: b, tiles: tl, drawn: this.drawn, quality: this.q });
      this.statWall = this.wall;
      this.frames = 0;
    }
    void ms;
  };

  private frame(dt: number) {
    const c = this.ctx;
    const now = this.now;
    // build queue — at most a few islands per frame, within budget
    const tb = performance.now();
    for (const s of this.isl) {
      if (!s) continue;
      if (s.dirty) {
        this.rebuild(s);
        if (performance.now() - tb > 9) break;
      }
    }
    if (performance.now() - tb < 6) {
      for (const s of this.isl) {
        if (!s || s.dirty || now < s.animUntil) continue;
        if (s.cacheDirty || Math.abs(Math.log(this.desiredScale() / s.wantScale)) > 0.4) {
          if (Math.abs(this.cam.z - this.camT.z) < 0.02) {
            this.buildCache(s);
            break;
          }
        }
      }
    }
    if (this.fitDirty) this.fit();
    if (dt < 0.024 && performance.now() - tb < 5) runWarmup(3);
    const kc = 1 - Math.exp(-dt * 3.2);
    this.cam.z = lerpv(this.cam.z, this.camT.z, kc);
    this.cam.x = lerpv(this.cam.x, this.camT.x, kc);
    this.cam.y = lerpv(this.cam.y, this.camT.y, kc);
    const kp = 1 - Math.exp(-dt * 4.2);
    for (const s of this.isl) {
      if (!s) continue;
      s.pos[0] = lerpv(s.pos[0], s.target[0], kp);
      s.pos[1] = lerpv(s.pos[1], s.target[1], kp);
      if (Math.abs(s.pos[0] - s.target[0]) < 0.001) s.pos[0] = s.target[0];
      if (Math.abs(s.pos[1] - s.target[1]) < 0.001) s.pos[1] = s.target[1];
    }
    // hover
    if (this.ptr.in && (this.pickTick++ & 1) === 0) this.hit = this.pick();
    else if (!this.ptr.in) this.hit = null;
    const hit = this.hit;
    if (hit) {
      this.hover = hit.idx;
      this.hoverLost = 0;
      const s = this.isl[hit.idx];
      const kk = 1 - Math.exp(-dt * 16);
      s.hp = [lerpv(s.hp[0], hit.i, kk), lerpv(s.hp[1], hit.j, kk)];
      if (s.hl < 0.02) s.hp = [hit.i, hit.j];
    } else {
      this.hoverLost += dt;
      if (this.hoverLost > 0.12) this.hover = -1;
    }
    const todT = this.tod === "night" ? [1, 0] : this.tod === "dusk" ? [0, 1] : [0, 0];
    const kt = 1 - Math.exp(-dt * 2);
    this.todN = lerpv(this.todN, todT[0], kt);
    this.todD = lerpv(this.todD, todT[1], kt);

    // ── draw
    this.drawn = 0;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (!this.bg) this.bg = this.makeBg();
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = "medium";
    c.drawImage(this.bg, 0, 0, this.W, this.H);
    this.drawWater(c);
    const all = [...this.isl.filter(Boolean), ...this.ghosts].sort((a, b) => a.pos[0] + a.pos[1] - (b.pos[0] + b.pos[1]));
    for (const s of all) this.drawIsland(c, s, dt);
    this.ghosts = this.ghosts.filter((g) => {
      if (now - g.exitStart < 1.4) return true;
      for (const old of [g.under, g.over]) if (old) { old.c.width = 0; old.c.height = 0; }
      g.under = g.over = null;
      return false;
    });
    if (this.q >= 1) this.drawBirds(c);
    this.drawParts(c);
    this.drawLabels(c);
    if (this.q >= 1) this.drawClouds(c, dt);
    this.drawTod(c);
    this.drawPops(c);
  }

  private drawWater(c: CanvasRenderingContext2D) {
    const t = this.now;
    if (this.q >= 1) {
      const pat = this.pat ?? (this.pat = c.createPattern(this.wave, "repeat"));
      if (pat) {
        c.save();
        c.globalAlpha = 0.16 + 0.05 * Math.sin(t * 0.6);
        c.translate((t * 7) % 256, (t * 3.5) % 128);
        c.fillStyle = pat;
        c.fillRect(-256, -128, this.W + 512, this.H + 256);
        c.restore();
      }
    }
    if (this.q >= 2) {
      c.fillStyle = "#e6ffff";
      for (const sp of this.sparkles) {
        const a = Math.max(0, Math.sin(t * 1.4 + sp.ph));
        if (a < 0.6) continue;
        c.globalAlpha = (a - 0.6) * 1.6;
        const x = sp.x * this.W;
        const y = sp.y * this.H;
        c.fillRect(x - 3, y, 6, 1);
        c.fillRect(x, y - 1.5, 1, 3);
      }
      c.globalAlpha = 1;
    }
  }

  private evalItem(it: Item, s: Isl, now: number, exitP: number) {
    const lt = now - it.born - it.delay;
    if (lt < 0) {
      it.vis = 0;
      return null;
    }
    const t = lt / it.dur;
    let dy = 0, sx = 1, sy = 1, a = 1;
    if (t < 1) {
      if (it.layer === 0) {
        dy = (1 - easeOutBack(t)) * 46;
        a = Math.min(1, t * 3.5);
      } else {
        const e = easeOutElastic(t);
        sx = Math.max(0.01, e * (1 - 0.1 * (1 - t)));
        sy = Math.max(0.01, e * (1 + 0.1 * (1 - t)));
        a = Math.min(1, t * 5);
        dy = (1 - easeOutCubic(t)) * 6;
      }
    }
    // landing: a little puff of dust where each new tile / building touches down
    if (t >= 1 && !it.landed && exitP < 0) {
      it.landed = true;
      if (this.parts.length < 220) {
        const w = this.worldOf(s, it.x, it.y);
        if (it.layer === 0) this.puff(w[0], w[1] + 10, 3);
        else if (it.plot >= 0) this.puff(w[0], w[1], 6);
      }
    }
    if (exitP >= 0) {
      const rank = it.k / Math.max(1, s.N);
      const ep = clamp(exitP * 1.6 - (1 - rank) * 0.6, 0, 1);
      dy += easeInCubic(ep) * 60;
      a *= 1 - ep;
      if (it.layer) { sx *= 1 - 0.4 * ep; sy *= 1 - 0.4 * ep; }
    }
    const upu = it.prev ? (now - it.upT) / UP : 2;
    it.vis = t >= 1 && exitP < 0 && (upu >= 0.78 || upu < 0) ? 1 : 0;
    return { dy, sx, sy, a };
  }

  /** world-space helper for effects fired while painting an island (c is already in island space) */
  private fxAt(s: Isl, x: number, y: number): [number, number] {
    return this.worldOf(s, x, y);
  }

  /** cheap little dust cloud */
  private puff(x: number, y: number, n = 4) {
    for (let k = 0; k < n; k++) {
      const a = (k / n) * 6.28 + Math.random();
      this.parts.push({ kind: "dust", x: x + Math.cos(a) * 5, y: y + Math.sin(a) * 2.5, vx: Math.cos(a) * 16, vy: Math.sin(a) * 7 - 5, t0: this.now, life: 0.6 + Math.random() * 0.3, r: 3.5 + Math.random() * 3, col: "#f4ecdc" });
    }
  }

  /** timber scaffold around a plot; rises together with the construction line */
  private scaffold(c: CanvasRenderingContext2D, fp: number, height: number, alpha: number, drop: number) {
    if (alpha <= 0.01 || height < 6) return;
    const hs = fp * 0.44 + 0.1;
    const pt = (i: number, j: number, z: number): [number, number] => [(i - j) * HX, (i + j) * HY - z + drop];
    const wood = "#c8965a", woodD = "#7a4f2a", plank = "#e2b877";
    c.save();
    c.globalAlpha = alpha;
    c.lineCap = "round";
    const post = (i: number, j: number, hh: number) => {
      const a = pt(i, j, 0), b = pt(i, j, hh);
      c.strokeStyle = woodD;
      c.lineWidth = 3.4;
      c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke();
      c.strokeStyle = wood;
      c.lineWidth = 2;
      c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke();
    };
    const rail = (i0: number, j0: number, i1: number, j1: number, z: number) => {
      const a = pt(i0, j0, z), b = pt(i1, j1, z);
      c.strokeStyle = woodD;
      c.lineWidth = 2.6;
      c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke();
      c.strokeStyle = plank;
      c.lineWidth = 1.2;
      c.beginPath(); c.moveTo(a[0], a[1] - 0.5); c.lineTo(b[0], b[1] - 0.5); c.stroke();
    };
    const brace = (i0: number, j0: number, z0: number, i1: number, j1: number, z1: number) => {
      const a = pt(i0, j0, z0), b = pt(i1, j1, z1);
      c.strokeStyle = "rgba(122,79,42,.9)";
      c.lineWidth = 1.5;
      c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke();
    };
    const lv: number[] = [];
    for (let z = 16; z < height; z += 22) lv.push(z);
    // back posts first
    post(-hs, -hs, height);
    for (const z of lv) { rail(-hs, -hs, hs, -hs, z); rail(-hs, -hs, -hs, hs, z); }
    // front corners
    post(-hs, hs, height);
    post(hs, hs, height);
    post(hs, -hs, height);
    let lo = 0;
    for (const z of lv) {
      rail(-hs, hs, hs, hs, z);
      rail(hs, -hs, hs, hs, z);
      brace(-hs, hs, lo, hs, hs, z);
      brace(hs, hs, lo, hs, -hs, z);
      lo = z;
    }
    // working platform plank on the top level
    if (lv.length) {
      const z = lv[lv.length - 1];
      c.fillStyle = "rgba(226,184,119,.9)";
      c.strokeStyle = woodD;
      c.lineWidth = 0.8;
      const q = [pt(-hs, hs, z), pt(hs, hs, z), pt(hs, hs + 0.12, z), pt(-hs, hs + 0.12, z)];
      c.beginPath(); q.forEach((p2, n) => (n ? c.lineTo(p2[0], p2[1]) : c.moveTo(p2[0], p2[1]))); c.closePath(); c.fill(); c.stroke();
    }
    // hanging rope + bucket for flavour
    const r0 = pt(hs * 0.2, hs, height), r1 = pt(hs * 0.2, hs, Math.max(4, height - 22));
    c.strokeStyle = "#e8d9b0";
    c.lineWidth = 0.9;
    c.beginPath(); c.moveTo(r0[0], r0[1]); c.lineTo(r1[0], r1[1]); c.stroke();
    c.fillStyle = "#6a4a2c";
    c.fillRect(r1[0] - 2.6, r1[1], 5.2, 4);
    c.restore();
  }

  /** The whole construction beat for one plot. Returns true if it handled drawing. */
  private paintUpgrade(c: CanvasRenderingContext2D, s: Isl, it: Item, u: number, y: number, e: { dy: number; sx: number; sy: number; a: number }) {
    const now = this.now;
    const sp = it.spr;
    const pv = it.prev!;
    const sc = it.sc;
    const x = it.x;
    const fp = s.plan.plots[it.plot]?.fp ?? 1;
    const A = 0.14, B0 = 0.14, B1 = 0.7;
    const shake = u > A && u < B1 ? Math.sin(now * 58) * 0.9 * Math.min(1, (u - A) * 10) : 0;
    const bottom = (sp.h - sp.oy) * sc;
    const pH = sp.h * sc;
    const fadeIn = e.a;
    c.save();
    c.translate(x + shake, y + e.dy);
    if (fadeIn < 1) c.globalAlpha = fadeIn;

    // ground glow: a golden pulse on the plot while the builders are at work
    if (u < B1 + 0.1) {
      const gk = Math.min(1, u / 0.12) * (u > B1 ? 1 - (u - B1) / 0.1 : 1);
      const rr = (0.55 + fp * 0.5) * HX;
      c.save();
      c.globalCompositeOperation = "lighter";
      c.scale(1, 0.5);
      const gg = c.createRadialGradient(0, 0, 2, 0, 0, rr * 1.5);
      const pulse = 0.65 + 0.35 * Math.sin(now * 9);
      gg.addColorStop(0, `rgba(255,214,110,${0.55 * gk * pulse})`);
      gg.addColorStop(1, "rgba(255,214,110,0)");
      c.fillStyle = gg;
      c.beginPath(); c.arc(0, 0, rr * 1.5, 0, 7); c.fill();
      c.restore();
    }

    // 1) the old building — squats, then dissolves behind the dust
    if (u < 0.42) {
      const q = Math.min(1, u / A);
      const sq = Math.sin(q * Math.PI * 0.5);
      const fade = u < B0 ? 1 : 1 - easeOutCubic((u - B0) / (0.42 - B0));
      c.save();
      c.globalAlpha *= fade;
      const sink = u < B0 ? 0 : easeOutCubic((u - B0) / 0.3) * 0.12;
      c.scale(1 + 0.05 * sq + sink * 0.2, 1 - 0.07 * sq - sink);
      c.drawImage(pv.c, -pv.ox * sc, -pv.oy * sc, pv.w * sc, pv.h * sc);
      c.restore();
    }

    // 2) the new building climbs out of the ground
    let lineY = bottom;
    if (u >= B0) {
      const p = u >= B1 ? 1 : easeInOut((u - B0) / (B1 - B0));
      lineY = bottom - p * pH;
      const pop = u >= B1 ? (u - B1) / (1 - B1) : -1;
      c.save();
      if (pop >= 0) {
        const k = Math.sin(pop * Math.PI * 2.4) * Math.pow(1 - pop, 1.6);
        c.scale(1 + 0.07 * k, 1 - 0.09 * k);
      }
      if (p < 1) {
        c.beginPath();
        c.rect(-sp.ox * sc - 4, lineY, sp.w * sc + 8, bottom - lineY + 6);
        c.clip();
      }
      c.drawImage(sp.c, -sp.ox * sc, -sp.oy * sc, sp.w * sc, sp.h * sc);
      // glowing construction line
      if (p < 1) {
        c.globalCompositeOperation = "lighter";
        const lw = Math.max(26, sp.w * sc * 0.34);
        const lg = c.createRadialGradient(0, lineY, 1, 0, lineY, lw);
        lg.addColorStop(0, "rgba(255,236,160,.85)");
        lg.addColorStop(0.5, "rgba(255,190,90,.3)");
        lg.addColorStop(1, "rgba(255,190,90,0)");
        c.fillStyle = lg;
        c.save();
        c.translate(0, lineY);
        c.scale(1, 0.34);
        c.translate(0, -lineY);
        c.beginPath(); c.arc(0, lineY, lw, 0, 7); c.fill();
        c.restore();
      }
      c.restore();
      // the completion flash
      if (pop >= 0 && pop < 0.35) {
        const wh = whiteOf(sp);
        c.save();
        c.globalAlpha *= (1 - pop / 0.35) * 0.9;
        c.drawImage(wh, -sp.ox * sc, -sp.oy * sc, sp.w * sc, sp.h * sc);
        c.restore();
      }
    }

    // 3) scaffolding — grows with the build and falls away at the end
    {
      const grow = easeOutCubic(Math.min(1, u / A));
      const Hmin = 12 + (Math.min(70, pH * 0.5) - 12) * grow;
      const Hc = Math.max(Hmin, bottom - lineY + 14);
      let al = Math.min(1, u / 0.07);
      let drop = 0;
      if (u > B1) {
        const q = (u - B1) / 0.2;
        al = 1 - Math.min(1, q);
        drop = q * q * 26;
      }
      this.scaffold(c, fp, Math.min(Hc, pH + 10), al, drop);
    }
    c.restore();

    // ── effects (world space)
    const base = this.fxAt(s, x, y);
    if (u >= A && u < B1 && now - it.fxT > 0.075) {
      it.fxT = now;
      // flying chips + dust at the foot, sparks along the climbing line
      for (let k = 0; k < 2; k++) {
        const a = Math.random() * 6.28;
        this.parts.push({ kind: "chip", x: base[0] + Math.cos(a) * 14 * fp, y: base[1] + Math.sin(a) * 6 * fp, vx: Math.cos(a) * 34, vy: -40 - Math.random() * 50, t0: now, life: 0.7 + Math.random() * 0.3, r: 1.6 + Math.random() * 1.4, col: k ? "#c8965a" : "#e8d9b0" });
      }
      this.puff(base[0] + (Math.random() - 0.5) * 30 * fp, base[1] + 4, 2);
      const sx = base[0] + (Math.random() - 0.5) * sp.w * sc * 0.3;
      this.parts.push({ kind: "spark", x: sx, y: base[1] + lineY, vx: (Math.random() - 0.5) * 50, vy: -20 - Math.random() * 30, t0: now, life: 0.6, r: 1.6 + Math.random() * 1.6, col: Math.random() < 0.5 ? "#ffe9a0" : "#ffffff" });
    }
    if (it.upFx === 0 && u >= B1) {
      it.upFx = 1;
      this.upgradeBurst(s, it, base, pH);
    }
    if (u >= 1) it.prev = null;
  }

  private upgradeBurst(s: Isl, it: Item, base: [number, number], pH: number) {
    const now = this.now;
    const fp = s.plan.plots[it.plot]?.fp ?? 1;
    this.ring(base[0], base[1], 1.1 + fp * 0.6, "#fff2c0");
    this.ring(base[0], base[1], 1.9 + fp * 0.9, it.upCol);
    setTimeout(() => { if (!this.destroyed) this.ring(base[0], base[1], 2.8 + fp * 1.1, "#ffd25e"); }, 140);
    this.parts.push({ kind: "beam", x: base[0], y: base[1], vx: 0, vy: 0, t0: now, life: 1.2, r: 16 + fp * 6, col: it.upCol });
    this.dust(base[0], base[1]);
    const cols = ["#ffd25e", "#fff2c0", it.upCol, "#ffffff"];
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * 6.28;
      this.parts.push({ kind: "spark", x: base[0], y: base[1] - Math.min(pH * 0.4, 50), vx: Math.cos(a) * (50 + Math.random() * 50), vy: Math.sin(a) * 28 - 60 - Math.random() * 40, t0: now, life: 1 + Math.random() * 0.7, r: 2 + Math.random() * 2.6, col: cols[k % cols.length] });
    }
    for (let k = 0; k < 10; k++) {
      const a = Math.random() * 6.28;
      this.parts.push({ kind: "chip", x: base[0], y: base[1] - 4, vx: Math.cos(a) * 60, vy: -70 - Math.random() * 60, t0: now, life: 0.9, r: 1.8 + Math.random() * 1.6, col: k % 2 ? "#ffd25e" : it.upCol });
    }
    if (this.parts.length > 420) this.parts.splice(0, this.parts.length - 420);
    if (it.upLabel) {
      let py = base[1] - Math.min(pH * 0.95, 120);
      // keep simultaneous labels from stacking on top of each other
      for (let tries = 0; tries < 4; tries++) {
        const hit = this.pops.some((q) => now - q.t0 < 1.2 && Math.abs(q.x - base[0]) < 170 && Math.abs(q.y - py) < 22);
        if (!hit) break;
        py -= 24;
      }
      this.pops.push({ x: base[0], y: py, t0: now, text: `▲ ${it.upLabel}`, col: "#ffe08a" });
    }
    if (this.pops.length > 12) this.pops.shift();
  }

  private drawIsland(c: CanvasRenderingContext2D, s: Isl, dt: number) {
    const now = this.now;
    const z = this.cam.z;
    const exitP = s.exit >= 0 ? clamp((now - s.exitStart) / 1.0, 0, 1) : -1;
    const ghost = exitP >= 0;
    const hov = !ghost && this.hover === s.idx;
    s.hl = lerpv(s.hl, hov ? 1 : 0, 1 - Math.exp(-dt * 9));
    s.sl = lerpv(s.sl, !ghost && this.sel === s.idx ? 1 : 0, 1 - Math.exp(-dt * 6));
    const lift = s.hl * 5 + s.sl * 3;
    const cx = (s.pos[0] - s.pos[1]) * HX;
    const cy = (s.pos[0] + s.pos[1]) * HY;
    const sx = this.cam.x + cx * z;
    const sy = this.cam.y + cy * z - lift * z;
    const b = s.bnds;
    // cull
    if (sx + b.x1 * z < -50 || sx + b.x0 * z > this.W + 50 || sy + b.y1 * z < -50 || sy + b.y0 * z > this.H + 50) return;
    const dynamic = ghost || now < s.animUntil || hov || s.hl > 0.02 || s.maxLift > 0.04 || !s.over || s.dirty;
    c.save();
    c.translate(sx, sy);
    c.scale(z, z);
    if (s.under && !ghost) {
      c.drawImage(s.under.c, b.x0, b.y0 + lift, s.under.w, s.under.h);
      this.drawn++;
    } else if (s.under && ghost) {
      c.globalAlpha = 1 - exitP;
      c.drawImage(s.under.c, b.x0, b.y0 + lift, s.under.w, s.under.h);
      c.globalAlpha = 1;
    }
    if (!dynamic && s.over) {
      c.drawImage(s.over.c, b.x0, b.y0, s.over.w, s.over.h);
      this.drawn++;
    } else {
      // hairline-style lift: the tile under the pointer rises most, neighbours follow in turn
      const R = 3.6;
      const H0 = 11;
      let ml = 0;
      const upd = (it: Item) => {
        let tg = 0;
        if (hov) {
          const d = Math.hypot(it.ti - s.hp[0], it.tj - s.hp[1]);
          const f = Math.max(0, 1 - d / R);
          tg = H0 * f * f * (3 - 2 * f);
        }
        it.lift = lerpv(it.lift, tg, 1 - Math.exp(-dt * (tg > it.lift ? 15 : 9)));
        if (it.lift < 0.02 && tg === 0) it.lift = 0;
        if (it.lift > ml) ml = it.lift;
      };
      const paint = (it: Item) => {
        upd(it);
        const e = this.evalItem(it, s, now, exitP);
        if (!e) return;
        if (it.prev) {
          const uu = (now - it.upT) / UP;
          if (uu >= 0 && uu < 1 && !ghost) {
            it.cy = it.y - it.lift;
            this.paintUpgrade(c, s, it, uu, it.y - it.lift, e);
            this.drawn++;
            return;
          }
          if (uu >= 1) it.prev = null;
        }
        const sp = it.prev && (now - it.upT) < 0 ? it.prev : it.spr;
        const y = it.y - it.lift + e.dy;
        it.cy = y;
        if (e.a < 1) c.globalAlpha = e.a;
        if (e.sx !== 1 || e.sy !== 1) {
          c.save();
          c.translate(it.x, y);
          c.scale(e.sx, e.sy);
          c.drawImage(sp.c, -sp.ox * it.sc, -sp.oy * it.sc, sp.w * it.sc, sp.h * it.sc);
          c.restore();
        } else c.drawImage(sp.c, it.x - sp.ox * it.sc, y - sp.oy * it.sc, sp.w * it.sc, sp.h * it.sc);
        if (e.a < 1) c.globalAlpha = 1;
        this.drawn++;
      };
      for (const it of s.tiles) paint(it);
      for (const it of s.objs) paint(it);
      s.maxLift = ml;
    }
    if (!ghost && this.q >= 1) this.drawAnchors(c, s, dynamic);
    c.restore();
  }

  private drawAnchors(c: CanvasRenderingContext2D, s: Isl, dynamic: boolean) {
    const t = this.now;
    const night = this.todN;
    const dusk = this.todD;
    const dark = Math.min(1, night + dusk * 0.5);
    for (const an of s.anchors) {
      const it = an.it;
      if (!it.vis && dynamic) continue;
      const a = an.a;
      const x = it.x + a.x * it.sc;
      const y = (dynamic ? it.cy : it.y) + a.y * it.sc;
      switch (a.t) {
        case "flag": {
          const sz = (a.s ?? 1) * 1.05;
          const L = 15 * sz;
          const hgt = 9 * sz;
          c.beginPath();
          c.moveTo(x, y);
          for (let k = 0; k <= 6; k++) c.lineTo(x + (k / 6) * L, y + Math.sin(t * 5 + k * 0.8 + an.seed) * 1.8 * (k / 6) + 0.6 * k);
          for (let k = 6; k >= 0; k--) c.lineTo(x + (k / 6) * L - (k === 6 ? 3 : 0) * (k / 6), y + hgt + Math.sin(t * 5 + k * 0.8 + an.seed) * 1.8 * (k / 6) + 0.6 * k * 0.5);
          c.closePath();
          c.fillStyle = a.c ?? "#e5483c";
          c.fill();
          c.strokeStyle = "rgba(28,20,38,.4)";
          c.lineWidth = 0.8;
          c.stroke();
          c.fillStyle = a.c2 ?? "#ffd25e";
          c.fillRect(x + 1, y + hgt * 0.4, L * 0.5, 1.6);
          break;
        }
        case "smoke": {
          if (this.q < 2) break;
          const sz = a.s ?? 1;
          for (let k = 0; k < 4; k++) {
            const ph = (t * 0.35 + k / 4 + an.seed * 0.1) % 1;
            c.globalAlpha = (1 - ph) * 0.38 * Math.min(1, ph * 6);
            c.fillStyle = a.c ?? "#e8e4e0";
            c.beginPath();
            c.arc(x + ph * 9 + Math.sin(t + k) * 1.5, y - ph * 30 * sz, (2.2 + ph * 5.5) * sz, 0, 7);
            c.fill();
          }
          c.globalAlpha = 1;
          break;
        }
        case "blades": {
          const ang = t * 1.1 + an.seed;
          const L = a.s ?? 28;
          c.save();
          c.translate(x, y);
          c.scale(0.9, 1);
          for (let k = 0; k < 4; k++) {
            c.save();
            c.rotate(ang + (k * Math.PI) / 2);
            c.fillStyle = "#f4ead0";
            c.strokeStyle = "rgba(28,20,38,.5)";
            c.lineWidth = 0.9;
            c.beginPath();
            c.rect(0, -1.8, L, 3.6);
            c.fill();
            c.stroke();
            c.fillStyle = "#c9b48a";
            c.fillRect(2, -0.6, L - 2, 1.2);
            c.restore();
          }
          c.fillStyle = "#6a4a2c";
          c.beginPath();
          c.arc(0, 0, 2.6, 0, 7);
          c.fill();
          c.restore();
          break;
        }
        case "ember": {
          if (this.q < 2) break;
          c.globalAlpha = 0.5 + 0.5 * Math.sin(t * 6 + an.seed);
          c.fillStyle = "#ffb347";
          c.fillRect(x - 1, y - 1 - ((t * 8 + an.seed * 3) % 7), 1.6, 1.6);
          c.globalAlpha = 1;
          break;
        }
        case "glow": {
          if (dark < 0.05 || this.q < 2) break;
          const sz = (a.s ?? 14) * 1.6;
          c.globalCompositeOperation = "lighter";
          c.globalAlpha = dark * (0.55 + 0.15 * Math.sin(t * 3 + an.seed));
          const col = a.c && a.c.startsWith("#") ? a.c : "#ffd27a";
          c.drawImage(this.glow(col), x - sz, y - sz, sz * 2, sz * 2);
          c.globalAlpha = 1;
          c.globalCompositeOperation = "source-over";
          break;
        }
        case "beam": {
          if (dark < 0.05 || this.q < 2) break;
          const ang = t * 0.9;
          const L = (a.s ?? 60) * 2.2;
          c.save();
          c.globalCompositeOperation = "lighter";
          c.translate(x, y);
          c.scale(1, 0.5);
          c.rotate(ang);
          const g = c.createLinearGradient(0, 0, L, 0);
          g.addColorStop(0, `rgba(255,236,160,${0.5 * dark})`);
          g.addColorStop(1, "rgba(255,236,160,0)");
          c.fillStyle = g;
          c.beginPath();
          c.moveTo(0, 0);
          c.lineTo(L, -L * 0.12);
          c.lineTo(L, L * 0.12);
          c.closePath();
          c.fill();
          c.restore();
          break;
        }
      }
    }
  }

  private drawParts(c: CanvasRenderingContext2D) {
    const z = this.cam.z;
    const now = this.now;
    this.parts = this.parts.filter((p) => now - p.t0 < p.life);
    for (const p of this.parts) {
      const a = (now - p.t0) / p.life;
      const x = this.cam.x + (p.x + p.vx * (now - p.t0)) * z;
      let wy = p.y + p.vy * (now - p.t0);
      if (p.kind === "spark") wy += 70 * (now - p.t0) * (now - p.t0);
      const y = this.cam.y + wy * z;
      if (p.kind === "ring") {
        const e = easeOutCubic(a);
        c.globalAlpha = (1 - a) * 0.8;
        c.strokeStyle = p.col;
        c.lineWidth = 3 * (1 - a) + 0.5;
        c.beginPath();
        c.ellipse(x, y, p.r * HX * 1.4 * e * z, p.r * HY * 1.4 * e * z, 0, 0, 7);
        c.stroke();
      } else if (p.kind === "beam") {
        // a column of light that bursts upwards when the building completes
        const k = Math.pow(1 - a, 1.6);
        const w = p.r * (1 + a * 0.5) * z;
        const hgt = (150 + 80 * a) * z;
        const bg = c.createLinearGradient(0, y, 0, y - hgt);
        bg.addColorStop(0, `rgba(255,236,170,${0.7 * k})`);
        bg.addColorStop(0.5, `rgba(255,214,120,${0.28 * k})`);
        bg.addColorStop(1, "rgba(255,214,120,0)");
        c.globalAlpha = 1;
        c.globalCompositeOperation = "lighter";
        c.fillStyle = bg;
        c.beginPath();
        c.moveTo(x - w, y);
        c.lineTo(x - w * 0.35, y - hgt);
        c.lineTo(x + w * 0.35, y - hgt);
        c.lineTo(x + w, y);
        c.ellipse(x, y, w, w * 0.4, 0, 0, Math.PI, false);
        c.closePath();
        c.fill();
        c.globalCompositeOperation = "source-over";
      } else if (p.kind === "chip") {
        const tt = now - p.t0;
        const cyy = this.cam.y + (p.y + p.vy * tt + 150 * tt * tt) * z;
        c.globalAlpha = 1 - a * a;
        c.save();
        c.translate(x, cyy);
        c.rotate(tt * 9 + p.r);
        c.fillStyle = p.col;
        c.fillRect(-p.r, -p.r * 0.6, p.r * 2, p.r * 1.2);
        c.restore();
      } else if (p.kind === "dust") {
        c.globalAlpha = (1 - a) * 0.6;
        c.fillStyle = p.col;
        c.beginPath();
        c.arc(x, y, (p.r * (0.6 + a)) * z + 1, 0, 7);
        c.fill();
      } else {
        c.globalAlpha = 1 - a * a;
        c.fillStyle = p.col;
        const r = p.r * (1 - a * 0.5) * Math.max(0.6, z);
        c.beginPath();
        c.moveTo(x, y - r * 1.6);
        c.lineTo(x + r * 0.5, y - r * 0.5);
        c.lineTo(x + r * 1.6, y);
        c.lineTo(x + r * 0.5, y + r * 0.5);
        c.lineTo(x, y + r * 1.6);
        c.lineTo(x - r * 0.5, y + r * 0.5);
        c.lineTo(x - r * 1.6, y);
        c.lineTo(x - r * 0.5, y - r * 0.5);
        c.closePath();
        c.fill();
      }
    }
    c.globalAlpha = 1;
  }

  private drawLabels(c: CanvasRenderingContext2D) {
    const z = this.cam.z;
    for (const s of this.isl) {
      if (!s || s.shownN === 0) continue;
      const cx = (s.pos[0] - s.pos[1]) * HX;
      const cy = (s.pos[0] + s.pos[1]) * HY;
      const e = easeOutCubic(clamp((this.now - s.born - 0.9) / 0.6, 0, 1));
      if (e <= 0) continue;
      const hot = this.hover === s.idx;
      const sel = this.sel === s.idx;
      const name = s.th.name;
      const lv = `Lv ${s.level}`;
      c.font = "800 11px Nunito, system-ui, sans-serif";
      const key = name + lv;
      let w = this.labelW.get(key);
      if (!w) {
        w = c.measureText(name).width + c.measureText(lv).width + 40;
        this.labelW.set(key, w);
      }
      const x = this.cam.x + (cx + (s.bnds.x0 + s.bnds.x1) / 2) * z;
      const y = this.cam.y + (cy + s.bottom) * z + 12 - (hot ? 3 : 0) + (1 - e) * 10;
      const h = 22;
      c.save();
      c.globalAlpha = e * (hot || sel ? 1 : 0.85);
      c.translate(x, y);
      const sc = hot ? 1.06 : 1;
      c.scale(sc, sc);
      c.fillStyle = "rgba(14,17,24,.82)";
      c.strokeStyle = sel || hot ? s.th.ui : "rgba(255,255,255,.14)";
      c.lineWidth = sel ? 1.6 : 1;
      c.beginPath();
      c.roundRect(-w / 2, 0, w, h, 11);
      c.fill();
      c.stroke();
      c.fillStyle = s.th.ui;
      c.beginPath();
      c.arc(-w / 2 + 12, h / 2, 4, 0, 7);
      c.fill();
      c.textBaseline = "middle";
      c.textAlign = "left";
      c.fillStyle = "#eef0f4";
      c.fillText(name, -w / 2 + 22, h / 2 + 0.5);
      c.textAlign = "right";
      c.fillStyle = s.th.ui;
      c.fillText(lv, w / 2 - 10, h / 2 + 0.5);
      c.restore();
    }
  }

  private drawPops(c: CanvasRenderingContext2D) {
    const z = this.cam.z;
    this.pops = this.pops.filter((p) => this.now - p.t0 < 1.7);
    for (const p of this.pops) {
      const a = (this.now - p.t0) / 1.7;
      const x = this.cam.x + p.x * z;
      const y = this.cam.y + p.y * z - easeOutCubic(a) * 54;
      const sc = 0.7 + 0.4 * Math.min(1, a * 6) - 0.1 * a;
      c.save();
      c.globalAlpha = a < 0.7 ? 1 : 1 - (a - 0.7) / 0.3;
      c.translate(x, y);
      c.scale(sc, sc);
      c.font = "900 17px Nunito, system-ui, sans-serif";
      c.textAlign = "center";
      c.lineWidth = 5;
      c.strokeStyle = "rgba(14,17,24,.85)";
      c.lineJoin = "round";
      c.strokeText(p.text, 0, 0);
      c.fillStyle = p.col;
      c.fillText(p.text, 0, 0);
      c.restore();
    }
  }

  private drawClouds(c: CanvasRenderingContext2D, dt: number) {
    for (const cl of this.clouds) {
      cl.x += (cl.v * dt) / this.W;
      if (cl.x > 1.3) cl.x = -0.3;
      const spr = this.cloudSpr[cl.k];
      const w = 230 * cl.s;
      c.globalAlpha = 0.13;
      c.drawImage(spr, cl.x * this.W - w / 2, cl.y * this.H - 30, w, w * 0.42);
    }
    c.globalAlpha = 1;
  }
  private drawBirds(c: CanvasRenderingContext2D) {
    const t = this.now;
    c.strokeStyle = "rgba(20,28,40,.7)";
    c.lineWidth = 1.4;
    c.lineCap = "round";
    for (const b of this.birds) {
      const a = t * b.sp + b.ph;
      const x = this.W * (0.5 + Math.cos(a) * (0.3 + b.r));
      const y = this.H * (b.cy + Math.sin(a * 1.3) * 0.12);
      const f = Math.sin(t * 9 + b.ph) * 3;
      c.beginPath();
      c.moveTo(x - 5, y - f);
      c.quadraticCurveTo(x - 2, y - 2, x, y);
      c.quadraticCurveTo(x + 2, y - 2, x + 5, y - f);
      c.stroke();
    }
  }
  private drawTod(c: CanvasRenderingContext2D) {
    const n = this.todN;
    const d = this.todD;
    if (n < 0.01 && d < 0.01) return;
    let col = "#ffffff";
    col = mix(col, "#ffb48e", d * 0.85);
    col = mix(col, "#5a6fc0", n * 0.8);
    c.globalCompositeOperation = "multiply";
    c.fillStyle = col;
    c.fillRect(0, 0, this.W, this.H);
    c.globalCompositeOperation = "source-over";
    if (n > 0.05 && this.q >= 1) {
      c.fillStyle = "#fff";
      for (const sp of this.sparkles) {
        const a = Math.max(0, Math.sin(this.now * 2 + sp.ph));
        c.globalAlpha = n * a * 0.7;
        c.fillRect(sp.x * this.W, sp.y * this.H * 0.5, 1.5, 1.5);
      }
      c.globalAlpha = 1;
    }
  }
}
