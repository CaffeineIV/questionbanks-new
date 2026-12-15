import type { Kind, Theme } from "./themes";
import { THEMES } from "./themes";
import { G, P, TW, TH, EDGE, box, cone, crystal, cyl, dome, doorL, doorR, ell, ball, flagPole, gable, hip, line, merlons, newMeta, poly, shadow, winL, winR, chimney, type Meta } from "./prims";
import { mulberry32, shade, mix } from "./util";

export type Sprite = { cv: HTMLCanvasElement; ox: number; oy: number; w: number; h: number; meta: Meta };

export const SS = 1.5;
const SW = 300;
const SH = 470;
const AX = 150;
const AY = 390;
const DOOR = "#5a3a26";

/* ───────── theme roof tops (turrets) ───────── */
function roofTop(u: number, v: number, r: number, z: number, h: number, col?: string) {
  const th = G.t;
  const c = col ?? th.roof;
  switch (th.turret) {
    case "cone":
      cone(u, v, r + 0.03, z, h, c);
      break;
    case "dome": {
      dome(u, v, r + 0.02, z, h * 0.75, c);
      const [x, y] = P(u, v, z);
      line([x, y - h * 0.75], [x, y - h * 0.75 - 7], "#ffd25e", 1.4);
      ball(x, y - h * 0.75 - 8, 1.8, "#ffd25e");
      break;
    }
    case "spike":
      cone(u, v, r + 0.02, z, h * 1.5, th.style === "forge" ? "#2a2633" : c);
      if (th.style === "forge") G.m.glow.push({ x: P(u, v, z)[0], y: P(u, v, z)[1] - h * 1.5, r: 8, col: "#ff7a2f" });
      break;
    case "crystal": {
      const [x, y] = P(u, v, z);
      cone(u, v, r * 0.7, z, 6, shade(th.stone, 0.1));
      crystal(x, y - 4, r * 30, h * 1.4, th.banner);
      break;
    }
    default:
      break;
  }
}

function crenRing(u: number, v: number, r: number, z: number, h: number, col: string, n = 8) {
  const items: [number, number][] = [];
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + 0.2;
    items.push([u + Math.cos(a) * (r - 0.02), v + Math.sin(a) * (r - 0.02)]);
  }
  items.sort((a, b) => a[0] + a[1] - (b[0] + b[1]));
  for (const [cu, cv] of items) box(cu - 0.032, cv - 0.032, cu + 0.032, cv + 0.032, z, z + h, col, { top: shade(col, 0.2) });
}

function awning(u: number, v1: number, w: number, z: number, c1: string, c2: string, out = 0.09, n = 4) {
  for (let k = 0; k < n; k++) {
    const a = u - w / 2 + (w / n) * k;
    const b = a + w / n;
    poly([P(a, v1, z), P(b, v1, z), P(b, v1 + out, z - 5), P(a, v1 + out, z - 5)], k % 2 ? c1 : c2, "rgba(20,10,30,.3)", 0.7);
  }
}

function pillars(u0: number, v0: number, u1: number, v1: number, z0: number, z1: number, col: string) {
  [[u0, v0], [u1, v0], [u0, v1], [u1, v1]]
    .sort((a, b) => a[0] + a[1] - (b[0] + b[1]))
    .forEach(([u, v]) => box(u - 0.025, v - 0.025, u + 0.025, v + 0.025, z0, z1, col, { top: shade(col, 0.2) }));
}

/* ───────── HOUSES ───────── */
const HW = [0, 0.17, 0.23, 0.26, 0.29, 0.32];
const HD = [0, 0.15, 0.18, 0.21, 0.23, 0.24];
const WH = [0, 11, 15, 23, 31, 37];

function house(t: number, v: number) {
  const th = G.t;
  const st = th.style;
  const hw = HW[t];
  const hd = HD[t];
  const wh = WH[t];
  const ax: "u" | "v" = v & 1 ? "u" : "v";
  const alt = (v >> 1) & 1;
  const roofC = alt ? th.roof2 : th.roof;
  const wallC = (v >> 2) & 1 ? th.wall2 : th.wall;
  shadow(38 + t * 3, 16 + t, 0.22);

  if (st === "fey") return fairyHouse(t, v);
  if (st === "desert") return desertHouse(t, v);

  const wallCol = st === "nordic" ? th.wall : st === "forge" ? th.wall : wallC;
  const tex = st === "timber" ? "timber" : st === "nordic" ? "log" : "stone";
  box(-hw, -hd, hw, hd, 0, wh, wallCol, { tex, texCol: th.timber, top: shade(wallCol, 0.1) });
  // door + windows
  doorL(hd, -hw * 0.45, 0.07, 8 + t, DOOR);
  if (t >= 2) winL(hd, hw * 0.35, wh * 0.5, 0.07, 6, th.glass, true);
  if (t >= 3) {
    winL(hd, -hw * 0.45, wh * 0.78, 0.07, 6, th.glass, true);
    winL(hd, hw * 0.35, wh * 0.82, 0.07, 6, th.glass);
  }
  if (t >= 2) winR(hw, 0, wh * 0.5, 0.07, 6, th.glass, true);
  if (t >= 4) {
    winR(hw, -hd * 0.55, wh * 0.5, 0.06, 6, th.glass);
    winR(hw, hd * 0.55, wh * 0.82, 0.06, 6, th.glass, true);
  }
  if (st === "forge") {
    G.m.glow.push(...[]);
    line(P(-hw, hd, wh - 1), P(hw, hd, wh - 1), th.trim, 1.2);
  }
  const rise0 = [0, 9, 11, 14, 17, 20][t];
  const rise = st === "nordic" ? rise0 * 1.5 : st === "forge" ? rise0 * 1.2 : rise0;
  const rc = st === "timber" && t === 1 ? mix(roofC, "#d9b45a", 0.7) : roofC;
  if (st === "royal") {
    hip(-hw, -hd, hw, hd, wh, rise * 1.25, 0.04, rc);
    const [x, y] = P(0, 0, wh + rise * 1.25);
    line([x, y], [x, y - 6], th.trim, 1.3);
    ball(x, y - 7, 1.8, th.trim);
    line(P(-hw, hd, wh - 1), P(hw, hd, wh - 1), th.trim, 1.5);
    line(P(hw, -hd, wh - 1), P(hw, hd, wh - 1), shade(th.trim, -0.2), 1.5);
  } else {
    gable(-hw, -hd, hw, hd, wh, rise, 0.045, rc, wallCol, ax, st === "nordic" ? "#f4fbff" : undefined);
  }
  if (t >= 3) chimney(ax === "u" ? hw * 0.45 : 0, ax === "u" ? -hd * 0.05 : -hd * 0.5, wh + 4, wh + rise + 5, th.stone, st === "forge");
  // annex
  if (t >= 4) {
    const u0 = hw + 0.0;
    box(u0, -hd * 0.45, u0 + 0.12, hd * 0.45, 0, wh * 0.55, wallCol, { tex, texCol: th.timber });
    gable(u0, -hd * 0.45, u0 + 0.12, hd * 0.45, wh * 0.55, rise * 0.55, 0.035, shade(rc, -0.06), wallCol, "v", st === "nordic" ? "#f4fbff" : undefined);
  }
  if (t === 5) {
    const [fx] = P(0, 0, 0);
    void fx;
    flagPole(-hw * 0.9, -hd * 0.9, wh + 2, 14, th.banner, 0.8);
  }
}

function desertHouse(t: number, v: number) {
  const th = G.t;
  const hw = HW[t] + 0.02;
  const hd = HD[t] + 0.02;
  const wh = WH[t] + 2;
  const wallC = (v >> 2) & 1 ? th.wall2 : th.wall;
  box(-hw, -hd, hw, hd, 0, wh, wallC, { top: shade(wallC, 0.08) });
  box(-hw - 0.012, -hd - 0.012, hw + 0.012, hd + 0.012, wh, wh + 3, th.wall2, { top: shade(th.wall2, -0.1) });
  doorL(hd, -hw * 0.4, 0.08, 9, "#7a4b2a");
  if (t >= 2) {
    winL(hd, hw * 0.4, wh * 0.55, 0.07, 7, th.glass, true);
    winR(hw, 0, wh * 0.5, 0.07, 7, th.glass);
    awning(-hw * 0.4, hd, 0.2, 13, th.banner, th.trim);
  }
  if (t >= 3) {
    box(-hw * 0.6, -hd * 0.6, hw * 0.6, hd * 0.6, wh + 3, wh + 17, th.wall, { top: shade(th.wall, 0.1) });
    winL(hd * 0.6, 0, wh + 11, 0.07, 6, th.glass, true);
    box(-hw * 0.64, -hd * 0.64, hw * 0.64, hd * 0.64, wh + 17, wh + 19.5, th.wall2, {});
  }
  const top = t >= 3 ? wh + 19.5 : wh + 3;
  if (t >= 2) {
    const r = [0, 0, 0.09, 0.12, 0.15, 0.17][t];
    dome(t >= 4 ? 0 : hw * 0.4, t >= 4 ? 0 : -hd * 0.35, r, top, r * 80, t % 2 ? th.roof : mix(th.roof, "#1b8fd0", 0.3));
    const [x, y] = P(t >= 4 ? 0 : hw * 0.4, t >= 4 ? 0 : -hd * 0.35, top);
    line([x, y - r * 80], [x, y - r * 80 - 6], th.roof2, 1.3);
    ball(x, y - r * 80 - 7, 1.7, th.roof2);
  }
  if (t === 5) flagPole(hw * 0.7, hd * 0.7, wh + 3, 14, th.banner, 0.8);
}

function fairyHouse(t: number, v: number) {
  const th = G.t;
  const capC = v & 1 ? th.roof : th.roof2;
  const sh = [0, 8, 12, 16, 20, 22][t];
  const sr = 0.11 + 0.016 * t;
  const cr = 0.2 + 0.03 * t;
  const ch = 8 + 3 * t;
  const spots = (u: number, vv: number, r: number, z: number, h: number) => {
    const [sx, sy] = P(u, vv, z);
    [[-0.5, -0.45], [0.35, -0.6], [0.1, -0.2], [-0.15, -0.8], [0.6, -0.25]].forEach(([a, b], i) => ell(sx + a * r * 40, sy + b * h, 2.6 - i * 0.2, 1.7 - i * 0.1, "rgba(255,255,255,.9)"));
  };
  if (t >= 3) {
    // little neighbour mushroom
    cyl(0.2, -0.12, 0.07, 0, 9, th.wall, { top: null });
    dome(0.2, -0.12, 0.14, 8, 9, capC === th.roof ? th.roof2 : th.roof);
    spots(0.2, -0.12, 0.14, 8, 9);
  }
  cyl(0, 0, sr, 0, sh, th.wall, { top: null });
  const [, sy0] = P(0, 0, 0);
  // door & windows
  ell(0, sy0 + sr * 22 - 2, 3.4, 5, DOOR, "rgba(20,10,30,.5)");
  if (t >= 2) {
    ell(-sr * 30, sy0 - sh * 0.45 + 5, 2.6, 3, th.glass, "rgba(20,10,30,.4)");
    G.m.lights.push({ x: -sr * 30, y: sy0 - sh * 0.45 + 5, r: 7 });
    ell(sr * 30, sy0 - sh * 0.45 + 4, 2.4, 2.8, shade(th.glass, -0.2), "rgba(20,10,30,.4)");
  }
  dome(0, 0, cr, sh - 1, ch, capC);
  spots(0, 0, cr, sh - 1, ch);
  G.m.glow.push({ x: 0, y: P(0, 0, sh)[1], r: 14 + t * 2, col: th.glass });
  if (t >= 4) {
    cyl(0, 0, 0.06, sh + ch - 2, sh + ch + 6, th.wall, { top: null });
    dome(0, 0, 0.12, sh + ch + 5, 7, th.roof2);
  }
  if (t === 5) {
    const [x, y] = P(0, 0, sh + ch + 12);
    crystal(x, y, 4, 14, th.banner);
  }
}

/* ───────── KEEP ───────── */
function keep(t: number, _v: number) {
  const th = G.t;
  const stone = th.style === "royal" ? th.wall2 : th.style === "desert" ? th.wall : th.stone;
  const roofCol = th.roof;
  shadow(60, 26, 0.28);
  const ks = [0, 0.19, 0.24, 0.26, 0.27, 0.29][t];
  const kh = [0, 38, 52, 66, 82, 96][t];

  if (t === 1) {
    // palisade ring + watchtower
    const R = 0.4;
    const stakes: [number, number][] = [];
    for (let a = -R; a <= R + 0.01; a += 0.1) {
      stakes.push([a, -R], [R, a], [-R, a], [a, R]);
    }
    const uniq = Array.from(new Set(stakes.map((s) => s.join(",")))).map((s) => s.split(",").map(Number) as [number, number]);
    uniq.sort((a, b) => a[0] + a[1] - (b[0] + b[1]));
    const drawStake = (s: [number, number]) => {
      const [u, w] = s;
      box(u - 0.03, w - 0.03, u + 0.03, w + 0.03, 0, 14 + ((u * 100 + w * 37) % 3), th.timber, { tex: "log", top: null });
      const [x, y] = P(u, w, 14);
      poly([[x - 3, y], [x + 3, y], [x, y - 4]], shade(th.timber, 0.15));
    };
    uniq.filter((s) => s[0] + s[1] < 0).forEach(drawStake);
    box(-ks, -ks, ks, ks, 0, kh, stone, { tex: "stone" });
    box(-ks - 0.03, -ks - 0.03, ks + 0.03, ks + 0.03, kh - 6, kh, shade(stone, -0.05), { tex: "stone" });
    doorL(ks, 0, 0.1, 12, DOOR);
    winR(ks, 0, kh * 0.6, 0.05, 8, th.glass, true);
    merlons(-ks - 0.03, -ks - 0.03, ks + 0.03, ks + 0.03, kh, 5, shade(stone, -0.05));
    flagPole(0, 0, kh, 22, th.banner, 1);
    uniq.filter((s) => s[0] + s[1] >= 0).forEach(drawStake);
    return;
  }

  const ring = t >= 3;
  const W = 0.43;
  const wallH = [0, 0, 0, 20, 24, 28][t];
  const towerH = [0, 0, 0, 38, 46, 58][t];
  const tr = [0, 0, 0, 0.1, 0.11, 0.125][t];

  if (ring) {
    // back walls
    box(-W, -W - 0.03, W, -W + 0.03, 0, wallH, stone, { tex: "stone" });
    box(-W - 0.03, -W, -W + 0.03, W, 0, wallH, stone, { tex: "stone" });
    // back tower
    cyl(-W, -W, tr, 0, towerH, shade(stone, -0.02), { lines: true });
    if (t >= 4) roofTop(-W, -W, tr, towerH, 24, roofCol);
    else crenRing(-W, -W, tr, towerH, 5, stone);
    // side towers
    cyl(W, -W, tr, 0, towerH, stone, { lines: true });
    cyl(-W, W, tr, 0, towerH, stone, { lines: true });
    if (t >= 4) {
      roofTop(W, -W, tr, towerH, 24, roofCol);
      roofTop(-W, W, tr, towerH, 24, roofCol);
    } else {
      crenRing(W, -W, tr, towerH, 5, stone);
      crenRing(-W, W, tr, towerH, 5, stone);
    }
  }
  // the keep itself
  if (t === 5) {
    box(-ks, -ks, ks, ks, 0, kh * 0.62, stone, { tex: "stone" });
    box(-ks * 0.72, -ks * 0.72, ks * 0.72, ks * 0.72, kh * 0.62, kh, shade(stone, 0.04), { tex: "stone" });
    [[-1, -1], [1, -1], [-1, 1]].forEach(([a, b]) => {
      cyl(a * ks * 0.72, b * ks * 0.72, 0.06, kh * 0.62, kh + 4, stone, { lines: true });
      roofTop(a * ks * 0.72, b * ks * 0.72, 0.06, kh + 4, 12, th.roof2);
    });
    roofTop(0, 0, 0.16, kh, 46, roofCol);
    cyl(ks * 0.72, ks * 0.72, 0.06, kh * 0.62, kh + 4, stone, { lines: true });
    roofTop(ks * 0.72, ks * 0.72, 0.06, kh + 4, 12, th.roof2);
    winL(ks, -0.12, kh * 0.3, 0.06, 10, th.glass, true);
    winL(ks, 0.12, kh * 0.3, 0.06, 10, th.glass, true);
    winL(ks * 0.72, 0, kh * 0.82, 0.07, 10, th.glass, true);
    winR(ks, -0.08, kh * 0.34, 0.06, 10, th.glass, true);
    winR(ks, 0.1, kh * 0.34, 0.06, 10, th.glass);
    winR(ks * 0.72, 0, kh * 0.82, 0.07, 10, th.glass, true);
    G.m.glow.push({ x: P(0, 0, kh + 40)[0], y: P(0, 0, kh + 40)[1], r: 22, col: th.banner2 });
    flagPole(0, 0, kh + 46, 22, th.banner, 1.3);
  } else {
    box(-ks, -ks, ks, ks, 0, kh, stone, { tex: "stone" });
    if (t >= 2) {
      box(-ks - 0.025, -ks - 0.025, ks + 0.025, ks + 0.025, kh - 5, kh, shade(stone, -0.06), { tex: "stone" });
      merlons(-ks - 0.025, -ks - 0.025, ks + 0.025, ks + 0.025, kh, 5, shade(stone, -0.06));
    }
    winL(ks, -0.1, kh * 0.62, 0.05, 9, th.glass, true);
    winL(ks, 0.1, kh * 0.62, 0.05, 9, th.glass);
    winR(ks, 0, kh * 0.6, 0.05, 9, th.glass, true);
    if (t >= 3) winR(ks, -0.12, kh * 0.3, 0.05, 8, th.glass);
    if (t >= 4) {
      roofTop(0, 0, 0.17, kh, 34, roofCol);
      flagPole(0, 0, kh + 30, 18, th.banner, 1.1);
    } else if (t >= 2) {
      flagPole(ks * 0.5, -ks * 0.5, kh, 20, th.banner, 1.1);
    }
  }
  if (!ring) {
    doorL(ks, 0, 0.12, 14, DOOR);
    return;
  }
  // front walls + gate
  box(-W, W - 0.03, -0.12, W + 0.03, 0, wallH, stone, { tex: "stone" });
  box(0.12, W - 0.03, W, W + 0.03, 0, wallH, stone, { tex: "stone" });
  box(-0.13, W - 0.06, 0.13, W + 0.06, 0, wallH + 8, shade(stone, 0.05), { tex: "stone" });
  doorL(W + 0.06, 0, 0.14, 15, "#3a2a22");
  merlons(-W, W - 0.03, -0.12, W + 0.03, wallH, 4, stone);
  merlons(0.12, W - 0.03, W, W + 0.03, wallH, 4, stone);
  box(W - 0.03, -W, W + 0.03, -0.12 + 0.0, 0, wallH, stone, { tex: "stone" });
  box(W - 0.03, 0.12, W + 0.03, W, 0, wallH, stone, { tex: "stone" });
  merlons(W - 0.03, -W, W + 0.03, -0.12, wallH, 4, stone);
  // front tower
  cyl(W, W, tr, 0, towerH, shade(stone, -0.04), { lines: true });
  if (t >= 4) roofTop(W, W, tr, towerH, 24, roofCol);
  else crenRing(W, W, tr, towerH, 5, stone);
  if (t >= 4) {
    flagPole(W, -W, towerH + 22, 12, th.banner, 0.8);
    flagPole(-W, W, towerH + 22, 12, th.banner, 0.8);
  }
  void TW;
  void TH;
  void EDGE;
  void doorR;
}

/* ───────── TOWER ───────── */
function tower(t: number, v: number) {
  const th = G.t;
  shadow(34, 15, 0.22);
  const h = [0, 34, 48, 62, 78, 94][t];
  const r = 0.15 + 0.01 * t;
  if (t === 1) {
    // wooden lookout on stilts
    const s = 0.14;
    pillars(-s, -s, s, s, 0, 26, th.timber);
    box(-s - 0.04, -s - 0.04, s + 0.04, s + 0.04, 26, 29, shade(th.timber, 0.12), { tex: "log" });
    pillars(-s, -s, s, s, 29, 38, th.timber);
    hip(-s - 0.05, -s - 0.05, s + 0.05, s + 0.05, 38, 12, 0.03, th.roof);
    return;
  }
  const sq = v & 1;
  if (sq) {
    box(-r, -r, r, r, 0, h, th.stone, { tex: "stone" });
    box(-r - 0.03, -r - 0.03, r + 0.03, r + 0.03, h - 5, h, shade(th.stone, -0.05), { tex: "stone" });
    merlons(-r - 0.03, -r - 0.03, r + 0.03, r + 0.03, h, 5, shade(th.stone, -0.05));
  } else {
    cyl(0, 0, r, 0, h, th.stone, { lines: true });
    cyl(0, 0, r + 0.03, h - 6, h, shade(th.stone, -0.05), {});
  }
  const win = (z: number, lit = false) => {
    if (sq) {
      winL(r, 0, z, 0.04, 8, "#1b1625", lit);
      winR(r, 0, z, 0.04, 8, "#1b1625", lit);
    } else {
      ell(-r * 14, P(0, 0, z)[1] + r * 14, 1.8, 4, "#1b1625");
      ell(r * 14, P(0, 0, z)[1] + r * 14, 1.6, 4, "#1b1625");
    }
  };
  win(h * 0.4);
  win(h * 0.72, true);
  if (t >= 5) {
    // beacon
    box(-0.1, -0.1, 0.1, 0.1, h, h + 5, "#3a3140");
    const [x, y] = P(0, 0, h + 6);
    G.m.glow.push({ x, y: y - 5, r: 30, col: "#ffb23c" });
    poly([[x - 5, y], [x + 5, y], [x + 3, y - 4], [x - 3, y - 4]], "#4a3a3a");
    poly([[x - 4, y - 3], [x + 4, y - 3], [x, y - 17]], "#ff8a2e", null);
    poly([[x - 2, y - 3], [x + 2, y - 3], [x, y - 11]], "#ffe27a", null);
    G.m.smoke.push({ x, y: y - 18, col: "#555" });
  } else if (t >= 3) {
    roofTop(0, 0, r, h, t === 3 ? 22 : 28, th.roof);
    if (t === 4) flagPole(0.0, 0.0, h + 26, 14, th.banner, 0.9);
  } else {
    roofTop(0, 0, r, h, 18, th.roof);
  }
}

/* ───────── MARKET ───────── */
function stall(u: number, v: number, w: number, d: number, h: number, c1: string, c2: string) {
  const th = G.t;
  box(u - w / 2 + 0.01, v - d / 2 + 0.05, u + w / 2 - 0.01, v + d / 2 - 0.02, 0, 6, th.timber, { tex: "log", top: shade(th.timber, 0.25) });
  // goods
  const cols = [th.banner, th.banner2, th.leaf2, th.crop1];
  for (let k = 0; k < 4; k++) {
    const [x, y] = P(u - w / 2 + 0.05 + (w - 0.1) * (k / 3), v + 0.0, 8);
    ell(x, y, 2.3, 1.7, cols[k % 4], "rgba(0,0,0,.3)", 0.6);
  }
  pillars(u - w / 2, v - d / 2, u + w / 2, v + d / 2, 0, h, shade(th.timber, 0.1));
  const n = 5;
  for (let k = 0; k < n; k++) {
    const a = u - w / 2 - 0.02 + ((w + 0.04) / n) * k;
    const b = a + (w + 0.04) / n;
    poly([P(a, v - d / 2 - 0.02, h + 3), P(b, v - d / 2 - 0.02, h + 3), P(b, v + d / 2 + 0.04, h - 3), P(a, v + d / 2 + 0.04, h - 3)], k % 2 ? c1 : c2, "rgba(20,10,30,.3)", 0.7);
  }
}
function barrel(u: number, v: number) {
  cyl(u, v, 0.045, 0, 8, "#8a5a33", { top: "#a8744a" });
  const [x, y] = P(u, v, 4);
  ell(x, y + 1, 4.1, 1.7, "rgba(0,0,0,0)", "#3a2a1e", 0.8);
}
function crate(u: number, v: number) {
  box(u - 0.045, v - 0.045, u + 0.045, v + 0.045, 0, 7, "#b88a54", { tex: "timber", texCol: "#6b4226" });
}

function market(t: number, _v: number) {
  const th = G.t;
  shadow(42, 18, 0.2);
  const c1 = th.banner;
  const c2 = th.trim;
  if (t === 1) {
    stall(0, 0.02, 0.34, 0.26, 17, c1, c2);
    barrel(0.2, -0.2);
  } else if (t === 2) {
    stall(0.12, -0.2, 0.3, 0.22, 17, c1, c2);
    stall(-0.12, 0.2, 0.3, 0.22, 17, th.banner2, c2);
    barrel(0.28, 0.18);
  } else if (t === 3) {
    stall(0.0, -0.28, 0.34, 0.22, 18, c1, c2);
    stall(-0.26, 0.04, 0.22, 0.3, 18, th.banner2, c2);
    stall(0.12, 0.28, 0.34, 0.22, 19, c1, c2);
    barrel(0.3, -0.05);
    crate(0.34, 0.04);
    crate(-0.3, 0.32);
  } else {
    const big = t === 5;
    const hw = big ? 0.3 : 0.26;
    box(-hw, -0.32, hw, -0.04, 0, big ? 30 : 24, th.wall, { tex: th.style === "timber" ? "timber" : "stone", texCol: th.timber });
    winL(-0.04, -hw * 0.5, big ? 18 : 14, 0.07, 6, th.glass, true);
    winL(-0.04, hw * 0.5, big ? 18 : 14, 0.07, 6, th.glass);
    gable(-hw, -0.32, hw, -0.04, big ? 30 : 24, big ? 16 : 13, 0.04, th.roof, th.wall, "u");
    if (big) {
      cyl(0, -0.18, 0.07, 40, 52, th.wall2, { top: null });
      dome(0, -0.18, 0.09, 52, 8, th.roof2);
      flagPole(-hw + 0.02, -0.3, 30, 16, th.banner, 0.9);
    }
    stall(-0.14, 0.14, 0.3, 0.22, 17, c1, c2);
    stall(0.2, 0.2, 0.26, 0.22, 17, th.banner2, c2);
    barrel(0.38, 0.0);
    crate(-0.38, 0.1);
  }
}

/* ───────── CHAPEL ───────── */
function chapel(t: number, _v: number) {
  const th = G.t;
  shadow(40, 17, 0.22);
  const stone = th.style === "timber" || th.style === "royal" ? th.wall : th.style === "forge" ? th.wall : th.style === "fey" ? th.wall : th.wall;
  const glowCol = th.style === "forge" ? "#ff9a3c" : "#ffe9a8";
  if (t === 1) {
    box(-0.1, -0.1, 0.1, 0.1, 0, 5, th.stone, { tex: "stone" });
    pillars(-0.08, -0.08, 0.08, 0.08, 5, 20, th.stone);
    hip(-0.12, -0.12, 0.12, 0.12, 20, 10, 0.03, th.roof);
    const [x, y] = P(0, 0, 11);
    G.m.glow.push({ x, y, r: 12, col: glowCol });
    ball(x, y, 2.6, glowCol, 0.4, -0.1);
    return;
  }
  const hw = [0, 0, 0.15, 0.17, 0.19, 0.2][t];
  const wh = [0, 0, 17, 22, 26, 30][t];
  const v0 = -0.34;
  const v1 = 0.12;
  box(-hw, v0, hw, v1, 0, wh, stone, { tex: "stone" });
  // buttress lines + tall windows on the visible right face
  for (let k = 0; k < t; k++) winR(hw, v0 + 0.1 + k * 0.11, wh * 0.55, 0.05, wh * 0.45, th.glass, true);
  // transept
  if (t >= 4) {
    box(-0.3, -0.16, 0.3, 0.0, 0, wh, stone, { tex: "stone" });
    winR(0.3, -0.08, wh * 0.55, 0.05, wh * 0.45, th.glass, true);
  }
  gable(-hw, v0, hw, v1, wh, 12 + t, 0.035, th.roof, stone, "v");
  if (t >= 4) gable(-0.3, -0.16, 0.3, 0.0, wh, 10, 0.035, shade(th.roof, 0.05), stone, "u");
  // bell tower at the front
  const tw = [0, 0, 0.09, 0.1, 0.11, 0.13][t];
  const th2 = wh + [0, 0, 12, 18, 26, 36][t];
  box(-tw, v1, tw, v1 + tw * 2, 0, th2, shade(stone, 0.02), { tex: "stone" });
  doorL(v1 + tw * 2, 0, 0.09, 11, DOOR);
  winL(v1 + tw * 2, 0, th2 * 0.62, 0.05, 10, th.glass, true);
  winR(tw, v1 + tw, th2 * 0.62, 0.05, 10, th.glass);
  if (t >= 5) {
    const [x, y] = P(0, v1 + tw * 2, th2 * 0.82);
    G.m.glow.push({ x, y, r: 14, col: th.glass });
    ell(x, y, 5, 5, shade(th.glass, 0.1), "rgba(20,10,30,.5)");
    line([x - 5, y], [x + 5, y], "rgba(20,10,30,.5)", 0.8);
    line([x, y - 5], [x, y + 5], "rgba(20,10,30,.5)", 0.8);
  }
  roofTop(0, v1 + tw, tw * 0.9, th2, 24 + t * 3, th.roof2);
  if (t === 5) {
    [-1, 1].forEach((s) => {
      cyl(s * 0.2, v1 + 0.04, 0.05, 0, wh + 12, stone, { lines: true });
      roofTop(s * 0.2, v1 + 0.04, 0.05, wh + 12, 10, th.roof2);
    });
  }
}

/* ───────── WORKSHOP ───────── */
function work(t: number, _v: number) {
  const th = G.t;
  shadow(42, 18, 0.22);
  switch (th.work) {
    case "windmill": {
      const h1 = [0, 22, 28, 34, 40, 46][t];
      cyl(0, 0, 0.2, 0, h1, th.wall, { lines: false });
      cyl(0, 0, 0.145, h1, h1 + 12, th.wall2, { top: null });
      cone(0, 0, 0.17, h1 + 11, 15, th.roof);
      doorL(0.2 * 0.7, 0.0, 0.08, 9, DOOR);
      const [cx, cy] = P(0, 0, 0);
      ell(cx, cy + 16, 2.2, 3, th.glass, "rgba(0,0,0,.4)");
      G.m.lights.push({ x: cx, y: cy + 16, r: 6 });
      if (t >= 3) {
        box(0.2, 0.18, 0.4, 0.38, 0, 10, th.wall2, { tex: "timber", texCol: th.timber });
        gable(0.2, 0.18, 0.4, 0.38, 10, 7, 0.03, th.roof2, th.wall2, "u");
      }
      const [hx, hy] = P(0, 0.12, h1 + 6);
      G.m.blades = { x: hx, y: hy + 2, r: 20 + t * 4.5, col: "#f6efe0", n: 4 };
      ball(hx, hy + 2, 2.4, "#6b4a2d");
      break;
    }
    case "forge": {
      const nord = th.style === "nordic";
      const wc = nord ? th.wall : th.wall;
      const wh = 16 + t * 3;
      box(-0.3, -0.22, 0.3, 0.22, 0, wh, wc, { tex: nord ? "log" : "stone" });
      // glowing forge mouth / big door
      doorL(0.22, 0.12, 0.17, 12, nord ? DOOR : "#ff8a2e");
      if (!nord) {
        const [x, y] = P(0.12, 0.22, 6);
        G.m.glow.push({ x, y, r: 22, col: "#ff8a2e" });
      }
      winL(0.22, -0.18, wh * 0.6, 0.07, 6, th.glass, true);
      winR(0.3, 0, wh * 0.55, 0.08, 6, th.glass, true);
      gable(-0.3, -0.22, 0.3, 0.22, wh, 9 + t * 1.6, 0.045, th.roof, wc, "u", nord ? "#f4fbff" : undefined);
      chimney(-0.2, -0.1, wh + 2, wh + 14 + t * 3, th.stone, !nord);
      if (t >= 3) chimney(0.12, -0.05, wh + 4, wh + 12 + t * 2, th.stone, !nord);
      if (nord) {
        // log pile
        for (let r = 0; r < 3; r++)
          for (let k = 0; k < 3 - r; k++) {
            const [x, y] = P(0.18 - 0.0, 0.34, 0);
            ell(x - 5 * (2 - r) + k * 10 - 4, y - r * 5 + 1, 4.2, 2.6, "#a8744a", "rgba(0,0,0,.35)", 0.7);
          }
      } else {
        // anvil
        const [x, y] = P(-0.22, 0.34, 0);
        poly([[x - 5, y - 6], [x + 6, y - 6], [x + 3, y - 3], [x + 3, y], [x - 3, y], [x - 3, y - 3]], "#3a3544");
        box(-0.2, 0.3, -0.14, 0.38, 0, 4, "#4a3f55", {});
      }
      if (t >= 4) flagPole(0.28, -0.2, wh + 4, 14, th.banner, 0.8);
      break;
    }
    case "dome": {
      const bh = 16 + t * 3;
      cyl(0, 0, 0.27, 0, bh, th.wall, { top: null });
      cyl(0, 0, 0.285, bh - 3, bh + 1, th.wall2, { top: null });
      doorL(0.27 * 0.7, 0, 0.08, 9, "#7a4b2a");
      winL(0.2, 0.15, bh * 0.5, 0.06, 6, th.glass, true);
      const dh = 20 + t * 3;
      dome(0, 0, 0.255, bh, dh, th.style === "desert" ? shade(th.roof, 0.05) : th.roof);
      // slit + telescope
      const [sx, sy] = P(0, 0, bh + dh * 0.55);
      poly([[sx - 3, sy + 7], [sx + 3, sy + 7], [sx + 2, sy - 12], [sx - 2, sy - 12]], "#1a2a36", null);
      line([sx, sy - 2], [sx + 12, sy - 20], "#c9b27a", 3.2);
      line([sx + 10, sy - 17], [sx + 15, sy - 25], "#f2d98a", 4);
      ball(sx + 15.5, sy - 26, 2.2, "#ffe9a8");
      G.m.glow.push({ x: sx + 15, y: sy - 26, r: 12, col: "#ffe9a8" });
      if (t >= 3) {
        cyl(0.36, 0.12, 0.09, 0, bh * 0.7, th.wall, { top: null });
        dome(0.36, 0.12, 0.1, bh * 0.7, 10, th.roof2);
      }
      if (t >= 5) flagPole(-0.25, -0.2, bh + 4, 16, th.banner, 0.9);
      break;
    }
    case "orb": {
      if (th.style === "fey") {
        // wizard spire: stacked wobbling segments with floating ring and orb
        let z = 0;
        const n = 2 + Math.min(3, t);
        for (let k = 0; k < n; k++) {
          const r = 0.17 - k * 0.022;
          const hh = 20 - k * 1.5;
          const off = Math.sin(k * 1.8) * 0.03;
          cyl(off, 0, r, z, z + hh, k % 2 ? th.wall2 : th.wall, { top: null });
          winL(0.1, off, z + hh * 0.5, 0.05, 5, th.glass, true);
          dome(off, 0, r + 0.025, z + hh - 2, 5, k % 2 ? th.roof : th.roof2);
          z += hh + 2;
        }
        const [x, y] = P(0, 0, z + 12);
        crystal(x, y, 5 + t, 12 + t * 3, th.banner);
        ell(x, y - 8, 12 + t * 1.5, 4, "rgba(0,0,0,0)", th.banner2, 1.5);
      } else {
        // clock tower
        const h = 52 + t * 12;
        const r = 0.15;
        box(-r, -r, r, r, 0, h, th.wall, { tex: "stone" });
        box(-r - 0.03, -r - 0.03, r + 0.03, r + 0.03, h - 6, h, th.trim, {});
        doorL(r, 0, 0.1, 12, DOOR);
        const face = (u: number, vv: number, zz: number, left: boolean) => {
          const [x, y] = left ? P(u, vv, zz) : P(u, vv, zz);
          c2d(x, y, left);
        };
        const c2d = (x: number, y: number, left: boolean) => {
          const c = G.c;
          c.save();
          c.translate(x, y);
          c.transform(1, left ? 0.5 : -0.5, 0, 1, 0, 0);
          c.beginPath();
          c.arc(0, 0, 7.5, 0, 7);
          c.fillStyle = "#fff6dd";
          c.fill();
          c.strokeStyle = th.trim;
          c.lineWidth = 1.6;
          c.stroke();
          c.beginPath();
          c.moveTo(0, 0);
          c.lineTo(0, -5);
          c.moveTo(0, 0);
          c.lineTo(3.4, 1);
          c.strokeStyle = "#2a2433";
          c.lineWidth = 1.1;
          c.stroke();
          c.restore();
        };
        face(0, r, h * 0.78, true);
        face(r, 0, h * 0.78, false);
        winL(r, 0, h * 0.45, 0.05, 8, th.glass, true);
        hip(-r - 0.02, -r - 0.02, r + 0.02, r + 0.02, h, 30, 0.03, th.roof);
        const [x, y] = P(0, 0, h + 30);
        line([x, y], [x, y - 7], th.trim, 1.3);
        ball(x, y - 8, 2.2, th.trim);
        if (t >= 4) flagPole(r, -r, h, 12, th.banner, 0.8);
        if (t >= 3) {
          cyl(-0.28, 0.16, 0.06, 0, h * 0.45, th.wall, { top: null });
          roofTop(-0.28, 0.16, 0.06, h * 0.45, 10, th.roof2);
        }
      }
      break;
    }
  }
}

/* ───────── FARM ───────── */
function farm(t: number, _v: number) {
  const th = G.t;
  const S = 0.44;
  poly([P(-S, -S), P(S, -S), P(S, S), P(-S, S)], shade(th.soil, 0.0), "rgba(0,0,0,.3)", 1);
  poly([P(-S + 0.03, -S + 0.03), P(S - 0.03, -S + 0.03), P(S - 0.03, S - 0.03), P(-S + 0.03, S - 0.03)], shade(th.soil, -0.14), null);
  const rows = 4;
  for (let r = 0; r < rows; r++) {
    const vv = -0.3 + r * 0.2;
    line(P(-0.37, vv, 0), P(0.37, vv, 0), shade(th.soil, -0.3), 1.2);
    for (let k = 0; k < 6; k++) {
      const uu = -0.3 + k * 0.12;
      const [x, y] = P(uu, vv, 0);
      const hh = [0, 2.5, 5, 8, 10, 12][t];
      const col = (r + k) % 3 === 0 ? th.crop2 : th.crop1;
      if (th.style === "royal") {
        ball(x, y - hh * 0.4, 2.2 + t * 0.35, th.leaf);
        if (k % 2 === 0 && t >= 2) ball(x, y - hh * 0.9 - 1.5, 1.1, th.crop2);
      } else if (th.style === "forge") {
        poly([[x - 1.6, y], [x + 1.6, y], [x, y - hh - 2]], col, "rgba(0,0,0,.3)", 0.5);
        if (t >= 3) G.m.glow.push({ x, y: y - hh, r: 5, col: "#ff8a2e" });
      } else if (th.style === "fey") {
        line([x, y], [x, y - hh], th.leaf, 1.2);
        ball(x, y - hh - 1, 1.5 + t * 0.2, col);
        if (t >= 3) G.m.glow.push({ x, y: y - hh, r: 6, col });
      } else if (th.style === "nordic") {
        poly([[x - 1.6, y], [x + 1.6, y], [x, y - hh - 1.5]], col, "rgba(60,100,150,.4)", 0.6);
      } else if (th.style === "desert") {
        line([x, y], [x, y - hh], th.leaf, 1.4);
        ball(x, y - hh - 1, 1.9, col);
      } else {
        line([x, y], [x, y - hh - 1], shade(col, -0.1), 1.3);
        ell(x, y - hh - 2, 1.5, 2.4, col, "rgba(60,30,0,.35)", 0.5);
      }
    }
  }
  if (t >= 4) {
    // hay bales / scarecrow
    box(0.3, -0.38, 0.44, -0.24, 0, 6, "#e0b849", { tex: "plain" });
    box(-0.44, 0.26, -0.3, 0.4, 0, 6, "#e0b849", { tex: "plain" });
  }
  if (t >= 5) {
    box(-0.4, -0.42, -0.06, -0.14, 0, 18, th.style === "forge" ? th.wall : "#b9473a", { tex: "timber", texCol: "#f4e9d0" });
    gable(-0.4, -0.42, -0.06, -0.14, 18, 10, 0.03, th.style === "nordic" ? th.roof : "#6b4a3a", "#b9473a", "u");
  }
  // fence
  for (const [a, b] of [[S, -S], [S, S], [-S, S]] as [number, number][]) {
    const [x, y] = P(a, b, 0);
    if (t >= 2) box(a - 0.014, b - 0.014, a + 0.014, b + 0.014, 0, 6, th.timber, { top: null });
    void x;
    void y;
  }
}

/* ───────── TREES / ROCKS / BUSHES ───────── */
function tree(t: number, v: number) {
  const th = G.t;
  const rnd = mulberry32(v * 31 + 7);
  const s = [0, 0.6, 0.95, 1.3][t];
  shadow(24 * s + 8, 11 * s + 4, 0.2);
  const ox = (rnd() - 0.5) * 8;
  const [bx, by] = [ox * 0.6, 4];
  switch (th.tree) {
    case "oak": {
      const col = v % 5 === 0 ? mix(th.leaf, "#d8913a", 0.55) : v % 4 === 0 ? mix(th.leaf, "#e87fa8", 0.4) : th.leaf;
      poly([[bx - 2.4 * s, by], [bx + 2.4 * s, by], [bx + 1.6 * s, by - 14 * s], [bx - 1.6 * s, by - 14 * s]], th.trunk, EDGE, 0.8);
      const blobs: [number, number, number][] = [[-8, -14, 9], [8, -15, 9], [0, -26, 11], [-3, -17, 11], [6, -22, 8]];
      for (const [a, b, r] of blobs) ball(bx + a * s, by + b * s, r * s, col, 0.28, -0.3);
      if (t >= 3) for (let k = 0; k < 5; k++) ell(bx + (rnd() - 0.5) * 22, by - 16 - rnd() * 16, 1.6, 1.6, "#ff5a5a");
      break;
    }
    case "pine": {
      poly([[bx - 2 * s, by], [bx + 2 * s, by], [bx + 2 * s, by - 8 * s], [bx - 2 * s, by - 8 * s]], th.trunk, EDGE, 0.8);
      const layers = 3 + (t >= 2 ? 1 : 0);
      for (let k = 0; k < layers; k++) {
        const y = by - 6 * s - k * 9 * s;
        const w = (13 - k * 2.6) * s;
        const h = 14 * s;
        poly([[bx - w, y], [bx, y - h], [bx, y]], shade(th.leaf, 0.12), EDGE, 0.8);
        poly([[bx + w, y], [bx, y - h], [bx, y]], shade(th.leaf, -0.2), EDGE, 0.8);
        poly([[bx - w * 0.55, y - h * 0.45], [bx, y - h], [bx + w * 0.55, y - h * 0.45], [bx, y - h * 0.3]], "#f4fbff", null);
      }
      break;
    }
    case "palm": {
      const lean = (rnd() - 0.5) * 10;
      const c = G.c;
      c.beginPath();
      c.moveTo(bx, by);
      c.quadraticCurveTo(bx + lean * 0.3, by - 14 * s, bx + lean, by - 28 * s);
      c.strokeStyle = th.trunk;
      c.lineWidth = 4 * s + 0.5;
      c.lineCap = "round";
      c.stroke();
      c.strokeStyle = "rgba(255,255,255,.18)";
      c.lineWidth = 1;
      c.stroke();
      const tx = bx + lean;
      const ty = by - 28 * s;
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2 + 0.3;
        const dx = Math.cos(a) * 16 * s;
        const dy = Math.sin(a) * 7 * s - 2 * s;
        c.beginPath();
        c.moveTo(tx, ty);
        c.quadraticCurveTo(tx + dx * 0.5, ty + dy * 0.5 - 9 * s, tx + dx, ty + dy + 4 * s);
        c.quadraticCurveTo(tx + dx * 0.5, ty + dy * 0.5 - 4 * s, tx, ty + 1);
        c.fillStyle = k % 2 ? th.leaf : th.leaf2;
        c.fill();
        c.strokeStyle = EDGE;
        c.lineWidth = 0.7;
        c.stroke();
      }
      ball(tx - 1.5, ty + 2, 1.8 * s + 0.4, "#7a4f2d");
      ball(tx + 1.7, ty + 2.4, 1.8 * s + 0.4, "#7a4f2d");
      break;
    }
    case "dead": {
      const c = G.c;
      const segs: [number, number][] = [[0, 0], [-2, -9], [2, -17], [-1, -25]];
      c.beginPath();
      segs.forEach(([a, b], i) => (i ? c.lineTo(bx + a * s, by + b * s) : c.moveTo(bx + a * s, by + b * s)));
      c.strokeStyle = th.trunk;
      c.lineWidth = 4 * s + 0.6;
      c.lineJoin = "round";
      c.lineCap = "round";
      c.stroke();
      const br: [number, number, number, number][] = [[-2, -9, -11, -16], [2, -17, 11, -22], [-1, -25, -8, -33], [-1, -25, 5, -34], [2, -13, 9, -12]];
      br.forEach(([a, b, d, e], i) => {
        if (i > 1 + t) return;
        line([bx + a * s, by + b * s], [bx + d * s, by + e * s], th.trunk, 2.2 * s);
        const ex = bx + d * s;
        const ey = by + e * s;
        ball(ex, ey, 1.6 + t * 0.3, "#ff8a2e", 0.5, 0);
        G.m.glow.push({ x: ex, y: ey, r: 8, col: "#ff7a2f" });
      });
      break;
    }
    case "shroom": {
      const cap = v % 2 ? th.roof : th.roof2;
      const sh = 10 + t * 4;
      const sr = 3 + t;
      poly([[bx - sr, by], [bx + sr, by], [bx + sr * 0.7, by - sh], [bx - sr * 0.7, by - sh]], th.wall, EDGE, 0.8);
      const c = G.c;
      c.beginPath();
      c.ellipse(bx, by - sh, 8 + t * 4.5, 6 + t * 3, 0, Math.PI, 0);
      c.closePath();
      const g = c.createRadialGradient(bx - 4, by - sh - 6, 1, bx, by - sh, 14 + t * 4);
      g.addColorStop(0, shade(cap, 0.35));
      g.addColorStop(0.5, cap);
      g.addColorStop(1, shade(cap, -0.3));
      c.fillStyle = g;
      c.fill();
      c.strokeStyle = EDGE;
      c.stroke();
      for (let k = 0; k < 3 + t; k++) ell(bx + (rnd() - 0.5) * (10 + t * 6), by - sh - 2 - rnd() * (4 + t * 2), 1.7, 1.2, "rgba(255,255,255,.9)");
      G.m.glow.push({ x: bx, y: by - sh, r: 12 + t * 3, col: cap });
      break;
    }
    case "cypress": {
      const c = G.c;
      if (v % 2) {
        poly([[bx - 1.4, by], [bx + 1.4, by], [bx + 1.4, by - 10 * s], [bx - 1.4, by - 10 * s]], th.trunk, EDGE, 0.7);
        ball(bx, by - 17 * s, 9 * s, th.leaf, 0.25, -0.35);
        ball(bx, by - 28 * s, 5.5 * s, th.leaf2, 0.25, -0.3);
      } else {
        c.beginPath();
        c.ellipse(bx, by - 18 * s, 6 * s, 20 * s, 0, 0, Math.PI * 2);
        const g = c.createLinearGradient(bx - 7, 0, bx + 7, 0);
        g.addColorStop(0, shade(th.leaf, 0.2));
        g.addColorStop(0.5, th.leaf);
        g.addColorStop(1, shade(th.leaf, -0.35));
        c.fillStyle = g;
        c.fill();
        c.strokeStyle = EDGE;
        c.stroke();
      }
      box(-0.07, -0.07, 0.07, 0.07, 0, 3, th.stone, {});
      break;
    }
  }
}

function rock(t: number, v: number) {
  const th = G.t;
  const rnd = mulberry32(v * 17 + 3);
  shadow(26, 11, 0.22);
  const base = th.style === "fey" ? th.stone : th.style === "desert" ? shade(th.rock1, 0.1) : th.style === "forge" ? "#4a4150" : th.style === "nordic" ? "#a9b4c8" : "#9c9aa0";
  const n = 2 + (v % 2);
  for (let k = 0; k < n; k++) {
    const x = (k - (n - 1) / 2) * 11 + (rnd() - 0.5) * 4;
    const w = 9 + rnd() * 5;
    const h = 8 + rnd() * 7 + k * 0.5;
    if (th.style === "fey") {
      crystal(x, 5, 4.5 + rnd() * 2, 14 + rnd() * 12 + t * 2, k % 2 ? th.banner : th.banner2);
      continue;
    }
    poly([[x - w, 4], [x - w * 0.7, 4 - h * 0.7], [x - w * 0.1, 4 - h], [x + w * 0.6, 4 - h * 0.75], [x + w, 4]], base);
    poly([[x + w * 0.1, 4], [x - w * 0.1, 4 - h], [x + w * 0.6, 4 - h * 0.75], [x + w, 4]], shade(base, -0.22), null);
    poly([[x - w * 0.7, 4 - h * 0.7], [x - w * 0.1, 4 - h], [x + w * 0.1, 4 - h * 0.6]], shade(base, 0.3), null);
    if (th.style === "forge" && k === 0) {
      line([x - 2, 3], [x + 1, 4 - h * 0.7], "#ff7a2f", 1.4);
      G.m.glow.push({ x, y: 4 - h * 0.4, r: 9, col: "#ff7a2f" });
    }
    if (th.style === "nordic") poly([[x - w * 0.6, 4 - h * 0.78], [x - w * 0.1, 4 - h - 0.5], [x + w * 0.55, 4 - h * 0.8], [x, 4 - h * 0.7]], "#fff", null);
  }
}

function bush(t: number, v: number) {
  const th = G.t;
  const rnd = mulberry32(v * 13 + 5);
  shadow(22, 9, 0.18);
  const n = 3;
  for (let k = 0; k < n; k++) {
    const x = (k - 1) * 8 + (rnd() - 0.5) * 3;
    const col = th.style === "forge" ? "#3d313f" : th.style === "nordic" ? "#4f9a8b" : th.style === "desert" ? th.leaf : k % 2 ? th.leaf : th.leaf2;
    ball(x, 2 - (k === 1 ? 4 : 0), 6.5 - (k === 1 ? 0 : 0.8) + t * 0.5, col, 0.28, -0.3);
  }
  const fl = [th.banner, th.banner2, th.crop2, "#ffffff"];
  for (let k = 0; k < 4 + t; k++) {
    const x = (rnd() - 0.5) * 22;
    const y = -3 - rnd() * 8;
    ell(x, y, 1.4, 1.4, fl[k % 4]);
    if (th.style === "forge") G.m.glow.push({ x, y, r: 5, col: "#ff7a2f" });
  }
  if (th.style === "fey") G.m.glow.push({ x: 0, y: -6, r: 14, col: th.glass });
}

const BUILD: Partial<Record<Kind, (t: number, v: number) => void>> = { house, keep, tower, market, chapel, work, farm, tree, rock, bush };

/* ───────── cache ───────── */
const cache = new Map<string, Sprite>();
let scratch: HTMLCanvasElement | null = null;
let sctx: CanvasRenderingContext2D | null = null;
export let spriteCount = 0;

export function getSprite(ti: number, kind: Kind, tier: number, variant: number, create = true): Sprite | null {
  const fn = BUILD[kind];
  if (!fn) return null;
  const vv = kind === "keep" ? 0 : variant % 4;
  const key = `${ti}|${kind}|${tier}|${vv}`;
  const hit = cache.get(key);
  if (hit) return hit;
  if (!create) return null;
  if (!scratch) {
    scratch = document.createElement("canvas");
    scratch.width = Math.ceil(SW * SS);
    scratch.height = Math.ceil(SH * SS);
    sctx = scratch.getContext("2d", { willReadFrequently: true })!;
  }
  const c = sctx!;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, scratch.width, scratch.height);
  c.setTransform(SS, 0, 0, SS, AX * SS, AY * SS);
  G.c = c;
  G.t = THEMES[ti] as Theme;
  G.m = newMeta();
  c.lineJoin = "round";
  fn(tier, vv);
  c.setTransform(1, 0, 0, 1, 0, 0);
  // crop to content
  const W = scratch.width;
  const H = scratch.height;
  const data = c.getImageData(0, 0, W, H).data;
  let x0 = W;
  let x1 = 0;
  let y0 = H;
  let y1 = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (data[(y * W + x) * 4 + 3] > 6) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < x0) {
    x0 = 0;
    x1 = 1;
    y0 = 0;
    y1 = 1;
  }
  x0 = Math.max(0, x0 - 1);
  y0 = Math.max(0, y0 - 1);
  x1 = Math.min(W - 1, x1 + 1);
  y1 = Math.min(H - 1, y1 + 1);
  const cv = document.createElement("canvas");
  cv.width = x1 - x0 + 1;
  cv.height = y1 - y0 + 1;
  cv.getContext("2d")!.drawImage(scratch, x0, y0, cv.width, cv.height, 0, 0, cv.width, cv.height);
  const sp: Sprite = { cv, ox: (x0 - AX * SS) / SS, oy: (y0 - AY * SS) / SS, w: cv.width / SS, h: cv.height / SS, meta: G.m };
  cache.set(key, sp);
  spriteCount = cache.size;
  return sp;
}

export function clearSprites() {
  cache.clear();
  spriteCount = 0;
}
