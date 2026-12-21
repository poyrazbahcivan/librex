import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { currentUser } from "@/lib/server/auth";
import { userByName } from "@/lib/server/queries";
import { readingStats } from "@/lib/server/stats";
import { getCards } from "@/lib/server/queries";
import { Cover } from "@/components/cover";
import { Columns } from "@/components/charts";

type P = { params: Promise<{ username: string; year: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { username, year } = await params;
  const u = userByName(username);
  if (!u || u.is_private || u.is_demo) return { title: "Year in review" };
  return {
    title: `${u.display_name}'s ${year} in books`,
    openGraph: { images: [`/og/year/${u.username}/${year}`] },
    robots: u.is_private || u.is_demo ? { index: false } : undefined,
  };
}

export default async function YearInReview({ params }: P) {
  const { username, year: y } = await params;
  const year = Number(y);
  const u = userByName(username);
  const viewer = await currentUser();
  if (!u || !Number.isInteger(year) || year < 1900 || year > 2100) notFound();
  if ((u.is_private || u.is_demo) && viewer?.id !== u.id) notFound();
  const s = readingStats(u.id, year, viewer?.id !== u.id);
  const covers = getCards(s.finished.map((b) => b.work_id));
  const highlight = (label: string, b: { work_id: string; title: string } | null, detail: string) =>
    b && (
      <div>
        <p className="text-sm font-bold text-ink-3">{label}</p>
        <Link href={`/books/${b.work_id}`} className="mt-1 block text-xl font-black leading-tight hover:underline">{b.title}</Link>
        <p className="tnum mt-0.5 font-mono text-sm text-ink-2">{detail}</p>
      </div>
    );

  return (
    <div className="wrap py-10 sm:py-14">
      <p className="font-bold text-ink-3">{u.display_name}</p>
      <h1 className="mt-1 text-5xl font-black sm:text-7xl">{year} in books</h1>
      {s.books === 0 ? (
        <p className="mt-8 text-ink-2">No finished books in {year}.</p>
      ) : (
        <>
          <p className="mt-6 max-w-[40ch] text-2xl font-bold leading-snug">
            <span className="tnum font-black text-accent">{s.books}</span> book{s.books === 1 ? "" : "s"},{" "}
            <span className="tnum font-black text-accent">{s.pages.toLocaleString("en-US")}</span> pages
            {s.genres[0] ? <>, mostly {s.genres[0].label.toLowerCase()}</> : null}.
          </p>
          <ul className="mt-10 grid grid-cols-4 gap-2 sm:grid-cols-8 lg:grid-cols-10" aria-label={`Books finished in ${year}`}>
            {covers.map((b) => (
              <li key={b.id}><Link href={`/books/${b.id}`} title={b.title}><Cover book={b} size="fill" /></Link></li>
            ))}
          </ul>
          <div className="mt-14 grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
            {highlight("Highest rated", s.topRated, s.topRated ? `${s.topRated.rating} stars` : "")}
            {highlight("Longest", s.longest, s.longest ? `${s.longest.pages} pages` : "")}
            {highlight("Shortest", s.shortest, s.shortest ? `${s.shortest.pages} pages` : "")}
            {highlight("Oldest", s.oldest, s.oldest ? `first published ${s.oldest.first_year}` : "")}
          </div>
          <section className="mt-14">
            <h2 className="text-xl font-black">Month by month</h2>
            <div className="mt-6 pl-8">
              <Columns title={`Books finished per month in ${year}`} unit="books" data={s.perMonth.map((m) => ({ label: m.label, value: m.value, hint: `${m.pages.toLocaleString("en-US")} pages` }))} />
            </div>
          </section>
          <div className="mt-12 flex flex-wrap gap-3">
            <a href={`/og/year/${u.username}/${year}`} className="pill-primary" download={`librex-${year}.png`}>Download share image</a>
            {viewer?.id === u.id && <Link href="/stats" className="pill-ghost">All stats</Link>}
          </div>
        </>
      )}
    </div>
  );
}
