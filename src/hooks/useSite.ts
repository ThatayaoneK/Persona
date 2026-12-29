import { Platform, useWindowDimensions } from "react-native";
import { WIDE } from "@/lib/theme";

/** Wide enough for the menu to show every link and for months to stand beside their entries. */
const ROOMY = 1120;
/** True in a browser on a computer, where Persona is laid out as a website. The app, and a browser at phone size, keep the app's layout. */
export function useSite() {
  const { width } = useWindowDimensions();
  const site = Platform.OS === "web" && width >= WIDE;
  return { site, roomy: site && width >= ROOMY };
}
