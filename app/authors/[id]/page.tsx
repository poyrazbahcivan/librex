import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { db } from "@/lib/server/db";
import { CARD_COLS } from "@/lib/server/queries";
import { BookGrid } from "@/components/book-card";
import type { BookCard } from "@/lib/types";

type P = { params: Promise<{ id: string }> };

function author(id: string) {
  return db.prepare("SELECT id, name FROM authors WHERE id = ?").get(decodeURIComponent(id)) as { id: string; name: string } | undefined;
}

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const a = author((await params).id);
  return { title: a?.name ?? "Author" };
}

export default async function AuthorPage({ params }: P) {
  const a = author((await params).id);
  if (!a) notFound();
  const books = db
    .prepare(`SELECT ${CARD_COLS} FROM work_authors wa JOIN works w ON w.id = wa.work_id WHERE wa.author_id = ? ORDER BY w.ol_readers DESC`)
    .all(a.id) as BookCard[];
  return (
    <div className="wrap py-10 sm:py-14">
      <h1 className="text-3xl font-black sm:text-4xl">{a.name}</h1>
      <p className="mt-2 text-ink-3">{books.length} book{books.length === 1 ? "" : "s"} in the Librex catalog</p>
      <div className="mt-8"><BookGrid books={books} priorityCount={6} /></div>
    </div>
  );
}
