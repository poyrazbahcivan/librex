import "server-only";
import { db } from "./db";

export type Post = {
  id: number;
  username: string;
  display_name: string;
  page: number | null;
  body: string;
  is_spoiler: number;
  created_at: number;
  mine: number;
};

export type Gate = { visible: Post[]; locked: { page: number; count: number }[]; lockedTotal: number };

/**
 * Spoiler gating. A post pinned to page P is visible only to readers whose progress is at least P
 * (or who finished the book). Locked posts are never sent to the browser: only their page and count are.
 */
export function discussion(workId: string, viewer: { id: number; progress: number; finished: boolean } | null, clubId: number | null = null): Gate {
  const reach = viewer ? (viewer.finished ? Number.MAX_SAFE_INTEGER : viewer.progress) : 0;
  const clubSql = clubId === null ? "p.club_id IS NULL" : "p.club_id = ?";
  const args: unknown[] = clubId === null ? [workId] : [workId, clubId];
  const visible = db
    .prepare(
      `SELECT p.id, u.username, u.display_name, p.page, p.body, p.is_spoiler, p.created_at, (p.user_id = ?) AS mine
       FROM posts p JOIN users u ON u.id = p.user_id
       WHERE p.work_id = ? AND ${clubSql} AND (p.page IS NULL OR p.page <= ? OR p.user_id = ?)
         AND (u.is_demo = 0 OR u.id = ?)
       ORDER BY coalesce(p.page, 0), p.created_at LIMIT 300`
    )
    .all(viewer?.id ?? -1, ...args, reach, viewer?.id ?? -1, viewer?.id ?? -1) as Post[];
  const locked = db
    .prepare(
      `SELECT p.page, count(*) AS count FROM posts p JOIN users u ON u.id = p.user_id
       WHERE p.work_id = ? AND ${clubSql} AND p.page > ? AND p.user_id <> ? AND u.is_demo = 0
       GROUP BY p.page ORDER BY p.page`
    )
    .all(...args, reach, viewer?.id ?? -1) as { page: number; count: number }[];
  return { visible, locked, lockedTotal: locked.reduce((s, l) => s + l.count, 0) };
}
