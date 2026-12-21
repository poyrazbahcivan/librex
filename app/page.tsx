import Link from "next/link";
import { ArrowRight, Barcode, Download, FileUp, Sparkles } from "lucide-react";
import { currentUser } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import { CARD_COLS, catalogStats } from "@/lib/server/queries";
import { HeroLine } from "@/components/hero-line";
import { BookRow } from "@/components/book-card";
import { Cover } from "@/components/cover";
import { MOODS } from "@/lib/moods";
import type { BookCard } from "@/lib/types";
import { HomeDashboard } from "./home-dashboard";

export const dynamic = "force-dynamic";

export default async function Home() {
  const user = await currentUser();
  if (user) return <HomeDashboard user={user} />;

  const hero =
    (db.prepare(`SELECT ${CARD_COLS} FROM works w WHERE w.id = 'OL893414W'`).get() as BookCard | undefined) ??
    (db.prepare(`SELECT ${CARD_COLS} FROM works w WHERE w.pages BETWEEN 300 AND 700 ORDER BY w.ol_readers DESC LIMIT 1`).get() as BookCard);
  const popular = db.prepare(`SELECT ${CARD_COLS} FROM works w ORDER BY w.ol_readers DESC LIMIT 12`).all() as BookCard[];
  const stats = catalogStats();
  if (!hero) return <section className="wrap py-16"><h1 className="text-4xl font-black">Your catalog is empty</h1><p className="mt-4">Seed the catalog or <Link href="/search" className="underline">find a book</Link> to get started.</p></section>;

  return (
    <>
      <section className="border-b-2 border-line bg-surface">
        <div className="wrap pb-14 pt-7 sm:pb-20 sm:pt-16">
          <h1 className="max-w-[17ch] text-[2.6rem] font-black leading-[1.02] sm:text-[4.2rem]">
            Track what you read. Talk about it without spoilers.
          </h1>
          <p className="mt-5 max-w-[52ch] text-lg text-ink-2">
            Drag the dot to your page. Discussions ahead stay locked until you catch up.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
            <form action="/search" role="search" aria-label="Find a book" className="flex w-full max-w-md gap-2">
              <label htmlFor="hero-q" className="sr-only">Search books</label>
              <input id="hero-q" name="q" type="search" required placeholder="Title, author or ISBN" className="field" />
              <button className="pill-ink shrink-0">Search</button>
            </form>
            <form action="/demo" method="post">
              <button className="pill-primary w-full sm:w-auto">
                Try the demo <ArrowRight aria-hidden className="size-4" strokeWidth={2.75} />
              </button>
            </form>
          </div>

          <div className="mt-6 grid gap-6 sm:mt-14 sm:grid-cols-[auto_1fr] sm:items-center sm:gap-10">
            <Link href={`/books/${hero.id}`} className="flex items-center gap-4 sm:block">
              <Cover book={hero} size="hero" priority />
              <span className="block sm:mt-3 sm:max-w-28">
                <span className="block font-extrabold leading-tight">{hero.title}</span>
                <span className="block text-sm text-ink-3">{hero.authors}</span>
              </span>
            </Link>
            <HeroLine title={hero.title} pages={hero.pages ?? 400} />
          </div>
        </div>
      </section>

      <section className="wrap py-20">
        <h2 className="max-w-[20ch] text-3xl font-black sm:text-4xl">Find the next one by how it should feel.</h2>
        <p className="mt-3 max-w-[56ch] text-ink-2">
          Readers tag moods and pace when they finish. Or describe what you want in plain words and a model running on our own server finds it.
        </p>
        <form action="/search" className="mt-7 flex max-w-xl gap-2">
          <input type="hidden" name="mode" value="vibe" />
          <label htmlFor="vibe" className="sr-only">Describe a book</label>
          <input id="vibe" name="q" required placeholder="A slow, cozy mystery set somewhere cold" className="field" />
          <button className="pill-ink shrink-0">
            <Sparkles aria-hidden className="size-4" /> Find
          </button>
        </form>
        <ul className="mt-6 flex flex-wrap gap-2" aria-label="Browse by mood">
          {MOODS.map((m) => (
            <li key={m}>
              <Link href={`/discover?mood=${m}`} className="chip hover:border-line hover:text-ink">{m}</Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="border-y-2 border-line bg-surface">
        <div className="wrap py-20">
          <h2 className="max-w-[22ch] text-3xl font-black sm:text-4xl">Start with the books you own.</h2>
          <ol className="relative mt-10 max-w-2xl">
            <span aria-hidden className="absolute bottom-6 left-[13px] top-3 w-[7px] rounded-full bg-line" />
            {[
              { Icon: FileUp, title: "Bring your Goodreads library", body: "Upload your Goodreads or StoryGraph export. Librex matches every book and shows you what it could not.", href: "/import", cta: "Import a library" },
              { Icon: Barcode, title: "Scan the book in your hand", body: "Scan the barcode on the back cover to find the book and choose a shelf.", href: "/scan", cta: "Open the scanner" },
              { Icon: Download, title: "Leave whenever you like", body: "Download your account as JSON or your library as CSV. You can also manage your books through the API.", href: "/developers", cta: "Read the API docs" },
            ].map(({ Icon, title, body, href, cta }) => (
              <li key={title} className="relative grid grid-cols-[34px_1fr] gap-5 pb-10 last:pb-0">
                <span aria-hidden className="relative z-10 mt-1 grid size-[34px] place-items-center rounded-full border-[5px] border-line bg-surface">
                  <Icon className="size-3.5 text-ink" strokeWidth={3} />
                </span>
                <div>
                  <h3 className="text-xl font-extrabold">{title}</h3>
                  <p className="mt-1.5 text-ink-2">{body}</p>
                  <Link href={href} className="mt-2 inline-block font-bold underline decoration-accent decoration-2">{cta}</Link>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="wrap py-20">
        <div className="flex items-end justify-between gap-4">
          <h2 className="text-3xl font-black sm:text-4xl">Most read on Open Library</h2>
          <Link href="/discover" className="pill-ghost hidden shrink-0 sm:inline-flex">Browse all</Link>
        </div>
        <div className="mt-8">
          <BookRow books={popular} label="Most read books" />
        </div>
      </section>

      <section className="wrap pb-8">
        <div className="rounded-3xl bg-ink px-6 py-12 text-ground sm:px-12 sm:py-16">
          <h2 className="max-w-[22ch] text-3xl font-black sm:text-4xl">How the catalog works.</h2>
          <p className="mt-4 max-w-[60ch] text-ground/85">
            {stats.books.toLocaleString("en-US")} books and {stats.isbns.toLocaleString("en-US")} ISBNs from Open Library, searched with SQLite full-text search and
            ranked by a sentence-embedding model that runs locally. No paid APIs, no trackers, no ads.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/about" className="pill bg-ground text-ink hover:opacity-90">How it is built</Link>
            <form action="/demo" method="post">
              <button className="pill-primary">Try the demo</button>
            </form>
          </div>
        </div>
      </section>
    </>
  );
}
