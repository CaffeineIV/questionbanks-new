import { shade } from "./util";
import type { Theme } from "./themes";

/* Isometric drawing primitives. Origin = centre of the tile's ground diamond. */

export const TW = 64;
export const TH = 32;

export type Meta = {
  flags: { x: number; y: number; col: string; s: number }[];
  smoke: { x: number; y: number; col?: string }[];
  blades: { x: number; y: number; r: number; col: string; n: number } | null;
  lights: { x: number; y: number; r: number }[];
  glow: { x: number; y: number; r: number; col: string }[];
};
export const newMeta = (): Meta => ({ flags: [], smoke: [], blades: null, lights: [], glow: [] });

export const G = { c: null as unknown as CanvasRenderingContext2D, t: null as unknown as Theme, m: newMeta() };

export const EDGE = "rgba(28,16,40,.32)";
export const P = (u: number, v: number, z = 0): [number, number] => [(u - v) * (TW / 2), (u + v) * (TH / 2) - z];
type Pt = [number, number];

export function poly(pts: Pt[], fill: string | CanvasGradient, stroke: string | null = EDGE, lw = 1) {
  const c = G.c;
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = lw;
    c.lineJoin = "round";
    c.stroke();
  }
}
export function line(a: Pt, b: Pt, col: string, w = 1, cap: CanvasLineCap = "round") {
  const c = G.c;
  c.beginPath();
  c.moveTo(a[0], a[1]);
  c.lineTo(b[0], b[1]);
  c.strokeStyle = col;
  c.lineWidth = w;
  c.lineCap = cap;
  c.stroke();
}
export function ell(x: number, y: number, rx: number, ry: number, fill: string | CanvasGradient, stroke: string | null = null, lw = 1) {
  const c = G.c;
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = lw;
    c.stroke();
  }
}
export function ball(x: number, y: number, r: number, col: string, hi = 0.3, lo = -0.3) {
  const c = G.c;
  const g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  g.addColorStop(0, shade(col, hi));
  g.addColorStop(0.6, col);
  g.addColorStop(1, shade(col, lo));
  ell(x, y, r, r * 0.94, g, EDGE, 0.8);
}
export function shadow(rx: number, ry: number, a = 0.2, ox = 0, oy = 0) {
  const c = G.c;
  const g = c.createRadialGradient(ox, oy, 1, ox, oy, rx);
  g.addColorStop(0, `rgba(10,8,30,${a})`);
  g.addColorStop(1, "rgba(10,8,30,0)");
  c.save();
  c.translate(0, 0);
  c.scale(1, ry / rx);
  c.beginPath();
  c.arc(ox, oy * (rx / ry), rx, 0, Math.PI * 2);
  c.fillStyle = g;
  c.fill();
  c.restore();
}

export type BoxOpt = { top?: string | null; tex?: "stone" | "log" | "timber" | "plain"; texCol?: string; right?: string; left?: string };

export function box(u0: number, v0: number, u1: number, v1: number, z0: number, z1: number, base: string, o: BoxOpt = {}) {
  const l = o.left ?? base;
  const r = o.right ?? shade(base, -0.22);
  poly([P(u1, v0, z0), P(u1, v1, z0), P(u1, v1, z1), P(u1, v0, z1)], r);
  poly([P(u0, v1, z0), P(u1, v1, z0), P(u1, v1, z1), P(u0, v1, z1)], l);
  if (o.top !== null) poly([P(u0, v0, z1), P(u1, v0, z1), P(u1, v1, z1), P(u0, v1, z1)], o.top ?? shade(base, 0.16));
  if (o.tex === "stone") {
    const col = "rgba(20,10,30,.15)";
    let k = 0;
    for (let z = z0 + 6; z < z1 - 1; z += 6, k++) {
      line(P(u0, v1, z), P(u1, v1, z), col, 0.9);
      line(P(u1, v0, z), P(u1, v1, z), col, 0.9);
      // staggered joints
      for (let uu = u0 + 0.1 + (k % 2) * 0.07; uu < u1 - 0.02; uu += 0.14) line(P(uu, v1, z), P(uu, v1, z - 6), col, 0.8);
      for (let vv = v0 + 0.1 + (k % 2) * 0.07; vv < v1 - 0.02; vv += 0.14) line(P(u1, vv, z), P(u1, vv, z - 6), col, 0.8);
    }
  } else if (o.tex === "log") {
    const col = o.texCol ?? "rgba(30,14,6,.32)";
    for (let z = z0 + 4; z < z1 - 1; z += 4) {
      line(P(u0, v1, z), P(u1, v1, z), col, 1.2);
      line(P(u1, v0, z), P(u1, v1, z), col, 1.2);
    }
  } else if (o.tex === "timber") {
    const col = o.texCol ?? "#6b4226";
    const um = (u0 + u1) / 2;
    const vm = (v0 + v1) / 2;
    [u0, um, u1].forEach((u) => line(P(u, v1, z0), P(u, v1, z1), col, 1.7, "butt"));
    [v0, vm, v1].forEach((v) => line(P(u1, v, z0), P(u1, v, z1), col, 1.7, "butt"));
    line(P(u0, v1, z1 - 0.5), P(u1, v1, z1 - 0.5), col, 1.7, "butt");
    line(P(u1, v0, z1 - 0.5), P(u1, v1, z1 - 0.5), col, 1.7, "butt");
    if (z1 - z0 > 18) {
      const zm = (z0 + z1) / 2;
      line(P(u0, v1, zm), P(u1, v1, zm), col, 1.5, "butt");
      line(P(u1, v0, zm), P(u1, v1, zm), col, 1.5, "butt");
    }
    line(P(u0, v1, z0), P(um, v1, z1), col, 1.3, "butt");
    line(P(u1, vm, z0), P(u1, v1, z1), col, 1.3, "butt");
  }
}

/* windows & doors on the two visible faces */
export function winL(v1: number, u: number, z: number, w: number, h: number, col: string, lit = false) {
  const a = P(u - w / 2, v1, z - h / 2);
  const b = P(u + w / 2, v1, z - h / 2);
  const c = P(u + w / 2, v1, z + h / 2);
  const d = P(u - w / 2, v1, z + h / 2);
  poly([a, b, c, d], col, "rgba(20,10,30,.45)", 0.8);
  line(P(u, v1, z - h / 2), P(u, v1, z + h / 2), "rgba(20,10,30,.4)", 0.7);
  if (lit) G.m.lights.push({ x: (a[0] + c[0]) / 2, y: (a[1] + c[1]) / 2, r: 7 });
}
export function winR(u1: number, v: number, z: number, w: number, h: number, col: string, lit = false) {
  const a = P(u1, v - w / 2, z - h / 2);
  const b = P(u1, v + w / 2, z - h / 2);
  const c = P(u1, v + w / 2, z + h / 2);
  const d = P(u1, v - w / 2, z + h / 2);
  poly([a, b, c, d], shade(col, -0.18), "rgba(20,10,30,.45)", 0.8);
  line(P(u1, v, z - h / 2), P(u1, v, z + h / 2), "rgba(20,10,30,.4)", 0.7);
  if (lit) G.m.lights.push({ x: (a[0] + c[0]) / 2, y: (a[1] + c[1]) / 2, r: 6 });
}
export function doorL(v1: number, u: number, w: number, h: number, col: string) {
  const c = G.c;
  const a = P(u - w / 2, v1, 0);
  const b = P(u + w / 2, v1, 0);
  const t = P(u + w / 2, v1, h);
  const d = P(u - w / 2, v1, h);
  c.beginPath();
  c.moveTo(a[0], a[1]);
  c.lineTo(b[0], b[1]);
  c.lineTo(t[0], t[1]);
  const m = P(u, v1, h + w * 14);
  c.quadraticCurveTo(m[0], m[1], d[0], d[1]);
  c.closePath();
  c.fillStyle = col;
  c.fill();
  c.strokeStyle = "rgba(20,10,30,.5)";
  c.lineWidth = 0.9;
  c.stroke();
}
export function doorR(u1: number, v: number, w: number, h: number, col: string) {
  const c = G.c;
  const a = P(u1, v - w / 2, 0);
  const b = P(u1, v + w / 2, 0);
  const t = P(u1, v + w / 2, h);
  const d = P(u1, v - w / 2, h);
  c.beginPath();
  c.moveTo(a[0], a[1]);
  c.lineTo(b[0], b[1]);
  c.lineTo(t[0], t[1]);
  const m = P(u1, v, h + w * 14);
  c.quadraticCurveTo(m[0], m[1], d[0], d[1]);
  c.closePath();
  c.fillStyle = shade(col, -0.2);
  c.fill();
  c.strokeStyle = "rgba(20,10,30,.5)";
  c.lineWidth = 0.9;
  c.stroke();
}

/** Gable roof. axis = direction of the ridge. */
export function gable(a0: number, b0: number, a1: number, b1: number, z: number, rise: number, ov: number, roof: string, wall: string, axis: "u" | "v", snow?: string) {
  const Q = (a: number, b: number, zz: number): Pt => (axis === "u" ? P(a, b, zz) : P(b, a, zz));
  const bm = (b0 + b1) / 2;
  const front = axis === "u" ? roof : shade(roof, -0.2);
  const endWall = axis === "u" ? shade(wall, -0.22) : wall;
  poly([Q(a0 - ov, b0 - ov, z - 2), Q(a1 + ov, b0 - ov, z - 2), Q(a1 + ov, bm, z + rise), Q(a0 - ov, bm, z + rise)], shade(roof, -0.3));
  poly([Q(a1, b0, z), Q(a1, b1, z), Q(a1, bm, z + rise)], endWall);
  poly([Q(a0 - ov, b1 + ov, z - 2), Q(a1 + ov, b1 + ov, z - 2), Q(a1 + ov, bm, z + rise), Q(a0 - ov, bm, z + rise)], front);
  // shingle rows
  const n = Math.max(2, Math.round(rise / 5));
  for (let k = 1; k < n; k++) {
    const t = k / n;
    const bb = b1 + ov - (b1 + ov - bm) * t;
    const zz = z - 2 + (rise + 2) * t;
    line(Q(a0 - ov, bb, zz), Q(a1 + ov, bb, zz), "rgba(20,8,30,.16)", 0.9);
  }
  if (snow) {
    const t = 0.55;
    const bb = b1 + ov - (b1 + ov - bm) * t;
    const zz = z - 2 + (rise + 2) * t;
    poly([Q(a0 - ov - 0.01, bb, zz), Q(a1 + ov + 0.01, bb, zz), Q(a1 + ov, bm, z + rise + 0.5), Q(a0 - ov, bm, z + rise + 0.5)], snow, "rgba(70,100,150,.25)", 0.8);
  }
  line(Q(a0 - ov, bm, z + rise), Q(a1 + ov, bm, z + rise), shade(roof, -0.4), 1.3);
}

/** Pyramid (hip) roof */
export function hip(u0: number, v0: number, u1: number, v1: number, z: number, rise: number, ov: number, col: string) {
  const um = (u0 + u1) / 2;
  const vm = (v0 + v1) / 2;
  const apex = P(um, vm, z + rise);
  poly([P(u1 + ov, v0 - ov, z - 1), P(u1 + ov, v1 + ov, z - 1), apex], shade(col, -0.2));
  poly([P(u0 - ov, v1 + ov, z - 1), P(u1 + ov, v1 + ov, z - 1), apex], col);
}

function gradX(sx: number, rx: number, base: string, hi = 0.2, lo = -0.3) {
  const g = G.c.createLinearGradient(sx - rx, 0, sx + rx, 0);
  g.addColorStop(0, shade(base, hi));
  g.addColorStop(0.45, base);
  g.addColorStop(1, shade(base, lo));
  return g;
}
const RX = 45.25;
const RY = 22.63;

export function cyl(u: number, v: number, r: number, z0: number, z1: number, base: string, o: { lines?: boolean; top?: string | null } = {}) {
  const c = G.c;
  const [sx, sy0] = P(u, v, z0);
  const [, sy1] = P(u, v, z1);
  const rx = r * RX;
  const ry = r * RY;
  c.beginPath();
  c.moveTo(sx - rx, sy1);
  c.lineTo(sx - rx, sy0);
  c.ellipse(sx, sy0, rx, ry, 0, Math.PI, 0, true);
  c.lineTo(sx + rx, sy1);
  c.closePath();
  c.fillStyle = gradX(sx, rx, base);
  c.fill();
  c.strokeStyle = EDGE;
  c.lineWidth = 1;
  c.stroke();
  if (o.lines) {
    for (let z = z0 + 6; z < z1 - 2; z += 6) {
      c.beginPath();
      c.ellipse(sx, sy0 - (z - z0), rx, ry, 0, 0.05, Math.PI - 0.05);
      c.strokeStyle = "rgba(20,10,30,.14)";
      c.lineWidth = 0.9;
      c.stroke();
    }
  }
  if (o.top !== null) {
    ell(sx, sy1, rx, ry, o.top ?? shade(base, 0.22), EDGE, 1);
  }
}

export function cone(u: number, v: number, r: number, z0: number, h: number, col: string) {
  const c = G.c;
  const [sx, sy0] = P(u, v, z0);
  const rx = r * RX;
  const ry = r * RY;
  c.beginPath();
  c.moveTo(sx, sy0 - h);
  c.lineTo(sx - rx, sy0);
  c.ellipse(sx, sy0, rx, ry, 0, Math.PI, 0, true);
  c.closePath();
  c.fillStyle = gradX(sx, rx, col, 0.22, -0.34);
  c.fill();
  c.strokeStyle = EDGE;
  c.lineWidth = 1;
  c.stroke();
  // seam lines
  for (let k = -1; k <= 1; k++) line([sx, sy0 - h], [sx + rx * 0.55 * k, sy0 + ry * 0.7], "rgba(20,8,30,.14)", 0.8);
}

export function dome(u: number, v: number, r: number, z0: number, h: number, col: string) {
  const c = G.c;
  const [sx, sy0] = P(u, v, z0);
  const rx = r * RX;
  const ry = r * RY;
  c.beginPath();
  c.ellipse(sx, sy0, rx, h, 0, Math.PI, Math.PI * 2, false);
  c.ellipse(sx, sy0, rx, ry, 0, 0, Math.PI, false);
  c.closePath();
  const g = c.createRadialGradient(sx - rx * 0.35, sy0 - h * 0.65, 1, sx, sy0 - h * 0.25, rx * 1.25);
  g.addColorStop(0, shade(col, 0.4));
  g.addColorStop(0.4, col);
  g.addColorStop(1, shade(col, -0.38));
  c.fillStyle = g;
  c.fill();
  c.strokeStyle = EDGE;
  c.lineWidth = 1;
  c.stroke();
}

/** simple glowing crystal */
export function crystal(x: number, y: number, w: number, h: number, col: string, glow = true) {
  const top: Pt = [x, y - h];
  const l: Pt = [x - w, y - h * 0.62];
  const r: Pt = [x + w, y - h * 0.62];
  const bl: Pt = [x - w * 0.8, y];
  const br: Pt = [x + w * 0.8, y];
  const m: Pt = [x, y + 1];
  poly([top, l, bl, m], shade(col, 0.15));
  poly([top, r, br, m], shade(col, -0.22));
  poly([top, l, [x - w * 0.15, y - h * 0.5]], shade(col, 0.5), null);
  if (glow) G.m.glow.push({ x, y: y - h * 0.5, r: Math.max(10, h * 0.8), col });
}

export function flagPole(u: number, v: number, z0: number, len: number, col: string, s = 1) {
  const a = P(u, v, z0);
  const b = P(u, v, z0 + len);
  line(a, b, "#4a3a2e", 1.3);
  G.c.beginPath();
  G.c.arc(b[0], b[1], 1.2, 0, 7);
  G.c.fillStyle = "#ffd25e";
  G.c.fill();
  G.m.flags.push({ x: b[0], y: b[1] + 2, col, s });
}

export function chimney(u: number, v: number, z0: number, z1: number, base: string, glow = false) {
  box(u - 0.05, v - 0.05, u + 0.05, v + 0.05, z0, z1, base, { top: shade(base, -0.2) });
  const [x, y] = P(u, v, z1);
  if (glow) G.m.glow.push({ x, y, r: 9, col: "#ff8a2e" });
  G.m.smoke.push({ x, y: y - 1 });
}

export function merlons(u0: number, v0: number, u1: number, v1: number, z: number, h: number, col: string, step = 0.14) {
  for (let u = u0 + 0.03; u < u1 - 0.03; u += step) box(u, v1 - 0.045, u + 0.065, v1, z, z + h, col, { top: shade(col, 0.2) });
  for (let v = v0 + 0.03; v < v1 - 0.06; v += step) box(u1 - 0.045, v, u1, v + 0.065, z, z + h, col, { top: shade(col, 0.2) });
}
