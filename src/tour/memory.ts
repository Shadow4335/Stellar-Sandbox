/** Which tours this browser has been shown. Storage may be blocked, and that must not matter. */

export type Memory = Pick<Storage, "getItem" | "setItem">;
export type Tour = "sim" | "solar" | "pulsar" | "quasar" | "magnetar" | "gravastar" | "pillars";

const key = (tour: Tour) => `stellar-tour-${tour}`;

export function seen(memory: Memory, tour: Tour): boolean {
  try {
    return memory.getItem(key(tour)) !== null;
  } catch {
    return false;
  }
}

export function remember(memory: Memory, tour: Tour): void {
  try {
    memory.setItem(key(tour), "seen");
  } catch {
    // The tour then shows again next visit.
  }
}
