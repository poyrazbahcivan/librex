import Link from "next/link";
import type { Metadata } from "next";
import { db } from "@/lib/server/db";
import { currentUser } from "@/lib/server/auth";
import { Cover } from "@/components/cover";
import { getCards } from "@/lib/server/queries";

export const metadata: Metadata = { title: "Lists and prompts" };

type Row = { id: number; kind: string; title: string; slug: string; description: string; display_name: string; entries: number; votes: number };

function lists(kind: "list" | "prompt") {
  return db
    .prepare(
      `SELECT l.id, l.kind, l.title, l.slug, l.description, u.display_name,
         (SELECT count(*) FROM list_entries e WHERE e.list_id = l.id) AS entries,
         (SELECT count(*) FROM list_votes v WHERE v.list_id = l.id) AS votes
       FROM lists l JOIN users u ON u.id = l.user_id
       WHERE l.kind = ? AND (u.is_demo = 0)
       ORDER BY votes DESC, l.created_at DESC LIMIT 40`
    )
    .all(kind) as Row[];
}

function ListCard({ l }: { l: Row }) {
  const top = getCards(db.prepare("SELECT work_id FROM list_entries e WHERE list_id = ? ORDER BY (SELECT count(*) FROM list_votes v WHERE v.list_id = e.list_id AND v.work_id = e.work_id) DESC LIMIT 4").pluck().all(l.id) as string[]);
  return (
    <li>
      <Link href={`/lists/${l.slug}`} className="group grid grid-cols-[auto_1fr] gap-5 rounded-2xl py-2">
        <span className="flex -space-x-6">
          {top.length ? top.map((b) => <Cover key={b.id} book={b} size="sm" />) : <span className="h-[84px] w-14 rounded-md bg-surface-2" />}
        </span>
        <span>
          <span className="block text-lg font-extrabold leading-tight group-hover:underline">{l.title}</span>
          <span className="mt-1 block text-sm text-ink-3">{l.entries} books · {l.votes} votes · by {l.display_name}</span>
        </span>
      </Link>
    </li>
  );
}

export default async function Lists() {
  const user = await currentUser();
  const prompts = lists("prompt");
  const curated = lists("list");
  return (
    <div className="wrap py-10 sm:py-14">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-3xl font-black sm:text-4xl">Lists and prompts</h1>
        {user && !user.is_demo && <Link href="/lists/new" className="pill-primary">Start one</Link>}
      </div>
      <p className="mt-3 max-w-[60ch] text-ink-2">
        A prompt is an open question anyone can answer with a book, ranked by votes. A list is curated by its author and voted on by everyone.
      </p>
      <div className="mt-12 grid gap-14 lg:grid-cols-2">
        <section>
          <h2 className="text-2xl font-black">Prompts</h2>
          {prompts.length ? <ul className="mt-6 space-y-5">{prompts.map((l) => <ListCard key={l.id} l={l} />)}</ul> : <p className="mt-3 text-ink-3">No prompts yet. Ask the first question.</p>}
        </section>
        <section>
          <h2 className="text-2xl font-black">Lists</h2>
          {curated.length ? <ul className="mt-6 space-y-5">{curated.map((l) => <ListCard key={l.id} l={l} />)}</ul> : <p className="mt-3 text-ink-3">No lists yet.</p>}
        </section>
      </div>
    </div>
  );
}
