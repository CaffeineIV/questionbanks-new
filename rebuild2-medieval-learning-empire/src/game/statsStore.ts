/* Tiny external store so the 0.6s FPS ticks only re-render the widgets that show them (not the whole app). */
import { useSyncExternalStore } from "react";
import type { Stats } from "./engine";

let cur: Stats | null = null;
const subs = new Set<() => void>();
export function pushStats(s: Stats) {
  if (cur && cur.fps === s.fps && cur.buildings === s.buildings && cur.drawn === s.drawn && cur.quality === s.quality && cur.tiles === s.tiles) return;
  cur = s;
  subs.forEach((f) => f());
}
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => void subs.delete(f);
};
export function useStat<T>(pick: (s: Stats | null) => T): T {
  return useSyncExternalStore(subscribe, () => pick(cur));
}
