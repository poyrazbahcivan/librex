"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { setProgress } from "@/lib/server/actions";
import { MetroLine, type Stop } from "./metro-line";

/** A reader's own line: drag or arrow-key the dot to log a page. Saves when you let go. */
export function ProgressLine({ workId, title, total, value, stops }: { workId: string; title: string; total: number; value: number; stops?: Stop[] }) {
  const [page, setPage] = useState(value);
  const [saved, setSaved] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const pages = total || Math.max(value, 300);

  const commit = (p: number) =>
    start(async () => {
      const r = await setProgress(workId, p);
      if (r.error) setError(r.error);
      else {
        setError(null);
        setSaved(p);
      }
    });

  return (
    <div>
      <MetroLine
        title={title}
        total={pages}
        value={page}
        editable
        onChange={setPage}
        onCommit={commit}
        stops={stops ?? [{ page: 0, label: "" }, { page: pages, label: "" }]}
        className="h-14"
      />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <span className="tnum font-mono font-semibold text-ink">
          p. {page}
          <span className="text-ink-3"> / {pages}</span>
        </span>
        <span className="text-ink-3">{Math.round((page / pages) * 100)}%</span>
        <span role="status" className={error ? "font-semibold text-danger" : "text-ink-3"}>
          {pending ? "Saving…" : error ? error : saved === page ? "Saved" : ""}
        </span>
        {(value > 0 || saved !== null) && (
          <Link href={`/books/${workId}#finish`} className="ml-auto font-bold underline decoration-accent decoration-2">
            Finish
          </Link>
        )}
      </div>
    </div>
  );
}
