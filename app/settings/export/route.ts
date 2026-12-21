import { currentUser } from "@/lib/server/auth";
import { exportCsv, exportUser } from "@/lib/server/export";

export async function GET(req: Request) {
  const user = await currentUser();
  if (!user) return new Response("Sign in first.", { status: 401 });
  const format = new URL(req.url).searchParams.get("format");
  const date = new Date().toISOString().slice(0, 10);
  if (format === "csv") {
    return new Response(exportCsv(user.id), {
      headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="librex-${user.username}-${date}.csv"`, "Cache-Control": "no-store" },
    });
  }
  return new Response(JSON.stringify(exportUser(user.id), null, 2), {
    headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="librex-${user.username}-${date}.json"`, "Cache-Control": "no-store" },
  });
}
