import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { ArrowLeft, ArrowRight, Bookmark, Check, Clock, X } from "lucide-react";
import { TYPE_LABEL, type Question } from "./data";
import type { Settings } from "./Pages";
import { sfx } from "./sfx";
import { record, toggleSaved, useStore } from "./store";

interface Ans {
  choice?: number | boolean;
  text?: string;
  correct?: boolean;
  revealed: boolean;
  timedOut?: boolean;
}

interface Props {
  title: string;
  questions: Question[];
  settings: Settings;
  onExit: () => void;
}

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.max(0, s) % 60).padStart(2, "0")}`;

export function Session({ title, questions, settings, onExit }: Props) {
  const [idx, setIdx] = useState(0);
  const [ans, setAns] = useState<Record<string, Ans>>({});
  const [done, setDone] = useState(false);
  const [total, setTotal] = useState(settings.totalMin * 60);
  const [per, setPer] = useState(settings.perSec);
  const startedAt = useRef(Date.now());
  const { saved } = useStore();

  const q = questions[idx];
  const a = ans[q?.id];
  const answeredN = Object.values(ans).filter((x) => x.revealed).length;

  const finish = () => {
    sfx.finish();
    setDone(true);
  };

  const give = (id: string, next: Ans) => setAns((p) => ({ ...p, [id]: next }));

  const next = () => {
    sfx.page();
    if (idx + 1 >= questions.length) finish();
    else setIdx(idx + 1);
  };

  // total timer
  useEffect(() => {
    if (settings.timer !== "total" || done) return;
    const t = setInterval(() => setTotal((v) => v - 1), 1000);
    return () => clearInterval(t);
  }, [settings.timer, done]);
  useEffect(() => {
    if (settings.timer === "total" && total <= 0 && !done) finish();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [total]);

  // per-question timer
  useEffect(() => {
    setPer(settings.perSec);
  }, [idx, settings.perSec]);
  useEffect(() => {
    if (settings.timer !== "per" || done || a?.revealed) return;
    const t = setInterval(() => setPer((v) => v - 1), 1000);
    return () => clearInterval(t);
  }, [settings.timer, done, idx, a?.revealed]);
  useEffect(() => {
    if (settings.timer !== "per" || done || a?.revealed || per > 0) return;
    sfx.wrong();
    record(q.id, false);
    give(q.id, { revealed: true, correct: false, timedOut: true });
    const t = setTimeout(() => next(), 1100);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [per]);

  const results = useMemo(() => {
    const vals = Object.values(ans);
    return {
      correct: vals.filter((v) => v.correct).length,
      wrong: vals.filter((v) => v.revealed && !v.correct).length,
    };
  }, [ans]);

  const grade = (id: string, correct: boolean, extra: Partial<Ans>) => {
    correct ? sfx.correct() : sfx.wrong();
    record(id, correct);
    give(id, { ...extra, revealed: true, correct });
  };

  if (done) {
    const skipped = questions.length - answeredN;
    const secs = Math.round((Date.now() - startedAt.current) / 1000);
    const pct = questions.length ? Math.round((results.correct / questions.length) * 100) : 0;
    return (
      <div className="grid h-full place-items-center p-6">
        <motion.div
          initial={{ scale: 0.9, opacity: 0, y: 20 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          transition={{ type: "spring", stiffness: 200, damping: 14 }}
          className="w-full max-w-[520px] rounded-3xl bg-[#1d2128] p-8 text-center"
        >
          <div className="text-[13px] font-extrabold tracking-[0.16em] text-[#ff8a5b] uppercase">Session complete</div>
          <div className="mt-1 text-[64px] leading-none font-black">{pct}%</div>
          <div className="mt-1 text-[14px] font-bold text-[#8b92a1]">
            {title} · {fmt(secs)}
          </div>
          <div className="mt-6 grid grid-cols-3 gap-3">
            {[
              ["Correct", results.correct, "#3ecf8e"],
              ["Missed", results.wrong, "#ef5a62"],
              ["Unanswered", skipped, "#8b92a1"],
            ].map(([l, n, c]) => (
              <div key={l as string} className="rounded-2xl bg-[#272b34] py-4">
                <div className="text-[28px] font-black" style={{ color: c as string }}>
                  {n}
                </div>
                <div className="text-[12px] font-extrabold text-[#8b92a1]">{l}</div>
              </div>
            ))}
          </div>
          <button className="chunky mt-7 h-[50px] w-full text-[16px]" onClick={onExit}>
            Back to the shelf
          </button>
        </motion.div>
      </div>
    );
  }

  const isSaved = saved.includes(q.id);
  const timeLow = settings.timer === "total" ? total <= 30 : per <= 10;

  return (
    <div className="mx-auto flex h-full w-full max-w-[820px] flex-col px-5 py-6">
      <div className="flex items-center gap-3">
        <button
          className="chunky chunky-dark grid h-10 w-10 place-items-center"
          aria-label="Exit"
          onClick={() => {
            sfx.click();
            onExit();
          }}
        >
          <X size={18} strokeWidth={3} />
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex justify-between text-[12.5px] font-extrabold text-[#8b92a1]">
            <span className="truncate">{title}</span>
            <span>
              {idx + 1} / {questions.length}
            </span>
          </div>
          <div className="bar mt-1.5" style={{ height: 10 }}>
            <i style={{ width: `${((idx + (a?.revealed ? 1 : 0)) / questions.length) * 100}%` }} />
          </div>
        </div>
        {settings.timer !== "off" && (
          <div
            className="flex items-center gap-1.5 rounded-full bg-[#272b34] px-3.5 py-2 text-[14px] font-black tabular-nums"
            style={{ color: timeLow ? "#ff6b72" : undefined }}
          >
            <Clock size={15} strokeWidth={3} />
            {settings.timer === "total" ? fmt(total) : a?.revealed ? "—" : `${per}s`}
          </div>
        )}
      </div>

      <motion.div
        key={q.id}
        initial={{ opacity: 0, x: 24 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ type: "spring", stiffness: 260, damping: 22 }}
        className="mt-6 flex-1 overflow-y-auto rounded-3xl bg-[#1d2128] p-6"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-[#2b303a] px-3 py-1 text-[11.5px] font-black tracking-wider text-[#ff8a5b] uppercase">
              {TYPE_LABEL[q.type]}
            </span>
            <span className="truncate text-[12.5px] font-bold text-[#8b92a1]">{q.sectionTitle}</span>
          </div>
          <button
            aria-label="Save question"
            className="grid h-9 w-9 place-items-center rounded-xl bg-[#272b34] transition-transform active:scale-90"
            onClick={() => {
              isSaved ? sfx.off() : sfx.on();
              toggleSaved(q.id);
            }}
          >
            <Bookmark size={17} fill={isSaved ? "#4b9be8" : "none"} color={isSaved ? "#4b9be8" : "#8b92a1"} strokeWidth={2.8} />
          </button>
        </div>

        <div className="mt-4 text-[20px] leading-snug font-extrabold">{q.text}</div>

        <div className="mt-5 space-y-2.5">
          {q.type === "mcq" &&
            q.options!.map((o, i) => {
              const picked = a?.choice === i;
              const right = a?.revealed && q.correct === i;
              const wrong = a?.revealed && picked && q.correct !== i;
              return (
                <button
                  key={i}
                  disabled={a?.revealed}
                  onClick={() => grade(q.id, q.correct === i, { choice: i })}
                  className="chunky chunky-dark flex w-full items-center gap-3 !rounded-2xl px-4 py-3 text-left text-[15px]"
                  style={{
                    ["--c" as string]: right ? "#1f6f49" : wrong ? "#7a2a30" : undefined,
                    ["--e" as string]: right ? "#124a2f" : wrong ? "#4d1a1e" : undefined,
                    filter: a?.revealed && !right && !wrong ? "brightness(.7)" : undefined,
                  }}
                >
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-[#14171d] text-[13px] font-black">
                    {"ABCD"[i]}
                  </span>
                  <span className="flex-1 font-bold">{o}</span>
                  {right && <Check size={18} strokeWidth={4} color="#5fe3a1" />}
                  {wrong && <X size={18} strokeWidth={4} color="#ff7b82" />}
                </button>
              );
            })}

          {q.type === "tf" && (
            <div className="grid grid-cols-2 gap-3">
              {[true, false].map((v) => {
                const right = a?.revealed && q.correct === v;
                const wrong = a?.revealed && a.choice === v && q.correct !== v;
                return (
                  <button
                    key={String(v)}
                    disabled={a?.revealed}
                    onClick={() => grade(q.id, q.correct === v, { choice: v })}
                    className="chunky chunky-dark h-14 !rounded-2xl text-[16px]"
                    style={{
                      ["--c" as string]: right ? "#1f6f49" : wrong ? "#7a2a30" : undefined,
                      ["--e" as string]: right ? "#124a2f" : wrong ? "#4d1a1e" : undefined,
                    }}
                  >
                    {v ? "True" : "False"}
                  </button>
                );
              })}
            </div>
          )}

          {q.type === "saq" && (
            <div>
              <textarea
                value={a?.text ?? ""}
                disabled={a?.revealed}
                onChange={(e) => setAns((p) => ({ ...p, [q.id]: { ...(p[q.id] ?? { revealed: false }), text: e.target.value } }))}
                placeholder="Write your answer…"
                className="h-32 w-full resize-none rounded-2xl border-0 bg-[#14171d] p-4 text-[15px] font-semibold text-white outline-none placeholder:text-[#5d6472] focus:ring-2 focus:ring-[#ff8a5b]"
              />
              {!a?.revealed ? (
                <button
                  className="chunky chunky-dark mt-3 h-11 px-5 text-[14px]"
                  onClick={() => {
                    sfx.click();
                    give(q.id, { ...(a ?? {}), revealed: false, choice: 1 });
                  }}
                >
                  Show model answer
                </button>
              ) : null}
              {(a?.choice === 1 || a?.revealed) && (
                <div className="pop-in mt-3 rounded-2xl bg-[#272b34] p-4 text-[14.5px] font-semibold">
                  <div className="mb-1 text-[11.5px] font-black tracking-wider text-[#3ecf8e] uppercase">Model answer</div>
                  {q.model}
                  {!a?.revealed && (
                    <div className="mt-3 flex gap-3">
                      <button className="chunky h-10 flex-1" style={{ ["--c" as string]: "#3ecf8e", ["--e" as string]: "#1d8f60" }} onClick={() => grade(q.id, true, { text: a?.text })}>
                        I got it
                      </button>
                      <button className="chunky h-10 flex-1" style={{ ["--c" as string]: "#ef5a62", ["--e" as string]: "#a02b32", color: "#fff" }} onClick={() => grade(q.id, false, { text: a?.text })}>
                        I missed it
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
        {a?.timedOut && <div className="mt-4 text-[13px] font-extrabold text-[#ff6b72]">Time's up for this question.</div>}
      </motion.div>

      <div className="mt-5 flex items-center justify-between">
        {settings.goBack ? (
          <button
            className="chunky chunky-dark flex h-12 items-center gap-2 px-5 text-[15px]"
            disabled={idx === 0}
            onClick={() => {
              sfx.page();
              setIdx(idx - 1);
            }}
          >
            <ArrowLeft size={17} strokeWidth={3.5} /> Back
          </button>
        ) : (
          <span className="text-[12.5px] font-bold text-[#6a7180]">Going back is off</span>
        )}
        <button className="chunky flex h-12 items-center gap-2 px-6 text-[15px]" disabled={!a?.revealed} onClick={next}>
          {idx + 1 >= questions.length ? "Finish" : "Next"} <ArrowRight size={17} strokeWidth={3.5} />
        </button>
      </div>
    </div>
  );
}
