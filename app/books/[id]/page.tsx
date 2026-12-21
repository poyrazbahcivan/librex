import { setBookPrivacy } from "@/lib/server/actions";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Lock } from "lucide-react";
import { currentUser } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import {
  booksByAuthor, communityRating, getBook, highlightsFor, myEntry, myTags, readerCounts, reviewsFor, shelvesOf,
  shelvesWithBook, similarBooks, tagTally, warningTally,
} from "@/lib/server/queries";
import { discussion } from "@/lib/server/discussion";
import { ensureWork } from "@/lib/server/openlibrary";
import { GENRE_BY_SLUG } from "@/lib/genres";
import { MOODS, PACES, SPICE, suggestedMoods } from "@/lib/moods";
import { STATUS_LABEL } from "@/lib/types";
import { Cover } from "@/components/cover";
import { BookRow } from "@/components/book-card";
import { BookActions } from "@/components/book/book-actions";
import { ProgressLine } from "@/components/progress-line";
import { StarsDisplay } from "@/components/book/stars";
import {
  DeleteButton, FinishForm, HighlightForm, PostForm, ReviewForm, SaveHighlight, SessionForm, SpoilerText, TagButtons, WarningForm,
} from "@/components/book/forms";

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  const b = getBook(id);
  if (!b) return { title: "Book" };
  return {
    title: `${b.title} by ${b.authors}`,
    description: b.description?.slice(0, 180) ?? `${b.title} by ${b.authors} on Librex.`,
    openGraph: { images: [`/og/book/${b.id}`] },
  };
}

const fmtDate = (t: number) => new Date(t * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

export default async function BookPage({ params }: Params) {
  const { id } = await params;
  if (!/^OL\d{1,10}W$/.test(id)) notFound();
  let book = getBook(id);
  if (!book) {
    // Not in the catalog yet: import it from Open Library on first visit.
    if (!(await ensureWork(id))) notFound();
    book = getBook(id);
    if (!book) notFound();
  }
  const user = await currentUser();
  const entry = user ? myEntry(user.id, id) : null;
  const pages = book.pages ?? 0;
  const progress = entry?.progress ?? 0;
  const finished = entry?.status === "read";
  const gate = discussion(id, user ? { id: user.id, progress, finished } : null);
  const community = communityRating(id);
  const moods = tagTally(id, "mood");
  const pace = tagTally(id, "pace");
  const spice = tagTally(id, "spice");
  const warnings = warningTally(id);
  const mine = user ? myTags(user.id, id) : [];
  const reviews = reviewsFor(id, user?.id ?? null);
  const highlights = highlightsFor(id, user?.id ?? null);
  const similar = similarBooks(id, 12);
  const byAuthor = book.author_list[0] ? booksByAuthor(book.author_list[0].id, id, 6) : [];
  const counts = readerCounts(id);
  const lists = db
    .prepare("SELECT l.title, l.slug, l.kind FROM list_entries e JOIN lists l ON l.id = e.list_id WHERE e.work_id = ? LIMIT 6")
    .all(id) as { title: string; slug: string; kind: string }[];
  const swaps = db.prepare("SELECT count(*) FROM swap_offers WHERE work_id = ? AND state = 'open'").pluck().get(id) as number;
  const suggestions = moods.length ? [] : suggestedMoods(book.subjects, book.genres);

  // Stops on the reader's line: every page that has discussion, plus the ends.
  const postPages = new Map<number, number>();
  for (const p of gate.visible) if (p.page !== null) postPages.set(p.page, (postPages.get(p.page) ?? 0) + 1);
  for (const l of gate.locked) postPages.set(l.page, (postPages.get(l.page) ?? 0) + l.count);
  const stops = [
    { page: 0, label: "Start" },
    ...[...postPages.entries()]
      .sort((a, b) => a[0] - b[0])
      .slice(0, 6)
      .map(([page, n]) => ({ page, label: `${n} post${n === 1 ? "" : "s"}`, lockedDetail: "Locked" })),
    { page: pages, label: "End" },
  ];

  return (
    <div className="wrap py-10 sm:py-14">
      <div className="grid gap-8 md:grid-cols-[13rem_1fr] md:gap-12">
        <div className="max-md:flex max-md:gap-5">
          <Cover book={book} size="lg" priority large />
          <div className="md:hidden">
            <h1 className="text-2xl font-black leading-tight">{book.title}</h1>
            <p className="mt-1 text-ink-2">{book.author_list.map((a) => a.name).join(", ")}</p>
          </div>
        </div>
        <div className="min-w-0">
          <h1 className="text-4xl font-black max-md:hidden lg:text-5xl">{book.title}</h1>
          {book.subtitle && <p className="mt-2 text-xl font-semibold text-ink-2 max-md:mt-0">{book.subtitle}</p>}
          <p className="mt-2 text-lg max-md:hidden">
            {book.author_list.map((a, i) => (
              <span key={a.id}>
                {i > 0 && ", "}
                <Link href={`/authors/${a.id}`} className="font-bold hover:underline">{a.name}</Link>
              </span>
            ))}
          </p>
          <dl className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-sm text-ink-2">
            {book.first_year && <div><dt className="inline text-ink-3">First published </dt><dd className="inline font-semibold">{book.first_year}</dd></div>}
            {pages > 0 && <div><dt className="inline text-ink-3">Pages </dt><dd className="tnum inline font-semibold">{pages}</dd></div>}
            {book.ol_rating_avg && (
              <div><dt className="inline text-ink-3">Open Library </dt><dd className="inline font-semibold">{book.ol_rating_avg.toFixed(2)} from {book.ol_rating_count.toLocaleString("en-US")} ratings</dd></div>
            )}
            {community.count > 0 && (
              <div><dt className="inline text-ink-3">Librex </dt><dd className="inline font-semibold">{community.avg!.toFixed(2)} from {community.count}</dd></div>
            )}
          </dl>
          {book.genres.length > 0 && (
            <ul className="mt-4 flex flex-wrap gap-2" aria-label="Genres">
              {book.genres.map((g) => (
                <li key={g}><Link href={`/discover?genre=${g}`} className="chip hover:border-line hover:text-ink">{GENRE_BY_SLUG.get(g)?.name ?? g}</Link></li>
              ))}
            </ul>
          )}

          <div className="mt-8">
            <BookActions
              workId={id}
              signedIn={!!user}
              status={entry?.status ?? null}
              rating={entry?.rating ?? null}
              shelves={user ? shelvesOf(user.id) : []}
              onShelves={user ? shelvesWithBook(user.id, id) : []}
            />
          </div>

          {entry && (
            <form className="mt-4 text-sm text-ink-2" action={setBookPrivacy.bind(null, id, !entry.is_private)}>
              <button className="min-h-11 font-bold underline">{entry.is_private ? "Show on profile" : "Hide from profile"}</button>
              <span className="ml-3">{entry.is_private ? "Reading activity and review hidden" : "Follows profile visibility"}</span>
            </form>
          )}
          {entry && (entry.status === "reading" || entry.status === "want") && (
            <section className="mt-10 rounded-3xl border-2 border-line bg-surface p-5 sm:p-7" aria-labelledby="your-line">
              <h2 id="your-line" className="text-xl font-black">Your line</h2>
              <p className="mt-1 text-sm text-ink-3">Drag the dot or use the arrow keys. Discussion past your dot stays locked.</p>
              <div className="mt-6 px-2">
                <ProgressLine workId={id} title={book.title} total={pages} value={progress} stops={stops} />
              </div>
              <div className="mt-8 border-t-2 border-rule pt-6">
                <SessionForm workId={id} progress={progress} pages={pages} />
              </div>
            </section>
          )}

          {book.description && (
            <section className="mt-10" aria-label="Description">
              <div className="prose-lx">
                {book.description.split(/\n{2,}/).map((para, i) => <p key={i}>{para}</p>)}
              </div>
              <p className="mt-3 text-xs text-ink-3">Description from Open Library.</p>
            </section>
          )}
        </div>
      </div>

      <div className="mt-16 grid gap-16 lg:grid-cols-[1fr_22rem]">
        <div className="min-w-0 space-y-16">
          <section aria-labelledby="disc">
            <h2 id="disc" className="text-2xl font-black">Discussion</h2>
            {!user ? (
              <p className="mt-2 text-ink-2">Discussion is sorted by page and unlocks as you read. <Link href={`/login?next=/books/${id}`} className="font-bold underline">Sign in</Link> to see it.</p>
            ) : finished ? (
              <p className="mt-2 text-ink-2">You finished this book, so every post is open to you.</p>
            ) : (
              <p className="mt-2 text-ink-2">
                You are on page <span className="tnum font-mono font-semibold">{progress}</span>. Posts about later pages stay locked until you get there.
              </p>
            )}
            {user && (
              <>
                <ol className="mt-6 space-y-5">
                  {gate.visible.map((p) => (
                    <li key={p.id} className="grid grid-cols-[4.5rem_1fr] gap-4">
                      <span className="tnum pt-0.5 font-mono text-sm font-semibold text-ink-3">{p.page === null ? "general" : `p. ${p.page}`}</span>
                      <div className="min-w-0 border-l-[5px] border-line pl-4">
                        <p className="text-sm">
                          <Link href={`/u/${p.username}`} className="font-bold hover:underline">{p.display_name}</Link>{" "}
                          <span className="text-ink-3">{fmtDate(p.created_at)}</span>
                        </p>
                        <div className="mt-1 whitespace-pre-line text-ink-2">
                          {p.is_spoiler && !p.mine ? <SpoilerText>{p.body}</SpoilerText> : p.body}
                        </div>
                        {p.mine ? <DeleteButton kind="post" id={p.id} workId={id} /> : null}
                      </div>
                    </li>
                  ))}
                  {gate.locked.map((l) => (
                    <li key={`l${l.page}`} className="grid grid-cols-[4.5rem_1fr] gap-4 text-ink-3">
                      <span className="tnum pt-0.5 font-mono text-sm font-semibold">p. {l.page}</span>
                      <p className="flex items-center gap-2 border-l-[5px] border-line-muted pl-4">
                        <Lock aria-hidden className="size-4" /> {l.count} post{l.count === 1 ? "" : "s"}, unlocks at page {l.page}
                      </p>
                    </li>
                  ))}
                </ol>
                {gate.visible.length === 0 && gate.locked.length === 0 && <p className="mt-4 text-ink-3">No posts yet. Start the conversation at your page.</p>}
                <div className="mt-8">
                  <PostForm workId={id} progress={progress} pages={pages} />
                </div>
              </>
            )}
          </section>

          <section aria-labelledby="reviews">
            <h2 id="reviews" className="text-2xl font-black">Reviews</h2>
            {reviews.length === 0 && <p className="mt-2 text-ink-3">No reviews yet.</p>}
            <ul className="mt-6 space-y-8">
              {reviews.map((r) => (
                <li key={r.username}>
                  <p className="flex flex-wrap items-center gap-x-3 text-sm">
                    <Link href={`/u/${r.username}`} className="font-bold hover:underline">{r.display_name}</Link>
                    {r.rating && <StarsDisplay value={r.rating} />}
                    <span className="text-ink-3">{fmtDate(r.updated_at)}</span>
                  </p>
                  <div className="prose-lx mt-2 whitespace-pre-line">
                    {r.review_spoiler && r.username !== user?.username ? <SpoilerText>{r.review}</SpoilerText> : r.review}
                  </div>
                </li>
              ))}
            </ul>
            {user && (
              <div className="mt-8">
                <ReviewForm workId={id} review={entry?.review ?? null} spoiler={!!entry?.review_spoiler} />
              </div>
            )}
          </section>

          <section aria-labelledby="hl">
            <h2 id="hl" className="text-2xl font-black">Passages readers saved</h2>
            {highlights.length === 0 && <p className="mt-2 text-ink-3">No passages yet.</p>}
            <ul className="mt-6 space-y-6">
              {highlights.map((h) => (
                <li key={h.id}>
                  <blockquote className="border-l-[5px] border-accent pl-4 text-lg font-semibold leading-snug text-ink">{h.body}</blockquote>
                  <p className="mt-2 flex flex-wrap items-center gap-3 pl-5 text-sm text-ink-3">
                    {h.page !== null && <span className="tnum font-mono">p. {h.page}</span>}
                    <Link href={`/u/${h.username}`} className="font-semibold hover:underline">{h.username}</Link>
                    <SaveHighlight id={h.id} workId={id} saved={!!h.saved_by_me} count={h.saves} disabled={!user} />
                    {h.mine ? <DeleteButton kind="highlight" id={h.id} workId={id} /> : null}
                  </p>
                  {h.note && <p className="mt-1 pl-5 text-ink-2">{h.note}</p>}
                </li>
              ))}
            </ul>
            {user && (
              <details className="mt-8">
                <summary className="pill-ghost cursor-pointer list-none [&::-webkit-details-marker]:hidden">Add a passage</summary>
                <div className="mt-5"><HighlightForm workId={id} progress={progress} /></div>
              </details>
            )}
          </section>

          {user && entry && entry.status !== "want" && (
            <section id="finish" aria-labelledby="finish-h" className="scroll-mt-8 rounded-3xl border-2 border-line bg-surface p-5 sm:p-7">
              <h2 id="finish-h" className="text-2xl font-black">{entry?.status === "read" ? "Your finish" : "Reached the end of the line?"}</h2>
              <p className="mt-1 text-ink-3">Rate it, tag how it felt, and keep one line for yourself.</p>
              <div className="mt-6">
                <FinishForm
                  workId={id}
                  pages={pages}
                  progress={progress}
                  current={{ rating: entry?.rating ?? null, moods: mine.filter((t) => t.kind === "mood").map((t) => t.value), pace: mine.find((t) => t.kind === "pace")?.value ?? null, reflection: entry?.reflection ?? null }}
                />
              </div>
            </section>
          )}
        </div>

        <aside className="space-y-10" aria-label="About this book">
          <section>
            <h2 className="text-lg font-black">Moods</h2>
            {moods.length === 0 && suggestions.length > 0 && (
              <p className="mt-1 text-sm text-ink-3">No votes yet. Its subjects suggest: <span className="font-semibold text-ink-2">{suggestions.join(", ")}</span>.</p>
            )}
            {moods.length === 0 && suggestions.length === 0 && <p className="mt-1 text-sm text-ink-3">No votes yet.</p>}
            <div className="mt-3">
              <TagButtons workId={id} kind="mood" options={moods.length ? [...moods.map((m) => m.value), ...MOODS.filter((m) => !moods.some((x) => x.value === m))] : MOODS} mine={mine.filter((t) => t.kind === "mood").map((t) => t.value)} tally={Object.fromEntries(moods.map((m) => [m.value, m.votes]))} signedIn={!!user} />
            </div>
          </section>
          <section>
            <h2 className="text-lg font-black">Pace</h2>
            <div className="mt-3">
              <TagButtons workId={id} kind="pace" options={PACES} mine={mine.filter((t) => t.kind === "pace").map((t) => t.value)} tally={Object.fromEntries(pace.map((m) => [m.value, m.votes]))} signedIn={!!user} />
            </div>
          </section>
          <section>
            <h2 className="text-lg font-black">Spice</h2>
            <div className="mt-3">
              <TagButtons workId={id} kind="spice" options={SPICE} mine={mine.filter((t) => t.kind === "spice").map((t) => t.value)} tally={Object.fromEntries(spice.map((m) => [m.value, m.votes]))} signedIn={!!user} />
            </div>
          </section>
          <section>
            <h2 className="text-lg font-black">Content warnings</h2>
            {warnings.length === 0 ? (
              <p className="mt-1 text-sm text-ink-3">None reported.</p>
            ) : (
              <details className="mt-2">
                <summary className="cursor-pointer font-semibold text-ink-2 hover:text-ink">Show {warnings.length} reported warning{warnings.length === 1 ? "" : "s"}</summary>
                <ul className="mt-3 space-y-1.5">
                  {(["graphic", "moderate", "minor"] as const).flatMap((sev) =>
                    warnings.filter((w) => w.severity === sev).map((w) => (
                      <li key={w.warning} className="flex justify-between gap-3 text-sm">
                        <span className="font-semibold">{w.warning}</span>
                        <span className="text-ink-3">{sev} · {w.reports}</span>
                      </li>
                    ))
                  )}
                </ul>
              </details>
            )}
            {user && <WarningForm workId={id} />}
          </section>
          <section>
            <h2 className="text-lg font-black">On Librex</h2>
            <ul className="mt-2 space-y-1 text-sm text-ink-2">
              {(["reading", "read", "want", "dnf"] as const).map((s) => {
                const n = counts.find((c) => c.status === s)?.n ?? 0;
                return (
                  <li key={s} className="flex justify-between"><span>{STATUS_LABEL[s]}</span><span className="tnum font-mono">{n}</span></li>
                );
              })}
            </ul>
            <p className="mt-2 text-xs text-ink-3">Open Library readers: {book.ol_readers.toLocaleString("en-US")}</p>
          </section>
          {(lists.length > 0 || swaps > 0) && (
            <section>
              <h2 className="text-lg font-black">Elsewhere on Librex</h2>
              <ul className="mt-2 space-y-1.5 text-sm">
                {lists.map((l) => <li key={l.slug}><Link className="font-semibold underline" href={`/lists/${l.slug}`}>{l.title}</Link></li>)}
                {swaps > 0 && <li><Link className="font-semibold underline" href={`/swap?book=${id}`}>{swaps} cop{swaps === 1 ? "y" : "ies"} on the swap shelf</Link></li>}
              </ul>
            </section>
          )}
        </aside>
      </div>

      {similar.length > 0 && (
        <section className="mt-20">
          <h2 className="text-2xl font-black">Similar books</h2>
          <p className="mt-1 text-sm text-ink-3">Nearest books by meaning, from a sentence-embedding model run on this server.</p>
          <div className="mt-6"><BookRow books={similar} label="Similar books" /></div>
        </section>
      )}
      {byAuthor.length > 0 && (
        <section className="mt-16">
          <h2 className="text-2xl font-black">More by {book.author_list[0].name}</h2>
          <div className="mt-6"><BookRow books={byAuthor} label={`More by ${book.author_list[0].name}`} /></div>
        </section>
      )}
    </div>
  );
}
