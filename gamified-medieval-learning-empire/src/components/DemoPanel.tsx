import { AnimatePresence, motion } from "framer-motion";
import { BookOpen, Crown, Flame, Gauge, Lock, Moon, Play, Plus, RotateCcw, Square, Star, Sun, Sunset, Zap } from "lucide-react";
import { THEMES } from "../game/themes";
import type { Progress } from "../game/progress";
import type { QualityMode, Stats, TimeOfDay } from "../game/engine";
import { MAX_LEVEL, tilesFor, townLevel } from "../game/world";
import { Seg } from "./ui";
import type { CardMode } from "./HeroCard";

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
  stats: Stats | null;
};

function Btn({ children, onClick, cls = "", disabled }: { children: React.ReactNode; onClick: () => void; cls?: string; disabled?: boolean }) {
  return (
    <button onClick={onClick} disabled={disabled} className={`chunky flex items-center justify-center gap-1.5 px-3 py-2.5 text-[13px] ${cls}`}>
      {children}
    </button>
  );
}
const H = ({ children }: { children: React.ReactNode }) => <div className="mb-2 text-[10px] font-black uppercase tracking-[0.18em] text-[#8b92a1]">{children}</div>;

export default function DemoPanel(p: Props) {
  const full = p.progress.islands.length >= THEMES.length;
  return (
    <div className="space-y-4 rounded-[24px] border-[1.5px] border-[#333844] bg-[#1d2128] p-4 shadow-[0_24px_60px_-30px_rgba(0,0,0,.8)]">
      <div>
        <H>Demo · study progress</H>
        <div className="grid grid-cols-2 gap-2.5">
          <Btn onClick={p.onLecture}>
            <BookOpen size={15} strokeWidth={2.8} /> +1 Lecture
          </Btn>
          <Btn onClick={() => p.onLectures(5)} cls="chunky-teal">
            <BookOpen size={15} strokeWidth={2.8} /> +5 Lectures
          </Btn>
          <Btn onClick={() => p.onXp(120)} cls="chunky-gold">
            <Zap size={15} strokeWidth={2.8} /> +120 XP
          </Btn>
          <Btn onClick={() => p.onXp(600)} cls="chunky-violet">
            <Flame size={15} strokeWidth={2.8} /> +600 XP
          </Btn>
        </div>
        <div className="mt-2.5 grid grid-cols-2 gap-2.5">
          <Btn onClick={p.onDiscover} disabled={full} cls="chunky-dark">
            <Plus size={15} strokeWidth={2.8} /> New island
          </Btn>
          <Btn onClick={p.onEmpire} cls="chunky-dark">
            <Crown size={15} strokeWidth={2.8} /> Max empire
          </Btn>
          <Btn onClick={p.onAuto} cls={p.auto ? "" : "chunky-dark"}>
            {p.auto ? <Square size={14} strokeWidth={2.8} /> : <Play size={14} strokeWidth={2.8} />} {p.auto ? "Stop" : "Auto-study"}
          </Btn>
          <Btn onClick={p.onReset} cls="chunky-dark">
            <RotateCcw size={14} strokeWidth={2.8} /> Reset
          </Btn>
        </div>
      </div>

      <div>
        <H>Realms</H>
        <div className="space-y-1.5">
          <AnimatePresence initial={false}>
            {THEMES.map((th, i) => {
              const s = p.progress.islands[i];
              if (!s)
                return (
                  <motion.div key={th.id} layout initial={{ opacity: 0 }} animate={{ opacity: 0.45 }} className="flex items-center gap-2.5 rounded-2xl border-[1.5px] border-dashed border-[#333844] px-3 py-2 text-[12px] font-bold text-[#8b92a1]">
                    <Lock size={14} /> <span>Undiscovered realm</span>
                  </motion.div>
                );
              const on = p.selected === i;
              const lvl = townLevel(s.xp);
              return (
                <motion.button
                  key={th.id}
                  layout
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  whileHover={{ x: 3 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => p.onSelect(i)}
                  className="flex w-full items-center gap-2.5 rounded-2xl border-[1.5px] px-3 py-2 text-left"
                  style={{ borderColor: on ? th.ui : "#333844", background: on ? th.ui + "1c" : "#262a33", transition: "background .3s, border-color .3s" }}
                >
                  <span className="h-3 w-3 flex-none rounded-full" style={{ background: th.ui, boxShadow: on ? `0 0 12px ${th.ui}` : "none" }} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-black leading-tight">{th.name}</span>
                    <span className="block truncate text-[11px] font-bold text-[#8b92a1]">
                      {th.subject} · {s.lectures} lec · {tilesFor(s.lectures)} tiles
                    </span>
                  </span>
                  <span className="rounded-lg bg-[#14171d] px-2 py-1 text-[11px] font-black" style={{ color: th.ui }}>
                    {lvl >= MAX_LEVEL ? "MAX" : `T${lvl}`}
                  </span>
                </motion.button>
              );
            })}
          </AnimatePresence>
        </div>
      </div>

      <div className="space-y-2.5">
        <H>View</H>
        <Seg id="tod" value={p.tod} onChange={p.onTod} options={[{ v: "day", label: <Sun size={14} className="mx-auto" /> }, { v: "dusk", label: <Sunset size={14} className="mx-auto" /> }, { v: "night", label: <Moon size={14} className="mx-auto" /> }]} />
        <Seg id="mode" value={p.mode} onChange={p.onMode} options={[{ v: "wide", label: "Wide" }, { v: "square", label: "Square" }, { v: "compact", label: "Compact" }]} />
        <Seg id="q" value={p.quality} onChange={p.onQuality} options={[{ v: "auto", label: "Auto" }, { v: "high", label: "High" }, { v: "low", label: "Light" }]} />
      </div>

      <div className="flex items-center justify-between rounded-2xl bg-[#14171d] px-3 py-2 text-[11px] font-bold text-[#8b92a1]">
        <span className="flex items-center gap-1.5">
          <Gauge size={13} className="text-[#6fd35b]" /> <b className="text-[#eef0f4]">{p.stats?.fps ?? 0}</b> fps
        </span>
        <span>{p.stats?.drawn ?? 0} draws</span>
        <span className="flex items-center gap-1">
          <Star size={12} className="text-[#ffc94d]" /> Q{p.stats?.quality ?? 2}
        </span>
      </div>
    </div>
  );
}
