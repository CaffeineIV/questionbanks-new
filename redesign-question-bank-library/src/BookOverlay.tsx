import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { animate, motion, useMotionValue, useMotionValueEvent, useTransform } from "framer-motion";
import { Book, BH, BW } from "./Book";
import { bankQuestions, type Bank, type Question } from "./data";
import { DEFAULT_SETTINGS, LeftPage, RightPage, bankSolved, type Settings } from "./Pages";
import { sfx } from "./sfx";
import type { StoreState } from "./store";

/** Where the shelf book was when it was clicked (so we can fly out of / back into the exact slot). */
export interface Pose {
  cx: number;
  cy: number;
  /** pose at the moment of the click (hovered) */
  rotY: number;
  lift: number;
  scale: number;
  /** resting pose on the shelf (what we settle back into) */
  restRotY: number;
  restScale: number;
}

export const CLOSED_ROT = 22;
const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
const SPRING_FLY = { type: "spring", stiffness: 150, damping: 13.5, mass: 1 } as const;
const SPRING_OPEN = { type: "spring", stiffness: 70, damping: 12.5, mass: 1 } as const;

function fit() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  return Math.max(0.28, Math.min(1.12, (w - 40) / (2 * BW), (h - 56) / BH));
}

interface Props {
  bank: Bank;
  pose: Pose;
  answers: StoreState["answers"];
  onClosed: () => void;
  onStart: (qs: Question[], settings: Settings) => void;
}

export function BookOverlay({ bank, pose, answers, onClosed, onStart }: Props) {
  const [s, setS] = useState(fit);
  const sMv = useMotionValue(s);
  const vw = useMotionValue(window.innerWidth);
  const vh = useMotionValue(window.innerHeight);

  const fly = useMotionValue(0);
  const open = useMotionValue(0);
  const home = useMotionValue(0);
  const bump = useMotionValue(0);
  const exit = useMotionValue(0);

  const [ready, setReady] = useState(false); // pages become interactive
  const state = useRef({ closing: false, landed: false, slammed: false, shut: false });

  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);

  useEffect(() => {
    const onResize = () => {
      const v = fit();
      setS(v);
      sMv.set(v);
      vw.set(window.innerWidth);
      vh.set(window.innerHeight);
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [sMv, vw, vh]);

  /* ───── motion mapping ───── */
  const x = useTransform([fly, open, sMv, vw, home], (v: number[]) => {
    const [f, o, sv, w] = v;
    return (pose.cx - w / 2) * (1 - f) + o * (BW / 2) * sv;
  });
  const y = useTransform([fly, bump, vh, home], (v: number[]) => {
    const [f, b, h, hm] = v;
    return (pose.cy - h / 2 + pose.lift * (1 - hm)) * (1 - f) + b * 7;
  });
  const scale = useTransform([fly, sMv, home], (v: number[]) => {
    const [f, sv, hm] = v;
    const s0 = pose.scale + (pose.restScale - pose.scale) * hm;
    return s0 + (sv - s0) * f;
  });
  const rotY = useTransform([fly, open, home], (v: number[]) => {
    const [f, o, hm] = v;
    const r0 = pose.rotY + (pose.restRotY - pose.rotY) * hm;
    return (r0 + (CLOSED_ROT - r0) * f) * (1 - clamp01(o));
  });
  const rotX = useTransform([fly, open], (v: number[]) => -9 * v[0] * (1 - clamp01(v[1])));
  const angle = useTransform(open, (o) => Math.min(0, -180 * o));
  const backdrop = useTransform([fly, exit], (v: number[]) => clamp01(v[0]) * (1 - v[1]));
  const stageOpacity = useTransform(exit, (e) => 1 - e);

  // shadow on the table under the book
  const shW = useTransform([open, sMv], (v: number[]) => BW * v[1] * (1 + v[0]) * 0.98);
  const shX = useTransform([open, sMv, shW], (v: number[]) => -v[0] * (BW / 2) * v[1] - v[2] / 2);
  const shO = useTransform([fly, open], (v: number[]) => clamp01(v[0]) * 0.55);
  const shXX = useTransform([shX, fly, vw], (v: number[]) => v[0] + (pose.cx - v[2] / 2) * (1 - v[1]));
  const shY = useTransform([fly, vh], (v: number[]) => (pose.cy - v[1] / 2) * (1 - v[0]));

  /* ───── sequence ───── */
  const timers = useRef<number[]>([]);
  const later = (fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms));
  };

  useEffect(() => {
    const st = state.current;
    sfx.pull();
    const c1 = animate(fly, 1, SPRING_FLY);
    let c2: ReturnType<typeof animate> | undefined;
    later(() => {
      if (st.closing) return;
      sfx.cover();
      c2 = animate(open, 1, SPRING_OPEN);
    }, 470);
    later(() => setReady(true), 470 + 520);
    const list = timers.current;
    return () => {
      c1.stop();
      c2?.stop();
      list.forEach(clearTimeout);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useMotionValueEvent(fly, "change", (v) => {
    const st = state.current;
    if (!st.closing && !st.landed && v >= 0.985) {
      st.landed = true;
      sfx.thud(0.45);
    }
  });
  useMotionValueEvent(open, "change", (v) => {
    const st = state.current;
    if (!st.closing && !st.slammed && v >= 0.985) {
      st.slammed = true;
      sfx.thud(1);
      bump.set(1);
      animate(bump, 0, { type: "spring", stiffness: 320, damping: 9 });
    }
    if (st.closing && !st.shut && v <= 0.03) {
      st.shut = true;
      sfx.thud(0.8);
    }
  });

  const close = useCallback(() => {
    const st = state.current;
    if (st.closing) return;
    st.closing = true;
    setReady(false);
    sfx.closeSwish();
    animate(open, 0, { type: "spring", stiffness: 130, damping: 20 });
    later(() => {
      sfx.pull();
      animate(fly, 0, { type: "spring", stiffness: 160, damping: 19 });
      animate(home, 1, { duration: 0.4, ease: "easeOut" });
    }, 360);
    later(() => {
      sfx.thud(0.4);
      onClosed();
    }, 360 + 520);
  }, [open, fly, home, onClosed]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);

  /* ───── data ───── */
  const all = useMemo(() => bankQuestions(bank), [bank]);
  const pool = useMemo(
    () => all.filter((q) => selected.has(q.sectionId) && settings.types[q.type] && (settings.repeat || !answers[q.id])),
    [all, selected, settings.types, settings.repeat, answers],
  );
  const count = settings.length === 0 ? pool.length : Math.min(settings.length, pool.length);

  const start = () => {
    if (state.current.closing || count === 0) return;
    state.current.closing = true;
    let list = [...pool];
    if (settings.order === "random") {
      for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [list[i], list[j]] = [list[j], list[i]];
      }
    }
    list = list.slice(0, count);
    setReady(false);
    sfx.start();
    animate(exit, 1, { duration: 0.32, ease: "easeIn" });
    later(() => onStart(list, settings), 340);
  };

  const toggle = (id: string) =>
    setSelected((prev) => {
      const n = new Set(prev);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  const setAll = (on: boolean) => setSelected(on ? new Set(bank.sections.map((s) => s.id)) : new Set());

  const solved = bankSolved(bank, answers);

  return (
    <div className="fixed inset-0 z-50" style={{ overflow: "hidden" }}>
      <motion.div
        className="absolute inset-0"
        style={{ background: "rgba(8,9,12,.8)", backdropFilter: "blur(5px)", opacity: backdrop }}
        onClick={() => ready && close()}
      />

      <motion.div className="absolute inset-0" style={{ opacity: stageOpacity, pointerEvents: "none" }}>
        {/* shadow */}
        <motion.div
          style={{
            position: "absolute",
            left: "50%",
            top: "50%",
            height: 46,
            marginTop: (BH * s) / 2 - 16,
            borderRadius: "50%",
            background: "radial-gradient(closest-side, rgba(0,0,0,.9), rgba(0,0,0,0))",
            width: shW,
            x: shXX,
            opacity: shO,
            y: shY,
          }}
        />
        <motion.div style={{ position: "absolute", left: "50%", top: "50%", width: 0, height: 0, x, y }}>
          <motion.div
            style={{
              position: "absolute",
              left: -BW / 2,
              top: -BH / 2,
              width: BW,
              height: BH,
              scale,
              rotateX: rotX,
              rotateY: rotY,
              transformPerspective: 1700,
              transformStyle: "preserve-3d",
              pointerEvents: ready ? "auto" : "none",
            }}
          >
            <Book
              bank={bank}
              angle={angle}
              solved={solved}
              left={
                <div style={{ height: "100%", opacity: ready ? 1 : 0, transition: "opacity .35s" }}>
                  <LeftPage bank={bank} selected={selected} onToggle={toggle} onAll={setAll} answers={answers} />
                </div>
              }
              right={
                <div style={{ height: "100%", opacity: ready ? 1 : 0, transition: "opacity .35s" }}>
                  <RightPage
                    bank={bank}
                    settings={settings}
                    set={setSettings}
                    pool={pool.length}
                    count={count}
                    onStart={start}
                    onClose={close}
                  />
                </div>
              }
            />
          </motion.div>
        </motion.div>
      </motion.div>
    </div>
  );
}
