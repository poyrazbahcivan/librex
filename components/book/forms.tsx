"use client";

import { useActionState, useState, useTransition } from "react";
import { Bookmark, Eye, Trash2 } from "lucide-react";
import {
  addHighlight, addPost, deleteHighlight, deletePost, finishBook, logSession, reportWarning, saveReview,
  toggleHighlightSave, toggleTag,
} from "@/lib/server/actions";
import type { ActionState } from "@/lib/server/validate";
import { MOODS, PACES, COMMON_WARNINGS } from "@/lib/moods";
import { StarInput } from "./stars";

function Status({ state }: { state: ActionState }) {
  return (
    <p role="status" className={`text-sm ${state.error ? "font-semibold text-danger" : "text-accent"}`}>
      {state.error ? Object.values(state.fields ?? {})[0] ?? state.error : state.message ?? ""}
    </p>
  );
}

export function FinishForm({ workId, pages, progress, current }: { workId: string; pages: number; progress: number; current?: { rating: number | null; moods: string[]; pace: string | null; reflection: string | null } }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(finishBook, {});
  const [outcome, setOutcome] = useState<"read" | "dnf">("read");
  const [rating, setRating] = useState<number | null>(current?.rating ?? null);
  const [moods, setMoods] = useState<string[]>(current?.moods ?? []);
  return (
    <form action={action} className="space-y-6">
      <input type="hidden" name="work_id" value={workId} />
      <input type="hidden" name="rating" value={rating ?? ""} />
      <fieldset>
        <legend className="label">How did it end?</legend>
        <div className="flex flex-wrap gap-2">
          {(["read", "dnf"] as const).map((o) => (
            <label key={o} className={outcome === o ? "pill-ink cursor-pointer" : "pill-ghost cursor-pointer"}>
              <input type="radio" name="outcome" value={o} checked={outcome === o} onChange={() => setOutcome(o)} className="sr-only" />
              {o === "read" ? "I finished it" : "I stopped reading"}
            </label>
          ))}
        </div>
      </fieldset>
      {outcome === "dnf" && (
        <div>
          <label htmlFor="stop-page" className="label">Page you stopped on</label>
          <input id="stop-page" name="stop_page" type="number" min={0} max={pages || 20000} defaultValue={progress} className="field w-36" />
        </div>
      )}
      <div>
        <span className="label">Rating</span>
        <StarInput value={rating} onChange={setRating} />
      </div>
      <fieldset>
        <legend className="label">Up to three moods</legend>
        <div className="flex flex-wrap gap-2">
          {MOODS.map((m) => {
            const on = moods.includes(m);
            return (
              <label key={m} className={`chip cursor-pointer ${on ? "border-line bg-ink text-ground" : "hover:border-line"}`}>
                <input
                  type="checkbox"
                  name="mood"
                  value={m}
                  checked={on}
                  className="sr-only"
                  onChange={() => setMoods(on ? moods.filter((x) => x !== m) : moods.length < 3 ? [...moods, m] : moods)}
                />
                {m}
              </label>
            );
          })}
        </div>
      </fieldset>
      <fieldset>
        <legend className="label">Pace</legend>
        <div className="flex flex-wrap gap-2">
          {PACES.map((p) => (
            <label key={p} className="chip cursor-pointer has-[:checked]:border-line has-[:checked]:bg-ink has-[:checked]:text-ground">
              <input type="radio" name="pace" value={p} defaultChecked={current?.pace === p} className="sr-only" />
              {p}
            </label>
          ))}
        </div>
      </fieldset>
      <div>
        <label htmlFor="reflection" className="label">A line to remember it by (private)</label>
        <textarea id="reflection" name="reflection" rows={3} maxLength={2000} defaultValue={current?.reflection ?? ""} className="area" />
      </div>
      <div className="flex items-center gap-4">
        <button className="pill-primary" disabled={pending}>{pending ? "Saving…" : outcome === "read" ? "Mark as finished" : "Mark as did not finish"}</button>
        <Status state={state} />
      </div>
    </form>
  );
}

export function SessionForm({ workId, progress, pages }: { workId: string; progress: number; pages: number }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(logSession, {});
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-[9rem_1fr_auto] sm:items-end">
      <input type="hidden" name="work_id" value={workId} />
      <div>
        <label htmlFor="session-page" className="label">Page</label>
        <input id="session-page" name="page" type="number" min={0} max={pages || 20000} defaultValue={progress} required className="field" />
      </div>
      <div>
        <label htmlFor="session-note" className="label">Note (optional)</label>
        <input id="session-note" name="note" maxLength={1000} placeholder="What stuck with you today" className="field" />
      </div>
      <button className="pill-ink" disabled={pending}>{pending ? "Saving…" : "Log"}</button>
      <div className="sm:col-span-3"><Status state={state} /></div>
    </form>
  );
}

export function ReviewForm({ workId, review, spoiler }: { workId: string; review: string | null; spoiler: boolean }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveReview, {});
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="work_id" value={workId} />
      <label htmlFor="review" className="label">Your review</label>
      <textarea id="review" name="review" rows={5} maxLength={10000} defaultValue={review ?? ""} className="area" placeholder="What worked, what did not, who should read it" />
      <label className="flex items-center gap-2 text-sm font-semibold">
        <input type="checkbox" name="spoiler" defaultChecked={spoiler} className="size-4 accent-[var(--accent)]" /> Contains spoilers (it will be blurred for others)
      </label>
      <div className="flex items-center gap-4">
        <button className="pill-ink" disabled={pending}>{pending ? "Saving…" : "Save review"}</button>
        <Status state={state} />
      </div>
    </form>
  );
}

export function PostForm({ workId, progress, pages, clubId }: { workId: string; progress: number; pages: number; clubId?: number }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(addPost, {});
  return (
    <form action={action} className="space-y-3" key={state.message}>
      <input type="hidden" name="work_id" value={workId} />
      {clubId && <input type="hidden" name="club_id" value={clubId} />}
      <label htmlFor={`post-${clubId ?? "book"}`} className="label">Add to the discussion</label>
      <textarea id={`post-${clubId ?? "book"}`} name="body" rows={3} maxLength={4000} required className="area" placeholder="Readers only see this once they reach the page below." />
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor={`post-page-${clubId ?? "book"}`} className="label">About page</label>
          <input id={`post-page-${clubId ?? "book"}`} name="page" type="number" min={0} max={pages || 20000} defaultValue={progress} className="field w-32" />
        </div>
        <label className="mb-3 flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" name="spoiler" className="size-4 accent-[var(--accent)]" /> Blur it too
        </label>
        <button className="pill-ink" disabled={pending}>{pending ? "Posting…" : "Post"}</button>
      </div>
      <Status state={state} />
    </form>
  );
}

export function HighlightForm({ workId, progress }: { workId: string; progress: number }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(addHighlight, {});
  return (
    <form action={action} className="space-y-3" key={state.message}>
      <input type="hidden" name="work_id" value={workId} />
      <label htmlFor="hl-body" className="label">Passage</label>
      <textarea id="hl-body" name="body" rows={3} maxLength={1200} required className="area" placeholder="Type or paste the lines you marked" />
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="hl-page" className="label">Page</label>
          <input id="hl-page" name="page" type="number" min={0} defaultValue={progress || ""} className="field w-28" />
        </div>
        <div className="min-w-48 flex-1">
          <label htmlFor="hl-note" className="label">Your note</label>
          <input id="hl-note" name="note" maxLength={1000} className="field" />
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm font-semibold">
        <input type="checkbox" name="private" className="size-4 accent-[var(--accent)]" /> Keep it private
      </label>
      <div className="flex items-center gap-4">
        <button className="pill-ink" disabled={pending}>{pending ? "Saving…" : "Save highlight"}</button>
        <Status state={state} />
      </div>
    </form>
  );
}

export function WarningForm({ workId }: { workId: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(reportWarning, {});
  return (
    <form action={action} className="mt-4 flex flex-wrap items-end gap-3">
      <input type="hidden" name="work_id" value={workId} />
      <div>
        <label htmlFor="cw" className="label">Warning</label>
        <input id="cw" name="warning" list="cw-list" required maxLength={40} className="field w-52" />
        <datalist id="cw-list">{COMMON_WARNINGS.map((w) => <option key={w} value={w} />)}</datalist>
      </div>
      <div>
        <label htmlFor="cw-sev" className="label">How present</label>
        <select id="cw-sev" name="severity" className="field w-36" defaultValue="moderate">
          <option value="minor">minor</option>
          <option value="moderate">moderate</option>
          <option value="graphic">graphic</option>
        </select>
      </div>
      <button className="pill-ghost" disabled={pending}>Add warning</button>
      <div className="basis-full"><Status state={state} /></div>
    </form>
  );
}

export function TagButtons({ workId, kind, options, mine, tally, signedIn }: { workId: string; kind: "mood" | "pace" | "spice"; options: readonly string[]; mine: string[]; tally: Record<string, number>; signedIn: boolean }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button
            key={o}
            type="button"
            disabled={!signedIn || pending}
            aria-pressed={mine.includes(o)}
            onClick={() => start(async () => setError((await toggleTag(workId, kind, o)).error ?? null))}
            className="chip enabled:hover:border-line disabled:cursor-default"
          >
            {kind === "spice" ? (o === "0" ? "none" : `${o} / 5`) : o}
            {tally[o] ? <span className="tnum font-mono text-xs opacity-80">{tally[o]}</span> : null}
          </button>
        ))}
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
    </div>
  );
}

export function SpoilerText({ children, label = "Contains spoilers" }: { children: React.ReactNode; label?: string }) {
  const [open, setOpen] = useState(false);
  return open ? (
    <div>{children}</div>
  ) : (
    <div className="relative">
      <div aria-hidden className="pointer-events-none select-none blur-[6px]">{children}</div>
      <button type="button" onClick={() => setOpen(true)} className="pill-ghost absolute left-1/2 top-1/2 min-h-9 -translate-x-1/2 -translate-y-1/2 bg-surface text-sm">
        <Eye aria-hidden className="size-4" /> {label}: show
      </button>
    </div>
  );
}

export function SaveHighlight({ id, workId, saved, count, disabled }: { id: number; workId: string; saved: boolean; count: number; disabled: boolean }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      aria-pressed={saved}
      disabled={disabled || pending}
      onClick={() => start(async () => void (await toggleHighlightSave(id, workId)))}
      className="chip enabled:hover:border-line"
      aria-label={saved ? "Unsave passage" : "Save passage"}
    >
      <Bookmark aria-hidden className="size-3.5" fill={saved ? "currentColor" : "none"} /> <span className="tnum">{count}</span>
    </button>
  );
}

export function DeleteButton({ kind, id, workId }: { kind: "post" | "highlight"; id: number; workId: string }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => start(async () => void (await (kind === "post" ? deletePost(id, workId) : deleteHighlight(id, workId))))}
      className="inline-flex items-center gap-1 text-sm font-semibold text-ink-3 hover:text-danger"
    >
      <Trash2 aria-hidden className="size-3.5" /> Delete
    </button>
  );
}
