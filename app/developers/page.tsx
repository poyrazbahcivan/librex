import Link from "next/link";
import type { Metadata } from "next";
import { currentUser } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import { goalFor, library } from "@/lib/server/queries";
import { displayPayload } from "@/lib/display";
import { EinkPreview } from "@/components/eink-preview";

export const metadata: Metadata = { title: "API", description: "The Librex REST API: search the catalog, read public reading activity, and manage your own library with a personal key." };

const ENDPOINTS: [string, string, string, boolean][] = [
  ["GET", "/search?q=dune", "Search the catalog (title, author, subject)", false],
  ["GET", "/books/{id}", "A book with Librex ratings, moods, pace and content warnings", false],
  ["GET", "/books/{id}/similar", "Nearest books by meaning", false],
  ["GET", "/isbn/{isbn}", "Look up an ISBN-10 or ISBN-13", false],
  ["GET", "/users/{username}", "A public reader's profile summary", false],
  ["GET", "/users/{username}/reading", "What they are reading, with page progress", false],
  ["GET", "/me", "Your profile", true],
  ["GET", "/me/library?status=reading", "Your library", true],
  ["GET", "/me/display", "Compact payload for e-ink and other small displays", true],
  ["PUT", "/me/library/{id}", "Add or update a book (status, rating, page)", true],
  ["DELETE", "/me/library/{id}", "Remove a book", true],
  ["GET", "/me/export", "Everything in your account", true],
];

function Code({ children }: { children: string }) {
  return <pre tabIndex={0} className="mt-3 overflow-x-auto rounded-2xl bg-ink p-4 font-mono text-[0.85rem] leading-relaxed text-ground"><code>{children}</code></pre>;
}

export const dynamic = "force-dynamic";

export default async function Developers() {
  const user = await currentUser();
  const now = new Date();
  const preview = user
    ? (() => {
        const name = (db.prepare("SELECT display_name FROM users WHERE id = ?").pluck().get(user.id) as string) ?? "";
        const g = goalFor(user.id, now.getUTCFullYear());
        return displayPayload(name, library(user.id, "reading"), g.goal, g.done, now);
      })()
    : null;
  const origin = process.env.LIBREX_URL ?? "https://lr.poyraz.us";
  return (
    <div className="wrap max-w-4xl py-10 sm:py-14">
      <h1 className="text-3xl font-black sm:text-5xl">Librex API</h1>
      <p className="mt-4 max-w-[62ch] text-lg text-ink-2">
        A small REST API with JSON responses. The catalog and public profiles need no key. Your own library needs a personal key from{" "}
        <Link href="/settings" className="font-bold underline">Settings</Link>.
      </p>
      <p className="mt-3 text-ink-2">
        Machine-readable spec: <a className="font-bold underline" href="/api/v1/openapi.json">OpenAPI 3.1</a>. Base URL: <code className="font-mono text-sm">{origin}/api/v1</code>
      </p>

      <section className="mt-12">
        <h2 className="text-2xl font-black">Endpoints</h2>
        <div tabIndex={0} className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[36rem] text-left text-sm">
            <thead><tr className="border-b-2 border-line"><th className="py-2 pr-3">Method</th><th className="py-2 pr-3">Path</th><th className="py-2 pr-3">What it does</th><th className="py-2">Key</th></tr></thead>
            <tbody>
              {ENDPOINTS.map(([m, p, d, k]) => (
                <tr key={m + p} className="border-b border-rule">
                  <td className="py-2.5 pr-3 font-mono font-semibold">{m}</td>
                  <td className="py-2.5 pr-3 font-mono">{p}</td>
                  <td className="py-2.5 pr-3 text-ink-2">{d}</td>
                  <td className="py-2.5">{k ? "yes" : "no"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-12">
        <h2 className="text-2xl font-black">Examples</h2>
        <h3 className="mt-6 font-bold">Search</h3>
        <Code>{`curl "${origin}/api/v1/search?q=left+hand+of+darkness&limit=3"`}</Code>
        <h3 className="mt-6 font-bold">Log your page</h3>
        <Code>{`curl -X PUT "${origin}/api/v1/me/library/OL893414W" \\
  -H "Authorization: Bearer $LIBREX_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"status": "reading", "page": 212}'`}</Code>
        <h3 className="mt-6 font-bold">Errors</h3>
        <p className="mt-2 text-ink-2">Errors use HTTP status codes and a JSON body. Rate limits: 60 requests a minute per IP without a key, 120 per key. Every response carries X-RateLimit-Remaining and X-RateLimit-Reset.</p>
        <Code>{`{ "error": { "code": "rate_limited", "message": "Too many requests. Slow down and retry after the reset time." } }`}</Code>
      </section>

      <section className="mt-12" id="display">
        <h2 className="text-2xl font-black">Desk display</h2>
        <p className="mt-2 max-w-[62ch] text-ink-2">
          An ESP32 with a 4.2 inch e-paper panel calls <code className="font-mono text-sm">GET /me/display</code> every 30 minutes and draws your books as lines, then sleeps. Firmware, wiring and parts are in <code className="font-mono text-sm">hardware/librex-eink</code> in the source.
        </p>
        <div className="mt-6 grid items-start gap-8 md:grid-cols-[400px_1fr]">
          {preview ? (
            <figure>
              <EinkPreview p={preview} />
              <figcaption className="mt-2 text-sm text-ink-3">Your panel right now, drawn with the firmware&apos;s layout.</figcaption>
            </figure>
          ) : (
            <p className="text-ink-2">
              <Link href="/login?next=/developers%23display" className="font-bold underline">Sign in</Link> or try the demo to see a preview of your own panel.
            </p>
          )}
          <Code>{`{
  "v": 1,
  "name": "Ada",
  "reading": [{
    "title": "Dune",
    "author": "Frank Herbert",
    "page": 212,
    "pages": 604
  }],
  "goal": {
    "kind": "books",
    "target": 24,
    "done": 11,
    "expected": 11.6
  },
  "refresh_s": 1800
}`}</Code>
        </div>
      </section>

      <section className="mt-12">
        <h2 className="text-2xl font-black">Widgets</h2>
        <p className="mt-2 text-ink-2">SVG badges for a GitHub README or personal site. Public profiles only. Add <code className="font-mono text-sm">?theme=dark</code> for a dark version.</p>
        <Code>{`![Reading](${origin}/embed/<username>/reading.svg)
![Goal](${origin}/embed/<username>/goal.svg)`}</Code>
      </section>
    </div>
  );
}
