import { useSyncExternalStore } from "react";

export interface ToastState {
  id: number;
  message: string;
}

let current: ToastState | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

const emit = () => listeners.forEach((l) => l());

export function toast(message: string, durationMs = 2600) {
  current = { id: (current?.id ?? 0) + 1, message };
  emit();
  clearTimeout(timer);
  timer = setTimeout(() => {
    current = null;
    emit();
  }, durationMs);
}

export function useToast(): ToastState | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
    () => null,
  );
}
