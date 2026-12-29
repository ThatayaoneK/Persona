import { useState } from "react";
import { useRouter } from "expo-router";
import { useWrappedYears } from "@/features/wrapped/WrappedYears";
import { hasUnsaved } from "@/lib/unsaved";

const main = [
  { label: "Overview", route: "/(tabs)", href: "/", icon: "grid-outline" }, { label: "Personal", route: "/(tabs)/personal", href: "/personal", icon: "heart-outline" },
  { label: "Work", route: "/(tabs)/work", href: "/work", icon: "briefcase-outline" }, { label: "Timeline", route: "/(tabs)/timeline", href: "/timeline", icon: "time-outline" },
  { label: "Wrapped", route: "/(tabs)/wrapped", href: "/wrapped", icon: "sparkles-outline" },
] as const;
const pages = [
  { label: "Monthly plan", href: "/monthly-plan", icon: "calendar-outline" }, { label: "Life threads", href: "/threads", icon: "git-commit-outline" },
  { label: "Growth map", href: "/growth", icon: "leaf-outline" }, { label: "Settings", href: "/settings", icon: "settings-outline" },
  { label: "Reminders and memories", href: "/reminders", icon: "notifications-outline" }, { label: "Backup and restore", href: "/backup", icon: "download-outline" },
] as const;
export type Place = (typeof main)[number]["label"] | (typeof pages)[number]["label"];

/** Where the menus lead, and the question asked before leaving words that are not saved. `current` is the screen in view. */
export function useMenu(current?: string) {
  const router = useRouter();
  const hasWrapped = useWrappedYears().length > 0;
  const [asking, setAsking] = useState<{ go: () => void }>();
  const leave = (go: () => void) => { if (hasUnsaved()) setAsking({ go }); else go(); };
  function open(label: Place) {
    const place = main.find(item => item.label === label);
    const page = pages.find(item => item.label === label);
    if (page && label !== current) leave(() => router.push(page.href));
    if (!place) return;
    // From a page on top of the main screens, this closes the page instead of opening the main screens a second time.
    leave(() => { if (main.some(item => item.label === current)) router.navigate(place.route); else if (router.canDismiss()) { router.dismissAll(); router.navigate(place.route); } else router.replace(place.route); });
  }
  return {
    current, open, asking: !!asking,
    items: [...main.filter(item => hasWrapped || item.label !== "Wrapped"), ...pages],
    answer: (go: boolean) => { setAsking(undefined); if (go) asking?.go(); },
  };
}
export type Menu = ReturnType<typeof useMenu>;
