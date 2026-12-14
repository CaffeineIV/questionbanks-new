export const HW = 34;
export const HH = 17;

const rgbCache = new Map<string, [number, number, number]>();
export function rgb(h: string): [number, number, number] {
  let c = rgbCache.get(h);
  if (!c) {
    let s = h.replace("#", "");
    if (s.length === 3) s = s.split("").map((x) => x + x).join("");
    const n = parseInt(s, 16);
    c = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    rgbCache.set(h, c);
  }
  return c;
}

const hx = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
const mixCache = new Map<string, string>();
export function mix(a: string, b: string, t: number): string {
  const q = Math.round(Math.max(0, Math.min(1, t)) * 50);
  const k = a + b + q;
  let r = mixCache.get(k);
  if (!r) {
    const A = rgb(a);
    const B = rgb(b);
    const f = q / 50;
    r = "#" + hx(A[0] + (B[0] - A[0]) * f) + hx(A[1] + (B[1] - A[1]) * f) + hx(A[2] + (B[2] - A[2]) * f);
    mixCache.set(k, r);
  }
  return r;
}
export const shade = (c: string, a: number) => (a >= 0 ? mix(c, "#ffffff", a) : mix(c, "#000000", -a));
export const rgba = (c: string, a: number) => {
  const [r, g, b] = rgb(c);
  return `rgba(${r},${g},${b},${a})`;
};
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const easeOutBack = (t: number) => {
  const c1 = 1.9;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};
export const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
