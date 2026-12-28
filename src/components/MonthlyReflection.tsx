import { useState } from "react";
import { ActivityIndicator, Text, TextInput, View } from "react-native";
import { Button, Section } from "@/components/ui";
import { useMonthlyReflection } from "@/hooks/useMonthlyReflection";
import { monthLabel } from "@/lib/dates";
import { useUnsaved } from "@/lib/unsaved";
import { base, palette, text } from "@/lib/theme";

export function MonthlyReflection({ month }: { month: string }) {
  const reflection = useMonthlyReflection(month);
  useUnsaved(reflection.changed);
  const [saved, setSaved] = useState("");
  return <Section title="Monthly reflection"><View style={[base.card, { padding: 16, gap: 10 }]}>
    {reflection.loading ? <ActivityIndicator color={palette.green} /> : <TextInput accessibilityLabel={`Reflection for ${monthLabel(month)}`} multiline textAlignVertical="top" value={reflection.note} onChangeText={value => { setSaved(""); reflection.setNote(value); }} placeholder="This month, I noticed…" placeholderTextColor={palette.muted} style={[base.field, { minHeight: 120, paddingTop: 12 }]} />}
    <Button title={reflection.saving ? "Saving…" : "Save reflection"} disabled={reflection.loading || reflection.saving || !reflection.changed} onPress={() => { void reflection.save().then(ok => setSaved(ok ? month : "")); }} />
    {saved === month && <Text accessibilityRole="alert" style={text.link}>Reflection saved.</Text>}
    {!!reflection.error && <Text accessibilityRole="alert" style={text.error}>{reflection.error}</Text>}
  </View></Section>;
}
