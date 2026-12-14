import { integer, pgTable, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

export const students = pgTable("students", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  color: text("color").notNull().default("#10b981"),
  startCourse: text("start_course").notNull(),
  xp: integer("xp").notNull().default(0),
  coins: integer("coins").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const tiles = pgTable(
  "tiles",
  {
    id: serial("id").primaryKey(),
    studentId: integer("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    x: integer("x").notNull(),
    y: integer("y").notNull(),
    island: text("island").notNull(),
    kind: text("kind").notNull().default("land"),
    building: text("building"),
  },
  (t) => [uniqueIndex("tiles_student_xy").on(t.studentId, t.x, t.y)],
);

export const completions = pgTable(
  "completions",
  {
    id: serial("id").primaryKey(),
    studentId: integer("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    lessonId: text("lesson_id").notNull(),
    completedAt: timestamp("completed_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("completions_student_lesson").on(t.studentId, t.lessonId)],
);
