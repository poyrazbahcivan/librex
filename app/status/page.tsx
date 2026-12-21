import type { Metadata } from "next";
import { health } from "@/lib/server/health";

export const metadata: Metadata = { title: "Status" };
export const dynamic = "force-dynamic";

export default function Status() {
  const h = health();
  const rows: [string, string][] = [
    ["Version", h.version],
    ["Up for", h.uptime_s > 86400 ? `${Math.floor(h.uptime_s / 86400)} days` : h.uptime_s > 3600 ? `${Math.floor(h.uptime_s / 3600)} hours` : `${Math.floor(h.uptime_s / 60)} minutes`],
    ["Median search time (5 sample queries, measured now)", `${h.search_median_ms} ms`],
    ["Database round trip", `${h.db_ms} ms`],
    ["Database size", `${h.db_mb} MB`],
    ["Books in catalog", h.catalog.books.toLocaleString("en-US")],
    ["ISBNs indexed", h.catalog.isbns.toLocaleString("en-US")],
    ["Books with embeddings", h.catalog.vectors.toLocaleString("en-US")],
    ["Server memory", `${h.memory_mb} MB`],
    ["Runtime", `Node ${h.node}, SQLite ${h.sqlite}`],
  ];
  return (
    <div className="wrap max-w-3xl py-10 sm:py-14">
      <h1 className="text-3xl font-black sm:text-4xl">Status</h1>
      <p className="mt-3 flex items-center gap-2 text-lg font-bold"><span aria-hidden className="size-3 rounded-full bg-accent" /> All systems working</p>
      <dl className="mt-8 divide-y-2 divide-rule border-y-2 border-rule">
        {rows.map(([k, v]) => (
          <div key={k} className="flex flex-wrap justify-between gap-2 py-3">
            <dt className="text-ink-2">{k}</dt>
            <dd className="tnum font-mono font-semibold">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-sm text-ink-3">Machine-readable: <a className="underline" href="/healthz">/healthz</a></p>
    </div>
  );
}
