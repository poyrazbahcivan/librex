// Renders the app icons from public/icon.svg. Run once after changing the mark: node scripts/make-icons.mjs
import sharp from "sharp";
import fs from "node:fs";

const svg = fs.readFileSync("public/icon.svg");
// Maskable icons need the mark inside the central 80% safe zone, so pad it on the ink background.
const maskable = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" fill="#121614"/><g transform="translate(4 4)">${svg.toString().trim().replace(/^<svg[^>]*>|<\/svg>$/g, "").replace('rx="8"', 'rx="0"')}</g></svg>`
);
for (const size of [192, 512]) {
  await sharp(svg, { density: 1200 }).resize(size, size).png().toFile(`public/icons/icon-${size}.png`);
  await sharp(maskable, { density: 1200 }).resize(size, size).png().toFile(`public/icons/maskable-${size}.png`);
}
await sharp(svg, { density: 1200 }).resize(180, 180).flatten({ background: "#121614" }).png().toFile("public/icons/apple-touch-icon.png");
console.log("icons written");
