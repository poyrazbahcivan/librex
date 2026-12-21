// Text cleanup for Open Library data, shared by the seed script and on-demand imports.

export function cleanDescription(raw: unknown): string | null {
  let s = typeof raw === "string" ? raw : (raw as { value?: string } | null)?.value;
  if (!s) return null;
  s = s.replace(/\r/g, "");
  s = s.split(/\n-{3,}\s*\n/)[0];                 // drop "----" trailers (edition lists, sources)
  s = s.replace(/\(\[source\]\[\d+\]\)/gi, "");
  s = s.replace(/\[([^\]]+)\]\[\d+\]/g, "$1");    // [text][1]
  s = s.replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, "$1"); // [text](url)
  s = s.replace(/^\s*\[\d+\]:\s*\S+\s*$/gm, "");   // reference definitions
  s = s.replace(/https?:\/\/\S+/g, "");
  s = s.replace(/[*_]{1,2}([^*_]+)[*_]{1,2}/g, "$1"); // markdown emphasis (we never render italics)
  s = s.replace(/\s+—\s+|—/g, ", ");                // house style: no em dashes
  s = s.replace(/\n{3,}/g, "\n\n").trim();
  if (s.length < 40) return null;
  return s.length > 2400 ? s.slice(0, 2400).replace(/\s+\S*$/, "") + "…" : s;
}

const SUBJECT_DROP = /^(nyt:|award:|series:|collectionid:|in library|accessible book|protected daisy|lending library|large type|reading level|fiction, general|general|open library|overdrive|ebook|internet archive|new york times|staff picks|long now|place:|person:|time:)/i;

export function cleanSubjects(list: string[]): string[] {
  const out = new Map<string, string>();
  for (const raw of list) {
    if (!raw || raw.length > 40 || /[:=_\[\]]/.test(raw) || SUBJECT_DROP.test(raw)) continue;
    if (/\((imaginary|fictitious)/i.test(raw)) continue;
    const s = raw.toLowerCase().replace(/\s*,\s*fiction$/, "").replace(/\s+/g, " ").trim();
    if (s.length < 3 || s === "fiction" || /^\d/.test(s)) continue;
    if (!out.has(s)) out.set(s, s);
    if (out.size >= 14) break;
  }
  return [...out.values()];
}

export function slugify(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
}
