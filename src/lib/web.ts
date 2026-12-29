import { Platform } from "react-native";

/** Attributes that only browsers understand. Phones never see them. */
export const onWeb = (props: Record<string, unknown>): object => Platform.OS === "web" ? props : {};

const steps: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
/** One Tab stop for a group of choices, and arrow keys to move between them, as people expect from a browser. */
export function choiceKeys(index: number, selected: number, count: number, choose: (index: number) => void): object {
  return onWeb({
    tabIndex: index === Math.max(selected, 0) ? 0 : -1,
    onKeyDown: (event: { key: string; preventDefault: () => void; currentTarget: HTMLElement }) => {
      const step = steps[event.key];
      if (!step) return;
      event.preventDefault();
      const next = (index + step + count) % count;
      (event.currentTarget.parentElement?.children[next] as HTMLElement | undefined)?.focus();
      choose(next);
    },
  });
}

/** Whether a mouse is over something that can be pressed. Phones never say so. */
export const hovered = (state: object) => "hovered" in state && !!state.hovered;
