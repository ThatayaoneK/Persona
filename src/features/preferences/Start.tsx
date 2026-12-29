import { useState } from "react";
import { Platform, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Button } from "@/components/ui";
import { AccountForm, type AccountMode } from "@/features/account/AccountForm";
import { Entrance } from "@/features/account/Entrance";
import { palette, text } from "@/lib/theme";
import { accountsAvailable } from "@/services/supabase";

const here = Platform.OS === "web" ? "in this browser" : "on this device";
const risks = [
  Platform.OS === "web" ? "If you clear your browser’s data or lose this device, your archive is gone. Persona cannot bring it back." : "If you remove Persona or lose this device, your archive is gone. Persona cannot bring it back.",
  "You will not see it on your other devices or browsers.",
];

/** The first screen: how to begin. The forms open in place, and starting without an account says what that means before it goes on. */
export function Start({ first = "", notice, onAlone }: { first?: AccountMode | ""; notice?: string; onAlone: () => void }) {
  const [step, setStep] = useState<AccountMode | "warned" | "">(first);
  const backButton = <Button tone="plain" title="Back" onPress={() => setStep("")} />;
  if (step === "warned") return <Entrance icon="alert-circle-outline" title="Your archive will not be saved to an account" intro={`Without an account, everything you write is kept only ${here}.`}>
    {risks.map(risk => <View key={risk} style={{ flexDirection: "row", gap: 10 }}><Ionicons name="remove-outline" size={18} color={palette.green} /><Text style={[text.body, { flex: 1 }]}>{risk}</Text></View>)}
    <Text style={text.body}>You can create an account later in Settings. What you have written by then is added to it.</Text>
    <View style={{ gap: 10, marginTop: 10 }}>
      <Button title="Create an account" onPress={() => setStep("create")} />
      <Button tone="plain" title="Continue without an account" onPress={onAlone} />
      {backButton}
    </View>
  </Entrance>;
  if (step) return <Entrance title={step === "create" ? "Create your account" : "Sign in"}>
    <AccountForm mode={step} onMode={setStep} notice={notice} />
    {backButton}
  </Entrance>;
  return <Entrance title="Persona" intro="A private archive of your life and work.">
    <View style={{ gap: 10, marginTop: 10 }}>
      {accountsAvailable && <>
        <Button title="Create an account" onPress={() => setStep("create")} />
        <Button tone="plain" title="Sign in" onPress={() => setStep("sign in")} />
      </>}
      <Button tone="plain" title="Start without an account" onPress={() => accountsAvailable ? setStep("warned") : onAlone()} />
    </View>
  </Entrance>;
}
