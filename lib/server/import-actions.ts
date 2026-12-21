"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "./db";
import { requireUser, AuthError } from "./auth";
import { rateLimit } from "./rate-limit";
import { insertRow, runImport, type Report } from "./importer";
import { ensureWork } from "./openlibrary";
import { parseLibraryCsv } from "@/lib/import";
import { workId as workIdSchema, type ActionState } from "./validate";

export async function importLibrary(_: ActionState, form: FormData): Promise<ActionState> {
  let id = 0;
  try {
    const u = await requireUser();
    if (!rateLimit(`import:${u.id}`, 5, 60 * 60_000).ok) return { error: "You have imported 5 times this hour. Try again later." };
    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) return { error: "Choose your export file first." };
    if (file.size > 8 * 1024 * 1024) return { error: "That file is over 8 MB. Goodreads exports are usually far smaller; check it is the right file." };
    let parsed;
    try {
      parsed = parseLibraryCsv(await file.text());
    } catch (e) {
      return { error: (e as Error).message };
    }
    if (parsed.rows.length > 5000) return { error: "Imports are limited to 5,000 books at a time." };
    id = (await runImport(u.id, parsed.source, parsed.rows, parsed.skipped)).id;
  } catch (e) {
    if (e instanceof AuthError) return { error: "Sign in to import." };
    throw e;
  }
  revalidatePath("/library");
  redirect(`/import/${id}`);
}

/** Confirms a probable match or fixes a miss by hand, then updates the stored report. */
export async function resolveRow(importId: number, line: number, picked: string): Promise<ActionState> {
  try {
    const u = await requireUser();
    const w = workIdSchema.parse(picked);
    if (!(await ensureWork(w))) return { error: "That book could not be found." };
    const row = db.prepare("SELECT report FROM imports WHERE id = ? AND user_id = ?").get(importId, u.id) as { report: string } | undefined;
    if (!row) return { error: "Unknown import." };
    const report = JSON.parse(row.report) as Report;
    const r = report.rows.find((x) => x.line === line);
    if (!r) return { error: "Unknown row." };
    if (r.match !== "probable" && r.match !== "none") return { error: "Already matched." };
    db.transaction(() => {
      report.shelves += insertRow(u.id, w, r.pending ?? {
        ...r, isbns: [], dateRead: null, dateAdded: null, pages: null, review: null, shelves: [],
      });
      delete r.pending;
      if (!r.work_id) report.unmatched--;
      else report.probable--;
      report.imported++;
      r.work_id = w;
      r.match = "sure";
      r.matched_title = db.prepare("SELECT title FROM works WHERE id = ?").pluck().get(w) as string;
      db.prepare("UPDATE imports SET report = ? WHERE id = ?").run(JSON.stringify(report), importId);
    })();
    revalidatePath("/library");
    revalidatePath(`/import/${importId}`);
    return { ok: true };
  } catch (e) {
    if (e instanceof AuthError) return { error: "Sign in first." };
    return { error: "Could not save that match." };
  }
}
