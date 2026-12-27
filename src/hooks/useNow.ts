import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";

/** The current time, refreshed while the screen is in view so dates and reminders do not go stale. */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useFocusEffect(useCallback(() => {
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []));
  return now;
}
