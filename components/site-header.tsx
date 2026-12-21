import Link from "next/link";
import { BookOpen, Compass, Home, Library, Search, Users } from "lucide-react";
import { currentUser } from "@/lib/server/auth";
import { Logo } from "./logo";
import { NavLink } from "./nav-link";

const NAV = [
  { href: "/discover", label: "Discover" },
  { href: "/library", label: "Library" },
  { href: "/clubs", label: "Clubs" },
  { href: "/lists", label: "Lists" },
  { href: "/swap", label: "Swap shelf" },
];

export async function SiteHeader() {
  const user = await currentUser();
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-ground">
        Skip to content
      </a>
      {user?.is_demo ? (
        <div className="bg-ink text-ground">
          <p className="wrap flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2 text-sm">
            <span>
              You are in a demo library. It expires{" "}
              {user.expires_at ? `in ${Math.max(1, Math.round((user.expires_at - Date.now() / 1000) / 3600))} h` : "soon"}.
            </span>
            <Link href="/signup?from=demo" className="font-bold underline">
              Keep it: create an account
            </Link>
          </p>
        </div>
      ) : null}
      <header className="border-b-2 border-line bg-surface">
        <div className="wrap flex h-16 items-center gap-6">
          <Link href="/" className="rounded-md" aria-label="Librex home">
            <Logo />
          </Link>
          <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
            {NAV.map((n) => (
              <NavLink key={n.href} href={n.href} className="pill-quiet min-h-10 px-3.5 aria-[current=page]:text-ink aria-[current=page]:underline aria-[current=page]:decoration-accent aria-[current=page]:decoration-[3px] aria-[current=page]:underline-offset-[0.45em]">
                {n.label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <form action="/search" role="search" aria-label="Catalog" className="hidden lg:block">
              <label htmlFor="header-q" className="sr-only">Search books</label>
              <input id="header-q" name="q" type="search" placeholder="Title, author or ISBN" className="field min-h-10 w-64" />
            </form>
            <Link href="/search" className="pill-quiet min-h-10 px-3 lg:hidden" aria-label="Search">
              <Search className="size-5" aria-hidden />
            </Link>
            {user ? (
              <details className="relative">
                <summary aria-label="Account menu" className="pill-ghost min-h-10 cursor-pointer list-none px-4 [&::-webkit-details-marker]:hidden">
                  <span aria-hidden className="grid size-6 place-items-center rounded-full bg-accent text-xs font-black text-accent-ink">
                    {user.display_name.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="hidden max-w-40 truncate sm:inline">{user.display_name}</span>
                </summary>
                <div className="absolute right-0 z-30 mt-2 w-56 rounded-2xl border-2 border-line bg-surface p-2 shadow-[0_12px_32px_-12px_rgb(0_0_0/0.4)]">
                  {[
                    [`/u/${user.username}`, "Profile"],
                    ["/stats", "Reading stats"],
                    [`/u/${user.username}/year/${new Date().getFullYear()}`, "Year in review"],
                    ["/import", "Import a library"],
                    ["/settings", "Settings and API"],
                  ].map(([href, label]) => (
                    <Link key={href} href={href} className="block rounded-xl px-3 py-2.5 font-semibold text-ink hover:bg-surface-2">
                      {label}
                    </Link>
                  ))}
                  <form action="/auth/signout" method="post">
                    <button className="block w-full rounded-xl px-3 py-2.5 text-left font-semibold text-ink-2 hover:bg-surface-2">Sign out</button>
                  </form>
                </div>
              </details>
            ) : (
              <>
                <Link href="/login" className="pill-quiet min-h-10 px-3.5">Sign in</Link>
                <Link href="/signup" className="pill-ink min-h-10 hidden px-4 sm:inline-flex">Join</Link>
              </>
            )}
          </div>
        </div>
      </header>
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 border-t-2 border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden">
        <ul className="grid grid-cols-5">
          {[
            { href: "/", label: "Home", Icon: Home },
            { href: "/discover", label: "Discover", Icon: Compass },
            { href: "/library", label: "Library", Icon: Library },
            { href: "/clubs", label: "Clubs", Icon: Users },
            { href: "/swap", label: "Swap", Icon: BookOpen },
          ].map(({ href, label, Icon }) => (
            <li key={href}>
              <NavLink href={href} exact={href === "/"} className="flex min-h-14 flex-col items-center justify-center gap-0.5 text-[0.7rem] font-bold text-ink-3 aria-[current=page]:text-accent">
                <Icon className="size-5" aria-hidden strokeWidth={2.25} />
                {label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
