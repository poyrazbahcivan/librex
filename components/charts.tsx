"use client";

import { useState } from "react";

type Datum = { label: string; value: number; hint?: string };

/** Single-series column chart (one hue: the accent). Hover or focus a column for its value; a table view follows. */
export function Columns({ data, unit, title, height = 180 }: { data: Datum[]; unit: string; title: string; height?: number }) {
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.value));
  const nice = niceMax(max);
  return (
    <figure>
      <figcaption className="sr-only">{title}</figcaption>
      <div className="relative" style={{ height }}>
        {[0, 0.5, 1].map((t) => (
          <div key={t} className="absolute inset-x-0 border-t border-rule" style={{ bottom: `${t * 100}%` }}>
            <span className="tnum absolute -top-2.5 right-full mr-2 font-mono text-[0.7rem] text-ink-3">{Math.round(nice * t)}</span>
          </div>
        ))}
        <div className="absolute inset-0 ml-0 flex items-end gap-[2px]" onPointerLeave={() => setActive(null)}>
          {data.map((d, i) => (
            <button
              key={d.label}
              type="button"
              className="group relative flex h-full flex-1 items-end focus-visible:outline-offset-1"
              onPointerEnter={() => setActive(i)}
              onFocus={() => setActive(i)}
              onBlur={() => setActive(null)}
              aria-label={`${d.label}: ${d.value} ${unit}`}
            >
              <span
                className={`block w-full rounded-t-[4px] transition-colors ${active === i ? "bg-accent-strong" : "bg-accent"}`}
                style={{ height: `${(d.value / nice) * 100}%`, minHeight: d.value ? 3 : 0 }}
              />
              {active === i && (
                <span role="tooltip" className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 -translate-x-1/2 whitespace-nowrap rounded-lg bg-ink px-2.5 py-1.5 text-xs font-semibold text-ground">
                  {d.label}: <span className="tnum">{d.value.toLocaleString("en-US")}</span> {unit}
                  {d.hint && <span className="block font-normal opacity-80">{d.hint}</span>}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-2 flex gap-[2px]">
        {data.map((d, i) => (
          <span key={d.label} className={`flex-1 text-center text-[0.7rem] font-semibold text-ink-3 ${data.length > 12 && i % 2 ? "invisible" : ""}`}>{d.label}</span>
        ))}
      </div>
      <TableView data={data} unit={unit} title={title} />
    </figure>
  );
}

/** Single-series horizontal bars with direct labels: categories read left, values right. */
export function Bars({ data, unit, title }: { data: Datum[]; unit: string; title: string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <figure>
      <figcaption className="sr-only">{title}</figcaption>
      <ul className="space-y-2.5">
        {data.map((d) => (
          <li key={d.label} className="grid grid-cols-[minmax(6rem,9rem)_1fr_3rem] items-center gap-3 text-sm" title={`${d.label}: ${d.value} ${unit}`}>
            <span className="truncate font-semibold">{d.label}</span>
            <span className="h-3 rounded-r-[4px] bg-accent" style={{ width: `${(d.value / max) * 100}%`, minWidth: 3 }} />
            <span className="tnum text-right font-mono text-ink-2">{d.value}</span>
          </li>
        ))}
      </ul>
    </figure>
  );
}

function TableView({ data, unit, title }: { data: Datum[]; unit: string; title: string }) {
  return (
    <details className="mt-3 text-sm">
      <summary className="cursor-pointer font-semibold text-ink-3 hover:text-ink">Show as table</summary>
      <table className="mt-2 w-full max-w-sm text-left">
        <caption className="sr-only">{title}</caption>
        <thead><tr className="border-b border-rule"><th className="py-1 font-semibold">Period</th><th className="py-1 text-right font-semibold">{unit}</th></tr></thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.label} className="border-b border-rule"><td className="py-1">{d.label}</td><td className="tnum py-1 text-right font-mono">{d.value}</td></tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

function niceMax(n: number) {
  if (n <= 5) return 5;
  const p = 10 ** Math.floor(Math.log10(n));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= n) return m * p;
  return 10 * p;
}
