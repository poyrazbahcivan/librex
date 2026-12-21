import type { Metadata } from "next";
import { Scanner } from "@/components/scanner";

export const metadata: Metadata = { title: "Scan a barcode" };

export default function Scan() {
  return (
    <div className="wrap max-w-2xl py-10 sm:py-14">
      <h1 className="text-3xl font-black sm:text-4xl">Scan a barcode</h1>
      <p className="mt-3 text-ink-2">Point your camera at the barcode on the back cover. The video stays on your device; only the number it reads is sent.</p>
      <div className="mt-8"><Scanner /></div>
    </div>
  );
}
