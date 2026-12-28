import { useState } from "react";
import { Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Button, Section } from "@/components/ui";
import { useDatabase } from "@/features/archive/DatabaseProvider";
import { updateEntry } from "@/features/entry/updateEntry";
import { defaultMemories, pickMemory } from "@/features/memories/memories";
import { useSetting } from "@/hooks/useSetting";
import { fullDate } from "@/lib/dates";
import { base, palette, serif, text } from "@/lib/theme";
import type { ArchiveEntry } from "@/types/entry";

/** One earlier moment, as often as the person likes. */
export function MemoryCard({ entries, today, onChanged }: { entries: ArchiveEntry[]; today: string; onChanged: () => void }) {
  const db = useDatabase();
  const router = useRouter();
  const { value } = useSetting("memories", defaultMemories);
  const [error, setError] = useState("");
  const memory = value && pickMemory(entries, value, today);
  if (!memory) return null;
  const { entry, why } = memory;
  async function hide() {
    try { await updateEntry(db, entry.id, now => ({ extra: { ...now.extra, quiet: true } })); onChanged(); }
    catch { setError("That could not be saved. Please try again."); }
  }
  return <Section title="Worth remembering"><View style={[base.card, { padding: 18, gap: 10 }]}>
    <Text style={text.eyebrow}>{why}</Text>
    <Text style={{ color: palette.ink, fontFamily: serif, fontSize: 22, lineHeight: 29 }}>{entry.title}</Text>
    {!!entry.note && entry.note !== entry.title && <Text numberOfLines={4} style={text.body}>{entry.note}</Text>}
    <Text style={text.small}>{fullDate(entry.date)}</Text>
    {!!error && <Text accessibilityRole="alert" style={text.error}>{error}</Text>}
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      <Button tone="plain" title="Read it" label={`Read ${entry.title}`} onPress={() => router.push({ pathname: "/entry/[id]", params: { id: entry.id } })} />
      <Button tone="plain" title="Don’t bring this back" onPress={() => void hide()} />
    </View>
  </View></Section>;
}
