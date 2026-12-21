import Link from "next/link";
import type { Metadata } from "next";
import { health } from "@/lib/server/health";

export const metadata: Metadata = {
  title: "How Librex is built",
  description: "A case study: the architecture and the engineering decisions behind Librex.",
};
export const dynamic = "force-dynamic";

const DECISIONS: [string, string][] = [
  ["SQLite on one server", "The catalog and reading history live in one file. Full-text search comes built in (FTS5 with BM25), and WAL mode lets reads run while a write happens. The day it needs a second server, the SQL ports to Postgres."],
  ["Exact vector search", "Every book has a 384-number embedding. Scanning all of them is a few thousand dot products, so an approximate index would add complexity and lose accuracy for no gain. The \"similar books\" table is precomputed."],
  ["Spoilers are enforced on the server", "A post pinned to page 300 is filtered out in the SQL query for anyone below page 300. The browser only ever receives the page number and a count, so there is nothing to un-hide with developer tools."],
  ["Rules live in the database too", "Quarter-star ratings, valid statuses and one entry per book per reader are CHECK and PRIMARY KEY constraints, not just form validation. Bad data cannot get in through any path, including the API."],
  ["No third parties in the browser", "Covers are cached on our server, the barcode decoder is served from our own domain, and the content security policy blocks everything else. A visitor's browser talks to one host."],
  ["A demo you do not have to sign up for", "One click creates a throwaway account with a sample library. Demo data never counts toward public ratings or votes, and the account expires after 24 hours."],
];

export default function About() {
  const h = health();
  return (
    <div className="wrap max-w-5xl py-10 sm:py-14">
      <h1 className="max-w-[18ch] text-4xl font-black sm:text-6xl">How Librex is built</h1>
      <p className="mt-6 max-w-[62ch] text-lg text-ink-2">
        How do you let a reading group discuss a book when everyone is on a different page?
        Librex uses each reader’s place in the book to decide which posts the server can send.
      </p>

      <section className="mt-16">
        <h2 className="text-3xl font-black">The idea that ties it together</h2>
        <p className="mt-3 max-w-[62ch] text-ink-2">
          Every book is drawn as a metro line from page 1 to the end, with your dot on it. The same picture does four jobs: it logs progress (drag the dot), shows a yearly goal and its pace, puts a whole club on one line, and explains spoiler safety, because everything past your dot is locked.
        </p>
      </section>

      <section className="mt-16">
        <h2 className="text-3xl font-black">Architecture</h2>
        <figure tabIndex={0} className="mt-8 overflow-x-auto">
          <svg viewBox="0 0 900 300" className="min-w-[44rem]" role="img" aria-labelledby="arch-t">
            <title id="arch-t">A browser connects through a Cloudflare Tunnel to a Next.js server on a home server, which uses SQLite, a local embedding model and an Open Library ingest pipeline.</title>
            <g fill="none" strokeLinecap="round" strokeWidth="7">
              <path d="M60 150 H840" stroke="var(--line)" />
              <path d="M480 150 V250 H840" stroke="var(--line)" />
              <path d="M480 150 V50 H840" stroke="var(--line)" />
              <path d="M60 150 H480" stroke="var(--accent)" />
            </g>
            {[
              [60, 150, "Browser", "HTML from server components"],
              [250, 150, "Cloudflare Tunnel", "no open ports at home"],
              [480, 150, "Next.js 15 on Node 22", "systemd sandbox, 127.0.0.1"],
              [840, 50, "Local model", "MiniLM, ONNX, CPU"],
              [840, 150, "SQLite", "FTS5 search, vectors, WAL"],
              [840, 250, "Open Library", "catalog ingest, cached"],
            ].map(([x, y, t, s]) => (
              <g key={t as string}>
                <circle cx={x as number} cy={y as number} r="13" fill="var(--surface)" stroke="var(--line)" strokeWidth="6" />
                <text x={(x as number) + ((x as number) > 800 ? -24 : 0)} y={(y as number) + ((y as number) === 150 ? 40 : 6)} textAnchor={(x as number) > 800 ? "end" : "middle"} fontSize="17" fontWeight="800" fill="var(--ink)">{t}</text>
                <text x={(x as number) + ((x as number) > 800 ? -24 : 0)} y={(y as number) + ((y as number) === 150 ? 62 : 28)} textAnchor={(x as number) > 800 ? "end" : "middle"} fontSize="13" fill="var(--ink-3)">{s}</text>
              </g>
            ))}
          </svg>
        </figure>
        <dl className="mt-8 grid gap-x-10 gap-y-4 text-sm sm:grid-cols-2">
          {[
            ["Frontend", "React 19 server components, Tailwind CSS v4, one hand-built design system (Overpass, one accent colour), no UI kit."],
            ["Backend", "Next.js server actions for the app, a versioned REST API with OpenAPI 3.1 for everyone else, Zod validation on every input."],
            ["Data", `SQLite ${h.sqlite} with FTS5. ${h.catalog.books.toLocaleString("en-US")} books and ${h.catalog.isbns.toLocaleString("en-US")} ISBNs ingested from Open Library by a resumable, rate-limited pipeline.`],
            ["Recommendations", `${h.catalog.vectors.toLocaleString("en-US")} books embedded with all-MiniLM-L6-v2 (384 dimensions) on this server. Personal picks average your library's vectors, weighted by your ratings.`],
            ["Security", "scrypt password hashes, hashed session and API tokens, origin checks on every write, rate limits, a strict content security policy, and a systemd sandbox around the process."],
            ["Hardware", "An ESP32 e-paper desk display reads a compact API endpoint, draws your books as lines with the same layout as the site, and deep-sleeps between refreshes. Its layout code is unit-tested on the host."],
            ["Quality", "Unit tests for ranking, matching, taste match and spoiler gating; end-to-end browser tests with accessibility checks; CI on every push."],
          ].map(([k, v]) => (
            <div key={k}>
              <dt className="font-black">{k}</dt>
              <dd className="mt-1 text-ink-2">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="mt-16">
        <h2 className="text-3xl font-black">Decisions worth explaining</h2>
        <ul className="mt-8 grid gap-x-10 gap-y-8 md:grid-cols-2">
          {DECISIONS.map(([t, b]) => (
            <li key={t}>
              <h3 className="text-lg font-black">{t}</h3>
              <p className="mt-1.5 text-ink-2">{b}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-16">
        <h2 className="text-3xl font-black">Measured right now</h2>
        <p className="mt-3 text-ink-2">
          This page ran five catalog searches while it loaded. Median time: <span className="tnum font-mono font-bold text-ink">{h.search_median_ms} ms</span> across{" "}
          {h.catalog.books.toLocaleString("en-US")} books. More on the <Link href="/status" className="font-bold underline">status page</Link>.
        </p>
      </section>

      <section className="mt-16 flex flex-wrap gap-3">
        <form action="/demo" method="post"><button className="pill-primary">Try the demo</button></form>
        <Link href="/developers" className="pill-ghost">Read the API docs</Link>
        {process.env.LIBREX_SOURCE_URL && <a href={process.env.LIBREX_SOURCE_URL} className="pill-ghost">Source on GitHub</a>}
      </section>
    </div>
  );
}
