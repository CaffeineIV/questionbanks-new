/* Castle roofs that read as ARCHITECTURE instead of party hats.
   - spire():   round tower cap. Concave (flared) profile, overhanging eave, tile courses that follow the curve,
                lucarne dormers, gilded finial, optional snow + icicles.
   - steeple(): square tower cap. Four concave hips, flared eaves, dormers, snow / icicles / iron spikes.
   - corbelRing(): machicolated gallery that a round cap sits on (stone corbels under a projecting parapet). */
import { HX, HY, OUT, P, anchor, cyl, line, poly, ctxState, box, type Pt } from "./prims";
import { shade } from "./util";

const G = () => ctxState.g;
const TH = () => ctxState.T;

export type RoofO = {
  trim?: string;
  /** profile exponent: 1 = straight cone, 2+ = elegant needle */
  k?: number;
  /** how far the eave kicks outwards */
  kick?: number;
  finial?: boolean;
  fin?: string;
  dormers?: number;
  snow?: boolean;
  icicles?: boolean;
  spikes?: boolean;
  over?: number;
};

function dormer(x: number, y: number, s: 1 | -1, col: string, glass: string) {
  const w = 3;
  const bl: Pt = [x - w, y - s * w * 0.5];
  const br: Pt = [x + w, y + s * w * 0.5];
  const tl: Pt = [bl[0], bl[1] - 6];
  const tr: Pt = [br[0], br[1] - 6];
  // cheeks
  poly([[bl[0] - 1, bl[1] + 0.6], [br[0] + 1, br[1] + 0.6], [br[0] + 1, br[1] - 5.4], [bl[0] - 1, bl[1] - 5.4]], shade(col, -0.35), "rgba(20,8,8,.5)", 0.7);
  poly([bl, br, tr, tl], glass, "rgba(30,18,10,.85)", 0.9);
  line([x, y - 6], [x, y], "rgba(30,18,10,.7)", 0.6);
  // little gable
  const ap: Pt = [x, (tl[1] + tr[1]) / 2 - 5.6];
  poly([[tl[0] - 1.6, tl[1] + 0.2], [tr[0] + 1.6, tr[1] + 0.2], ap], shade(col, 0.12), OUT, 0.9);
  line([tl[0] - 1.6, tl[1] + 0.2], ap, shade(col, 0.42), 0.8);
  anchor({ t: "glow", x, y: y - 3, s: 7, c: glass.startsWith("#") ? glass : "#ffd98a" });
}

function finial(x: number, y: number, col: string, tall = 8) {
  const g = G();
  line([x, y + 1], [x, y - tall], col, 1.3);
  g.fillStyle = col;
  g.strokeStyle = "rgba(34,20,30,.6)";
  g.lineWidth = 0.7;
  g.beginPath();
  g.arc(x, y - 0.5, 2.1, 0, 7);
  g.fill();
  g.stroke();
  g.fillStyle = shade(col, 0.35);
  g.beginPath();
  g.arc(x, y - tall, 1.5, 0, 7);
  g.fill();
  g.stroke();
}

/* ───────── round tower cap ───────── */
export function spire(ci: number, cj: number, r: number, z: number, h: number, col: string, o: RoofO = {}) {
  const g = G();
  const th = TH();
  const [cx, cy] = P(ci, cj, z);
  const rx = r * HX * 1.4142;
  const ry = r * HY * 1.4142;
  const k = o.k ?? 1.7;
  const kick = o.kick ?? 0.17;
  const R = (t: number) => Math.pow(1 - t, k) + kick * Math.pow(Math.max(0, 1 - t / 0.15), 2);
  const R0 = R(0);
  const N = 30;
  const body = () => {
    g.beginPath();
    g.moveTo(cx - rx * R0, cy);
    for (let n = 1; n <= N; n++) {
      const t = n / N;
      g.lineTo(cx - rx * R(t), cy - h * t);
    }
    for (let n = N - 1; n >= 0; n--) {
      const t = n / N;
      g.lineTo(cx + rx * R(t), cy - h * t);
    }
    g.ellipse(cx, cy, rx * R0, ry * R0, 0, 0, Math.PI, false);
    g.closePath();
  };
  // shadow cast on the tower wall just under the eave
  g.beginPath();
  g.ellipse(cx, cy + 3, rx * 0.92, ry * 0.92, 0, 0.1, Math.PI - 0.1);
  g.strokeStyle = "rgba(0,0,0,.26)";
  g.lineWidth = 3;
  g.stroke();

  const gr = g.createLinearGradient(cx - rx * R0, 0, cx + rx * R0, 0);
  gr.addColorStop(0, shade(col, 0.24));
  gr.addColorStop(0.42, col);
  gr.addColorStop(1, shade(col, -0.38));
  body();
  g.fillStyle = gr;
  g.fill();
  g.save();
  body();
  g.clip();
  const rnd = ctxState.rnd;
  const rows = Math.max(4, Math.round(h / 4.6));
  g.lineJoin = "round";
  for (let q = 0; q < rows; q++) {
    const t0 = q / rows, t1 = (q + 1) / rows;
    const r0 = R(t0), r1 = R(t1);
    const y0 = cy - h * t0, y1 = cy - h * t1;
    const Kc = Math.max(3, Math.round((Math.PI * rx * r0) / 5));
    const off = q % 2 ? 0.5 : 0;
    // per-tile tint
    for (let m = -1; m < Kc; m++) {
      if (rnd() > 0.2) continue;
      const a = clampPi(((m + off) / Kc) * Math.PI), b = clampPi(((m + 1 + off) / Kc) * Math.PI);
      if (b - a < 0.02) continue;
      g.beginPath();
      g.moveTo(cx + rx * r0 * Math.cos(a), y0 + ry * r0 * Math.sin(a));
      g.lineTo(cx + rx * r0 * Math.cos(b), y0 + ry * r0 * Math.sin(b));
      g.lineTo(cx + rx * r1 * Math.cos(b), y1 + ry * r1 * Math.sin(b));
      g.lineTo(cx + rx * r1 * Math.cos(a), y1 + ry * r1 * Math.sin(a));
      g.closePath();
      g.fillStyle = rnd() < 0.5 ? "rgba(255,255,255,.12)" : "rgba(0,0,0,.11)";
      g.fill();
    }
    g.beginPath();
    for (let m = 0; m <= Kc; m++) {
      const a = ((m + off) / Kc) * Math.PI;
      if (a > Math.PI) continue;
      g.moveTo(cx + rx * r0 * Math.cos(a), y0 + ry * r0 * Math.sin(a));
      g.lineTo(cx + rx * r1 * Math.cos(a), y1 + ry * r1 * Math.sin(a));
    }
    g.strokeStyle = "rgba(20,8,8,.26)";
    g.lineWidth = 0.7;
    g.stroke();
    if (q > 0) {
      g.beginPath();
      g.ellipse(cx, y0, rx * r0, ry * r0, 0, 0, Math.PI, false);
      g.strokeStyle = "rgba(20,8,8,.36)";
      g.lineWidth = 0.9;
      g.stroke();
      g.beginPath();
      g.ellipse(cx, y0 - 1.1, rx * r0, ry * r0, 0, 0.05, Math.PI - 0.05, false);
      g.strokeStyle = "rgba(255,255,255,.15)";
      g.lineWidth = 0.7;
      g.stroke();
    }
  }
  // sheen
  const sg = g.createLinearGradient(cx - rx * R0, 0, cx + rx * 0.15, 0);
  sg.addColorStop(0, "rgba(255,255,255,.26)");
  sg.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = sg;
  g.fillRect(cx - rx * R0 - 2, cy - h - 2, rx * 1.3, h + ry * R0 + 4);
  // snow cap with a wavy lower rim
  if (o.snow ?? th.snow) {
    const tS = 0.5;
    const rr = R(tS);
    const yS = cy - h * tS;
    g.beginPath();
    for (let n = 0; n <= 24; n++) {
      const a = (n / 24) * Math.PI;
      const x = cx + rx * rr * Math.cos(a);
      const y = yS + ry * rr * Math.sin(a) + 1.6 * Math.sin(a * 6) + 1.2;
      n ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.lineTo(cx - rx * 2, yS);
    g.lineTo(cx - rx * 2, cy - h - 4);
    g.lineTo(cx + rx * 2, cy - h - 4);
    g.lineTo(cx + rx * 2, yS);
    g.closePath();
    const sn = g.createLinearGradient(cx - rx, 0, cx + rx, 0);
    sn.addColorStop(0, "#ffffff");
    sn.addColorStop(0.6, "#eaf5fd");
    sn.addColorStop(1, "#c4dcee");
    g.fillStyle = sn;
    g.fill();
    g.strokeStyle = "rgba(110,150,185,.55)";
    g.lineWidth = 0.8;
    g.stroke();
  }
  g.restore();
  body();
  g.strokeStyle = OUT;
  g.lineWidth = 1;
  g.stroke();

  // eave: fascia + gilded trim
  g.beginPath();
  g.ellipse(cx, cy, rx * R0, ry * R0, 0, 0.03, Math.PI - 0.03);
  g.strokeStyle = shade(col, -0.5);
  g.lineWidth = 2;
  g.stroke();
  if (o.trim) {
    g.beginPath();
    g.ellipse(cx, cy - 1.5, rx * R0 * 0.985, ry * R0 * 0.985, 0, 0.05, Math.PI - 0.05);
    g.strokeStyle = o.trim;
    g.lineWidth = 1.2;
    g.stroke();
  }
  // icicles
  if ((o.icicles ?? true) && (o.snow ?? th.snow)) {
    for (let n = 0; n < 11; n++) {
      const a = (0.12 + (n / 10) * 0.76) * Math.PI;
      const x = cx + rx * R0 * Math.cos(a);
      const y = cy + ry * R0 * Math.sin(a) + 0.8;
      const len = 2.4 + rnd() * 3.6;
      poly([[x - 1.1, y], [x + 1.1, y], [x, y + len]], "#eaf7ff", "rgba(80,120,160,.55)", 0.6);
    }
  }
  // lucarne dormers
  const nd = o.dormers ?? 0;
  if (nd > 0 && h >= 34) {
    const t = 0.3;
    const rr = R(t);
    const angs = nd >= 2 ? [0.3, 0.7] : [0.5];
    for (const a of angs) {
      const ang = a * Math.PI;
      const x = cx + rx * rr * Math.cos(ang);
      const y = cy - h * t + ry * rr * Math.sin(ang);
      dormer(x, y, a < 0.5 ? -1 : a > 0.5 ? 1 : 1, col, th.glass);
    }
  }
  if (o.finial !== false) finial(cx, cy - h, o.fin ?? "#e8b94a", Math.min(9, 5 + h * 0.07));
}
const clampPi = (a: number) => Math.max(0, Math.min(Math.PI, a));

/* ───────── square tower cap ───────── */
export function steeple(i0: number, j0: number, i1: number, j1: number, z: number, h: number, col: string, o: RoofO = {}) {
  const g = G();
  const th = TH();
  const ci = (i0 + i1) / 2, cj = (j0 + j1) / 2;
  const ov = o.over ?? 0.08;
  const k = o.k ?? 1.55;
  const kick = o.kick ?? 0.2;
  const S = (t: number) => Math.pow(1 - t, k) + kick * Math.pow(Math.max(0, 1 - t / 0.15), 2);
  const ex = (i1 - i0) / 2 + ov, ey = (j1 - j0) / 2 + ov;
  const pt = (sa: number, sb: number, t: number): Pt => {
    const s = S(t);
    return P(ci + sa * ex * s, cj + sb * ey * s, z + h * t);
  };
  const N = 26;
  const edge = (sa: number, sb: number) => Array.from({ length: N + 1 }, (_, n) => pt(sa, sb, n / N));
  const eD = edge(-1, 1), eC = edge(1, 1), eB = edge(1, -1);
  const lp = (a: Pt, b: Pt, u: number): Pt => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
  const rnd = ctxState.rnd;
  const snow = o.snow ?? th.snow;

  // shadow under the eave on the walls
  poly([eD[0], eC[0], [eC[0][0], eC[0][1] + 3.4], [eD[0][0], eD[0][1] + 3.4]], "rgba(0,0,0,.24)", null);
  poly([eC[0], eB[0], [eB[0][0], eB[0][1] + 3.4], [eC[0][0], eC[0][1] + 3.4]], "rgba(0,0,0,.30)", null);

  const face = (e1: Pt[], e2: Pt[], s1: [number, number], s2: [number, number], c: string, hiL: number) => {
    const path = () => {
      g.beginPath();
      g.moveTo(e1[0][0], e1[0][1]);
      g.lineTo(e2[0][0], e2[0][1]);
      for (let n = 1; n <= N; n++) g.lineTo(e2[n][0], e2[n][1]);
      for (let n = N - 1; n >= 0; n--) g.lineTo(e1[n][0], e1[n][1]);
      g.closePath();
    };
    path();
    g.fillStyle = c;
    g.fill();
    g.save();
    path();
    g.clip();
    const rows = Math.max(4, Math.round(h / 4.6));
    for (let q = 0; q < rows; q++) {
      const t0 = q / rows, t1 = (q + 1) / rows;
      const a0 = pt(s1[0], s1[1], t0), b0 = pt(s2[0], s2[1], t0);
      const a1 = pt(s1[0], s1[1], t1), b1 = pt(s2[0], s2[1], t1);
      const len = Math.hypot(b0[0] - a0[0], b0[1] - a0[1]);
      const K = Math.max(2, Math.round(len / 5.4));
      const off = q % 2 ? 0.5 : 0;
      for (let m = -1; m < K; m++) {
        if (rnd() > 0.2) continue;
        const u0 = Math.max(0, (m + off) / K), u1 = Math.min(1, (m + 1 + off) / K);
        if (u1 - u0 < 0.05) continue;
        g.beginPath();
        const p0 = lp(a0, b0, u0), p1 = lp(a0, b0, u1), p2 = lp(a1, b1, u1), p3 = lp(a1, b1, u0);
        g.moveTo(p0[0], p0[1]);
        g.lineTo(p1[0], p1[1]);
        g.lineTo(p2[0], p2[1]);
        g.lineTo(p3[0], p3[1]);
        g.closePath();
        g.fillStyle = rnd() < 0.5 ? "rgba(255,255,255,.12)" : "rgba(0,0,0,.11)";
        g.fill();
      }
      g.beginPath();
      for (let m = 0; m <= K; m++) {
        const u = (m + off) / K;
        if (u > 1) continue;
        const p = lp(a0, b0, u), p2 = lp(a1, b1, u);
        g.moveTo(p[0], p[1]);
        g.lineTo(p2[0], p2[1]);
      }
      g.strokeStyle = "rgba(20,8,8,.26)";
      g.lineWidth = 0.7;
      g.stroke();
      if (q > 0) {
        g.beginPath();
        g.moveTo(a0[0], a0[1]);
        g.lineTo(b0[0], b0[1]);
        g.strokeStyle = "rgba(20,8,8,.36)";
        g.lineWidth = 0.9;
        g.stroke();
        g.beginPath();
        g.moveTo(a0[0], a0[1] - 1.1);
        g.lineTo(b0[0], b0[1] - 1.1);
        g.strokeStyle = "rgba(255,255,255,.14)";
        g.lineWidth = 0.7;
        g.stroke();
      }
    }
    g.fillStyle = `rgba(255,255,255,${hiL})`;
    path();
    g.fill();
    if (snow) {
      const tS = 0.48;
      const a = pt(s1[0], s1[1], tS), b = pt(s2[0], s2[1], tS);
      g.beginPath();
      g.moveTo(a[0], a[1]);
      for (let n = 1; n <= 12; n++) {
        const p = lp(a, b, n / 12);
        g.lineTo(p[0], p[1] + 1.4 * Math.sin((n / 12) * Math.PI * 5) + 1.3);
      }
      const ia = Math.round(tS * N);
      for (let n = ia; n <= N; n++) g.lineTo(e2[n][0], e2[n][1]);
      for (let n = N; n >= ia; n--) g.lineTo(e1[n][0], e1[n][1]);
      g.closePath();
      g.fillStyle = c === col ? "#f8fcff" : "#d3e6f5";
      g.fill();
      g.strokeStyle = "rgba(110,150,185,.55)";
      g.lineWidth = 0.8;
      g.stroke();
    }
    g.restore();
    path();
    g.strokeStyle = OUT;
    g.lineWidth = 1;
    g.lineJoin = "round";
    g.stroke();
  };
  face(eD, eC, [-1, 1], [1, 1], col, 0.06);
  face(eC, eB, [1, 1], [1, -1], shade(col, -0.24), 0);
  // glossy hip along the front arris
  g.beginPath();
  g.moveTo(eC[0][0], eC[0][1]);
  for (let n = 1; n <= N; n++) g.lineTo(eC[n][0], eC[n][1]);
  g.strokeStyle = shade(col, 0.45);
  g.lineWidth = 1.3;
  g.lineCap = "round";
  g.stroke();
  // fascia boards
  const fas = o.trim ?? shade(col, -0.52);
  line(eD[0], eC[0], fas, 2);
  line(eC[0], eB[0], shade(fas, -0.15), 2);
  // icicles
  if ((o.icicles ?? true) && snow) {
    for (const [a, b] of [[eD[0], eC[0]], [eC[0], eB[0]]] as [Pt, Pt][]) {
      for (let n = 1; n < 9; n++) {
        const p = lp(a, b, n / 9);
        const len = 2.4 + rnd() * 3.8;
        poly([[p[0] - 1.1, p[1] + 1], [p[0] + 1.1, p[1] + 1], [p[0], p[1] + 1 + len]], "#eaf7ff", "rgba(80,120,160,.55)", 0.6);
      }
    }
  }
  // iron spikes on the eave corners
  if (o.spikes) {
    for (const [p, s] of [[eD[0], 0.8], [eC[0], 1], [eB[0], 0.8]] as [Pt, number][]) {
      poly([[p[0] - 2 * s, p[1] + 1], [p[0] + 2 * s, p[1] + 1], [p[0], p[1] - 8 * s]], "#2c2630", OUT, 0.8);
      line([p[0], p[1] - 8 * s], [p[0] - 0.4, p[1] - 5 * s], "rgba(255,170,90,.8)", 0.8);
    }
  }
  // dormers
  const nd = o.dormers ?? 0;
  if (nd > 0 && h >= 34) {
    const t = 0.3;
    const a = lp(pt(-1, 1, t), pt(1, 1, t), 0.5);
    dormer(a[0], a[1], 1, col, th.glass);
    if (nd > 1) {
      const b = lp(pt(1, 1, t), pt(1, -1, t), 0.5);
      dormer(b[0], b[1], -1, shade(col, -0.24), th.glass);
    }
  }
  if (o.finial !== false) {
    const a = pt(0, 0, 1);
    finial(a[0], a[1], o.fin ?? "#e8b94a", Math.min(9, 5 + h * 0.07));
  }
}

/* ───────── machicolated gallery under a round cap ───────── */
export function corbelRing(ci: number, cj: number, r: number, z: number, col: string) {
  const g = G();
  const r1 = r * 1.16;
  // ring at z-2 .. z+2, corbels hang under it
  cyl(ci, cj, r1, z - 2, z + 2, shade(col, 0.04), { top: shade(col, 0.18) });
  const [cx, cy] = P(ci, cj, z - 2);
  const rx = r1 * HX * 1.4142, ry = r1 * HY * 1.4142;
  const K = Math.max(6, Math.round((Math.PI * rx) / 4.4));
  for (let m = 0; m < K; m++) {
    const a = ((m + 0.5) / K) * Math.PI;
    const x = cx + rx * Math.cos(a), y = cy + ry * Math.sin(a);
    g.fillStyle = shade(col, -0.18 - 0.14 * (m / K));
    g.fillRect(x - 1.1, y - 0.2, 2.2, 3.4);
    g.fillStyle = "rgba(0,0,0,.22)";
    g.fillRect(x + 0.2, y - 0.2, 0.9, 3.4);
  }
  // dark arched openings between corbels
  g.beginPath();
  g.ellipse(cx, cy + 1.2, rx * 0.985, ry * 0.985, 0, 0.1, Math.PI - 0.1);
  g.strokeStyle = "rgba(20,12,18,.35)";
  g.lineWidth = 1;
  g.stroke();
}

/** small stone cornice that a square cap sits on */
export function cornice(ci: number, cj: number, r: number, z: number, col: string) {
  const e = r * 1.14;
  box(ci - e, cj - e, ci + e, cj + e, z - 1.5, z + 2, col, { stroke: "rgba(28,20,38,.35)" });
}
void HY;
