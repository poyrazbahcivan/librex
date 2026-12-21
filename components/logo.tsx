/** Librex mark: a short line ending in a station with the reader's dot on it. */
export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <svg viewBox="0 0 44 20" className="h-5 w-11" aria-hidden>
        <line x1="3" y1="10" x2="34" y2="10" stroke="var(--line)" strokeWidth="5" strokeLinecap="round" />
        <line x1="3" y1="10" x2="20" y2="10" stroke="var(--accent)" strokeWidth="5" strokeLinecap="round" />
        <circle cx="34" cy="10" r="6.5" fill="var(--surface)" stroke="var(--line)" strokeWidth="4" />
        <circle cx="20" cy="10" r="5" fill="var(--accent)" />
      </svg>
      <span className="text-[1.35rem] font-black tracking-[-0.03em] text-ink">Librex</span>
    </span>
  );
}
