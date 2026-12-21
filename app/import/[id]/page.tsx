import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { currentUser } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import type { Report } from "@/lib/server/importer";
import { ConfirmRow, FixRow } from "@/components/import-forms";
import { STATUS_LABEL } from "@/lib/types";

export const metadata: Metadata = { title: "Import report", robots: { index: false } };

export default async function ImportReport({ params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) redirect("/login?next=/import");
  const id = Number((await params).id);
  const row = db.prepare("SELECT report FROM imports WHERE id = ? AND user_id = ?").get(id, user.id) as { report: string } | undefined;
  if (!row) notFound();
  const r = JSON.parse(row.report) as Report;
  const probable = r.rows.filter((x) => x.match === "probable");
  const missing = r.rows.filter((x) => !x.work_id);
  return (
    <div className="wrap max-w-4xl py-10 sm:py-14">
      <h1 className="text-3xl font-black sm:text-4xl">Import report</h1>
      <p className="mt-4 text-xl font-bold">
        <span className="tnum text-accent">{r.imported}</span> of <span className="tnum">{r.total}</span> books are in your library.
      </p>
      <p className="mt-2 text-ink-2">
        {r.probable > 0 && `${r.probable} need a quick check. `}
        {r.unmatched > 0 && `${r.unmatched} could not be found automatically. `}
        {r.shelves > 0 && `${r.shelves} shelves were created from your tags. `}
        {r.skipped > 0 && `${r.skipped} rows had no title and were skipped.`}
      </p>
      <div className="mt-6 flex gap-3"><Link href="/library" className="pill-primary">Open your library</Link></div>

      {probable.length > 0 && (
        <section className="mt-14">
          <h2 className="text-2xl font-black">Is this the right book?</h2>
          <ul className="mt-6 divide-y-2 divide-rule border-y-2 border-rule">
            {probable.map((x) => (
              <li key={x.line} className="space-y-3 py-4">
                <p><span className="font-bold">{x.title}</span> <span className="text-ink-3">by {x.author} · {STATUS_LABEL[x.status]}</span></p>
                <p className="text-sm text-ink-2">Closest match: <Link className="font-semibold underline" href={`/books/${x.work_id}`}>{x.matched_title}</Link> <span className="tnum font-mono text-ink-3">({Math.round(x.score * 100)}% similar)</span></p>
                <div className="flex flex-wrap items-end gap-4"><ConfirmRow importId={id} line={x.line} workId={x.work_id!} /></div>
                <FixRow importId={id} line={x.line} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {missing.length > 0 && (
        <section className="mt-14">
          <h2 className="text-2xl font-black">Not found</h2>
          <ul className="mt-6 divide-y-2 divide-rule border-y-2 border-rule">
            {missing.map((x) => (
              <li key={x.line} className="space-y-3 py-4">
                <p><span className="font-bold">{x.title}</span> <span className="text-ink-3">by {x.author} · {STATUS_LABEL[x.status]}</span></p>
                <FixRow importId={id} line={x.line} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
