import { useRef } from "react";
import { animate, motion, useMotionValue, useTransform } from "framer-motion";
import { BH, BW, Book } from "./Book";
import type { Bank } from "./data";
import type { Pose } from "./BookOverlay";
import { sfx, unlock } from "./sfx";

export const SC = 0.38;
const REST_ROT = 34;
const HOVER_ROT = 15;
const HOVER_LIFT = -16;
const HOVER_SCALE = 0.06;

interface Props {
  bank: Bank;
  solved: number;
  hidden: boolean;
  onOpen: (bank: Bank, pose: Pose) => void;
}

export function ShelfBook({ bank, solved, hidden, onOpen }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const hov = useMotionValue(0);
  const angle = useMotionValue(0);

  const rotY = useTransform(hov, (h) => REST_ROT + (HOVER_ROT - REST_ROT) * h);
  const y = useTransform(hov, (h) => HOVER_LIFT * h);
  const scale = useTransform(hov, (h) => SC * (1 + HOVER_SCALE * h));
  const shadowO = useTransform(hov, (h) => 0.6 - 0.25 * h);
  const shadowS = useTransform(hov, (h) => 1 - 0.1 * h);

  const enter = () => {
    sfx.hover();
    animate(hov, 1, { type: "spring", stiffness: 300, damping: 11 });
  };
  const leave = () => animate(hov, 0, { type: "spring", stiffness: 240, damping: 10 });

  const click = () => {
    unlock();
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const h = hov.get();
    const pose: Pose = {
      cx: r.left + r.width / 2,
      cy: r.top + r.height / 2,
      rotY: rotY.get(),
      lift: y.get(),
      scale: scale.get(),
      restRotY: REST_ROT,
      restScale: SC,
    };
    void h;
    hov.jump(0);
    onOpen(bank, pose);
  };

  return (
    <div
      ref={ref}
      role="button"
      tabIndex={0}
      aria-label={`Open ${bank.title}`}
      onPointerEnter={(e) => e.pointerType === "mouse" && enter()}
      onPointerLeave={(e) => e.pointerType === "mouse" && leave()}
      onFocus={(e) => e.currentTarget.matches(":focus-visible") && enter()}
      onBlur={leave}
      onClick={click}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && click()}
      style={{
        position: "relative",
        width: BW * SC,
        height: BH * SC,
        cursor: "pointer",
        visibility: hidden ? "hidden" : "visible",
        outline: "none",
        flex: "none",
      }}
    >
      <motion.div
        style={{
          position: "absolute",
          left: "50%",
          bottom: -7,
          width: BW * SC * 0.95,
          height: 26,
          marginLeft: -(BW * SC * 0.95) / 2 + 12,
          borderRadius: "50%",
          background: "radial-gradient(closest-side, rgba(0,0,0,.85), rgba(0,0,0,0))",
          opacity: shadowO,
          scaleX: shadowS,
        }}
      />
      <motion.div
        style={{
          position: "absolute",
          left: -(BW - BW * SC) / 2,
          top: -(BH - BH * SC) / 2,
          width: BW,
          height: BH,
          rotateY: rotY,
          y,
          scale,
          transformPerspective: 1700,
          transformStyle: "preserve-3d",
        }}
      >
        <Book bank={bank} angle={angle} solved={solved} />
      </motion.div>
    </div>
  );
}
