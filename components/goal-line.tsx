import Link from "next/link";
import { GoalForm } from "./goal-form";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * The yearly goal as a line from January to December. The dot is where you are; the hollow marker is
 * where you would be at an even pace, so the line shows trend as well as count.
 */
export function GoalLine({
  year,
  goal,
  done,
  readOnly = false,
}: {
  year: number;
  goal: { kind: "books" | "pages"; target: number } | null;
  done: { books: number; pages: number };
  readOnly?: boolean;
}) {
  if (!goal) {
    return readOnly ? null : (
      <div className="mt-4 max-w-lg">
        <p className="text-ink-2">Set a target for {year}, in books or pages.</p>
        <GoalForm year={year} />
      </div>
    );
  }
  const now = new Date();
  const start = Date.UTC(year, 0, 1);
  const end = Date.UTC(year + 1, 0, 1);
  const yearFrac = Math.min(1, Math.max(0, (now.getTime() - start) / (end - start)));
  const value = goal.kind === "books" ? done.books : done.pages;
  const frac = Math.min(1, value / goal.target);
  const expected = goal.target * yearFrac;
  const diff = value - expected;
  const unit = goal.kind === "books" ? "book" : "page";
  const pace =
    year !== now.getFullYear()
      ? value >= goal.target
        ? "Goal reached."
        : `Finished at ${value} of ${goal.target}.`
      : Math.abs(diff) < (goal.kind === "books" ? 0.5 : 25)
        ? "Right on pace."
        : diff > 0
          ? `${Math.round(diff)} ${unit}${Math.round(diff) === 1 ? "" : "s"} ahead of pace.`
          : `${Math.round(-diff)} ${unit}${Math.round(-diff) === 1 ? "" : "s"} behind pace.`;

  return (
    <div className="mt-4">
      <p className="text-lg">
        <span className="tnum font-black">{value.toLocaleString("en-US")}</span>
        <span className="text-ink-2"> of {goal.target.toLocaleString("en-US")} {goal.kind}.</span>{" "}
        <span className="font-semibold text-ink">{pace}</span>
      </p>
      <div className="relative mt-6 h-16" role="img" aria-label={`${value} of ${goal.target} ${goal.kind} read in ${year}. ${pace}`}>
        <div className="absolute inset-x-0 top-[22px] h-1.5 rounded-full bg-line" />
        <div className="absolute left-0 top-[22px] h-1.5 rounded-full bg-accent" style={{ width: `${frac * 100}%` }} />
        {MONTHS.map((m, i) => (
          <div key={m} className="absolute top-[17px] -translate-x-1/2" style={{ left: `${(i / 11.999) * 100}%` }}>
            <span className={`block size-4 rounded-full border-[3px] bg-surface ${i / 12 <= yearFrac && year === now.getFullYear() ? "border-line" : "border-line-muted"}`} />
            <span className={`mt-2 block text-center text-[0.7rem] font-semibold text-ink-3 ${i % 2 ? "max-sm:hidden" : ""}`}>{m}</span>
          </div>
        ))}
        {year === now.getFullYear() && (
          <span
            className="absolute top-[12px] size-6 -translate-x-1/2 rounded-full border-[3px] border-dashed border-ink bg-transparent"
            style={{ left: `${(Math.min(expected, goal.target) / goal.target) * 100}%` }}
            title="Even pace"
          />
        )}
        <span
          className="absolute top-[11px] size-7 -translate-x-1/2 rounded-full border-[5px] border-surface bg-accent shadow-[0_0_0_2px_var(--accent)]"
          style={{ left: `${frac * 100}%` }}
        />
      </div>
      {!readOnly && (
        <details className="mt-2 text-sm">
          <summary className="cursor-pointer font-semibold text-ink-3 hover:text-ink">Change goal</summary>
          <GoalForm year={year} goal={goal} />
        </details>
      )}
      <p className="sr-only">
        <Link href="/stats">See stats</Link>
      </p>
    </div>
  );
}
