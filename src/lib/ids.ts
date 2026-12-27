import { randomUUID } from "expo-crypto";

/** Stable id made on the device, so a record keeps it if it is ever synced. */
export function newId(): string {
  try { return randomUUID(); } catch {
    // Browsers only offer crypto.randomUUID on https and localhost.
    return "xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx".replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));
  }
}
