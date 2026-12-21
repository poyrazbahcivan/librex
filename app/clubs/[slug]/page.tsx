import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Lock } from "lucide-react";
import { db } from "@/lib/server/db";
import { currentUser } from "@/lib/server/auth";
import { getBook, myEntry } from "@/lib/server/queries";
import { discussion } from "@/lib/server/discussion";
import { Cover } from "@/components/cover";
import { ClubLine } from "@/components/club-line";
import { ProgressLine } from "@/components/progress-line";
import { PostForm, SpoilerText, DeleteButton } from "@/components/book/forms";
import { CheckpointForm, ClubBookForm, DeleteClub, JoinClub, RemoveCheckpoint } from "@/components/community-forms";

type P = { params: Promise<{ slug: string }> };
type Club = { id: number; slug: string; name: string; description: string; owner_id: number; work_id: string | null; is_private: number; owner_demo: number };

const getClub = (slug: string) =>
  db.prepare("SELECT c.*, u.is_demo AS owner_demo FROM clubs c JOIN users u ON u.id = c.owner_id WHERE c.slug = ?").get(slug) as Club | undefined;

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const c = getClub((await params).slug);
  return { title: c?.name ?? "Club", robots: c?.is_private ? { index: false } : undefined };
}

export default async function ClubPage({ params }: P) {
  const c = getClub((await params).slug);
  const user = await currentUser();
  if (!c) notFound();
  const member = user ? !!db.prepare("SELECT 1 FROM club_members WHERE club_id = ? AND user_id = ?").get(c.id, user.id) : false;
  if (c.owner_demo && !member) notFound();
  const owner = user?.id === c.owner_id;
  const book = c.work_id ? getBook(c.work_id) : null;
  const pages = book?.pages ?? 0;
  const checkpoints = db.prepare("SELECT seq, until_page, due_date FROM club_schedule WHERE club_id = ? ORDER BY until_page, seq").all(c.id) as { seq: number; until_page: number; due_date: string }[];
  const members = db
    .prepare(
      `SELECT u.id, u.display_name, u.username, coalesce(CASE WHEN r.status = 'read' THEN ? ELSE r.progress END, 0) AS progress
       FROM club_members m JOIN users u ON u.id = m.user_id LEFT JOIN reading r ON r.user_id = u.id AND r.work_id = ? AND r.is_private = 0
       WHERE m.club_id = ? ORDER BY progress DESC`
    )
    .all(pages, c.work_id ?? "", c.id) as { id: number; display_name: string; username: string; progress: number }[];
  const entry = user && c.work_id ? myEntry(user.id, c.work_id) : null;
  const gate = c.work_id && member && user ? discussion(c.work_id, { id: user.id, progress: entry?.progress ?? 0, finished: entry?.status === "read" }, c.id) : null;
  const next = checkpoints.find((k) => k.due_date >= new Date().toISOString().slice(0, 10));

  return (
    <div className="wrap py-10 sm:py-14">
      <div className="flex flex-wrap items-start justify-between gap-6">
        <div className="max-w-2xl">
          <p className="font-bold text-ink-3">Club · {members.length} member{members.length === 1 ? "" : "s"}</p>
          <h1 className="mt-1 text-3xl font-black sm:text-5xl">{c.name}</h1>
          {c.description && <p className="mt-3 text-ink-2">{c.description}</p>}
        </div>
        {user && !owner && <JoinClub clubId={c.id} member={member} />}
      </div>

      {book ? (
        <section className="mt-12">
          <div className="flex items-center gap-5">
            <Link aria-label={book.title} href={`/books/${book.id}`}><Cover book={book} size="sm" /></Link>
            <div>
              <p className="text-sm font-bold text-ink-3">Reading</p>
              <Link href={`/books/${book.id}`} className="text-xl font-black hover:underline">{book.title}</Link>
              <p className="text-sm text-ink-3">{book.authors}{pages ? ` · ${pages} pages` : ""}</p>
              {next && <p className="mt-1 text-sm font-semibold">Next checkpoint: page <span className="tnum font-mono">{next.until_page}</span> by {new Date(`${next.due_date}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric" })}</p>}
            </div>
          </div>
          <ClubLine pages={pages} checkpoints={checkpoints} members={members} meId={user?.id ?? null} />
          {member && entry && c.work_id && (
            <div className="mt-6 max-w-2xl rounded-3xl border-2 border-line bg-surface p-5">
              <p className="mb-3 text-sm font-bold">Move your dot</p>
              <ProgressLine workId={c.work_id} title={book.title} total={pages} value={entry.progress} />
            </div>
          )}
        </section>
      ) : (
        <p className="mt-10 text-ink-3">{owner ? "Pick the club's first book below." : "The organiser has not picked a book yet."}</p>
      )}

      {owner && (
        <section className="mt-12 space-y-8 rounded-3xl border-2 border-dashed border-line-muted p-5 sm:p-7">
          <h2 className="text-xl font-black">Organiser</h2>
          {book && (
            <div>
              <h3 className="label">Schedule</h3>
              {checkpoints.length > 0 && (
                <ul className="mb-4 space-y-1.5 text-sm">
                  {checkpoints.map((k) => (
                    <li key={k.seq} className="flex items-center gap-4">
                      <span className="tnum font-mono">p. {k.until_page}</span>
                      <span>by {k.due_date}</span>
                      <RemoveCheckpoint clubId={c.id} seq={k.seq} />
                    </li>
                  ))}
                </ul>
              )}
              <CheckpointForm clubId={c.id} pages={pages} />
            </div>
          )}
          <ClubBookForm clubId={c.id} />
          <DeleteClub clubId={c.id} />
        </section>
      )}

      {book && c.work_id && (
        <section className="mt-14 max-w-3xl">
          <h2 className="text-2xl font-black">Club discussion</h2>
          {!user || !member ? (
            <p className="mt-2 text-ink-2">Join the club to read and post. Posts stay locked until your dot reaches their page.</p>
          ) : (
            <>
              <ol className="mt-6 space-y-5">
                {gate!.visible.map((p) => (
                  <li key={p.id} className="grid grid-cols-[4.5rem_1fr] gap-4">
                    <span className="tnum pt-0.5 font-mono text-sm font-semibold text-ink-3">{p.page === null ? "general" : `p. ${p.page}`}</span>
                    <div className="border-l-[5px] border-line pl-4">
                      <p className="text-sm"><Link href={`/u/${p.username}`} className="font-bold hover:underline">{p.display_name}</Link></p>
                      <div className="mt-1 whitespace-pre-line text-ink-2">{p.is_spoiler && !p.mine ? <SpoilerText>{p.body}</SpoilerText> : p.body}</div>
                      {p.mine ? <DeleteButton kind="post" id={p.id} workId={c.work_id!} /> : null}
                    </div>
                  </li>
                ))}
                {gate!.locked.map((l) => (
                  <li key={l.page} className="grid grid-cols-[4.5rem_1fr] gap-4 text-ink-3">
                    <span className="tnum font-mono text-sm font-semibold">p. {l.page}</span>
                    <p className="flex items-center gap-2 border-l-[5px] border-line-muted pl-4"><Lock aria-hidden className="size-4" /> {l.count} post{l.count === 1 ? "" : "s"}, unlocks at page {l.page}</p>
                  </li>
                ))}
              </ol>
              {gate!.visible.length + gate!.locked.length === 0 && <p className="mt-3 text-ink-3">No posts yet.</p>}
              <div className="mt-8"><PostForm workId={c.work_id} progress={entry?.progress ?? 0} pages={pages} clubId={c.id} /></div>
            </>
          )}
        </section>
      )}

      <section className="mt-14">
        <h2 className="text-xl font-black">Members</h2>
        <ul className="mt-4 flex flex-wrap gap-2">
          {members.map((m) => (
            <li key={m.id}><Link href={`/u/${m.username}`} className="chip hover:border-line">{m.display_name} <span className="tnum font-mono text-xs">p. {m.progress}</span></Link></li>
          ))}
        </ul>
      </section>
    </div>
  );
}
