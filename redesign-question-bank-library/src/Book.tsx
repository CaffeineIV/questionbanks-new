import type { CSSProperties, ReactNode } from "react";
import { motion, useTransform, type MotionValue } from "framer-motion";
import { bankCounts, type Bank } from "./data";

/** Size of ONE page, in design pixels. The open spread is 2 × BW wide. */
export const BW = 470;
export const BH = 640;

/**
 * Geometry.
 *  - the hard cover overhangs the page block by M px on the outer edge and V px on top / bottom
 *  - the page block is a *real* box (front face + fore-edge + top + bottom) with square corners,
 *    so every edge lines up perfectly with the face — no poking-out slivers, no mismatched corners.
 *  - left and right page share the exact same inset, so the open spread is perfectly mirrored.
 */
const M = 10;
const V = 8;

const PAPER_A = "#d8cfb9";
const PAPER_B = "#b9ae94";
const PAGE_BG = "#20242d";

interface Props {
  bank: Bank;
  /** cover hinge angle in degrees: 0 = closed, -180 = fully open */
  angle: MotionValue<number>;
  solved: number;
  left?: ReactNode;
  right?: ReactNode;
}

const plane: CSSProperties = { position: "absolute", backfaceVisibility: "hidden" };
const edgeStripes = (a: string, b: string) => `repeating-linear-gradient(90deg, ${a} 0 2px, ${b} 2px 3px)`;

export function Book({ bank, angle, solved, left, right }: Props) {
  const T = Math.round(bank.thick * 1.5);
  const total = bankCounts(bank).total;
  const pct = total ? Math.round((solved / total) * 100) : 0;
  const rightShade = useTransform(angle, [-180, -70, 0], [0, 0.18, 0.7]);
  const leftShade = useTransform(angle, [-180, -100, -60], [0, 0.35, 0.8]);

  // z layout (front → back)
  const zCoverOut = T / 2 + 2; // outside of the front cover
  const zPivot = T / 2 + 1; // hinge plane of the front cover
  const zPage = T / 2 - 0.5; // face of the page block
  const zBack = -T / 2 - 2; // back cover
  const P = T + 1; // depth of the page block (zPage → zPage - P)
  const pageW = BW - M;
  const pageH = BH - V * 2;

  return (
    <div style={{ position: "relative", width: BW, height: BH, transformStyle: "preserve-3d" }}>
      {/* back cover — same colour + frame as the inside of the front cover, so the spread is symmetric */}
      <div
        style={{
          ...plane,
          inset: 0,
          transform: `translateZ(${zBack}px)`,
          background: bank.color,
          boxShadow: `inset 0 0 0 3px ${bank.dark}`,
          borderRadius: "5px 16px 16px 5px",
          backfaceVisibility: "visible",
        }}
      />

      {/* spine */}
      <div
        style={{
          ...plane,
          left: 0,
          top: 0,
          width: zCoverOut - zBack,
          height: BH,
          transformOrigin: "0 50%",
          transform: `translateZ(${zBack}px) rotateY(-90deg)`,
          background: `linear-gradient(180deg, ${bank.dark} 0 7%, ${bank.color} 7% 93%, ${bank.dark} 93%)`,
          borderRadius: 4,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
          backfaceVisibility: "visible",
        }}
      >
        <div
          style={{
            writingMode: "vertical-rl",
            fontWeight: 900,
            fontSize: Math.max(11, Math.min(17, T * 0.34)),
            color: "#fff",
            letterSpacing: 0.4,
            whiteSpace: "nowrap",
            maxHeight: BH - 130,
            overflow: "hidden",
            textOverflow: "ellipsis",
            textShadow: `0 2px 0 ${bank.dark}`,
          }}
        >
          {bank.title}
        </div>
        <div style={{ position: "absolute", top: 40, left: 0, right: 0, height: 5, background: bank.light, opacity: 0.55 }} />
        <div style={{ position: "absolute", bottom: 40, left: 0, right: 0, height: 5, background: bank.light, opacity: 0.55 }} />
      </div>

      {/* page block sides — exactly the size of the page face, flush with it */}
      <div
        style={{
          ...plane,
          left: pageW,
          top: V,
          width: P,
          height: pageH,
          transformOrigin: "0 50%",
          transform: `translateZ(${zPage}px) rotateY(90deg)`,
          background: edgeStripes(PAPER_A, PAPER_B),
          backfaceVisibility: "visible",
        }}
      />
      <div
        style={{
          ...plane,
          left: 0,
          top: V,
          width: pageW,
          height: P,
          transformOrigin: "50% 0",
          transform: `translateZ(${zPage - P}px) rotateX(90deg)`,
          background: edgeStripes(PAPER_A, PAPER_B),
          backfaceVisibility: "visible",
        }}
      />
      <div
        style={{
          ...plane,
          left: 0,
          top: BH - V - P,
          width: pageW,
          height: P,
          transformOrigin: "50% 100%",
          transform: `translateZ(${zPage - P}px) rotateX(-90deg)`,
          background: edgeStripes(PAPER_B, PAPER_A),
          backfaceVisibility: "visible",
          filter: "brightness(.72)",
        }}
      />

      {/* cover board directly behind the right page: same depth as the page face, so the
          overhanging frame stays exactly M / V px wide (the deep back cover would shrink by perspective) */}
      <div
        style={{
          ...plane,
          inset: 0,
          transform: `translateZ(${zPage - 0.6}px)`,
          background: bank.color,
          boxShadow: `inset 0 0 0 3px ${bank.dark}`,
          borderRadius: "5px 16px 16px 5px",
        }}
      />

      {/* right page (first page under the cover) */}
      <div
        style={{
          position: "absolute",
          left: 0,
          top: V,
          width: pageW,
          height: pageH,
          transform: `translateZ(${zPage}px)`,
          background: PAGE_BG,
          borderRadius: "0 2px 2px 0",
          boxShadow: `2px 2px 0 ${PAPER_A}, 4px 4px 0 ${PAPER_B}, 5px 5px 0 #7d745f`,
          overflow: "hidden",
        }}
      >
        {right}
        <div
          style={{
            position: "absolute",
            inset: 0,
            pointerEvents: "none",
            background: "linear-gradient(90deg, rgba(0,0,0,.4), rgba(0,0,0,0) 40px)",
          }}
        />
        <motion.div style={{ position: "absolute", inset: 0, background: "#07080b", opacity: rightShade, pointerEvents: "none" }} />
      </div>

      {/* front cover — hinged on the spine */}
      <motion.div
        style={{
          position: "absolute",
          inset: 0,
          transformOrigin: "0% 50%",
          transformStyle: "preserve-3d",
          z: zPivot,
          rotateY: angle,
        }}
      >
        {/* outside */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            transform: "translateZ(1px)",
            backfaceVisibility: "hidden",
            background: bank.color,
            borderRadius: "5px 16px 16px 5px",
            boxShadow: `inset 0 0 0 3px ${bank.dark}`,
            overflow: "hidden",
          }}
        >
          <CoverArt bank={bank} pct={pct} total={total} />
        </div>

        {/* inside (endpaper + left page) */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            transform: "translateZ(-1px) rotateY(180deg)",
            backfaceVisibility: "hidden",
            background: bank.color,
            borderRadius: "16px 5px 5px 16px",
            boxShadow: `inset 0 0 0 3px ${bank.dark}`,
          }}
        >
          <div
            style={{
              position: "absolute",
              left: M,
              top: V,
              bottom: V,
              right: 0,
              borderRadius: "2px 0 0 2px",
              background: PAGE_BG,
              overflow: "hidden",
              boxShadow: `-2px 2px 0 ${PAPER_A}, -4px 4px 0 ${PAPER_B}, -5px 5px 0 #7d745f`,
            }}
          >
            {left}
            <div
              style={{
                position: "absolute",
                inset: 0,
                pointerEvents: "none",
                background: "linear-gradient(270deg, rgba(0,0,0,.4), rgba(0,0,0,0) 40px)",
              }}
            />
            <motion.div style={{ position: "absolute", inset: 0, background: "#07080b", opacity: leftShade, pointerEvents: "none" }} />
          </div>
        </div>
      </motion.div>
    </div>
  );
}

function CoverArt({ bank, pct, total }: { bank: Bank; pct: number; total: number }) {
  return (
    <>
      <svg width={BW} height={BH} style={{ position: "absolute", inset: 0 }} aria-hidden>
        <circle cx={400} cy={80} r={150} fill="#fff" opacity={0.09} />
        <circle cx={60} cy={470} r={110} fill="#000" opacity={0.07} />
        <circle cx={430} cy={380} r={46} fill="#fff" opacity={0.08} />
        <g stroke="#fff" strokeWidth={6} strokeLinecap="round" opacity={0.28}>
          <path d="M120 78v22M109 89h22" />
          <path d="M378 330v18M369 339h18" />
          <path d="M90 360v18M81 369h18" />
        </g>
      </svg>

      {/* hinge */}
      <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 34, background: "rgba(0,0,0,.16)" }} />
      <div style={{ position: "absolute", left: 34, top: 0, bottom: 0, width: 4, background: "rgba(0,0,0,.22)" }} />

      {/* bookmark ribbon */}
      <div
        style={{
          position: "absolute",
          left: 84,
          top: 0,
          width: 34,
          height: 92,
          background: "#ff8a5b",
          clipPath: "polygon(0 0,100% 0,100% 100%,50% 82%,0 100%)",
        }}
      />

      <div
        style={{
          position: "absolute",
          left: 130,
          right: 26,
          top: 38,
          textAlign: "right",
          fontWeight: 900,
          fontSize: 15,
          letterSpacing: 2.5,
          textTransform: "uppercase",
          color: "rgba(255,255,255,.78)",
          whiteSpace: "nowrap",
        }}
      >
        {bank.kind}
      </div>

      {/* initials tile */}
      <div
        style={{
          position: "absolute",
          left: 62 + (BW - 62 - 26) / 2 - 66,
          top: 150,
          width: 132,
          height: 132,
          borderRadius: 34,
          background: bank.light,
          boxShadow: `0 10px 0 ${bank.dark}, inset 0 0 0 4px rgba(255,255,255,.22)`,
          display: "grid",
          placeItems: "center",
          fontSize: 62,
          fontWeight: 900,
          color: bank.dark,
          letterSpacing: -1,
        }}
      >
        {bank.initials}
      </div>

      {/* title plate */}
      <div
        style={{
          position: "absolute",
          left: 58,
          right: 24,
          bottom: 34,
          borderRadius: 22,
          background: "#1b1f27",
          boxShadow: "0 8px 0 #0e1014",
          padding: "20px 22px 22px",
        }}
      >
        <div
          style={{
            fontWeight: 900,
            fontSize: 30,
            lineHeight: 1.1,
            color: "#fff",
            display: "-webkit-box",
            WebkitLineClamp: 3,
            WebkitBoxOrient: "vertical",
            overflow: "hidden",
          }}
        >
          {bank.title}
        </div>
        <div style={{ marginTop: 10, display: "flex", justifyContent: "space-between", fontWeight: 800, fontSize: 15, color: "#8b92a1" }}>
          <span>{total} questions</span>
          <span style={{ color: bank.light }}>{pct}% solved</span>
        </div>
        <div className="bar" style={{ marginTop: 9, height: 10, ["--fill" as string]: bank.light }}>
          <i style={{ width: `${pct}%` }} />
        </div>
      </div>
    </>
  );
}
