import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { currentUser } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import { goalFor, library, shelvesOf, statusCounts, userByName } from "@/lib/server/queries";
import { matchBetween } from "@/lib/server/taste";
import { BookRow } from "@/components/book-card";
import { Cover } from "@/components/cover";
import { GoalLine } from "@/components/goal-line";
import { MetroLine } from "@/components/metro-line";
import { FollowButton } from "@/components/follow-button";

type P = { params: Promise<{ username: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const u = userByName((await params).username);
  if (!u || u.is_private || u.is_demo) return { title: "Reader", robots: { index: false } };
  return { title: `${u.display_name} (@${u.username})`, description: u.bio || `${u.display_name}'s reading on Librex.` };
}

export default async function Profile({ params }: P) {
  const { username } = await params;
  const u = userByName(username);
  const viewer = await currentUser();
  const isMe = !!u && viewer?.id === u.id;
  if (!u || ((u.is_private || u.is_demo) && !isMe)) notFound();

  const counts = statusCounts(u.id, !isMe);
  const reading = library(u.id, "reading", undefined, !isMe);
  const read = library(u.id, "read", undefined, !isMe).slice(0, 12);
  const year = new Date().getFullYear();
  const goal = goalFor(u.id, year, !isMe);
  const shelves = !isMe ? [] : shelvesOf(u.id).filter((s) => s.n > 0);
  const followers = db.prepare("SELECT count(*) FROM follows WHERE followee_id = ?").pluck().get(u.id) as number;
  const following = db.prepare("SELECT count(*) FROM follows WHERE follower_id = ?").pluck().get(u.id) as number;
  const iFollow = viewer ? !!db.prepare("SELECT 1 FROM follows WHERE follower_id = ? AND followee_id = ?").get(viewer.id, u.id) : false;
  const match = viewer && !isMe && !viewer.is_demo ? matchBetween(viewer.id, u.id) : null;

  return (
    <div className="wrap py-10 sm:py-14">
      <div className="flex flex-wrap items-start justify-between gap-6">
        <div>
          <h1 className="text-3xl font-black sm:text-4xl">{u.display_name}</h1>
          <p className="mt-1 font-mono text-sm text-ink-3">@{u.username}</p>
          {u.bio && <p className="mt-3 max-w-[60ch] text-ink-2">{u.bio}</p>}
          <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-sm text-ink-2">
            <li><span className="tnum font-bold text-ink">{counts.read}</span> read</li>
            <li><span className="tnum font-bold text-ink">{counts.reading}</span> reading</li>
            <li><span className="tnum font-bold text-ink">{counts.want}</span> want to read</li>
            <li><span className="tnum font-bold text-ink">{followers}</span> followers</li>
            <li><span className="tnum font-bold text-ink">{following}</span> following</li>
          </ul>
        </div>
        <div className="flex flex-col items-end gap-3">
          {isMe ? (
            <Link href="/settings" className="pill-ghost">Edit profile</Link>
          ) : viewer && !viewer.is_demo ? (
            <FollowButton id={u.id} following={iFollow} />
          ) : null}
          {match && match.basis !== "none" && (
            <p className="text-right">
              <span className="tnum text-3xl font-black text-accent">{match.percent}%</span>
              <span className="block text-sm text-ink-3">
                taste match, {match.basis === "ratings" ? `from ${match.shared} books you both rated` : "from the books in your libraries"}
              </span>
            </p>
          )}
        </div>
      </div>

      {reading.length > 0 && (
        <section className="mt-14">
          <h2 className="text-2xl font-black">Reading now</h2>
          <ul className="mt-6 space-y-8">
            {reading.map((b) => (
              <li key={b.id} className="grid grid-cols-[3.5rem_1fr] items-center gap-5">
                <Link aria-label={b.title} href={`/books/${b.id}`}><Cover book={b} size="sm" /></Link>
                <div className="min-w-0">
                  <Link href={`/books/${b.id}`} className="font-bold hover:underline">{b.title}</Link>
                  <MetroLine title={b.title} total={b.pages || Math.max(b.progress, 1)} value={b.progress} stops={[{ page: 0, label: "" }, { page: b.pages || Math.max(b.progress, 1), label: "" }]} className="h-10" />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {goal.goal && (
        <section className="mt-14">
          <div className="flex items-baseline justify-between">
            <h2 className="text-2xl font-black">{year} goal</h2>
            <Link href={`/u/${u.username}/year/${year}`} className="font-bold underline decoration-accent decoration-2">Year in review</Link>
          </div>
          <GoalLine year={year} goal={goal.goal} done={goal.done} readOnly />
        </section>
      )}

      {read.length > 0 && (
        <section className="mt-14">
          <h2 className="text-2xl font-black">Recently finished</h2>
          <div className="mt-6"><BookRow books={read} label="Recently finished" /></div>
        </section>
      )}

      {shelves.length > 0 && (
        <section className="mt-14">
          <h2 className="text-2xl font-black">Shelves</h2>
          <ul className="mt-4 flex flex-wrap gap-2">
            {shelves.map((s) => (
              <li key={s.id} className="chip">{s.name} <span className="tnum font-mono text-xs">{s.n}</span></li>
            ))}
          </ul>
        </section>
      )}

      {isMe && (
        <p className="mt-14 text-sm text-ink-3">
          {u.is_private ? "Your profile is private: only you can see this page." : "This is your public profile."}{" "}
          <Link href="/settings" className="font-semibold underline">Change in settings</Link>.
        </p>
      )}
    </div>
  );
}
