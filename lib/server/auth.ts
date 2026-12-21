import "server-only";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import { db } from "./db";
import { sha256, token } from "./crypto";

export const SESSION_COOKIE = "lx_session";
const SESSION_DAYS = 30;

export type SessionUser = {
  id: number;
  username: string;
  display_name: string;
  is_demo: number;
  expires_at: number | null;
};

export async function createSession(userId: number) {
  const t = token();
  const expires = Math.floor(Date.now() / 1000) + SESSION_DAYS * 86400;
  db.prepare("INSERT INTO sessions (id_hash, user_id, expires_at) VALUES (?, ?, ?)").run(sha256(t), userId, expires);
  (await cookies()).set(SESSION_COOKIE, t, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_DAYS * 86400,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const t = jar.get(SESSION_COOKIE)?.value;
  if (t) db.prepare("DELETE FROM sessions WHERE id_hash = ?").run(sha256(t));
  jar.delete(SESSION_COOKIE);
}

// Cached per request, so every component can call it freely.
export const currentUser = cache(async (): Promise<SessionUser | null> => {
  const t = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!t || t.length > 100) return null;
  const now = Math.floor(Date.now() / 1000);
  const u = db
    .prepare(
      `SELECT u.id, u.username, u.display_name, u.is_demo, u.expires_at
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.id_hash = ? AND s.expires_at > ? AND (u.expires_at IS NULL OR u.expires_at > ?)`
    )
    .get(sha256(t), now, now) as SessionUser | undefined;
  return u ?? null;
});

export async function requireUser(): Promise<SessionUser> {
  const u = await currentUser();
  if (!u) throw new AuthError();
  return u;
}

export class AuthError extends Error {
  constructor() {
    super("Sign in to do that.");
  }
}

// Client IP as seen through the Cloudflare tunnel. The app only listens on 127.0.0.1,
// so the tunnel is the only thing that can set these headers.
export async function clientIp() {
  const h = await headers();
  return h.get("cf-connecting-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
}
