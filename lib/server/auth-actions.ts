"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "./db";
import { clientIp, createSession, currentUser, destroySession } from "./auth";
import { hashPassword, verifyPassword } from "./crypto";
import { rateLimit } from "./rate-limit";
import { email, fieldErrors, password, username, type ActionState } from "./validate";

const safeNext = (n: FormDataEntryValue | null) => {
  const s = typeof n === "string" ? n : "";
  return s.startsWith("/") && !s.startsWith("//") && !s.startsWith("/\\") ? s : "/";
};

export async function signup(_: ActionState, form: FormData): Promise<ActionState> {
  const ip = await clientIp();
  if (!rateLimit(`signup:${ip}`, 8, 60 * 60_000).ok) return { error: "Too many sign-ups from your network. Try again in an hour." };
  const parsed = z
    .object({ username, email, password, display_name: z.string().trim().min(1, "Enter a name.").max(40) })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return fieldErrors(parsed.error);
  const { username: u, email: e, password: p, display_name } = parsed.data;
  const taken = db.prepare("SELECT username = ? COLLATE NOCASE AS u, email = ? COLLATE NOCASE AS e FROM users WHERE username = ? OR email = ?").get(u, e, u, e) as
    | { u: number; e: number }
    | undefined;
  if (taken?.u) return { error: "Check the highlighted fields.", fields: { username: "That username is taken." } };
  if (taken?.e) return { error: "Check the highlighted fields.", fields: { email: "An account with this email exists. Sign in instead." } };

  const hash = await hashPassword(p);
  const demo = await currentUser();
  let userId: number;
  if (demo?.is_demo && form.get("keep_demo") === "on") {
    // Promote the demo account: the visitor keeps everything they logged while trying Librex.
    db.prepare("UPDATE users SET username = ?, email = ?, password_hash = ?, display_name = ?, is_demo = 0, expires_at = NULL WHERE id = ?").run(u, e, hash, display_name, demo.id);
    userId = demo.id;
  } else {
    userId = Number(db.prepare("INSERT INTO users (username, email, password_hash, display_name) VALUES (?, ?, ?, ?)").run(u, e, hash, display_name).lastInsertRowid);
  }
  db.prepare("DELETE FROM sessions WHERE user_id = ?").run(userId);
  await createSession(userId);
  redirect(safeNext(form.get("next")) === "/" ? "/library?welcome=1" : safeNext(form.get("next")));
}

export async function login(_: ActionState, form: FormData): Promise<ActionState> {
  const ip = await clientIp();
  const id = String(form.get("id") ?? "").trim().toLowerCase();
  if (!rateLimit(`login:${ip}`, 20, 15 * 60_000).ok || !rateLimit(`login-id:${id}`, 10, 15 * 60_000).ok)
    return { error: "Too many attempts. Wait 15 minutes and try again." };
  const user = db.prepare("SELECT id, password_hash FROM users WHERE (username = ? OR email = ?) AND is_demo = 0").get(id, id) as
    | { id: number; password_hash: string | null }
    | undefined;
  const ok = await verifyPassword(String(form.get("password") ?? ""), user?.password_hash ?? null);
  if (!user || !ok) return { error: "That username or password is not right." };
  await createSession(user.id);
  redirect(safeNext(form.get("next")));
}

export async function signout() {
  await destroySession();
  redirect("/");
}
