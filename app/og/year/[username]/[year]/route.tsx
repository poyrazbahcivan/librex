import { ImageResponse } from "next/og";
import { getCards, userByName } from "@/lib/server/queries";
import { readingStats } from "@/lib/server/stats";
import { coverDataUrl, OG, ogFonts, OgLine } from "@/lib/server/og";
import { currentUser } from "@/lib/server/auth";

export async function GET(_: Request, { params }: { params: Promise<{ username: string; year: string }> }) {
  const { username, year: y } = await params;
  const year = Number(y);
  const u = userByName(username);
  if (!u || !Number.isInteger(year) || year < 1900 || year > 2100) return new Response("Not found", { status: 404 });
  if (u.is_private || u.is_demo) {
    const viewer = await currentUser();
    if (viewer?.id !== u.id) return new Response("Not found", { status: 404 });
  }
  const s = readingStats(u.id, year, true);
  const covers = getCards(s.finished.map((b) => b.work_id).slice(-10)).map((c) => coverDataUrl(c.cover_id)).filter(Boolean) as string[];
  const now = new Date();
  const frac = year < now.getFullYear() ? 1 : (now.getTime() - Date.UTC(year, 0, 1)) / (Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1));
  return new ImageResponse(
    (
      <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", background: OG.ground, padding: 72, fontFamily: "Overpass", justifyContent: "space-between" }}>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 32, fontWeight: 500, color: OG.ink3 }}>{u.display_name}</div>
          <div style={{ fontSize: 96, fontWeight: 900, color: OG.ink, letterSpacing: -3, lineHeight: 1 }}>{`${year} in books`}</div>
          <div style={{ fontSize: 40, fontWeight: 500, color: OG.ink, marginTop: 18 }}>
            {`${s.books} books · ${s.pages.toLocaleString("en-US")} pages${s.avgRating ? ` · ${s.avgRating.toFixed(1)} average` : ""}`}
          </div>
        </div>
        <div style={{ display: "flex", gap: 14 }}>
          {covers.map((c, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={i} src={c} width={92} height={138} style={{ borderRadius: 6, objectFit: "cover" }} alt="" />
          ))}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <OgLine frac={Math.max(0, Math.min(1, frac))} />
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 28 }}>
            <span style={{ fontWeight: 900, color: OG.ink }}>Librex</span>
            <span style={{ fontWeight: 500, color: OG.ink3 }}>{`Jan to Dec ${year}`}</span>
          </div>
        </div>
      </div>
    ),
    { width: 1200, height: 630, fonts: ogFonts(), headers: { "Cache-Control": "private, no-store" } }
  );
}
