import fs from "node:fs/promises";
import path from "node:path";

// Serves book covers from our own disk. Visitors never contact a third party; a cover we have not
// cached yet is fetched once from Open Library by numeric id and kept.
const DIR = process.env.LIBREX_COVERS ?? path.join(process.cwd(), "data", "covers");
const inflight = new Map<string, Promise<Buffer | null>>();

async function fetchCover(name: string): Promise<Buffer | null> {
  if (process.env.LIBREX_OFFLINE === "1") return null;
  const res = await fetch(`https://covers.openlibrary.org/b/id/${name}.jpg`, {
    headers: { "User-Agent": "Librex/1.0 (self-hosted reading tracker)" },
    signal: AbortSignal.timeout(8000),
  }).catch(() => null);
  if (!res?.ok) return null;
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 1500) return null;
  await fs.mkdir(DIR, { recursive: true });
  await fs.writeFile(path.join(DIR, `${name}.jpg`), buf);
  return buf;
}

export async function GET(_req: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const m = /^(\d{1,12})-(M|L)\.jpg$/.exec(file);
  if (!m) return new Response("Not found", { status: 404 });
  const name = `${m[1]}-${m[2]}`;
  let buf: Buffer | null = await fs.readFile(path.join(DIR, `${name}.jpg`)).catch(() => null);
  if (!buf) {
    if (!inflight.has(name)) inflight.set(name, fetchCover(name).finally(() => inflight.delete(name)));
    buf = await inflight.get(name)!;
  }
  if (!buf) return new Response("Not found", { status: 404, headers: { "Cache-Control": "public, max-age=3600" } });
  return new Response(new Uint8Array(buf), {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=31536000, immutable" },
  });
}
