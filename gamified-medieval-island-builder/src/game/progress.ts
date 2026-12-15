import { MAX_ISLANDS } from "./themes";
import type { IslandInput } from "./engine";
import { playerLevel, xpForPlayer } from "./world";

export type Progress = { islands: IslandInput[] };

export const INITIAL: Progress = { islands: [{ lectures: 1, xp: 45 }] };
const KEY = "realmwright.progress.v1";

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

export const withLecture = (p: Progress, i: number, xp = LECTURE_XP): Progress => ({
  islands: p.islands.map((s, k) => (k === i ? { lectures: s.lectures + 1, xp: s.xp + xp } : s)),
});
export const withXp = (p: Progress, i: number, xp: number): Progress => ({
  islands: p.islands.map((s, k) => (k === i ? { ...s, xp: s.xp + xp } : s)),
});
export const withLectures = (p: Progress, i: number, n: number, xpEach = LECTURE_XP): Progress => ({
  islands: p.islands.map((s, k) => (k === i ? { lectures: s.lectures + n, xp: s.xp + n * xpEach } : s)),
});
export const withNewIsland = (p: Progress): Progress => (p.islands.length >= MAX_ISLANDS ? p : { islands: [...p.islands, { lectures: 1, xp: LECTURE_XP }] });
export const empire = (): Progress => ({
  islands: [
    { lectures: 34, xp: 7400 },
    { lectures: 28, xp: 5200 },
    { lectures: 24, xp: 4300 },
    { lectures: 30, xp: 5600 },
    { lectures: 22, xp: 3500 },
    { lectures: 26, xp: 4700 },
  ],
});
