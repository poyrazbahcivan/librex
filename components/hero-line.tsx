"use client";

import { useState } from "react";
import { MetroLine, type Stop } from "./metro-line";

/** The homepage demonstration: a real book's line with example discussion stops. Local state only. */
export function HeroLine({ title, pages }: { title: string; pages: number }) {
  const [page, setPage] = useState(Math.round(pages * 0.34));
  const at = (f: number) => Math.round(pages * f);
  const stops: Stop[] = [
    { page: 0, label: "Start" },
    { page: at(0.18), label: "First club check-in", detail: "Open", lockedDetail: "Locked" },
    { page: at(0.5), label: "Halfway talk", detail: "Open", lockedDetail: "Locked" },
    { page: at(0.7), label: "Second check-in", detail: "Open", lockedDetail: "Locked" },
    { page: pages, label: "Ending thread", detail: "Open", lockedDetail: "Locked" },
  ];
  return (
    <div>
      <MetroLine title={title} total={pages} value={page} stops={stops} editable flex height={340} onChange={setPage} className="sm:h-40" />
      <p className="mt-2 text-sm text-ink-3 max-sm:mt-6" aria-live="polite">
        <span className="font-mono font-semibold text-ink">p. {page}</span> of {pages}. Sample route. Move the dot to open each discussion.
      </p>
    </div>
  );
}
