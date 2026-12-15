import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Castle } from "lucide-react";
import HeroCard, { type CardMode } from "./components/HeroCard";
import DemoPanel from "./components/DemoPanel";
import type { QualityMode, RealmEngine, Stats, TimeOfDay } from "./game/engine";
import { INITIAL, LECTURE_XP, empire, load, save, withLecture, withLectures, withNewIsland, withXp, type Progress } from "./game/progress";
import { THEMES } from "./game/themes";

export default function App() {
  const [progress, setProgress] = useState<Progress>(() => load());
  const [selected, setSelected] = useState(0);
  const [tod, setTod] = useState<TimeOfDay>("day");
  const [mode, setMode] = useState<CardMode>("wide");
  const [quality, setQuality] = useState<QualityMode>("auto");
  const [auto, setAuto] = useState(false);
  const [stats, setStats] = useState<Stats | null>(null);
  const engine = useRef<RealmEngine | null>(null);
  const progRef = useRef(progress);
  progRef.current = progress;
  const selRef = useRef(selected);
  selRef.current = selected;

  useEffect(() => save(progress), [progress]);

  const lecture = useCallback((i = selRef.current) => {
    const xp = LECTURE_XP + (progRef.current.islands[i].lectures % 3) * 5;
    setProgress((p) => withLecture(p, i, xp));
    engine.current?.popText(i, `+${xp} XP`, "#ffb27f");
  }, []);
  const lectures = (n: number) => {
    const i = selRef.current;
    setProgress((p) => withLectures(p, i, n));
    engine.current?.popText(i, `+${n} lectures`, THEMES[i].ui);
  };
  const addXp = (n: number) => {
    const i = selRef.current;
    setProgress((p) => withXp(p, i, n));
    engine.current?.popText(i, `+${n} XP`, "#ffd25e");
  };
  const discover = useCallback(() => {
    if (progRef.current.islands.length >= THEMES.length) return;
    const next = progRef.current.islands.length;
    setProgress((p) => withNewIsland(p));
    setSelected(next);
  }, []);
  const doEmpire = () => {
    setProgress(empire());
    engine.current?.celebrate(selRef.current);
    setTimeout(() => engine.current?.celebrate(selRef.current), 1400);
  };
  const reset = () => {
    setAuto(false);
    engine.current?.reset();
    setSelected(0);
    setProgress(INITIAL);
  };

  // simulate a whole term of studying
  useEffect(() => {
    if (!auto) return;
    let n = 0;
    const id = setInterval(() => {
      n++;
      const p = progRef.current;
      if (n % 9 === 0 && p.islands.length < THEMES.length) return discover();
      const i = Math.random() < 0.6 ? selRef.current : Math.floor(Math.random() * p.islands.length);
      if (n % 4 === 0) {
        setProgress((q) => withXp(q, i, 160));
        engine.current?.popText(i, "+160 XP", "#ffd25e");
      } else lecture(i);
    }, 1300);
    return () => clearInterval(id);
  }, [auto, discover, lecture]);

  return (
    <div className="min-h-screen px-4 pb-14 pt-5 sm:px-8">
      <div className="mx-auto max-w-[1280px]">
        <motion.header initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }} className="mb-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-2xl text-[#1b1209]" style={{ background: "#ff8a5b", boxShadow: "0 4px 0 #c9501f" }}>
              <Castle size={21} strokeWidth={2.8} />
            </div>
            <div className="leading-tight">
              <div className="text-[18px] font-black tracking-tight">Realmwright</div>
              <div className="text-[12px] font-bold text-[#8b92a1]">Every lecture raises your kingdom</div>
            </div>
          </div>
          <div className="hidden items-center gap-2 text-[12px] font-extrabold text-[#8b92a1] md:flex">
            <span className="h-2 w-2 animate-pulse rounded-full bg-[#6fd35b]" /> Hero card preview
          </div>
        </motion.header>

        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
          <motion.div initial={{ opacity: 0, y: 24, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}>
            <HeroCard progress={progress} selected={selected} onSelect={setSelected} tod={tod} quality={quality} mode={mode} engineRef={engine} student="Aria" onStats={setStats} />
          </motion.div>
          <motion.div initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.8, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}>
            <DemoPanel
              progress={progress}
              selected={selected}
              onSelect={setSelected}
              onLecture={() => lecture()}
              onLectures={lectures}
              onXp={addXp}
              onDiscover={discover}
              onEmpire={doEmpire}
              onReset={reset}
              auto={auto}
              onAuto={() => setAuto((a) => !a)}
              tod={tod}
              onTod={setTod}
              mode={mode}
              onMode={setMode}
              quality={quality}
              onQuality={setQuality}
              stats={stats}
            />
          </motion.div>
        </div>
      </div>
    </div>
  );
}
