import { ImageResponse } from "next/og";
import { getBook } from "@/lib/server/queries";
import { coverDataUrl, OG, ogFonts, OgLine } from "@/lib/server/og";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const b = /^OL\d{1,10}W$/.test(id) ? getBook(id) : null;
  if (!b) return new Response("Not found", { status: 404 });
  const cover = coverDataUrl(b.cover_id);
  return new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", background: OG.ground, padding: 72, fontFamily: "Overpass", gap: 64 }}>
        {cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={cover} width={300} height={450} style={{ borderRadius: 12, objectFit: "cover", boxShadow: "0 20px 40px -20px rgba(0,0,0,.5)" }} alt="" />
        ) : null}
        <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "space-between" }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: b.title.length > 40 ? 58 : 76, fontWeight: 900, color: OG.ink, lineHeight: 1.02, letterSpacing: -2 }}>{b.title}</div>
            <div style={{ fontSize: 36, fontWeight: 500, color: OG.ink3, marginTop: 18 }}>{b.authors}</div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
            <OgLine frac={0.42} />
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 30, color: OG.ink }}>
              <span style={{ fontWeight: 900 }}>Librex</span>
              <span style={{ fontWeight: 500, color: OG.ink3 }}>{b.pages ? `${b.pages} pages` : ""}{b.first_year ? ` · ${b.first_year}` : ""}</span>
            </div>
          </div>
        </div>
      </div>
    ),
    { width: 1200, height: 630, fonts: ogFonts(), headers: { "Cache-Control": "public, max-age=86400" } }
  );
}
