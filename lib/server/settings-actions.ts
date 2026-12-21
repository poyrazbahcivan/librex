"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "./db";
import { cookies } from "next/headers";
import { SESSION_COOKIE, AuthError, destroySession, requireUser } from "./auth";
import { sha256, hashPassword, verifyPassword } from "./crypto";
import { newApiKey } from "./api";
import { fieldErrors, password, shortText, type ActionState } from "./validate";

async function guard(fn: () => Promise<ActionState>): Promise<ActionState> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof AuthError) return { error: "Sign in first." };
    if (e instanceof z.ZodError) return fieldErrors(e);
    throw e;
  }
}

export async function updateProfile(_: ActionState, form: FormData): Promise<ActionState> {
  return guard(async () => {
    const u = await requireUser();
    const d = z.object({ display_name: shortText(40).min(1, "Enter a name."), bio: shortText(300) }).parse(Object.fromEntries(form));
    db.prepare("UPDATE users SET display_name = ?, bio = ?, is_private = ? WHERE id = ?").run(d.display_name, d.bio, form.get("private") === "on" ? 1 : 0, u.id);
    revalidatePath("/", "layout");
    return { ok: true, message: "Saved." };
  });
}

export async function changePassword(_: ActionState, form: FormData): Promise<ActionState> {
  return guard(async () => {
    const u = await requireUser();
    const row = db.prepare("SELECT password_hash FROM users WHERE id = ?").get(u.id) as { password_hash: string | null };
    if (!(await verifyPassword(String(form.get("current") ?? ""), row.password_hash))) return { error: "Your current password is not right.", fields: { current: "Not right." } };
    const next = password.parse(form.get("next"));
    const hash = await hashPassword(next);
    const current = (await cookies()).get(SESSION_COOKIE)?.value;
    if (!current) throw new AuthError();
    db.transaction(() => {
      db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(hash, u.id);
      // Sign out every other device.
      db.prepare("DELETE FROM sessions WHERE user_id = ? AND id_hash <> ?").run(u.id, sha256(current));
    })();
    return { ok: true, message: "Password changed. Other devices were signed out." };
  });
}

export async function createKey(_: ActionState, form: FormData): Promise<ActionState> {
  return guard(async () => {
    const u = await requireUser();
    if (u.is_demo) return { error: "Create an account to get API keys." };
    const name = shortText(40).min(1, "Name the key, e.g. \"desk display\".").parse(form.get("name"));
    const n = db.prepare("SELECT count(*) FROM api_keys WHERE user_id = ?").pluck().get(u.id) as number;
    if (n >= 10) return { error: "You have 10 keys. Revoke one first." };
    const k = newApiKey();
    db.prepare("INSERT INTO api_keys (user_id, name, prefix, key_hash) VALUES (?, ?, ?, ?)").run(u.id, name, k.prefix, k.hash);
    revalidatePath("/settings");
    // The full key is shown exactly once.
    return { ok: true, message: k.key };
  });
}

export async function revokeKey(id: number): Promise<ActionState> {
  return guard(async () => {
    const u = await requireUser();
    db.prepare("DELETE FROM api_keys WHERE id = ? AND user_id = ?").run(id, u.id);
    revalidatePath("/settings");
    return { ok: true };
  });
}

export async function deleteAccount(_: ActionState, form: FormData): Promise<ActionState> {
  const r = await guard(async () => {
    const u = await requireUser();
    if (form.get("confirm") !== u.username) return { error: `Type your username, ${u.username}, to confirm.` };
    // Foreign keys cascade: reading log, shelves, posts, highlights, votes, keys, sessions, swap offers.
    db.prepare("DELETE FROM users WHERE id = ?").run(u.id);
    await destroySession();
    return { ok: true };
  });
  if (r.ok) redirect("/?deleted=1");
  return r;
}
