import type { Metadata, Viewport } from "next";
import "./globals.css";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { SwRegister } from "@/components/sw-register";

const SITE = process.env.LIBREX_URL ?? "https://lr.poyraz.us";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: "Librex: track what you read, talk without spoilers", template: "%s · Librex" },
  description:
    "A reading tracker that draws each book as a line. Log progress, find your next book by mood, and discuss without spoilers. Real Open Library data, no ads, no trackers.",
  openGraph: { siteName: "Librex", type: "website" },
  twitter: { card: "summary_large_image" },
  icons: { icon: "/icon.svg", apple: "/icons/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "Librex", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#141917" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <SiteHeader />
        <main id="main">{children}</main>
        <SiteFooter />
        <SwRegister />
      </body>
    </html>
  );
}
