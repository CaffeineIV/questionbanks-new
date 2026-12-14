import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { completions, students, tiles } from "@/db/schema";
import { ALL_LESSONS, COURSES, REWARD, courseById, levelFromXp, lessonById, xpForLevel } from "./curriculum";
import type { ActionResult, GameEvent, StudentDTO, StudentSummary, TileDTO, WorldState } from "./types";
import {
  BUILDINGS,
  Grid,
  TileLike,
  bestFreeTile,
  buildingById,
  discoverIsland,
  expandCost,
  frontier,
  growTiles,
  hash2,
  key,
  landOf,
  refund,
  toGrid,
} from "./world";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Runner = Tx | typeof db;

export class GameError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

function toDTO(row: typeof students.$inferSelect, lessonsDone: number): StudentDTO {
  const level = levelFromXp(row.xp);
  const base = xpForLevel(level);
  return {
    id: row.id,
    name: row.name,
    color: row.color,
    startCourse: row.startCourse,
    xp: row.xp,
    coins: row.coins,
    level,
    levelXp: row.xp - base,
    levelSpan: xpForLevel(level + 1) - base,
    lessonsDone,
  };
}

async function readTiles(r: Runner, studentId: number): Promise<TileDTO[]> {
  const rows = await r.select().from(tiles).where(eq(tiles.studentId, studentId));
  return rows.map((t) => ({ x: t.x, y: t.y, island: t.island, kind: t.kind === "bridge" ? "bridge" : "land", building: t.building }));
}

async function saveTiles(r: Runner, studentId: number, list: TileLike[]) {
  if (!list.length) return;
  await r
    .insert(tiles)
    .values(list.map((t) => ({ studentId, x: t.x, y: t.y, island: t.island, kind: t.kind, building: t.building })))
    .onConflictDoUpdate({
      target: [tiles.studentId, tiles.x, tiles.y],
      set: { island: sql`excluded.island`, kind: sql`excluded.kind`, building: sql`excluded.building` },
    });
}

export async function loadState(studentId: number, r: Runner = db): Promise<WorldState | null> {
  const [row] = await r.select().from(students).where(eq(students.id, studentId));
  if (!row) return null;
  const done = await r.select({ lessonId: completions.lessonId }).from(completions).where(eq(completions.studentId, studentId));
  return { student: toDTO(row, done.length), tiles: await readTiles(r, studentId), completed: done.map((d) => d.lessonId) };
}

async function mustLoad(r: Runner, id: number) {
  const s = await loadState(id, r);
  if (!s) throw new GameError("Student not found", 404);
  return s;
}

export async function createStudent(name: string, color: string, startCourse: string): Promise<number> {
  const course = courseById(startCourse);
  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(students)
      .values({ name: name.trim().slice(0, 40) || "Explorer", color, startCourse: course.id, coins: 20 })
      .returning();
    const grid: Grid = new Map();
    const created = discoverIsland(grid, course.id);
    // a campfire to start the story
    const c = bestFreeTile(grid, course.id);
    if (c) c.building = "campfire";
    await saveTiles(tx, row.id, created);
    return row.id;
  });
}

export async function completeLesson(studentId: number, lessonId: string): Promise<ActionResult> {
  const lesson = lessonById(lessonId);
  if (!lesson) throw new GameError("Unknown lesson", 404);
  return db.transaction(async (tx) => {
    const before = await mustLoad(tx, studentId);
    if (before.completed.includes(lessonId)) throw new GameError("Lesson already completed", 409);
    const events: GameEvent[] = [];
    const grid = toGrid(before.tiles);
    const course = courseById(lesson.courseId);
    const toSave: TileLike[] = [];

    if (landOf(grid, course.id).length === 0) {
      toSave.push(...discoverIsland(grid, course.id));
      events.push({ type: "discover", island: course.id });
    } else {
      const added = growTiles(grid, course.id, REWARD.tiles, studentId * 1000 + before.completed.length * 31 + 7);
      toSave.push(...added);
      events.push({ type: "grow", island: course.id, tiles: added.length });
    }

    const doneInCourse = before.completed.filter((id) => id.startsWith(course.id + "-")).length + 1;
    let coins = REWARD.coins;
    if (doneInCourse === course.lessons.length) {
      coins += REWARD.masteryCoins;
      const spot = bestFreeTile(grid, course.id);
      if (spot) {
        spot.building = "monument";
        toSave.push(spot);
      }
      events.push({ type: "mastery", island: course.id });
    }

    const xp = before.student.xp + REWARD.xp;
    const lvlBefore = before.student.level;
    const lvlAfter = levelFromXp(xp);
    if (lvlAfter > lvlBefore) events.push({ type: "level", level: lvlAfter });
    const nDone = before.completed.length;
    for (const b of BUILDINGS) if (!b.special && b.unlock > nDone && b.unlock <= nDone + 1) events.push({ type: "unlock", building: b.id });

    await saveTiles(tx, studentId, toSave);
    await tx.insert(completions).values({ studentId, lessonId });
    await tx
      .update(students)
      .set({ xp, coins: before.student.coins + coins })
      .where(eq(students.id, studentId));
    return { state: await mustLoad(tx, studentId), events };
  });
}

export async function placeBuilding(studentId: number, x: number, y: number, building: string): Promise<ActionResult> {
  const def = buildingById(building);
  if (!def || def.special) throw new GameError("Unknown building");
  return db.transaction(async (tx) => {
    const st = await mustLoad(tx, studentId);
    const t = st.tiles.find((t) => t.x === x && t.y === y);
    if (!t || t.kind !== "land") throw new GameError("You can only build on land");
    if (t.building) throw new GameError("That tile is occupied");
    if (st.student.lessonsDone < def.unlock) throw new GameError(`Unlocks after ${def.unlock} lessons`);
    if (st.student.coins < def.cost) throw new GameError("Not enough coins");
    await tx.update(tiles).set({ building }).where(and(eq(tiles.studentId, studentId), eq(tiles.x, x), eq(tiles.y, y)));
    await tx.update(students).set({ coins: st.student.coins - def.cost }).where(eq(students.id, studentId));
    return { state: await mustLoad(tx, studentId), events: [] };
  });
}

export async function removeBuilding(studentId: number, x: number, y: number): Promise<ActionResult> {
  return db.transaction(async (tx) => {
    const st = await mustLoad(tx, studentId);
    const t = st.tiles.find((t) => t.x === x && t.y === y);
    if (!t || !t.building) throw new GameError("Nothing to demolish here");
    if (t.building === "monument") throw new GameError("Mastery monuments are permanent");
    await tx.update(tiles).set({ building: null }).where(and(eq(tiles.studentId, studentId), eq(tiles.x, x), eq(tiles.y, y)));
    await tx.update(students).set({ coins: st.student.coins + refund(t.building) }).where(eq(students.id, studentId));
    return { state: await mustLoad(tx, studentId), events: [] };
  });
}

export async function expandTile(studentId: number, x: number, y: number, island: string): Promise<ActionResult> {
  return db.transaction(async (tx) => {
    const st = await mustLoad(tx, studentId);
    const grid = toGrid(st.tiles);
    const size = landOf(grid, island).length;
    if (!size) throw new GameError("Island not discovered yet");
    if (!frontier(grid, island).some(([fx, fy]) => fx === x && fy === y)) throw new GameError("Land can't grow there");
    const cost = expandCost(size);
    if (st.student.coins < cost) throw new GameError("Not enough coins");
    await saveTiles(tx, studentId, [{ x, y, island, kind: "land", building: null }]);
    await tx.update(students).set({ coins: st.student.coins - cost }).where(eq(students.id, studentId));
    return { state: await mustLoad(tx, studentId), events: [{ type: "grow", island, tiles: 1 }] };
  });
}

export async function deleteStudent(id: number) {
  await db.delete(students).where(eq(students.id, id));
}

export async function listStudents(): Promise<StudentSummary[]> {
  let rows = await db.select().from(students).orderBy(students.id);
  if (rows.length === 0) {
    await seedDemo();
    rows = await db.select().from(students).orderBy(students.id);
  }
  const out: StudentSummary[] = [];
  for (const r of rows) {
    const done = await db.select({ n: sql<number>`count(*)::int` }).from(completions).where(eq(completions.studentId, r.id));
    const ts = await db.select({ island: tiles.island, kind: tiles.kind }).from(tiles).where(eq(tiles.studentId, r.id));
    const lands = ts.filter((t) => t.kind === "land");
    out.push({ ...toDTO(r, done[0]?.n ?? 0), islands: new Set(lands.map((t) => t.island)).size, tileCount: lands.length });
  }
  return out;
}

export async function seedDemo() {
  const id = await createStudent("Mia", "#ec4899", "math");
  const plan: Record<string, number> = { math: 8, science: 5, languages: 4, history: 3, art: 2 };
  for (const c of COURSES) {
    for (let i = 0; i < (plan[c.id] ?? 0); i++) await completeLesson(id, c.lessons[i].id);
  }
  const st = await loadState(id);
  if (!st) return;
  const grid = toGrid(st.tiles);
  const special: Record<string, string> = { math: "cottage", science: "well", languages: "market", history: "farm", art: "flowers" };
  const picks = ["tree", "cottage", "flowers", "tree", "campfire", "cottage", "well", "farm"];
  const updates: TileLike[] = [];
  for (const c of COURSES) {
    const land = landOf(grid, c.id).filter((t) => !t.building);
    land.forEach((t, i) => {
      if (i === 0) t.building = special[c.id];
      else if (hash2(t.x, t.y, 11) < 0.3) t.building = picks[Math.floor(hash2(t.x, t.y, 5) * picks.length)];
      if (t.building) updates.push(t);
    });
  }
  await db.transaction(async (tx) => {
    await saveTiles(tx, id, updates);
    await tx.update(students).set({ coins: 160 }).where(eq(students.id, id));
  });
  void ALL_LESSONS;
  void key;
}
