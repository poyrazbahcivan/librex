import Link from "next/link";
import type { Metadata } from "next";
import { browse, genreCounts, type BrowseFilter } from "@/lib/server/queries";
import { GENRES } from "@/lib/genres";
import { MOODS, PACES } from "@/lib/moods";
import { BookGrid } from "@/components/book-card";

export const metadata: Metadata = { title: "Discover" };
type SP = { searchParams: Promise<Record<string, string | undefined>> };

const LENGTHS = [
  ["short", "Under 250 pages"],
  ["medium", "250 to 450"],
  ["long", "Over 450"],
] as const;
const SORTS = [
  ["popular", "Most read"],
  ["rated", "Highest rated"],
  ["new", "Newest"],
  ["old", "Oldest"],
] as const;

export default async function Discover({ searchParams }: SP) {
  const sp = await searchParams;
  const f: BrowseFilter = {
    genre: GENRES.some((g) => g.slug === sp.genre) ? sp.genre : undefined,
    mood: (MOODS as readonly string[]).includes(sp.mood ?? "") ? sp.mood : undefined,
    pace: (PACES as readonly string[]).includes(sp.pace ?? "") ? sp.pace : undefined,
    length: (["short", "medium", "long"] as const).find((l) => l === sp.length),
    sort: (["popular", "rated", "new", "old"] as const).find((s) => s === sp.sort) ?? "popular",
    page: Math.max(1, Number(sp.page) || 1),
  };
  const { results, total } = browse(f);
  const counts = genreCounts();
  const href = (patch: Partial<Record<keyof BrowseFilter, string | undefined>>) => {
    const next = { genre: f.genre, mood: f.mood, pace: f.pace, length: f.length, sort: f.sort === "popular" ? undefined : f.sort, ...patch, page: patch.page };
    const qs = new URLSearchParams(Object.entries(next).filter(([, v]) => v) as [string, string][]).toString();
    return `/discover${qs ? `?${qs}` : ""}`;
  };
  const chip = (key: keyof BrowseFilter, value: string, label: string) => {
    const on = f[key] === value;
    return (
      <li key={value}>
        <Link href={href({ [key]: on ? undefined : value })} aria-current={on ? "page" : undefined} className="chip hover:border-line hover:text-ink">
          {label}
        </Link>
      </li>
    );
  };
  const voteFilter = f.mood || f.pace;

  return (
    <div className="wrap py-10 sm:py-14">
      <h1 className="text-3xl font-black sm:text-4xl">Discover</h1>
      <div className="mt-8 space-y-5">
        <div>
          <h2 className="label">Genre</h2>
          <ul className="flex flex-wrap gap-2">{GENRES.filter((g) => (counts.get(g.slug) ?? 0) > 0).map((g) => chip("genre", g.slug, g.name))}</ul>
        </div>
        <div>
          <h2 className="label">Mood, from reader votes</h2>
          <ul className="flex flex-wrap gap-2">{MOODS.map((m) => chip("mood", m, m))}</ul>
        </div>
        <div className="flex flex-wrap gap-x-10 gap-y-5">
          <div>
            <h2 className="label">Pace</h2>
            <ul className="flex flex-wrap gap-2">{PACES.map((p) => chip("pace", p, p))}</ul>
          </div>
          <div>
            <h2 className="label">Length</h2>
            <ul className="flex flex-wrap gap-2">{LENGTHS.map(([v, l]) => chip("length", v, l))}</ul>
          </div>
          <div>
            <h2 className="label">Sort</h2>
            <ul className="flex flex-wrap gap-2">
              {SORTS.map(([v, l]) => (
                <li key={v}>
                  <Link href={href({ sort: v })} aria-current={f.sort === v ? "page" : undefined} className="chip hover:border-line hover:text-ink">{l}</Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <p className="mt-10 text-sm text-ink-3" role="status">{total.toLocaleString("en-US")} book{total === 1 ? "" : "s"}</p>
      {results.length ? (
        <div className="mt-5"><BookGrid books={results} priorityCount={6} /></div>
      ) : (
        <div className="mt-5 max-w-prose text-ink-2">
          {voteFilter ? (
            <p>
              No book has enough reader votes for that yet. Moods and pace come from readers when they finish a book, so this fills in as people read.
              Meanwhile, <Link className="font-bold underline" href={`/search?mode=vibe&q=${encodeURIComponent([f.mood, f.pace && `${f.pace}-paced`].filter(Boolean).join(" ") + " book")}`}>describe it instead</Link>.
            </p>
          ) : (
            <p>Nothing matches every filter. Remove one to widen the search.</p>
          )}
        </div>
      )}
      <nav aria-label="Pages" className="mt-10 flex justify-center gap-3">
        {f.page! > 1 && <Link href={href({ page: String(f.page! - 1) })} className="pill-ghost">Previous</Link>}
        {total > f.page! * 30 && <Link href={href({ page: String(f.page! + 1) })} className="pill-ghost">Next</Link>}
      </nav>
    </div>
  );
}
