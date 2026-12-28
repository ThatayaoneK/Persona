import { useState } from "react";
import { Platform, ScrollView, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Button } from "@/components/ui";
import { palette, text } from "@/lib/theme";
import { accountsAvailable } from "@/services/supabase";

const here = Platform.OS === "web" ? "in this browser" : "on this device";
const risks = [
  Platform.OS === "web" ? "If you clear your browser’s data or lose this device, your archive is gone. Persona cannot bring it back." : "If you remove Persona or lose this device, your archive is gone. Persona cannot bring it back.",
  "You will not see it on your other devices or browsers.",
];

/** The first screen: how to begin. Starting without an account says what that means before it goes on. */
export function Start({ onAccount, onAlone }: { onAccount: (mode: "create" | "sign in") => void; onAlone: () => void }) {
  const [warned, setWarned] = useState(false);
  return <ScrollView key={String(warned)} role="main" contentContainerStyle={{ flexGrow: 1, justifyContent: "center", padding: 24, gap: 14, width: "100%", maxWidth: 440, alignSelf: "center" }}>
    <View style={{ width: 56, height: 56, borderRadius: 17, backgroundColor: warned ? palette.wash : palette.green, alignItems: "center", justifyContent: "center" }}><Ionicons name={warned ? "alert-circle-outline" : "leaf-outline"} size={28} color={warned ? palette.green : "white"} /></View>
    {warned ? <>
      <Text accessibilityRole="header" style={text.title}>Your archive will not be saved to an account</Text>
      <Text style={text.body}>Without an account, everything you write is kept only {here}.</Text>
      {risks.map(risk => <View key={risk} style={{ flexDirection: "row", gap: 10 }}><Ionicons name="remove-outline" size={18} color={palette.green} /><Text style={[text.body, { flex: 1 }]}>{risk}</Text></View>)}
      <Text style={text.body}>You can create an account later in Settings. What you have written by then is added to it.</Text>
      <View style={{ gap: 10, marginTop: 10 }}>
        <Button title="Create an account" onPress={() => onAccount("create")} />
        <Button tone="plain" title="Continue without an account" onPress={onAlone} />
        <Button tone="plain" title="Back" onPress={() => setWarned(false)} />
      </View>
    </> : <>
      <Text accessibilityRole="header" style={text.title}>Persona<Text style={{ color: palette.green }}>.</Text></Text>
      <Text style={text.body}>A private archive of your life and work.</Text>
      <View style={{ gap: 10, marginTop: 10 }}>
        {accountsAvailable && <>
          <Button title="Create an account" onPress={() => onAccount("create")} />
          <Button tone="plain" title="Sign in" onPress={() => onAccount("sign in")} />
        </>}
        <Button tone="plain" title="Start without an account" onPress={() => accountsAvailable ? setWarned(true) : onAlone()} />
      </View>
    </>}
  </ScrollView>;
}
