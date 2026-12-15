/* Isometric drawing primitives. All coordinates are tile units (i,j) + z in px.
   The drawing context is module-global while a sprite is being painted (see sprites.ts). */
import { mulberry32, shade } from "./util";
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

export const OUT = "rgba(28,20,38,.42)";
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
export function box(i0: number, j0: number, i1: number, j1: number, z0: number, z1: number, base: string, o: BoxO = {}) {
  const st = o.stroke === undefined ? OUT : o.stroke;
  poly(fL(j1, i0, i1, z0, z1), base, st);
  poly(fR(i1, j0, j1, z0, z1), shade(base, -0.2), st);
  poly([P(i0, j0, z1), P(i1, j0, z1), P(i1, j1, z1), P(i0, j1, z1)], o.top ?? shade(base, 0.18), st);
  // contact shadow
  poly(fL(j1, i0, i1, z0, z0 + 2.5), "rgba(0,0,0,.10)", null);
  poly(fR(i1, j0, j1, z0, z0 + 2.5), "rgba(0,0,0,.12)", null);
  if (o.brick) {
    for (let z = z0 + 6; z < z1 - 1; z += 6) {
      line(P(i0, j1, z), P(i1, j1, z), "rgba(0,0,0,.10)", 0.8);
      line(P(i1, j0, z), P(i1, j1, z), "rgba(0,0,0,.12)", 0.8);
    }
  }
}
/** thin planks look */
export function planks(i0: number, j0: number, i1: number, j1: number, z0: number, z1: number) {
  for (let z = z0 + 4; z < z1 - 1; z += 4) {
    line(P(i0, j1, z), P(i1, j1, z), "rgba(0,0,0,.13)", 0.8);
    line(P(i1, j0, z), P(i1, j1, z), "rgba(0,0,0,.15)", 0.8);
  }
}
export function frame(i0: number, j0: number, i1: number, j1: number, z0: number, z1: number, col = T().timber) {
  const zm = (z0 + z1) / 2;
  for (const a of [i0, (i0 + i1) / 2, i1]) line(P(a, j1, z0), P(a, j1, z1), col, 1.6);
  line(P(i0, j1, zm), P(i1, j1, zm), col, 1.4);
  for (const b of [j0, (j0 + j1) / 2, j1]) line(P(i1, b, z0), P(i1, b, z1), col, 1.6);
  line(P(i1, j0, zm), P(i1, j1, zm), col, 1.4);
}
export function winL(j1: number, a: number, z: number, w = 0.11, h = 9, col?: string, glow = false) {
  const c = col ?? T().glass;
  poly(fL(j1, a - w / 2, a + w / 2, z, z + h), c, "rgba(40,24,20,.7)", 1);
  line(P(a, j1, z + h / 2), P(a, j1, z + h / 2), "rgba(0,0,0,.3)", 1);
  if (glow) {
    const [x, y] = P(a, j1, z + h / 2);
    anchor({ t: "glow", x, y, s: 16, c: c });
  }
}
export function winR(i1: number, b: number, z: number, w = 0.11, h = 9, col?: string, glow = false) {
  const c = col ?? T().glass;
  poly(fR(i1, b - w / 2, b + w / 2, z, z + h), shade(c, -0.25), "rgba(40,24,20,.7)", 1);
  if (glow) {
    const [x, y] = P(i1, b, z + h / 2);
    anchor({ t: "glow", x, y, s: 14, c: c });
  }
}
export function doorL(j1: number, a: number, z0 = 0, w = 0.15, h = 13, col = T().timber) {
  const q = fL(j1, a - w / 2, a + w / 2, z0, z0 + h);
  q[2] = mid(q[2], q[3], 0.15);
  poly(q, col, "rgba(30,18,10,.8)", 1);
  const m = mid(q[0], q[1]);
  line([m[0], m[1] - h + 3], [m[0], m[1] - 1], "rgba(0,0,0,.25)", 0.8);
}
export function doorR(i1: number, b: number, z0 = 0, w = 0.15, h = 13, col = T().timber) {
  poly(fR(i1, b - w / 2, b + w / 2, z0, z0 + h), shade(col, -0.2), "rgba(30,18,10,.8)", 1);
}

/* ───────── roofs ───────── */
const subQuad = (q: Pt[], t0: number): Pt[] => [mid(q[0], q[3], t0), mid(q[1], q[2], t0), q[2], q[3]];
export function shingles(q: Pt[], col = "rgba(0,0,0,.13)") {
  for (const t of [0.33, 0.66]) line(mid(q[0], q[3], t), mid(q[1], q[2], t), col, 0.8);
}
export function gable(i0: number, j0: number, i1: number, j1: number, z: number, rh: number, col: string, axis: "i" | "j" = "j", wall?: string, o = 0.07) {
  const th = T();
  const ov = 0.04;
  const wc = wall ?? th.wall;
  if (axis === "j") {
    const im = (i0 + i1) / 2;
    const bs: Pt[] = [P(i0 - o, j0 - ov, z), P(i0 - o, j1 + ov, z), P(im, j1 + ov, z + rh), P(im, j0 - ov, z + rh)];
    const fs: Pt[] = [P(i1 + o, j0 - ov, z), P(i1 + o, j1 + ov, z), P(im, j1 + ov, z + rh), P(im, j0 - ov, z + rh)];
    poly(bs, shade(col, 0.14));
    poly([P(i0, j1, z), P(i1, j1, z), P(im, j1, z + rh)], wc, OUT);
    poly(fs, shade(col, -0.1));
    shingles(bs);
    shingles(fs);
    if (th.snow) {
      poly(subQuad(bs, 0.3), "#f4faff", "rgba(120,150,180,.5)");
      poly(subQuad(fs, 0.3), "#d9ebf8", "rgba(120,150,180,.5)");
    }
    line(P(im, j0 - ov, z + rh), P(im, j1 + ov, z + rh), shade(col, 0.35), 1.2);
  } else {
    const jm = (j0 + j1) / 2;
    const bs: Pt[] = [P(i0 - ov, j0 - o, z), P(i1 + ov, j0 - o, z), P(i1 + ov, jm, z + rh), P(i0 - ov, jm, z + rh)];
    const fs: Pt[] = [P(i0 - ov, j1 + o, z), P(i1 + ov, j1 + o, z), P(i1 + ov, jm, z + rh), P(i0 - ov, jm, z + rh)];
    poly(bs, shade(col, 0.16));
    poly([P(i1, j0, z), P(i1, j1, z), P(i1, jm, z + rh)], shade(wc, -0.2), OUT);
    poly(fs, col);
    shingles(bs);
    shingles(fs);
    if (th.snow) {
      poly(subQuad(bs, 0.3), "#f4faff", "rgba(120,150,180,.5)");
      poly(subQuad(fs, 0.3), "#e4f1fb", "rgba(120,150,180,.5)");
    }
    line(P(i0 - ov, jm, z + rh), P(i1 + ov, jm, z + rh), shade(col, 0.35), 1.2);
  }
}
export function pyramid(i0: number, j0: number, i1: number, j1: number, z: number, h: number, col: string, o = 0.06, flare = 0, trim?: string) {
  const g = G();
  const A = P((i0 + i1) / 2, (j0 + j1) / 2, z + h);
  const b = P(i1 + o, j0 - o, z + flare);
  const c = P(i1 + o, j1 + o, z + flare);
  const d = P(i0 - o, j1 + o, z + flare);
  const face = (p: Pt, q: Pt, fill: string) => {
    const m = mid(p, q);
    g.beginPath();
    g.moveTo(p[0], p[1]);
    g.quadraticCurveTo(m[0], m[1] + flare * 1.7, q[0], q[1]);
    g.lineTo(A[0], A[1]);
    g.closePath();
    g.fillStyle = fill;
    g.fill();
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
    }
  };
  face(d, c, col);
  face(c, b, shade(col, -0.2));
  line(A, c, shade(col, 0.3), 1);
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
    for (let z = z0 + 7; z < z1 - 2; z += 7) {
      const y = P(ci, cj, z)[1];
      g.beginPath();
      g.ellipse(cx, y, rx, ry, 0, 0.05, Math.PI - 0.05);
      g.strokeStyle = "rgba(0,0,0,.12)";
      g.lineWidth = 0.8;
      g.stroke();
    }
  }
  g.beginPath();
  g.ellipse(cx, cy1, rx, ry, 0, 0, Math.PI * 2);
  g.fillStyle = o.top ?? shade(base, 0.22);
  g.fill();
  g.strokeStyle = OUT;
  g.stroke();
}
export function cone(ci: number, cj: number, r: number, z: number, h: number, col: string, trim?: string) {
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
  line([cx, cy - h], [cx, cy - h - 7], "#e8b94a", 1.5);
  g.beginPath();
  g.arc(cx, cy - h - 8, 1.6, 0, 7);
  g.fillStyle = "#ffd96b";
  g.fill();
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
  cyl(ci, cj, 0.07, z, z + 8, "#9a6a3c", { bands: true, top: "#b88454" });
}
export function crate(ci: number, cj: number, s = 0.1, z = 0, col = "#b98a54") {
  box(ci - s, cj - s, ci + s, cj + s, z, z + s * 52, col);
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
