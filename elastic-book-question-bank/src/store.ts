import { useSyncExternalStore } from "react";
import { BANKS, bankQuestions, hash } from "./data";

export interface StoreState {
  answers: Record<string, "c" | "w">;
  saved: string[];
}

const KEY = "qb-progress-v1";

function seed(): StoreState {
  // Demo progress so the progress UI has something to show on first visit.
  const pct = [38, 14, 0, 24, 62, 6, 0, 33];
  const answers: StoreState["answers"] = {};
  BANKS.forEach((b, i) => {
    for (const q of bankQuestions(b)) {
      if (hash("seed" + q.id) % 100 < pct[i % pct.length]) {
        answers[q.id] = hash("w" + q.id) % 100 < 26 ? "w" : "c";
      }
    }
  });
  return { answers, saved: [] };
}

function load(): StoreState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as StoreState;
  } catch {
    /* ignore */
  }
  return seed();
}

let state: StoreState = load();
const subs = new Set<() => void>();

function commit(next: StoreState) {
  state = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* ignore */
  }
  subs.forEach((f) => f());
}

export function record(id: string, correct: boolean) {
  commit({ ...state, answers: { ...state.answers, [id]: correct ? "c" : "w" } });
}
export function toggleSaved(id: string) {
  const has = state.saved.includes(id);
  commit({ ...state, saved: has ? state.saved.filter((x) => x !== id) : [...state.saved, id] });
}
export function resetProgress() {
  commit({ answers: {}, saved: [] });
}
export function useStore() {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => state,
  );
}
