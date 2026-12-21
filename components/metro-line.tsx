"use client";

import { Lock } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

export type Stop = { page: number; label: string; detail?: string; lockedDetail?: string };

type Props = {
  title: string;
  total: number;
  value: number;
  stops?: Stop[];
  editable?: boolean;
  flex?: boolean; // vertical on phones
  height?: number; // vertical height on phones
  onChange?: (page: number) => void;
  onCommit?: (page: number) => void;
  className?: string;
};

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/**
 * The reading line. The dot is a real slider (arrow keys, Page Up/Down, Home/End, pointer drag);
 * stops past the dot unlock as the reader moves.
 */
export function MetroLine({ title, total, value, stops = [], editable = false, flex = false, height = 460, onChange, onCommit, className = "" }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(value);
  const [dragging, setDragging] = useState(false);
  useEffect(() => setPage(value), [value]);

  const set = useCallback(
    (p: number) => {
      const next = clamp(Math.round(p), 0, total);
      setPage(next);
      onChange?.(next);
      return next;
    },
    [total, onChange]
  );

  const fromPointer = (e: React.PointerEvent) => {
    const el = ref.current!;
    const r = el.getBoundingClientRect();
    const vertical = flex && window.matchMedia("(max-width: 639px)").matches;
    const frac = vertical ? (e.clientY - r.top) / r.height : (e.clientX - r.left) / r.width;
    return set(clamp(frac, 0, 1) * total);
  };

  const onKey = (e: React.KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[e.key];
    let next: number | null = null;
    if (step !== undefined) next = set(page + step * (e.shiftKey ? 10 : 1));
    if (e.key === "Home") next = set(0);
    if (e.key === "End") next = set(total);
    if (next !== null) {
      e.preventDefault();
      onCommit?.(next);
    }
  };

  const p = total > 0 ? page / total : 0;
  const style = { "--p": p, ...(flex ? { "--h": `${height}px` } : {}) } as React.CSSProperties;

  return (
    <div
      ref={ref}
      className={`metro ${flex ? "metro--flex max-sm:h-[var(--h)]" : ""} ${dragging ? "is-dragging" : ""} h-24 ${className}`}
      style={style}
      onPointerDown={
        editable
          ? (e) => {
              (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
              setDragging(true);
              fromPointer(e);
            }
          : undefined
      }
      onPointerMove={editable && dragging ? fromPointer : undefined}
      onPointerUp={
        editable
          ? (e) => {
              setDragging(false);
              onCommit?.(fromPointer(e));
            }
          : undefined
      }
      onPointerCancel={() => setDragging(false)}
    >
      <div className="metro__track" />
      <div className="metro__fill" />
      {stops.map((s, i) => {
        const passed = s.page <= page;
        const terminus = s.page === 0 || s.page === total;
        return (
          <div
            key={`${s.page}-${i}`}
            className={`metro__stop ${passed ? "is-passed" : "is-locked"} ${terminus ? "is-terminus" : ""}`}
            style={{ "--p": total ? s.page / total : 0 } as React.CSSProperties}
          >
            <span className="metro__ring" />
            <span className={`metro__label ${i % 2 ? "metro__label--above" : "metro__label--below"}`}>
              <span className="block font-mono text-[0.72rem] font-semibold text-ink-3">p. {s.page}</span>
              <span className={`block font-bold ${passed ? "text-ink" : "text-ink-3"}`}>{s.label}</span>
              {(passed ? s.detail : s.lockedDetail) && (
                <span className={`mt-0.5 inline-flex items-center gap-1 text-[0.75rem] ${passed ? "text-accent" : "text-ink-3"}`}>
                  {!passed && <Lock aria-hidden className="size-3" strokeWidth={2.5} />}
                  {passed ? s.detail : s.lockedDetail}
                </span>
              )}
            </span>
          </div>
        );
      })}
      {editable ? (
        <div
          role="slider"
          tabIndex={0}
          aria-label={`Your page in ${title}`}
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={page}
          aria-valuetext={`Page ${page} of ${total}`}
          className="metro__dot"
          onKeyDown={onKey}
        />
      ) : (
        <div className="metro__dot pointer-events-none" aria-hidden />
      )}
    </div>
  );
}
