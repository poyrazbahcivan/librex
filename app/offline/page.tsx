import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Offline", robots: { index: false } };

export default function Offline() {
  return (
    <div className="wrap max-w-xl py-20">
      <svg viewBox="0 0 300 40" className="h-10 w-72" aria-hidden>
        <line x1="10" y1="20" x2="290" y2="20" stroke="var(--line-muted)" strokeWidth="7" strokeLinecap="round" strokeDasharray="2 14" />
        <circle cx="150" cy="20" r="11" fill="var(--accent)" stroke="var(--surface)" strokeWidth="4" />
      </svg>
      <h1 className="mt-6 text-4xl font-black">You are offline.</h1>
      <p className="mt-3 text-ink-2">Pages you opened recently, like your library and the books in it, still work. Changes need a connection.</p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Link href="/library" className="pill-ink">Library</Link>
        <Link href="/" className="pill-ghost">Home</Link>
      </div>
    </div>
  );
}
