import { Platform, useWindowDimensions } from "react-native";
import { WIDE } from "@/lib/theme";

/** Wide enough for the menu to show every link and for months to stand beside their entries. */
const ROOMY = 1120;
/** The widest a column gets in a browser between the size of a phone and that of a computer. */
export const COLUMN = 720;
/** `site` is true in a browser on a computer, where Persona is laid out as a website. The app, and a browser at phone size, keep the app's layout. `medium` is a browser in between, such as on a tablet: the app's layout, in a column that is easy to read. */
export function useSite() {
  const { width } = useWindowDimensions();
  const site = Platform.OS === "web" && width >= WIDE;
  return { site, roomy: site && width >= ROOMY, medium: Platform.OS === "web" && width >= 600 && !site };
}
