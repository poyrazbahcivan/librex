import { destroySession } from "@/lib/server/auth";
import { sameOrigin } from "@/lib/server/origin";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return new Response("Forbidden", { status: 403 });
  await destroySession();
  return new Response(null, { status: 303, headers: {
      Location: "/",
      // Pages cached for offline use can hold your library: wipe them, and the service worker, on sign-out.
      "Clear-Site-Data": '"cache", "storage"',
    } });
}
