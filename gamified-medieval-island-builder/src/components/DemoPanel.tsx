import { motion, AnimatePresence } from "framer-motion";
import { BookCheck, Castle, FastForward, Flame, Lock, Moon, Play, Pause, RotateCcw, Sparkles, Sun, Sunset, Zap } from "lucide-react";
import { THEMES } from "../game/themes";
import { LECTURE_XP, type Progress } from "../game/progress";
import { townLevel, tilesFor } from "../game/world";
import type { QualityMode, TimeOfDay } from "../game/engine";
import type { CardMode } from "./HeroCard";
import { Seg } from "./ui";

type Props = {
  progress: Progress;
  selected: number;
  onSelect: (i: number) => void;
  onLecture: () => void;
  onLectures: (n: number) => void;
  onXp: (n: number) => void;
  onDiscover: () => void;
  onEmpire: () => void;
  onReset: () => void;
  auto: boolean;
  onAuto: () => void;
  tod: TimeOfDay;
  onTod: (t: TimeOfDay) => void;
  mode: CardMode;
  onMode: (m: CardMode) => void;
  quality: QualityMode;
  onQuality: (q: QualityMode) => void;
};

export default function DemoPanel(p: Props) {
  const cur = p.progress.islands[p.selected];
  const th = THEMES[p.selected];
  const canDiscover = p.progress.islands.length < THEMES.length;
  const PIPS = 36;
  return (
    <aside className="panel flex flex-col gap-5 p-5">
      <div>
        <div className="flex items-center justify-between">
          <span className="label">Demo controls</span>
          <span className="rounded-full bg-[#262a33] px-2 py-0.5 text-[10px] font-extrabold text-[#8b92a1]">sandbox</span>
        </div>
        <p className="mt-1.5 text-[12.5px] font-semibold leading-snug text-[#8b92a1]">Pretend to be the student. Lectures grow the <b className="text-[#eef0f4]">island</b>, XP grows the <b className="text-[#eef0f4]">buildings</b>.</p>
      </div>

      {/* islands */}
      <div className="flex flex-col gap-1.5">
        {THEMES.map((t, i) => {
          const s = p.progress.islands[i];
          const locked = !s;
          const on = i === p.selected && !locked;
          return (
            <button
              key={t.id}
              disabled={locked}
              data-locked={locked}
              data-on={on}
              onClick={() => p.onSelect(i)}
              style={{ ["--ac" as string]: t.ui }}
              className="row flex items-center gap-3 rounded-2xl border-[1.5px] border-[#2e333d] bg-[#20242c] px-3 py-2 text-left disabled:cursor-not-allowed disabled:opacity-40"
            >
              <span className="grid h-8 w-8 flex-none place-items-center rounded-xl text-[#12141a] transition-transform duration-300" style={{ background: locked ? "#2e333d" : t.ui, transform: on ? "rotate(-8deg) scale(1.08)" : undefined }}>
                {locked ? <Lock size={14} className="text-[#8b92a1]" /> : <Castle size={16} strokeWidth={2.6} />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline gap-2">
                  <span className="truncate text-[13.5px] font-black">{locked ? "???" : t.name}</span>
                  <span className="truncate text-[11px] font-bold text-[#8b92a1]">{t.subject}</span>
                </span>
                {s ? (
                  <span className="mt-1 flex items-center gap-2">
                    <span className="bar h-[6px] flex-1" style={{ ["--fill" as string]: t.ui }}>
                      <i style={{ width: `${Math.min(100, (tilesFor(s.lectures) / 120) * 100)}%` }} />
                    </span>
                    <span className="text-[10.5px] font-extrabold text-[#8b92a1]">
                      {s.lectures} lec · Lv {townLevel(s.xp)}
                    </span>
                  </span>
                ) : (
                  <span className="text-[11px] font-bold text-[#6b7282]">Undiscovered</span>
                )}
              </span>
            </button>
          );
        })}
      </div>

      {/* lecture trail */}
      <div style={{ ["--ac" as string]: th.ui }}>
        <div className="mb-2 flex items-center justify-between">
          <span className="label">Lecture trail · {th.name}</span>
          <span className="text-[11px] font-extrabold" style={{ color: th.ui }}>
            {cur.lectures} done
          </span>
        </div>
        <div className="grid gap-1.5" style={{ gridTemplateColumns: "repeat(12, minmax(0,1fr))" }}>
          {Array.from({ length: PIPS }).map((_, i) => (
            <button key={i} className="pip" data-on={i < cur.lectures} data-next={i === cur.lectures} onClick={() => i === cur.lectures && p.onLecture()} aria-label={`lecture ${i + 1}`} style={{ transitionDelay: `${(i % 12) * 12}ms` }} />
          ))}
        </div>
        <AnimatePresence>
          {cur.lectures > PIPS && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="mt-1.5 text-right text-[11px] font-extrabold text-[#8b92a1]">
              +{cur.lectures - PIPS} more
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* actions */}
      <div className="flex flex-col gap-3">
        <button className="chunky flex items-center justify-center gap-2 px-4 py-3.5 text-[15px]" onClick={p.onLecture}>
          <BookCheck size={19} strokeWidth={2.8} /> Complete a lecture <span className="rounded-lg bg-black/15 px-1.5 py-0.5 text-[11px]">+{LECTURE_XP} XP</span>
        </button>
        <div className="grid grid-cols-4 gap-2">
          {[25, 100, 500, 2000].map((n) => (
            <button key={n} className="chunky chunky-dark px-2 py-2.5 text-[13px]" style={{ ["--e" as string]: "#0e1015" }} onClick={() => p.onXp(n)}>
              <span className="text-[#ffb27f]">+{n}</span>
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <button className="chunky chunky-violet flex items-center justify-center gap-1.5 px-3 py-3 text-[13px]" onClick={p.onDiscover} disabled={!canDiscover}>
            <Sparkles size={16} strokeWidth={2.8} /> New island
          </button>
          <button className="chunky chunky-teal flex items-center justify-center gap-1.5 px-3 py-3 text-[13px]" onClick={() => p.onLectures(5)}>
            <FastForward size={16} strokeWidth={2.8} /> +5 lectures
          </button>
          <button className="chunky chunky-gold flex items-center justify-center gap-1.5 px-3 py-3 text-[13px]" onClick={p.onEmpire}>
            <Flame size={16} strokeWidth={2.8} /> Empire
          </button>
          <button className="chunky chunky-dark flex items-center justify-center gap-1.5 px-3 py-3 text-[13px]" onClick={p.onReset}>
            <RotateCcw size={15} strokeWidth={2.8} /> Reset
          </button>
        </div>
        <button className={`chunky ${p.auto ? "chunky-teal" : "chunky-dark"} flex items-center justify-center gap-2 px-4 py-3 text-[13.5px]`} onClick={p.onAuto}>
          {p.auto ? <Pause size={16} strokeWidth={2.8} /> : <Play size={16} strokeWidth={2.8} />}
          {p.auto ? "Studying… tap to pause" : "Auto-study (simulate a term)"}
          {p.auto && <Zap size={14} className="animate-pulse" />}
        </button>
      </div>

      {/* view */}
      <div className="flex flex-col gap-3 border-t-[1.5px] border-[#2a2f39] pt-4">
        <Row label="Card shape">
          <Seg
            value={p.mode}
            onChange={p.onMode}
            options={[
              { v: "wide", label: "Wide" },
              { v: "square", label: "Square" },
              { v: "compact", label: "Banner" },
            ]}
          />
        </Row>
        <Row label="Daylight">
          <Seg
            value={p.tod}
            onChange={p.onTod}
            options={[
              { v: "day", label: <Sun size={15} /> },
              { v: "dusk", label: <Sunset size={15} /> },
              { v: "night", label: <Moon size={15} /> },
            ]}
          />
        </Row>
        <Row label="Quality">
          <Seg
            value={p.quality}
            onChange={p.onQuality}
            options={[
              { v: "auto", label: "Auto" },
              { v: 2, label: "High" },
              { v: 1, label: "Med" },
              { v: 0, label: "Low" },
            ]}
          />
        </Row>
      </div>
    </aside>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-[12.5px] font-extrabold text-[#8b92a1]">{label}</span>
      {children}
    </div>
  );
}
