"use client";

import Link from "next/link";
import { useOptimistic, useTransition, useState } from "react";
import { Check, Plus } from "lucide-react";
import { rate, removeFromLibrary, setStatus, toggleShelf, createShelf } from "@/lib/server/actions";
import type { Status } from "@/lib/types";
import { STATUS_LABEL } from "@/lib/types";
import { StarInput } from "./stars";
import { useActionState } from "react";
import type { ActionState } from "@/lib/server/validate";

const ORDER: Status[] = ["want", "reading", "read", "dnf"];

export function BookActions({
  workId, signedIn, status, rating, shelves, onShelves,
}: {
  workId: string;
  signedIn: boolean;
  status: Status | null;
  rating: number | null;
  shelves: { id: number; name: string }[];
  onShelves: number[];
}) {
  const [pending, start] = useTransition();
  const [optStatus, setOptStatus] = useOptimistic(status);
  const [optRating, setOptRating] = useOptimistic(rating);
  const [error, setError] = useState<string | null>(null);
  const [shelfState, shelfAction] = useActionState<ActionState, FormData>(createShelf, {});

  if (!signedIn) {
    return (
      <div className="flex flex-wrap gap-3">
        <Link href={`/login?next=/books/${workId}`} className="pill-primary">Sign in to track this book</Link>
        <form action="/demo" method="post"><button className="pill-ghost">Try the demo</button></form>
      </div>
    );
  }

  const run = (fn: () => Promise<ActionState>) =>
    start(async () => {
      const r = await fn();
      setError(r.error ?? null);
    });

  return (
    <div className="space-y-5">
      <div role="radiogroup" aria-label="Reading status" className="flex flex-wrap gap-2">
        {ORDER.map((s) => (
          <button
            key={s}
            type="button"
            role="radio"
            aria-checked={optStatus === s}
            disabled={pending}
            onClick={() =>
              run(async () => {
                setOptStatus(s);
                return setStatus(workId, s);
              })
            }
            className={optStatus === s ? "pill-ink" : "pill-ghost"}
          >
            {optStatus === s && <Check aria-hidden className="size-4" strokeWidth={3} />}
            {STATUS_LABEL[s]}
          </button>
        ))}
        {optStatus && (
          <button type="button" className="pill-quiet" disabled={pending} onClick={() => run(() => removeFromLibrary(workId))}>
            Remove
          </button>
        )}
      </div>
      <StarInput
        value={optRating}
        disabled={pending}
        onChange={(v) =>
          run(async () => {
            setOptRating(v);
            return rate(workId, v);
          })
        }
      />
      <details className="group">
        <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 font-bold text-ink-2 hover:text-ink [&::-webkit-details-marker]:hidden">
          <Plus aria-hidden className="size-4" strokeWidth={3} /> Shelves {onShelves.length ? `(${onShelves.length})` : ""}
        </summary>
        <div className="mt-3 flex flex-wrap gap-2">
          {shelves.map((s) => (
            <button
              key={s.id}
              type="button"
              aria-pressed={onShelves.includes(s.id)}
              className="chip hover:border-line"
              disabled={pending}
              onClick={() => run(() => toggleShelf(s.id, workId))}
            >
              {s.name}
            </button>
          ))}
          <form action={shelfAction} className="flex gap-2">
            <input type="hidden" name="work_id" value={workId} />
            <label htmlFor="new-shelf" className="sr-only">New shelf name</label>
            <input id="new-shelf" name="name" placeholder="New shelf" className="field min-h-8 w-36 border-2 px-3 text-sm" maxLength={40} required />
            <button className="chip border-line text-ink">Add</button>
          </form>
        </div>
        {(shelfState.error || shelfState.fields?.name) && <p className="mt-2 text-sm text-danger">{shelfState.fields?.name ?? shelfState.error}</p>}
      </details>
      {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
    </div>
  );
}
