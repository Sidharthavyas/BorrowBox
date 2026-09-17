import { pingDatabase } from "@/lib/server/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = { "cache-control": "no-store" };

export async function GET() {
  try {
    await pingDatabase();
    return Response.json(
      { ok: true, status: "ready", database: "ok" },
      { status: 200, headers },
    );
  } catch {
    return Response.json(
      { ok: false, status: "unavailable" },
      { status: 503, headers },
    );
  }
}
