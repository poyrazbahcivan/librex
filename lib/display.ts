// Shapes data for small devices (the ESP32 e-ink display in hardware/). Pure: unit-tested.

/** Folds text to printable ASCII, because e-paper bitmap fonts have no accents or curly quotes. */
export function asciiFold(s: string, max = 60): string {
  const out = s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\u2018\u2019\u201a\u2032]/g, "'")
    .replace(/[\u201c\u201d\u201e\u2033]/g, '"')
    .replace(/[\u2010-\u2015]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/[^\x20-\x7e]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return out.length > max ? out.slice(0, max - 3).trimEnd() + "..." : out;
}

/** Where an even pace through the year would put you today (0..target). */
export function expectedByToday(target: number, now: Date): number {
  const y = now.getUTCFullYear();
  const start = Date.UTC(y, 0, 1);
  const frac = (now.getTime() - start) / (Date.UTC(y + 1, 0, 1) - start);
  return Math.round(target * frac * 10) / 10;
}

export type DisplayBook = { title: string; author: string; page: number; pages: number };
export type DisplayPayload = {
  v: 1;
  name: string;
  reading: DisplayBook[];
  goal: { kind: "books" | "pages"; target: number; done: number; expected: number } | null;
  refresh_s: number;
};

export function displayPayload(
  name: string,
  reading: { title: string; authors: string; progress: number; pages: number | null }[],
  goal: { kind: "books" | "pages"; target: number } | null,
  done: { books: number; pages: number },
  now: Date
): DisplayPayload {
  return {
    v: 1,
    name: asciiFold(name, 24),
    reading: reading.slice(0, 3).map((b) => ({
      title: asciiFold(b.title, 48),
      author: asciiFold(b.authors.split(",")[0] ?? "", 32),
      page: Math.max(0, b.progress),
      pages: Math.max(b.pages ?? 0, b.progress, 1),
    })),
    goal: goal ? { kind: goal.kind, target: goal.target, done: goal.kind === "books" ? done.books : done.pages, expected: expectedByToday(goal.target, now) } : null,
    // E-paper refreshes are slow and visible: once every 30 minutes is plenty.
    refresh_s: 1800,
  };
}

// Panel geometry, mirrored from hardware/librex-eink/include/layout.h so the web preview matches the device.
export const PANEL = { W: 400, H: 300, MARGIN: 16, LINE_X0: 24, LINE_X1: 376, TITLE_DY: 17, AUTHOR_DY: 33, LINE_DY: 48, DOT_R: 7, HALO_R: 10 } as const;

export function dotX(x0: number, x1: number, page: number, pages: number): number {
  if (pages <= 0 || x1 <= x0) return x0;
  return x0 + Math.round(Math.min(1, Math.max(0, page / pages)) * (x1 - x0));
}

export function bookTop(i: number, n: number, hasGoal: boolean): number {
  const top = 44, bottom = hasGoal ? PANEL.H - 74 : PANEL.H - 8;
  const count = Math.min(3, Math.max(1, n));
  return top + Math.min(count - 1, Math.max(0, i)) * Math.floor((bottom - top) / count);
}

export function paceText(done: number, expected: number): string {
  const d = Math.trunc(done - expected);
  return d === 0 ? "on pace" : `${Math.abs(d)} ${d > 0 ? "ahead" : "behind"}`;
}
