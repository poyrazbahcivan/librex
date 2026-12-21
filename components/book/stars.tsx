"use client";

import { useState } from "react";

function Star({ fill }: { fill: number }) {
  return (
    <span className="relative inline-block size-7" aria-hidden>
      <svg viewBox="0 0 24 24" className="absolute inset-0 size-7 text-line-muted"><path fill="currentColor" d="M12 2.6l2.9 6.1 6.6.8-4.9 4.5 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6L2.5 9.5l6.6-.8z" /></svg>
      <span className="absolute inset-0 overflow-hidden" style={{ width: `${fill * 100}%` }}>
        <svg viewBox="0 0 24 24" className="size-7 text-ink"><path fill="currentColor" d="M12 2.6l2.9 6.1 6.6.8-4.9 4.5 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6L2.5 9.5l6.6-.8z" /></svg>
      </span>
    </span>
  );
}

export function StarsDisplay({ value, label }: { value: number; label?: string }) {
  return (
    <span className="inline-flex" role="img" aria-label={label ?? `${value} out of 5 stars`}>
      {[0, 1, 2, 3, 4].map((i) => (
        <span key={i} className="-mx-0.5 scale-75">
          <Star fill={Math.max(0, Math.min(1, value - i))} />
        </span>
      ))}
    </span>
  );
}

/** Quarter-star rating. Pointer position inside a star picks the quarter; arrow keys move by 0.25. */
export function StarInput({ value, onChange, disabled }: { value: number | null; onChange: (v: number | null) => void; disabled?: boolean }) {
  const [hover, setHover] = useState<number | null>(null);
  const shown = hover ?? value ?? 0;
  const at = (e: React.PointerEvent<HTMLSpanElement>, i: number) => {
    const r = e.currentTarget.getBoundingClientRect();
    const q = Math.max(1, Math.ceil(((e.clientX - r.left) / r.width) * 4)) / 4;
    return i + q;
  };
  return (
    <div className="flex items-center gap-3">
      <div
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label="Your rating"
        aria-valuemin={0}
        aria-valuemax={5}
        aria-valuenow={value ?? 0}
        aria-valuetext={value ? `${value} stars` : "Not rated"}
        aria-disabled={disabled}
        className="inline-flex cursor-pointer rounded-md"
        onPointerLeave={() => setHover(null)}
        onKeyDown={(e) => {
          const d = { ArrowRight: 0.25, ArrowUp: 0.25, ArrowLeft: -0.25, ArrowDown: -0.25 }[e.key];
          if (d !== undefined) {
            e.preventDefault();
            const n = Math.min(5, Math.max(0, (value ?? 0) + d));
            onChange(n === 0 ? null : n);
          }
          if (e.key === "Delete" || e.key === "Backspace") onChange(null);
        }}
      >
        {[0, 1, 2, 3, 4].map((i) => (
          <span key={i} onPointerMove={(e) => setHover(at(e, i))} onClick={(e) => !disabled && onChange(at(e as unknown as React.PointerEvent<HTMLSpanElement>, i))}>
            <Star fill={Math.max(0, Math.min(1, shown - i))} />
          </span>
        ))}
      </div>
      <span className="tnum min-w-10 font-mono text-sm font-semibold text-ink-2">{shown ? shown.toFixed(2).replace(/0$/, "") : ""}</span>
      {value !== null && !disabled && (
        <button type="button" onClick={() => onChange(null)} className="text-sm font-semibold text-ink-3 underline hover:text-ink">
          Clear
        </button>
      )}
    </div>
  );
}
