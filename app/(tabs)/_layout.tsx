import { Tabs } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { WrappedYearsProvider, useWrappedYears } from "@/features/wrapped/WrappedYears";
import { WIDE, palette } from "@/lib/theme";
const icons = { index: "grid-outline", personal: "heart-outline", work: "briefcase-outline", timeline: "time-outline", wrapped: "sparkles-outline" } as const;
export default function TabLayout() { return <WrappedYearsProvider><MainTabs /></WrappedYearsProvider>; }
function MainTabs() {
  const hasWrapped = useWrappedYears().length > 0;
  const { width } = useWindowDimensions();
  const desktop = width >= WIDE;
  const { bottom } = useSafeAreaInsets();
  return <Tabs screenOptions={({ route }) => ({ headerShown: false, sceneStyle: { backgroundColor: palette.paper }, tabBarActiveTintColor: palette.green, tabBarInactiveTintColor: palette.muted, tabBarStyle: { display: desktop ? "none" : "flex", backgroundColor: palette.rail, borderTopColor: palette.line, height: 62 + bottom, paddingTop: 6, paddingBottom: 6 + bottom }, tabBarLabelStyle: { fontSize: 11, fontWeight: "600" }, tabBarIcon: ({ size, focused }) => <Ionicons name={icons[route.name as keyof typeof icons] ?? "ellipse-outline"} color={focused ? palette.green : palette.muted} size={size} /> })}>
    <Tabs.Screen name="index" options={{ title: "Overview" }} />
    <Tabs.Screen name="personal" options={{ title: "Personal" }} />
    <Tabs.Screen name="work" options={{ title: "Work" }} />
    <Tabs.Screen name="timeline" options={{ title: "Timeline" }} />
    <Tabs.Screen name="wrapped" options={{ title: "Wrapped", ...(hasWrapped ? {} : { href: null }) }} />
  </Tabs>;
}
