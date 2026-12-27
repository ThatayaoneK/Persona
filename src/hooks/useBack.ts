import { useCallback } from "react";
import { useRouter } from "expo-router";

/** Goes back, or to Overview when the screen was opened directly and there is nothing to go back to. */
export function useBack() {
  const router = useRouter();
  return useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }, [router]);
}
