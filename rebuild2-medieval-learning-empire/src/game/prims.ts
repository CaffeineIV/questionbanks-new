/* Isometric drawing primitives. All coordinates are tile units (i,j) + z in px.
   The drawing context is module-global while a sprite is being painted (see sprites.ts). */
import { clamp, mulberry32, shade } from "./util";
import type { Theme } from "./themes";

export const TW = 64;
export const HX = 32;
export const HY = 16;
export const SIDE = 24;
export const Q = 2;

export type AnchorT = "flag" | "smoke" | "blades" | "glow" | "beam" | "ember";
export type Anchor = { t: AnchorT; x: number; y: number; s?: number; c?: string; c2?: string };
export type Pt = [number, number];

export const ctxState: { g: CanvasRenderingContext2D; T: Theme; anc: Anchor[]; rnd: () => number } = {
  g: null as unknown as CanvasRenderingContext2D,
  T: null as unknown as Theme,
  anc: [],
  rnd: mulberry32(1),
};
const G = () => ctxState.g;
const T = () => ctxState.T;

export const OUT = "rgba(34,20,30,.62)";
export const OUT_SOFT = "rgba(34,20,30,.38)";
export const P = (i: number, j: number, z = 0): Pt => [(i - j) * HX, (i + j) * HY - z];
const mid = (a: Pt, b: Pt, t = 0.5): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

export function poly(pts: Pt[], fill: string | CanvasGradient, stroke: string | null = OUT, lw = 1) {
  const g = G();
  g.beginPath();
  for (let k = 0; k < pts.length; k++) (k ? g.lineTo(pts[k][0], pts[k][1]) : g.moveTo(pts[k][0], pts[k][1]));
  g.closePath();
  g.fillStyle = fill;
  g.fill();
  if (stroke) {
    g.strokeStyle = stroke;
    g.lineWidth = lw;
    g.lineJoin = "round";
    g.stroke();
  }
}
export function line(a: Pt, b: Pt, col: string, lw = 1) {
  const g = G();
  g.beginPath();
  g.moveTo(a[0], a[1]);
  g.lineTo(b[0], b[1]);
  g.strokeStyle = col;
  g.lineWidth = lw;
  g.lineCap = "round";
  g.stroke();
}
export function shadow(ci: number, cj: number, ri: number, rj: number, a = 0.28) {
  const g = G();
  const [x, y] = P(ci, cj);
  const rx = ri * HX * 1.42;
  const ry = rj * HY * 1.42;
  g.save();
  g.translate(x, y);
  g.scale(1, ry / rx);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx);
  gr.addColorStop(0, `rgba(10,8,20,${a})`);
  gr.addColorStop(0.7, `rgba(10,8,20,${a * 0.6})`);
  gr.addColorStop(1, "rgba(10,8,20,0)");
  g.fillStyle = gr;
  g.beginPath();
  g.arc(0, 0, rx, 0, Math.PI * 2);
  g.fill();
  g.restore();
}
export const fL = (j1: number, a0: number, a1: number, z0: number, z1: number): Pt[] => [P(a0, j1, z0), P(a1, j1, z0), P(a1, j1, z1), P(a0, j1, z1)];
export const fR = (i1: number, b0: number, b1: number, z0: number, z1: number): Pt[] => [P(i1, b0, z0), P(i1, b1, z0), P(i1, b1, z1), P(i1, b0, z1)];

export function anchor(a: Anchor) {
  ctxState.anc.push(a);
}

type BoxO = { top?: string; stroke?: string | null; brick?: boolean };
const dist = (a: Pt, b: Pt) => Math.hypot(b[0] - a[0], b[1] - a[1]);

/** Staggered stone / brick courses on a face. pt(u,v): u along the face, v up the face (both 0..1). */
function masonry(pt: (u: number, v: number) => Pt, lenPx: number, hPx: number, bw = 9, bh = 5.6, alpha = 0.2) {
  const g = G();
  const rnd = ctxState.rnd;
  const rows = Math.max(1, Math.round(hPx / bh));
  const cols = Math.max(1, Math.round(lenPx / bw));
  const quads: Pt[][] = [];
  for (let r = 0; r < rows; r++) {
    const v0 = r / rows, v1 = (r + 1) / rows;
    const off = r % 2 ? 0.5 : 0;
    for (let c = -1; c < cols; c++) {
      const u0 = clamp((c + off) / cols, 0, 1), u1 = clamp((c + 1 + off) / cols, 0, 1);
      if (u1 - u0 < 0.04) continue;
      quads.push([pt(u0, v0), pt(u1, v0), pt(u1, v1), pt(u0, v1)]);
    }
  }
  for (const q of quads) {
    const k = rnd();
    if (k > 0.34) continue;
    g.beginPath();
    g.moveTo(q[0][0], q[0][1]);
    for (let n = 1; n < 4; n++) g.lineTo(q[n][0], q[n][1]);
    g.closePath();
    g.fillStyle = k < 0.17 ? "rgba(255,255,255,.10)" : "rgba(0,0,0,.08)";
    g.fill();
  }
  g.beginPath();
  for (const q of quads) {
    g.moveTo(q[0][0], q[0][1]);
    g.lineTo(q[1][0], q[1][1]);
    g.lineTo(q[2][0], q[2][1]);
    g.lineTo(q[3][0], q[3][1]);
    g.lineTo(q[0][0], q[0][1]);
  }
  g.strokeStyle = `rgba(20,12,18,${alpha})`;
  g.lineWidth = 0.7;
  g.lineJoin = "round";
  g.stroke();
}

export function box(i0: number, j0: number, i1: number, j1: number, z0: number, z1: number, base: string, o: BoxO = {}) {
  const st = o.stroke === undefined ? OUT : o.stroke;
  const g = G();
  const Lq = fL(j1, i0, i1, z0, z1);
  const Rq = fR(i1, j0, j1, z0, z1);
  const shaded = (q: Pt[], c0: string, c1: string) => {
    const ys = q.map((p) => p[1]);
    const gr = g.createLinearGradient(0, Math.min(...ys), 0, Math.max(...ys));
    gr.addColorStop(0, c0);
    gr.addColorStop(1, c1);
    return gr;
  };
  const tall = z1 - z0 > 5;
  poly(Lq, tall ? shaded(Lq, shade(base, 0.07), shade(base, -0.07)) : base, st);
  const rb = shade(base, -0.2);
  poly(Rq, tall ? shaded(Rq, shade(rb, 0.05), shade(rb, -0.1)) : rb, st);
  poly([P(i0, j0, z1), P(i1, j0, z1), P(i1, j1, z1), P(i0, j1, z1)], o.top ?? shade(base, 0.18), st);
  // contact shadow
  poly(fL(j1, i0, i1, z0, z0 + 2.5), "rgba(0,0,0,.10)", null);
  poly(fR(i1, j0, j1, z0, z0 + 2.5), "rgba(0,0,0,.12)", null);
  if (o.brick) {
    masonry((u, v) => P(i0 + (i1 - i0) * u, j1, z0 + (z1 - z0) * v), (i1 - i0) * 36, z1 - z0);
    masonry((u, v) => P(i1, j0 + (j1 - j0) * u, z0 + (z1 - z0) * v), (j1 - j0) * 36, z1 - z0, 9, 5.6, 0.24);
  }
  if (tall && st) line(P(i1, j1, z0 + 1), P(i1, j1, z1 - 0.5), "rgba(255,255,255,.28)", 0.9);
}
/** thin planks look */
export function planks(i0: number, j0: number, i1: number, j1: number, z0: number, z1: number) {
  for (let z = z0 + 4; z < z1 - 1; z += 4) {
    line(P(i0, j1, z), P(i1, j1, z), "rgba(0,0,0,.15)", 0.8);
    line(P(i1, j0, z), P(i1, j1, z), "rgba(0,0,0,.18)", 0.8);
    line(P(i0, j1, z - 0.9), P(i1, j1, z - 0.9), "rgba(255,255,255,.10)", 0.6);
  }
  const rnd = ctxState.rnd;
  const g = G();
  g.fillStyle = "rgba(0,0,0,.12)";
  for (let k = 0; k < 7; k++) {
    const [x, y] = P(i0 + (i1 - i0) * rnd(), j1, z0 + 2 + (z1 - z0 - 4) * rnd());
    g.fillRect(x, y, 2.2, 0.7);
  }
}
/** half-timbered wall: posts, rails and diagonal braces + plaster flecks */
export function frame(i0: number, j0: number, i1: number, j1: number, z0: number, z1: number, col = T().timber) {
  const g = G();
  const zm = (z0 + z1) / 2;
  const im = (i0 + i1) / 2, jm = (j0 + j1) / 2;
  const hl = shade(col, 0.3);
  const beam = (a: Pt, b: Pt, w: number) => {
    line(a, b, col, w);
    line([a[0] - 0.5, a[1] - 0.4], [b[0] - 0.5, b[1] - 0.4], hl, 0.5);
  };
  const tall = z1 - z0 >= 12;
  // plaster flecks
  const rnd = ctxState.rnd;
  g.fillStyle = "rgba(120,90,50,.16)";
  for (let k = 0; k < 8; k++) {
    const [x, y] = P(i0 + (i1 - i0) * rnd(), j1, z0 + 2 + (z1 - z0 - 4) * rnd());
    g.fillRect(x, y, 1.6, 0.8);
  }
  // left face (u along i)
  if (i1 - i0 >= 0.4 && tall) {
    beam(P(i0, j1, z0 + 0.6), P(i1, j1, z0 + 0.6), 1.5);
    beam(P(i0, j1, z1 - 0.8), P(i1, j1, z1 - 0.8), 1.6);
    beam(P(i0, j1, zm), P(i1, j1, zm), 1.3);
    for (const a of [i0, im, i1]) beam(P(a, j1, z0), P(a, j1, z1), 1.8);
    beam(P(i0, j1, z0), P(im, j1, zm), 1.2);
    beam(P(i1, j1, z0), P(im, j1, zm), 1.2);
    beam(P(i0, j1, zm), P(im, j1, z1), 1.1);
    beam(P(i1, j1, zm), P(im, j1, z1), 1.1);
  } else {
    for (const a of [i0, i1]) beam(P(a, j1, z0), P(a, j1, z1), 1.7);
    beam(P(i0, j1, zm), P(i1, j1, zm), 1.3);
    beam(P(i0, j1, z1 - 0.8), P(i1, j1, z1 - 0.8), 1.5);
  }
  // right face (u along j)
  if (j1 - j0 >= 0.4 && tall) {
    beam(P(i1, j0, z0 + 0.6), P(i1, j1, z0 + 0.6), 1.5);
    beam(P(i1, j0, z1 - 0.8), P(i1, j1, z1 - 0.8), 1.6);
    beam(P(i1, j0, zm), P(i1, j1, zm), 1.3);
    for (const b of [j0, jm, j1]) beam(P(i1, b, z0), P(i1, b, z1), 1.8);
    beam(P(i1, j0, zm), P(i1, jm, z0), 1.2);
    beam(P(i1, j1, zm), P(i1, jm, z0), 1.2);
    beam(P(i1, j0, z1), P(i1, jm, zm), 1.1);
    beam(P(i1, j1, z1), P(i1, jm, zm), 1.1);
  } else {
    for (const b of [j0, j1]) beam(P(i1, b, z0), P(i1, b, z1), 1.7);
    beam(P(i1, j0, zm), P(i1, j1, zm), 1.3);
    beam(P(i1, j0, z1 - 0.8), P(i1, j1, z1 - 0.8), 1.5);
  }
}
export function winL(j1: number, a: number, z: number, w = 0.11, h = 9, col?: string, glow = false) {
  const g = G();
  const c = col ?? T().glass;
  const ww = w * 1.35;
  const fr = shade(T().timber, -0.15);
  // shutters
  poly(fL(j1 + 0.002, a - ww / 2 - 0.075, a - ww / 2 - 0.005, z, z + h), shade(T().roof, -0.05), "rgba(40,24,20,.55)", 0.7);
  poly(fL(j1 + 0.002, a + ww / 2 + 0.005, a + ww / 2 + 0.075, z, z + h), shade(T().roof, -0.05), "rgba(40,24,20,.55)", 0.7);
  const q = fL(j1, a - ww / 2, a + ww / 2, z, z + h);
  const gr = g.createLinearGradient(0, q[3][1], 0, q[0][1]);
  gr.addColorStop(0, shade(c, 0.3));
  gr.addColorStop(1, shade(c, -0.12));
  poly(q, gr, fr, 1.1);
  const m0 = P(a, j1, z + h * 0.52);
  const m1 = P(a - ww / 2, j1, z + h * 0.52);
  const m2 = P(a + ww / 2, j1, z + h * 0.52);
  line(m1, m2, fr, 0.7);
  line(P(a, j1, z), P(a, j1, z + h), fr, 0.7);
  void m0;
  line(P(a - ww / 2 - 0.03, j1, z - 0.4), P(a + ww / 2 + 0.03, j1, z - 0.4), "rgba(255,255,255,.55)", 1);
  if (glow) {
    const [x, y] = P(a, j1, z + h / 2);
    anchor({ t: "glow", x, y, s: 16, c: c });
  }
}
export function winR(i1: number, b: number, z: number, w = 0.11, h = 9, col?: string, glow = false) {
  const g = G();
  const c = col ?? T().glass;
  const ww = w * 1.35;
  const fr = shade(T().timber, -0.3);
  const q = fR(i1, b - ww / 2, b + ww / 2, z, z + h);
  const gr = g.createLinearGradient(0, q[3][1], 0, q[0][1]);
  gr.addColorStop(0, shade(c, 0.05));
  gr.addColorStop(1, shade(c, -0.35));
  poly(q, gr, fr, 1.1);
  line(P(i1, b - ww / 2, z + h * 0.52), P(i1, b + ww / 2, z + h * 0.52), fr, 0.7);
  if (glow) {
    const [x, y] = P(i1, b, z + h / 2);
    anchor({ t: "glow", x, y, s: 14, c: c });
  }
}
export function doorL(j1: number, a: number, z0 = 0, w = 0.15, h = 13, col = T().timber) {
  const g = G();
  const q = fL(j1, a - w / 2, a + w / 2, z0, z0 + h);
  if (h < 3) {
    poly(q, col, "rgba(30,18,10,.8)", 1);
    return;
  }
  const arch = Math.min(3.2, h * 0.22);
  g.beginPath();
  g.moveTo(q[0][0], q[0][1]);
  g.lineTo(q[1][0], q[1][1]);
  g.lineTo(q[2][0], q[2][1] + arch);
  const m = mid(q[2], q[3]);
  g.quadraticCurveTo(m[0], m[1] - arch * 0.9, q[3][0], q[3][1] + arch);
  g.closePath();
  const gr = g.createLinearGradient(q[0][0], 0, q[1][0], 0);
  gr.addColorStop(0, shade(col, 0.12));
  gr.addColorStop(1, shade(col, -0.18));
  g.fillStyle = gr;
  g.fill();
  g.strokeStyle = "rgba(30,18,10,.85)";
  g.lineWidth = 1.1;
  g.lineJoin = "round";
  g.stroke();
  const mm = mid(q[0], q[1]);
  line([mm[0], mm[1] - h + arch + 1], [mm[0], mm[1] - 1], "rgba(0,0,0,.3)", 0.7);
  g.fillStyle = "#f2c85c";
  g.fillRect(mm[0] + 0.8, mm[1] - h * 0.45, 1, 1);
  // stone step
  poly([P(a - w / 2 - 0.05, j1, 0), P(a + w / 2 + 0.05, j1, 0), P(a + w / 2 + 0.05, j1 + 0.05, 0), P(a - w / 2 - 0.05, j1 + 0.05, 0)], "#b9b2a4", null);
}
export function doorR(i1: number, b: number, z0 = 0, w = 0.15, h = 13, col = T().timber) {
  poly(fR(i1, b - w / 2, b + w / 2, z0, z0 + h), shade(col, -0.2), "rgba(30,18,10,.8)");
}

/* ───────── roofs ───────── */
const subQuad = (q: Pt[], t0: number): Pt[] => [mid(q[0], q[3], t0), mid(q[1], q[2], t0), q[2], q[3]];

/** Real roof tiles: staggered rows with scalloped lower edges, per-tile tint, shadowed overlaps and a fascia board.
    q = [eaveA, eaveB, ridgeB, ridgeA]. */
export function roofTiles(q: Pt[], col: string, scallop = true) {
  const g = G();
  const rnd = ctxState.rnd;
  const sl = dist(mid(q[0], q[1]), mid(q[3], q[2]));
  const el = dist(q[0], q[1]);
  const rows = Math.max(2, Math.round(sl / 4.2));
  const cols = Math.max(3, Math.round(el / 5.2));
  const A = (t: number): Pt => mid(q[0], q[3], t);
  const B = (t: number): Pt => mid(q[1], q[2], t);
  const dn = [q[0][0] - q[3][0], q[0][1] - q[3][1]];
  const dl = Math.hypot(dn[0], dn[1]) || 1;
  const dx = (dn[0] / dl) * 1.25, dy = (dn[1] / dl) * 1.25; // towards the eave
  const lerp2 = (a: Pt, b: Pt, u: number): Pt => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
  type T4 = { a: Pt; b: Pt; c: Pt; d: Pt };
  const tiles: T4[] = [];
  for (let r = 0; r < rows; r++) {
    const t0 = r / rows, t1 = (r + 1) / rows;
    const off = r % 2 ? 0.5 : 0;
    const a0 = A(t0), b0 = B(t0), a1 = A(t1), b1 = B(t1);
    for (let c = -1; c < cols; c++) {
      const u0 = clamp((c + off) / cols, 0, 1), u1 = clamp((c + 1 + off) / cols, 0, 1);
      if (u1 - u0 < 0.05) continue;
      tiles.push({ a: lerp2(a0, b0, u0), b: lerp2(a0, b0, u1), c: lerp2(a1, b1, u1), d: lerp2(a1, b1, u0) });
    }
  }
  // tints
  for (const t of tiles) {
    const k = rnd();
    if (k > 0.4) continue;
    g.beginPath();
    g.moveTo(t.a[0], t.a[1]);
    g.lineTo(t.b[0], t.b[1]);
    g.lineTo(t.c[0], t.c[1]);
    g.lineTo(t.d[0], t.d[1]);
    g.closePath();
    g.fillStyle = k < 0.2 ? "rgba(255,255,255,.11)" : "rgba(0,0,0,.10)";
    g.fill();
  }
  g.lineJoin = "round";
  g.lineCap = "round";
  // side joints
  g.beginPath();
  for (const t of tiles) {
    g.moveTo(t.b[0], t.b[1]);
    g.lineTo(t.c[0], t.c[1]);
  }
  g.strokeStyle = "rgba(20,8,8,.27)";
  g.lineWidth = 0.7;
  g.stroke();
  // lower edges (scalloped) — shadow + highlight just above
  const edge = (ox: number, oy: number) => {
    g.beginPath();
    for (const t of tiles) {
      g.moveTo(t.a[0] + ox, t.a[1] + oy);
      if (scallop) {
        const m = mid(t.a, t.b);
        g.quadraticCurveTo(m[0] + dx + ox, m[1] + dy + oy, t.b[0] + ox, t.b[1] + oy);
      } else g.lineTo(t.b[0] + ox, t.b[1] + oy);
    }
  };
  edge(0, 0.5);
  g.strokeStyle = "rgba(20,8,8,.42)";
  g.lineWidth = 1;
  g.stroke();
  edge(-dx * 0.9, -dy * 0.9);
  g.strokeStyle = "rgba(255,255,255,.17)";
  g.lineWidth = 0.7;
  g.stroke();
  // fascia board along the eave
  line(q[0], q[1], shade(col, -0.45), 1.8);
}
export function shingles(q: Pt[], col = "rgba(0,0,0,.13)") {
  for (const t of [0.33, 0.66]) line(mid(q[0], q[3], t), mid(q[1], q[2], t), col, 0.8);
}
export function gable(i0: number, j0: number, i1: number, j1: number, z: number, rh: number, col: string, axis: "i" | "j" = "j", wall?: string, o = 0.07) {
  const th = T();
  const ov = 0.04;
  const wc = wall ?? th.wall;
  const scal = th.style !== "nordic" && th.style !== "forge";
  const trim = th.style === "timber" || th.style === "nordic" || th.style === "pagoda" ? shade(th.timber, 0.05) : shade(col, -0.35);
  if (axis === "j") {
    const im = (i0 + i1) / 2;
    const bs: Pt[] = [P(i0 - o, j0 - ov, z), P(i0 - o, j1 + ov, z), P(im, j1 + ov, z + rh), P(im, j0 - ov, z + rh)];
    const fs: Pt[] = [P(i1 + o, j0 - ov, z), P(i1 + o, j1 + ov, z), P(im, j1 + ov, z + rh), P(im, j0 - ov, z + rh)];
    poly(bs, shade(col, 0.14));
    poly([P(i0, j1, z), P(i1, j1, z), P(im, j1, z + rh)], wc, OUT);
    // gable-end timbering + vent
    line(P(i0, j1, z), P(im, j1, z + rh), trim, 1.3);
    line(P(i1, j1, z), P(im, j1, z + rh), trim, 1.3);
    if (rh >= 12) {
      line(P(im, j1, z), P(im, j1, z + rh * 0.8), trim, 1.1);
      const [vx, vy] = P(im, j1, z + rh * 0.42);
      G().fillStyle = "rgba(40,24,20,.75)";
      G().beginPath();
      G().ellipse(vx + 1.2, vy, 1.5, 2.1, 0, 0, 7);
      G().fill();
    }
    poly(fs, shade(col, -0.1));
    roofTiles(bs, shade(col, 0.14), scal);
    roofTiles(fs, shade(col, -0.1), scal);
    if (th.snow) {
      poly(subQuad(bs, 0.3), "#f4faff", "rgba(120,150,180,.5)");
      poly(subQuad(fs, 0.3), "#d9ebf8", "rgba(120,150,180,.5)");
    }
    line(P(im, j0 - ov, z + rh), P(im, j1 + ov, z + rh), shade(col, 0.4), 1.5);
    line(P(im, j0 - ov, z + rh), P(im, j1 + ov, z + rh), shade(col, -0.35), 0.5);
  } else {
    const jm = (j0 + j1) / 2;
    const bs: Pt[] = [P(i0 - ov, j0 - o, z), P(i1 + ov, j0 - o, z), P(i1 + ov, jm, z + rh), P(i0 - ov, jm, z + rh)];
    const fs: Pt[] = [P(i0 - ov, j1 + o, z), P(i1 + ov, j1 + o, z), P(i1 + ov, jm, z + rh), P(i0 - ov, jm, z + rh)];
    poly(bs, shade(col, 0.16));
    poly([P(i1, j0, z), P(i1, j1, z), P(i1, jm, z + rh)], shade(wc, -0.2), OUT);
    line(P(i1, j0, z), P(i1, jm, z + rh), shade(trim, -0.15), 1.3);
    line(P(i1, j1, z), P(i1, jm, z + rh), shade(trim, -0.15), 1.3);
    poly(fs, col);
    roofTiles(bs, shade(col, 0.16), scal);
    roofTiles(fs, col, scal);
    if (th.snow) {
      poly(subQuad(bs, 0.3), "#f4faff", "rgba(120,150,180,.5)");
      poly(subQuad(fs, 0.3), "#e4f1fb", "rgba(120,150,180,.5)");
    }
    line(P(i0 - ov, jm, z + rh), P(i1 + ov, jm, z + rh), shade(col, 0.4), 1.5);
    line(P(i0 - ov, jm, z + rh), P(i1 + ov, jm, z + rh), shade(col, -0.35), 0.5);
  }
}
export function pyramid(i0: number, j0: number, i1: number, j1: number, z: number, h: number, col: string, o = 0.06, flare = 0, trim?: string) {
  const g = G();
  const A = P((i0 + i1) / 2, (j0 + j1) / 2, z + h);
  const b = P(i1 + o, j0 - o, z + flare);
  const c = P(i1 + o, j1 + o, z + flare);
  const d = P(i0 - o, j1 + o, z + flare);
  const lp = (a: Pt, b2: Pt, u: number): Pt => [a[0] + (b2[0] - a[0]) * u, a[1] + (b2[1] - a[1]) * u];
  const face = (p: Pt, q: Pt, fill: string) => {
    const m = mid(p, q);
    g.beginPath();
    g.moveTo(p[0], p[1]);
    g.quadraticCurveTo(m[0], m[1] + flare * 1.7, q[0], q[1]);
    g.lineTo(A[0], A[1]);
    g.closePath();
    g.fillStyle = fill;
    g.fill();
    // tile rows
    const el = dist(p, q);
    const rows = Math.max(3, Math.round(dist(m, A) / 4.2));
    g.beginPath();
    for (let r = 0; r < rows; r++) {
      const t0 = r / rows, t1 = (r + 1) / rows;
      const a0 = lp(p, A, t0), b0 = lp(q, A, t0), a1 = lp(p, A, t1), b1 = lp(q, A, t1);
      g.moveTo(a0[0], a0[1] + (r === 0 ? 0 : 0.4));
      g.lineTo(b0[0], b0[1] + (r === 0 ? 0 : 0.4));
      const K = Math.max(1, Math.round((el / 5.2) * (1 - t0)));
      for (let k = 0; k < K; k++) {
        const u = (k + (r % 2 ? 0.5 : 0)) / K;
        if (u <= 0 || u >= 1) continue;
        const s0 = lp(a0, b0, u), s1 = lp(a1, b1, u);
        g.moveTo(s0[0], s0[1]);
        g.lineTo(s1[0], s1[1]);
      }
    }
    g.strokeStyle = "rgba(20,8,8,.24)";
    g.lineWidth = 0.7;
    g.stroke();
    g.beginPath();
    g.moveTo(p[0], p[1]);
    g.quadraticCurveTo(m[0], m[1] + flare * 1.7, q[0], q[1]);
    g.lineTo(A[0], A[1]);
    g.closePath();
    g.strokeStyle = OUT;
    g.lineWidth = 1;
    g.lineJoin = "round";
    g.stroke();
    if (trim) {
      g.beginPath();
      g.moveTo(p[0], p[1]);
      g.quadraticCurveTo(m[0], m[1] + flare * 1.7, q[0], q[1]);
      g.strokeStyle = trim;
      g.lineWidth = 1.6;
      g.stroke();
    } else line(p, q, shade(col, -0.45), 1.5);
  };
  face(d, c, col);
  face(c, b, shade(col, -0.2));
  line(A, c, shade(col, 0.35), 1.1);
  if (T().snow) {
    const k = 0.4;
    const s = (p: Pt): Pt => mid(A, p, k);
    poly([s(d), s(c), A], "#f4faff", "rgba(120,150,180,.5)");
    poly([s(c), s(b), A], "#d5e8f6", "rgba(120,150,180,.5)");
  }
}
export function cyl(ci: number, cj: number, r: number, z0: number, z1: number, base: string, o: { top?: string; bands?: boolean } = {}) {
  const g = G();
  const [cx, cy0] = P(ci, cj, z0);
  const cy1 = P(ci, cj, z1)[1];
  const rx = r * HX * 1.4142;
  const ry = r * HY * 1.4142;
  const gr = g.createLinearGradient(cx - rx, 0, cx + rx, 0);
  gr.addColorStop(0, shade(base, 0.24));
  gr.addColorStop(0.42, base);
  gr.addColorStop(1, shade(base, -0.34));
  g.beginPath();
  g.moveTo(cx - rx, cy1);
  g.lineTo(cx - rx, cy0);
  g.ellipse(cx, cy0, rx, ry, 0, Math.PI, 0, true);
  g.lineTo(cx + rx, cy1);
  g.ellipse(cx, cy1, rx, ry, 0, 0, Math.PI, true);
  g.closePath();
  g.fillStyle = gr;
  g.fill();
  g.strokeStyle = OUT;
  g.lineWidth = 1;
  g.stroke();
  if (o.bands) {
    const rowH = r > 0.12 ? 6.4 : 5;
    const rowsN = Math.max(1, Math.floor((z1 - z0) / rowH));
    const K = Math.max(4, Math.round((Math.PI * rx) / 6.2));
    g.beginPath();
    for (let rI = 0; rI < rowsN; rI++) {
      const za = z0 + rI * rowH, zb = Math.min(z1, za + rowH);
      const ya = P(ci, cj, za)[1], yb = P(ci, cj, zb)[1];
      if (rI > 0) g.moveTo(cx - rx, ya), g.ellipse(cx, ya, rx, ry, 0, Math.PI, 0, true), g.ellipse(cx, ya, rx, ry, 0, 0, Math.PI, false);
      for (let k = 0; k <= K; k++) {
        const th2 = ((k + (rI % 2 ? 0.5 : 0)) / K) * Math.PI;
        if (th2 > Math.PI) continue;
        const x = cx + rx * Math.cos(th2), s = ry * Math.sin(th2);
        g.moveTo(x, ya + s);
        g.lineTo(x, yb + s);
      }
    }
    g.strokeStyle = "rgba(20,12,18,.17)";
    g.lineWidth = 0.7;
    g.stroke();
    // a few darker / lighter stones
    const rnd = ctxState.rnd;
    for (let n = 0; n < rowsN * 2; n++) {
      const rI = Math.floor(rnd() * rowsN);
      const th2 = (0.1 + 0.8 * rnd()) * Math.PI;
      const za = z0 + rI * rowH;
      const x = cx + rx * Math.cos(th2), s = ry * Math.sin(th2);
      const ya = P(ci, cj, za)[1];
      g.fillStyle = rnd() < 0.5 ? "rgba(255,255,255,.10)" : "rgba(0,0,0,.09)";
      g.fillRect(x - 2.4, ya + s - rowH + 0.8, 4.8, rowH - 1.2);
    }
  }
  g.beginPath();
  g.ellipse(cx, cy1, rx, ry, 0, 0, Math.PI * 2);
  g.fillStyle = o.top ?? shade(base, 0.22);
  g.fill();
  g.strokeStyle = OUT;
  g.stroke();
}
export function cone(ci: number, cj: number, r: number, z: number, h: number, col: string, trim?: string, tiles = true) {
  const g = G();
  const [cx, cy] = P(ci, cj, z);
  const rx = r * HX * 1.4142;
  const ry = r * HY * 1.4142;
  const gr = g.createLinearGradient(cx - rx, 0, cx + rx, 0);
  gr.addColorStop(0, shade(col, 0.2));
  gr.addColorStop(0.45, col);
  gr.addColorStop(1, shade(col, -0.34));
  g.beginPath();
  g.moveTo(cx - rx, cy);
  g.lineTo(cx, cy - h);
  g.lineTo(cx + rx, cy);
  g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI, false);
  g.closePath();
  g.fillStyle = gr;
  g.fill();
  g.strokeStyle = OUT;
  g.lineWidth = 1;
  g.lineJoin = "round";
  g.stroke();
  if (tiles) {
    // roof tiles: rows of staggered scallops, clipped to the cone
    g.save();
    g.beginPath();
    g.moveTo(cx - rx, cy);
    g.lineTo(cx, cy - h);
    g.lineTo(cx + rx, cy);
    g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI, false);
    g.closePath();
    g.clip();
    const rowsN = Math.max(3, Math.round(h / 4.6));
    g.beginPath();
    for (let rI = 0; rI < rowsN; rI++) {
      const s0 = rI / rowsN, s1 = (rI + 1) / rowsN;
      const K = Math.max(3, Math.round((Math.PI * rx * (1 - s0)) / 5));
      if (rI > 0) {
        g.moveTo(cx + rx * (1 - s0), cy - h * s0);
        g.ellipse(cx, cy - h * s0, rx * (1 - s0), ry * (1 - s0), 0, 0, Math.PI, false);
      }
      for (let k = 0; k <= K; k++) {
        const t = ((k + (rI % 2 ? 0.5 : 0)) / K) * Math.PI;
        if (t > Math.PI) continue;
        g.moveTo(cx + rx * (1 - s0) * Math.cos(t), cy - h * s0 + ry * (1 - s0) * Math.sin(t));
        g.lineTo(cx + rx * (1 - s1) * Math.cos(t), cy - h * s1 + ry * (1 - s1) * Math.sin(t));
      }
    }
    g.strokeStyle = "rgba(20,8,8,.24)";
    g.lineWidth = 0.7;
    g.stroke();
    // sheen
    const sg = g.createLinearGradient(cx - rx, 0, cx + rx * 0.2, 0);
    sg.addColorStop(0, "rgba(255,255,255,.22)");
    sg.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = sg;
    g.fillRect(cx - rx, cy - h, rx * 1.2, h + ry);
    g.restore();
    g.beginPath();
    g.moveTo(cx - rx, cy);
    g.lineTo(cx, cy - h);
    g.lineTo(cx + rx, cy);
    g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI, false);
    g.closePath();
    g.strokeStyle = OUT;
    g.lineWidth = 1;
    g.stroke();
    // eave rim
    g.beginPath();
    g.ellipse(cx, cy, rx, ry, 0, 0.04, Math.PI - 0.04);
    g.strokeStyle = shade(col, -0.45);
    g.lineWidth = 1.5;
    g.stroke();
  }
  if (trim) {
    g.beginPath();
    g.ellipse(cx, cy, rx, ry, 0, 0.05, Math.PI - 0.05);
    g.strokeStyle = trim;
    g.lineWidth = 1.6;
    g.stroke();
  }
  if (T().snow) {
    g.beginPath();
    g.moveTo(cx - rx * 0.45, cy - h * 0.55);
    g.lineTo(cx, cy - h);
    g.lineTo(cx + rx * 0.45, cy - h * 0.55);
    g.quadraticCurveTo(cx + rx * 0.1, cy - h * 0.48, cx, cy - h * 0.58);
    g.quadraticCurveTo(cx - rx * 0.2, cy - h * 0.46, cx - rx * 0.45, cy - h * 0.55);
    g.fillStyle = "#f2f9ff";
    g.fill();
  }
}
export function dome(ci: number, cj: number, r: number, z: number, h: number, col: string) {
  const g = G();
  const [cx, cy] = P(ci, cj, z);
  const rx = r * HX * 1.4142;
  const ry = r * HY * 1.4142;
  const gr = g.createRadialGradient(cx - rx * 0.35, cy - h * 0.6, 1, cx, cy - h * 0.3, rx * 1.3);
  gr.addColorStop(0, shade(col, 0.45));
  gr.addColorStop(0.35, col);
  gr.addColorStop(1, shade(col, -0.4));
  g.beginPath();
  g.moveTo(cx - rx, cy);
  g.ellipse(cx, cy, rx, h, 0, Math.PI, 0, false);
  g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI, false);
  g.closePath();
  g.fillStyle = gr;
  g.fill();
  g.strokeStyle = OUT;
  g.lineWidth = 1;
  g.stroke();
}
export function onion(ci: number, cj: number, r: number, z: number, h: number, col: string) {
  const g = G();
  const [cx, cy] = P(ci, cj, z);
  const rx = r * HX * 1.4142;
  const gr = g.createLinearGradient(cx - rx, 0, cx + rx, 0);
  gr.addColorStop(0, shade(col, 0.32));
  gr.addColorStop(0.4, col);
  gr.addColorStop(1, shade(col, -0.36));
  g.beginPath();
  g.moveTo(cx - rx * 0.55, cy);
  g.bezierCurveTo(cx - rx * 1.5, cy - h * 0.32, cx - rx * 0.35, cy - h * 0.62, cx, cy - h);
  g.bezierCurveTo(cx + rx * 0.35, cy - h * 0.62, cx + rx * 1.5, cy - h * 0.32, cx + rx * 0.55, cy);
  g.closePath();
  g.fillStyle = gr;
  g.fill();
  g.strokeStyle = OUT;
  g.lineWidth = 1;
  g.stroke();
  // ribs following the profile
  g.save();
  g.lineWidth = 0.8;
  for (const f of [-0.66, -0.33, 0, 0.33, 0.66]) {
    g.beginPath();
    g.moveTo(cx + rx * 0.55 * f, cy);
    g.bezierCurveTo(cx + rx * 1.5 * f, cy - h * 0.32, cx + rx * 0.35 * f, cy - h * 0.62, cx, cy - h);
    g.strokeStyle = f === 0 ? "rgba(255,255,255,.28)" : "rgba(20,8,8,.2)";
    g.stroke();
  }
  g.restore();
  // gilded collar
  g.beginPath();
  g.ellipse(cx, cy - h * 0.06, rx * 0.56, rx * 0.2, 0, 0.05, Math.PI - 0.05);
  g.strokeStyle = "#e8b94a";
  g.lineWidth = 1.6;
  g.stroke();
  // finial: orb + crescent-less spike
  line([cx, cy - h], [cx, cy - h - 8], "#e8b94a", 1.5);
  g.beginPath();
  g.arc(cx, cy - h - 2, 2.1, 0, 7);
  g.fillStyle = "#ffd96b";
  g.fill();
  g.strokeStyle = "rgba(34,20,30,.5)";
  g.lineWidth = 0.7;
  g.stroke();
  g.beginPath();
  g.arc(cx, cy - h - 9, 1.5, 0, 7);
  g.fill();
  g.stroke();
}
export function crystal(ci: number, cj: number, w: number, z: number, h: number, col: string, glow = true) {
  const [cx, cy] = P(ci, cj, z);
  const A: Pt = [cx, cy - h];
  const L: Pt = [cx - w, cy - h * 0.38];
  const R: Pt = [cx + w, cy - h * 0.38];
  const B: Pt = [cx, cy + w * 0.2];
  const M: Pt = [cx + w * 0.1, cy - h * 0.3];
  poly([A, L, B], shade(col, 0.22), "rgba(255,255,255,.45)");
  poly([A, R, B], shade(col, -0.25), "rgba(255,255,255,.25)");
  poly([A, M, B], shade(col, 0.5), null);
  if (glow) anchor({ t: "glow", x: cx, y: cy - h * 0.45, s: w * 2.2, c: col });
}
export function flag(ci: number, cj: number, z: number, h: number, c?: string, c2?: string, s = 1) {
  const a = P(ci, cj, z);
  const b = P(ci, cj, z + h);
  line(a, b, "#4a3a2c", 1.5);
  anchor({ t: "flag", x: b[0], y: b[1], s, c: c ?? T().banner, c2: c2 ?? T().banner2 });
}
export function barrel(ci: number, cj: number, z = 0) {
  cyl(ci, cj, 0.07, z, z + 8, "#9a6a3c", { top: "#b88454" });
  const g = G();
  const [cx] = P(ci, cj, z);
  const rx = 0.07 * HX * 1.4142, ry = 0.07 * HY * 1.4142;
  for (const zz of [z + 1.8, z + 6]) {
    const y = P(ci, cj, zz)[1];
    g.beginPath();
    g.ellipse(cx, y, rx, ry, 0, 0.05, Math.PI - 0.05);
    g.strokeStyle = "#4a3a30";
    g.lineWidth = 1;
    g.stroke();
  }
}
export function crate(ci: number, cj: number, s = 0.1, z = 0, col = "#b98a54") {
  box(ci - s, cj - s, ci + s, cj + s, z, z + s * 52, col);
  const k = s * 52;
  line(P(ci - s, cj + s, z + 0.8), P(ci + s, cj + s, z + k - 0.8), "rgba(60,30,10,.4)", 0.8);
  line(P(ci - s, cj + s, z + k - 0.8), P(ci + s, cj + s, z + 0.8), "rgba(60,30,10,.4)", 0.8);
}
export function merlons(i0: number, j0: number, i1: number, j1: number, z: number, col: string, h = 5) {
  const alongI = i1 - i0 >= j1 - j0;
  const step = 0.17;
  if (alongI) for (let a = i0 + 0.04; a < i1 - 0.06; a += step) box(a, j0, a + step * 0.5, j1, z, z + h, col, { stroke: "rgba(28,20,38,.3)" });
  else for (let a = j0 + 0.04; a < j1 - 0.06; a += step) box(i0, a, i1, a + step * 0.5, z, z + h, col, { stroke: "rgba(28,20,38,.3)" });
}
export function taper(ci: number, cj: number, r0: number, r1: number, z0: number, z1: number, col: string, stripes?: [string, string]) {
  const g = G();
  const [cx, cy0] = P(ci, cj, z0);
  const cy1 = P(ci, cj, z1)[1];
  const rx0 = r0 * HX * 1.4142;
  const ry0 = r0 * HY * 1.4142;
  const rx1 = r1 * HX * 1.4142;
  const ry1 = r1 * HY * 1.4142;
  const gr = g.createLinearGradient(cx - rx0, 0, cx + rx0, 0);
  gr.addColorStop(0, shade(col, 0.24));
  gr.addColorStop(0.42, col);
  gr.addColorStop(1, shade(col, -0.34));
  const body = () => {
    g.beginPath();
    g.moveTo(cx - rx0, cy0);
    g.lineTo(cx - rx1, cy1);
    g.lineTo(cx + rx1, cy1);
    g.lineTo(cx + rx0, cy0);
    g.ellipse(cx, cy0, rx0, ry0, 0, 0, Math.PI, false);
    g.closePath();
  };
  body();
  g.fillStyle = gr;
  g.fill();
  if (stripes) {
    g.save();
    body();
    g.clip();
    const n = 4;
    for (let k = 0; k < n; k++) {
      if (k % 2) continue;
      const ya = cy0 + (cy1 - cy0) * (k / n);
      const yb = cy0 + (cy1 - cy0) * ((k + 1) / n);
      g.fillStyle = stripes[1];
      g.globalAlpha = 0.95;
      g.fillRect(cx - rx0 - 2, yb, rx0 * 2 + 4, ya - yb + (k === 0 ? ry0 : 0));
    }
    g.restore();
    // shading overlay
    body();
    g.fillStyle = "rgba(0,0,0,0)";
    const sh = g.createLinearGradient(cx - rx0, 0, cx + rx0, 0);
    sh.addColorStop(0, "rgba(255,255,255,.22)");
    sh.addColorStop(0.45, "rgba(255,255,255,0)");
    sh.addColorStop(1, "rgba(0,0,0,.32)");
    g.fillStyle = sh;
    g.fill();
  }
  if (!stripes) {
    // courses of stone
    const n = Math.max(3, Math.round(Math.abs(cy0 - cy1) / 6));
    const K = Math.max(4, Math.round((Math.PI * rx0) / 6.2));
    g.beginPath();
    for (let rI = 0; rI < n; rI++) {
      const s0 = rI / n, s1 = (rI + 1) / n;
      const ya = cy0 + (cy1 - cy0) * s0, yb = cy0 + (cy1 - cy0) * s1;
      const ra = rx0 + (rx1 - rx0) * s0, rb = rx0 + (rx1 - rx0) * s1;
      const ea = ry0 + (ry1 - ry0) * s0, eb = ry0 + (ry1 - ry0) * s1;
      if (rI > 0) {
        g.moveTo(cx + ra, ya);
        g.ellipse(cx, ya, ra, ea, 0, 0, Math.PI, false);
      }
      for (let k = 0; k <= K; k++) {
        const t = ((k + (rI % 2 ? 0.5 : 0)) / K) * Math.PI;
        if (t > Math.PI) continue;
        g.moveTo(cx + ra * Math.cos(t), ya + ea * Math.sin(t));
        g.lineTo(cx + rb * Math.cos(t), yb + eb * Math.sin(t));
      }
    }
    g.strokeStyle = "rgba(20,12,18,.17)";
    g.lineWidth = 0.7;
    g.stroke();
  }
  body();
  g.strokeStyle = OUT;
  g.lineWidth = 1;
  g.stroke();
  g.beginPath();
  g.ellipse(cx, cy1, rx1, ry1, 0, 0, Math.PI * 2);
  g.fillStyle = shade(col, 0.2);
  g.fill();
  g.stroke();
}
