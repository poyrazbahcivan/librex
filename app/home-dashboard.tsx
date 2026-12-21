import Link from "next/link";
import type { SessionUser } from "@/lib/server/auth";
import { goalFor, library } from "@/lib/server/queries";
import { picksFor } from "@/lib/server/recommend";
import { BookRow } from "@/components/book-card";
import { Cover } from "@/components/cover";
import { ProgressLine } from "@/components/progress-line";
import { GoalLine } from "@/components/goal-line";

export async function HomeDashboard({ user }: { user: SessionUser }) {
  const reading = library(user.id, "reading");
  const want = library(user.id, "want").slice(0, 12);
  const year = new Date().getFullYear();
  const goal = goalFor(user.id, year);
  const picks = picksFor(user.id, 12);

  return (
    <div className="wrap py-10 sm:py-14">
      <h1 className="text-3xl font-black sm:text-4xl">Reading now</h1>
      {reading.length ? (
        <ul className="mt-8 divide-y-2 divide-rule border-y-2 border-rule">
          {reading.map((b) => (
            <li key={b.id} className="grid gap-5 py-6 sm:grid-cols-[auto_1fr] sm:gap-8">
              <Link aria-label={b.title} href={`/books/${b.id}`} className="flex items-center gap-4 sm:block">
                <Cover book={b} size="sm" />
                <span className="sm:hidden">
                  <span className="block font-extrabold leading-tight">{b.title}</span>
                  <span className="block text-sm text-ink-3">{b.authors}</span>
                </span>
              </Link>
              <div className="min-w-0">
                <Link href={`/books/${b.id}`} className="hidden font-extrabold hover:underline sm:block">{b.title}</Link>
                <span className="hidden text-sm text-ink-3 sm:block">{b.authors}</span>
                <ProgressLine workId={b.id} title={b.title} total={b.pages ?? 0} value={b.progress} />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="mt-6 max-w-xl text-ink-2">
          <p>Nothing on the line yet. Find a book and press Start reading, or bring your whole library over.</p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link href="/discover" className="pill-primary">Find a book</Link>
            <Link href="/import" className="pill-ghost">Import from Goodreads</Link>
          </div>
        </div>
      )}

      <section className="mt-16">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="text-2xl font-black">{year} goal</h2>
          <Link href="/stats" className="font-bold underline decoration-accent decoration-2">Your stats</Link>
        </div>
        <GoalLine year={year} goal={goal.goal} done={goal.done} />
      </section>

      {picks.length > 0 && (
        <section className="mt-16">
          <h2 className="text-2xl font-black">Picked for you</h2>
          <p className="mt-1 text-ink-3">Ranked by how close each book sits to the ones you rated highly.</p>
          <div className="mt-6">
            <BookRow books={picks.map((p) => p.book)} label="Picked for you" />
          </div>
        </section>
      )}

      {want.length > 0 && (
        <section className="mt-16">
          <div className="flex items-baseline justify-between">
            <h2 className="text-2xl font-black">Up next</h2>
            <Link href="/library?status=want" className="font-bold underline decoration-accent decoration-2">All {want.length >= 12 ? "" : want.length} want to read</Link>
          </div>
          <div className="mt-6">
            <BookRow books={want} label="Up next" />
          </div>
        </section>
      )}
    </div>
  );
}
