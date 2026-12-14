"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { COURSES, levelTitle } from "@/lib/curriculum";
import { IslandEngine } from "@/lib/engine/engine";
import type { StudentSummary } from "@/lib/types";
import { demoTiles } from "@/lib/world";

const SWATCHES = ["#10b981", "#06b6d4", "#3b82f6", "#8b5cf6", "#ec4899", "#f97316", "#eab308", "#ef4444"];

export default function Landing({ students }: { students: StudentSummary[] }) {
  const router = useRouter();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [name, setName] = useState("");
  const [color, setColor] = useState(SWATCHES[0]);
  const [course, setCourse] = useState("math");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const tiles = useMemo(() => demoTiles(), []);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const eng = new IslandEngine(cv, { interactive: false });
    const wide = window.innerWidth >= 1024;
    eng.setPadding(wide ? { l: 520, r: 0, t: 0, b: 0 } : { l: 0, r: 0, t: 360, b: 0 });
    eng.setWorld(tiles);
    eng.fit(false);
    eng.setTheme("day");
    return () => eng.destroy();
  }, [tiles]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setErr("");
    try {
      const r = await fetch("/api/students", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name, color, course }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      router.push(`/s/${j.id}`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not create student");
      setBusy(false);
    }
  }

  return (
    <main className="fixed inset-0 overflow-hidden bg-[#1c9bd6] text-white">
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#04204a]/70 via-[#04204a]/10 to-transparent max-lg:bg-gradient-to-b" />

      <div className="absolute inset-0 overflow-y-auto">
        <div className="mx-auto flex min-h-full w-full max-w-[560px] flex-col gap-5 px-5 py-8 lg:ml-8 lg:mr-auto lg:max-w-[480px] lg:py-10">
          <header>
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.25em] text-white/80 backdrop-blur-xl">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-300" /> Learning, as a place
            </div>
            <h1 className="text-5xl font-black leading-[.95] tracking-tight drop-shadow-lg md:text-6xl">
              Archipelago
              <span className="mt-2 block bg-gradient-to-r from-emerald-200 via-cyan-200 to-pink-200 bg-clip-text text-2xl font-extrabold text-transparent md:text-3xl">every lesson grows a world.</span>
            </h1>
            <p className="mt-4 max-w-md text-[15px] leading-relaxed text-white/85">
              Each student starts on a single island. Finish a lesson and the land rises from the sea. Start a new subject and a new island appears, joined by a bridge. Spend coins on more land and on buildings.
            </p>
          </header>

          <section className="rounded-[2rem] border border-white/20 bg-[#06193a]/70 p-4 shadow-2xl backdrop-blur-2xl">
            <h2 className="px-1 pb-2 font-mono text-[10px] uppercase tracking-[0.25em] text-white/60">Students</h2>
            <ul className="space-y-2">
              {students.map((s) => (
                <li key={s.id}>
                  <Link href={`/s/${s.id}`} className="group flex items-center gap-3 rounded-2xl border border-white/12 bg-white/[.07] p-2.5 transition hover:-translate-y-0.5 hover:bg-white/15">
                    <span className="grid h-11 w-11 place-items-center rounded-2xl text-lg font-black shadow-inner" style={{ background: s.color }}>{s.name.slice(0, 1).toUpperCase()}</span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline gap-2">
                        <span className="truncate text-sm font-bold">{s.name}</span>
                        <span className="font-mono text-[10px] uppercase tracking-widest text-white/50">Lv {s.level} · {levelTitle(s.level)}</span>
                      </span>
                      <span className="mt-1 flex gap-1">
                        {COURSES.map((c, i) => (
                          <span key={c.id} className="h-1.5 flex-1 rounded-full" style={{ background: i < s.islands ? c.pal.accent : "rgba(255,255,255,.15)" }} />
                        ))}
                      </span>
                      <span className="mt-1 block font-mono text-[10px] text-white/55">{s.lessonsDone} lessons · {s.islands} islands · {s.tileCount} tiles · 🪙 {s.coins}</span>
                    </span>
                    <span className="text-white/40 transition group-hover:translate-x-1 group-hover:text-white">→</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <section className="rounded-[2rem] border border-white/20 bg-[#06193a]/70 p-4 shadow-2xl backdrop-blur-2xl">
            <h2 className="px-1 pb-3 font-mono text-[10px] uppercase tracking-[0.25em] text-white/60">New student</h2>
            <form onSubmit={create} className="space-y-3">
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Student name" maxLength={40} required className="w-full rounded-2xl border border-white/20 bg-white/10 px-4 py-3 text-sm font-semibold outline-none ring-0 transition placeholder:text-white/40 focus:border-white/60 focus:bg-white/15" />
              <div className="flex items-center gap-2 px-1">
                {SWATCHES.map((c) => (
                  <button type="button" key={c} onClick={() => setColor(c)} aria-label={c} className={`h-7 w-7 rounded-full transition ${color === c ? "scale-110 ring-2 ring-white ring-offset-2 ring-offset-[#06193a]" : "opacity-80 hover:opacity-100"}`} style={{ background: c }} />
                ))}
              </div>
              <div>
                <div className="px-1 pb-1.5 text-xs text-white/60">First island</div>
                <div className="grid grid-cols-4 gap-1.5">
                  {COURSES.map((c) => (
                    <button type="button" key={c.id} onClick={() => setCourse(c.id)} className={`rounded-2xl border px-1 py-2 text-center transition ${course === c.id ? "border-white bg-white/20" : "border-white/12 bg-white/[.06] hover:bg-white/12"}`}>
                      <div className="text-lg">{c.emoji}</div>
                      <div className="truncate text-[10px] font-bold">{c.island}</div>
                    </button>
                  ))}
                </div>
              </div>
              {err && <p className="text-xs text-rose-200">{err}</p>}
              <button disabled={busy || !name.trim()} className="w-full rounded-2xl bg-gradient-to-r from-emerald-300 via-cyan-300 to-sky-300 py-3 text-sm font-black text-[#06193a] shadow-lg transition hover:brightness-110 disabled:opacity-50">
                {busy ? "Raising the island…" : "Create island 🏝️"}
              </button>
            </form>
          </section>

          <details className="rounded-[2rem] border border-white/15 bg-[#06193a]/55 p-4 text-xs text-white/70 backdrop-blur-xl">
            <summary className="cursor-pointer font-mono text-[10px] uppercase tracking-[0.25em] text-white/60">Connect your platform</summary>
            <p className="mt-3 leading-relaxed">When a student finishes a lesson in your system, call this endpoint and their island grows:</p>
            <pre className="mt-2 overflow-x-auto rounded-xl bg-black/30 p-3 font-mono text-[11px] leading-relaxed text-emerald-200">{`POST /api/students/:id/lessons
{ "lessonId": "math-3" }`}</pre>
            <p className="mt-2">Lesson ids look like <code className="font-mono text-white">{`<course>-<n>`}</code> (see <code className="font-mono text-white">src/lib/curriculum.ts</code>).</p>
          </details>
          <p className="pb-2 text-center font-mono text-[10px] uppercase tracking-widest text-white/45">Move your pointer over the world · it answers</p>
        </div>
      </div>
    </main>
  );
}
