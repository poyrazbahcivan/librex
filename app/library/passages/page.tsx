import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/server/auth";
import { db } from "@/lib/server/db";

export const metadata = { title: "Saved passages", robots: { index: false } };

export default async function Passages({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const user = await currentUser();
  if (!user) redirect("/login?next=/library/passages");
  const query = String((await searchParams).q ?? "").trim().slice(0, 200);
  const rows = db.prepare(`
    SELECT h.id, h.work_id, w.title, h.page, h.body, h.note, h.is_public, u.username
    FROM highlights h JOIN works w ON w.id = h.work_id JOIN users u ON u.id = h.user_id
    WHERE (h.user_id = @viewer OR (h.is_public = 1 AND u.is_private = 0 AND u.is_demo = 0
      AND EXISTS (SELECT 1 FROM highlight_saves s WHERE s.highlight_id = h.id AND s.user_id = @viewer)))
    AND instr(lower(w.title || char(10) || h.body || char(10) || coalesce(h.note, '')), lower(@query)) > 0
    ORDER BY h.created_at DESC, h.id DESC
  `).all({ viewer: user.id, query }) as {
    id: number; work_id: string; title: string; page: number | null; body: string;
    note: string | null; is_public: number; username: string;
  }[];

  return (
    <div className="wrap max-w-3xl py-10">
      <Link className="underline" href="/library">Your library</Link>
      <h1 className="mt-5 text-3xl font-black">Saved passages</h1>
      <form role="search" className="mt-6 flex gap-2">
        <input name="q" type="search" className="field min-w-0" aria-label="Search passages" placeholder="Book, passage or note" defaultValue={query} maxLength={200} />
        <button className="pill-ink">Search</button>
      </form>
      {!rows.length && <p className="mt-8 text-ink-2">{query ? "No matching passages." : "Add a passage on a book page or save one from another reader."}</p>}
      <ul className="mt-8 divide-y divide-rule">
        {rows.map((row) => (
          <li key={row.id} className="py-6 [overflow-wrap:anywhere]">
            <Link className="font-bold underline" href={`/books/${row.work_id}#hl`}>{row.title}</Link>
            <span className="text-sm text-ink-3"> · {row.username}{row.page !== null && ` · p. ${row.page}`}{!row.is_public && " · Private"}</span>
            <blockquote className="mt-4 border-l-4 border-accent pl-4 text-lg font-semibold">{row.body}</blockquote>
            {row.note && <p className="mt-3 text-ink-2">{row.note}</p>}
          </li>
        ))}
      </ul>
    </div>
  );
}
