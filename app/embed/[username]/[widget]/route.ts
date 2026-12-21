import { goalFor, library, userByName } from "@/lib/server/queries";

// Embeddable SVG badges: <img src="https://lr.poyraz.us/embed/<username>/reading.svg">.
// Public profiles only. Images cannot load web fonts, so they fall back to system sans.
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);
const FONT = "Overpass, -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif";

function line(x: number, y: number, w: number, frac: number, dark: boolean) {
  const ink = dark ? "#e6eae8" : "#121614", acc = dark ? "#3fd68e" : "#00804a", surf = dark ? "#141917" : "#ffffff";
  const px = x + Math.max(0, Math.min(1, frac)) * w;
  return `<line x1="${x}" y1="${y}" x2="${x + w}" y2="${y}" stroke="${ink}" stroke-width="5" stroke-linecap="round"/>
  <line x1="${x}" y1="${y}" x2="${px}" y2="${y}" stroke="${acc}" stroke-width="5" stroke-linecap="round"/>
  <circle cx="${x + w}" cy="${y}" r="6" fill="${surf}" stroke="${ink}" stroke-width="3.5"/>
  <circle cx="${px}" cy="${y}" r="7.5" fill="${acc}" stroke="${surf}" stroke-width="3"/>`;
}

export async function GET(req: Request, { params }: { params: Promise<{ username: string; widget: string }> }) {
  const { username, widget } = await params;
  const u = userByName(username);
  if (!u || u.is_private || u.is_demo) return new Response("Not found", { status: 404 });
  const dark = new URL(req.url).searchParams.get("theme") === "dark";
  const bg = dark ? "#0d1110" : "#f6f7f5", ink = dark ? "#f0f3f1" : "#121614", ink3 = dark ? "#9ba5a0" : "#59635f", rule = dark ? "#29312e" : "#d6dbd8";
  let body = "";
  let h = 0;
  const W = 420;
  if (widget === "reading.svg") {
    const books = library(u.id, "reading", undefined, true).slice(0, 3);
    h = 48 + Math.max(1, books.length) * 62;
    body = `<text x="20" y="32" font-size="14" font-weight="800" fill="${ink}">${esc(u.display_name)} is reading</text>`;
    if (!books.length) body += `<text x="20" y="72" font-size="13" fill="${ink3}">Nothing on the line right now.</text>`;
    books.forEach((b, i) => {
      const y = 62 + i * 62;
      const frac = b.pages ? b.progress / b.pages : 0;
      body += `<text x="20" y="${y}" font-size="13" font-weight="700" fill="${ink}">${esc(clip(b.title, 44))}</text>
      <text x="${W - 20}" y="${y}" font-size="12" text-anchor="end" fill="${ink3}">${b.pages ? `p. ${b.progress} of ${b.pages}` : `p. ${b.progress}`}</text>
      ${line(26, y + 22, W - 60, frac, dark)}`;
    });
  } else if (widget === "goal.svg") {
    const year = new Date().getFullYear();
    const g = goalFor(u.id, year, true);
    if (!g.goal) return new Response("No goal set", { status: 404 });
    const v = g.goal.kind === "books" ? g.done.books : g.done.pages;
    h = 96;
    body = `<text x="20" y="32" font-size="14" font-weight="800" fill="${ink}">${esc(u.display_name)}'s ${year} goal</text>
    <text x="${W - 20}" y="32" font-size="13" text-anchor="end" fill="${ink3}">${v} of ${g.goal.target} ${g.goal.kind}</text>
    ${line(26, 64, W - 60, v / g.goal.target, dark)}`;
  } else {
    return new Response("Unknown widget", { status: 404 });
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${h}" viewBox="0 0 ${W} ${h}" font-family="${FONT}" role="img" aria-label="${esc(u.display_name)} on Librex">
<rect x="1" y="1" width="${W - 2}" height="${h - 2}" rx="14" fill="${bg}" stroke="${rule}" stroke-width="2"/>${body}</svg>`;
  return new Response(svg, { headers: { "Content-Type": "image/svg+xml; charset=utf-8", "Cache-Control": "private, no-store", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors *" } });
}
