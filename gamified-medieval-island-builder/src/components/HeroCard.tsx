import { useEffect, useRef, useState, type MutableRefObject } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BookOpen, Castle, Crown, Gauge, Layers, Map as MapIcon, Sparkles, Swords, Hammer } from "lucide-react";
import { RealmEngine, type EngineEvent, type QualityMode, type Stats, type TimeOfDay } from "../game/engine";
import { THEMES, occupantName } from "../game/themes";
import { levelInfo, totalLectures, totalXp, type Progress } from "../game/progress";
import { rankTitle, townLevel, tilesFor, xpForTown } from "../game/world";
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
};

const SIZES: Record<CardMode, { h: string; max: string }> = {
  wide: { h: "clamp(480px, 68vh, 660px)", max: "100%" },
  square: { h: "min(640px, 92vw)", max: "640px" },
  compact: { h: "340px", max: "100%" },
};

export default function HeroCard({ progress, selected, onSelect, tod, quality, mode, engineRef, student }: Props) {
  const cv = useRef<HTMLCanvasElement>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const idRef = useRef(1);
  const progRef = useRef(progress);
  progRef.current = progress;
  const selRef = useRef(selected);
  selRef.current = selected;
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const [ready, setReady] = useState(false);

  const push = (t: Omit<Toast, "id">) => {
    const id = idRef.current++;
    setToasts((a) => [...a.slice(-2), { ...t, id }]);
    setTimeout(() => setToasts((a) => a.filter((x) => x.id !== id)), 3400);
  };

  useEffect(() => {
    const e = new RealmEngine(cv.current!, {
      onSelect: (i) => onSelectRef.current(i),
      onStats: setStats,
      onEvent: (ev: EngineEvent) => {
        const th = THEMES[ev.island];
        if (ev.type === "grow") push({ icon: "map", title: `${th.name} grew`, sub: `+${ev.added} new land ${ev.added === 1 ? "tile" : "tiles"}`, color: th.ui });
        else if (ev.type === "upgrade") {
          if (ev.keep) push({ icon: "keep", title: `${occupantName(th, "keep", ev.keep)} raised!`, sub: `${th.name}'s keep reached tier ${ev.keep}`, color: th.ui });
          else push({ icon: "up", title: `${ev.count} ${ev.count === 1 ? "building" : "buildings"} upgraded`, sub: `${th.name} is prospering`, color: th.ui });
        } else push({ icon: "new", title: `New island discovered`, sub: `${th.name} · ${th.epithet}`, color: th.ui });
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

  // keep islands clear of the HUD
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const f = () => setNarrow(window.innerWidth < 720);
    f();
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, []);
  useEffect(() => {
    const compact = mode === "compact";
    engineRef.current?.setPadding({ l: 26, r: 26, t: compact ? (narrow ? 96 : 74) : narrow ? 150 : 104, b: compact ? 50 : 112 });
  }, [mode, narrow, engineRef, ready]);

  const total = totalXp(progress);
  const lv = levelInfo(total);
  const sel = THEMES[Math.min(selected, progress.islands.length - 1)];
  const si = progress.islands[Math.min(selected, progress.islands.length - 1)];
  const tl = townLevel(si.xp);
  const tCur = xpForTown(tl);
  const tNext = xpForTown(tl + 1);
  const tPct = Math.max(0, Math.min(1, (si.xp - tCur) / (tNext - tCur)));
  const size = SIZES[mode];
  const compact = mode === "compact";

  return (
    <div
      className="relative mx-auto w-full overflow-hidden rounded-[28px] border-[1.5px] border-[#333844] bg-[#0c2a3d] shadow-[0_30px_80px_-30px_rgba(0,0,0,.8)]"
      style={{ height: size.h, maxWidth: size.max, transition: "height .7s var(--ease), max-width .7s var(--ease)" }}
    >
      <canvas ref={cv} className="absolute inset-0 h-full w-full" />
      {/* soft vignette so the HUD always reads */}
      <div className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(120% 90% at 50% 50%, transparent 55%, rgba(8,12,20,.55) 100%), linear-gradient(180deg, rgba(10,14,22,.55) 0, transparent 26%, transparent 76%, rgba(10,14,22,.5) 100%)" }} />

      {/* top-left: player + xp */}
      <motion.div initial={{ opacity: 0, y: -16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15, type: "spring", stiffness: 160, damping: 18 }} className="absolute left-4 top-4 w-[min(320px,calc(100%-2rem))] rounded-[20px] border-[1.5px] border-[#333844] bg-[#14171d]/85 p-3 shadow-xl backdrop-blur-md">
        <div className="flex items-center gap-3">
          <div className="grid h-11 w-11 flex-none place-items-center rounded-2xl text-[#1b1209]" style={{ background: "linear-gradient(135deg,#ffb27f,#ff8a5b)", boxShadow: "0 3px 0 #c9501f" }}>
            <Crown size={22} strokeWidth={2.6} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline gap-2">
              <span className="truncate text-[15px] font-black leading-none">{student}</span>
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#ff8a5b]">{rankTitle(lv.level)}</span>
            </div>
            <div className="mt-1.5 flex items-center gap-2">
              <div className="bar flex-1" style={{ ["--fill" as string]: "linear-gradient(90deg,#ff8a5b,#ffb27f)" }}>
                <i style={{ width: `${Math.max(3, lv.pct * 100)}%` }} />
              </div>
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

      {/* top-right stats */}
      <motion.div initial={{ opacity: 0, y: -16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25, type: "spring", stiffness: 160, damping: 18 }} className="absolute right-4 top-4 flex flex-wrap justify-end gap-2 max-sm:left-4 max-sm:top-[92px] max-sm:justify-start">
        <Chip icon={<BookOpen size={14} />} label="Lectures" value={totalLectures(progress)} color="#ff8a5b" />
        <Chip icon={<Castle size={14} />} label="Towns" value={progress.islands.length} color="#6cc8ff" />
        {!compact && <Chip icon={<Layers size={14} />} label="Land" value={progress.islands.reduce((a, s) => a + tilesFor(s.lectures), 0)} color="#6fd35b" />}
        {!compact && <Chip icon={<Hammer size={14} />} label="Buildings" value={stats?.buildings ?? 0} color="#ffc94d" />}
      </motion.div>

      {/* bottom-left: selected town */}
      {!compact && (
        <AnimatePresence mode="wait">
          <motion.div
            key={sel.id}
            initial={{ opacity: 0, x: -24, scale: 0.97 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: -16, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 220, damping: 22 }}
            className="absolute bottom-4 left-4 w-[min(330px,calc(100%-2rem))] rounded-[20px] border-[1.5px] bg-[#14171d]/85 p-3 shadow-xl backdrop-blur-md"
            style={{ borderColor: sel.ui + "66" }}
          >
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
              <i style={{ width: `${Math.max(4, tPct * 100)}%` }} />
            </div>
            <div className="mt-1 flex justify-between text-[10.5px] font-bold text-[#8b92a1]">
              <span>{si.xp.toLocaleString()} town XP</span>
              <span>next upgrade wave · {Math.ceil(tNext).toLocaleString()} XP</span>
            </div>
          </motion.div>
        </AnimatePresence>
      )}

      {/* bottom-right: performance */}
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.6 }} className="pointer-events-none absolute bottom-4 right-4 hidden items-center gap-2 rounded-full border border-[#333844] bg-[#14171d]/80 px-3 py-1.5 text-[11px] font-extrabold text-[#8b92a1] backdrop-blur-md sm:flex">
        <Gauge size={13} className="text-[#6fd35b]" />
        <span className="text-[#eef0f4]">{stats?.fps ?? 60} fps</span>
        <span className="opacity-40">·</span>
        <span>{["Low", "Med", "High"][stats?.quality ?? 2]}</span>
        <span className="opacity-40">·</span>
        <span>{(stats?.zoom ?? 1).toFixed(2)}×</span>
      </motion.div>

      {/* toasts */}
      <div className="pointer-events-none absolute left-1/2 top-[84px] z-10 flex -translate-x-1/2 flex-col items-center gap-2 max-md:top-[190px]">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div key={t.id} layout initial={{ opacity: 0, y: -22, scale: 0.85 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -10, scale: 0.9, filter: "blur(4px)" }} transition={{ type: "spring", stiffness: 340, damping: 24 }} className="flex items-center gap-3 rounded-2xl border-[1.5px] bg-[#14171d]/92 py-2 pl-2.5 pr-4 shadow-2xl backdrop-blur-md" style={{ borderColor: t.color + "88" }}>
              <div className="grid h-8 w-8 place-items-center rounded-xl" style={{ background: t.color, color: "#12141a" }}>
                {t.icon === "map" ? <MapIcon size={16} strokeWidth={2.6} /> : t.icon === "new" ? <Sparkles size={16} strokeWidth={2.6} /> : t.icon === "keep" ? <Castle size={16} strokeWidth={2.6} /> : <Hammer size={16} strokeWidth={2.6} />}
              </div>
              <div className="leading-tight">
                <div className="text-[13px] font-black">{t.title}</div>
                <div className="text-[11px] font-bold text-[#8b92a1]">{t.sub}</div>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}

function Chip({ icon, label, value, color }: { icon: React.ReactNode; label: string; value: number; color: string }) {
  return (
    <div className="group flex items-center gap-2 rounded-full border-[1.5px] border-[#333844] bg-[#14171d]/85 py-1.5 pl-1.5 pr-3.5 shadow-lg backdrop-blur-md transition-transform duration-300 hover:-translate-y-0.5" style={{ transitionTimingFunction: "var(--ease)" }}>
      <span className="grid h-6 w-6 place-items-center rounded-full text-[#12141a] transition-transform duration-300 group-hover:rotate-[-12deg] group-hover:scale-110" style={{ background: color }}>
        {icon}
      </span>
      <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#8b92a1]">{label}</span>
      <CountUp value={value} className="text-[14px] font-black" />
    </div>
  );
}
