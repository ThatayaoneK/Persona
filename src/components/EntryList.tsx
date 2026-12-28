import { ActivityIndicator, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { EntryCard, type RowSettings } from "@/components/EntryCard";
import { Button } from "@/components/ui";
import { base, palette, text } from "@/lib/theme";
import type { ArchiveEntry, KeptFile } from "@/types/entry";

export function EntryList({ entries, files, empty, dateFor, ...row }: RowSettings & { entries: ArchiveEntry[]; /** Marks the entries that have a photo, file or recording. */ files?: ReadonlyMap<string, KeptFile[]>; empty: string; dateFor?: (entry: ArchiveEntry) => string }) {
  const router = useRouter();
  return <View style={[base.card, { overflow: "hidden" }]}>{entries.length
    ? entries.map((entry, i) => <EntryCard key={entry.id} {...row} entry={entry} files={files?.get(entry.id)} date={dateFor?.(entry)} last={i === entries.length - 1} onPress={() => router.push({ pathname: "/entry/[id]", params: { id: entry.id } })} />)
    : <Text style={[text.body, { padding: 20 }]}>{empty}</Text>}</View>;
}

/** Shows loading and load errors in place of the archive, so an error never looks like an empty archive. */
export function ArchiveStatus({ loading, error, retry }: { loading: boolean; error: string | null; retry: () => void }) {
  if (loading) return <View style={{ padding: 40, alignItems: "center", gap: 12 }}><ActivityIndicator color={palette.green} /><Text style={text.body}>Opening your private archive…</Text></View>;
  if (error) return <View accessibilityRole="alert" style={[base.card, { padding: 16, gap: 10 }]}><Text style={text.body}>{error}</Text><Button title="Try again" onPress={retry} /></View>;
  return null;
}
