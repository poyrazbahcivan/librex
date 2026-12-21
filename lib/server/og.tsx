import "server-only";
import fs from "node:fs";
import path from "node:path";

const dir = path.join(process.cwd(), "assets", "og");
let fonts: { name: string; data: Buffer; weight: 500 | 900; style: "normal" }[] | null = null;
export function ogFonts() {
  fonts ??= [
    { name: "Overpass", data: fs.readFileSync(path.join(dir, "overpass-latin-500-normal.woff")), weight: 500, style: "normal" },
    { name: "Overpass", data: fs.readFileSync(path.join(dir, "overpass-latin-900-normal.woff")), weight: 900, style: "normal" },
  ];
  return fonts;
}

export function coverDataUrl(coverId: number | null): string | null {
  if (!coverId) return null;
  const file = path.join(process.env.LIBREX_COVERS ?? path.join(process.cwd(), "data", "covers"), `${coverId}-M.jpg`);
  try {
    return `data:image/jpeg;base64,${fs.readFileSync(file).toString("base64")}`;
  } catch {
    return null;
  }
}

export const OG = { ground: "#f6f7f5", ink: "#121614", ink3: "#59635f", accent: "#00804a", surface: "#ffffff" };

/** The brand line used at the bottom of every share image. */
export function OgLine({ frac }: { frac: number }) {
  return (
    <div style={{ display: "flex", position: "relative", width: "100%", height: 40, alignItems: "center" }}>
      <div style={{ position: "absolute", left: 0, right: 0, height: 10, borderRadius: 10, background: OG.ink }} />
      <div style={{ position: "absolute", left: 0, width: `${frac * 100}%`, height: 10, borderRadius: 10, background: OG.accent }} />
      <div style={{ position: "absolute", right: -4, width: 36, height: 36, borderRadius: 36, background: OG.surface, border: `8px solid ${OG.ink}` }} />
      <div style={{ position: "absolute", left: `${frac * 100}%`, marginLeft: -20, width: 40, height: 40, borderRadius: 40, background: OG.accent, border: `8px solid ${OG.surface}` }} />
    </div>
  );
}
