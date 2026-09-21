import { api, HttpError, ok } from "@/lib/server/http";
import { runTrustMaintenance } from "@/lib/server/exchange-maintenance";

export const runtime = "nodejs";

export const GET = api(async (request) => {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    throw new HttpError(401, "Unauthorized cron request.", "unauthorized");
  }
  return ok(await runTrustMaintenance());
});
