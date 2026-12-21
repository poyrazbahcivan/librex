"use client";

import { useActionState, useState, useTransition } from "react";
import { importLibrary, resolveRow } from "@/lib/server/import-actions";
import type { ActionState } from "@/lib/server/validate";
import { BookPicker } from "./book-picker";

export function ImportForm() {
  const [s, action, pending] = useActionState<ActionState, FormData>(importLibrary, {});
  return (
    <form action={action} className="space-y-5">
      <div>
        <label htmlFor="file" className="label">Export file (.csv)</label>
        <input id="file" name="file" type="file" accept=".csv,text/csv" required className="block w-full rounded-2xl border-2 border-dashed border-line-muted bg-surface p-5 text-ink-2 file:mr-4 file:rounded-full file:border-0 file:bg-ink file:px-4 file:py-2 file:font-bold file:text-ground" />
      </div>
      <button className="pill-primary" disabled={pending}>{pending ? "Matching your books… this can take a minute" : "Import"}</button>
      {s.error && <p role="alert" className="font-semibold text-danger">{s.error}</p>}
    </form>
  );
}

export function ConfirmRow({ importId, line, workId }: { importId: number; line: number; workId: string }) {
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  return (
    <span>
      <button className="pill-primary min-h-9 px-4 text-sm" disabled={pending} onClick={() => start(async () => setErr((await resolveRow(importId, line, workId)).error ?? null))}>Yes, that one</button>
      {err && <span className="ml-2 text-sm text-danger">{err}</span>}
    </span>
  );
}

export function FixRow({ importId, line }: { importId: number; line: number }) {
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  return (
    <form
      className="flex flex-wrap items-end gap-2"
      action={(fd) =>
        start(async () => {
          const w = String(fd.get("work_id") ?? "");
          setErr(w ? (await resolveRow(importId, line, w)).error ?? null : "Pick a book from the suggestions.");
        })
      }
    >
      <div className="min-w-60 flex-1"><BookPicker label="Find the right book" /></div>
      <button className="pill-ink min-h-11" disabled={pending}>Use it</button>
      {err && <p className="basis-full text-sm text-danger">{err}</p>}
    </form>
  );
}
