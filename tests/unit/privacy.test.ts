import { beforeAll, expect, it } from "vitest";
import { db } from "@/lib/server/db";
import { communityRating, goalFor, library, reviewsFor, statusCounts } from "@/lib/server/queries";
import { readingStats } from "@/lib/server/stats";
import { createDemoUser, purgeExpiredDemos } from "@/lib/server/demo";
import { exportUser } from "@/lib/server/export";

let id: number;
beforeAll(() => {
  id = Number(db.prepare("INSERT INTO users (username,display_name) VALUES ('privacy_test','Reader')").run().lastInsertRowid);
  db.exec("INSERT INTO works (id,title,pages) VALUES ('OL900W','Private book',300)");
  db.prepare(`INSERT INTO reading (user_id,work_id,status,rating,progress,review,is_private,finished_at)
    VALUES (?, 'OL900W','read',4.25,300,'Hidden review',1,unixepoch('2025-05-05'))`).run(id);
});

it("keeps a hidden book in the owner's library and export", () => {
  expect(library(id)).toHaveLength(1);
  expect(exportUser(id).library[0]).toMatchObject({ id: "OL900W", is_private: 1 });
  expect(reviewsFor("OL900W", id)).toHaveLength(1);
  expect(readingStats(id, 2025).pages).toBe(300);
});

it("excludes hidden activity from public rows, aggregates and yearly reports", () => {
  expect(library(id, "read", undefined, true)).toEqual([]);
  expect(statusCounts(id, true).read).toBe(0);
  expect(communityRating("OL900W").count).toBe(0);
  expect(reviewsFor("OL900W", null)).toEqual([]);
  expect(goalFor(id, 2025, true).done.pages).toBe(0);
  expect(readingStats(id, 2025, true).finished).toEqual([]);
});

it("purges expired demos while retaining active accounts and their shelves", () => {
  const expired = createDemoUser(db, Date.now() - 2 * 86400000);
  const active = createDemoUser(db);
  expect(purgeExpiredDemos(db)).toBe(1);
  const shelf = db.prepare("SELECT name FROM shelves WHERE user_id = ?");
  expect(shelf.get(expired)).toBeUndefined();
  expect(shelf.get(active)).toBeDefined();
  expect(library(id)).toHaveLength(1);
});
