import { beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/server/db";
import { discussion } from "@/lib/server/discussion";

// Runs against a fresh database (vitest.config.ts sets LIBREX_DB to a temp file).
let reader = 0, writer = 0, demo = 0, club = 0;
const W = "OL1W";

beforeAll(() => {
  db.prepare("INSERT INTO works (id, title, pages, source) VALUES (?, 'Test Book', 400, 'test')").run(W);
  const add = (name: string, isDemo = 0) => Number(db.prepare("INSERT INTO users (username, display_name, is_demo) VALUES (?, ?, ?)").run(name, name, isDemo).lastInsertRowid);
  reader = add("reader");
  writer = add("writer");
  demo = add("demo", 1);
  club = Number(db.prepare("INSERT INTO clubs (slug, name, owner_id, work_id) VALUES ('c', 'C', ?, ?)").run(writer, W).lastInsertRowid);
  const post = (user: number, page: number | null, body: string, clubId: number | null = null) =>
    db.prepare("INSERT INTO posts (user_id, work_id, club_id, page, body) VALUES (?, ?, ?, ?, ?)").run(user, W, clubId, page, body);
  post(writer, null, "general");
  post(writer, 50, "early");
  post(writer, 300, "late twist");
  post(writer, 300, "late twist again");
  post(demo, 10, "demo post");
  post(writer, 20, "club only", club);
});

describe("spoiler gating", () => {
  it("a reader on page 100 sees posts up to page 100, and only counts beyond it", () => {
    const g = discussion(W, { id: reader, progress: 100, finished: false });
    expect(g.visible.map((p) => p.body)).toEqual(["general", "early"]);
    expect(g.locked).toEqual([{ page: 300, count: 2 }]);
    expect(JSON.stringify(g)).not.toContain("twist");
  });
  it("finishing the book unlocks everything", () => {
    expect(discussion(W, { id: reader, progress: 0, finished: true }).visible).toHaveLength(4);
  });
  it("signed-out visitors see only general posts", () => {
    const g = discussion(W, null);
    expect(g.visible.map((p) => p.body)).toEqual(["general"]);
    expect(g.lockedTotal).toBe(3);
  });
  it("authors always see their own posts", () => {
    expect(discussion(W, { id: writer, progress: 0, finished: false }).visible.map((p) => p.body)).toContain("late twist");
  });
  it("demo accounts never appear in public discussion", () => {
    expect(discussion(W, { id: reader, progress: 400, finished: false }).visible.map((p) => p.body)).not.toContain("demo post");
  });
  it("club posts stay in the club", () => {
    expect(discussion(W, { id: reader, progress: 400, finished: false }).visible.map((p) => p.body)).not.toContain("club only");
    expect(discussion(W, { id: reader, progress: 400, finished: false }, club).visible.map((p) => p.body)).toEqual(["club only"]);
  });
});
