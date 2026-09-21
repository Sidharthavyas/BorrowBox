import { useSyncExternalStore } from "react";
import { apiRequest } from "@/lib/api/client";
import type {
  Account,
  AppState,
  BorrowRequest,
  ChatMessage,
  Listing,
  ListingDraft,
  NotificationPrefs,
} from "@/lib/types";
import { createInitialState } from "./initial-state";
import { GUEST } from "./selectors";

export const STORAGE_KEY = "borrowbox.device.v3";

type Listener = () => void;
const listeners = new Set<Listener>();
const serverState: AppState = createInitialState();
let state: AppState = serverState;
let deviceLoaded = false;
let serverHydrated = false;
let hydrationPromise: Promise<void> | null = null;

interface DeviceState {
  onboarded: boolean;
  location: string;
  drafts: Record<string, ListingDraft | undefined>;
}

interface BootstrapData {
  session: { accountId: string } | null;
  accounts: Record<string, Account>;
  listings: Listing[];
  favorites: string[];
  recentlyViewed: string[];
  requests: BorrowRequest[];
  threads: Record<string, ChatMessage[]>;
  notificationPrefs: NotificationPrefs | null;
  notificationsSeenAt: number;
  location: string;
}

function readDevice(): Partial<DeviceState> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Partial<DeviceState>;
    return {
      onboarded: Boolean(parsed.onboarded),
      location: typeof parsed.location === "string" && parsed.location ? parsed.location : "Mumbai",
      drafts: parsed.drafts && typeof parsed.drafts === "object" ? parsed.drafts : {},
    };
  } catch {
    return {};
  }
}

function writeDevice(next: AppState) {
  try {
    const device: DeviceState = {
      onboarded: next.onboarded,
      location: next.location,
      drafts: next.drafts,
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(device));
    return true;
  } catch {
    return false;
  }
}

function ensureDeviceLoaded() {
  if (deviceLoaded || typeof window === "undefined") return;
  deviceLoaded = true;
  state = { ...state, ...readDevice() };
}

function emit() {
  listeners.forEach((listener) => listener());
}

export function getState(): AppState {
  ensureDeviceLoaded();
  return state;
}

export type PersistMode = "required" | "best-effort";

export function setState(updater: (prev: AppState) => AppState, mode: PersistMode = "best-effort"): boolean {
  ensureDeviceLoaded();
  const next = updater(state);
  if (next === state) return true;
  const saved = writeDevice(next);
  if (!saved && mode === "required") return false;
  state = next;
  emit();
  return true;
}

export function mergeState(updater: (prev: AppState) => AppState) {
  ensureDeviceLoaded();
  state = updater(state);
  writeDevice(state);
  emit();
}

export function applyBootstrap(data: BootstrapData) {
  ensureDeviceLoaded();
  const viewer = data.session?.accountId ?? GUEST;
  state = {
    ...state,
    onboarded: data.session ? true : state.onboarded,
    location: data.session && data.location ? data.location : state.location,
    session: data.session,
    accounts: data.accounts,
    listings: data.listings,
    favorites: { [viewer]: data.favorites },
    recentlyViewed: { [viewer]: data.recentlyViewed },
    requests: data.requests,
    threads: data.threads,
    notificationPrefs:
      data.session && data.notificationPrefs ? { [data.session.accountId]: data.notificationPrefs } : {},
    notificationsSeenAt: data.session ? { [data.session.accountId]: data.notificationsSeenAt } : {},
  };
  serverHydrated = true;
  writeDevice(state);
  emit();
}

export async function refreshServerState(force = false): Promise<void> {
  ensureDeviceLoaded();
  if (hydrationPromise && !force) return hydrationPromise;
  const run = (async () => {
    try {
      const data = await apiRequest<BootstrapData>("/api/bootstrap", { cache: "no-store" });
      applyBootstrap(data);
    } finally {
      serverHydrated = true;
      emit();
      hydrationPromise = null;
    }
  })();
  hydrationPromise = run;
  return run;
}

export function resetState() {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // in-memory reset still applies
  }
  state = createInitialState();
  deviceLoaded = true;
  serverHydrated = false;
  emit();
}

function subscribe(listener: Listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useAppState(): AppState {
  return useSyncExternalStore(subscribe, getState, () => serverState);
}

export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => serverHydrated,
    () => false,
  );
}
