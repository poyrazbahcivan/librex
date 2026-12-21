import "server-only";
import { db } from "./db";
import { sha256, token } from "./crypto";
import { rateLimit } from "./rate-limit";

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Authorization, Content-Type", "Access-Control-Allow-Methods": "GET, PUT, POST, DELETE, OPTIONS" };

export function json(data: unknown, init: { status?: number; headers?: Record<string, string> } = {}) {
  return new Response(JSON.stringify(data, null, 2), {
    status: init.status ?? 200,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...CORS, ...init.headers },
  });
}

export function apiError(e: unknown) {
  if (e instanceof ApiError) return json({ error: { code: e.code, message: e.message } }, { status: e.status });
  console.error(e);
  return json({ error: { code: "internal", message: "Something went wrong on our side." } }, { status: 500 });
}

export function preflight() {
  return new Response(null, { status: 204, headers: CORS });
}

function ip(req: Request) {
  return req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
}

/** Rate limits by key when one is sent, by IP otherwise. Returns the headers to attach. */
export function limit(req: Request, keyId: number | null) {
  const r = keyId ? rateLimit(`api-key:${keyId}`, 120, 60_000) : rateLimit(`api-ip:${ip(req)}`, 60, 60_000);
  const headers = { "X-RateLimit-Remaining": String(r.remaining), "X-RateLimit-Reset": String(Math.ceil(r.reset / 1000)) };
  if (!r.ok) throw Object.assign(new ApiError(429, "rate_limited", "Too many requests. Slow down and retry after the reset time."), { headers });
  return headers;
}

/** API keys look like lx_<8-char prefix>_<secret>. Only a SHA-256 of the whole key is stored. */
export function newApiKey() {
  const prefix = token(6).replace(/[^a-z0-9]/gi, "").slice(0, 8).toLowerCase().padEnd(8, "x");
  const key = `lx_${prefix}_${token(24)}`;
  return { key, prefix, hash: sha256(key) };
}

export function keyUser(req: Request): { userId: number; keyId: number } | null {
  const h = req.headers.get("authorization");
  if (!h) return null;
  const m = /^Bearer\s+(lx_[a-z0-9]{8}_[A-Za-z0-9_-]{20,64})$/.exec(h.trim());
  if (!m) throw new ApiError(401, "bad_key", "Send your key as: Authorization: Bearer lx_...");
  const row = db.prepare("SELECT k.id, k.user_id FROM api_keys k JOIN users u ON u.id = k.user_id WHERE k.key_hash = ? AND u.is_demo = 0").get(sha256(m[1])) as
    | { id: number; user_id: number }
    | undefined;
  if (!row) throw new ApiError(401, "bad_key", "That API key is not valid. Create one in Settings.");
  db.prepare("UPDATE api_keys SET last_used_at = unixepoch() WHERE id = ?").run(row.id);
  return { userId: row.user_id, keyId: row.id };
}
