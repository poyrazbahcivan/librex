/** One book's line with the club's checkpoints as stations and every member as a dot at their page. */
export function ClubLine({ pages, checkpoints, members, meId }: { pages: number; checkpoints: { seq: number; until_page: number; due_date: string }[]; members: { id: number; display_name: string; progress: number }[]; meId: number | null }) {
  const total = Math.max(1, pages);
  const pct = (p: number) => `${(Math.min(p, total) / total) * 100}%`;
  const fmt = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const today = new Date().toISOString().slice(0, 10);
  // Members at nearly the same page stack upward instead of overlapping.
  const sorted = [...members].sort((a, b) => a.progress - b.progress);
  const lanes: number[] = [];
  const placed = sorted.map((m) => {
    let lane = 0;
    while (lanes[lane] !== undefined && m.progress - lanes[lane] < total * 0.045) lane++;
    lanes[lane] = m.progress;
    return { ...m, lane };
  });
  const height = 70 + Math.max(0, ...placed.map((p) => p.lane)) * 34;
  return (
    <div className="relative mx-4 mt-4" style={{ height: height + 70 }} role="img" aria-label={`Club progress: ${members.map((m) => `${m.display_name} on page ${m.progress}`).join(", ")}`}>
      <div className="absolute inset-x-0 h-[7px] rounded-full bg-line" style={{ top: height }} />
      {[{ seq: 0, until_page: 0, due_date: "" }, ...checkpoints, { seq: 999, until_page: total, due_date: "" }].map((c) => (
        <div key={c.seq} className="absolute -translate-x-1/2" style={{ left: pct(c.until_page), top: height - 7 }}>
          <span className={`block size-5 rounded-full border-4 bg-surface ${c.due_date && c.due_date < today ? "border-accent" : "border-line"}`} />
          {c.due_date && (
            <span className="absolute left-1/2 top-7 -translate-x-1/2 whitespace-nowrap text-center text-xs">
              <span className="tnum block font-mono font-semibold text-ink-3">p. {c.until_page}</span>
              <span className="block font-bold">{fmt(c.due_date)}</span>
            </span>
          )}
        </div>
      ))}
      {placed.map((m) => (
        <span
          key={m.id}
          title={`${m.display_name}: page ${m.progress}`}
          className={`absolute grid size-8 -translate-x-1/2 place-items-center rounded-full border-[3px] border-surface text-xs font-black ${m.id === meId ? "bg-accent text-accent-ink shadow-[0_0_0_2px_var(--accent)]" : "bg-ink text-ground"}`}
          style={{ left: pct(m.progress), top: height - 12 - m.lane * 34 - 1 }}
        >
          {m.display_name.slice(0, 1).toUpperCase()}
        </span>
      ))}
    </div>
  );
}
