import { Tabs } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useWindowDimensions } from "react-native";
const icons = { index: "grid-outline", personal: "heart-outline", work: "briefcase-outline", timeline: "time-outline", wrapped: "sparkles-outline" } as const;
export default function TabLayout() {
  const { width } = useWindowDimensions();
  const desktop = width >= 900;
  return <Tabs screenOptions={({ route }) => ({ headerShown: false, tabBarActiveTintColor: "#244633", tabBarInactiveTintColor: "#5f665b", tabBarStyle: { display: desktop ? "none" : "flex", backgroundColor: "#f3f2ec", borderTopColor: "#e7e6dd", height: 62, paddingTop: 6, paddingBottom: 6 }, tabBarLabelStyle: { fontSize: 11, fontWeight: "600" }, tabBarIcon: ({ size }) => <Ionicons name={icons[route.name as keyof typeof icons] ?? "ellipse-outline"} color={route.name === "index" ? "#244633" : "#5f665b"} size={size} /> })}>
    <Tabs.Screen name="index" options={{ title: "Overview" }} />
    <Tabs.Screen name="personal" options={{ title: "Personal" }} />
    <Tabs.Screen name="work" options={{ title: "Work" }} />
    <Tabs.Screen name="timeline" options={{ title: "Timeline" }} />
    <Tabs.Screen name="wrapped" options={{ title: "Wrapped" }} />
  </Tabs>;
}
