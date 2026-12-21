"use client";

import { useEffect, useId, useRef, useState } from "react";

type Hit = { id: string; title: string; authors: string; cover_url: string | null; first_published: number | null };

/** Accessible combobox that searches the catalog through the public API. */
export function BookPicker({ name = "work_id", label = "Book", onPick, required }: { name?: string; label?: string; onPick?: (h: Hit) => void; required?: boolean }) {
  const id = useId();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [picked, setPicked] = useState<Hit | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    clearTimeout(timer.current);
    if (q.trim().length < 2 || picked) return;
    const ctrl = new AbortController();
    timer.current = setTimeout(async () => {
      try {
        const r = await fetch(`/api/v1/search?limit=8&q=${encodeURIComponent(q)}`, { signal: ctrl.signal });
        const d = await r.json();
        setHits(d.results ?? []);
        setOpen(true);
        setActive(0);
      } catch {}
    }, 180);
    return () => ctrl.abort();
  }, [q, picked]);

  const choose = (h: Hit) => {
    setPicked(h);
    setQ(h.title);
    setOpen(false);
    onPick?.(h);
  };

  return (
    <div className="relative">
      <label htmlFor={id} className="label">{label}</label>
      <input type="hidden" name={name} value={picked?.id ?? ""} />
      <input
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={open && hits[active] ? `${id}-${hits[active].id}` : undefined}
        value={q}
        required={required}
        autoComplete="off"
        placeholder="Start typing a title or author"
        className="field"
        onChange={(e) => {
          setQ(e.target.value);
          setPicked(null);
        }}
        onKeyDown={(e) => {
          if (!open) return;
          if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(hits.length - 1, a + 1)); }
          if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
          if (e.key === "Enter" && hits[active]) { e.preventDefault(); choose(hits[active]); }
          if (e.key === "Escape") setOpen(false);
        }}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
      />
      {open && hits.length > 0 && (
        <ul id={`${id}-list`} role="listbox" className="absolute z-30 mt-2 max-h-80 w-full overflow-auto rounded-2xl border-2 border-line bg-surface p-1.5 shadow-[0_12px_32px_-12px_rgb(0_0_0/0.4)]">
          {hits.map((h, i) => (
            <li
              key={h.id}
              id={`${id}-${h.id}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => { e.preventDefault(); choose(h); }}
              className={`flex cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 ${i === active ? "bg-surface-2" : ""}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {h.cover_url ? <img src={h.cover_url} alt="" className="h-12 w-8 rounded-sm object-cover" /> : <span className="h-12 w-8 rounded-sm bg-surface-2" />}
              <span className="min-w-0">
                <span className="block truncate font-bold">{h.title}</span>
                <span className="block truncate text-sm text-ink-3">{h.authors}{h.first_published ? ` · ${h.first_published}` : ""}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
