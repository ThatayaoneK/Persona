import { useState } from "react";
import { Platform, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { ArchiveStatus } from "@/components/EntryList";
import { RecordPicker } from "@/components/RecordPicker";
import { Button, Page, Section, ToggleRow } from "@/components/ui";
import { buildReport, periodName, periodPattern, shareText } from "@/features/wrapped/report";
import { useArchive } from "@/hooks/useArchive";
import { useBack } from "@/hooks/useBack";
import { todayKey } from "@/lib/dates";
import { base, palette, text } from "@/lib/theme";
import { shareMessage } from "@/services/share";

export default function ShareWrappedRoute() {
  const back = useBack();
  const params = useLocalSearchParams<{ period?: string }>();
  const thisYear = todayKey().slice(0, 4);
  const asked = periodPattern.test(params.period ?? "") ? params.period! : "";
  // A year is shared as Wrapped, which opens once the year is over.
  const period = asked && (asked.length > 4 || asked < thisYear) ? asked : String(Number(thisYear) - 1);
  const { entries, loading, error, refresh } = useArchive();
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const [withNotes, setWithNotes] = useState(false);
  const [result, setResult] = useState("");
  const report = buildReport(entries, [], period);
  const message = shareText(report, chosen, withNotes);
  const count = report.sections.flatMap(section => section.entries).filter(entry => chosen.has(entry.id)).length;
  async function share() {
    setResult("");
    try {
      const done = await shareMessage(message);
      if (done) setResult(done === "copied" ? "Copied. Nothing was posted. Paste it wherever you like." : "Shared.");
    } catch { setResult("This could not be shared. You can select and copy the preview instead."); }
  }
  return <Page backLabel="Back" onBack={back} eyebrow={period.length === 4 ? `${period} Wrapped` : periodName(period)} title="Share" intro="Your review is private. Choose the records to include, check the preview, and only then share it.">
    <ArchiveStatus loading={loading} error={error} retry={() => void refresh()} />
    {!loading && !error && <>
      {report.sections.length ? <RecordPicker groups={report.sections} chosen={chosen} onChange={next => { setResult(""); setChosen(next); }} /> : <Text style={text.body}>There are no records for {periodName(period)} to share.</Text>}
      {count > 0 && <>
        <View style={[base.card, { paddingHorizontal: 14 }]}><ToggleRow title="Include my notes" detail="Adds the notes written on each chosen record." value={withNotes} onChange={setWithNotes} /></View>
        <Section title="Preview"><View style={[base.card, { padding: 16 }]}><Text selectable style={{ color: palette.ink, lineHeight: 22 }}>{message}</Text></View></Section>
        <Button icon={Platform.OS === "web" ? "copy-outline" : "share-outline"} title={`${Platform.OS === "web" ? "Copy" : "Share"} ${count} ${count === 1 ? "record" : "records"}`} onPress={() => void share()} />
      </>}
      {!!result && <Text accessibilityRole="alert" style={text.link}>{result}</Text>}
    </>}
  </Page>;
}
