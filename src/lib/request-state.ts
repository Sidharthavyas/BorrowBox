import type { RequestStatus } from "./types";

export type RequestAction = "accept" | "decline" | "cancel" | "ready" | "borrowed" | "return" | "complete";
export type RequestActor = "owner" | "borrower";

export interface RequestTransitionRule {
  from: RequestStatus;
  to: RequestStatus;
  actor: RequestActor;
}

export const REQUEST_TRANSITIONS: Readonly<Record<RequestAction, RequestTransitionRule>> = {
  accept: { from: "pending", to: "accepted", actor: "owner" },
  decline: { from: "pending", to: "declined", actor: "owner" },
  cancel: { from: "pending", to: "cancelled", actor: "borrower" },
  ready: { from: "accepted", to: "ready_for_pickup", actor: "owner" },
  borrowed: { from: "ready_for_pickup", to: "borrowed", actor: "borrower" },
  return: { from: "borrowed", to: "return_pending", actor: "borrower" },
  complete: { from: "return_pending", to: "completed", actor: "owner" },
};

export function getRequestTransition(action: RequestAction): RequestTransitionRule {
  return REQUEST_TRANSITIONS[action];
}

export function isAllowedRequestActor(
  userId: string,
  ownerId: string,
  borrowerId: string,
  actor: RequestActor,
): boolean {
  return userId === (actor === "owner" ? ownerId : borrowerId);
}
