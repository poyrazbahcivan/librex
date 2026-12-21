import { z } from "zod";

export const username = z
  .string()
  .trim()
  .min(3, "Use at least 3 characters.")
  .max(24, "Use at most 24 characters.")
  .regex(/^[a-z0-9_]+$/i, "Use letters, numbers and underscores only.")
  .refine((u) => !RESERVED.has(u.toLowerCase()), "That name is reserved.");
export const password = z.string().min(10, "Use at least 10 characters.").max(200);
export const email = z.string().trim().toLowerCase().email("Enter a valid email address.").max(200);
export const workId = z.string().regex(/^OL\d{1,10}W$/, "Unknown book.");
export const status = z.enum(["want", "reading", "read", "dnf"]);
export const rating = z.coerce.number().min(0.25).max(5).refine((n) => Number.isInteger(n * 4), "Ratings go in quarter stars.");
export const page = z.coerce.number().int().min(0).max(20000);
export const shortText = (max: number) => z.string().trim().max(max, `Keep it under ${max} characters.`);

const RESERVED = new Set(["admin", "librex", "api", "demo", "settings", "login", "signup", "about", "root", "support", "help", "me", "null", "undefined"]);

export type ActionState = { ok?: boolean; error?: string; fields?: Record<string, string>; message?: string };

export function fieldErrors(e: z.ZodError): ActionState {
  const fields: Record<string, string> = {};
  for (const issue of e.issues) {
    const k = String(issue.path[0] ?? "form");
    if (!fields[k]) fields[k] = issue.message;
  }
  return { error: "Check the highlighted fields.", fields };
}
