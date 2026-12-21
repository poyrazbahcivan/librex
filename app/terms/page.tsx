import type { Metadata } from "next";

export const metadata: Metadata = { title: "Terms" };

export default function Terms() {
  return (
    <div className="wrap py-10 sm:py-14">
      <h1 className="text-3xl font-black sm:text-4xl">Terms</h1>
      <div className="prose-lx mt-8">
        <p>Librex is a free personal project, offered as is, with no guarantee of uptime or that data will be kept forever. Export your data if it matters to you.</p>
        <p>Be decent. No harassment, spam, hate, or posting other people&apos;s personal information. Mark spoilers. Do not paste whole chapters as highlights. Accounts that break these rules can be removed.</p>
        <p>Swap shelf: swaps are arranged between readers. Librex does not handle books, shipping or money and is not responsible for what happens in a swap. Meet in public places and never share an address before you trust the other person.</p>
        <p>Book metadata and covers come from Open Library and remain subject to their terms. You keep the rights to what you write; you allow Librex to show it on the site and through the API according to your privacy settings.</p>
      </div>
    </div>
  );
}
