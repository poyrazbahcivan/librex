import Link from "next/link";

export default function NotFound() {
  return (
    <div className="wrap max-w-xl py-20">
      <svg viewBox="0 0 300 40" className="h-10 w-72" aria-hidden>
        <line x1="10" y1="20" x2="170" y2="20" stroke="var(--line)" strokeWidth="7" strokeLinecap="round" />
        <line x1="200" y1="20" x2="290" y2="20" stroke="var(--line-muted)" strokeWidth="7" strokeLinecap="round" strokeDasharray="2 14" />
        <circle cx="170" cy="20" r="11" fill="var(--accent)" stroke="var(--surface)" strokeWidth="4" />
      </svg>
      <h1 className="mt-6 text-4xl font-black">This line ends here.</h1>
      <p className="mt-3 text-ink-2">The page you wanted does not exist, or it is private.</p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Link href="/" className="pill-ink">Home</Link>
        <Link href="/search" className="pill-ghost">Search books</Link>
      </div>
    </div>
  );
}
