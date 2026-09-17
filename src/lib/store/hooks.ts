"use client";

import { useAppState, useHydrated } from "./store";
import { currentAccount } from "./selectors";

/** Current state plus the signed-in account (null for guests or before hydration). */
export function useSession() {
  const state = useAppState();
  const hydrated = useHydrated();
  const account = hydrated ? currentAccount(state) : null;
  return { state, hydrated, account };
}

export { useAppState, useHydrated };
