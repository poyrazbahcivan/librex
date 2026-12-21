import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { db } from "@/lib/server/db";
import { currentUser } from "@/lib/server/auth";
import { CARD_COLS } from "@/lib/server/queries";
import { Cover } from "@/components/cover";
import { DecideButtons, MessageForm, OfferState, RequestForm } from "@/components/community-forms";
import type { BookCard } from "@/lib/types";

export const metadata: Metadata = { title: "Swap", robots: { index: false } };

type Offer = BookCard & { offer_id: number; user_id: number; condition: string; format: string; region: string; note: string; state: string; display_name: string; username: string; owner_demo: number };

export default async function SwapOffer({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const user = await currentUser();
  const o = db
    .prepare(
      `SELECT ${CARD_COLS}, o.id AS offer_id, o.user_id, o.condition, o.format, o.region, o.note, o.state, u.display_name, u.username, u.is_demo AS owner_demo
       FROM swap_offers o JOIN works w ON w.id = o.work_id JOIN users u ON u.id = o.user_id WHERE o.id = ?`
    )
    .get(id) as Offer | undefined;
  if (!o || (o.owner_demo && user?.id !== o.user_id)) notFound();
  const owner = user?.id === o.user_id;
  // Owners see every request; a requester sees only their own thread.
  const requests = user
    ? (db
        .prepare(
          `SELECT r.id, r.state, r.requester_id, u.display_name FROM swap_requests r JOIN users u ON u.id = r.requester_id
           WHERE r.offer_id = ? AND (? = 1 OR r.requester_id = ?) ORDER BY r.created_at`
        )
        .all(id, owner ? 1 : 0, user.id) as { id: number; state: string; requester_id: number; display_name: string }[])
    : [];
  const messages = (rid: number) =>
    db.prepare("SELECT m.body, m.created_at, m.user_id, u.display_name FROM swap_messages m JOIN users u ON u.id = m.user_id WHERE m.request_id = ? ORDER BY m.created_at").all(rid) as {
      body: string; created_at: number; user_id: number; display_name: string;
    }[];
  const myRequest = requests.find((r) => r.requester_id === user?.id);

  return (
    <div className="wrap max-w-3xl py-10 sm:py-14">
      <Link href="/swap" className="font-bold text-ink-3 hover:text-ink">Swap shelf</Link>
      <div className="mt-6 grid grid-cols-[auto_1fr] gap-6">
        <Link href={`/books/${o.id}`}><Cover book={o} size="md" /></Link>
        <div>
          <h1 className="text-3xl font-black leading-tight">{o.title}</h1>
          <p className="text-ink-3">{o.authors}</p>
          <dl className="mt-4 grid grid-cols-[7rem_1fr] gap-y-1 text-sm">
            <dt className="text-ink-3">Copy</dt><dd className="font-semibold">{o.format}, {o.condition}</dd>
            <dt className="text-ink-3">Where</dt><dd className="font-semibold">{o.region}</dd>
            <dt className="text-ink-3">From</dt><dd className="font-semibold">{o.display_name}</dd>
            <dt className="text-ink-3">Status</dt><dd className="font-semibold">{o.state === "open" ? "available" : o.state === "promised" ? "promised to someone" : "swapped"}</dd>
          </dl>
          {o.note && <p className="mt-3 text-ink-2">{o.note}</p>}
          {owner && <div className="mt-5"><OfferState offerId={o.offer_id} state={o.state} /></div>}
        </div>
      </div>

      {!user && <p className="mt-10 text-ink-2"><Link href={`/login?next=/swap/${id}`} className="font-bold underline">Sign in</Link> to request this copy.</p>}
      {user && !owner && !myRequest && o.state === "open" && <div className="mt-10"><RequestForm offerId={o.offer_id} /></div>}

      {requests.length > 0 && (
        <section className="mt-12 space-y-8">
          <h2 className="text-2xl font-black">{owner ? "Requests" : "Your request"}</h2>
          {requests.map((r) => (
            <div key={r.id} className="rounded-3xl border-2 border-line bg-surface p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="font-bold">{owner ? r.display_name : "You"} <span className="font-normal text-ink-3">· {r.state}</span></p>
                {r.state === "pending" && <DecideButtons requestId={r.id} owner={owner} />}
              </div>
              <ol className="mt-4 space-y-3">
                {messages(r.id).map((m, i) => (
                  <li key={i} className={`max-w-[85%] rounded-2xl px-4 py-2.5 ${m.user_id === user?.id ? "ml-auto bg-accent-soft" : "bg-surface-2"}`}>
                    <p className="text-xs font-bold text-ink-3">{m.user_id === user?.id ? "You" : m.display_name}</p>
                    <p className="whitespace-pre-line text-ink">{m.body}</p>
                  </li>
                ))}
              </ol>
              {r.state !== "declined" && r.state !== "withdrawn" && <div className="mt-4"><MessageForm requestId={r.id} /></div>}
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
