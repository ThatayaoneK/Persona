import { Text, View } from "react-native";
import { useRouter } from "expo-router";
import { ArchiveStatus } from "@/components/EntryList";
import { Button, Page } from "@/components/ui";
import { SortInto } from "@/features/unsorted/SortInto";
import { useArchive } from "@/hooks/useArchive";
import { useBack } from "@/hooks/useBack";
import { shortDate } from "@/lib/dates";
import { base, text } from "@/lib/theme";

/** Entries that were kept without a type, to sort now, later or never. */
export default function UnsortedRoute() {
  const router = useRouter();
  const back = useBack();
  const { entries, loading, error, refresh } = useArchive();
  const unsorted = entries.filter(entry => entry.extra.unsorted);
  return <Page backLabel="Back" onBack={back} eyebrow="Your archive" title="Not sorted yet" intro="You kept these without choosing what they are. Choose now, another time, or leave them as they are.">
    <ArchiveStatus loading={loading} error={error} retry={() => void refresh()} />
    {!loading && !error && !unsorted.length && <Text style={text.body}>Every entry has a type.</Text>}
    {unsorted.map(entry => <View key={entry.id} style={[base.card, { padding: 16, gap: 10 }]}>
      <Text accessibilityRole="header" style={text.label}>{entry.title}</Text>
      <Text style={text.small}>{entry.area} · {shortDate(entry.date)}</Text>
      {!!entry.note && entry.note !== entry.title && <Text numberOfLines={4} style={text.body}>{entry.note}</Text>}
      <SortInto entry={entry} onSorted={() => void refresh()} />
      <Button tone="plain" icon="open-outline" title="Open" label={`Open ${entry.title}`} onPress={() => router.push({ pathname: "/entry/[id]", params: { id: entry.id } })} />
    </View>)}
  </Page>;
}
