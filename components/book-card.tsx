import Link from "next/link";
import type { BookCard as Card } from "@/lib/types";
import { Cover } from "./cover";

export function BookCard({ book, note, priority }: { book: Card; note?: React.ReactNode; priority?: boolean }) {
  return (
    <Link prefetch={false} href={`/books/${book.id}`} className="group block rounded-lg focus-visible:outline-offset-4">
      <Cover book={book} size="fill" priority={priority} />
      <span className="mt-2.5 line-clamp-2 block font-bold leading-snug text-ink group-hover:underline">{book.title}</span>
      <span className="mt-0.5 line-clamp-1 block text-sm text-ink-3">{book.authors}</span>
      {note && <span className="mt-1 block text-sm text-ink-2">{note}</span>}
    </Link>
  );
}

export function BookGrid({ books, notes, priorityCount = 0 }: { books: Card[]; notes?: Record<string, React.ReactNode>; priorityCount?: number }) {
  return (
    <ul className="grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-4 lg:grid-cols-6">
      {books.map((b, i) => (
        <li key={b.id}>
          <BookCard book={b} note={notes?.[b.id]} priority={i < priorityCount} />
        </li>
      ))}
    </ul>
  );
}

/** A horizontal "line" of books, used for rows like Similar books. Scrolls on small screens. */
export function BookRow({ books, label }: { books: Card[]; label: string }) {
  return (
    <ul aria-label={label} className="-mx-5 flex snap-x gap-5 overflow-x-auto px-5 pb-2 sm:mx-0 sm:grid sm:grid-cols-4 sm:overflow-visible sm:px-0 lg:grid-cols-6">
      {books.map((b) => (
        <li key={b.id} className="w-32 shrink-0 snap-start sm:w-auto">
          <BookCard book={b} />
        </li>
      ))}
    </ul>
  );
}
