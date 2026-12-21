import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t-2 border-line bg-surface pb-20 md:pb-0">
      <div className="wrap grid gap-8 py-10 text-sm sm:grid-cols-[1fr_auto]">
        <div className="max-w-md text-ink-2">
          <p className="font-bold text-ink">Librex</p>
          <p className="mt-1">
            Book data and covers from <a className="underline" href="https://openlibrary.org">Open Library</a>, an Internet Archive project.
            No ads, no trackers. Built and self-hosted by Poyraz Bahcivan.
          </p>
        </div>
        <ul className="grid grid-cols-2 gap-x-8 gap-y-2 font-semibold sm:grid-cols-3">
          {[
            ["/about", "How it's built"],
            ["/developers", "API"],
            ["/lists", "Lists and prompts"],
            ["/status", "Status"],
            ["/privacy", "Privacy"],
            ["/terms", "Terms"],
            ...(process.env.LIBREX_SOURCE_URL ? [[process.env.LIBREX_SOURCE_URL, "Source"]] : []),
          ].map(([href, label]) => (
            <li key={href}>
              <Link href={href} className="text-ink-2 hover:text-ink hover:underline">{label}</Link>
            </li>
          ))}
        </ul>
      </div>
    </footer>
  );
}
