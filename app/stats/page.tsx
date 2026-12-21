import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { currentUser } from "@/lib/server/auth";
import { activeYears, readingStats } from "@/lib/server/stats";
import { Bars, Columns } from "@/components/charts";

export const metadata: Metadata = { title: "Reading stats" };

export default async function Stats({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  const user = await currentUser();
  if (!user) redirect("/login?next=/stats");
  const years = activeYears(user.id);
  const sp = await searchParams;
  const year = sp.year === "all" ? null : Number(sp.year) || new Date().getFullYear();
  const s = readingStats(user.id, year);

  return (
    <div className="wrap py-10 sm:py-14">
      <h1 className="text-3xl font-black sm:text-4xl">Reading stats</h1>
      <nav aria-label="Year" className="mt-6">
        <ul className="flex flex-wrap gap-2">
          {[...new Set([new Date().getFullYear(), ...years])].sort((a, b) => b - a).map((y) => (
            <li key={y}><Link href={`/stats?year=${y}`} aria-current={year === y ? "page" : undefined} className="chip hover:border-line">{y}</Link></li>
          ))}
          <li><Link href="/stats?year=all" aria-current={year === null ? "page" : undefined} className="chip hover:border-line">All time</Link></li>
        </ul>
      </nav>

      {s.books === 0 ? (
        <p className="mt-10 max-w-prose text-ink-2">No finished books {year ? `in ${year}` : "yet"}. Stats appear as soon as you mark a book as read.</p>
      ) : (
        <>
          <p className="mt-10 max-w-[48ch] text-2xl font-bold leading-snug">
            <span className="tnum font-black">{s.books}</span> book{s.books === 1 ? "" : "s"} and{" "}
            <span className="tnum font-black">{s.pages.toLocaleString("en-US")}</span> pages
            {s.avgRating ? <>, rated <span className="tnum font-black">{s.avgRating.toFixed(2)}</span> on average</> : null}
            {s.avgDays ? <>, about <span className="tnum font-black">{Math.round(s.avgDays)}</span> days per book</> : null}.
          </p>
          {year && (
            <section className="mt-14">
              <h2 className="text-xl font-black">Books finished per month</h2>
              <div className="mt-6 pl-8">
                <Columns title={`Books finished per month in ${year}`} unit="books" data={s.perMonth.map((m) => ({ label: m.label, value: m.value, hint: `${m.pages.toLocaleString("en-US")} pages` }))} />
              </div>
            </section>
          )}
          <div className="mt-14 grid gap-14 md:grid-cols-2">
            {s.genres.length > 0 && (
              <section>
                <h2 className="text-xl font-black">Genres</h2>
                <div className="mt-5"><Bars title="Finished books by genre" unit="books" data={s.genres} /></div>
              </section>
            )}
            <section>
              <h2 className="text-xl font-black">Ratings</h2>
              <div className="mt-5"><Bars title="Ratings given" unit="books" data={s.ratingDist} /></div>
            </section>
            {s.moods.length > 0 && (
              <section>
                <h2 className="text-xl font-black">Moods you tagged</h2>
                <div className="mt-5"><Bars title="Moods you tagged" unit="books" data={s.moods} /></div>
              </section>
            )}
            {s.paces.length > 0 && (
              <section>
                <h2 className="text-xl font-black">Reading pace</h2>
                <div className="mt-5"><Bars title="Pace you tagged" unit="books" data={s.paces} /></div>
              </section>
            )}
            {s.authors.length > 0 && (
              <section>
                <h2 className="text-xl font-black">Authors you came back to</h2>
                <div className="mt-5"><Bars title="Most read authors" unit="books" data={s.authors.map((a) => ({ label: a.name, value: a.n }))} /></div>
              </section>
            )}
          </div>
          {s.dnf > 0 && <p className="mt-12 text-ink-2">You also put down {s.dnf} book{s.dnf === 1 ? "" : "s"}. That counts as knowing what you like.</p>}
          {year && (
            <p className="mt-10">
              <Link href={`/u/${user.username}/year/${year}`} className="pill-primary">Open your {year} in review</Link>
            </p>
          )}
        </>
      )}
    </div>
  );
}
