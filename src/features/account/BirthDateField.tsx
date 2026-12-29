import { useState } from "react";
import { Text, TextInput, View } from "react-native";
import { toBirthDate } from "@/features/account/birthDate";
import { base, palette, text } from "@/lib/theme";

const parts = [["Day", 2, "DD"], ["Month", 2, "MM"], ["Year", 4, "YYYY"]] as const;
/** Typed, because a calendar would have to be turned back many years. Gives "" while it is not a real date. */
export function BirthDateField({ value, onChange }: { value: string; onChange: (value: string, /** Whether nothing is typed. */ empty: boolean) => void }) {
  const [typed, setTyped] = useState(() => value ? value.split("-").reverse() : ["", "", ""]);
  const change = (i: number, words: string) => {
    const next = typed.map((part, j) => j === i ? words.replace(/\D/g, "") : part);
    setTyped(next); onChange(toBirthDate(next[0], next[1], next[2]), next.every(part => !part));
  };
  return <View style={{ gap: 6 }}>
    <Text style={text.label}>Birth date</Text>
    <View style={{ flexDirection: "row", gap: 8 }}>{parts.map(([name, length, hint], i) => <View key={name} style={{ flex: length === 4 ? 1.5 : 1, minWidth: 0, gap: 4 }}>
      <TextInput accessibilityLabel={`Birth ${name.toLowerCase()}`} value={typed[i]} onChangeText={words => change(i, words)} maxLength={length} keyboardType="number-pad" inputMode="numeric" placeholder={hint} placeholderTextColor={palette.muted} style={[base.field, { width: "100%" }]} />
      <Text style={text.small}>{name}</Text>
    </View>)}</View>
  </View>;
}
