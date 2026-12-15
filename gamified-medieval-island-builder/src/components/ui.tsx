import { useEffect, useLayoutEffect, useRef, useState } from "react";

/** Segmented control with a springy sliding pill. */
export function Seg<T extends string | number>({ value, options, onChange }: { value: T; options: { v: T; label: React.ReactNode }[]; onChange: (v: T) => void }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const [box, setBox] = useState({ left: 3, width: 0 });
  useLayoutEffect(() => {
    const i = options.findIndex((o) => o.v === value);
    const el = refs.current[i];
    if (el) setBox({ left: el.offsetLeft, width: el.offsetWidth });
  }, [value, options]);
  return (
    <div className="seg">
      <span className="pill" style={{ left: box.left, width: box.width }} />
      {options.map((o, i) => (
        <button key={String(o.v)} ref={(el) => { refs.current[i] = el; }} data-on={o.v === value} onClick={() => onChange(o.v)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Number that eases to its new value. */
export function CountUp({ value, className, format = (n: number) => Math.round(n).toLocaleString() }: { value: number; className?: string; format?: (n: number) => string }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  const raf = useRef(0);
  useEffect(() => {
    const a = from.current;
    const b = value;
    const t0 = performance.now();
    const dur = 900;
    cancelAnimationFrame(raf.current);
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / dur);
      const e = 1 - Math.pow(1 - k, 4);
      const v = a + (b - a) * e;
      from.current = v;
      setShown(v);
      if (k < 1) raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf.current);
  }, [value]);
  return <span className={className}>{format(shown)}</span>;
}
