import type { TileLike } from "./world";

export type TileDTO = TileLike;

export type StudentDTO = {
  id: number;
  name: string;
  color: string;
  startCourse: string;
  xp: number;
  coins: number;
  level: number;
  levelXp: number; // xp into current level
  levelSpan: number; // xp needed for this level
  lessonsDone: number;
};

export type WorldState = {
  student: StudentDTO;
  tiles: TileDTO[];
  completed: string[];
};

export type GameEvent =
  | { type: "discover"; island: string }
  | { type: "grow"; island: string; tiles: number }
  | { type: "level"; level: number }
  | { type: "mastery"; island: string }
  | { type: "unlock"; building: string };

export type ActionResult = { state: WorldState; events: GameEvent[] };
export type StudentSummary = StudentDTO & { islands: number; tileCount: number };
