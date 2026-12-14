"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { COURSES, courseById, levelTitle, REWARD } from "@/lib/curriculum";
import { IslandEngine, type HoverInfo, type TourStep } from "@/lib/engine/engine";
import type { ActionResult, GameEvent, WorldState } from "@/lib/types";
import { BUILDINGS, buildingById, expandCost, refund, toGrid, landOf } from "@/lib/world";

type Tab = "learn" | "build" | "land";
type Toast = { id: number; text: string; tone: "good" | "bad" | "info" };
type Banner = { title: string; sub: string; color: string; emoji: string } | null;

async function call(url: string, method: string, body?: unknown): Promise<ActionResult> {
  const r = await fetch(url, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error || "Something went wrong");
  return j;
}

export default function WorldApp({ initial }: { initial: WorldState }) {
  const [state, setState] = useState(initial);
  const [tab, setTab] = useState<Tab>("learn");
  const [open, setOpen] = useState<string | null>(initial.student.startCourse);
  const [selected, setSelected] = useState<string | null>("cottage");
  const [demolish, setDemolish] = useState(false);
  const [hover, setHover] = useState<HoverInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [banner, setBanner] = useState<Banner>(null);
  const [tour, setTour] = useState<TourStep>(null);
  const [intensity, setIntensity] = useState(0.6);
  const [theme, setTheme] = useState<"day" | "auto" | "night">("day");
  const [panelOpen, setPanelOpen] = useState(true);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engine = useRef<IslandEngine | null>(null);
  const toastId = useRef(0);
  const bannerTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handlers = useRef<{ click: (h: HoverInfo) => void }>({ click: () => {} });

  const { student } = state;
  const grid = useMemo(() => toGrid(state.tiles), [state.tiles]);
  const sizes = useMemo(() => Object.fromEntries(COURSES.map((c) => [c.id, landOf(grid, c.id).length])), [grid]);
  const total = COURSES.reduce((n, c) => n + c.lessons.length, 0);

  const toast = useCallback((text: string, tone: Toast["tone"] = "info") => {
    const id = ++toastId.current;
    setToasts((t) => [...t.slice(-3), { id, text, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3200);
  }, []);

  const showBanner = useCallback((b: NonNullable<Banner>) => {
    setBanner(b);
    if (bannerTimer.current) clearTimeout(bannerTimer.current);
    bannerTimer.current = setTimeout(() => setBanner(null), 3800);
  }, []);

  /* engine lifecycle */
  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const eng = new IslandEngine(cv, {
      interactive: true,
      showFog: true,
      onHover: setHover,
      onClick: (h) => handlers.current.click(h),
      onTour: setTour,
    });
    engine.current = eng;
    const mobile = window.innerWidth < 768;
    eng.setPadding(mobile ? { l: 10, r: 10, t: 90, b: window.innerHeight * 0.5 } : { l: 20, r: 420, t: 100, b: 90 });
    eng.setWorld(initial.tiles);
    eng.fit(false);
    return () => {
      eng.destroy();
      engine.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const eng = engine.current;
    if (!eng) return;
    const mobile = window.innerWidth < 768;
    eng.setPadding(mobile ? { l: 10, r: 10, t: 90, b: panelOpen ? window.innerHeight * 0.5 : 80 } : { l: 20, r: panelOpen ? 420 : 20, t: 100, b: 90 });
    eng.fit(true);
  }, [panelOpen]);

  useEffect(() => engine.current?.setIntensity(intensity), [intensity]);
  useEffect(() => engine.current?.setTheme(theme), [theme]);

  /* tool sync */
  useEffect(() => {
    const eng = engine.current;
    if (!eng) return;
    if (tab === "build") {
      const def = selected ? buildingById(selected) : null;
      const ok = demolish ? true : !!def && student.coins >= def.cost && student.lessonsDone >= def.unlock;
      eng.setTool({ mode: demolish ? "demolish" : def ? "build" : "explore", building: demolish ? null : selected, ok });
    } else if (tab === "land") {
      const min = Math.min(...COURSES.filter((c) => sizes[c.id] > 0).map((c) => expandCost(sizes[c.id])));
      eng.setTool({ mode: "expand", building: null, ok: student.coins >= min });
    } else eng.setTool({ mode: "explore", building: null, ok: true });
  }, [tab, selected, demolish, student.coins, student.lessonsDone, sizes, state.tiles]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelected(null);
        setDemolish(false);
      }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);

  /* applying results */
  const apply = useCallback(
    (r: ActionResult) => {
      setState(r.state);
      const eng = engine.current;
      eng?.setWorld(r.state.tiles);
      for (const ev of r.events as GameEvent[]) {
        const c = ev.type === "level" ? null : "island" in ev ? courseById(ev.island) : null;
        if (ev.type === "discover" && c) {
          eng?.focusIsland(c.id, 1.0);
          setTimeout(() => eng?.celebrate(c.id, true), 900);
          showBanner({ title: `${c.island} discovered!`, sub: `${c.name} has risen from the sea and a bridge is being built.`, color: c.pal.accent, emoji: c.emoji });
        } else if (ev.type === "grow" && c) {
          eng?.focusIsland(c.id, 1.05);
          if (ev.tiles > 1) toast(`${c.island} grew by ${ev.tiles} tiles`, "good");
        } else if (ev.type === "mastery" && c) {
          setTimeout(() => eng?.celebrate(c.id, true), 1100);
          showBanner({ title: `${c.name} mastered!`, sub: "A golden monument now stands on your island. +100 coins.", color: "#facc15", emoji: "🏆" });
        } else if (ev.type === "level") {
          setTimeout(() => eng?.celebrate(courseById(r.state.student.startCourse).id, false), 600);
          toast(`Level up! You are now a ${levelTitle(ev.level)}`, "good");
        } else if (ev.type === "unlock") {
          const b = buildingById(ev.building);
          if (b) toast(`${b.emoji} ${b.name} unlocked`, "good");
        }
      }
    },
    [showBanner, toast],
  );

  const act = useCallback(
    async (fn: () => Promise<ActionResult>) => {
      if (busy) return;
      setBusy(true);
      try {
        apply(await fn());
      } catch (e) {
        toast(e instanceof Error ? e.message : "Something went wrong", "bad");
      } finally {
        setBusy(false);
      }
    },
    [apply, busy, toast],
  );

  const base = `/api/students/${student.id}`;
  const completeLesson = (lessonId: string) =>
    act(async () => {
      const r = await call(`${base}/lessons`, "POST", { lessonId });
      toast(`+${REWARD.coins} 🪙  +${REWARD.xp} XP`, "good");
      return r;
    });

  handlers.current.click = (h) => {
    const eng = engine.current;
    if (h.kind === "ghost" && h.island) {
      return void act(async () => {
        const r = await call(`${base}/expand`, "POST", { x: h.x, y: h.y, island: h.island });
        eng?.burstAt(h.x, h.y, ["#ffffff", courseById(h.island!).pal.grassAlt], 18);
        return r;
      });
    }
    const t = h.tile;
    if (!t) return;
    if (tab === "build") {
      if (demolish) {
        if (t.building) return void act(() => call(`${base}/build`, "DELETE", { x: t.x, y: t.y }));
        return;
      }
      if (selected && t.kind === "land") {
        return void act(async () => {
          const r = await call(`${base}/build`, "POST", { x: t.x, y: t.y, building: selected });
          eng?.burstAt(t.x, t.y, ["#ffe27a", "#ffffff", courseById(t.island).pal.accent], 20);
          return r;
        });
      }
    }
    if (tab === "learn") eng?.focusIsland(t.island, 1.2);
  };

  /* hover tooltip */
  const tip = useMemo(() => {
    if (!hover) return null;
    if (hover.kind === "ghost" && hover.island) {
      const cost = expandCost(sizes[hover.island] ?? 0);
      return { title: `Grow ${courseById(hover.island).island}`, sub: `Add land · ${cost} 🪙`, bad: student.coins < cost };
    }
    const t = hover.tile;
    if (!t) return null;
    const isl = courseById(t.island);
    if (t.kind === "bridge") return { title: "Rope bridge", sub: "Connects your islands", bad: false };
    const b = t.building ? buildingById(t.building) : null;
    if (tab === "build" && demolish) return { title: b ? `Demolish ${b.name}` : "Nothing here", sub: b ? (b.special ? "Permanent" : `Refund ${refund(b.id)} 🪙`) : isl.island, bad: !b || !!b.special };
    if (tab === "build" && selected) {
      const d = buildingById(selected)!;
      if (t.building) return { title: "Tile occupied", sub: "Demolish it first", bad: true };
      if (student.lessonsDone < d.unlock) return { title: `${d.name} is locked`, sub: `Complete ${d.unlock} lessons`, bad: true };
      return { title: `Build ${d.name}`, sub: `${d.cost} 🪙`, bad: student.coins < d.cost };
    }
    return { title: b ? `${b.emoji} ${b.name}` : "Open land", sub: `${isl.island} · ${isl.name}`, bad: false };
  }, [hover, tab, selected, demolish, sizes, student.coins, student.lessonsDone]);

  const pct = Math.round((student.levelXp / student.levelSpan) * 100);

  /* ───────────── UI ───────────── */
  return (
    <div className="fixed inset-0 overflow-hidden bg-[#1c9bd6] text-white select-none">
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full touch-none cursor-grab active:cursor-grabbing" />

      {/* HUD */}
      <div className="pointer-events-none absolute left-3 top-3 flex flex-col gap-2 md:left-4 md:top-4">
        <div className="pointer-events-auto flex items-center gap-3 rounded-3xl border border-white/20 bg-[#06193a]/65 py-2 pl-2 pr-4 shadow-2xl backdrop-blur-xl">
          <Link href="/" aria-label="All students" className="grid h-10 w-10 place-items-center rounded-2xl text-lg font-black text-white shadow-inner transition hover:scale-105" style={{ background: student.color }}>
            {student.name.slice(0, 1).toUpperCase()}
          </Link>
          <div className="min-w-[150px]">
            <div className="flex items-baseline gap-2">
              <span className="text-sm font-bold leading-none">{student.name}</span>
              <span className="font-mono text-[10px] uppercase tracking-widest text-white/60">Lv {student.level}</span>
            </div>
            <div className="mt-0.5 text-[11px] text-white/70">{levelTitle(student.level)}</div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
              <div className="h-full rounded-full bg-gradient-to-r from-emerald-300 via-cyan-300 to-sky-300 transition-all duration-700" style={{ width: `${pct}%` }} />
            </div>
          </div>
          <div className="ml-1 flex flex-col items-end">
            <div className="flex items-center gap-1 rounded-full bg-amber-300/20 px-2.5 py-1 text-sm font-bold text-amber-200 ring-1 ring-amber-200/30">
              <span>🪙</span>
              <span key={student.coins} className="inline-block animate-[pop_.4s_ease-out] tabular-nums">{student.coins}</span>
            </div>
          </div>
        </div>
        <div className="pointer-events-auto hidden w-fit items-center gap-2 rounded-full border border-white/15 bg-[#06193a]/55 px-3 py-1.5 font-mono text-[10px] uppercase tracking-widest text-white/70 backdrop-blur-xl md:flex">
          <span>{student.lessonsDone}/{total} lessons</span>
          <span className="opacity-40">·</span>
          <span>{COURSES.filter((c) => sizes[c.id] > 0).length}/{COURSES.length} islands</span>
          <span className="opacity-40">·</span>
          <span>{state.tiles.filter((t) => t.kind === "land").length} tiles</span>
        </div>
      </div>

      {/* Controls */}
      <div className={`pointer-events-none absolute left-3 right-3 z-10 flex justify-center md:left-4 md:right-auto md:justify-start ${panelOpen ? "bottom-[calc(50vh+10px)] md:bottom-4" : "bottom-4"}`}>
        <div className="pointer-events-auto flex flex-wrap items-center gap-3 rounded-3xl border border-white/20 bg-[#06193a]/65 px-3 py-2 shadow-2xl backdrop-blur-xl">
          <button onClick={() => (tour ? engine.current?.stopTour() : engine.current?.startTour())} className="flex items-center gap-1.5 rounded-2xl bg-white/12 px-3 py-1.5 text-xs font-semibold transition hover:bg-white/25">
            <span>{tour ? "■" : "▶"}</span> {tour ? "Stop" : "Tour"}
          </button>
          <button onClick={() => engine.current?.fit(true)} className="rounded-2xl bg-white/12 px-3 py-1.5 text-xs font-semibold transition hover:bg-white/25">⌖ Fit</button>
          <label className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-widest text-white/60">
            Intensity
            <input type="range" min={0} max={1.4} step={0.05} value={intensity} onChange={(e) => setIntensity(Number(e.target.value))} className="h-1 w-24 accent-white" />
          </label>
          <div className="flex overflow-hidden rounded-2xl bg-white/10 text-xs">
            {([["day", "☀"], ["auto", "◐"], ["night", "☾"]] as const).map(([k, ic]) => (
              <button key={k} onClick={() => setTheme(k)} aria-label={k} className={`px-2.5 py-1.5 transition ${theme === k ? "bg-white text-[#06193a]" : "hover:bg-white/20"}`}>{ic}</button>
            ))}
          </div>
          <button onClick={() => setPanelOpen((v) => !v)} className="rounded-2xl bg-white/12 px-3 py-1.5 text-xs font-semibold transition hover:bg-white/25">{panelOpen ? "Hide panel" : "Show panel"}</button>
        </div>
      </div>

      {/* Tooltip */}
      {tip && hover && (
        <div className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full" style={{ left: hover.sx, top: hover.sy - 28 }}>
          <div className={`rounded-xl border px-3 py-1.5 text-center shadow-xl backdrop-blur-md ${tip.bad ? "border-rose-300/50 bg-rose-950/80" : "border-white/25 bg-[#06193a]/85"}`}>
            <div className="text-xs font-bold">{tip.title}</div>
            <div className={`font-mono text-[10px] ${tip.bad ? "text-rose-200" : "text-white/70"}`}>{tip.sub}</div>
          </div>
        </div>
      )}

      {/* Toasts */}
      <div className="pointer-events-none absolute inset-x-0 top-20 z-30 flex flex-col items-center gap-2 md:top-4">
        {toasts.map((t) => (
          <div key={t.id} className={`animate-[drop_.35s_ease-out] rounded-full border px-4 py-2 text-sm font-semibold shadow-xl backdrop-blur-xl ${t.tone === "bad" ? "border-rose-300/50 bg-rose-900/80" : t.tone === "good" ? "border-emerald-200/40 bg-emerald-900/70" : "border-white/25 bg-[#06193a]/80"}`}>
            {t.text}
          </div>
        ))}
      </div>

      {/* Banner */}
      {banner && (
        <div className="pointer-events-none absolute inset-x-0 top-[22%] z-30 flex justify-center px-4">
          <div className="animate-[rise_.6s_cubic-bezier(.2,1.2,.3,1)] rounded-[2rem] border border-white/30 px-8 py-5 text-center shadow-[0_20px_80px_rgba(0,0,0,.35)] backdrop-blur-2xl" style={{ background: `linear-gradient(135deg, ${banner.color}dd, #06193acc)` }}>
            <div className="text-4xl">{banner.emoji}</div>
            <div className="mt-1 text-2xl font-black tracking-tight md:text-3xl">{banner.title}</div>
            <div className="mt-1 max-w-sm text-sm text-white/85">{banner.sub}</div>
          </div>
        </div>
      )}

      {/* Tour caption */}
      {tour && (
        <div className="pointer-events-none absolute inset-x-0 bottom-24 z-20 flex justify-center px-4 md:bottom-24 md:pr-[400px]">
          <div key={tour.title} className="animate-[rise_.5s_ease-out] rounded-3xl border border-white/25 bg-[#06193a]/75 px-6 py-3 text-center backdrop-blur-xl">
            <div className="text-lg font-black">{tour.title}</div>
            <div className="font-mono text-[11px] uppercase tracking-widest text-white/65">{tour.sub}</div>
          </div>
        </div>
      )}

      {/* Panel */}
      {panelOpen && (
        <aside className="absolute inset-x-0 bottom-0 z-20 flex h-[50vh] flex-col rounded-t-[2rem] border border-white/20 bg-[#06193a]/75 shadow-2xl backdrop-blur-2xl md:inset-x-auto md:bottom-4 md:right-4 md:top-4 md:h-auto md:w-[390px] md:rounded-[2rem]">
          <nav className="flex gap-1 p-2">
            {([["learn", "📘", "Learn"], ["build", "🔨", "Build"], ["land", "🏝️", "Land"]] as const).map(([k, ic, label]) => (
              <button key={k} onClick={() => setTab(k)} className={`flex-1 rounded-2xl px-3 py-2.5 text-sm font-bold transition ${tab === k ? "bg-white text-[#06193a] shadow-lg" : "text-white/75 hover:bg-white/10"}`}>
                <span className="mr-1.5">{ic}</span>{label}
              </button>
            ))}
          </nav>
          <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4 [scrollbar-width:thin]">
            {tab === "learn" && (
              <div className="space-y-2">
                <p className="px-2 pb-1 pt-1 text-xs text-white/60">Finish a lesson: your island grows by {REWARD.tiles} tiles and you earn {REWARD.coins} 🪙. Start a new subject to discover a new island.</p>
                {COURSES.map((c) => {
                  const done = c.lessons.filter((l) => state.completed.includes(l.id)).length;
                  const discovered = sizes[c.id] > 0;
                  const isOpen = open === c.id;
                  const nextLesson = c.lessons.find((l) => !state.completed.includes(l.id));
                  return (
                    <div key={c.id} className={`overflow-hidden rounded-3xl border transition ${discovered ? "border-white/15 bg-white/[.07]" : "border-dashed border-white/25 bg-white/[.03]"}`}>
                      <button
                        className="flex w-full items-center gap-3 p-3 text-left"
                        onClick={() => {
                          setOpen(isOpen ? null : c.id);
                          if (discovered) engine.current?.focusIsland(c.id, 1.05);
                        }}
                      >
                        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-xl shadow-inner" style={{ background: `linear-gradient(135deg, ${c.pal.grassAlt}, ${c.pal.accent})`, opacity: discovered ? 1 : 0.55 }}>{discovered ? c.emoji : "☁️"}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-bold">{c.name} <span className="font-normal text-white/50">· {c.island}</span></span>
                          <span className="block truncate text-[11px] text-white/55">{discovered ? `${sizes[c.id]} tiles · ${done}/${c.lessons.length} lessons` : "Undiscovered island"}</span>
                          <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-white/10">
                            <span className="block h-full rounded-full transition-all duration-700" style={{ width: `${(done / c.lessons.length) * 100}%`, background: c.pal.accent }} />
                          </span>
                        </span>
                        <span className={`text-white/40 transition ${isOpen ? "rotate-90" : ""}`}>›</span>
                      </button>
                      {isOpen && (
                        <ul className="space-y-1 px-3 pb-3">
                          {!discovered && <li className="rounded-2xl bg-white/5 px-3 py-2 text-[11px] text-white/60">☁️ Complete the first lesson to reveal this island and connect it with a bridge.</li>}
                          {c.lessons.map((l, i) => {
                            const isDone = state.completed.includes(l.id);
                            const isNext = nextLesson?.id === l.id;
                            return (
                              <li key={l.id} className={`flex items-center gap-3 rounded-2xl px-3 py-2 ${isNext ? "bg-white/12 ring-1 ring-white/25" : "bg-white/[.04]"}`}>
                                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11px] font-bold" style={isDone ? { background: c.pal.accent } : { background: "rgba(255,255,255,.12)" }}>{isDone ? "✓" : i + 1}</span>
                                <span className="min-w-0 flex-1">
                                  <span className={`block truncate text-[13px] font-semibold ${isDone ? "text-white/55 line-through decoration-white/30" : ""}`}>{l.title}</span>
                                  <span className="font-mono text-[10px] text-white/45">{l.mins} min</span>
                                </span>
                                {!isDone && (
                                  <button disabled={busy} onClick={() => completeLesson(l.id)} className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-bold transition disabled:opacity-50 ${isNext ? "text-[#06193a] hover:brightness-110" : "bg-white/12 hover:bg-white/25"}`} style={isNext ? { background: `linear-gradient(135deg, ${c.pal.grassAlt}, ${c.pal.accent})` } : undefined}>
                                    {busy ? "…" : discovered ? "Complete" : "Discover"}
                                  </button>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {tab === "build" && (
              <div className="space-y-3">
                <div className="flex items-center justify-between px-2 pt-1">
                  <p className="text-xs text-white/60">Pick a building, then click any land tile. <kbd className="rounded bg-white/15 px-1 font-mono text-[10px]">Esc</kbd> to cancel.</p>
                </div>
                <button onClick={() => { setDemolish((d) => !d); }} className={`flex w-full items-center gap-3 rounded-2xl border px-3 py-2.5 text-left text-sm font-bold transition ${demolish ? "border-rose-300/60 bg-rose-500/25" : "border-white/15 bg-white/[.06] hover:bg-white/10"}`}>
                  <span className="text-lg">🧨</span>
                  <span className="flex-1">Demolish<span className="block text-[11px] font-normal text-white/55">Remove a building and get half back</span></span>
                  {demolish && <span className="font-mono text-[10px] uppercase tracking-widest text-rose-200">active</span>}
                </button>
                <div className="grid grid-cols-2 gap-2">
                  {BUILDINGS.filter((b) => !b.special).map((b) => {
                    const locked = student.lessonsDone < b.unlock;
                    const poor = student.coins < b.cost;
                    const on = selected === b.id && !demolish;
                    return (
                      <button
                        key={b.id}
                        disabled={locked}
                        onClick={() => { setSelected(b.id); setDemolish(false); }}
                        className={`group relative rounded-2xl border p-3 text-left transition ${on ? "border-white bg-white/20 shadow-lg" : "border-white/12 bg-white/[.06] hover:bg-white/12"} ${locked ? "opacity-45" : ""}`}
                      >
                        <div className="text-2xl transition group-hover:scale-110">{locked ? "🔒" : b.emoji}</div>
                        <div className="mt-1 text-[13px] font-bold leading-tight">{b.name}</div>
                        <div className="mt-0.5 line-clamp-2 min-h-[2.2em] text-[10px] leading-snug text-white/50">{locked ? `Unlocks after ${b.unlock} lessons` : b.blurb}</div>
                        <div className={`mt-1.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${poor && !locked ? "bg-rose-500/30 text-rose-100" : "bg-amber-300/20 text-amber-200"}`}>🪙 {b.cost}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {tab === "land" && (
              <div className="space-y-2">
                <p className="px-2 pt-1 text-xs text-white/60">Glowing tiles at the shore can be bought to widen an island. Bigger islands cost a little more each time.</p>
                {COURSES.map((c) => {
                  const n = sizes[c.id];
                  if (!n) return null;
                  const cost = expandCost(n);
                  return (
                    <button key={c.id} onClick={() => engine.current?.focusIsland(c.id, 1.0)} className="flex w-full items-center gap-3 rounded-2xl border border-white/12 bg-white/[.06] p-3 text-left transition hover:bg-white/12">
                      <span className="grid h-10 w-10 place-items-center rounded-xl text-lg" style={{ background: `linear-gradient(135deg, ${c.pal.grassAlt}, ${c.pal.accent})` }}>{c.emoji}</span>
                      <span className="flex-1">
                        <span className="block text-sm font-bold">{c.island}</span>
                        <span className="block font-mono text-[10px] text-white/55">{n} tiles · {state.tiles.filter((t) => t.island === c.id && t.building).length} buildings</span>
                      </span>
                      <span className={`rounded-full px-2.5 py-1 font-mono text-[11px] font-bold ${student.coins < cost ? "bg-rose-500/30 text-rose-100" : "bg-amber-300/20 text-amber-200"}`}>+1 tile · 🪙 {cost}</span>
                    </button>
                  );
                })}
                <p className="px-2 pt-2 text-[11px] text-white/45">Tip: complete lessons to earn coins and grow islands for free. Land buys never move your bridges.</p>
              </div>
            )}
          </div>
        </aside>
      )}

      <style>{`
        @keyframes pop{0%{transform:scale(1.6);color:#fff}100%{transform:scale(1)}}
        @keyframes drop{from{transform:translateY(-14px);opacity:0}to{transform:none;opacity:1}}
        @keyframes rise{from{transform:translateY(24px) scale(.9);opacity:0}to{transform:none;opacity:1}}
      `}</style>
    </div>
  );
}
