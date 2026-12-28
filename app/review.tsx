import { useMemo, useState } from "react";
import { Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ArchiveStatus } from "@/components/EntryList";
import { Button, Choices, MonthSwitcher, Page } from "@/components/ui";
import { buildReport, isUnfinished, monthsIn, periodName, periodPattern, quarterOf } from "@/features/wrapped/report";
import { ReportView } from "@/features/wrapped/ReportView";
import { useArchive } from "@/hooks/useArchive";
import { useBack } from "@/hooks/useBack";
import { addMonths, todayKey } from "@/lib/dates";
import { base, text } from "@/lib/theme";

const lengths = ["Month", "Quarter"] as const;

/** A month or quarter, looked back on. Years are for Wrapped. */
export default function ReviewRoute() {
  const back = useBack();
  const router = useRouter();
  const { period: asked = "" } = useLocalSearchParams<{ period?: string }>();
  const thisMonth = todayKey().slice(0, 7);
  const known = periodPattern.test(asked) && asked.length > 4 && monthsIn(asked)[0] <= thisMonth ? asked : thisMonth;
  const [length, setLength] = useState<(typeof lengths)[number]>(known.includes("Q") ? "Quarter" : "Month");
  // One month is remembered, so going from a month to its quarter and back stays in the same place.
  const [month, setMonth] = useState(monthsIn(known)[0]);
  const period = length === "Quarter" ? quarterOf(month) : month;
  const { entries, reflections, loading, error, refresh } = useArchive();
  const report = useMemo(() => buildReport(entries, reflections, period), [entries, reflections, period]);
  const move = (to: string) => setMonth(to > thisMonth ? thisMonth : to);
  return <Page backLabel="Back" onBack={back} eyebrow={isUnfinished(period, thisMonth) ? "So far" : "In review"} title={periodName(period)} tabTitle="In review">
    <Choices label="Length" values={lengths} selected={length} onSelect={setLength} />
    {length === "Month" ? <MonthSwitcher month={month} onChange={move} /> : <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      <Button tone="plain" icon="chevron-back" title={periodName(quarterOf(addMonths(month, -3)))} onPress={() => move(addMonths(month, -3))} />
      {quarterOf(month) !== quarterOf(thisMonth) && <Button tone="plain" icon="chevron-forward" title={periodName(quarterOf(addMonths(month, 3)))} onPress={() => move(addMonths(month, 3))} />}
    </View>}
    <ArchiveStatus loading={loading} error={error} retry={() => void refresh()} />
    {!loading && !error && (report.entries.length || report.reflections.length ? <>
      <ReportView report={report} />
      {report.entries.length > 0 && <Button icon="share-outline" title="Choose what to share" onPress={() => router.push({ pathname: "/share-wrapped", params: { period } })} />}
    </> : <View style={[base.card, { padding: 20 }]}><Text style={text.body}>Nothing was captured for {periodName(period)}. A review builds itself from what you keep.</Text></View>)}
  </Page>;
}
