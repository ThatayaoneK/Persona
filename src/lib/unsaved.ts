import { useEffect, useId } from "react";
import { Platform } from "react-native";

const unsaved = new Set<string>();
/** Whether anything typed or recorded on this page is not saved yet. */
export const hasUnsaved = () => unsaved.size > 0;

const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); };
/** Marks a form as holding unsaved words. On the web, the browser then asks before the page is closed or reloaded. */
export function useUnsaved(dirty: boolean) {
  const id = useId();
  useEffect(() => {
    if (!dirty) return;
    unsaved.add(id);
    if (Platform.OS === "web") window.addEventListener("beforeunload", warn);
    return () => {
      unsaved.delete(id);
      if (Platform.OS === "web" && !unsaved.size) window.removeEventListener("beforeunload", warn);
    };
  }, [dirty, id]);
}
