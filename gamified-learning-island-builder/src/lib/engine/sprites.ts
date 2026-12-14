import type { Palette } from "../curriculum";
import { HH, HW, mix, rgba, shade } from "./color";

export type Light = { x: number; y: number; r: number; color: string; a: number; beam?: number };
export type S = {
  c: CanvasRenderingContext2D;
  now: number;
  seed: number;
  pal: Palette;
  night: number;
  lights: Light[];
  ox: number;
  oy: number;
  speed: number;
};

type Pt = [number, number];
const px = (u: number, v: number, z: number): Pt => [(u - v) * HW, (u + v) * HH - z];

function poly(c: CanvasRenderingContext2D, pts: Pt[], fill: string) {
  c.beginPath();
  c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
  c.closePath();
  c.fillStyle = fill;
  c.fill();
}

function box(c: CanvasRenderingContext2D, u0: number, v0: number, u1: number, v1: number, z0: number, z1: number, base: string) {
  poly(c, [px(u1, v0, z0), px(u1, v1, z0), px(u1, v1, z1), px(u1, v0, z1)], shade(base, -0.3));
  poly(c, [px(u0, v1, z0), px(u1, v1, z0), px(u1, v1, z1), px(u0, v1, z1)], shade(base, -0.1));
  poly(c, [px(u0, v0, z1), px(u1, v0, z1), px(u1, v1, z1), px(u0, v1, z1)], shade(base, 0.12));
}

function gable(c: CanvasRenderingContext2D, u0: number, v0: number, u1: number, v1: number, zr: number, rh: number, roof: string, wall: string) {
  const vm = (v0 + v1) / 2;
  poly(c, [px(u0, v0, zr), px(u1, v0, zr), px(u1, vm, zr + rh), px(u0, vm, zr + rh)], shade(roof, 0.18));
  poly(c, [px(u1, v0, zr), px(u1, v1, zr), px(u1, vm, zr + rh)], shade(wall, -0.32));
  poly(c, [px(u0, v1, zr), px(u1, v1, zr), px(u1, vm, zr + rh), px(u0, vm, zr + rh)], shade(roof, -0.08));
}

function pyramid(c: CanvasRenderingContext2D, u0: number, v0: number, u1: number, v1: number, z: number, h: number, col: string) {
  const um = (u0 + u1) / 2;
  const vm = (v0 + v1) / 2;
  const top = px(um, vm, z + h);
  poly(c, [px(u1, v0, z), px(u1, v1, z), top], shade(col, -0.28));
  poly(c, [px(u0, v1, z), px(u1, v1, z), top], shade(col, -0.05));
}

function ell(c: CanvasRenderingContext2D, u: number, v: number, z: number, r: number, fill: string, k = 1) {
  const [x, y] = px(u, v, z);
  c.beginPath();
  c.ellipse(x, y, r * HW * 1.414 * k, r * HH * 1.414 * k, 0, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
}

function disc(c: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
}

/** Round tapered column with iso-correct ellipse ends. */
function cyl(c: CanvasRenderingContext2D, u: number, v: number, z0: number, z1: number, r0: number, r1: number, col: string) {
  const [cx, y0] = px(u, v, z0);
  const [, y1] = px(u, v, z1);
  const a0 = r0 * HW * 1.414;
  const a1 = r1 * HW * 1.414;
  const g = c.createLinearGradient(cx - a0, 0, cx + a0, 0);
  g.addColorStop(0, shade(col, 0.16));
  g.addColorStop(0.45, col);
  g.addColorStop(1, shade(col, -0.32));
  c.beginPath();
  c.moveTo(cx - a0, y0);
  c.ellipse(cx, y0, a0, a0 * 0.5, 0, Math.PI, 0, true);
  c.lineTo(cx + a1, y1);
  c.ellipse(cx, y1, a1, a1 * 0.5, 0, 0, Math.PI, false);
  c.closePath();
  c.fillStyle = g;
  c.fill();
}

function cap(c: CanvasRenderingContext2D, u: number, v: number, z: number, r: number, col: string) {
  const [x, y] = px(u, v, z);
  const a = r * HW * 1.414;
  c.beginPath();
  c.ellipse(x, y, a, a * 0.5, 0, 0, Math.PI * 2);
  c.fillStyle = col;
  c.fill();
}

function cone(c: CanvasRenderingContext2D, u: number, v: number, z: number, r: number, h: number, col: string) {
  const [x, y] = px(u, v, z);
  const a = r * HW * 1.414;
  const g = c.createLinearGradient(x - a, 0, x + a, 0);
  g.addColorStop(0, shade(col, 0.15));
  g.addColorStop(0.5, col);
  g.addColorStop(1, shade(col, -0.34));
  c.beginPath();
  c.moveTo(x - a, y);
  c.ellipse(x, y, a, a * 0.5, 0, Math.PI, 0, true);
  c.lineTo(x, y - h);
  c.closePath();
  c.fillStyle = g;
  c.fill();
}

function light(s: S, u: number, v: number, z: number, r: number, color: string, a = 1, beam?: number) {
  const [x, y] = px(u, v, z);
  s.lights.push({ x: s.ox + x, y: s.oy + y, r, color, a, beam });
}

const FLOWER = ["#ff5d8f", "#ffd23f", "#ffffff", "#5cc8ff", "#ff9f43"];

/* ───────────── Sprites ───────────── */

function tree(s: S) {
  const { c, now, seed, pal } = s;
  const sway = Math.sin(now * 1.3 + seed * 30) * 1.4;
  box(c, -0.045, -0.045, 0.045, 0.045, 0, 9, "#8c5b3b");
  if (seed < 0.55) {
    const blobs: [number, number, number, string][] = [
      [-5, -17, 9, pal.leaf],
      [5, -18, 9, pal.leaf],
      [0, -24, 10, pal.leaf2],
      [-1, -13, 9, shade(pal.leaf, -0.12)],
    ];
    for (const [x, y, r, col] of blobs) disc(c, x + sway * (-y / 24), y, r, col);
    disc(c, -3 + sway, -28, 4, shade(pal.leaf2, 0.25));
  } else {
    for (let i = 0; i < 3; i++) {
      const w = 12 - i * 3;
      const y = -8 - i * 9;
      const sw = sway * (0.4 + i * 0.4);
      c.beginPath();
      c.moveTo(-w + sw * 0.3, y);
      c.lineTo(sw, y - 17);
      c.lineTo(w + sw * 0.3, y);
      c.closePath();
      c.fillStyle = i % 2 ? pal.leaf2 : pal.leaf;
      c.fill();
      c.beginPath();
      c.moveTo(sw, y - 17);
      c.lineTo(w + sw * 0.3, y);
      c.lineTo(sw * 0.6 + 2, y);
      c.closePath();
      c.fillStyle = "rgba(0,0,0,0.16)";
      c.fill();
    }
  }
}

function palm(s: S) {
  const { c, now, seed } = s;
  const sw = Math.sin(now * 1.6 + seed * 20) * 2;
  c.strokeStyle = "#a8794c";
  c.lineWidth = 3.2;
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(0, 0);
  c.quadraticCurveTo(5, -14, 3 + sw * 0.3, -27);
  c.stroke();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    const dx = Math.cos(a) * 15;
    const dy = Math.sin(a) * 6;
    c.beginPath();
    c.moveTo(3 + sw * 0.3, -27);
    c.quadraticCurveTo(3 + dx * 0.5, -27 + dy * 0.5 - 8, 3 + dx + sw, -27 + dy + 2);
    c.strokeStyle = i % 2 ? s.pal.leaf2 : s.pal.leaf;
    c.lineWidth = 3.4;
    c.stroke();
  }
  disc(c, 2 + sw * 0.3, -26, 2, "#7b4d2a");
}

function rocks(s: S) {
  const { c, seed } = s;
  const g = "#9aa3b2";
  disc(c, -4, -4, 5 + seed * 2, shade(g, -0.12));
  disc(c, 4, -3, 4, g);
  disc(c, 1, -7, 3.2, shade(g, 0.15));
}

function tuft(s: S) {
  const { c, seed, pal, now } = s;
  c.strokeStyle = pal.leaf;
  c.lineWidth = 1.8;
  c.lineCap = "round";
  for (let i = 0; i < 5; i++) {
    const x = -8 + i * 4 + seed * 2;
    c.beginPath();
    c.moveTo(x, 2 + (i % 2) * 3);
    c.quadraticCurveTo(x + Math.sin(now * 2 + i) * 1.3, -4, x + (i - 2) * 1.2, -9 - (i % 2) * 3);
    c.stroke();
  }
}

function mushroom(s: S) {
  const { c } = s;
  box(c, -0.03, -0.03, 0.03, 0.03, 0, 5, "#f4ecd8");
  c.beginPath();
  c.ellipse(0, -6, 7, 4.5, 0, Math.PI, 0);
  c.fillStyle = "#ef4444";
  c.fill();
  disc(c, -2.5, -8, 1.2, "#fff");
  disc(c, 2.5, -7, 1, "#fff");
}

function flowers(s: S) {
  const { c, seed, now } = s;
  for (let i = 0; i < 7; i++) {
    const u = ((i * 0.37 + seed) % 0.7) - 0.35;
    const v = ((i * 0.61 + seed * 2) % 0.7) - 0.35;
    const [x, y] = px(u, v, 0);
    c.strokeStyle = "#2f9e44";
    c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + Math.sin(now * 2 + i) * 0.7, y - 7);
    c.stroke();
    disc(c, x + Math.sin(now * 2 + i) * 0.7, y - 8, 2.7, FLOWER[(i + Math.floor(seed * 5)) % FLOWER.length]);
    disc(c, x + Math.sin(now * 2 + i) * 0.7, y - 8, 1, "#fff6b0");
  }
}

function campfire(s: S) {
  const { c, now, seed } = s;
  box(c, -0.17, -0.03, 0.17, 0.03, 0, 3, "#6b4423");
  box(c, -0.03, -0.17, 0.03, 0.17, 0, 3, "#7a4e29");
  const f = 1 + Math.sin(now * 12 + seed * 9) * 0.12 + Math.sin(now * 7.3) * 0.08;
  const flame = (h: number, w: number, col: string) => {
    c.beginPath();
    c.moveTo(-w, -3);
    c.quadraticCurveTo(-w * 1.1, -h * 0.5, Math.sin(now * 9) * 1.5, -h * f);
    c.quadraticCurveTo(w * 1.1, -h * 0.5, w, -3);
    c.closePath();
    c.fillStyle = col;
    c.fill();
  };
  flame(20, 7, "#ff7a1a");
  flame(14, 5, "#ffc233");
  flame(8, 3, "#fff2a8");
  light(s, 0, 0, 8, 85, "#ff9a3c", 0.8 + Math.sin(now * 11) * 0.12);
}

function cottage(s: S) {
  const { c, pal, night, now, seed } = s;
  box(c, -0.3, -0.24, 0.3, 0.24, 0, 13, pal.wall);
  poly(c, [px(-0.07, 0.24, 0), px(0.09, 0.24, 0), px(0.09, 0.24, 8.5), px(-0.07, 0.24, 8.5)], shade(pal.roof, -0.4));
  const win = mix("#bfe4ff", "#ffd479", night);
  poly(c, [px(0.3, -0.1, 5), px(0.3, 0.1, 5), px(0.3, 0.1, 10), px(0.3, -0.1, 10)], win);
  poly(c, [px(-0.24, 0.24, 6), px(-0.14, 0.24, 6), px(-0.14, 0.24, 10.5), px(-0.24, 0.24, 10.5)], win);
  gable(c, -0.35, -0.29, 0.35, 0.29, 13, 9, pal.roof, pal.wall);
  box(c, -0.22, -0.18, -0.12, -0.08, 15, 25, "#b9a89a");
  const [cx, cy] = px(-0.17, -0.13, 25);
  for (let i = 0; i < 3; i++) {
    const p = (now * 0.5 + i / 3 + seed) % 1;
    disc(c, cx + p * 8 + Math.sin(p * 6) * 2, cy - p * 22, 2.5 + p * 3, `rgba(255,255,255,${0.5 * (1 - p)})`);
  }
  light(s, 0.3, 0, 8, 46, "#ffc76b", night);
  light(s, 0, 0.24, 6, 30, "#ffc76b", night * 0.7);
}

function well(s: S) {
  const { c, pal, now } = s;
  cyl(c, 0, 0, 0, 9, 0.2, 0.2, "#aeb6c4");
  cap(c, 0, 0, 9, 0.2, "#8fa0b5");
  cap(c, 0, 0, 9.2, 0.15, mix("#3fb3ff", "#bfeaff", (Math.sin(now * 2) + 1) * 0.15));
  box(c, -0.2, -0.03, -0.15, 0.03, 9, 24, "#8c5b3b");
  box(c, 0.15, -0.03, 0.2, 0.03, 9, 24, "#8c5b3b");
  gable(c, -0.27, -0.2, 0.27, 0.2, 24, 8, pal.roof, pal.wall);
  const [x, y] = px(0, 0, 22);
  c.strokeStyle = "#e8dcc0";
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x, y + 9);
  c.stroke();
}

function farm(s: S) {
  const { c, seed, now, pal } = s;
  poly(c, [px(-0.46, -0.46, 0), px(0.46, -0.46, 0), px(0.46, 0.46, 0), px(-0.46, 0.46, 0)], "#8d5a3a");
  for (let i = 0; i < 5; i++) {
    const v0 = -0.4 + i * 0.17;
    poly(c, [px(-0.4, v0, 1.2), px(0.4, v0, 1.2), px(0.4, v0 + 0.09, 1.2), px(-0.4, v0 + 0.09, 1.2)], "#a9714a");
    for (let j = 0; j < 6; j++) {
      const [x, y] = px(-0.34 + j * 0.14, v0 + 0.045, 1.2);
      const sway = Math.sin(now * 2 + j + i) * 0.8;
      c.strokeStyle = i % 2 ? pal.leaf2 : "#f5d142";
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + sway, y - 7);
      c.stroke();
      disc(c, x + sway, y - 8, 1.8, i % 2 ? pal.leaf : "#e8a925");
    }
  }
  box(c, 0.28, -0.4, 0.42, -0.28, 0, 6, "#f0cd5a");
  void seed;
}

function market(s: S) {
  const { c, pal } = s;
  box(c, -0.3, -0.16, 0.3, 0.16, 0, 8, "#b0794c");
  for (const [u, v] of [[-0.3, -0.16], [0.3, -0.16], [-0.3, 0.16], [0.3, 0.16]] as const) box(c, u - 0.02, v - 0.02, u + 0.02, v + 0.02, 8, 22, "#7a4e29");
  const n = 7;
  for (let i = 0; i < n; i++) {
    const u0 = -0.36 + (i / n) * 0.72;
    const u1 = -0.36 + ((i + 1) / n) * 0.72;
    poly(c, [px(u0, -0.2, 24), px(u1, -0.2, 24), px(u1, 0.24, 19), px(u0, 0.24, 19)], i % 2 ? "#ffffff" : pal.roof);
  }
  const fruit = ["#ff4d4d", "#ffb02e", "#8be04e"];
  for (let i = 0; i < 6; i++) {
    const [x, y] = px(-0.24 + i * 0.1, 0.0, 8);
    disc(c, x, y - 1.5, 2.6, fruit[i % 3]);
  }
}

function windmill(s: S) {
  const { c, pal, now, speed } = s;
  const wall = pal.wall;
  const pts = (z: number, r: number) => ({ a: px(r, -r, z), b: px(r, r, z), d: px(-r, r, z) });
  const b = pts(0, 0.27);
  const t = pts(30, 0.16);
  poly(c, [b.a, b.b, t.b, t.a], shade(wall, -0.3));
  poly(c, [b.d, b.b, t.b, t.d], shade(wall, -0.08));
  poly(c, [px(-0.06, 0.26, 0), px(0.1, 0.26, 0), px(0.1, 0.24, 10), px(-0.06, 0.24, 10)], shade(pal.roof, -0.4));
  pyramid(c, -0.2, -0.2, 0.2, 0.2, 30, 12, pal.roof);
  const [hx, hy] = px(0, 0.2, 25);
  c.save();
  c.translate(hx, hy);
  c.transform(1, HH / HW, 0, -1, 0, 0);
  const ang = now * 0.9 * speed;
  for (let i = 0; i < 4; i++) {
    c.save();
    c.rotate(ang + (i * Math.PI) / 2);
    c.fillStyle = "#7a4e29";
    c.fillRect(-1.2, 0, 2.4, 26);
    c.fillStyle = "#fffaf0";
    c.fillRect(1.2, 5, 8, 19);
    c.fillStyle = "rgba(0,0,0,0.1)";
    c.fillRect(1.2, 5, 8, 4);
    c.restore();
  }
  c.restore();
  disc(c, hx, hy, 3, "#5a3a20");
}

function fountain(s: S) {
  const { c, now, speed } = s;
  cyl(c, 0, 0, 0, 5, 0.42, 0.42, "#c3cad6");
  cap(c, 0, 0, 5, 0.42, "#dfe5ee");
  cap(c, 0, 0, 5.1, 0.35, mix("#46b6ff", "#9ae0ff", (Math.sin(now * 2) + 1) * 0.2));
  cyl(c, 0, 0, 5, 16, 0.07, 0.05, "#c3cad6");
  cyl(c, 0, 0, 12, 14, 0.2, 0.2, "#d4dae4");
  cap(c, 0, 0, 14, 0.2, "#8bd6ff");
  const [x, y] = px(0, 0, 16);
  for (let i = 0; i < 12; i++) {
    const ph = (now * 1.1 * speed + i / 12) % 1;
    const ang = (i / 12) * Math.PI * 2;
    const r = ph * 17;
    const px_ = x + Math.cos(ang) * r;
    const py_ = y + Math.sin(ang) * r * 0.5 - (Math.sin(ph * Math.PI) * 16 - ph * 6) + ph * 15;
    disc(c, px_, py_, 1.9 * (1 - ph * 0.4), `rgba(200,240,255,${0.95 - ph * 0.5})`);
  }
}

function lighthouse(s: S) {
  const { c, pal, now, night } = s;
  const bands = 5;
  for (let i = 0; i < bands; i++) {
    const z0 = 4 + i * 9;
    const z1 = z0 + 9;
    const r = (z: number) => 0.24 - (z / 50) * 0.1;
    cyl(c, 0, 0, z0, z1, r(z0), r(z1), i % 2 ? "#ffffff" : pal.roof);
  }
  cyl(c, 0, 0, 0, 4, 0.28, 0.26, "#a8b0c0");
  cap(c, 0, 0, 49, 0.19, "#6b7280");
  cyl(c, 0, 0, 49, 51, 0.19, 0.19, "#4b5563");
  const glass = mix("#b8e8ff", "#fff3a0", night);
  cyl(c, 0, 0, 51, 61, 0.1, 0.1, glass);
  cone(c, 0, 0, 61, 0.15, 11, pal.roof);
  light(s, 0, 0, 57, 90, "#fff1a8", night * 0.9);
  light(s, 0, 0, 57, 520, "#fff1a8", night * 0.85, now * 0.9);
}

function library(s: S) {
  const { c, pal, night } = s;
  box(c, -0.44, -0.32, 0.44, 0.3, 0, 4, "#d9dde6");
  box(c, -0.4, -0.28, 0.4, 0.26, 4, 20, pal.wall);
  const win = mix("#bfe4ff", "#ffd479", night);
  for (let i = 0; i < 3; i++) {
    const u = -0.28 + i * 0.28;
    poly(c, [px(u - 0.05, 0.26, 8), px(u + 0.05, 0.26, 8), px(u + 0.05, 0.26, 16), px(u - 0.05, 0.26, 16)], win);
  }
  poly(c, [px(0.4, -0.1, 8), px(0.4, 0.1, 8), px(0.4, 0.1, 16), px(0.4, -0.1, 16)], win);
  for (let i = 0; i < 5; i++) box(c, -0.36 + i * 0.18, 0.26, -0.3 + i * 0.18, 0.32, 4, 20, "#f3f1ea");
  box(c, -0.44, -0.3, 0.44, 0.36, 20, 22, "#e5e7ee");
  gable(c, -0.46, -0.32, 0.46, 0.38, 22, 9, pal.accent, pal.wall);
  poly(c, [px(0.3, 0.36, 22), px(-0.3, 0.36, 22), px(0, 0.36, 28)], shade(pal.wall, -0.1));
  light(s, 0.4, 0, 12, 60, "#ffc76b", night * 0.8);
  light(s, 0, 0.3, 11, 60, "#ffc76b", night * 0.8);
}

function observatory(s: S) {
  const { c, pal, now, night } = s;
  cyl(c, 0, 0, 0, 16, 0.36, 0.34, pal.wall);
  cyl(c, 0, 0, 16, 18, 0.38, 0.38, shade(pal.accent, -0.1));
  const [x, y] = px(0, 0, 18);
  const r = 0.34 * HW * 1.414;
  const g = c.createLinearGradient(x - r, 0, x + r, 0);
  g.addColorStop(0, shade(pal.accent, 0.3));
  g.addColorStop(0.5, pal.accent);
  g.addColorStop(1, shade(pal.accent, -0.35));
  c.beginPath();
  c.ellipse(x, y, r, r, 0, Math.PI, 0);
  c.ellipse(x, y, r, r * 0.5, 0, 0, Math.PI);
  c.fillStyle = g;
  c.fill();
  const open = 0.5 + Math.sin(now * 0.6) * 0.5;
  c.save();
  c.translate(x + 4, y - r * 0.55);
  c.rotate(-0.6 - open * 0.25);
  c.fillStyle = "#1e2a44";
  c.fillRect(-3.5, -r * 0.7, 7, r * 0.8);
  c.fillStyle = "#e2e8f0";
  c.fillRect(-2.2, -r * 0.7 - 8, 4.4, 14);
  c.restore();
  light(s, 0, 0, 22, 55, "#9ad7ff", night * 0.6);
}

function balloon(s: S) {
  const { c, pal, now, night } = s;
  box(c, -0.1, -0.1, 0.1, 0.1, 0, 5, "#a06a3d");
  const bob = Math.sin(now * 1.1) * 4;
  const cx = Math.sin(now * 0.5) * 3;
  const cy = -58 + bob;
  c.strokeStyle = "#5b3b22";
  c.lineWidth = 1;
  for (const dx of [-9, 9]) {
    c.beginPath();
    c.moveTo(dx * 0.6, -5);
    c.lineTo(cx + dx, cy + 20);
    c.stroke();
  }
  c.save();
  c.beginPath();
  c.ellipse(cx, cy, 21, 25, 0, 0, Math.PI * 2);
  c.clip();
  const cols = [pal.roof, "#ffffff", pal.accent, "#ffd23f", pal.roof, "#ffffff", pal.accent];
  for (let i = 0; i < 7; i++) {
    c.fillStyle = cols[i];
    c.fillRect(cx - 24 + i * 7, cy - 28, 7, 56);
  }
  const sh = c.createRadialGradient(cx - 8, cy - 10, 2, cx, cy, 28);
  sh.addColorStop(0, "rgba(255,255,255,0.35)");
  sh.addColorStop(1, "rgba(0,0,0,0.28)");
  c.fillStyle = sh;
  c.fillRect(cx - 24, cy - 28, 48, 56);
  c.restore();
  c.fillStyle = "#a06a3d";
  c.fillRect(cx - 4, cy + 22, 8, 6);
  const f = 0.7 + Math.sin(now * 9) * 0.3;
  disc(c, cx, cy + 20, 2 + f, "#ffb347");
  s.lights.push({ x: s.ox + cx, y: s.oy + cy + 18, r: 90, color: "#ffb347", a: 0.3 + night * 0.7 });
}

function castle(s: S) {
  const { c, pal, now, night } = s;
  box(c, -0.4, -0.4, 0.4, 0.4, 0, 12, shade(pal.wall, -0.04));
  // battlements
  for (let i = 0; i < 4; i++) {
    const u = -0.36 + i * 0.2;
    box(c, u, 0.34, u + 0.1, 0.4, 12, 15, pal.wall);
    box(c, 0.34, u, 0.4, u + 0.1, 12, 15, pal.wall);
  }
  poly(c, [px(-0.1, 0.4, 0), px(0.1, 0.4, 0), px(0.1, 0.4, 9), px(-0.1, 0.4, 9)], "#4a3226");
  const win = mix("#8fd3ff", "#ffd479", night);
  poly(c, [px(0.4, -0.05, 5), px(0.4, 0.05, 5), px(0.4, 0.05, 10), px(0.4, -0.05, 10)], win);
  // keep
  box(c, -0.2, -0.2, 0.2, 0.2, 12, 30, shade(pal.wall, 0.05));
  poly(c, [px(-0.05, 0.2, 18), px(0.05, 0.2, 18), px(0.05, 0.2, 24), px(-0.05, 0.2, 24)], win);
  pyramid(c, -0.26, -0.26, 0.26, 0.26, 30, 16, pal.roof);
  // corner towers
  for (const [u, v] of [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]] as const) {
    cyl(c, u, v, 0, 24, 0.1, 0.09, pal.wall);
    cone(c, u, v, 24, 0.13, 12, pal.accent);
  }
  const [fx, fy] = px(0, 0, 46);
  c.strokeStyle = "#6b4423";
  c.lineWidth = 1.4;
  c.beginPath();
  c.moveTo(fx, fy);
  c.lineTo(fx, fy - 12);
  c.stroke();
  const w = Math.sin(now * 4) * 1.5;
  c.beginPath();
  c.moveTo(fx, fy - 12);
  c.quadraticCurveTo(fx + 6, fy - 14 + w, fx + 12, fy - 10);
  c.lineTo(fx, fy - 7);
  c.closePath();
  c.fillStyle = pal.roof;
  c.fill();
  light(s, 0.4, 0, 8, 70, "#ffc76b", night * 0.8);
  light(s, 0, 0.2, 21, 60, "#ffc76b", night * 0.8);
}

function monument(s: S) {
  const { c, now, pal } = s;
  box(c, -0.3, -0.3, 0.3, 0.3, 0, 4, "#d8dee9");
  box(c, -0.22, -0.22, 0.22, 0.22, 4, 8, "#c4ccdb");
  const a = (z: number, r: number) => ({ a: px(r, -r, z), b: px(r, r, z), d: px(-r, r, z), e: px(-r, -r, z) });
  const b = a(8, 0.13);
  const t = a(34, 0.05);
  poly(c, [b.a, b.b, t.b, t.a], shade("#f5c542", -0.3));
  poly(c, [b.d, b.b, t.b, t.d], shade("#f5c542", -0.05));
  poly(c, [t.a, t.b, t.d, t.e], shade("#f5c542", 0.25));
  const bob = Math.sin(now * 2) * 3;
  const [x, y] = px(0, 0, 46 + bob);
  const g = c.createRadialGradient(x, y, 1, x, y, 9);
  g.addColorStop(0, "#ffffff");
  g.addColorStop(0.4, pal.accent);
  g.addColorStop(1, "rgba(255,255,255,0)");
  c.fillStyle = g;
  c.beginPath();
  c.arc(x, y, 10, 0, Math.PI * 2);
  c.fill();
  for (let i = 0; i < 4; i++) {
    const p = (now * 0.4 + i / 4) % 1;
    const ang = p * Math.PI * 2 + i;
    disc(c, x + Math.cos(ang) * 14, y + Math.sin(ang) * 6, 1.6, `rgba(255,236,140,${1 - p})`);
  }
  light(s, 0, 0, 46 + bob, 70, "#ffe27a", 0.3 + s.night * 0.3);
}

export const SPRITES: Record<string, (s: S) => void> = {
  tree, flowers, campfire, cottage, well, farm, market, windmill, fountain, lighthouse, library, observatory, balloon, castle, monument,
  palm, rocks, tuft, mushroom,
};

/** Approx. pixel height of a building (for picking & labels). */
export const SPRITE_H: Record<string, number> = {
  tree: 28, flowers: 10, campfire: 18, cottage: 24, well: 26, farm: 10, market: 22, windmill: 44, fountain: 20, lighthouse: 66, library: 28, observatory: 34, balloon: 80, castle: 54, monument: 50,
};

export { rgba, px, poly, box, disc };
