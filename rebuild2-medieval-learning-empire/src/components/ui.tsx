import { useEffect, useRef, useState, type ReactNode } from "react";

export function CountUp({ value, className }: { value: number; className?: string }) {
  const [v, setV] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const a = from.current;
    const b = value;
    if (a === b) return;
    const t0 = performance.now();
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / 700);
      const e = 1 - Math.pow(1 - k, 3);
      const cur = Math.round(a + (b - a) * e);
      setV(cur);
      from.current = cur;
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <span className={className}>{v.toLocaleString()}</span>;
}

export function Seg<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { v: T; label: ReactNode }[]; id?: string }) {
  return (
    <div className="relative flex rounded-[14px] bg-[#14171d] p-1">
      {options.map((o) => (
        <button key={o.v} title={o.v} onClick={() => onChange(o.v)} className="relative z-10 flex-1 rounded-[10px] px-2 py-1.5 text-[12px] font-extrabold transition-[background,color] duration-200" style={value === o.v ? { color: "#1b1209", background: "#ff8a5b", boxShadow: "0 3px 0 #c9501f" } : { color: "#8b92a1" }}>
                    {o.label}
        </button>
      ))}
    </div>
  );
}
