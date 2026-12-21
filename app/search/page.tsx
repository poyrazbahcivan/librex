import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { Barcode } from "lucide-react";
import { bookByIsbn, searchBooks } from "@/lib/server/queries";
import { searchOpenLibrary, importByIsbn } from "@/lib/server/openlibrary";
import { vibeSearch } from "@/lib/server/recommend";
import { BookGrid } from "@/components/book-card";
import { Cover } from "@/components/cover";
import { redirect } from "next/navigation";

export const metadata: Metadata = { title: "Search" };
type SP = { searchParams: Promise<{ q?: string; mode?: string; page?: string }> };

export default async function SearchPage({ searchParams }: SP) {
  const sp = await searchParams;
  const q = String(sp.q ?? "").trim().slice(0, 200);
  const vibe = sp.mode === "vibe";
  const page = Math.min(10000, Math.max(1, Math.floor(Number(sp.page) || 1)));

  // A bare ISBN jumps straight to the book.
  const isbn = q.replace(/[-\s]/g, "");
  if (/^(97[89])?\d{9}[\dX]$/i.test(isbn)) {
    const id = bookByIsbn(isbn) ?? (await importByIsbn(isbn));
    if (id) redirect(`/books/${id}`);
  }

  let results: Awaited<ReturnType<typeof searchBooks>>["results"] = [];
  let total = 0;
  let ms = 0;
  let vibeError = false;
  if (q && vibe) {
    try {
      const r = await vibeSearch(q, 24);
      results = r.results;
      total = r.results.length;
      ms = r.ms;
    } catch {
      vibeError = true;
    }
  } else if (q) {
    const r = searchBooks(q, 24, (page - 1) * 24);
    results = r.results;
    total = r.total;
    ms = r.ms;
  }
  const askRemote = !!q && !vibe && page === 1 && total < 6;

  return (
    <div className="wrap py-10 sm:py-14">
      <h1 className="text-3xl font-black sm:text-4xl">{vibe ? "Describe a book" : "Search"}</h1>
      <form className="mt-6 flex max-w-2xl gap-2" role="search">
        {vibe && <input type="hidden" name="mode" value="vibe" />}
        <label htmlFor="q" className="sr-only">{vibe ? "Describe the book you want" : "Title, author, subject or ISBN"}</label>
        <input id="q" name="q" type="search" defaultValue={q} autoFocus={!q} placeholder={vibe ? "A slow, cozy mystery set somewhere cold" : "Title, author, subject or ISBN"} className="field" />
        <button className="pill-ink shrink-0">{vibe ? "Find" : "Search"}</button>
      </form>
      <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        <Link href={vibe ? `/search?q=${encodeURIComponent(q)}` : `/search?mode=vibe&q=${encodeURIComponent(q)}`} className="font-bold underline decoration-accent decoration-2">
          {vibe ? "Search by title and author instead" : "Describe what you want instead"}
        </Link>
        <Link href="/scan" className="inline-flex items-center gap-1.5 font-bold underline decoration-accent decoration-2">
          <Barcode aria-hidden className="size-4" /> Scan a barcode
        </Link>
      </p>

      {q && (
        <p className="mt-8 text-sm text-ink-3" role="status">
          {vibeError
            ? "The recommendation model is warming up. Try again in a few seconds."
            : vibe
              ? `${total} closest books, ranked by meaning in ${ms.toFixed(0)} ms.`
              : `${total.toLocaleString("en-US")} match${total === 1 ? "" : "es"} in ${ms.toFixed(1)} ms.`}
        </p>
      )}
      {results.length > 0 && (
        <div className="mt-6">
          <BookGrid books={results} priorityCount={6} />
        </div>
      )}
      {!vibe && total > page * 24 && (
        <div className="mt-10 flex justify-center">
          <Link href={`/search?q=${encodeURIComponent(q)}&page=${page + 1}`} className="pill-ghost">Next page</Link>
        </div>
      )}
      {askRemote ? (
        // Streams in after the local results, so a slow Open Library never holds up the page.
        <Suspense fallback={<p className="mt-14 text-sm text-ink-3" role="status">Checking Open Library…</p>}>
          <MoreFromOpenLibrary q={q} known={results.map((r) => r.id)} />
        </Suspense>
      ) : (
        q && results.length === 0 && !vibeError && <NothingMatched />
      )}
    </div>
  );
}

function NothingMatched() {
  return <p className="mt-8 max-w-prose text-ink-2">Nothing matched. Check the spelling, try the author&apos;s last name, or describe the book instead.</p>;
}

async function MoreFromOpenLibrary({ q, known }: { q: string; known: string[] }) {
  const seen = new Set(known);
  const extra = (await searchOpenLibrary(q, 8)).filter((d) => !seen.has(d.key.replace("/works/", "")));
  if (extra.length === 0) return known.length === 0 ? <NothingMatched /> : null;
  return (
    <section className="mt-14">
      <h2 className="text-xl font-black">More from Open Library</h2>
      <p className="mt-1 text-sm text-ink-3">Not in the Librex catalog yet. Opening one adds it.</p>
      <ul className="mt-5 divide-y-2 divide-rule border-y-2 border-rule">
        {extra.map((d) => {
          const id = d.key.replace("/works/", "");
          return (
            <li key={id}>
              <Link href={`/books/${id}`} className="flex items-center gap-4 py-3 hover:bg-surface">
                <Cover book={{ title: d.title, authors: (d.author_name ?? []).join(", "), cover_id: d.cover_i ?? null }} size="sm" />
                <span>
                  <span className="block font-bold">{d.title}</span>
                  <span className="block text-sm text-ink-3">{(d.author_name ?? []).join(", ")}{d.first_publish_year ? ` · ${d.first_publish_year}` : ""}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
