import { useEffect, useState } from "react";
import { Image, Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { EntryList } from "@/components/EntryList";
import { Button, Section } from "@/components/ui";
import { useDatabase } from "@/features/archive/DatabaseProvider";
import { happenedOn } from "@/features/archive/days";
import { countLabel, highlights, repeated, sorts, type Report } from "@/features/wrapped/report";
import { usePhoto } from "@/hooks/usePhoto";
import { monthLabel, todayKey } from "@/lib/dates";
import { base, palette, serif, text, themed } from "@/lib/theme";
import { listPhotos, type EntryPhoto } from "@/services/database";
import type { ArchiveEntry } from "@/types/entry";

const shownAtFirst = 5;
const mostPhotos = 6;
const chartHeight = 112;

/** What a finished year, or any month or quarter, held. Counts describe it. They never score it or compare it with another. */
export function ReportView({ report, wide }: { report: Report; /** Sets things side by side on the website. */ wide?: boolean }) {
  const { months, moments, busiest, tied } = highlights(report);
  const areas = (["Personal", "Work"] as const).map(area => ({ area, count: report.moments.filter(entry => entry.area === area).length })).filter(item => item.count);
  const stats = sorts(report);
  const apart = report.others.length;
  const headline = moments > 0 ? <Text style={styles.headline}>You kept <Text style={styles.strong}>{countLabel(moments, "moment")}</Text>{report.months.length > 1 && months > 0 ? <> across <Text style={styles.strong}>{countLabel(months, "month")}</Text></> : null}.</Text>
    : apart > 0 && <Text style={styles.headline}>Nothing here was finished yet, and that is fine.</Text>;
  // Says what the number holds, so nothing planned passes for something done.
  const facts = [
    moments > 0 && "Each moment counts once, on the day it happened or was finished.",
    moments > 0 && apart > 0 && `${apart} more ${apart === 1 ? "was" : "were"} planned or under way, and ${apart === 1 ? "is" : "are"} listed apart.`,
    report.writtenLater > 0 && `${countLabel(report.writtenLater, "moment")} here ${report.writtenLater === 1 ? "was" : "were"} written down later.`,
    report.lookedBack > 0 && `In this time you also wrote down ${countLabel(report.lookedBack, "earlier moment")}.`,
  ].filter(Boolean).join(" ");
  const about = !!facts && <Text style={text.small}>{facts}</Text>;
  const numbers = stats.length > 0 && <View style={{ flexDirection: "row", gap: 8 }}>{stats.map(({ label, count }) => <View key={label} style={[base.card, { flex: 1, padding: stats.length > 3 ? 10 : 14, gap: 4 }]}><Text style={styles.number}>{count}</Text><Text style={text.small}>{label}</Text></View>)}</View>;
  const again = repeated(report);
  const shared = again.length > 0 && <Section title="What came back"><View style={[base.card, { padding: 16, gap: 8 }]}>{again.map(item => <Text key={`${item.kind} ${item.name}`} style={text.body}>{item.kind === "project" ? <>{countLabel(item.count, "moment")} belonged to <Text style={text.label}>{item.name}</Text>.</> : <><Text style={text.label}>{item.name}</Text> was part of {countLabel(item.count, "moment")}.</>}</Text>)}</View></Section>;
  const chart = report.months.length > 1 && !!busiest && <MonthChart report={report} busiest={busiest} tied={tied} />;
  const places = areas.length > 1 && <Section title="Where it happened"><View style={[base.card, { padding: 16, gap: 12 }]}>{areas.map(({ area, count: value }) => <View key={area} accessible accessibilityLabel={`${area}: ${countLabel(value, "moment")}`} style={{ gap: 6 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}><Text style={text.label}>{area}</Text><Text style={text.body}>{value}</Text></View>
      <View style={{ height: 8, borderRadius: 4, backgroundColor: palette.wash }}><View style={{ height: 8, borderRadius: 4, backgroundColor: palette.fill, width: `${(value / Math.max(...areas.map(item => item.count))) * 100}%` }} /></View>
    </View>)}</View></Section>;
  const words = report.reflections.length > 0 && <Section title="In your words"><View style={{ gap: 10 }}>{report.reflections.map(item => <View key={item.month} style={styles.quote}><Text style={text.eyebrow}>{monthLabel(item.month)}</Text><Text style={styles.words}>{item.note}</Text></View>)}</View></Section>;
  const counted = new Set(report.moments);
  const lists = report.sections.map(section => <ShortList key={`${report.period}-${section.id}`} title={section.title} entries={section.entries} dateFor={entry => (counted.has(entry) && happenedOn(entry)) || entry.date} />);
  if (wide) return <>
    {headline}{about}
    <View style={styles.columns}><View style={{ flex: 1.7, minWidth: 0 }}>{chart || places}</View><View style={{ flex: 1, gap: 14, marginTop: 10 }}>{numbers}{!!chart && places}{shared}</View></View>
    {words}
    <Photos entries={report.entries} />
    <View style={styles.columns}>{[0, 1].map(side => <View key={side} style={{ flex: 1, minWidth: 0, gap: 20 }}>{lists.filter((_, i) => i % 2 === side)}</View>)}</View>
  </>;
  return <>{headline}{about}{numbers}{chart}{places}{shared}<Photos entries={report.entries} />{words}{lists}</>;
}

function MonthChart({ report, busiest, tied }: { report: Report; tied: boolean; busiest: { month: string; count: number } }) {
  const router = useRouter();
  const thisMonth = todayKey().slice(0, 7);
  return <Section title="Month by month"><View style={[base.card, { padding: 16, paddingBottom: 8, gap: 12 }]}>
    <Text style={text.body}>{!tied && <><Text style={text.label}>{monthLabel(busiest.month).split(" ")[0]}</Text> held the most, with {countLabel(busiest.count, "moment")}. </>}Choose a month to look closer.</Text>
    <View style={{ flexDirection: "row" }}>{report.months.map(({ month, count }) => <Pressable key={month} accessibilityRole="button" accessibilityLabel={`${monthLabel(month)}: ${countLabel(count, "moment")}`} disabled={month > thisMonth}
      onPress={() => router.push({ pathname: "/review", params: { period: month } })} style={({ pressed }) => [styles.column, pressed && { opacity: 0.6 }]}>
      <View style={{ height: chartHeight + 18, alignSelf: "stretch", alignItems: "center", justifyContent: "flex-end", borderBottomWidth: 1, borderBottomColor: palette.line }}>
        {count === busiest.count && <Text style={styles.value}>{count}</Text>}
        {count > 0 && <View style={{ width: "70%", maxWidth: 24, height: Math.max(4, (count / busiest.count) * chartHeight), borderTopLeftRadius: 4, borderTopRightRadius: 4, backgroundColor: palette.fill }} />}
      </View>
      <Text style={text.small}>{monthLabel(month).slice(0, report.months.length > 3 ? 1 : 3)}</Text>
    </Pressable>)}</View>
  </View></Section>;
}

function Photos({ entries }: { entries: ArchiveEntry[] }) {
  const db = useDatabase();
  const [photos, setPhotos] = useState<EntryPhoto[]>([]);
  useEffect(() => {
    let active = true;
    // The rest of the review does not depend on photos, so it stays as it is if they cannot be read.
    listPhotos(db).then(found => {
      if (!active) return;
      const ids = new Set(entries.map(entry => entry.id));
      const inside = found.filter(photo => ids.has(photo.entryId));
      // Spread over the whole period, not just its first days.
      setPhotos(inside.length <= mostPhotos ? inside : Array.from({ length: mostPhotos }, (_, i) => inside[Math.floor((i * inside.length) / mostPhotos)]));
    }, () => undefined);
    return () => { active = false; };
  }, [db, entries]);
  if (!photos.length) return null;
  return <Section title="In pictures"><View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{photos.map(photo => <PhotoTile key={photo.id} photo={photo} title={entries.find(entry => entry.id === photo.entryId)?.title ?? ""} />)}</View></Section>;
}
function PhotoTile({ photo, title }: { photo: EntryPhoto; title: string }) {
  const router = useRouter();
  const { uri, failed } = usePhoto(photo);
  return <Pressable accessibilityRole="button" accessibilityLabel={`Photo from ${title}`} onPress={() => router.push({ pathname: "/entry/[id]", params: { id: photo.entryId } })} style={styles.photo}>
    {!!uri && <Image source={{ uri }} onError={failed} resizeMode="cover" style={{ width: "100%", height: "100%" }} />}
  </Pressable>;
}

function ShortList({ title, entries, dateFor }: { title: string; entries: ArchiveEntry[]; dateFor: (entry: ArchiveEntry) => string }) {
  const [all, setAll] = useState(false);
  return <Section title={title}>
    <EntryList entries={all ? entries : entries.slice(0, shownAtFirst)} dateFor={dateFor} empty="" />
    {entries.length > shownAtFirst && <Button tone="plain" title={all ? "Show fewer" : `Show all ${entries.length}`} onPress={() => setAll(now => !now)} />}
  </Section>;
}

const styles = themed(() => ({
  columns: { flexDirection: "row", alignItems: "flex-start", gap: 32 },
  headline: { color: palette.muted, fontSize: 26, lineHeight: 34, fontFamily: serif, marginTop: 8, marginBottom: 4 },
  strong: { color: palette.ink, fontWeight: "600" },
  number: { color: palette.ink, fontSize: 32, fontWeight: "600", fontFamily: serif },
  column: { flex: 1, alignItems: "center", gap: 4, minHeight: 44 },
  value: { color: palette.ink, fontSize: 12, fontWeight: "700", marginBottom: 3 },
  photo: { flexGrow: 1, flexBasis: "30%", minWidth: 96, maxWidth: 320, aspectRatio: 1, borderRadius: 14, overflow: "hidden", backgroundColor: palette.wash },
  quote: { borderLeftWidth: 3, borderLeftColor: palette.fill, paddingLeft: 16, paddingVertical: 4, gap: 6 },
  words: { color: palette.ink, fontSize: 19, lineHeight: 28, fontStyle: "italic", fontFamily: serif },
}));
