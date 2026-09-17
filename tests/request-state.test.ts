import assert from "node:assert/strict";
import test from "node:test";
import { getRequestTransition, isAllowedRequestActor } from "../src/lib/request-state.ts";

test("request lifecycle follows the controlled state machine", () => {
  assert.deepEqual(getRequestTransition("accept"), { from: "pending", to: "accepted", actor: "owner" });
  assert.deepEqual(getRequestTransition("ready"), { from: "accepted", to: "ready_for_pickup", actor: "owner" });
  assert.deepEqual(getRequestTransition("borrowed"), {
    from: "ready_for_pickup",
    to: "borrowed",
    actor: "borrower",
  });
  assert.deepEqual(getRequestTransition("return"), { from: "borrowed", to: "return_pending", actor: "borrower" });
  assert.deepEqual(getRequestTransition("complete"), { from: "return_pending", to: "completed", actor: "owner" });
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
