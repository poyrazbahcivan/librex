import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacy" };

export default function Privacy() {
  return (
    <div className="wrap py-10 sm:py-14">
      <h1 className="text-3xl font-black sm:text-4xl">Privacy</h1>
      <div className="prose-lx mt-8">
        <p>Librex keeps what you put into it and nothing else. There are no ads, no analytics, no third-party scripts and no tracking pixels. The site sets one cookie, which keeps you signed in.</p>
        <p>What is stored: your username, name, email, a scrypt hash of your password (never the password), your library, ratings, reviews, highlights, posts, votes, clubs, swap offers and messages, and API keys as SHA-256 hashes.</p>
        <p>A private profile hides your profile, reviews and highlights. Hiding one book removes its activity and review from public views. Posts, lists, shared passages, club membership and swap activity have separate audiences. Joining a club shares your progress with its visitors unless you hide that book. Content warnings, mood, pace and spice votes count toward a book&apos;s totals without your name. Swap messages are visible only to the two people in the swap.</p>
        <p>Recommendations are computed on our own server by a small open model. Your reading is never sent to an AI company. Book data and covers are fetched from Open Library by the server and cached, so your browser never contacts them.</p>
        <p>Imports retain a match report after the original file is discarded. For missing books the server may send the ISBN or title and author to Open Library. Barcode scans are decoded on your device; only the ISBN number is sent.</p>
        <p>Your rights: download your account as JSON or your library as CSV, and delete your account with one form in Settings. Deletion is immediate and removes your data from the live database. Demo accounts expire after 24 hours and are purged during daily cleanup or when the next demo starts.</p>
        <p>The service runs on a single server operated by Poyraz Bahcivan.</p>
      </div>
    </div>
  );
}
