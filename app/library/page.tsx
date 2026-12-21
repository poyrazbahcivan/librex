import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { currentUser } from "@/lib/server/auth";
import { library, shelvesOf, statusCounts } from "@/lib/server/queries";
import { BookGrid } from "@/components/book-card";
import { StarsDisplay } from "@/components/book/stars";
import { ShelfForm, ShelfDelete } from "@/components/shelf-form";
import { STATUS_LABEL, type Status } from "@/lib/types";

export const metadata: Metadata = { title: "Your library" };
type SP = { searchParams: Promise<{ status?: string; shelf?: string; welcome?: string }> };

export default async function Library({ searchParams }: SP) {
  const user = await currentUser();
  if (!user) redirect("/login?next=/library");
  const sp = await searchParams;
  const status = (["want", "reading", "read", "dnf"] as Status[]).find((s) => s === sp.status);
  const shelves = shelvesOf(user.id);
  const shelf = shelves.find((s) => s.slug === sp.shelf);
  const rows = library(user.id, status, shelf?.id);
  const counts = statusCounts(user.id);
  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  const notes = Object.fromEntries(
    rows.map((r) => [
      r.id,
      r.status === "reading" ? (
        <span className="tnum font-mono text-xs">p. {r.progress}{r.pages ? ` / ${r.pages}` : ""}</span>
      ) : r.rating ? (
        <StarsDisplay value={r.rating} />
      ) : r.status === "dnf" ? (
        <span className="text-xs text-ink-3">Stopped at p. {r.progress}</span>
      ) : null,
    ])
  );

  return (
    <div className="wrap py-10 sm:py-14">
      {sp.welcome && (
        <p role="status" className="mb-8 rounded-2xl bg-accent-soft px-5 py-4 font-semibold text-ink">
          Welcome to Librex. Start by <Link className="underline" href="/import">importing your Goodreads library</Link> or <Link className="underline" href="/discover">finding a book</Link>.
        </p>
      )}
      <h1 className="text-3xl font-black sm:text-4xl">{shelf ? shelf.name : status ? STATUS_LABEL[status] : "Your library"}</h1>
      <Link href="/library/passages" className="mt-3 inline-block font-bold underline">Saved passages</Link>
      <div className="mt-8 grid gap-10 lg:grid-cols-[14rem_1fr]">
        <nav aria-label="Library sections" className="space-y-6">
          <ul className="flex flex-wrap gap-2 lg:flex-col lg:gap-1">
            <li><Link href="/library" aria-current={!status && !shelf ? "page" : undefined} className="chip w-full justify-between lg:border-transparent">All <span className="tnum font-mono text-xs">{total}</span></Link></li>
            {(["reading", "want", "read", "dnf"] as Status[]).map((s) => (
              <li key={s}>
                <Link href={`/library?status=${s}`} aria-current={status === s ? "page" : undefined} className="chip w-full justify-between lg:border-transparent">
                  {STATUS_LABEL[s]} <span className="tnum font-mono text-xs">{counts[s]}</span>
                </Link>
              </li>
            ))}
          </ul>
          <div>
            <h2 className="label">Shelves</h2>
            <ul className="flex flex-wrap gap-2 lg:flex-col lg:gap-1">
              {shelves.map((s) => (
                <li key={s.id}>
                  <Link href={`/library?shelf=${s.slug}`} aria-current={shelf?.id === s.id ? "page" : undefined} className="chip w-full justify-between lg:border-transparent">
                    {s.name} <span className="tnum font-mono text-xs">{s.n}</span>
                  </Link>
                </li>
              ))}
            </ul>
            <ShelfForm />
          </div>
        </nav>
        <div className="min-w-0">
          {rows.length ? (
            <BookGrid books={rows} notes={notes} priorityCount={6} />
          ) : (
            <p className="max-w-prose text-ink-2">
              {total === 0 ? (
                <>Your library is empty. <Link href="/discover" className="font-bold underline">Find a book</Link>, <Link href="/scan" className="font-bold underline">scan one</Link> or <Link href="/import" className="font-bold underline">import from Goodreads</Link>.</>
              ) : (
                "Nothing here yet."
              )}
            </p>
          )}
          {shelf && <div className="mt-10"><ShelfDelete id={shelf.id} name={shelf.name} /></div>}
        </div>
      </div>
    </div>
  );
}
