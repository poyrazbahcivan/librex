import { db } from "@/lib/server/db";
import { clientIp, createSession } from "@/lib/server/auth";
import { createDemoUser, purgeExpiredDemos } from "@/lib/server/demo";
import { rateLimit } from "@/lib/server/rate-limit";
import { sameOrigin } from "@/lib/server/origin";

// POST /demo: one click, no signup. Creates a throwaway account with a sample library.
export async function POST(req: Request) {
  if (!sameOrigin(req)) return new Response("Forbidden", { status: 403 });
  const ip = await clientIp();
  if (!rateLimit(`demo:${ip}`, 12, 60 * 60_000).ok) {
    return new Response("Too many demo accounts from your network. Try again in an hour.", { status: 429 });
  }
  purgeExpiredDemos(db);
  const id = createDemoUser(db);
  await createSession(id);
  return new Response(null, { status: 303, headers: { Location: "/" } });
}
