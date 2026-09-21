import assert from "node:assert/strict";
import test from "node:test";
import { getRequestTransition, isAllowedRequestActor, REQUEST_TRANSITIONS } from "../src/lib/request-state.ts";

test("generic request state machine contains only non-custody transitions", () => {
  assert.deepEqual(getRequestTransition("accept"), { from: "pending", to: "accepted", actor: "owner" });
  assert.deepEqual(getRequestTransition("ready"), { from: "accepted", to: "ready_for_pickup", actor: "owner" });
  assert.deepEqual(getRequestTransition("decline"), { from: "pending", to: "declined", actor: "owner" });
  assert.deepEqual(getRequestTransition("cancel"), { from: "pending", to: "cancelled", actor: "borrower" });
  assert.equal("borrowed" in REQUEST_TRANSITIONS, false);
  assert.equal("return" in REQUEST_TRANSITIONS, false);
  assert.equal("complete" in REQUEST_TRANSITIONS, false);
});

test("owner-only transitions reject the borrower", () => {
  assert.equal(isAllowedRequestActor("owner-1", "owner-1", "borrower-1", "owner"), true);
  assert.equal(isAllowedRequestActor("borrower-1", "owner-1", "borrower-1", "owner"), false);
});

test("borrower-only transitions reject the owner and strangers", () => {
  assert.equal(isAllowedRequestActor("borrower-1", "owner-1", "borrower-1", "borrower"), true);
  assert.equal(isAllowedRequestActor("owner-1", "owner-1", "borrower-1", "borrower"), false);
  assert.equal(isAllowedRequestActor("stranger", "owner-1", "borrower-1", "borrower"), false);
});
