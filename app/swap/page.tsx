import Link from "next/link";
import type { Metadata } from "next";
import { db } from "@/lib/server/db";
import { currentUser } from "@/lib/server/auth";
import { CARD_COLS } from "@/lib/server/queries";
import { Cover } from "@/components/cover";
import { OfferForm } from "@/components/community-forms";
import type { BookCard } from "@/lib/types";

export const metadata: Metadata = { title: "Swap shelf" };

type Offer = BookCard & { offer_id: number; condition: string; format: string; region: string; note: string; display_name: string; created_at: number; state: string };

export default async function Swap({ searchParams }: { searchParams: Promise<{ book?: string; q?: string }> }) {
  const sp = await searchParams;
  const user = await currentUser();
  const where = ["o.state = 'open'", "u.is_demo = 0"];
  const args: unknown[] = [];
  if (sp.book && /^OL\d+W$/.test(sp.book)) {
    where.push("o.work_id = ?");
    args.push(sp.book);
  }
  if (sp.q) {
    where.push("(o.region LIKE ? ESCAPE '\\' OR w.title LIKE ? ESCAPE '\\')");
    const like = `%${sp.q.replace(/[%_\\]/g, (m) => `\\${m}`).slice(0, 60)}%`;
    args.push(like, like);
  }
  const offers = db
    .prepare(
      `SELECT ${CARD_COLS}, o.id AS offer_id, o.condition, o.format, o.region, o.note, o.state, o.created_at, u.display_name
       FROM swap_offers o JOIN works w ON w.id = o.work_id JOIN users u ON u.id = o.user_id
       WHERE ${where.join(" AND ")} ORDER BY o.created_at DESC LIMIT 120`
    )
    .all(...args) as Offer[];
  const mine = user
    ? (db
        .prepare(
          `SELECT ${CARD_COLS}, o.id AS offer_id, o.condition, o.format, o.region, o.note, o.state, o.created_at, '' AS display_name,
             (SELECT count(*) FROM swap_requests r WHERE r.offer_id = o.id AND r.state = 'pending') AS pending
           FROM swap_offers o JOIN works w ON w.id = o.work_id WHERE o.user_id = ? ORDER BY o.created_at DESC`
        )
        .all(user.id) as (Offer & { pending: number })[])
    : [];
  const requests = user
    ? (db
        .prepare(
          `SELECT w.title, o.id AS offer_id, r.state FROM swap_requests r JOIN swap_offers o ON o.id = r.offer_id JOIN works w ON w.id = o.work_id
           WHERE r.requester_id = ? ORDER BY r.created_at DESC`
        )
        .all(user.id) as { title: string; offer_id: number; state: string }[])
    : [];

  return (
    <div className="wrap py-10 sm:py-14">
      <h1 className="text-3xl font-black sm:text-4xl">Swap shelf</h1>
      <p className="mt-3 max-w-[62ch] text-ink-2">
        Finished a book you will not reread? Put your copy here. Another reader requests it, you agree on a meetup or shipping in messages, and it moves on. No money, no credits.
      </p>

      <div className="mt-10 grid gap-14 lg:grid-cols-[1fr_24rem]">
        <section aria-labelledby="open-h" className="min-w-0">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 id="open-h" className="text-2xl font-black">Available now</h2>
            <form className="flex gap-2" role="search">
              <label htmlFor="swap-q" className="sr-only">Filter by title or place</label>
              <input id="swap-q" name="q" defaultValue={sp.q ?? ""} placeholder="Title or place" className="field min-h-10 w-52" />
              <button className="pill-ghost min-h-10">Filter</button>
            </form>
          </div>
          {offers.length === 0 ? (
            <p className="mt-6 text-ink-3">{sp.book || sp.q ? "No copies match." : "The shelf is empty right now. Be the first to put a book on it."}</p>
          ) : (
            <ul className="mt-6 divide-y-2 divide-rule border-y-2 border-rule">
              {offers.map((o) => (
                <li key={o.offer_id}>
                  <Link href={`/swap/${o.offer_id}`} className="grid grid-cols-[auto_1fr] gap-5 py-4 hover:bg-surface">
                    <Cover book={o} size="sm" />
                    <span>
                      <span className="block font-extrabold">{o.title}</span>
                      <span className="block text-sm text-ink-3">{o.authors}</span>
                      <span className="mt-1 block text-sm text-ink-2">{o.format}, {o.condition} · {o.region} · from {o.display_name}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <aside className="space-y-12">
          {user ? (
            <section className="rounded-3xl border-2 border-line bg-surface p-5 sm:p-6">
              <h2 className="text-xl font-black">Offer a copy</h2>
              <div className="mt-5"><OfferForm demo={!!user.is_demo} /></div>
            </section>
          ) : (
            <p className="text-ink-2"><Link href="/login?next=/swap" className="font-bold underline">Sign in</Link> to offer or request a book.</p>
          )}
          {mine.length > 0 && (
            <section>
              <h2 className="text-xl font-black">Your copies</h2>
              <ul className="mt-3 space-y-2">
                {mine.map((o) => (
                  <li key={o.offer_id}><Link href={`/swap/${o.offer_id}`} className="font-semibold underline">{o.title}</Link> <span className="text-sm text-ink-3">· {o.state}{o.pending ? ` · ${o.pending} request${o.pending === 1 ? "" : "s"}` : ""}</span></li>
                ))}
              </ul>
            </section>
          )}
          {requests.length > 0 && (
            <section>
              <h2 className="text-xl font-black">Your requests</h2>
              <ul className="mt-3 space-y-2">
                {requests.map((r) => (
                  <li key={r.offer_id}><Link href={`/swap/${r.offer_id}`} className="font-semibold underline">{r.title}</Link> <span className="text-sm text-ink-3">· {r.state}</span></li>
                ))}
              </ul>
            </section>
          )}
          <section className="text-sm text-ink-2">
            <h2 className="font-bold text-ink">Swapping safely</h2>
            <p className="mt-1">Meet in a public place or use a tracked shipping service. Share an address only in messages, and only once you have accepted a request.</p>
          </section>
        </aside>
      </div>
    </div>
  );
}
