import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  BookOpen,
  Bookmark,
  FileText,
  Home,
  Layers,
  ListChecks,
  Search,
  Settings as Cog,
  Volume2,
  VolumeX,
  XCircle,
} from "lucide-react";
import { BANKS, GROUPS, bankCounts, bankQuestions, findQuestion, type Bank, type Question } from "./data";
import { BookOverlay, type Pose } from "./BookOverlay";
import { DEFAULT_SETTINGS, bankSolved, type Settings } from "./Pages";
import { Session } from "./Session";
import { ShelfBook } from "./ShelfBook";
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

export default function App() {
  const { answers, saved } = useStore();
  const [query, setQuery] = useState("");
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

  const quick = (kind: "missed" | "saved") => {
    unlock();
    const ids = kind === "missed" ? missed : saved;
    if (!ids.length) {
      sfx.off();
      flash(kind === "missed" ? "Nothing missed yet — nice." : "No saved questions yet.");
      return;
    }
    sfx.start();
    const qs = ids.map(findQuestion).filter(Boolean) as Question[];
    setRun({
      title: kind === "missed" ? "Missed questions" : "Saved questions",
      questions: qs,
      settings: { ...DEFAULT_SETTINGS, length: 0 },
    });
  };

  const q = query.trim().toLowerCase();
  const visible = (b: Bank) =>
    !q || b.title.toLowerCase().includes(q) || b.sections.some((s) => s.title.toLowerCase().includes(q));

  const exitSession = () => {
    sfx.click();
    setRun(null);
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
                active ? sfx.click() : (sfx.off(), flash("This part of the app isn't part of this demo."));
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
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h1 className="text-[26px] font-black">Question banks</h1>
              <div className="flex items-center gap-3">
                <label className="flex h-11 w-[300px] max-w-full items-center gap-2.5 rounded-2xl border border-[#333844] bg-[#1d2128] px-4 text-[#8b92a1]">
                  <Search size={17} strokeWidth={2.6} />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search banks and sections"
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

            {GROUPS.map((g) => {
              const banks = BANKS.filter((b) => b.group === g && visible(b));
              if (!banks.length) return null;
              const all = BANKS.filter((b) => b.group === g);
              const tot = all.reduce((a, b) => a + bankCounts(b).total, 0);
              const sol = all.reduce((a, b) => a + bankSolved(b, answers), 0);
              return (
                <section key={g} className="mt-9">
                  <div className="mb-3 flex items-center gap-3 px-1 text-[13px] font-extrabold tracking-[0.14em] text-[#8b92a1] uppercase">
                    <span>{g}</span>
                    <div className="bar w-[180px]" style={{ height: 8 }}>
                      <i style={{ width: `${(sol / tot) * 100}%` }} />
                    </div>
                    <span className="tracking-normal">
                      {sol}/{tot}
                    </span>
                  </div>

                  <div
                    className="rounded-[28px] px-8 pt-9"
                    style={{ background: "linear-gradient(#1a1d24,#171a20)", boxShadow: "inset 0 3px 14px rgba(0,0,0,.35)" }}
                  >
                    <div className="flex flex-wrap items-end gap-x-12 gap-y-6 px-2">
                      {banks.map((b) => (
                        <ShelfBook
                          key={b.id}
                          bank={b}
                          solved={bankSolved(b, answers)}
                          hidden={openBook?.bank.id === b.id}
                          onOpen={(bank, pose) => setOpenBook({ bank, pose })}
                        />
                      ))}
                    </div>
                    {/* plank */}
                    <div
                      className="-mx-8 mt-[-2px] h-[22px] rounded-b-[28px]"
                      style={{
                        background: "linear-gradient(#323845,#2a2f3a)",
                        boxShadow: "0 6px 0 #0f1115",
                        borderTop: "3px solid #3b4252",
                      }}
                    />
                  </div>
                  <div className="h-[6px]" />
                </section>
              );
            })}

            {BANKS.every((b) => !visible(b)) && (
              <div className="mt-20 text-center text-[16px] font-bold text-[#8b92a1]">No banks match “{query}”.</div>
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
      {openBook && run && null}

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
