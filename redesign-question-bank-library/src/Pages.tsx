import type { ReactNode } from "react";
import { Check, Minus, Plus, X } from "lucide-react";
import { bankCounts, sectionTotal, TYPE_LABEL, type Bank, type QType } from "./data";
import { sfx } from "./sfx";
import type { StoreState } from "./store";

export interface Settings {
  types: Record<QType, boolean>;
  order: "order" | "random";
  timer: "off" | "total" | "per";
  totalMin: number;
  perSec: number;
  length: number; // 0 = all
  goBack: boolean;
  repeat: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  types: { mcq: true, tf: true, saq: true },
  order: "random",
  timer: "off",
  totalMin: 20,
  perSec: 60,
  length: 15,
  goBack: true,
  repeat: false,
};

export function sectionSolved(sectionId: string, answers: StoreState["answers"]) {
  let n = 0;
  const pref = sectionId + "-";
  for (const k in answers) if (k.startsWith(pref)) n++;
  return n;
}

export function bankSolved(bank: Bank, answers: StoreState["answers"]) {
  return bank.sections.reduce((a, s) => a + sectionSolved(s.id, answers), 0);
}

/* ───────────────────────── left page ───────────────────────── */

interface LeftProps {
  bank: Bank;
  selected: Set<string>;
  onToggle: (id: string) => void;
  onAll: (all: boolean) => void;
  answers: StoreState["answers"];
}

export function LeftPage({ bank, selected, onToggle, onAll, answers }: LeftProps) {
  const c = bankCounts(bank);
  const solved = bankSolved(bank, answers);
  const pct = Math.round((solved / c.total) * 100);
  const allOn = selected.size === bank.sections.length;
  const selQ = bank.sections.filter((s) => selected.has(s.id)).reduce((a, s) => a + sectionTotal(s), 0);

  return (
    <div className="flex h-full flex-col" style={{ padding: "22px 40px 16px 24px" }}>
      <div className="flex items-center gap-3.5">
        <div
          className="grid shrink-0 place-items-center text-[22px] font-black"
          style={{
            width: 56,
            height: 56,
            borderRadius: 16,
            background: bank.light,
            color: bank.dark,
            boxShadow: `0 5px 0 ${bank.dark}`,
          }}
        >
          {bank.initials}
        </div>
        <div className="min-w-0">
          <div className="text-[19px] leading-tight font-black">{bank.title}</div>
          <div className="mt-0.5 text-[12.5px] font-bold text-[#8b92a1]">
            {c.total} questions · {c.mcq} MCQ · {c.tf} T/F · {c.saq} SAQ
          </div>
        </div>
      </div>

      <div className="mt-4 rounded-2xl bg-[#272b34] px-4 py-3">
        <div className="flex items-center justify-between text-[11.5px] font-extrabold tracking-[0.14em] text-[#8b92a1] uppercase">
          <span>Bank progress</span>
          <span className="text-white normal-case tracking-normal">
            {solved}/{c.total} · {pct}% solved
          </span>
        </div>
        <div className="bar mt-2" style={{ ["--fill" as string]: bank.light }}>
          <i style={{ width: `${pct}%` }} />
        </div>
      </div>

      <div className="mt-4 mb-1 flex items-center justify-between">
        <div className="text-[14px] font-black">
          Pick sections <span className="font-bold text-[#8b92a1]">· {bank.sections.length}</span>
        </div>
        <button
          className="text-[13px] font-extrabold text-[#ff8a5b] hover:underline"
          onClick={() => {
            sfx.click();
            onAll(!allOn);
          }}
        >
          {allOn ? "Clear" : "Select all"}
        </button>
      </div>
      <div className="h-px bg-[#333844]" />

      <div className="no-sb -mx-2 mt-1 flex-1 overflow-y-auto px-2" style={{ overscrollBehavior: "contain" }}>
        {bank.sections.map((s) => {
          const tot = sectionTotal(s);
          const sol = sectionSolved(s.id, answers);
          const on = selected.has(s.id);
          const parts = [s.mcq && `${s.mcq} MCQ`, s.tf && `${s.tf} T/F`, s.saq && `${s.saq} SAQ`].filter(Boolean).join(", ");
          return (
            <button
              key={s.id}
              onClick={() => {
                on ? sfx.off() : sfx.on();
                onToggle(s.id);
              }}
              className="group flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left transition-colors hover:bg-[#262a33]"
              style={{ background: on ? "#262a33" : undefined }}
            >
              <span className="check" data-on={on}>
                <Check size={15} strokeWidth={4} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] leading-snug font-extrabold">{s.title}</span>
                <span className="block text-[12px] font-bold text-[#8b92a1]">{parts}</span>
                <span className="bar mt-1.5 block" style={{ height: 5, width: "70%", ["--fill" as string]: sol === tot ? "#3ecf8e" : bank.light }}>
                  <i style={{ width: `${(sol / tot) * 100}%` }} />
                </span>
              </span>
              <span className="text-right text-[12px] leading-tight font-extrabold text-[#8b92a1]">
                <span className="block text-[14px] text-[#cfd3dc]">{tot}</span>
                {sol}/{tot}
              </span>
            </button>
          );
        })}
      </div>

      <div className="mt-2 flex items-center justify-between border-t border-[#333844] pt-3 text-[13px] font-extrabold text-[#8b92a1]">
        <span>
          {selected.size} of {bank.sections.length} sections
        </span>
        <span className="text-white">{selQ} questions</span>
      </div>
    </div>
  );
}

/* ───────────────────────── right page ───────────────────────── */

interface RightProps {
  bank: Bank;
  settings: Settings;
  set: (s: Settings) => void;
  pool: number;
  count: number;
  onStart: () => void;
  onClose: () => void;
}

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 py-[7px]">
      <div className="min-w-0">
        <div className="text-[14.5px] font-extrabold">{label}</div>
        {hint && <div className="text-[11.5px] leading-tight font-bold text-[#7b8291]">{hint}</div>}
      </div>
      {children}
    </div>
  );
}

function Seg<T extends string | boolean>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: [T, string][];
  onChange: (v: T) => void;
}) {
  return (
    <div className="seg">
      {options.map(([v, l]) => (
        <button
          key={String(v)}
          data-on={value === v}
          onClick={() => {
            if (v !== value) (v === true ? sfx.on : v === false ? sfx.off : sfx.click)();
            onChange(v);
          }}
        >
          {l}
        </button>
      ))}
    </div>
  );
}

function Stepper({
  value,
  unit,
  step,
  min,
  max,
  onChange,
}: {
  value: number;
  unit: string;
  step: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
}) {
  const btn = "chunky chunky-dark grid h-8 w-8 place-items-center !rounded-[10px] !shadow-[0_3px_0_var(--e)]";
  return (
    <div className="flex items-center gap-2">
      <button className={btn} onClick={() => { sfx.click(); onChange(Math.max(min, value - step)); }}>
        <Minus size={15} strokeWidth={3.5} />
      </button>
      <div className="min-w-[78px] rounded-[10px] bg-[#171a20] py-1 text-center text-[14px] font-black">
        {value} <span className="text-[12px] font-bold text-[#8b92a1]">{unit}</span>
      </div>
      <button className={btn} onClick={() => { sfx.click(); onChange(Math.min(max, value + step)); }}>
        <Plus size={15} strokeWidth={3.5} />
      </button>
    </div>
  );
}

export function RightPage({ settings: s, set, pool, count, onStart, onClose }: RightProps) {
  const upd = (p: Partial<Settings>) => set({ ...s, ...p });
  const active = (Object.keys(s.types) as QType[]).filter((t) => s.types[t]);
  const timerTxt = s.timer === "off" ? "Untimed" : s.timer === "total" ? `${s.totalMin} min total` : `${s.perSec}s per question`;
  const summary = [
    s.order === "random" ? "Random" : "In order",
    timerTxt,
    active.map((t) => TYPE_LABEL[t]).join("/") || "no types",
    s.goBack ? "go back on" : "no going back",
    s.repeat ? "repeats answered" : "unseen only",
  ].join(" · ");

  return (
    <div className="flex h-full flex-col" style={{ padding: "22px 24px 22px 40px" }}>
      <div className="flex items-start justify-between">
        <div>
          <div className="text-[11.5px] font-extrabold tracking-[0.16em] text-[#ff8a5b] uppercase">Practice setup</div>
          <div className="text-[22px] leading-tight font-black">Build your session</div>
        </div>
        <button
          aria-label="Close book"
          className="chunky chunky-dark grid h-10 w-10 place-items-center"
          onClick={() => {
            sfx.click();
            onClose();
          }}
        >
          <X size={18} strokeWidth={3} />
        </button>
      </div>

      <div className="mt-4 rounded-2xl bg-[#272b34] px-4 py-3">
        <div className="flex items-baseline justify-between">
          <div>
            <span className="text-[30px] leading-none font-black">{count}</span>{" "}
            <span className="text-[13px] font-bold text-[#8b92a1]">questions</span>
          </div>
          <span className="text-[12.5px] font-bold text-[#8b92a1]">of {pool} available</span>
        </div>
        <div className="bar mt-2">
          <i style={{ width: `${pool ? (count / pool) * 100 : 0}%` }} />
        </div>
        <div className="mt-2 text-[11.5px] leading-snug font-bold text-[#7b8291]">{summary}</div>
      </div>

      <div className="no-sb mt-2 flex-1 overflow-y-auto" style={{ overscrollBehavior: "contain" }}>
        <Row label="Length">
          <div className="flex items-center gap-1.5">
            <Stepper
              value={s.length === 0 ? Math.min(pool, 999) : s.length}
              unit=""
              step={5}
              min={5}
              max={Math.max(5, pool)}
              onChange={(n) => upd({ length: n })}
            />
            <button
              className="chip"
              data-on={s.length === 0}
              onClick={() => {
                sfx.click();
                upd({ length: s.length === 0 ? 15 : 0 });
              }}
            >
              All
            </button>
          </div>
        </Row>

        <Row label="Question types">
          <div className="flex gap-1.5">
            {(["mcq", "tf", "saq"] as QType[]).map((t) => (
              <button
                key={t}
                className="chip"
                data-on={s.types[t]}
                onClick={() => {
                  const next = { ...s.types, [t]: !s.types[t] };
                  if (!Object.values(next).some(Boolean)) return;
                  s.types[t] ? sfx.off() : sfx.on();
                  upd({ types: next });
                }}
              >
                {TYPE_LABEL[t]}
              </button>
            ))}
          </div>
        </Row>

        <Row label="Order">
          <Seg
            value={s.order}
            options={[
              ["order", "In order"],
              ["random", "Random"],
            ]}
            onChange={(order) => upd({ order })}
          />
        </Row>

        <Row label="Timer">
          <Seg
            value={s.timer}
            options={[
              ["off", "Off"],
              ["total", "Total"],
              ["per", "Per question"],
            ]}
            onChange={(timer) => upd({ timer })}
          />
        </Row>
        {s.timer === "total" && (
          <div className="pop-in flex items-center justify-between rounded-xl bg-[#1a1d24] px-3 py-2">
            <span className="text-[12.5px] font-bold text-[#8b92a1]">Time for the whole session</span>
            <Stepper value={s.totalMin} unit="min" step={5} min={5} max={180} onChange={(totalMin) => upd({ totalMin })} />
          </div>
        )}
        {s.timer === "per" && (
          <div className="pop-in flex items-center justify-between rounded-xl bg-[#1a1d24] px-3 py-2">
            <span className="text-[12.5px] font-bold text-[#8b92a1]">Time for each question</span>
            <Stepper value={s.perSec} unit="sec" step={15} min={15} max={600} onChange={(perSec) => upd({ perSec })} />
          </div>
        )}

        <Row label="Go back" hint="Revisit earlier questions">
          <Seg
            value={s.goBack}
            options={[
              [true, "On"],
              [false, "Off"],
            ]}
            onChange={(goBack) => upd({ goBack })}
          />
        </Row>

        <Row label="Repeat answered" hint="Include questions you've solved">
          <Seg
            value={s.repeat}
            options={[
              [true, "On"],
              [false, "Off"],
            ]}
            onChange={(repeat) => upd({ repeat })}
          />
        </Row>
      </div>

      <button
        className="chunky mt-3 h-[50px] w-full text-[16px]"
        disabled={count === 0}
        onClick={onStart}
      >
        {count === 0 ? (pool === 0 ? "Pick sections to begin" : "Nothing to practise") : `Start practice « ${count} »`}
      </button>
    </div>
  );
}
