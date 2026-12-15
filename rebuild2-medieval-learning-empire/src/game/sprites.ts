import { THEMES, type Theme } from "./themes";
import { clamp, hash2, mix, mulberry32, rgba, shade } from "./util";
import {
  HX, HY, OUT, OUT_SOFT, P, Q, SIDE, TW, anchor, barrel, box, crate, crystal, cone, cyl, ctxState, doorL, dome, flag, frame, fL, fR, gable, line,
  merlons, onion, planks, poly, pyramid, shadow, taper, winL, winR, type Anchor, type Pt,
} from "./prims";
import { corbelRing, cornice, spire, steeple } from "./roofs";
import type { PlotKind } from "./world";

export type Sprite = { c: HTMLCanvasElement; ox: number; oy: number; w: number; h: number; anchors: Anchor[] };

const cache = new Map<string, Sprite>();
const strHash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};
const g = () => ctxState.g;
const T = () => ctxState.T;

let scratch: HTMLCanvasElement | null = null;
let sctx: CanvasRenderingContext2D | null = null;
function make(key: string, th: Theme, hw: number, up: number, down: number, fn: () => void): Sprite {
  const hit = cache.get(key);
  if (hit) return hit;
  const W = Math.ceil(hw * 2 * Q);
  const H = Math.ceil((up + down) * Q);
  if (!scratch) {
    scratch = document.createElement("canvas");
    scratch.width = 760;
    scratch.height = 1500;
    // the only canvas we ever read back from — everything else stays GPU friendly
    sctx = scratch.getContext("2d", { willReadFrequently: true })!;
  }
  const c = scratch;
  const ctx = sctx!;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.scale(Q, Q);
  ctx.translate(hw, up);
  ctxState.g = ctx;
  ctxState.T = th;
  ctxState.anc = [];
  ctxState.rnd = mulberry32(strHash(key));
  ctx.lineJoin = "round";
  fn();
  const anchors = ctxState.anc;
  // trim to content (32-bit alpha scan)
  let x0 = W, y0 = H, x1 = 0, y1 = 0;
  const CH = 64;
  for (let ys = 0; ys < H; ys += CH) {
    const rows = Math.min(CH, H - ys);
    const d = new Uint32Array(ctx.getImageData(0, ys, W, rows).data.buffer);
    for (let y = 0; y < rows; y++) {
      const base = y * W;
      let rowHit = false;
      for (let x = 0; x < W; x++) {
        if (d[base + x] >>> 24 > 6) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          rowHit = true;
        }
      }
      if (rowHit) {
        const yy = ys + y;
        if (yy < y0) y0 = yy;
        if (yy > y1) y1 = yy;
      }
    }
  }
  if (x1 < x0) {
    x0 = 0; y0 = 0; x1 = 1; y1 = 1;
  }
  x0 = Math.max(0, x0 - 1);
  y0 = Math.max(0, y0 - 1);
  x1 = Math.min(W - 1, x1 + 1);
  y1 = Math.min(H - 1, y1 + 1);
  const cw = x1 - x0 + 1;
  const ch = y1 - y0 + 1;
  const o = document.createElement("canvas");
  o.width = cw;
  o.height = ch;
  o.getContext("2d")!.drawImage(c, x0, y0, cw, ch, 0, 0, cw, ch);
  ctx.restore();
  const s: Sprite = { c: o, ox: (hw * Q - x0) / Q, oy: (up * Q - y0) / Q, w: cw / Q, h: ch / Q, anchors };
  cache.set(key, s);
  return s;
}
/** Free every sprite that does not belong to one of the given themes (keeps RAM flat after a reset). */
export function purgeSprites(keep: Set<string>) {
  for (const [k, s] of cache) {
    const id = k.split(":")[1];
    if (keep.has(id)) continue;
    s.c.width = 0;
    s.c.height = 0;
    cache.delete(k);
  }
  warmed.clear();
  warm.length = 0;
}

/* ═════════════════ TERRAIN ═════════════════ */
function sides(th: Theme) {
  const c = g();
  const e = 0.7;
  const left: Pt[] = [[-HX - e, 0], [0, HY + e], [0, HY + SIDE], [-HX - e, SIDE]];
  const right: Pt[] = [[0, HY + e], [HX + e, 0], [HX + e, SIDE], [0, HY + SIDE]];
  const gl = c.createLinearGradient(0, 0, 0, HY + SIDE);
  gl.addColorStop(0, shade(th.rock1, 0.1));
  gl.addColorStop(1, shade(th.rock2, 0));
  const gr = c.createLinearGradient(0, 0, 0, HY + SIDE);
  gr.addColorStop(0, shade(th.rock1, -0.14));
  gr.addColorStop(1, shade(th.rock2, -0.22));
  poly(left, gl, null);
  poly(right, gr, null);
  // strata
  c.lineWidth = 1;
  for (const f of [0.45, 0.72]) {
    line([-HX, SIDE * f], [0, HY + SIDE * f], "rgba(0,0,0,.10)", 1);
    line([0, HY + SIDE * f], [HX, SIDE * f], "rgba(0,0,0,.14)", 1);
  }
  // grass lip with scallops
  const lip = (x0: number, y0: number, x1: number, y1: number, col: string, ph: number) => {
    c.beginPath();
    c.moveTo(x0, y0);
    c.lineTo(x1, y1);
    const n = 8;
    for (let k = n; k >= 0; k--) {
      const t = k / n;
      const d = 5.5 + 2.4 * Math.sin(t * Math.PI * 4 + ph);
      c.lineTo(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + d);
    }
    c.closePath();
    c.fillStyle = col;
    c.fill();
  };
  lip(-HX - e, 0, 0, HY + e, shade(th.lip, 0.05), 0.6);
  lip(0, HY + e, HX + e, 0, shade(th.lip, -0.14), 2.2);
  // contour
  c.strokeStyle = "rgba(28,20,38,.35)";
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(-HX, 0);
  c.lineTo(-HX, SIDE);
  c.lineTo(0, HY + SIDE);
  c.lineTo(HX, SIDE);
  c.lineTo(HX, 0);
  c.stroke();
}
const dia = (s = 1, e = 0.7): Pt[] => [[0, -(HY + e) * s], [(HX + e) * s, 0], [0, (HY + e) * s], [-(HX + e) * s, 0]];
const rp = (rnd: () => number, m = 0.42): Pt => P((rnd() - 0.5) * 2 * m, (rnd() - 0.5) * 2 * m);

function speckles(th: Theme, rnd: () => number, n = 7) {
  const c = g();
  for (let k = 0; k < n; k++) {
    const [x, y] = rp(rnd);
    switch (th.style) {
      case "timber":
      case "pagoda":
        c.strokeStyle = th.speck;
        c.lineWidth = 1.1;
        c.beginPath();
        c.moveTo(x - 1.6, y);
        c.lineTo(x, y - 3);
        c.lineTo(x + 1.6, y);
        c.stroke();
        if (k % 3 === 0) {
          c.fillStyle = th.speck2;
          c.fillRect(x + 3, y - 1, 1.4, 1.4);
        }
        break;
      case "nordic":
        c.fillStyle = k % 2 ? th.speck : th.speck2;
        c.beginPath();
        c.ellipse(x, y, 2.6, 1.1, 0, 0, 7);
        c.fill();
        break;
      case "desert":
        c.strokeStyle = th.speck;
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(x - 4, y);
        c.quadraticCurveTo(x, y - 1.8, x + 4, y);
        c.stroke();
        break;
      case "forge":
        c.fillStyle = th.speck;
        c.fillRect(x - 1.5, y - 1, 3, 2);
        if (k % 4 === 0) {
          c.strokeStyle = th.speck2;
          c.globalAlpha = 0.8;
          c.lineWidth = 1;
          c.beginPath();
          c.moveTo(x - 3, y);
          c.lineTo(x, y + 1);
          c.lineTo(x + 3, y - 1);
          c.stroke();
          c.globalAlpha = 1;
        }
        break;
      case "arcane":
        c.fillStyle = k % 2 ? th.speck : th.speck2;
        c.beginPath();
        c.arc(x, y, 1, 0, 7);
        c.fill();
        if (k % 3 === 0) {
          c.strokeStyle = th.speck2;
          c.lineWidth = 0.8;
          c.beginPath();
          c.moveTo(x - 3, y);
          c.lineTo(x + 3, y);
          c.moveTo(x, y - 3);
          c.lineTo(x, y + 3);
          c.stroke();
        }
        break;
    }
  }
}
function topFill(th: Theme, v: number) {
  const c = g();
  const gr = c.createLinearGradient(0, -HY, 0, HY);
  const t = 0.18 + (v % 4) * 0.2;
  gr.addColorStop(0, mix(th.topB, th.topA, t * 0.7));
  gr.addColorStop(1, mix(th.topB, th.topA, 0.35 + t * 0.5));
  poly(dia(1, 0.7), gr, null);
}
function tileBase(th: Theme, kind: "g" | "plaza" | "pond", v: number, rnd: () => number) {
  const c = g();
  sides(th);
  if (kind === "plaza") {
    poly(dia(1, 0.7), mix(th.road, "#ffffff", 0.08), null);
    // cobbles
    for (let a = -0.5; a < 0.5; a += 0.25)
      for (let b = -0.5; b < 0.5; b += 0.25) {
        const o = ((Math.round(a * 4) + Math.round(b * 4)) & 1) * 0.02;
        const q: Pt[] = [P(a + 0.015, b + 0.015 + o), P(a + 0.235, b + 0.015 + o), P(a + 0.235, b + 0.235 + o), P(a + 0.015, b + 0.235 + o)];
        poly(q, mix(th.road, th.roadB, 0.25 + ((a * 7 + b * 13 + v) % 1 + 1) % 1 * 0.4), null);
      }
    c.strokeStyle = th.roadB;
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(-HX + 3, 0);
    c.lineTo(0, HY - 1.5);
    c.lineTo(HX - 3, 0);
    c.lineTo(0, -HY + 1.5);
    c.closePath();
    c.globalAlpha = 0.35;
    c.stroke();
    c.globalAlpha = 1;
    return;
  }
  topFill(th, v);
  if (kind === "pond") {
    poly(dia(0.9, 0), shade(th.lip, -0.05), null);
    const gr = c.createLinearGradient(0, -HY, 0, HY);
    gr.addColorStop(0, "#58d8e8");
    gr.addColorStop(1, "#2a9fc8");
    poly(dia(0.74, 0), gr, null);
    c.strokeStyle = "rgba(255,255,255,.55)";
    c.lineWidth = 1;
    c.beginPath();
    c.ellipse(-4, -1, 7, 2.6, 0, 0.2, 2.2);
    c.stroke();
    c.beginPath();
    c.ellipse(6, 3, 5, 1.8, 0, 3.4, 5.6);
    c.stroke();
    c.fillStyle = "#4fb85a";
    c.beginPath();
    c.ellipse(-8, 3, 3.4, 1.6, 0, 0, 7);
    c.fill();
    c.fillStyle = "#ff9fc4";
    c.beginPath();
    c.arc(-8, 2.4, 1.2, 0, 7);
    c.fill();
    return;
  }
  speckles(th, rnd);
}
export function tileSprite(th: Theme, kind: "g" | "plaza" | "pond", v: number): Sprite {
  const key = `tile:${th.id}:${kind}:${kind === "g" ? v % 4 : 0}`;
  return make(key, th, HX + 4, HY + 6, HY + SIDE + 4, () => tileBase(th, kind, v, ctxState.rnd));
}
/** mask bits: 1 = +i, 2 = +j, 4 = -i, 8 = -j */
export function roadSprite(th: Theme, mask: number): Sprite {
  return make(`road:${th.id}:${mask}`, th, HX + 4, HY + 6, HY + SIDE + 4, () => {
    tileBase(th, "g", 1, ctxState.rnd);
    const w = 0.19;
    const outer = (w + 0.05);
    const arms: [number, [number, number, number, number]][] = [
      [1, [0, 0.5, -1, 1]],
      [2, [0, 0.5, 1, 1]],
      [4, [-0.5, 0, -1, 1]],
      [8, [-0.5, 0, 1, 1]],
    ];
    const draw = (ww: number, col: string) => {
      poly([P(-ww, -ww), P(ww, -ww), P(ww, ww), P(-ww, ww)], col, null);
      if (mask & 1) poly([P(0, -ww), P(0.52, -ww), P(0.52, ww), P(0, ww)], col, null);
      if (mask & 2) poly([P(-ww, 0), P(ww, 0), P(ww, 0.52), P(-ww, 0.52)], col, null);
      if (mask & 4) poly([P(-0.52, -ww), P(0, -ww), P(0, ww), P(-0.52, ww)], col, null);
      if (mask & 8) poly([P(-ww, -0.52), P(ww, -0.52), P(ww, 0), P(-ww, 0)], col, null);
    };
    void arms;
    draw(outer, th.roadB);
    draw(w, th.road);
    const rnd = ctxState.rnd;
    g().fillStyle = th.roadB;
    for (let k = 0; k < 7; k++) {
      const [x, y] = P((rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.3);
      g().fillRect(x, y, 1.4, 1);
    }
  });
}
export function bridgeSprite(th: Theme, axis: "i" | "j"): Sprite {
  return make(`bridge:${th.id}:${axis}`, th, HX + 6, HY + 18, HY + SIDE + 8, () => {
    const col = th.bridge;
    // piles
    for (const [a, b] of [[-0.42, -0.34], [0.42, -0.34], [-0.42, 0.34], [0.42, 0.34]]) {
      const [i, j] = axis === "i" ? [a, b] : [b, a];
      box(i - 0.04, j - 0.04, i + 0.04, j + 0.04, -SIDE - 2, -2, shade(col, -0.35), { stroke: "rgba(28,20,38,.3)" });
    }
    const d = 0.5;
    // deck
    box(-d, -d, d, d, -5, 0, shade(col, -0.1), { top: col });
    const nb = 6;
    for (let k = 1; k < nb; k++) {
      const t = -d + (2 * d * k) / nb;
      if (axis === "i") line(P(t, -d, 0), P(t, d, 0), "rgba(0,0,0,.2)", 1);
      else line(P(-d, t, 0), P(d, t, 0), "rgba(0,0,0,.2)", 1);
    }
    // rails
    for (const s of [-0.42, 0.42]) {
      const A: Pt = axis === "i" ? P(-d, s, 8) : P(s, -d, 8);
      const B: Pt = axis === "i" ? P(d, s, 8) : P(s, d, 8);
      line(A, B, shade(col, 0.3), 1.6);
      for (const e of [-d + 0.05, 0, d - 0.05]) {
        const [i, j] = axis === "i" ? [e, s] : [s, e];
        line(P(i, j, 0), P(i, j, 9), shade(col, -0.2), 2);
      }
    }
  });
}

/* ═════════════════ DECOR ═════════════════ */
function blob(x: number, y: number, r: number, c1: string, c2: string) {
  const c = g();
  const gr = c.createRadialGradient(x - r * 0.35, y - r * 0.4, 1, x, y, r * 1.1);
  gr.addColorStop(0, c1);
  gr.addColorStop(1, c2);
  c.beginPath();
  c.arc(x, y, r, 0, 7);
  c.fillStyle = gr;
  c.fill();
  c.strokeStyle = "rgba(34,20,30,.4)";
  c.lineWidth = 1;
  c.stroke();
}
function trunk(h: number, w = 2.6, col = T().trunk) {
  const c = g();
  const gr = c.createLinearGradient(-w * 1.5, 0, w * 1.5, 0);
  gr.addColorStop(0, shade(col, 0.2));
  gr.addColorStop(1, shade(col, -0.3));
  poly([[-w * 1.6, 0], [-w, -h * 0.3], [-w * 0.7, -h], [w * 0.7, -h], [w, -h * 0.3], [w * 1.6, 0]], gr, "rgba(34,20,30,.55)");
  c.strokeStyle = "rgba(0,0,0,.22)";
  c.lineWidth = 0.7;
  for (const k of [0.25, 0.5, 0.75]) {
    c.beginPath();
    c.moveTo(-w * 0.2, -h * k);
    c.lineTo(w * 0.35, -h * k + 2);
    c.stroke();
  }
}
/** A proper leafy crown: merged lumpy silhouette, three tone layers, leaf dabs and a soft under-shadow. */
function canopy(cx: number, cy: number, rx: number, ry: number, leaf: string, leaf2: string, lobes = 7, hi?: string) {
  const c = g();
  const rnd = ctxState.rnd;
  const dark = shade(leaf, -0.34);
  const mid = shade(leaf, -0.04);
  const light = hi ?? shade(leaf2, 0.14);
  const L: [number, number, number, number][] = [];
  for (let k = 0; k < lobes; k++) {
    const a = (k / lobes) * Math.PI * 2 + rnd() * 0.5;
    const rr = 0.56 + rnd() * 0.1;
    L.push([cx + Math.cos(a) * rx * rr, cy + Math.sin(a) * ry * rr, Math.min(rx, ry) * (0.42 + rnd() * 0.12), a]);
  }
  L.push([cx, cy - ry * 0.05, Math.min(rx, ry) * 0.7, 0]);
  // 1) silhouette with outline
  c.lineWidth = 2.4;
  c.strokeStyle = "rgba(30,18,28,.62)";
  for (const [x, y, r] of L) {
    c.beginPath();
    c.arc(x, y, r, 0, 7);
    c.stroke();
  }
  c.fillStyle = dark;
  for (const [x, y, r] of L) {
    c.beginPath();
    c.arc(x, y, r, 0, 7);
    c.fill();
  }
  // 2) mid-tone, lit from the upper left
  c.fillStyle = mid;
  for (const [x, y, r] of L) {
    c.beginPath();
    c.arc(x - rx * 0.07, y - ry * 0.1, r * 0.8, 0, 7);
    c.fill();
  }
  // 3) light clusters on the sunny side
  c.fillStyle = leaf2;
  for (const [x, y, r, a] of L) {
    if (Math.sin(a) > 0.35 || Math.cos(a) > 0.7) continue;
    c.beginPath();
    c.arc(x - rx * 0.12, y - ry * 0.17, r * 0.52, 0, 7);
    c.fill();
  }
  c.fillStyle = light;
  for (const [x, y, r, a] of L) {
    if (Math.sin(a) > 0 || Math.cos(a) > 0.3) continue;
    c.beginPath();
    c.arc(x - rx * 0.16, y - ry * 0.22, r * 0.28, 0, 7);
    c.fill();
  }
  // 4) leaf dabs
  c.lineCap = "round";
  for (let k = 0; k < 16; k++) {
    const a = rnd() * Math.PI * 2;
    const rr = Math.sqrt(rnd()) * 0.82;
    const x = cx + Math.cos(a) * rx * rr, y = cy + Math.sin(a) * ry * rr;
    const lit = x - cx < 0 && y - cy < ry * 0.1;
    c.strokeStyle = lit ? rgbaLite(light, 0.75) : rgbaLite(dark, 0.55);
    c.lineWidth = 1.1;
    c.beginPath();
    c.arc(x, y, 1.9 + rnd() * 1.2, Math.PI * 0.15, Math.PI * 0.95);
    c.stroke();
  }
  // 5) underside shade
  const sg = c.createLinearGradient(0, cy + ry * 0.25, 0, cy + ry * 1.05);
  sg.addColorStop(0, "rgba(10,30,10,0)");
  sg.addColorStop(1, "rgba(10,30,10,.28)");
  c.save();
  c.beginPath();
  for (const [x, y, r] of L) {
    c.moveTo(x + r, y);
    c.arc(x, y, r, 0, 7);
  }
  c.clip();
  c.fillStyle = sg;
  c.fillRect(cx - rx * 1.3, cy, rx * 2.6, ry * 1.3);
  c.restore();
}
const rgbaLite = (hex: string, a: number) => rgba(hex, a);
function treeSprite(th: Theme, v: number) {
  const c = g();
  const rnd = ctxState.rnd;
  shadow(0, 0, 0.42, 0.42, 0.3);
  switch (th.style) {
    case "timber": {
      if (v === 2) return pine(th, "#2f8f4a", "#4fb860");
      if (v === 0) {
        // broad oak
        trunk(15, 2.6);
        c.strokeStyle = shade(th.trunk, -0.1);
        c.lineWidth = 2;
        c.lineCap = "round";
        c.beginPath();
        c.moveTo(0, -11);
        c.lineTo(-6, -19);
        c.moveTo(0, -12);
        c.lineTo(6, -20);
        c.stroke();
        canopy(0, -28, 17, 14, th.leaf, th.leaf2, 8);
      } else {
        // tall birch-like tree with a pale trunk
        trunk(18, 2, "#d9d2c0");
        c.fillStyle = "rgba(40,30,30,.5)";
        for (const k of [5, 10, 14]) c.fillRect(-1.4 + rnd() * 1.4, -k, 1.7, 0.9);
        canopy(0, -31, 12.5, 16, shade(th.leaf, 0.04), th.leaf2, 7, shade(th.leaf2, 0.3));
      }
      break;
    }
    case "nordic":
      return pine(th, th.leaf, th.leaf2, true, v);
    case "desert": {
      if (v === 2) {
        // cactus
        poly([[-3.5, 0], [3.5, 0], [3.5, -24], [-3.5, -24]], "#5fae55", OUT);
        c.beginPath();
        c.arc(0, -24, 3.5, Math.PI, 0);
        c.fillStyle = "#6fc064";
        c.fill();
        c.stroke();
        poly([[3.5, -10], [9, -10], [9, -19], [6.4, -19], [6.4, -13], [3.5, -13]], "#5fae55", OUT);
        poly([[-3.5, -14], [-9, -14], [-9, -21], [-6.4, -21], [-6.4, -17], [-3.5, -17]], "#5fae55", OUT);
        c.strokeStyle = "rgba(20,60,20,.35)";
        c.lineWidth = 0.8;
        for (const x of [-1.5, 1.5]) {
          c.beginPath();
          c.moveTo(x, -2);
          c.lineTo(x, -22);
          c.stroke();
        }
        break;
      }
      // palm
      c.strokeStyle = th.trunk;
      c.lineWidth = 4;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(0, 0);
      c.quadraticCurveTo(5 * (v ? -1 : 1), -14, 2 * (v ? -1 : 1), -29);
      c.stroke();
      c.strokeStyle = "rgba(0,0,0,.18)";
      c.lineWidth = 1;
      for (let k = 4; k < 28; k += 5) {
        c.beginPath();
        c.moveTo(-3, -k);
        c.lineTo(3, -k + 1);
        c.stroke();
      }
      const tx = 2 * (v ? -1 : 1);
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2;
        const dx = Math.cos(a) * 15;
        const dy = Math.sin(a) * 5.5 - 3;
        c.beginPath();
        c.moveTo(tx, -29);
        c.quadraticCurveTo(tx + dx * 0.5, -29 + dy - 6, tx + dx, -29 + dy + 5);
        c.quadraticCurveTo(tx + dx * 0.5, -29 + dy - 1, tx, -28);
        c.fillStyle = k % 2 ? th.leaf : th.leaf2;
        c.fill();
        c.strokeStyle = "rgba(28,20,38,.4)";
        c.lineWidth = 0.8;
        c.stroke();
      }
      c.fillStyle = "#8a5a2b";
      c.beginPath();
      c.arc(tx - 1.5, -27.5, 1.8, 0, 7);
      c.arc(tx + 1.8, -27, 1.8, 0, 7);
      c.fill();
      break;
    }
    case "forge": {
      if (v === 2) return lavaVent(th);
      c.strokeStyle = "#2a2024";
      c.lineCap = "round";
      c.lineWidth = 3.4;
      c.beginPath();
      c.moveTo(0, 0);
      c.quadraticCurveTo(-3, -12, 0, -22);
      c.stroke();
      c.lineWidth = 2;
      for (const [dx, dy, ex, ey] of [[0, -14, -10, -24], [0, -18, 9, -28], [-1, -21, -5, -33]]) {
        c.beginPath();
        c.moveTo(dx, dy);
        c.quadraticCurveTo((dx + ex) / 2 + 2, (dy + ey) / 2, ex, ey);
        c.stroke();
        c.fillStyle = th.leaf2;
        c.beginPath();
        c.arc(ex, ey, 1.8, 0, 7);
        c.fill();
        anchor({ t: "ember", x: ex, y: ey, s: 1 });
      }
      break;
    }
    case "pagoda": {
      if (v === 2) {
        // bamboo
        for (const [dx, h] of [[-5, 30], [0, 38], [5, 28]]) {
          c.strokeStyle = "#6bbf59";
          c.lineWidth = 3;
          c.beginPath();
          c.moveTo(dx, 0);
          c.lineTo(dx, -h);
          c.stroke();
          c.strokeStyle = "#3f8f3f";
          c.lineWidth = 1;
          for (let y = 5; y < h; y += 7) {
            c.beginPath();
            c.moveTo(dx - 1.6, -y);
            c.lineTo(dx + 1.6, -y);
            c.stroke();
          }
          c.fillStyle = "#7fd36a";
          c.beginPath();
          c.ellipse(dx + 3, -h + 2, 4, 1.4, -0.4, 0, 7);
          c.ellipse(dx - 3, -h + 6, 4, 1.4, 0.4, 0, 7);
          c.fill();
        }
        break;
      }
      c.strokeStyle = th.trunk;
      c.lineWidth = 4;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(0, 0);
      c.quadraticCurveTo(-4, -9, 0, -15);
      c.stroke();
      canopy(0, -26, 17, 13, th.leaf, th.leaf2, 8, "#ffe3ee");
      c.fillStyle = "#fff";
      for (let k = 0; k < 9; k++) c.fillRect(-14 + rnd() * 28, -14 - rnd() * 22, 1.6, 1.6);
      break;
    }
    case "arcane": {
      if (v === 1) return mushroom(th);
      if (v === 2) {
        crystal(-4, 2, 5, 0, 16, th.leaf2, false);
        crystal(4, 3, 6, 0, 26, th.leaf, true);
        crystal(0, -2, 4, 0, 12, th.speck2, false);
        break;
      }
      trunk(15, 2.4, th.trunk);
      crystal(-7, 0, 6, 12, 16, th.leaf2, false);
      crystal(7, 0, 6, 14, 18, th.leaf2, false);
      crystal(0, 0, 8, 14, 30, th.leaf, true);
      break;
    }
  }
}
function pine(_th: Theme, a: string, b: string, snowy = false, v = 0) {
  const c = g();
  const rnd = ctxState.rnd;
  trunk(9, 2.3);
  const s = v === 1 ? 0.88 : 1;
  const tiers: [number, number, number][] = [
    [-5, 30 * s, 17 * s],
    [-13, 25 * s, 16 * s],
    [-21, 20 * s, 15 * s],
    [-28, 14 * s, 14 * s],
  ];
  const lit = shade(b, 0.08);
  const shd = shade(a, -0.28);
  tiers.forEach(([y, w, h]) => {
    const pts: [number, number][] = [[-w / 2, y], [-w * 0.28, y + 2.6], [-w * 0.08, y + 0.8], [w * 0.14, y + 2.8], [w * 0.34, y + 1], [w / 2, y]];
    // body
    c.beginPath();
    c.moveTo(0, y - h);
    for (let k = 0; k < pts.length; k++) c.lineTo(pts[k][0], pts[k][1]);
    c.closePath();
    c.fillStyle = lit;
    c.fill();
    // shaded right half
    c.beginPath();
    c.moveTo(0, y - h);
    c.lineTo(w / 2, y);
    c.lineTo(w * 0.34, y + 1);
    c.lineTo(w * 0.14, y + 2.8);
    c.lineTo(-w * 0.02, y + 0.8);
    c.closePath();
    c.fillStyle = shd;
    c.fill();
    // branch strokes
    c.lineCap = "round";
    c.lineWidth = 1;
    for (let k = 1; k <= 3; k++) {
      const yy = y - h * (k / 4.2);
      const hw = (w / 2) * (1 - k / 4.2);
      c.strokeStyle = "rgba(255,255,255,.16)";
      c.beginPath();
      c.moveTo(-hw, yy + hw * 0.55);
      c.lineTo(-hw * 0.3, yy + hw * 0.1);
      c.stroke();
      c.strokeStyle = "rgba(0,20,10,.25)";
      c.beginPath();
      c.moveTo(hw * 0.2, yy + hw * 0.1 + rnd());
      c.lineTo(hw, yy + hw * 0.55);
      c.stroke();
    }
    c.beginPath();
    c.moveTo(0, y - h);
    for (let k = 0; k < pts.length; k++) c.lineTo(pts[k][0], pts[k][1]);
    c.closePath();
    c.strokeStyle = "rgba(30,18,28,.55)";
    c.lineWidth = 1.1;
    c.stroke();
    if (snowy) {
      c.beginPath();
      c.moveTo(0, y - h);
      c.lineTo(w * 0.38, y - h * 0.32);
      c.quadraticCurveTo(w * 0.28, y - h * 0.14, w * 0.16, y - h * 0.3);
      c.quadraticCurveTo(w * 0.06, y - h * 0.1, -w * 0.06, y - h * 0.3);
      c.quadraticCurveTo(-w * 0.2, y - h * 0.12, -w * 0.38, y - h * 0.32);
      c.closePath();
      c.fillStyle = "#f7fbff";
      c.fill();
      c.strokeStyle = "rgba(120,150,180,.55)";
      c.lineWidth = 0.8;
      c.stroke();
    }
  });
}
function lavaVent(th: Theme) {
  poly([[-10, 0], [10, 0], [6, -9], [-6, -9]], "#4a3a3e", OUT);
  poly([[-6, -9], [6, -9], [3, -12], [-3, -12]], "#ff7a2a", null);
  anchor({ t: "glow", x: 0, y: -11, s: 20, c: "#ff7a2a" });
  anchor({ t: "smoke", x: 0, y: -12, s: 0.8, c: "rgba(120,100,100,0.6)" });
  void th;
}
function mushroom(th: Theme) {
  const c = g();
  poly([[-3, 0], [3, 0], [2.4, -12], [-2.4, -12]], "#f3ecff", OUT);
  c.beginPath();
  c.ellipse(0, -13, 13, 9, 0, Math.PI, 0);
  c.quadraticCurveTo(0, -10, -13, -13);
  const gr = c.createRadialGradient(-4, -19, 1, 0, -14, 15);
  gr.addColorStop(0, th.leaf2);
  gr.addColorStop(1, shade(th.leaf, -0.2));
  c.fillStyle = gr;
  c.fill();
  c.strokeStyle = OUT;
  c.stroke();
  c.fillStyle = "rgba(255,255,255,.85)";
  for (const [x, y, r] of [[-5, -17, 2], [4, -19, 1.6], [7, -14, 1.3], [-1, -13, 1.2]]) {
    c.beginPath();
    c.arc(x, y, r, 0, 7);
    c.fill();
  }
  anchor({ t: "glow", x: 0, y: -14, s: 16, c: th.speck });
}
function bushSprite(th: Theme, v: number) {
  const c = g();
  shadow(0, 0, 0.3, 0.3, 0.25);
  const a = th.style === "desert" ? "#a7bb5a" : th.style === "forge" ? "#6a4a42" : th.style === "nordic" ? "#4fa085" : th.leaf2;
  const b = th.style === "desert" ? "#6e8a3c" : th.style === "forge" ? "#3a2a2a" : th.style === "nordic" ? "#2d7a5a" : th.leaf;
  canopy(0, -7, 10.5, 7, b, a, 5);
  if (th.style === "nordic") {
    c.fillStyle = "#f4faff";
    c.beginPath();
    c.ellipse(-1, -12.5, 7, 2.4, 0, 0, 7);
    c.fill();
    c.strokeStyle = "rgba(120,150,180,.5)";
    c.lineWidth = 0.7;
    c.stroke();
  }
  if (th.style === "forge") anchor({ t: "ember", x: 2, y: -10, s: 1 });
  if (v === 1 && th.style !== "forge") {
    for (const [x, y] of [[-5, -7], [3, -10], [6, -5], [-1, -4]]) {
      c.fillStyle = th.style === "pagoda" ? "#ffb8d2" : "#ee4a4a";
      c.beginPath();
      c.arc(x, y, 1.5, 0, 7);
      c.fill();
      c.fillStyle = "rgba(255,255,255,.8)";
      c.fillRect(x - 0.7, y - 0.8, 0.7, 0.7);
    }
  }
}
function rockSprite(th: Theme, v: number) {
  const c = g();
  shadow(0, 0, 0.34, 0.3, 0.25);
  const a = th.stone;
  const b = th.stone2;
  const s = [1, 0.8, 1.1][v % 3];
  const body: [number, number][] = [[-10 * s, 0], [-8 * s, -7 * s], [-3 * s, -12 * s], [4 * s, -12 * s], [9 * s, -7 * s], [11 * s, 0]];
  const gr = c.createLinearGradient(-10 * s, 0, 11 * s, 0);
  gr.addColorStop(0, shade(a, 0.12));
  gr.addColorStop(0.55, a);
  gr.addColorStop(1, shade(b, -0.1));
  poly(body, gr, OUT);
  // facets
  poly([[-3 * s, -12 * s], [4 * s, -12 * s], [9 * s, -7 * s], [1 * s, -5 * s]], shade(a, 0.22), null);
  poly([[1 * s, -5 * s], [9 * s, -7 * s], [11 * s, 0], [3 * s, 0]], shade(b, -0.12), null);
  poly([[-10 * s, 0], [-8 * s, -7 * s], [-3 * s, -12 * s], [-3 * s, -4 * s], [-5 * s, 0]], shade(a, 0.08), null);
  line([-3 * s, -4 * s], [1 * s, -5 * s], "rgba(20,12,18,.35)", 0.8);
  line([1 * s, -5 * s], [3 * s, 0], "rgba(20,12,18,.35)", 0.8);
  // moss
  c.fillStyle = "rgba(90,160,70,.55)";
  c.beginPath();
  c.ellipse(-5 * s, -2 * s, 4 * s, 1.5 * s, 0.2, 0, 7);
  c.fill();
  if (th.style === "forge") {
    line([-3, -3], [2, -7], th.speck2, 1.2);
    anchor({ t: "glow", x: 0, y: -5, s: 10, c: "#ff7a2a" });
  }
  if (th.style === "nordic") poly([[-6 * s, -9 * s], [-3 * s, -12 * s], [4 * s, -12 * s], [7 * s, -9 * s], [0, -8 * s]], "#f4faff", "rgba(120,150,180,.4)");
  if (v === 1) {
    poly([[11, 0], [13, -4], [16, 0]], shade(b, 0.1), OUT);
  }
}
function flowerSprite(th: Theme, v: number) {
  const c = g();
  const cols: Record<string, string[]> = {
    timber: ["#ff6a6a", "#ffd25e", "#ffffff"],
    nordic: ["#8fd4ff", "#ffffff", "#c7b6ff"],
    desert: ["#ff9a4a", "#ffd25e", "#ff6a8a"],
    forge: ["#ff7a2a", "#ffb347", "#ff7a2a"],
    pagoda: ["#ffb8d2", "#ffffff", "#ff7eb0"],
    arcane: ["#5ff0d0", "#c07bff", "#ffe27a"],
  };
  const cs = cols[th.style];
  const rnd = mulberry32(v * 31 + 7);
  for (let k = 0; k < 7; k++) {
    const [x, y] = P((rnd() - 0.5) * 0.7, (rnd() - 0.5) * 0.7);
    c.strokeStyle = th.style === "forge" ? "#3a2a2a" : "#3c9a45";
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x, y - 4);
    c.stroke();
    c.fillStyle = cs[(k + v) % 3];
    c.beginPath();
    c.arc(x, y - 4.5, 1.9, 0, 7);
    c.fill();
    c.fillStyle = "rgba(255,255,220,.9)";
    c.fillRect(x - 0.5, y - 5, 1, 1);
    if (th.style === "arcane") anchor({ t: "glow", x, y: y - 4, s: 6, c: cs[(k + v) % 3] });
  }
}
function specSprite(th: Theme, v: number) {
  const c = g();
  shadow(0, 0, 0.32, 0.32, 0.25);
  if (v === 0) {
    // pile / bale
    if (th.style === "forge" || th.style === "arcane") {
      crystal(-4, 1, 4, 0, 13, th.style === "forge" ? "#ff8a3a" : th.leaf2, true);
      crystal(3, 2, 5, 0, 19, th.style === "forge" ? "#ffb347" : th.speck, false);
    } else if (th.style === "nordic") {
      // snowman
      blob(0, -5, 7, "#ffffff", "#d3e6f5");
      blob(0, -14, 5, "#ffffff", "#d3e6f5");
      c.fillStyle = "#222";
      c.fillRect(-2, -15, 1.2, 1.2);
      c.fillRect(1, -15, 1.2, 1.2);
      c.fillStyle = "#ff8a3a";
      c.fillRect(0, -13, 4, 1.4);
      poly([[-4, -18], [4, -18], [3, -24], [-3, -24]], "#3a4a6a", OUT);
    } else {
      cyl(0, 0, 0.17, 0, 11, th.style === "desert" ? "#e0b857" : "#e8c35a", { bands: true, top: "#f4d878" });
    }
  } else if (v === 1) {
    // stone pillar / lantern
    box(-0.1, -0.1, 0.1, 0.1, 0, 4, th.stone2);
    box(-0.06, -0.06, 0.06, 0.06, 4, 17, th.stone);
    box(-0.12, -0.12, 0.12, 0.12, 17, 24, th.stone2);
    poly([...fL(0.12, -0.12, 0.12, 24, 28)], th.stone, OUT);
    const [x, y] = P(0, 0.06, 21);
    c.fillStyle = th.style === "forge" ? "#ff9a3a" : "#ffe49a";
    c.fillRect(x - 2, y - 2.5, 4, 5);
    anchor({ t: "glow", x, y, s: 14, c: "#ffd27a" });
  } else {
    // flag-post sign / well
    cyl(0, 0, 0.2, 0, 8, th.stone);
    poly([...fL(0.2, -0.2, 0.2, 8, 8)], "#000", null);
    c.beginPath();
    c.ellipse(0, P(0, 0, 8)[1], 7.5, 3.4, 0, 0, 7);
    c.fillStyle = "#3fa9d6";
    c.fill();
    line(P(-0.18, 0, 8), P(-0.18, 0, 22), th.trunk, 2);
    line(P(0.18, 0, 8), P(0.18, 0, 22), th.trunk, 2);
    poly([P(-0.24, 0, 22), P(0.24, 0, 22), P(0, 0, 29)], th.roof, OUT);
  }
}
export function decorSprite(th: Theme, kind: string, v: number): Sprite {
  const key = `decor:${th.id}:${kind}:${v}`;
  return make(key, th, 32, 70, 24, () => {
    if (kind === "tree") treeSprite(th, v);
    else if (kind === "bush") bushSprite(th, v);
    else if (kind === "rock") rockSprite(th, v);
    else if (kind === "flower") flowerSprite(th, v);
    else specSprite(th, v);
  });
}

/* ═════════════════ BUILDING BLOCKS ═════════════════ */
function wallStyle(i0: number, j0: number, i1: number, j1: number, z0: number, z1: number) {
  const th = T();
  switch (th.style) {
    case "timber":
      frame(i0, j0, i1, j1, z0, z1);
      break;
    case "nordic":
      planks(i0, j0, i1, j1, z0, z1);
      break;
    case "forge":
      for (let z = z0 + 6; z < z1 - 1; z += 6) {
        line(P(i0, j1, z), P(i1, j1, z), "rgba(0,0,0,.14)", 0.8);
        line(P(i1, j0, z), P(i1, j1, z), "rgba(0,0,0,.18)", 0.8);
      }
      break;
    case "pagoda":
      for (const a of [i0 + 0.02, i1 - 0.02]) line(P(a, j1, z0), P(a, j1, z1), th.timber, 1.8);
      for (const b of [j0 + 0.02, j1 - 0.02]) line(P(i1, b, z0), P(i1, b, z1), th.timber, 1.8);
      line(P(i0, j1, z1 - 2), P(i1, j1, z1 - 2), th.timber, 1.8);
      break;
    case "desert":
      line(P(i0, j1, z1 - 3), P(i1, j1, z1 - 3), th.trim, 1.6);
      line(P(i1, j0, z1 - 3), P(i1, j1, z1 - 3), shade(th.trim, -0.2), 1.6);
      break;
    case "arcane":
      line(P(i0, j1, z1 - 3), P(i1, j1, z1 - 3), th.trim, 1.2);
      line(P(i1, j0, z1 - 3), P(i1, j1, z1 - 3), shade(th.trim, -0.2), 1.2);
      break;
  }
}
function roofOn(i0: number, j0: number, i1: number, j1: number, z: number, rh: number, axis: "i" | "j" = "j", col?: string, wall?: string) {
  const th = T();
  const w = i1 - i0;
  const d = j1 - j0;
  const ci = (i0 + i1) / 2;
  const cj = (j0 + j1) / 2;
  const roofC = col ?? th.roof;
  switch (th.style) {
    case "desert": {
      box(i0 - 0.03, j0 - 0.03, i1 + 0.03, j1 + 0.03, z, z + 3, th.trim, { top: shade(th.wall, 0.1) });
      const r = Math.min(w, d) * 0.34;
      dome(ci, cj, r, z + 3, r * HX * 1.15, roofC);
      const [x, y] = P(ci, cj, z + 3);
      line([x, y - r * HX * 1.15], [x, y - r * HX * 1.15 - 6], "#e8b94a", 1.4);
      break;
    }
    case "pagoda":
      if (Math.abs(w - d) < 0.28) pyramid(i0, j0, i1, j1, z, rh * 1.1, roofC, 0.12, 4, th.trim);
      else gable(i0, j0, i1, j1, z, rh * 0.9, roofC, axis, wall, 0.12);
      break;
    case "arcane":
      if (Math.abs(w - d) < 0.28) {
        steeple(i0, j0, i1, j1, z, rh * 1.55, roofC, { over: 0.06, k: 1.9, kick: 0.16, trim: th.trim, finial: true, fin: "#ffe49a" });
        const [x, y] = P(ci, cj, z + rh * 1.55);
        anchor({ t: "glow", x, y, s: 10, c: th.roof2 });
      } else gable(i0, j0, i1, j1, z, rh * 1.15, roofC, axis, wall);
      break;
    default:
      gable(i0, j0, i1, j1, z, rh, roofC, axis, wall);
  }
}
function cottage(ci: number, cj: number, w: number, d: number, h: number, axis: "i" | "j" = "j", o: { rh?: number; wall?: string; roof?: string; chimney?: boolean; door?: boolean; glow?: boolean } = {}) {
  const th = T();
  const i0 = ci - w / 2, i1 = ci + w / 2, j0 = cj - d / 2, j1 = cj + d / 2;
  const wall = o.wall ?? th.wall;
  box(i0, j0, i1, j1, 0, h, wall, {});
  wallStyle(i0, j0, i1, j1, 0, h);
  if (o.door !== false && w > 0.3) doorL(j1, i0 + w * 0.5, 0, 0.13, Math.min(13, h - 3));
  if (w > 0.45) {
    winL(j1, i0 + w * 0.17, h * 0.5, 0.09, 7, undefined, !!o.glow);
    winL(j1, i0 + w * 0.83, h * 0.5, 0.09, 7, undefined, !!o.glow);
  }
  if (d > 0.4) winR(i1, cj, h * 0.5, 0.1, 7, undefined, !!o.glow);
  const rh = o.rh ?? Math.max(10, Math.min(w, d) * 38 + 4);
  roofOn(i0, j0, i1, j1, h, rh, axis, o.roof, wall);
  if (o.chimney) {
    const ix = axis === "j" ? i0 + w * 0.22 : ci + w * 0.25;
    const jx = axis === "j" ? cj : j0 + d * 0.28;
    const rz = axis === "j" ? h + rh * 0.55 : h + rh * 0.45;
    box(ix - 0.05, jx - 0.05, ix + 0.05, jx + 0.05, rz, h + rh + 8, th.stone2, { brick: true });
    box(ix - 0.075, jx - 0.075, ix + 0.075, jx + 0.075, h + rh + 8, h + rh + 10.5, shade(th.stone, 0.1));
    const [x, y] = P(ix, jx, h + rh + 10.5);
    anchor({ t: "smoke", x, y, s: 1 });
  }
}
function stall(ci: number, cj: number, c1: string, c2: string) {
  const th = T();
  const w = 0.3, d = 0.22;
  box(ci - w, cj - d, ci + w, cj + d, 0, 7, th.timber, { stroke: "rgba(28,20,38,.3)" });
  box(ci - w + 0.02, cj - d + 0.02, ci + w - 0.02, cj + d - 0.02, 7, 8, shade(th.wall, 0.05), { stroke: null });
  for (const [a, b] of [[-w, -d], [w, -d], [w, d], [-w, d]]) line(P(ci + a, cj + b, 0), P(ci + a, cj + b, 22), "#6a4a2c", 1.6);
  // awning (slopes towards +j)
  const n = 5;
  for (let k = 0; k < n; k++) {
    const a0 = ci - w - 0.04 + ((w * 2 + 0.08) * k) / n;
    const a1 = ci - w - 0.04 + ((w * 2 + 0.08) * (k + 1)) / n;
    poly([P(a0, cj - d, 23), P(a1, cj - d, 23), P(a1, cj + d + 0.08, 16), P(a0, cj + d + 0.08, 16)], k % 2 ? c2 : c1, "rgba(28,20,38,.3)");
  }
  // scalloped fringe
  for (let k = 0; k < n; k++) {
    const am = ci - w - 0.04 + ((w * 2 + 0.08) * (k + 0.5)) / n;
    const [fx, fy] = P(am, cj + d + 0.08, 16);
    g().beginPath();
    g().arc(fx, fy + 0.6, 2.9, 0, Math.PI);
    g().fillStyle = k % 2 ? c2 : c1;
    g().fill();
    g().strokeStyle = "rgba(28,20,38,.4)";
    g().lineWidth = 0.8;
    g().stroke();
  }
  // goods
  const cols = [th.crop1, th.banner, th.crop2];
  for (let k = 0; k < 3; k++) {
    const [x, y] = P(ci - w * 0.6 + k * w * 0.6, cj + 0.02, 8);
    g().beginPath();
    g().arc(x, y - 1.5, 2.2, 0, 7);
    g().fillStyle = cols[k];
    g().fill();
  }
}
function fountain(ci: number, cj: number, r: number) {
  const th = T();
  cyl(ci, cj, r, 0, 6, th.stone, { top: "#49b6dd" });
  const [x, y] = P(ci, cj, 6);
  g().strokeStyle = "rgba(255,255,255,.7)";
  g().lineWidth = 1;
  g().beginPath();
  g().ellipse(x, y, r * HX * 1.0, r * HY * 1.0, 0, 0, 7);
  g().stroke();
  cyl(ci, cj, 0.045, 6, 17, th.stone2);
  cyl(ci, cj, r * 0.5, 15, 18, th.stone, { top: "#7fd6f0" });
  anchor({ t: "glow", x, y: y - 14, s: 10, c: "#9fe8ff" });
}
function field(i0: number, j0: number, i1: number, j1: number, c1: string, c2: string, rows = 5) {
  const th = T();
  const g2 = g();
  const rnd = ctxState.rnd;
  poly([P(i0, j0, 0.4), P(i1, j0, 0.4), P(i1, j1, 0.4), P(i0, j1, 0.4)], th.soil, OUT_SOFT);
  // furrow lines in the soil
  const rw = (i1 - i0) / rows;
  for (let k = 0; k <= rows; k++) line(P(i0 + rw * k, j0 + 0.02, 0.6), P(i0 + rw * k, j1 - 0.02, 0.6), "rgba(40,20,8,.35)", 1);
  for (let k = 0; k < rows; k++) {
    const a = i0 + rw * (k + 0.14);
    const b = i0 + rw * (k + 0.86);
    const col = k % 2 ? mix(c1, c2, 0.2) : c1;
    const ja = j0 + 0.05, jb = j1 - 0.05;
    // the crop row as a low hedge
    box(a, ja, b, jb, 0.4, 5.2, shade(col, -0.12), { top: shade(col, 0.16), stroke: "rgba(70,44,10,.5)" });
    // straw strands on the visible side
    const n = Math.max(4, Math.round((jb - ja) / 0.07));
    g2.lineCap = "round";
    for (let m = 0; m <= n; m++) {
      const j = ja + ((jb - ja) * m) / n;
      line(P(b, j, 0.9), P(b, j, 1.5 + 3.4 * (0.6 + rnd() * 0.4)), m % 2 ? shade(col, -0.3) : shade(col, 0.12), 0.7);
    }
    // ears of wheat
    const ears = Math.max(5, Math.round((jb - ja) / 0.065));
    for (let m = 0; m < ears; m++) {
      const j = ja + ((jb - ja) * (m + rnd() * 0.7)) / ears;
      const i = a + (b - a) * (0.25 + rnd() * 0.5);
      const [x, y] = P(i, j, 5.1);
      const tilt = (rnd() - 0.5) * 0.7;
      g2.strokeStyle = shade(col, -0.3);
      g2.lineWidth = 0.7;
      g2.beginPath();
      g2.moveTo(x, y + 1.6);
      g2.lineTo(x + tilt * 3, y - 1.4);
      g2.stroke();
      g2.fillStyle = shade(col, 0.32 + rnd() * 0.12);
      g2.strokeStyle = "rgba(110,70,10,.55)";
      g2.lineWidth = 0.5;
      g2.beginPath();
      g2.ellipse(x + tilt * 3.4, y - 2.8, 0.95, 2.1, tilt, 0, 7);
      g2.fill();
      g2.stroke();
    }
  }
}
function fence(i0: number, j0: number, i1: number, j1: number) {
  const th = T();
  const n = Math.max(2, Math.round(Math.hypot(i1 - i0, j1 - j0) / 0.22));
  const A = P(i0, j0, 7);
  const B = P(i1, j1, 7);
  line(A, B, shade(th.trunk, 0.15), 1.3);
  for (let k = 0; k <= n; k++) {
    const i = i0 + ((i1 - i0) * k) / n;
    const j = j0 + ((j1 - j0) * k) / n;
    line(P(i, j, 0), P(i, j, 9), th.trunk, 1.8);
  }
}
function tower(ci: number, cj: number, r: number, z0: number, h: number, o: { capH?: number; capCol?: string; crown?: boolean; glow?: boolean; flagH?: number } = {}) {
  const th = T();
  const body = th.style === "arcane" ? th.wall2 : th.stone;
  if (th.turret === "pagoda") {
    const tiers = Math.max(2, Math.round(h / 20));
    pagoda(ci, cj, tiers, r * 1.25, z0, h);
    return z0 + h;
  }
  if (th.sq) box(ci - r, cj - r, ci + r, cj + r, z0, z0 + h, body, { brick: true });
  else cyl(ci, cj, r, z0, z0 + h, body, { bands: true });
  // slits
  for (const f of [0.35, 0.7]) {
    if (h * f < 12) continue;
    if (th.sq) {
      poly(fL(cj + r, ci - 0.02, ci + 0.02, z0 + h * f, z0 + h * f + 7), "#2a2230", null);
      poly(fR(ci + r, cj - 0.02, cj + 0.02, z0 + h * f, z0 + h * f + 7), "#2a2230", null);
    } else {
      const [x, y] = P(ci - r * 0.2, cj + r * 0.7, z0 + h * f);
      g().fillStyle = "#2a2230";
      g().fillRect(x - 1, y, 2, 7);
    }
  }
  if (o.glow) {
    const [x, y] = P(ci - r * 0.1, cj + r * 0.75, z0 + h * 0.55);
    anchor({ t: "glow", x, y, s: 14, c: th.glass });
    g().fillStyle = th.glass;
    g().fillRect(x - 1.5, y - 1, 3, 6);
  }
  const top = z0 + h;
  if (o.crown) {
    // battlement ring
    if (th.sq) {
      const m = 0.045;
      for (const [a, b, c2, d2] of [[ci - r, cj - r, ci + r, cj - r + m * 2], [ci - r, cj - r, ci - r + m * 2, cj + r], [ci - r, cj + r - m * 2, ci + r, cj + r], [ci + r - m * 2, cj - r, ci + r, cj + r]]) merlons(a, b, c2, d2, top, th.stone2, 5);
    } else {
      const [cx, cy] = P(ci, cj, top);
      const rx = r * HX * 1.4142;
      const ry = r * HY * 1.4142;
      const c = g();
      c.save();
      c.setLineDash([4.2, 3.2]);
      c.lineWidth = 5;
      c.strokeStyle = shade(th.stone, -0.1);
      c.beginPath();
      c.ellipse(cx, cy - 2.5, rx - 1.5, ry - 0.7, 0, 0.1, Math.PI - 0.1);
      c.stroke();
      c.restore();
    }
  }
  const ch0 = o.capH ?? h * 0.55 + 6;
  const cc = o.capCol ?? th.roof;
  if (o.crown) return top;
  let ch = ch0;
  let tip = top;
  switch (th.turret) {
    case "dome":
      onion(ci, cj, r * 1.3, top, ch * 0.95, cc);
      tip = top + ch * 0.95;
      ch = ch * (th.turret === "dome" ? 0.95 : 1);
      break;
    case "crystal": {
      box(ci - r * 1.15, cj - r * 1.15, ci + r * 1.15, cj + r * 1.15, top, top + 3, th.trim, { stroke: "rgba(28,20,38,.3)" });
      crystal(ci, cj, r * HX * 1.0, top + 3, ch * 1.35, cc, true);
      tip = top + ch;
      break;
    }
    default: {
      const big = h >= 44 && r >= 0.15;
      const hh = ch * (big ? 0.86 : 0.8);
      const dorm = hh >= 40 ? 2 : hh >= 30 ? 1 : 0;
      if (th.sq) {
        cornice(ci, cj, r, top, th.stone2);
        steeple(ci - r * 1.06, cj - r * 1.06, ci + r * 1.06, cj + r * 1.06, top + 2, hh, cc, {
          over: 0.06, dormers: th.style === "forge" ? 0 : dorm, spikes: th.style === "forge", finial: !o.flagH,
          fin: th.style === "forge" ? "#4a4450" : undefined, k: th.style === "forge" ? 1.35 : 1.55,
        });
        tip = top + 2 + hh;
      } else {
        const gal = h >= 38 && r >= 0.14;
        if (gal) corbelRing(ci, cj, r, top, th.stone2);
        const base = top + (gal ? 2 : 0);
        spire(ci, cj, r * 1.12, base, hh, cc, { trim: th.trim, dormers: dorm, finial: !o.flagH });
        tip = base + hh;
      }
      ch = tip - top;
    }
  }
  if (o.flagH) flag(ci, cj, tip - 1, o.flagH);
  return top + ch;
}
function pagoda(ci: number, cj: number, tiers: number, half: number, z0: number, total: number) {
  const th = T();
  let z = z0;
  const per = total / tiers;
  for (let k = 0; k < tiers; k++) {
    const hf = half * (1 - 0.15 * k);
    const wallH = per * 0.46;
    const rh = per * 0.5;
    box(ci - hf * 0.62, cj - hf * 0.62, ci + hf * 0.62, cj + hf * 0.62, z, z + wallH, th.wall);
    for (const a of [-0.62, 0.62]) line(P(ci + hf * a, cj + hf * 0.62, z), P(ci + hf * a, cj + hf * 0.62, z + wallH), th.timber, 1.6);
    winL(cj + hf * 0.62, ci, z + wallH * 0.3, 0.08, wallH * 0.45, undefined, k === 0);
    pyramid(ci - hf, cj - hf, ci + hf, cj + hf, z + wallH, rh, th.roof, 0.12, 4.5, th.trim);
    z += wallH + rh * 0.35;
  }
  const [x, y] = P(ci, cj, z + 2);
  line([x, y + 4], [x, y - 14], "#e8b94a", 1.6);
  g().fillStyle = "#ffd96b";
  for (const dy of [-6, -10, -13]) {
    g().beginPath();
    g().ellipse(x, y + dy, 3 - (dy / -13) * 1.2, 1.1, 0, 0, 7);
    g().fill();
  }
}
function banner(i1: number, b: number, z: number, h = 22) {
  const th = T();
  const w = 0.07;
  poly([P(i1 + 0.005, b - w, z), P(i1 + 0.005, b + w, z), P(i1 + 0.005, b + w, z - h), P(i1 + 0.005, b, z - h + 5), P(i1 + 0.005, b - w, z - h)], th.banner, "rgba(28,20,38,.4)");
  line(P(i1 + 0.005, b - w, z), P(i1 + 0.005, b + w, z), th.banner2, 2);
}
function hayStack(ci: number, cj: number) {
  const g2 = g();
  cone(ci, cj, 0.15, 0, 13, "#e6bd4e", undefined, false);
  const [cx, cy] = P(ci, cj, 0);
  g2.lineCap = "round";
  for (let k = 0; k < 9; k++) {
    const t = (k + 0.5) / 9;
    const x = cx + (t - 0.5) * 12;
    g2.strokeStyle = k % 2 ? "rgba(120,80,10,.35)" : "rgba(255,240,170,.5)";
    g2.lineWidth = 0.8;
    g2.beginPath();
    g2.moveTo(x, cy + 3.2 * Math.sin(t * Math.PI));
    g2.lineTo(cx + (t - 0.5) * 2.4, cy - 11);
    g2.stroke();
  }
  // twine + tuft
  g2.strokeStyle = "#8a5a2b";
  g2.lineWidth = 1;
  g2.beginPath();
  g2.ellipse(cx, cy - 5.5, 4.6, 1.5, 0, 0.1, Math.PI - 0.1);
  g2.stroke();
  line([cx, cy - 13], [cx - 1.5, cy - 16], "#e6bd4e", 1.4);
  line([cx, cy - 13], [cx + 1.5, cy - 16], "#f3d56e", 1.4);
}
function scene() {
  const items: { k: number; f: () => void }[] = [];
  return {
    add: (k: number, f: () => void) => items.push({ k, f }),
    run: () => items.sort((a, b) => a.k - b.k).forEach((o) => o.f()),
  };
}
const sceneKey = (ci: number, cj: number) => ci + cj;

/* ═════════════════ THE KEEP ═════════════════ */
function keepBuilding(t: number) {
  const th = T();
  shadow(0, 0, 1.75, 1.75, 0.3);
  if (t === 1) {
    cottage(0, 0, 0.95, 0.72, 17, "j", { rh: 17, chimney: true, glow: true });
    flag(0.1, -0.2, 20, 22, undefined, undefined, 1);
    barrel(0.62, 0.52);
    barrel(0.76, 0.4);
    crate(-0.62, 0.55);
    crate(-0.78, 0.45, 0.08);
    return;
  }
  const W = [0, 0, 1.12, 1.18, 1.22, 1.28][t - 1];
  const K = [0, 0.34, 0.36, 0.4, 0.44, 0.5][t - 1];
  const H = [0, 50, 60, 76, 98, 124][t - 1];
  const WH = [0, 0, 15, 17, 20, 23][t - 1];
  const TR = [0, 0, 0.17, 0.2, 0.24, 0.28][t - 1];
  const TH2 = [0, 0, 34, 44, 54, 66][t - 1];
  const sc = scene();
  const wallCol = th.stone;
  if (W) {
    const e = 0.065;
    sc.add(-W - 0.5, () => {
      box(-W, -W - e, W, -W + e, 0, WH, wallCol, { brick: true });
      merlons(-W, -W - e, W, -W + e, WH, th.stone2);
    });
    sc.add(-W - 0.4, () => {
      box(-W - e, -W, -W + e, W, 0, WH, shade(wallCol, 0.04), { brick: true });
      merlons(-W - e, -W, -W + e, W, WH, th.stone2);
    });
    sc.add(W - 0.2, () => {
      box(W - e, -W, W + e, W, 0, WH * 0.8, wallCol, { brick: true });
    });
    // gate wall, front-left, with an opening
    sc.add(W + 0.1, () => {
      const gap = t >= 4 ? 0.34 : 0.28;
      box(-W, W - e, -gap, W + e, 0, WH * 0.8, wallCol, { brick: true });
      box(gap, W - e, W, W + e, 0, WH * 0.8, wallCol, { brick: true });
      poly(fL(W, -gap, gap, 0, WH * 0.55), "#2a2230", null);
      // portcullis grille + torches
      for (let a = -gap + 0.07; a < gap - 0.02; a += 0.1) line(P(a, W, 0), P(a, W, WH * 0.5), "#6b5a46", 1.2);
      for (const z of [WH * 0.14, WH * 0.3, WH * 0.46]) line(P(-gap, W, z), P(gap, W, z), "#6b5a46", 1);
      for (const s of [-gap - 0.06, gap + 0.06]) {
        const [tx, ty] = P(s, W + e, WH * 0.42);
        g().fillStyle = "#ffb347";
        g().beginPath();
        g().arc(tx, ty, 1.6, 0, 7);
        g().fill();
        anchor({ t: "glow", x: tx, y: ty, s: 11, c: "#ffb347" });
      }
      box(-gap - 0.03, W - e - 0.01, gap + 0.03, W + e + 0.01, WH * 0.55, WH * 0.8, th.stone2);
    });
    // corner towers
    const corners: [number, number][] = [[-W, -W], [W, -W], [-W, W], [W, W]];
    corners.forEach(([a, b]) => sc.add(sceneKey(a, b), () => {
      tower(a, b, TR, 0, TH2, { capH: TR * 110 + 10, glow: t >= 4, flagH: t >= 5 && a > 0 && b < 0 ? 12 : 0 });
    }));
    if (t >= 4) {
      sc.add(W + 0.3, () => {
        tower(-gapX(t), W + 0.02, 0.13, 0, WH + 18, { capH: 16, capCol: th.roof2 });
        tower(gapX(t), W + 0.02, 0.13, 0, WH + 18, { capH: 16, capCol: th.roof2 });
      });
    }
    if (t >= 6) {
      sc.add(-W - 0.2, () => tower(0, -W, 0.2, 0, TH2 * 0.85, { capH: 30, capCol: th.roof2, glow: true }));
      sc.add(-W - 0.2 + 0.01, () => tower(-W, 0, 0.2, 0, TH2 * 0.85, { capH: 30, capCol: th.roof2, glow: true }));
      sc.add(W - 0.1, () => tower(W, 0, 0.2, 0, TH2 * 0.85, { capH: 30, capCol: th.roof2, glow: true }));
    }
  }
  // the main keep
  sc.add(0, () => {
    const kc = th.stone;
    box(-K, -K, K, K, 0, H, kc, { brick: true });
    box(-K - 0.025, -K - 0.025, K + 0.025, K + 0.025, 0, 5, th.stone2, { stroke: "rgba(28,20,38,.3)" });
    // window rows
    const rows = t >= 5 ? [0.3, 0.52, 0.74] : [0.4, 0.68];
    for (const f of rows) {
      for (const a of [-K * 0.5, K * 0.5]) winL(K, a, H * f, 0.1, 10, undefined, true);
      winR(K, 0, H * f, 0.1, 10, undefined, true);
    }
    doorL(K, 0, 0, 0.2, 16, th.timber);
    if (t >= 3) {
      // corner buttresses + a stone string course
      for (const [a, b] of [[-K, K], [K, K], [K, -K]]) box(a - 0.035, b - 0.035, a + 0.035, b + 0.035, 0, H * 0.88, shade(kc, -0.06), { stroke: "rgba(28,20,38,.35)" });
      box(-K - 0.02, -K - 0.02, K + 0.02, K + 0.02, H * 0.66, H * 0.66 + 3, th.stone2, { stroke: "rgba(28,20,38,.3)" });
    }
    if (t >= 3) banner(K, K * 0.5, H * 0.9, 24);
    if (t >= 4) banner(K, -K * 0.5, H * 0.9, 24);
    // bands
    line(P(-K, K, H * 0.5), P(K, K, H * 0.5), "rgba(255,255,255,.16)", 1.2);
    if (t <= 2) {
      roofOn(-K, -K, K, K, H, 22, "j", undefined, kc);
      if (th.style !== "desert") flag(0, 0, H + 20, 24);
    } else if (t === 3) {
      roofOn(-K, -K, K, K, H, 30, "j", undefined, kc);
      flag(0, 0, H + 28, 26);
    } else {
      // crown + central tower
      if (th.sq) {
        for (const [a, b, c2, d2] of [[-K, -K, K, -K + 0.09], [-K, -K, -K + 0.09, K], [-K, K - 0.09, K, K], [K - 0.09, -K, K, K]]) merlons(a, b, c2, d2, H, th.stone2, 6);
      } else {
        // crown ring for round-style: a ring of small merlons just above the top face
        for (const [a, b, c2, d2] of [[-K, -K, K, -K + 0.09], [-K, -K, -K + 0.09, K], [-K, K - 0.09, K, K], [K - 0.09, -K, K, K]]) merlons(a, b, c2, d2, H, th.stone2, 6);
      }
      const cr = K * 0.56;
      const top = tower(0, 0, cr, H, t >= 6 ? 62 : t >= 5 ? 46 : 34, { capH: t >= 6 ? 62 : 46, capCol: t >= 6 ? th.roof2 : th.roof, glow: true });
      flag(0, 0, top - 2, t >= 6 ? 30 : 22);
      if (t >= 5) {
        for (const [a, b] of [[-K, -K], [K, -K], [-K, K], [K, K]]) tower(a, b, 0.1, H - 6, 24, { capH: 20, capCol: t >= 6 ? th.roof2 : th.roof });
      }
    }
  });
  sc.run();
  if (!W) return;
}
const gapX = (t: number) => (t >= 4 ? 0.34 + 0.12 : 0.4);

/* ═════════════════ OTHER LANDMARKS ═════════════════ */
function houseBuilding(t: number) {
  const th = T();
  shadow(0, 0, 0.7, 0.7);
  if (t === 1) {
    cottage(0, 0.02, 0.62, 0.5, 15, "j", { chimney: true, glow: true });
    crate(0.36, 0.38, 0.07);
    return;
  }
  const sc = scene();
  sc.add(-0.3, () => cottage(-0.18, -0.2, 0.5, 0.44, t >= 3 ? 20 : 15, "i", { chimney: true, wall: th.wall2, glow: true }));
  sc.add(0.2, () => cottage(0.2, 0.2, 0.52, 0.42, 16, "j", { glow: true }));
  if (t >= 3) {
    sc.add(0.0, () => {
      cottage(0.32, -0.3, 0.34, 0.34, 28, "j", { rh: 18, door: false, glow: true });
      flag(0.32, -0.3, 40, 18);
    });
    sc.add(0.6, () => {
      barrel(-0.4, 0.4);
      barrel(-0.28, 0.46);
    });
  } else sc.add(0.5, () => crate(-0.4, 0.4, 0.07));
  sc.run();
}
function farmBuilding(t: number) {
  const th = T();
  shadow(0, 0, 1.2, 1.2, 0.22);
  const sc = scene();
  if (t === 1) {
    sc.add(-1, () => {
      field(-0.9, -0.9, -0.05, -0.1, th.crop1, th.crop2);
      field(0.05, -0.9, 0.9, -0.1, th.crop2, th.crop1);
    });
    sc.add(0.5, () => cottage(0.45, 0.55, 0.5, 0.4, 11, "j", { rh: 10, wall: th.wall2 }));
    sc.add(0.2, () => hayStack(-0.5, 0.45));
  } else if (t === 2) {
    sc.add(-1, () => {
      field(-0.9, -0.1, 0.0, 0.9, th.crop1, th.crop2);
      field(0.1, 0.25, 0.9, 0.9, th.crop2, th.crop1);
    });
    sc.add(-0.4, () => cottage(0.4, -0.5, 0.9, 0.55, 20, "i", { rh: 17, wall: th.timber === "#7a4a2a" ? "#b9553b" : th.wall2, chimney: false }));
    sc.add(0, () => {
      hayStack(-0.55, -0.55);
      hayStack(-0.8, -0.3);
    });
    sc.add(0.8, () => fence(-0.9, 0.95, 0.9, 0.95));
  } else {
    sc.add(-1, () => {
      field(-0.95, 0.0, -0.05, 0.9, th.crop1, th.crop2);
      field(0.05, 0.45, 0.95, 0.95, th.crop2, th.crop1);
    });
    sc.add(-0.2, () => {
      taper(0.4, -0.45, 0.3, 0.19, 0, 48, th.wall2);
      const top = 48;
      box(0.4 - 0.3, -0.45 - 0.3, 0.4 + 0.3, -0.45 + 0.3, top - 1, top + 1.5, th.timber, { stroke: "rgba(28,20,38,.3)" });
      spire(0.4, -0.45, 0.3, top + 1, 17, th.roof, { k: 1.25, kick: 0.12, finial: false });
      doorL(-0.45 + 0.28, 0.4, 0, 0.12, 11);
      const [x, y] = P(0.34, -0.45 + 0.2, top - 6);
      anchor({ t: "blades", x, y, s: 30 });
    });
    sc.add(-0.9, () => cottage(-0.55, -0.55, 0.6, 0.45, 15, "i", { rh: 13, wall: th.wall2 }));
    sc.add(0.4, () => {
      hayStack(0.0, 0.0);
      hayStack(-0.2, -0.15);
    });
  }
  sc.run();
}
function marketBuilding(t: number) {
  const th = T();
  shadow(0, 0, 1.2, 1.2, 0.22);
  const sc = scene();
  const cA = [th.banner, th.banner2], cB = [th.roof, "#ffffff"], cC = [th.roof2, th.stone];
  if (t === 1) {
    sc.add(-0.2, () => stall(0.35, -0.35, cA[0], cA[1]));
    sc.add(0.4, () => stall(-0.35, 0.3, cB[0], cB[1]));
    sc.add(0.9, () => {
      crate(0.6, 0.55);
      barrel(0.72, 0.4);
    });
  } else if (t === 2) {
    sc.add(-0.8, () => stall(-0.1, -0.7, cA[0], cA[1]));
    sc.add(0.0, () => stall(0.7, 0.0, cB[0], cB[1]));
    sc.add(0.0, () => fountain(0, 0, 0.26));
    sc.add(0.8, () => stall(-0.65, 0.5, cC[0], cC[1]));
    sc.add(0.6, () => stall(0.35, 0.65, cA[1], cA[0]));
  } else {
    const big = t >= 4;
    sc.add(-1.2, () => {
      const h = big ? 28 : 22;
      box(-0.9, -0.95, 0.9, -0.45, 0, h, th.wall2);
      wallStyle(-0.9, -0.95, 0.9, -0.45, 0, h);
      for (const a of [-0.65, -0.22, 0.22, 0.65]) {
        poly(fL(-0.45, a - 0.07, a + 0.07, 0, 13), "#2a2230", null);
        winL(-0.45, a, h - 11, 0.08, 6, undefined, true);
      }
      roofOn(-0.9, -0.95, 0.9, -0.45, h, big ? 17 : 13, "i", th.roof2, th.wall2);
      flag(0.8, -0.7, h + 4, 20);
    });
    if (big) sc.add(-1.0, () => tower(0, -0.7, 0.24, 0, 60, { capH: 24, glow: true, flagH: 14 }));
    sc.add(0.1, () => fountain(0, 0.1, t >= 4 ? 0.3 : 0.24));
    sc.add(0.5, () => stall(-0.7, 0.45, cA[0], cA[1]));
    sc.add(0.5, () => stall(0.7, 0.35, cB[0], cB[1]));
    sc.add(1.2, () => stall(0.0, 0.8, cC[0], cC[1]));
  }
  sc.run();
}
function chapelBuilding(t: number) {
  const th = T();
  shadow(0, 0, 1.2, 1.2, 0.25);
  const sc = scene();
  if (th.style === "pagoda") {
    const tiers = [0, 1, 2, 3, 5][t];
    const half = 0.5 + t * 0.04;
    sc.add(0, () => {
      box(-0.9, -0.9, 0.9, 0.9, 0, 2, th.stone, { top: shade(th.road, 0.05) });
    });
    sc.add(0.1, () => pagoda(0, 0, Math.max(1, tiers), half, 2, 22 + tiers * 17));
    if (t >= 3) {
      sc.add(0.9, () => cottage(0.6, 0.55, 0.5, 0.4, 14, "j", { rh: 12, glow: true }));
      sc.add(0.9, () => cottage(-0.6, 0.55, 0.5, 0.4, 14, "j", { rh: 12 }));
    }
    sc.add(1.4, () => {
      // torii gate
      for (const s of [-0.28, 0.28]) cyl(s, 0.9, 0.035, 0, 30, th.banner);
      box(-0.4, 0.86, 0.4, 0.94, 26, 31, th.banner, { stroke: "rgba(28,20,38,.3)" });
      box(-0.32, 0.87, 0.32, 0.93, 20, 23, th.banner, { stroke: "rgba(28,20,38,.3)" });
    });
    if (t >= 2) {
      sc.add(1.0, () => {
        for (const s of [-0.6, 0.6]) {
          box(s - 0.05, 0.75 - 0.05, s + 0.05, 0.75 + 0.05, 0, 14, th.stone);
          const [x, y] = P(s, 0.75, 11);
          g().fillStyle = "#ffe49a";
          g().fillRect(x - 2, y - 2, 4, 4);
          anchor({ t: "glow", x, y, s: 12, c: "#ffd27a" });
        }
      });
    }
    sc.run();
    return;
  }
  const wall = th.style === "arcane" ? th.wall : th.style === "forge" ? th.stone : th.style === "nordic" ? th.wall : th.stone;
  if (t === 1) {
    sc.add(0, () => cottage(0, 0.1, 0.8, 0.62, 22, "j", { wall, rh: 22, glow: true }));
    sc.add(-0.3, () => tower(0, -0.35, 0.14, 0, 40, { capH: 20, flagH: 0 }));
  } else if (t === 2) {
    sc.add(-0.2, () => cottage(0, -0.15, 0.74, 1.2, 28, "j", { wall, rh: 26, door: false, glow: true }));
    sc.add(0.8, () => {
      tower(0, 0.65, 0.24, 0, 58, { capH: 32, glow: true, flagH: 12 });
      doorL(0.65 + 0.24, 0, 0, 0.2, 16);
    });
  } else if (t === 3) {
    sc.add(-0.5, () => cottage(0, -0.2, 0.76, 1.45, 34, "j", { wall, rh: 28, door: false, glow: true }));
    sc.add(-0.2, () => {
      box(-0.64, -0.5, -0.38, 0.2, 0, 20, shade(wall, -0.05));
      box(0.38, -0.5, 0.64, 0.2, 0, 20, shade(wall, -0.05));
    });
    sc.add(0.9, () => {
      tower(0, 0.68, 0.28, 0, 74, { capH: 44, glow: true, flagH: 14 });
      doorL(0.68 + 0.28, 0, 0, 0.22, 18);
    });
  } else {
    sc.add(-0.8, () => cottage(0, -0.2, 0.84, 1.5, 38, "j", { wall, rh: 30, door: false, glow: true }));
    sc.add(-0.6, () => cottage(0, -0.05, 1.7, 0.6, 34, "i", { wall, rh: 24, door: false, glow: true }));
    sc.add(-0.2, () => {
      box(-0.75, -0.6, -0.48, 0.3, 0, 22, shade(wall, -0.05));
      box(0.48, -0.6, 0.75, 0.3, 0, 22, shade(wall, -0.05));
    });
    sc.add(0.8, () => {
      tower(-0.32, 0.72, 0.2, 0, 84, { capH: 40, glow: true });
      tower(0.32, 0.72, 0.2, 0, 84, { capH: 40, glow: true });
    });
    sc.add(0.2, () => tower(0, -0.08, 0.2, 34, 36, { capH: 62, capCol: th.roof2, glow: true, flagH: 16 }));
  }
  sc.run();
}
function towerBuilding(t: number) {
  const th = T();
  shadow(0, 0, 0.55, 0.55, 0.3);
  if (t === 1) {
    // timber lookout on stilts
    for (const [a, b] of [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]]) line(P(a, b, 0), P(a, b, 28), th.trunk, 2.4);
    line(P(-0.25, 0.25, 12), P(0.25, -0.25, 24), th.trunk, 1.2);
    box(-0.32, -0.32, 0.32, 0.32, 28, 31, th.timber);
    cottage(0, 0, 0.42, 0.42, 12, "j", { rh: 12, wall: th.wall2, door: false });
    const shift = 0;
    void shift;
    flag(0, 0, 54, 14);
    return;
  }
  const h = [0, 0, 56, 78, 110][t];
  const r = [0, 0, 0.27, 0.3, 0.34][t];
  box(-r - 0.1, -r - 0.1, r + 0.1, r + 0.1, 0, 5, th.stone2);
  const top = tower(0, 0, r, 5, h, { capH: [0, 0, 34, 42, 56][t], glow: true, flagH: t >= 3 ? 16 : 0 });
  void top;
  if (t >= 3) {
    // balcony ring
    const bz = 5 + h * 0.62;
    box(-r - 0.07, -r - 0.07, r + 0.07, r + 0.07, bz, bz + 3, th.stone2);
    merlons(-r - 0.07, r + 0.04, r + 0.07, r + 0.07, bz + 3, th.stone, 4);
  }
  if (t >= 4) {
    for (const [a, b] of [[-1, 1], [1, 1], [1, -1]]) box(a * r - 0.04 + (a > 0 ? 0.04 : -0.04), b * r - 0.04 + (b > 0 ? 0.04 : -0.04), a * r + 0.08, b * r + 0.08, 5, 5 + h * 0.4, th.stone2, { stroke: "rgba(28,20,38,.3)" });
    const bz2 = 5 + h * 0.3;
    box(-r - 0.05, -r - 0.05, r + 0.05, r + 0.05, bz2, bz2 + 3, th.stone2);
  }
}
function forgeBuilding(t: number) {
  const th = T();
  shadow(0, 0, 0.7, 0.7);
  const hot = "#ff8a3a";
  const furnace = (a: number, j1: number, z: number) => {
    poly(fL(j1, a - 0.11, a + 0.11, z, z + 10), hot, "rgba(40,20,10,.8)");
    const [x, y] = P(a, j1, z + 5);
    anchor({ t: "glow", x, y, s: 22, c: hot });
  };
  if (t === 1) {
    for (const [a, b] of [[-0.3, -0.25], [0.3, -0.25], [-0.3, 0.25], [0.3, 0.25]]) line(P(a, b, 0), P(a, b, 20), th.trunk, 2.2);
    gable(-0.38, -0.32, 0.38, 0.32, 20, 12, th.roof, "j", th.wall2);
    box(-0.1, -0.1, 0.1, 0.1, 0, 6, "#3a3036");
    box(-0.06, -0.06, 0.06, 0.06, 6, 9, "#59505c");
    box(0.18, -0.2, 0.3, -0.08, 0, 22, th.stone2);
    const [x, y] = P(0.24, -0.14, 22);
    anchor({ t: "smoke", x, y, s: 1 });
    anchor({ t: "glow", x: 0, y: P(0, 0, 8)[1], s: 18, c: hot });
    return;
  }
  const sc = scene();
  sc.add(0, () => {
    cottage(-0.05, 0.0, t >= 3 ? 0.9 : 0.78, 0.62, t >= 3 ? 22 : 18, "j", { wall: th.stone, rh: 14, door: false });
    furnace(-0.05 + (t >= 3 ? 0.22 : 0.18), 0.31, 0);
  });
  sc.add(-0.2, () => {
    const cx = 0.28;
    box(cx - 0.09, -0.3 - 0.09, cx + 0.09, -0.3 + 0.09, 0, 40, th.stone2, { brick: true });
    const [x, y] = P(cx, -0.3, 40);
    anchor({ t: "smoke", x, y, s: 1.2 });
    anchor({ t: "glow", x, y: y + 2, s: 12, c: hot });
  });
  if (t >= 3) {
    sc.add(-0.3, () => {
      box(-0.34, -0.38, -0.2, -0.24, 0, 46, th.stone2, { brick: true });
      const [x, y] = P(-0.27, -0.31, 46);
      anchor({ t: "smoke", x, y, s: 1.2 });
    });
    sc.add(0.8, () => {
      box(0.12, 0.38, 0.3, 0.5, 0, 5, "#3a3036");
      crate(-0.42, 0.45, 0.08);
      barrel(0.42, 0.42);
    });
  }
  sc.run();
}
function hallBuilding(t: number) {
  const th = T();
  shadow(0, 0, 1.25, 1.25, 0.25);
  const sc = scene();
  if (t === 1) {
    const tent = (a: number, b: number, col: string) => {
      pyramid(a - 0.3, b - 0.3, a + 0.3, b + 0.3, 0, 26, col, 0.02);
      doorL(b + 0.3, a, 0, 0.001, 0);
      poly([P(a - 0.07, b + 0.3 * 0.7, 0), P(a + 0.07, b + 0.3 * 0.7, 0), P(a, b + 0.2, 14)], "#2a2230", null);
    };
    sc.add(-0.3, () => tent(-0.4, -0.35, th.banner));
    sc.add(0.4, () => tent(0.5, 0.2, th.roof));
    sc.add(0.8, () => {
      flag(-0.2, 0.6, 0, 40);
      // training dummy
      line(P(0.1, 0.7, 0), P(0.1, 0.7, 20), th.trunk, 2.4);
      line(P(0.1, 0.55, 14), P(0.1, 0.85, 14), th.trunk, 2.2);
      cyl(0.1, 0.7, 0.07, 18, 24, "#d9b878");
    });
  } else if (t === 2) {
    sc.add(-0.5, () => {
      cottage(0, -0.35, 1.5, 0.66, 24, "i", { wall: th.stone, rh: 18, glow: true });
      banner(0.75, -0.35, 20);
    });
    sc.add(0.8, () => {
      line(P(-0.5, 0.6, 0), P(-0.5, 0.6, 20), th.trunk, 2.4);
      line(P(-0.5, 0.45, 14), P(-0.5, 0.75, 14), th.trunk, 2.2);
      fence(0.1, 0.7, 0.9, 0.7);
      fence(0.9, 0.7, 0.9, 0.3);
    });
  } else {
    const big = t >= 4;
    sc.add(-0.6, () => {
      const h = big ? 34 : 28;
      cottage(0, -0.3, big ? 1.5 : 1.3, 0.8, h, "i", { wall: th.stone, rh: big ? 24 : 20, glow: true });
      banner(big ? 0.75 : 0.65, -0.3, h - 4, 26);
    });
    sc.add(-0.9, () => {
      tower(-0.82, -0.75, 0.2, 0, big ? 62 : 48, { capH: 30, glow: true, flagH: big ? 12 : 0 });
    });
    sc.add(0.2, () => tower(0.82, -0.75, 0.2, 0, big ? 62 : 48, { capH: 30, glow: true }));
    sc.add(0.7, () => {
      tower(-0.78, 0.55, 0.17, 0, big ? 48 : 38, { capH: 24, flagH: big ? 10 : 0 });
      tower(0.78, 0.55, 0.17, 0, big ? 48 : 38, { capH: 24 });
    });
    if (big)
      sc.add(0.2, () => {
        tower(0, -0.3, 0.26, 36, 34, { capH: 40, capCol: th.roof2, glow: true, flagH: 16 });
      });
    sc.add(0.9, () => {
      fence(-0.5, 0.82, 0.5, 0.82);
      crate(-0.3, 0.6, 0.08);
    });
  }
  sc.run();
}
function libraryBuilding(t: number) {
  const th = T();
  shadow(0, 0, 1.2, 1.2, 0.25);
  const sc = scene();
  const books = ["#e5483c", "#3aa3ff", "#ffd25e", "#6fd35b", "#a98bff"];
  if (t === 1) {
    sc.add(0, () => cottage(-0.1, -0.1, 0.8, 0.6, 16, "j", { glow: true, rh: 16 }));
    sc.add(0.6, () => {
      for (let k = 0; k < 4; k++) box(0.45, 0.45 - k * 0.0, 0.7 - k * 0.02, 0.62, k * 3, k * 3 + 3, books[k], { stroke: "rgba(28,20,38,.3)" });
      box(-0.6, 0.5, -0.4, 0.66, 0, 9, th.timber);
      poly([P(-0.62, 0.5, 11), P(-0.38, 0.5, 11), P(-0.38, 0.66, 13), P(-0.62, 0.66, 13)], "#fff7e0", OUT);
    });
  } else if (t === 2) {
    sc.add(-0.2, () => {
      cottage(0, -0.2, 1.45, 0.82, 26, "i", { wall: th.wall2, rh: 20, door: false, glow: true });
      doorL(0.21, 0, 0, 0.2, 16);
      for (const a of [-0.5, 0.5]) {
        const j1 = -0.2 + 0.41;
        poly(fL(j1, a - 0.06, a + 0.06, 6, 20), th.glass, "rgba(40,24,20,.7)");
      }
    });
    sc.add(0.8, () => {
      for (let k = 0; k < 3; k++) box(0.4 + k * 0.1, 0.6, 0.48 + k * 0.1, 0.7, 0, 5, books[k]);
      barrel(-0.6, 0.6);
    });
  } else if (t === 3) {
    sc.add(-0.4, () => {
      cottage(0.15, -0.35, 1.4, 0.8, 28, "i", { wall: th.wall2, rh: 22, door: false, glow: true });
      for (const a of [-0.3, 0.15, 0.6]) poly(fL(0.05, a - 0.06, a + 0.06, 6, 22), th.glass, "rgba(40,24,20,.7)");
    });
    sc.add(0.3, () => {
      tower(-0.55, 0.1, 0.26, 0, 70, { capH: 34, glow: true, flagH: 12 });
      doorL(0.36, -0.55, 0, 0.2, 16);
      // clock
      const [x, y] = P(-0.55 - 0.05, 0.1 + 0.27, 56);
      g().beginPath();
      g().arc(x, y, 5, 0, 7);
      g().fillStyle = "#fff6d8";
      g().fill();
      g().strokeStyle = "#7a5a2a";
      g().stroke();
      line([x, y], [x, y - 3.4], "#3a2a1a", 1);
      line([x, y], [x + 2.4, y], "#3a2a1a", 1);
    });
    sc.add(0.8, () => {
      for (let k = 0; k < 4; k++) box(0.5 + k * 0.1, 0.65, 0.58 + k * 0.1, 0.75, 0, 5 + (k % 2), books[k]);
    });
  } else {
    // grand university
    sc.add(-1.0, () => {
      box(-0.95, -0.85, 0.95, -0.1, 0, 38, th.wall);
      wallStyle(-0.95, -0.85, 0.95, -0.1, 0, 38);
    });
    sc.add(-0.8, () => {
      roofOn(-0.95, -0.85, 0.95, -0.1, 38, 20, "i", th.roof, th.wall);
    });
    sc.add(-0.6, () => {
      cyl(0, -0.4, 0.34, 38, 56, th.wall2, { bands: true });
      dome(0, -0.4, 0.34, 56, 34, th.roof2);
      const [x, y] = P(0, -0.4, 56);
      line([x, y - 34], [x, y - 46], "#e8b94a", 1.6);
      anchor({ t: "glow", x, y: y - 20, s: 26, c: "#ffd27a" });
      flag(0, -0.4, 90, 14);
    });
    sc.add(0.2, () => {
      const j1 = -0.1;
      for (let k = 0; k < 7; k++) cyl(-0.78 + k * 0.26, j1 + 0.17, 0.045, 0, 38, "#fff7ea");
      box(-0.9, j1 + 0.1, 0.9, j1 + 0.26, 38, 43, th.wall2);
      poly([P(-0.9, j1 + 0.26, 43), P(0.9, j1 + 0.26, 43), P(0, j1 + 0.26, 58)], th.wall, OUT);
      const [x, y] = P(0, j1 + 0.26, 48);
      g().beginPath();
      g().arc(x, y, 4, 0, 7);
      g().fillStyle = th.glass;
      g().fill();
      anchor({ t: "glow", x, y, s: 16, c: th.glass });
      box(-0.95, j1 + 0.18, 0.95, j1 + 0.55, 0, 4, th.stone2);
    });
    sc.add(-0.3, () => {
      tower(-1.0 + 0.02, -0.45, 0.2, 0, 66, { capH: 34, glow: true });
    });
    sc.add(0.4, () => tower(0.98, -0.45, 0.2, 0, 66, { capH: 34, glow: true }));
  }
  sc.run();
}
function harborBuilding(t: number, dir: number) {
  const th = T();
  shadow(0, 0, 0.55, 0.55, 0.25);
  const sc = scene();
  // everything is authored for dir=0 (pier along +i). for dir=1 we mirror coordinates by swapping i/j via transform
  const pierLen = 1.9;
  const pier = () => {
    for (let k = 0; k < 6; k++) {
      const a = 0.35 + k * 0.32;
      if (a > pierLen + 0.4) break;
      for (const b of [-0.16, 0.16]) box(a - 0.03, b - 0.03, a + 0.03, b + 0.03, -SIDE - 4, -3, shade(th.bridge, -0.4), { stroke: "rgba(28,20,38,.25)" });
    }
    box(0.0, -0.22, pierLen + 0.3, 0.22, -4, 0, shade(th.bridge, -0.1), { top: th.bridge });
    for (let a = 0.1; a < pierLen + 0.3; a += 0.18) line(P(a, -0.22, 0), P(a, 0.22, 0), "rgba(0,0,0,.2)", 1);
    for (const b of [-0.2, 0.2]) for (const a of [0.4, 1.0, 1.6, pierLen + 0.2]) line(P(a, b, 0), P(a, b, 7), shade(th.bridge, -0.3), 1.8);
  };
  const boat = (a: number, b: number, col: string) => {
    const z = -SIDE + 2;
    poly([P(a - 0.24, b - 0.08, z + 5), P(a + 0.24, b - 0.08, z + 5), P(a + 0.3, b, z + 5), P(a + 0.2, b + 0.1, z), P(a - 0.2, b + 0.1, z), P(a - 0.24, b + 0.08, z + 5)], col, OUT);
    line(P(a, b, z + 5), P(a, b, z + 28), th.trunk, 1.6);
    poly([P(a, b, z + 27), P(a, b, z + 8), P(a + 0.2, b, z + 9)], "#fff7e8", OUT);
  };
  const flip = dir === 1;
  const c = g();
  c.save();
  if (flip) {
    // swap i<->j : mirror across the diagonal is a horizontal flip of the iso projection
    c.scale(-1, 1);
  }
  if (t <= 2) {
    sc.add(-0.5, pier);
    sc.add(0.0, () => {
      boat(1.0, 0.55, th.banner);
      if (t >= 2) boat(1.7, -0.6, th.roof2);
    });
    sc.add(0.2, () => {
      barrel(0.5, 0.26);
      crate(0.7, -0.28, 0.08);
      if (t >= 2) cottage(-0.1, -0.05, 0.5, 0.44, 16, "j", { wall: th.wall2, glow: true });
    });
  } else {
    sc.add(-0.6, pier);
    sc.add(0.0, () => {
      boat(1.2, 0.6, th.banner);
      boat(1.9, -0.55, th.roof2);
    });
    sc.add(0.3, () => {
      taper(-0.05, 0.0, 0.26, 0.17, 0, 76, "#f4f0ea", ["#f4f0ea", th.banner]);
      box(-0.24, -0.24, 0.24, 0.24, 76, 79, th.stone2);
      box(-0.15, -0.15, 0.15, 0.15, 79, 92, th.glass);
      corbelRing(-0.05, 0.0, 0.17, 92, th.stone2);
      spire(-0.05, 0.0, 0.2, 94, 20, th.roof, { k: 1.5, trim: th.trim, finial: false });
      const [x, y] = P(-0.05, 0, 86);
      anchor({ t: "beam", x, y, s: 70, c: "#ffe9a0" });
      anchor({ t: "glow", x, y, s: 30, c: "#ffe9a0" });
      flag(-0.05, 0, 108, 12);
    });
    sc.add(0.6, () => {
      barrel(0.5, 0.26);
      crate(0.7, -0.3, 0.08);
      cottage(0.15, 0.55, 0.42, 0.34, 12, "i", { wall: th.wall2 });
    });
  }
  c.restore();
  sc.run();
  void flip;
}
function foundation(fp: number) {
  const th = T();
  const h = fp / 2 - 0.12;
  poly([P(-h, -h, 0.5), P(h, -h, 0.5), P(h, h, 0.5), P(-h, h, 0.5)], mix(th.soil, th.road, 0.35), "rgba(28,20,38,.3)");
  // planks
  for (let k = 1; k < 6; k++) {
    const t = -h + (2 * h * k) / 6;
    line(P(t, -h, 0.6), P(t, h, 0.6), "rgba(0,0,0,.12)", 1);
  }
  const posts: [number, number][] = [[-h, -h], [h, -h], [h, h], [-h, h]];
  posts.forEach(([a, b], k) => {
    const n = posts[(k + 1) % 4];
    line(P(a, b, 9), P(n[0], n[1], 9), "#e8d9b0", 1);
    line(P(a, b, 0), P(a, b, 11), th.trunk, 2.2);
  });
  box(-h * 0.5, h * 0.2, -h * 0.1, h * 0.5, 0, 4, "#c99a5c");
  box(-h * 0.5, h * 0.55, -h * 0.05, h * 0.8, 0, 3, "#b88650");
  flag(h * 0.5, -h * 0.5, 0, 18, th.banner2, th.banner, 0.8);
  for (let k = 0; k < 3; k++) {
    const [x, y] = P(h * 0.2 + k * 0.1, h * 0.4, 1);
    g().fillStyle = "rgba(0,0,0,.22)";
    g().fillRect(x, y, 2, 1);
  }
}

export function buildingSprite(th: Theme, kind: PlotKind, tier: number, dir = 0): Sprite {
  const key = `b:${th.id}:${kind}:${tier}:${dir}`;
  const fp = kind === "keep" ? 3 : kind === "house" || kind === "tower" || kind === "forge" || kind === "harbor" ? 1 : 2;
  const hw = fp * HX * 1.2 + (kind === "harbor" ? 120 : 50);
  const up = 120 + tier * 40 + (fp - 1) * 60;
  const down = fp * HY * 1.6 + SIDE + 20;
  return make(key, th, hw, kind === "keep" ? up + 80 : up, down, () => {
    switch (kind) {
      case "keep": return keepBuilding(tier);
      case "house": return houseBuilding(tier);
      case "farm": return farmBuilding(tier);
      case "market": return marketBuilding(tier);
      case "chapel": return chapelBuilding(tier);
      case "tower": return towerBuilding(tier);
      case "forge": return forgeBuilding(tier);
      case "hall": return hallBuilding(tier);
      case "library": return libraryBuilding(tier);
      case "harbor": return harborBuilding(tier, dir);
    }
  });
}
export function foundationSprite(th: Theme, fp: number): Sprite {
  return make(`found:${th.id}:${fp}`, th, fp * HX + 30, 60, fp * HY + 20, () => foundation(fp));
}

/* ═════════════════ WARM-UP QUEUE ═════════════════
   Sprites are created lazily. We only pre-bake the cheap static terrain/decor for themes that are actually on
   screen (plus the very first building tiers) during idle frames, so RAM stays proportional to what is shown. */
const warm: (() => void)[] = [];
const warmed = new Set<string>();
export function queueWarmup(order: number[]) {
  const kinds: [PlotKind, number][] = [["keep", 2], ["house", 2], ["farm", 2], ["tower", 2], ["library", 2], ["market", 2], ["forge", 2], ["chapel", 2], ["hall", 2], ["harbor", 2]];
  for (const ti of order) {
    const th = THEMES[ti];
    if (!th || warmed.has(th.id)) continue;
    warmed.add(th.id);
    warm.push(() => { for (let v = 0; v < 4; v++) tileSprite(th, "g", v); tileSprite(th, "plaza", 0); tileSprite(th, "pond", 0); });
    warm.push(() => { for (let m = 0; m < 16; m++) roadSprite(th, m); bridgeSprite(th, "i"); bridgeSprite(th, "j"); });
    warm.push(() => { for (const k of ["tree", "bush", "rock", "flower", "spec"]) for (let v = 0; v < 3; v++) decorSprite(th, k, v); });
    for (let t = 1; t <= 2; t++) for (const [k, max] of kinds) if (t <= max) warm.push(() => buildingSprite(th, k, t, 0));
  }
}
/** queue a one-off sprite job (used to pre-bake the next upgrade tier while the browser is idle) */
export function queueJob(fn: () => void) {
  warm.push(fn);
}
export function runWarmup(budgetMs: number) {
  const t0 = performance.now();
  while (warm.length && performance.now() - t0 < budgetMs) warm.shift()!();
}
export const warmRemaining = () => warm.length;
void clamp;
void hash2;
void HY;
void TW;
