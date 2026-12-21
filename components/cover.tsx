import type { BookCard } from "@/lib/types";

const SIZES = { hero: "w-16 sm:w-28", sm: "w-14", md: "w-28", lg: "w-40 sm:w-52", fill: "w-full" } as const;

/** A book cover served from our own disk, with a typeset fallback when no image exists. */
export function Cover({ book, size = "md", priority = false, large = false }: { book: Pick<BookCard, "title" | "authors" | "cover_id">; size?: keyof typeof SIZES; priority?: boolean; large?: boolean }) {
  return (
    <div className={`${SIZES[size]} relative aspect-[2/3] shrink-0 overflow-hidden rounded-md bg-surface-2 shadow-[0_1px_2px_rgb(0_0_0/0.12),0_6px_16px_-8px_rgb(0_0_0/0.35)]`}>
      {book.cover_id ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/covers/${book.cover_id}-${large ? "L" : "M"}.jpg`}
          alt=""
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          className="absolute inset-0 size-full object-cover"
        />
      ) : (
        <div className="absolute inset-0 flex flex-col justify-between p-2.5">
          <span className="text-[0.8rem] font-extrabold leading-tight text-ink">{book.title}</span>
          <span className="text-[0.7rem] text-ink-3">{book.authors}</span>
        </div>
      )}
    </div>
  );
}
