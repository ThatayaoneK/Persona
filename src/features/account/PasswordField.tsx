import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { base, palette, text } from "@/lib/theme";

export function PasswordField({ label = "Password", isNew, value, onChange, onSubmit }: { label?: string; isNew?: boolean; value: string; onChange: (value: string) => void; onSubmit: () => void }) {
  const [shown, setShown] = useState(false);
  return <View style={{ gap: 6 }}>
    <Text style={text.label}>{label}</Text>
    <View style={{ justifyContent: "center" }}>
      <TextInput accessibilityLabel={label} value={value} onChangeText={onChange} secureTextEntry={!shown} autoCapitalize="none" autoCorrect={false} autoComplete={isNew ? "new-password" : "current-password"} onSubmitEditing={onSubmit} style={[base.field, { paddingRight: 52 }]} />
      <Pressable accessibilityRole="button" accessibilityLabel={shown ? "Hide what I typed" : "Show what I typed"} onPress={() => setShown(!shown)} style={{ position: "absolute", right: 2, width: 44, height: 44, alignItems: "center", justifyContent: "center" }}><Ionicons name={shown ? "eye-off-outline" : "eye-outline"} size={20} color={palette.muted} /></Pressable>
    </View>
    {isNew && <Text style={text.small}>At least 8 characters.</Text>}
  </View>;
}
