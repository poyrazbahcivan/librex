import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { db } from "@/lib/server/db";
import { currentUser } from "@/lib/server/auth";
import { CARD_COLS } from "@/lib/server/queries";
import { Cover } from "@/components/cover";
import { AddToList, RemoveEntry, VoteButton } from "@/components/community-forms";
import type { BookCard } from "@/lib/types";

type P = { params: Promise<{ slug: string }> };
type L = { id: number; user_id: number; kind: "list" | "prompt"; title: string; description: string; display_name: string; username: string; is_demo: number };

const getList = (slug: string) =>
  db.prepare("SELECT l.id, l.user_id, l.kind, l.title, l.description, u.display_name, u.username, u.is_demo FROM lists l JOIN users u ON u.id = l.user_id WHERE l.slug = ?").get(slug) as L | undefined;

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const l = getList((await params).slug);
  return { title: l?.title ?? "List" };
}

export default async function ListPage({ params }: P) {
  const l = getList((await params).slug);
  const user = await currentUser();
  if (!l || (l.is_demo && user?.id !== l.user_id)) notFound();
  const entries = db
    .prepare(
      `SELECT ${CARD_COLS}, e.note, e.added_by, u.display_name AS added_name,
         (SELECT count(*) FROM list_votes v WHERE v.list_id = e.list_id AND v.work_id = e.work_id) AS votes,
         EXISTS (SELECT 1 FROM list_votes v WHERE v.list_id = e.list_id AND v.work_id = e.work_id AND v.user_id = ?) AS voted
       FROM list_entries e JOIN works w ON w.id = e.work_id JOIN users u ON u.id = e.added_by
       WHERE e.list_id = ? ORDER BY votes DESC, e.created_at ASC`
    )
    .all(user?.id ?? -1, l.id) as (BookCard & { note: string | null; added_by: number; added_name: string; votes: number; voted: number })[];
  const canAdd = !!user && (l.kind === "prompt" || user.id === l.user_id);

  return (
    <div className="wrap max-w-4xl py-10 sm:py-14">
      <p className="font-bold text-ink-3">{l.kind === "prompt" ? "Prompt" : "List"} by <Link href={`/u/${l.username}`} className="hover:underline">{l.display_name}</Link></p>
      <h1 className="mt-1 text-3xl font-black sm:text-5xl">{l.title}</h1>
      {l.description && <p className="mt-4 max-w-[62ch] text-ink-2">{l.description}</p>}

      {canAdd && <div className="mt-10 rounded-3xl border-2 border-line bg-surface p-5 sm:p-7"><AddToList listId={l.id} /></div>}

      {entries.length === 0 ? (
        <p className="mt-10 text-ink-3">No books yet.{canAdd ? " Add the first one above." : ""}</p>
      ) : (
        <ol className="mt-10 divide-y-2 divide-rule border-y-2 border-rule">
          {entries.map((e, i) => (
            <li key={e.id} className="grid grid-cols-[2rem_auto_1fr_auto] items-center gap-4 py-4 sm:gap-6">
              <span className="tnum text-center font-mono text-lg font-semibold text-ink-3">{i + 1}</span>
              <Link href={`/books/${e.id}`}><Cover book={e} size="sm" /></Link>
              <div className="min-w-0">
                <Link href={`/books/${e.id}`} className="font-extrabold leading-tight hover:underline">{e.title}</Link>
                <p className="text-sm text-ink-3">{e.authors}</p>
                {e.note && <p className="mt-1 text-sm text-ink-2">&ldquo;{e.note}&rdquo; · {e.added_name}</p>}
                {user && (user.id === e.added_by || user.id === l.user_id) && <RemoveEntry listId={l.id} workId={e.id} />}
              </div>
              <VoteButton listId={l.id} workId={e.id} votes={e.votes} voted={!!e.voted} disabled={!user} />
            </li>
          ))}
        </ol>
      )}
      {!user && <p className="mt-8 text-ink-2"><Link href={`/login?next=/lists`} className="font-bold underline">Sign in</Link> to vote{l.kind === "prompt" ? " or add an answer" : ""}.</p>}
    </div>
  );
}
