import { MAX_ISLANDS } from "./themes";
import type { IslandInput } from "./engine";
import { playerLevel, xpForPlayer } from "./world";

export type Progress = { islands: IslandInput[] };

export const INITIAL: Progress = { islands: [{ lectures: 0, xp: 0 }] };
const KEY = "realmwright.progress.v2";

export function load(): Progress {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return INITIAL;
    const p = JSON.parse(raw) as Progress;
    if (!p.islands?.length || p.islands.length > MAX_ISLANDS) return INITIAL;
    return p;
  } catch {
    return INITIAL;
  }
}
export function save(p: Progress) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* ignore */
  }
}

export const LECTURE_XP = 45;
export const totalXp = (p: Progress) => p.islands.reduce((a, b) => a + b.xp, 0);
export const totalLectures = (p: Progress) => p.islands.reduce((a, b) => a + b.lectures, 0);

export function levelInfo(total: number) {
  const level = playerLevel(total);
  const cur = xpForPlayer(level);
  const next = xpForPlayer(level + 1);
  return { level, cur, next, into: total - cur, need: next - cur, pct: (total - cur) / (next - cur) };
}

const map = (p: Progress, i: number, f: (s: IslandInput) => IslandInput): Progress => ({ islands: p.islands.map((s, k) => (k === i ? f(s) : s)) });
export const withLecture = (p: Progress, i: number, xp = LECTURE_XP) => map(p, i, (s) => ({ lectures: s.lectures + 1, xp: s.xp + xp }));
export const withLectures = (p: Progress, i: number, n: number) => map(p, i, (s) => ({ lectures: s.lectures + n, xp: s.xp + n * LECTURE_XP }));
export const withXp = (p: Progress, i: number, xp: number) => map(p, i, (s) => ({ ...s, xp: s.xp + xp }));
export const withNewIsland = (p: Progress): Progress => (p.islands.length >= MAX_ISLANDS ? p : { islands: [...p.islands, { lectures: 1, xp: LECTURE_XP }] });
export const empire = (): Progress => ({
  islands: [
    { lectures: 48, xp: 4800 },
    { lectures: 46, xp: 4500 },
    { lectures: 47, xp: 4600 },
    { lectures: 45, xp: 4400 },
    { lectures: 46, xp: 4500 },
    { lectures: 48, xp: 4700 },
  ],
});
