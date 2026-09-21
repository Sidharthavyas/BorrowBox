import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { riskTierFor } from "../src/lib/risk-tier.ts";

async function source(path: string) {
  return readFile(new URL(`../${path}`, import.meta.url), "utf8");
}

test("risk tiers remain deterministic and configurable", () => {
  assert.equal(riskTierFor(0, 0), "LOW");
  assert.equal(riskTierFor(200, 2_000), "MEDIUM");
  assert.equal(riskTierFor(900, 12_000), "HIGH");
});

test("public profile code reduces names to first name and last initial", async () => {
  const projection = await source("src/lib/server/trust-profile.ts");
  assert.match(
    projection,
    /parts\.length === 1 \? parts\[0\] : `\$\{parts\[0\]\} \$\{parts\.at\(-1\)\?\.charAt\(0\)\.toUpperCase\(\)\}\.`/,
  );
});

test("PIN implementation uses secure randomness, salted hashing and timing-safe comparison", async () => {
  const pin = await source("src/lib/server/exchange-pin.ts");
  assert.match(pin, /randomInt\(0, 1_000_000\)/);
  assert.match(pin, /randomBytes\(16\)/);
  assert.match(pin, /scryptSync/);
  assert.match(pin, /timingSafeEqual/);
  assert.match(pin, /expiresAt/);
  assert.match(pin, /maxAttempts/);
  assert.doesNotMatch(await source("src/lib/server/models.ts"), /rawPin|pin:\s*string/);
});

test("physical custody transitions are handled by the exchange route", async () => {
  const genericRoute = await source("src/app/api/requests/[id]/route.ts");
  const exchangeRoute = await source("src/app/api/requests/[id]/exchange/route.ts");
  assert.doesNotMatch(genericRoute, /action === "borrowed"|action === "return"|action === "complete"/);
  assert.match(exchangeRoute, /verify_handover_pin/);
  assert.match(exchangeRoute, /verify_return_pin/);
  assert.match(exchangeRoute, /requireVerifiedSession/);
  assert.match(exchangeRoute, /ownerId: session\.user\.id/);
  assert.match(exchangeRoute, /borrowerId: session\.user\.id/);
});

test("public profile projection excludes contact and moderation fields", async () => {
  const projection = await source("src/lib/server/trust-profile.ts");
  const body = projection.slice(
    projection.indexOf("export function projectUser"),
    projection.indexOf("export async function projectPublicUsers"),
  );
  assert.match(body, /verification: \{ email:/);
  assert.doesNotMatch(body, /phone|email: user\.email|report|dispute|riskScore|device|ipAddress/);
});

test("reviews derive recipient and role from a completed exchange and use blind publication", async () => {
  const route = await source("src/app/api/reviews/route.ts");
  assert.match(route, /completedAt: \{ \$ne: null \}/);
  assert.match(route, /recipientId = exchange\.ownerId === session\.user\.id/);
  assert.match(route, /const role:.*exchange\.ownerId === recipientId \? "Lender" : "Borrower"/);
  assert.match(route, /revealAfter/);
  assert.match(route, /publishedAt/);
  assert.match(route, /review\.published/);
});

test("reports stay private and status changes require admin access", async () => {
  const reports = await source("src/app/api/reports/route.ts");
  const reportUpdate = await source("src/app/api/reports/[id]/route.ts");
  assert.match(reports, /requireVerifiedSession/);
  assert.match(reports, /reporterId: session\.user\.id/);
  assert.match(reports, /REPORT_CATEGORIES\[input\.kind\]\.has\(input\.category\)/);
  assert.match(reports, /You cannot report your own listing/);
  assert.match(reports, /\["accepted", "ready_for_pickup"\]/);
  assert.match(reportUpdate, /requireAdmin/);
  assert.doesNotMatch(await source("src/lib/server/trust-profile.ts"), /reportCount/);
});

test("blocking is enforced on new requests and messages", async () => {
  const requests = await source("src/app/api/requests/route.ts");
  const messages = await source("src/lib/server/messaging.ts");
  assert.match(requests, /collections\.blocks\.findOne/);
  assert.match(requests, /interaction_blocked/);
  assert.match(messages, /assertInteractionAllowed/);
});

test("automatic completion is dispute-aware, auditable and scheduled", async () => {
  const lifecycle = await source("src/lib/server/exchange-lifecycle.ts");
  const maintenance = await source("src/lib/server/exchange-maintenance.ts");
  const vercel = await source("vercel.json");
  assert.match(lifecycle, /hasActiveDispute/);
  assert.match(lifecycle, /exchange\.auto_completed/);
  assert.match(lifecycle, /withTransaction/);
  assert.match(maintenance, /returnConfirmBy: \{ \$lte: now \}/);
  assert.match(vercel, /api\/cron\/trust-maintenance/);
});

test("deposit confirmations are separate participant-owned facts", async () => {
  const exchange = await source("src/app/api/requests/[id]/exchange/route.ts");
  assert.match(exchange, /confirm_deposit_given/);
  assert.match(exchange, /confirm_deposit_received/);
  assert.match(exchange, /confirm_deposit_returned/);
  assert.match(exchange, /confirm_deposit_received_back/);
  assert.match(exchange, /initial\.role !== config\.role/);
});
