import { Platform } from "react-native";

export type PasswordLink = { access: string; refresh: string };
/** Reads the end of the address that a password email leads to. "expired" when the link no longer works, null when it is something else. */
export function readPasswordLink(hash: string): PasswordLink | "expired" | null {
  const parts = new URLSearchParams(hash.replace(/^#/, ""));
  const [access, refresh] = [parts.get("access_token"), parts.get("refresh_token")];
  if (access && refresh && parts.get("type") === "recovery") return { access, refresh };
  return parts.get("error_code") === "otp_expired" ? "expired" : null;
}
/** Read once, before the router changes the address. */
export const passwordLink = Platform.OS === "web" && typeof window !== "undefined" ? readPasswordLink(window.location.hash) : null;
