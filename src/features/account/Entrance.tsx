import { type PropsWithChildren } from "react";
import { ScrollView, Text, View, useWindowDimensions } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { type IconName } from "@/components/ui";
import { WIDE, palette, serif, text } from "@/lib/theme";

const about: [IconName, string][] = [["leaf-outline", "Keep what you do, learn, reach and notice."], ["sparkles-outline", "Look back on a month, a year, or a whole story."], ["lock-closed-outline", "Private to you, unless you choose to share."]];
/** The frame of the screens before the archive. A computer has room to say what Persona is beside the form. */
export function Entrance({ icon = "leaf-outline", title, intro, children }: PropsWithChildren<{ icon?: IconName; title: string; intro?: string }>) {
  const wide = useWindowDimensions().width >= WIDE;
  const form = <ScrollView role="main" style={{ flex: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, justifyContent: "center", padding: 24, paddingVertical: 40, gap: 14, width: "100%", maxWidth: 460, alignSelf: "center" }}>
    {!wide && <View style={{ width: 56, height: 56, borderRadius: 17, backgroundColor: palette.fill, alignItems: "center", justifyContent: "center" }}><Ionicons name={icon} size={28} color="white" /></View>}
    <Text accessibilityRole="header" style={text.title}>{title}</Text>
    {!!intro && <Text style={text.body}>{intro}</Text>}
    {children}
  </ScrollView>;
  if (!wide) return form;
  return <View style={{ flex: 1, flexDirection: "row", backgroundColor: palette.paper }}>
    <View style={{ width: "44%", maxWidth: 760, backgroundColor: palette.deep, padding: 56, justifyContent: "space-between" }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}><Ionicons name="leaf-outline" size={26} color={palette.onDeep} /><Text style={{ color: palette.onDeep, fontFamily: serif, fontSize: 24, fontWeight: "600" }}>Persona.</Text></View>
      <View style={{ gap: 28, maxWidth: 460 }}>
        <Text style={{ color: palette.onDeep, fontFamily: serif, fontSize: 48, lineHeight: 56, letterSpacing: -1 }}>A private archive of your life and work.</Text>
        {about.map(([name, words]) => <View key={name} style={{ flexDirection: "row", gap: 14, alignItems: "center" }}><Ionicons name={name} size={20} color={palette.onDeepMuted} /><Text style={{ flex: 1, color: palette.onDeepMuted, fontSize: 16, lineHeight: 24 }}>{words}</Text></View>)}
      </View>
      <View />
    </View>
    {form}
  </View>;
}
