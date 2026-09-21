import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

async function source(path: string) {
  return readFile(new URL(`../${path}`, import.meta.url), "utf8");
}

test("listing writes derive ownership from the authenticated session", async () => {
  const route = await source("src/app/api/listings/route.ts");
  const validation = await source("src/lib/server/validation.ts");
  assert.match(route, /ownerId: session\.user\.id/);
  const createSchema = validation.slice(
    validation.indexOf("export const listingCreateSchema"),
    validation.indexOf("export const listingPatchSchema"),
  );
  assert.doesNotMatch(createSchema, /ownerId/);
});

test("listing mutation checks server-side ownership", async () => {
  const route = await source("src/app/api/listings/[id]/route.ts");
  assert.match(route, /current\.ownerId !== session\.user\.id/);
  assert.match(route, /listing\.ownerId !== session\.user\.id/);
});

test("request transitions use verified sessions and the controlled transition table", async () => {
  const route = await source("src/app/api/requests/[id]/route.ts");
  assert.match(route, /requireVerifiedSession/);
  assert.match(route, /getRequestTransition\(action\)/);
  assert.match(route, /double_booking/);
  assert.match(route, /withTransaction/);
});

test("review recipient and reputation are derived from a completed exchange", async () => {
  const route = await source("src/app/api/reviews/route.ts");
  assert.match(route, /completedAt: \{ \$ne: null \}/);
  assert.match(route, /recipientId = exchange\.ownerId === session\.user\.id/);
  assert.match(route, /withTransaction/);
});

test("image upload validates both declared type and binary signature", async () => {
  const route = await source("src/app/api/images/route.ts");
  assert.match(route, /ALLOWED_IMAGE_MIME\.has\(file\.type\)/);
  assert.match(route, /inspectImage\(buffer\)/);
  assert.match(route, /inspected\.mime !== file\.type/);
});

test("application rate limiting is backed by MongoDB rather than process memory", async () => {
  const limiter = await source("src/lib/server/rate-limit.ts");
  assert.match(limiter, /collections\.rateLimits\.updateOne/);
  assert.match(limiter, /\$inc: \{ count: 1 \}/);
  assert.doesNotMatch(limiter, /new Map/);
});

test("request creation serializes with booking acceptance before overlap checks", async () => {
  const route = await source("src/app/api/requests/route.ts");
  assert.match(route, /withTransaction/);
  assert.match(route, /bookingVersion: 1/);
  assert.match(route, /dates_unavailable/);
  assert.match(route, /insertOne\(nextDoc, \{ session: dbSession \}\)/);
  assert.match(route, /persistMessage\(session\.user\.id, doc\.ownerId/);
});

test("large user collections expose bounded cursor pagination", async () => {
  const routes = await Promise.all([
    source("src/app/api/listings/route.ts"),
    source("src/app/api/profile/listings/route.ts"),
    source("src/app/api/profile/saved/route.ts"),
    source("src/app/api/requests/route.ts"),
    source("src/app/api/messages/route.ts"),
    source("src/app/api/messages/[id]/route.ts"),
    source("src/app/api/reviews/route.ts"),
  ]);
  for (const route of routes) {
    assert.match(route, /limit\(/);
  }
  assert.match(routes[0], /nextCursor/);
  assert.match(routes[1], /nextCursor/);
  assert.match(routes[2], /nextCursor/);
  assert.match(routes[3], /nextCursor/);
  assert.match(routes[4], /nextCursor/);
  assert.match(routes[5], /nextBefore/);
  assert.match(routes[6], /nextCursor/);
});

test("authenticated marketplace state is not persisted to localStorage", async () => {
  const store = await source("src/lib/store/store.ts");
  assert.match(store, /onboarded:/);
  assert.match(store, /location:/);
  assert.match(store, /drafts:/);
  const persistence = store.slice(store.indexOf("function deviceState"), store.indexOf("function readDeviceState"));
  assert.doesNotMatch(persistence, /accounts|requests|threads|favorites|session/);
});
