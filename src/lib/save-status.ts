import { useSyncExternalStore } from "react";

export type SaveStatus = "idle" | "saving" | "saved" | "failed";

type SaveState = {
  status: SaveStatus;
  message: string;
  updatedAt: string | null;
};

let state: SaveState = { status: "idle", message: "", updatedAt: null };
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export function setSaveStatus(next: SaveState) {
  state = next;
  emit();
}

export function readSaveStatus(): SaveState {
  return state;
}

export function useSaveStatus(): SaveState {
  return useSyncExternalStore(
    (onStore) => {
      listeners.add(onStore);
      return () => listeners.delete(onStore);
    },
    readSaveStatus,
    readSaveStatus,
  );
}
