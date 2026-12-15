import { useEffect, useRef, useState, type MutableRefObject } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BookOpen, Castle, Crown, Hammer, Layers, Map as MapIcon, Sparkles, Swords, TrendingUp } from "lucide-react";
import { RealmEngine, type EngineEvent, type QualityMode, type Stats, type TimeOfDay } from "../game/engine";
import { THEMES } from "../game/themes";
import { levelInfo, totalLectures, totalXp, type Progress } from "../game/progress";
import { MAX_LEVEL, rankTitle, tierOf, planOf, tilesFor, townLevel, xpForTown } from "../game/world";
import { CountUp } from "./ui";

export type CardMode = "wide" | "square" | "compact";
type Toast = { id: number; icon: "map" | "up" | "new" | "keep"; title: string; sub: string; color: string };

type Props = {
  progress: Progress;
  selected: number;
  onSelect: (i: number) => void;
  tod: TimeOfDay;
  quality: QualityMode;
  mode: CardMode;
  engineRef: MutableRefObject<RealmEngine | null>;
  student: string;
  onStats: (s: Stats) => void;
};

const SIZES: Record<CardMode, { h: string; max: string }> = {
  wide: { h: "clamp(500px, 70vh, 680px)", max: "100%" },
  square: { h: "min(640px, 92vw)", max: "640px" },
  compact: { h: "340px", max: "100%" },
};
const ICONS = { map: MapIcon, up: TrendingUp, new: Sparkles, keep: Castle };

export default function HeroCard({ progress, selected, onSelect, tod, quality, mode, engineRef, student, onStats }: Props) {
  const cv = useRef<HTMLCanvasElement>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const idRef = useRef(1);
  const progRef = useRef(progress);
  progRef.current = progress;
  const selRef = useRef(selected);
  selRef.current = selected;
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const onStatsRef = useRef(onStats);
  onStatsRef.current = onStats;
  const [ready, setReady] = useState(false);
  const [hud, setHud] = useState<Stats | null>(null);

  useEffect(() => {
    const push = (t: Omit<Toast, "id">) => {
      const id = idRef.current++;
      setToasts((a) => [...a.slice(-2), { ...t, id }]);
      setTimeout(() => setToasts((a) => a.filter((x) => x.id !== id)), 3400);
    };
    const e = new RealmEngine(cv.current!, {
      onSelect: (i) => onSelectRef.current(i),
      onStats: (s) => {
        setHud(s);
        onStatsRef.current(s);
      },
      onEvent: (ev: EngineEvent) => {
        const th = THEMES[ev.island];
        if (ev.type === "grow") push({ icon: "map", title: `${th.name} grew`, sub: `+${ev.added} new land ${ev.added === 1 ? "tile" : "tiles"}`, color: th.ui });
        else if (ev.type === "upgrade") {
          if (ev.keep) push({ icon: "keep", title: `${th.keepNames[ev.keep - 1]} raised!`, sub: `${th.name}'s keep reached tier ${ev.keep}`, color: th.ui });
          else push({ icon: "up", title: `${ev.count} ${ev.count === 1 ? "building" : "buildings"} upgraded`, sub: `${th.name} is prospering`, color: th.ui });
        } else push({ icon: "new", title: "New island discovered", sub: `${th.name} · ${th.epithet}`, color: th.ui });
      },
    });
    engineRef.current = e;
    e.setProgress(progRef.current.islands);
    e.setSelected(selRef.current);
    setReady(true);
    return () => {
      e.destroy();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    engineRef.current?.setProgress(progress.islands);
  }, [progress, engineRef, ready]);
  useEffect(() => engineRef.current?.setSelected(selected), [selected, engineRef, ready]);
  useEffect(() => engineRef.current?.setTime(tod), [tod, engineRef, ready]);
  useEffect(() => engineRef.current?.setQuality(quality), [quality, engineRef, ready]);

  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const f = () => setNarrow(window.innerWidth < 720);
    f();
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, []);
  useEffect(() => {
    const compact = mode === "compact";
    engineRef.current?.setPadding({ l: 26, r: 26, t: compact ? (narrow ? 100 : 78) : narrow || mode === "square" ? 152 : 104, b: compact ? 56 : 116 });
  }, [mode, narrow, engineRef, ready]);

  const total = totalXp(progress);
  const lv = levelInfo(total);
  const idx = Math.min(selected, progress.islands.length - 1);
  const sel = THEMES[idx];
  const si = progress.islands[idx];
  const tl = townLevel(si.xp);
  const tCur = xpForTown(tl);
  const tNext = xpForTown(tl + 1);
  const tPct = tl >= MAX_LEVEL ? 1 : Math.max(0, Math.min(1, (si.xp - tCur) / (tNext - tCur)));
  const keepTier = tierOf(planOf(idx).plots[0], tl);
  const size = SIZES[mode];
  const compact = mode === "compact";

  return (
    <div className="relative mx-auto w-full overflow-hidden rounded-[28px] border-[1.5px] border-[#333844] bg-[#0c2a3d] shadow-[0_30px_80px_-30px_rgba(0,0,0,.8)]" style={{ height: size.h, maxWidth: size.max, transition: "height .7s var(--ease), max-width .7s var(--ease)" }}>
      <div className="absolute inset-0">
        <canvas ref={cv} className="block h-full w-full cursor-pointer touch-manipulation" />
      </div>
      <div className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(120% 90% at 50% 50%, transparent 58%, rgba(8,12,20,.5) 100%), linear-gradient(180deg, rgba(10,14,22,.5) 0, transparent 22%, transparent 80%, rgba(10,14,22,.45) 100%)" }} />

      {/* player + xp */}
      <motion.div initial={{ opacity: 0, y: -16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15, type: "spring", stiffness: 160, damping: 18 }} className="absolute left-4 top-4 w-[min(320px,calc(100%-2rem))] rounded-[20px] border-[1.5px] border-[#333844] bg-[#14171d]/92 p-3 shadow-xl">
        <div className="flex items-center gap-3">
          <div className="grid h-11 w-11 flex-none place-items-center rounded-2xl text-[#1b1209]" style={{ background: "linear-gradient(135deg,#ffb27f,#ff8a5b)", boxShadow: "0 3px 0 #c9501f" }}>
            <Crown size={22} strokeWidth={2.6} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline gap-2">
              <span className="truncate text-[15px] font-black leading-none">{student}</span>
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#ff8a5b]">{rankTitle(lv.level)}</span>
            </div>
            <div className="bar mt-1.5" style={{ ["--fill" as string]: "linear-gradient(90deg,#ff8a5b,#ffb27f)" }}>
              <i style={{ width: `${Math.max(3, Math.min(100, lv.pct * 100))}%` }} />
            </div>
            <div className="mt-1 flex justify-between text-[11px] font-bold text-[#8b92a1]">
              <span>
                <CountUp value={lv.into} className="text-[#eef0f4]" /> / {lv.need.toLocaleString()} XP
              </span>
              <span>Total {total.toLocaleString()}</span>
            </div>
          </div>
          <motion.div key={lv.level} initial={{ scale: 0.4, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 260, damping: 12 }} className="grid h-11 w-11 flex-none place-items-center rounded-2xl bg-[#2b303a] text-center leading-none" style={{ boxShadow: "0 4px 0 #14171d" }}>
            <div>
              <div className="text-[8px] font-black uppercase tracking-widest text-[#8b92a1]">LVL</div>
              <div className="text-[18px] font-black">{lv.level}</div>
            </div>
          </motion.div>
        </div>
      </motion.div>

      {/* stats */}
      <motion.div initial={{ opacity: 0, y: -16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25, type: "spring", stiffness: 160, damping: 18 }} className={`absolute flex flex-wrap gap-2 max-sm:left-4 max-sm:top-[92px] max-sm:justify-start ${mode === "square" ? "left-4 top-[92px] justify-start" : "right-4 top-4 justify-end"}`}>
        <Chip icon={<BookOpen size={14} />} label="Lectures" value={totalLectures(progress)} color="#ff8a5b" />
        <Chip icon={<Castle size={14} />} label="Realms" value={progress.islands.length} color="#6cc8ff" />
        {!compact && <Chip icon={<Layers size={14} />} label="Land" value={progress.islands.reduce((a, s) => a + tilesFor(s.lectures), 0)} color="#6fd35b" />}
        {!compact && <Chip icon={<Hammer size={14} />} label="Buildings" value={hud?.buildings ?? 0} color="#ffc94d" />}
      </motion.div>

      {/* selected realm */}
      {!compact && (
        <AnimatePresence mode="wait">
          <motion.div key={sel.id} initial={{ opacity: 0, x: -24, scale: 0.97 }} animate={{ opacity: 1, x: 0, scale: 1 }} exit={{ opacity: 0, x: -16, scale: 0.97 }} transition={{ type: "spring", stiffness: 220, damping: 22 }} className="absolute bottom-4 left-4 w-[min(340px,calc(100%-2rem))] rounded-[20px] border-[1.5px] bg-[#14171d]/92 p-3 shadow-xl" style={{ borderColor: sel.ui + "66" }}>
            <div className="flex items-center gap-3">
              <div className="grid h-10 w-10 flex-none place-items-center rounded-xl" style={{ background: sel.ui, color: "#12141a", boxShadow: `0 3px 0 ${sel.ui}88` }}>
                <Swords size={19} strokeWidth={2.6} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-2">
                  <span className="text-[15px] font-black leading-none">{sel.name}</span>
                  <span className="truncate text-[11px] font-bold text-[#8b92a1]">{sel.epithet}</span>
                </div>
                <div className="mt-1 text-[11px] font-bold" style={{ color: sel.ui }}>
                  {sel.subject} · {si.lectures} lectures · {tilesFor(si.lectures)} tiles
                </div>
              </div>
              <div className="text-right leading-none">
                <div className="text-[8px] font-black uppercase tracking-widest text-[#8b92a1]">Town</div>
                <div className="text-[20px] font-black">{tl}</div>
              </div>
            </div>
            <div className="bar mt-2.5" style={{ ["--fill" as string]: sel.ui }}>
              <i style={{ width: `${Math.max(3, tPct * 100)}%` }} />
            </div>
            <div className="mt-1.5 flex justify-between text-[11px] font-bold text-[#8b92a1]">
              <span>{keepTier > 0 ? sel.keepNames[keepTier - 1] : "—"}</span>
              <span>{tl >= MAX_LEVEL ? "Max level" : `${(tNext - si.xp).toLocaleString()} XP to Town ${tl + 1}`}</span>
            </div>
          </motion.div>
        </AnimatePresence>
      )}

      {/* toasts */}
      <div className="pointer-events-none absolute bottom-4 right-4 flex w-[min(300px,calc(100%-2rem))] flex-col items-end gap-2">
        <AnimatePresence>
          {toasts.map((t) => {
            const I = ICONS[t.icon];
            return (
              <motion.div key={t.id} layout initial={{ opacity: 0, x: 40, scale: 0.9 }} animate={{ opacity: 1, x: 0, scale: 1 }} exit={{ opacity: 0, x: 30, scale: 0.92 }} transition={{ type: "spring", stiffness: 300, damping: 26 }} className="flex w-full items-center gap-3 rounded-2xl border-[1.5px] bg-[#14171d]/94 p-2.5 shadow-xl" style={{ borderColor: t.color + "77" }}>
                <div className="grid h-9 w-9 flex-none place-items-center rounded-xl" style={{ background: t.color, color: "#12141a" }}>
                  <I size={18} strokeWidth={2.6} />
                </div>
                <div className="min-w-0">
                  <div className="truncate text-[13px] font-black leading-tight">{t.title}</div>
                  <div className="truncate text-[11px] font-bold text-[#8b92a1]">{t.sub}</div>
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </div>
  );
}

function Chip({ icon, label, value, color }: { icon: React.ReactNode; label: string; value: number; color: string }) {
  return (
    <motion.div whileHover={{ y: -2 }} className="flex items-center gap-2 rounded-2xl border-[1.5px] border-[#333844] bg-[#14171d]/92 px-3 py-2">
      <span style={{ color }}>{icon}</span>
      <div className="leading-none">
        <div className="text-[8px] font-black uppercase tracking-widest text-[#8b92a1]">{label}</div>
        <CountUp value={value} className="text-[15px] font-black" />
      </div>
    </motion.div>
  );
}
