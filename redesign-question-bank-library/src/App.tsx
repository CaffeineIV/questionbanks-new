import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  BookOpen,
  Bookmark,
  FileText,
  Home,
  Layers,
  Library,
  ListChecks,
  Search,
  Settings as Cog,
  Volume2,
  VolumeX,
  XCircle,
} from "lucide-react";
import {
  BANKS,
  MODULES,
  bankCounts,
  bankQuestions,
  findQuestion,
  hash,
  type Bank,
  type Module,
  type Question,
} from "./data";
import { BookOverlay, type Pose } from "./BookOverlay";
import { BH, BW } from "./Book";
import { DEFAULT_SETTINGS, bankSolved, type Settings } from "./Pages";
import { Session } from "./Session";
import { SC, ShelfBook } from "./ShelfBook";
import { isMuted, setMuted, sfx, unlock } from "./sfx";
import { resetProgress, useStore } from "./store";

interface Run {
  title: string;
  questions: Question[];
  settings: Settings;
}

const NAV = [
  { icon: Home, c: "#1fa89a", e: "#0f6b62" },
  { icon: Layers, c: "#7c5cf0", e: "#4b30b8" },
  { icon: ListChecks, c: "#c98a10", e: "#8a5c06", active: true },
  { icon: FileText, c: "#e5474f", e: "#9c2530" },
  { icon: BookOpen, c: "#22a85a", e: "#146b39", gap: true },
  { icon: Cog, c: "#6f7a96", e: "#444c63" },
];

const KINDS = ["All", "Past papers", "Departments", "Lectures"] as const;

const SLOT_W = BW * SC; // width of one book on the shelf
const SLOT_H = BH * SC;
const GAP = 40;

/* ───────────── decorations (all clean, never overlapping a real book) ───────────── */

const SPINE_TONES = ["#2a2e37", "#2f333d", "#262a32", "#323641", "#2b2f3a", "#30343f"];

function Spines({ seed }: { seed: string }) {
  const items = useMemo(() => {
    const out: { w: number; h: number; tone: string }[] = [];
    for (let i = 0; i < 30; i++) {
      const hh = hash(seed + "h" + i);
      out.push({
        w: 16 + (hh % 17),
        h: 0.58 + ((hash(seed + "t" + i) % 38) / 100) * 1.0,
        tone: SPINE_TONES[hash(seed + "c" + i) % SPINE_TONES.length],
      });
    }
    return out;
  }, [seed]);

  // Wrapping + fixed height + overflow hidden => only *whole* spines are ever shown (nothing is cut in half).
  return (
    <div
      className="hidden min-w-[140px] flex-1 flex-wrap content-start overflow-hidden sm:flex"
      style={{ height: SLOT_H, columnGap: 3 }}
      aria-hidden
    >
      {items.map((s, i) => (
        <div key={i} className="flex flex-none items-end" style={{ height: SLOT_H }}>
          <div className="spine-filler" style={{ width: s.w, height: Math.round(SLOT_H * Math.min(0.96, s.h)), ["--sc" as string]: s.tone }}>
            {i % 3 === 0 && <i />}
          </div>
        </div>
      ))}
    </div>
  );
}

function Plant({ accent }: { accent: string }) {
  return (
    <svg width="86" height="150" viewBox="0 0 86 150" className="flex-none self-end" aria-hidden>
      <g fill={accent} opacity=".95">
        <path d="M43 92C28 78 22 52 26 24c14 12 22 38 17 68z" />
        <path d="M43 92C58 80 66 56 62 30c-14 10-24 36-19 62z" opacity=".75" />
        <path d="M43 94C22 90 8 76 6 58c18 2 32 16 37 36z" opacity=".85" />
        <path d="M43 94c21-2 35-16 38-34-19 1-33 14-38 34z" opacity=".65" />
      </g>
      <path d="M43 96V70" stroke="#0f1115" strokeOpacity=".25" strokeWidth="2" />
      <path d="M14 98h58l-6 44H20z" fill="#e8744a" />
      <path d="M20 142h46l-1.5 8h-43z" fill="#b8532f" />
      <rect x="10" y="94" width="66" height="12" rx="5" fill="#f08a5e" />
    </svg>
  );
}

/* ───────────── a module's cabinet ───────────── */

function ModuleShelf({
  mod,
  banks,
  answers,
  hiddenId,
  onOpen,
}: {
  mod: Module;
  banks: Bank[];
  answers: Record<string, "c" | "w">;
  hiddenId?: string;
  onOpen: (b: Bank, p: Pose) => void;
}) {
  const all = BANKS.filter((b) => b.module === mod.id);
  const tot = all.reduce((a, b) => a + bankCounts(b).total, 0);
  const sol = all.reduce((a, b) => a + bankSolved(b, answers), 0);
  const pct = tot ? (sol / tot) * 100 : 0;
  const n = banks.length;
  const minW = 64 + n * SLOT_W + n * GAP + 140 + 100;

  return (
    <section id={`mod-${mod.id}`} className="cabinet scroll-mt-6">
      {/* header */}
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 bg-[#1d2128] px-6 py-4">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
          <span className="h-3.5 w-3.5 rounded-full" style={{ background: mod.accent, boxShadow: `0 0 0 4px ${mod.accent}33` }} />
          <h2 className="text-[17px] font-black tracking-[0.06em] uppercase">{mod.code}</h2>
          <span className="text-[15px] font-extrabold text-[#8b92a1]">{mod.name}</span>
          <span className="rounded-full bg-[#14171d] px-3 py-1 text-[12px] font-extrabold text-[#cfd3dc]">
            {all.length} {all.length === 1 ? "book" : "books"}
          </span>
        </div>
        <div className="flex items-center gap-3 text-[13px] font-extrabold text-[#8b92a1]">
          <div className="bar w-[150px] sm:w-[190px]" style={{ height: 8, ["--fill" as string]: mod.accent }}>
            <i style={{ width: `${pct}%` }} />
          </div>
          <span>
            <b className="text-white">{sol}</b>/{tot} solved
          </span>
        </div>
      </div>

      {/* shelf */}
      <div className="cabinet-back">
        <div className="no-sb relative z-[2] overflow-x-auto">
          <div style={{ minWidth: minW }}>
            <div className="relative z-[1] flex items-end px-8 pt-12" style={{ columnGap: GAP }}>
              {banks.map((b) => (
                <div key={b.id} className="flex-none" style={{ width: SLOT_W }}>
                  <ShelfBook
                    bank={b}
                    solved={bankSolved(b, answers)}
                    hidden={hiddenId === b.id}
                    onOpen={onOpen}
                  />
                </div>
              ))}
              <Spines seed={mod.id} />
              <div className="ml-4 flex-none">
                <Plant accent={mod.accent} />
              </div>
            </div>

            <div className="plank flex h-[50px] items-center px-8" style={{ columnGap: GAP }}>
              {banks.map((b) => (
                <div key={b.id} className="flex flex-none justify-center" style={{ width: SLOT_W }}>
                  <span className="tag" title={b.title}>
                    <i className="h-2.5 w-2.5 rounded-full" style={{ background: b.light }} />
                    {b.initials}
                    <span className="text-[#8b92a1]">{bankCounts(b).total}</span>
                    <span className="text-[#5f6675]">·</span>
                    <span className="text-[#8b92a1]">{b.kind}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      <div className="h-3 bg-[#14171d]" />
    </section>
  );
}

/* ───────────── app ───────────── */

export default function App() {
  const { answers, saved } = useStore();
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<(typeof KINDS)[number]>("All");
  const [muted, setM] = useState(isMuted());
  const [openBook, setOpenBook] = useState<{ bank: Bank; pose: Pose } | null>(null);
  const [run, setRun] = useState<Run | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    const u = () => unlock();
    window.addEventListener("pointerdown", u);
    window.addEventListener("keydown", u);
    return () => {
      window.removeEventListener("pointerdown", u);
      window.removeEventListener("keydown", u);
    };
  }, []);

  const missed = useMemo(() => Object.keys(answers).filter((k) => answers[k] === "w"), [answers]);

  const flash = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(null), 1800);
  };

  const quick = (k: "missed" | "saved") => {
    unlock();
    const ids = k === "missed" ? missed : saved;
    if (!ids.length) {
      sfx.off();
      flash(k === "missed" ? "Nothing missed yet — nice." : "No saved questions yet.");
      return;
    }
    sfx.start();
    const qs = ids.map(findQuestion).filter(Boolean) as Question[];
    setRun({
      title: k === "missed" ? "Missed questions" : "Saved questions",
      questions: qs,
      settings: { ...DEFAULT_SETTINGS, length: 0 },
    });
  };

  const q = query.trim().toLowerCase();
  const shelves = useMemo(
    () =>
      MODULES.map((m) => {
        const modHit = !q || m.code.toLowerCase().includes(q) || m.name.toLowerCase().includes(q);
        const banks = BANKS.filter(
          (b) =>
            b.module === m.id &&
            (kind === "All" || b.kind === kind) &&
            (modHit || b.title.toLowerCase().includes(q) || b.sections.some((s) => s.title.toLowerCase().includes(q))),
        );
        return { mod: m, banks };
      }).filter((s) => s.banks.length),
    [q, kind],
  );

  const totals = useMemo(() => {
    const total = BANKS.reduce((a, b) => a + bankCounts(b).total, 0);
    const sol = BANKS.reduce((a, b) => a + bankSolved(b, answers), 0);
    return { total, sol, pct: total ? Math.round((sol / total) * 100) : 0 };
  }, [answers]);

  const exitSession = () => {
    sfx.click();
    setRun(null);
  };

  const jump = (id: string) => {
    sfx.click();
    document.getElementById(`mod-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="flex h-full">
      {/* sidebar */}
      <aside className="hidden w-[96px] shrink-0 flex-col items-center justify-center gap-[14px] md:flex">
        {NAV.map(({ icon: Icon, c, e, active, gap }, i) => (
          <div key={i} className="relative" style={{ marginTop: gap ? 26 : 0 }}>
            {active && <span className="absolute top-1/2 -left-5 h-7 w-1.5 -translate-y-1/2 rounded-full bg-[#ff8a5b]" />}
            <button
              className="chunky grid h-[58px] w-[58px] place-items-center !rounded-[18px]"
              style={{ ["--c" as string]: c, ["--e" as string]: e, color: "#fff", opacity: active ? 1 : 0.92 }}
              onClick={() => {
                unlock();
                if (active) sfx.click();
                else {
                  sfx.off();
                  flash("This part of the app isn't part of this demo.");
                }
              }}
              aria-label="nav"
            >
              <Icon size={25} strokeWidth={2.8} />
            </button>
          </div>
        ))}
      </aside>

      <main className="relative h-full min-w-0 flex-1 overflow-y-auto">
        {run ? (
          <Session
            key={run.title + run.questions.length}
            title={run.title}
            questions={run.questions}
            settings={run.settings}
            onExit={exitSession}
          />
        ) : (
          <div className="mx-auto max-w-[1180px] px-5 pt-8 pb-24 md:px-8">
            {/* title row */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
              <div className="flex items-center gap-3">
                <Library size={22} strokeWidth={2.8} className="text-[#ff8a5b]" />
                <h1 className="text-[13px] font-black tracking-[0.2em] text-[#aab0bd] uppercase">The Library</h1>
              </div>
              <div className="hidden h-px min-w-[40px] flex-1 bg-[#262a33] sm:block" />
              <span className="text-[13px] font-bold text-[#7b8291]">Pull a book off the shelf to start</span>
            </div>

            {/* search + mute */}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-[28px] leading-tight font-black">Question banks</h2>
                <p className="mt-0.5 text-[13.5px] font-bold text-[#8b92a1]">
                  {MODULES.length} modules · {BANKS.length} books · {totals.total.toLocaleString()} questions ·{" "}
                  <span className="text-[#ff8a5b]">{totals.pct}% solved</span>
                </p>
              </div>
              <div className="flex items-center gap-3">
                <label className="flex h-11 w-[300px] max-w-full items-center gap-2.5 rounded-2xl border border-[#333844] bg-[#1d2128] px-4 text-[#8b92a1] focus-within:border-[#ff8a5b]/60">
                  <Search size={17} strokeWidth={2.6} />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search modules, books, sections"
                    className="w-full bg-transparent text-[14.5px] font-semibold text-white outline-none placeholder:text-[#8b92a1]"
                  />
                </label>
                <button
                  className="chunky chunky-dark grid h-11 w-11 place-items-center !rounded-2xl"
                  aria-label={muted ? "Unmute" : "Mute"}
                  onClick={() => {
                    unlock();
                    const m = !muted;
                    setMuted(m);
                    setM(m);
                    if (!m) sfx.on();
                  }}
                >
                  {muted ? <VolumeX size={19} strokeWidth={2.8} /> : <Volume2 size={19} strokeWidth={2.8} />}
                </button>
              </div>
            </div>

            {/* quick sets */}
            <div className="mt-6 grid grid-cols-2 gap-5">
              <button
                className="chunky flex h-[62px] items-center gap-3 !rounded-[20px] px-6 text-[18px]"
                style={{ ["--c" as string]: "#e1584f", ["--e" as string]: "#a3302b", color: "#fff" }}
                onClick={() => quick("missed")}
              >
                <XCircle size={24} strokeWidth={2.6} /> <span className="font-black">{missed.length}</span> Missed
              </button>
              <button
                className="chunky flex h-[62px] items-center gap-3 !rounded-[20px] px-6 text-[18px]"
                style={{ ["--c" as string]: "#3f86d1", ["--e" as string]: "#265a96", color: "#fff" }}
                onClick={() => quick("saved")}
              >
                <Bookmark size={23} strokeWidth={2.6} /> <span className="font-black">{saved.length}</span> Saved
              </button>
            </div>

            {/* catalogue: jump to module + filter by kind */}
            <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="mr-1 text-[12px] font-extrabold tracking-[0.14em] text-[#7b8291] uppercase">Go to</span>
                {MODULES.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => jump(m.id)}
                    className="inline-flex h-8 items-center gap-2 rounded-full border-2 border-[#2f343f] bg-[#1d2128] px-3 text-[12.5px] font-extrabold text-[#cfd3dc] transition hover:border-[#454c5a] hover:bg-[#252a33] active:scale-95"
                  >
                    <i className="h-2 w-2 rounded-full" style={{ background: m.accent }} />
                    {m.code}
                  </button>
                ))}
              </div>
              <div className="seg">
                {KINDS.map((k) => (
                  <button
                    key={k}
                    data-on={kind === k}
                    onClick={() => {
                      sfx.click();
                      setKind(k);
                    }}
                  >
                    {k}
                  </button>
                ))}
              </div>
            </div>

            {/* shelves, one cabinet per module */}
            <div className="mt-6 flex flex-col gap-10">
              {shelves.map(({ mod, banks }) => (
                <ModuleShelf
                  key={mod.id}
                  mod={mod}
                  banks={banks}
                  answers={answers}
                  hiddenId={openBook?.bank.id}
                  onOpen={(bank, pose) => setOpenBook({ bank, pose })}
                />
              ))}
            </div>

            {!shelves.length && (
              <div className="mt-20 text-center text-[16px] font-bold text-[#8b92a1]">
                Nothing on the shelves matches “{query}”{kind !== "All" ? ` in ${kind.toLowerCase()}` : ""}.
              </div>
            )}

            <div className="mt-12 text-center">
              <button
                className="text-[12.5px] font-bold text-[#5f6675] underline-offset-2 hover:text-[#8b92a1] hover:underline"
                onClick={() => {
                  resetProgress();
                  flash("Progress reset.");
                }}
              >
                Reset all progress
              </button>
            </div>
          </div>
        )}
      </main>

      {openBook && !run && (
        <BookOverlay
          key={openBook.bank.id}
          bank={openBook.bank}
          pose={openBook.pose}
          answers={answers}
          onClosed={() => setOpenBook(null)}
          onStart={(qs, settings) => {
            setRun({ title: openBook.bank.title, questions: qs, settings });
            setOpenBook(null);
          }}
        />
      )}

      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ y: 30, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 20, opacity: 0 }}
            transition={{ type: "spring", stiffness: 300, damping: 20 }}
            className="fixed bottom-6 left-1/2 z-[70] -translate-x-1/2 rounded-2xl bg-[#2b303a] px-5 py-3 text-[14px] font-extrabold shadow-[0_5px_0_#0f1115]"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// keep tree-shaking from dropping helper used for typing in dev tools
void bankQuestions;
