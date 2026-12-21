import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { currentUser } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import { ImportForm } from "@/components/import-forms";

export const metadata: Metadata = { title: "Import a library" };

export default async function Import() {
  const user = await currentUser();
  if (!user) redirect("/login?next=/import");
  const past = db.prepare("SELECT id, source, created_at, json_extract(report, '$.imported') AS imported, json_extract(report, '$.total') AS total FROM imports WHERE user_id = ? ORDER BY created_at DESC LIMIT 10").all(user.id) as {
    id: number; source: string; created_at: number; imported: number; total: number;
  }[];
  return (
    <div className="wrap max-w-3xl py-10 sm:py-14">
      <h1 className="text-3xl font-black sm:text-4xl">Import a library</h1>
      <p className="mt-3 text-ink-2">Bring everything from Goodreads or StoryGraph: shelves, ratings, read dates and reviews. Books you already have on Librex are left as they are.</p>
      <ol className="mt-8 space-y-3 text-ink-2">
        <li><span className="font-bold text-ink">Goodreads:</span> My Books, then Import and export, then Export Library. Download the CSV when it is ready.</li>
        <li><span className="font-bold text-ink">StoryGraph:</span> Manage Account, then Export StoryGraph Library. The CSV arrives by email.</li>
      </ol>
      <div className="mt-10"><ImportForm /></div>
      <p className="mt-4 text-sm text-ink-3">The file is read on our server to match books, then thrown away. We keep a match report. For missing books we may look up the ISBN or title and author on Open Library.</p>
      {past.length > 0 && (
        <section className="mt-14">
          <h2 className="text-xl font-black">Earlier imports</h2>
          <ul className="mt-3 space-y-1.5">
            {past.map((p) => (
              <li key={p.id}><Link href={`/import/${p.id}`} className="font-semibold underline">{p.source === "goodreads" ? "Goodreads" : "StoryGraph"}, {new Date(p.created_at * 1000).toLocaleDateString("en-US")}</Link> <span className="text-sm text-ink-3">· {p.imported} of {p.total} books</span></li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
