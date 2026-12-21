"use client";

import { useActionState, useOptimistic, useState, useTransition } from "react";
import { ChevronUp } from "lucide-react";
import {
  addCheckpoint, addToList, createClub, createList, decideSwap, deleteClub, joinClub, offerSwap, removeCheckpoint,
  removeFromList, requestSwap, setClubBook, setOfferState, swapMessage, toggleListVote,
} from "@/lib/server/community-actions";
import type { ActionState } from "@/lib/server/validate";
import { BookPicker } from "./book-picker";

function Msg({ s }: { s: ActionState }) {
  const text = s.error ? Object.values(s.fields ?? {})[0] ?? s.error : s.message;
  return text ? <p role="status" className={`text-sm ${s.error ? "font-semibold text-danger" : "text-accent"}`}>{text}</p> : null;
}

export function NewListForm({ demo }: { demo: boolean }) {
  const [s, action, pending] = useActionState<ActionState, FormData>(createList, {});
  return (
    <form action={action} className="space-y-5">
      <fieldset>
        <legend className="label">Type</legend>
        <div className="flex flex-wrap gap-2">
          {[["prompt", "Prompt: anyone can answer"], ["list", "List: only I add books"]].map(([v, l], i) => (
            <label key={v} className="chip cursor-pointer has-[:checked]:border-line has-[:checked]:bg-ink has-[:checked]:text-ground">
              <input type="radio" name="kind" value={v} defaultChecked={i === 0} className="sr-only" /> {l}
            </label>
          ))}
        </div>
      </fieldset>
      <div>
        <label htmlFor="l-title" className="label">Title</label>
        <input id="l-title" name="title" required maxLength={90} className="field" placeholder="A book that changed how you think about money" />
      </div>
      <div>
        <label htmlFor="l-desc" className="label">Description (optional)</label>
        <textarea id="l-desc" name="description" rows={3} maxLength={600} className="area" />
      </div>
      {demo && <p className="text-sm text-ink-3">You are in the demo: this list is visible only to you and is deleted with the demo.</p>}
      <button className="pill-primary" disabled={pending}>{pending ? "Creating…" : "Create"}</button>
      <Msg s={s} />
    </form>
  );
}

export function AddToList({ listId }: { listId: number }) {
  const [pending, start] = useTransition();
  const [s, setS] = useState<ActionState>({});
  const [key, setKey] = useState(0);
  return (
    <form
      key={key}
      className="flex flex-wrap items-end gap-3"
      action={(fd) =>
        start(async () => {
          const w = String(fd.get("work_id") ?? "");
          if (!w) return setS({ error: "Pick a book from the suggestions." });
          const r = await addToList(listId, w, String(fd.get("note") ?? ""));
          setS(r);
          if (r.ok) setKey((k) => k + 1);
        })
      }
    >
      <div className="min-w-64 flex-1"><BookPicker label="Add a book" /></div>
      <div className="min-w-48 flex-1">
        <label htmlFor="entry-note" className="label">Why (optional)</label>
        <input id="entry-note" name="note" maxLength={280} className="field" />
      </div>
      <button className="pill-ink" disabled={pending}>{pending ? "Adding…" : "Add"}</button>
      <div className="basis-full"><Msg s={s} /></div>
    </form>
  );
}

export function VoteButton({ listId, workId, votes, voted, disabled }: { listId: number; workId: string; votes: number; voted: boolean; disabled: boolean }) {
  const [pending, start] = useTransition();
  const [opt, setOpt] = useOptimistic({ votes, voted });
  return (
    <button
      type="button"
      aria-pressed={opt.voted}
      aria-label={`${opt.voted ? "Remove vote" : "Vote"} (${opt.votes} votes)`}
      disabled={disabled || pending}
      onClick={() =>
        start(async () => {
          setOpt({ votes: opt.votes + (opt.voted ? -1 : 1), voted: !opt.voted });
          await toggleListVote(listId, workId);
        })
      }
      className={`flex w-14 flex-col items-center rounded-2xl border-2 py-1.5 font-black transition-colors ${opt.voted ? "border-accent bg-accent text-accent-ink" : "border-rule text-ink enabled:hover:border-line"}`}
    >
      <ChevronUp aria-hidden className="size-5" strokeWidth={3} />
      <span className="tnum text-sm">{opt.votes}</span>
    </button>
  );
}

export function RemoveEntry({ listId, workId }: { listId: number; workId: string }) {
  const [pending, start] = useTransition();
  return (
    <button type="button" disabled={pending} onClick={() => start(async () => void (await removeFromList(listId, workId)))} className="text-sm font-semibold text-ink-3 hover:text-danger">
      Remove
    </button>
  );
}

export function NewClubForm() {
  const [s, action, pending] = useActionState<ActionState, FormData>(createClub, {});
  return (
    <form action={action} className="space-y-5">
      <div>
        <label htmlFor="c-name" className="label">Club name</label>
        <input id="c-name" name="name" required maxLength={60} className="field" />
      </div>
      <BookPicker label="First book (you can set it later)" />
      <div>
        <label htmlFor="c-desc" className="label">What the club is about (optional)</label>
        <textarea id="c-desc" name="description" rows={3} maxLength={600} className="area" />
      </div>
      <label className="flex items-center gap-2 font-semibold">
        <input type="checkbox" name="private" className="size-4 accent-[var(--accent)]" /> Unlisted: only people with the link can find it
      </label>
      <button className="pill-primary" disabled={pending}>{pending ? "Creating…" : "Create club"}</button>
      <Msg s={s} />
    </form>
  );
}

export function JoinClub({ clubId, member }: { clubId: number; member: boolean }) {
  const [pending, start] = useTransition();
  const [s, setS] = useState<ActionState>({});
  return (
    <div>
      <button className={member ? "pill-ghost" : "pill-primary"} disabled={pending} onClick={() => start(async () => setS(await joinClub(clubId, !member)))}>
        {member ? "Leave club" : "Join club"}
      </button>
      <Msg s={s} />
    </div>
  );
}

export function ClubBookForm({ clubId }: { clubId: number }) {
  const [pending, start] = useTransition();
  const [s, setS] = useState<ActionState>({});
  return (
    <form
      className="flex flex-wrap items-end gap-3"
      action={(fd) =>
        start(async () => {
          const w = String(fd.get("work_id") ?? "");
          setS(w ? await setClubBook(clubId, w) : { error: "Pick a book from the suggestions." });
        })
      }
    >
      <div className="min-w-64 flex-1"><BookPicker label="Next book" /></div>
      <button className="pill-ink" disabled={pending}>Set book</button>
      <div className="basis-full"><Msg s={s} /></div>
    </form>
  );
}

export function CheckpointForm({ clubId, pages }: { clubId: number; pages: number }) {
  const [s, action, pending] = useActionState<ActionState, FormData>(addCheckpoint, {});
  return (
    <form action={action} className="flex flex-wrap items-end gap-3" key={s.message}>
      <input type="hidden" name="club_id" value={clubId} />
      <div>
        <label htmlFor="cp-page" className="label">Read up to page</label>
        <input id="cp-page" name="until_page" type="number" min={1} max={pages || 20000} required className="field w-36" />
      </div>
      <div>
        <label htmlFor="cp-date" className="label">By</label>
        <input id="cp-date" name="due_date" type="date" required className="field w-48" />
      </div>
      <button className="pill-ink" disabled={pending}>Add checkpoint</button>
      <div className="basis-full"><Msg s={s} /></div>
    </form>
  );
}

export function RemoveCheckpoint({ clubId, seq }: { clubId: number; seq: number }) {
  const [pending, start] = useTransition();
  return (
    <button type="button" disabled={pending} onClick={() => start(async () => void (await removeCheckpoint(clubId, seq)))} className="text-sm font-semibold text-ink-3 hover:text-danger">
      Remove
    </button>
  );
}

export function DeleteClub({ clubId }: { clubId: number }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => confirm("Delete this club and its discussion? This cannot be undone.") && start(async () => void (await deleteClub(clubId)))}
      className="pill-quiet text-danger"
    >
      Delete club
    </button>
  );
}

export function OfferForm({ demo }: { demo: boolean }) {
  const [s, action, pending] = useActionState<ActionState, FormData>(offerSwap, {});
  return (
    <form action={action} className="space-y-5" key={s.message}>
      <BookPicker label="Book you can give away" required />
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="o-cond" className="label">Condition</label>
          <select id="o-cond" name="condition" className="field" defaultValue="good">
            <option value="like new">like new</option>
            <option value="good">good</option>
            <option value="worn">worn</option>
          </select>
        </div>
        <div>
          <label htmlFor="o-format" className="label">Format</label>
          <select id="o-format" name="format" className="field" defaultValue="paperback">
            <option value="paperback">paperback</option>
            <option value="hardcover">hardcover</option>
            <option value="other">other</option>
          </select>
        </div>
      </div>
      <div>
        <label htmlFor="o-region" className="label">Roughly where (city, campus, or &quot;ships in the US&quot;)</label>
        <input id="o-region" name="region" required maxLength={60} className="field" />
        <p className="mt-1.5 text-sm text-ink-3">Never put an address here. Arrange details in messages once you accept a request.</p>
      </div>
      <div>
        <label htmlFor="o-note" className="label">Note (optional)</label>
        <input id="o-note" name="note" maxLength={400} className="field" placeholder="Some pencil notes in chapter 3" />
      </div>
      <button className="pill-primary" disabled={pending || demo}>{pending ? "Listing…" : "Put it on the swap shelf"}</button>
      {demo && <p className="text-sm text-ink-3">Create an account to list a real book.</p>}
      <Msg s={s} />
    </form>
  );
}

export function RequestForm({ offerId }: { offerId: number }) {
  const [s, action, pending] = useActionState<ActionState, FormData>(requestSwap, {});
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="offer_id" value={offerId} />
      <label htmlFor="req-msg" className="label">Message to the owner</label>
      <textarea id="req-msg" name="message" rows={3} maxLength={800} required className="area" placeholder="Hi! I'd love this one. I can meet on campus or cover shipping." />
      <button className="pill-primary" disabled={pending}>{pending ? "Sending…" : "Request this copy"}</button>
      <Msg s={s} />
    </form>
  );
}

export function MessageForm({ requestId }: { requestId: number }) {
  const [s, action, pending] = useActionState<ActionState, FormData>(swapMessage, {});
  return (
    <form action={action} className="flex gap-2" key={JSON.stringify(s)}>
      <input type="hidden" name="request_id" value={requestId} />
      <label htmlFor={`m-${requestId}`} className="sr-only">Message</label>
      <input id={`m-${requestId}`} name="body" required maxLength={800} className="field" placeholder="Write a message" />
      <button className="pill-ink shrink-0" disabled={pending}>Send</button>
      <Msg s={s} />
    </form>
  );
}

export function DecideButtons({ requestId, owner }: { requestId: number; owner: boolean }) {
  const [pending, start] = useTransition();
  const go = (d: "accepted" | "declined" | "withdrawn") => start(async () => void (await decideSwap(requestId, d)));
  return owner ? (
    <div className="flex gap-2">
      <button className="pill-primary min-h-9" disabled={pending} onClick={() => go("accepted")}>Accept</button>
      <button className="pill-ghost min-h-9" disabled={pending} onClick={() => go("declined")}>Decline</button>
    </div>
  ) : (
    <button className="pill-quiet min-h-9" disabled={pending} onClick={() => go("withdrawn")}>Withdraw request</button>
  );
}

export function OfferState({ offerId, state }: { offerId: number; state: string }) {
  const [pending, start] = useTransition();
  return state === "gone" ? (
    <button className="pill-ghost" disabled={pending} onClick={() => start(async () => void (await setOfferState(offerId, "open")))}>Reopen</button>
  ) : (
    <button className="pill-ghost" disabled={pending} onClick={() => start(async () => void (await setOfferState(offerId, "gone")))}>Mark as swapped</button>
  );
}
