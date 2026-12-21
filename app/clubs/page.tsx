import Link from "next/link";
import type { Metadata } from "next";
import { db } from "@/lib/server/db";
import { currentUser } from "@/lib/server/auth";
import { Cover } from "@/components/cover";
import { getCards } from "@/lib/server/queries";

export const metadata: Metadata = { title: "Clubs" };

type C = { id: number; slug: string; name: string; description: string; work_id: string | null; members: number; mine: number };

export default async function Clubs() {
  const user = await currentUser();
  const clubs = db
    .prepare(
      `SELECT c.id, c.slug, c.name, c.description, c.work_id,
         (SELECT count(*) FROM club_members m WHERE m.club_id = c.id) AS members,
         EXISTS (SELECT 1 FROM club_members m WHERE m.club_id = c.id AND m.user_id = ?) AS mine
       FROM clubs c JOIN users u ON u.id = c.owner_id
       WHERE (c.is_private = 0 AND u.is_demo = 0) OR EXISTS (SELECT 1 FROM club_members m WHERE m.club_id = c.id AND m.user_id = ?)
       ORDER BY mine DESC, members DESC, c.created_at DESC LIMIT 60`
    )
    .all(user?.id ?? -1, user?.id ?? -1) as C[];
  const books = new Map(getCards(clubs.map((c) => c.work_id).filter(Boolean) as string[]).map((b) => [b.id, b]));

  return (
    <div className="wrap py-10 sm:py-14">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-3xl font-black sm:text-4xl">Clubs</h1>
        {user && <Link href="/clubs/new" className="pill-primary">Start a club</Link>}
      </div>
      <p className="mt-3 max-w-[60ch] text-ink-2">
        A club reads one book on a schedule. Every member is a dot on the same line, and discussion opens checkpoint by checkpoint.
      </p>
      {clubs.length === 0 ? (
        <p className="mt-10 text-ink-3">No clubs yet. {user ? "Start the first one." : <><Link className="font-bold underline" href="/login?next=/clubs/new">Sign in</Link> to start one.</>}</p>
      ) : (
        <ul className="mt-10 grid gap-x-10 gap-y-8 md:grid-cols-2">
          {clubs.map((c) => {
            const b = c.work_id ? books.get(c.work_id) : undefined;
            return (
              <li key={c.id}>
                <Link href={`/clubs/${c.slug}`} className="group grid grid-cols-[auto_1fr] gap-5">
                  {b ? <Cover book={b} size="sm" /> : <span className="h-[84px] w-14 rounded-md bg-surface-2" />}
                  <span>
                    <span className="block text-lg font-extrabold group-hover:underline">{c.name}</span>
                    <span className="block text-sm text-ink-3">{c.members} member{c.members === 1 ? "" : "s"}{b ? ` · reading ${b.title}` : ""}{c.mine ? " · you are in" : ""}</span>
                    {c.description && <span className="mt-1 line-clamp-2 block text-sm text-ink-2">{c.description}</span>}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
