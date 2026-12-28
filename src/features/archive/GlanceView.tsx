import { Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { glance, type GlanceYear } from "@/features/archive/glance";
import { monthLabel, monthNames, shortDate } from "@/lib/dates";
import { base, palette, serif, text, themed } from "@/lib/theme";
import type { ArchiveEntry } from "@/types/entry";

const tallest = 56;
/** A life at a glance: each year as twelve months, with its milestones and the threads that ran through it. */
export function GlanceView({ entries, threads, onMonth }: { entries: ArchiveEntry[]; threads: ArchiveEntry[]; onMonth: (month: string) => void }) {
  const years = glance(entries, threads);
  const most = Math.max(1, ...years.flatMap(item => item.months.map(month => month.count)));
  return <View style={{ gap: 14 }}>
    <Text style={text.small}>Each bar is a month, taller when you kept more. A dot marks a milestone. Choose a month to read it.</Text>
    {years.map(item => <Year key={item.year} item={item} most={most} onMonth={onMonth} />)}
  </View>;
}
function Year({ item, most, onMonth }: { item: GlanceYear; most: number; onMonth: (month: string) => void }) {
  const router = useRouter();
  const quiet = !item.count && !item.threads.length;
  return <View style={[base.card, { padding: quiet ? 12 : 18, paddingHorizontal: 18, gap: 12 }]}>
    <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" }}>
      <Text accessibilityRole="header" style={styles.year}>{item.year}</Text>
      <Text style={text.small}>{item.count ? `${item.count} ${item.count === 1 ? "entry" : "entries"}` : "Nothing kept"}</Text>
    </View>
    {!quiet && <View style={{ flexDirection: "row" }}>{item.months.map(({ month, count, milestones }, i) => <Pressable key={month} disabled={!count} accessibilityRole="button" accessibilityLabel={`${monthLabel(month)}. ${count} ${count === 1 ? "entry" : "entries"}${milestones ? `, ${milestones} ${milestones === 1 ? "milestone" : "milestones"}` : ""}`} onPress={() => onMonth(month)} style={({ pressed }) => [styles.month, pressed && { opacity: 0.6 }]}>
      <View style={[styles.dot, !milestones && { backgroundColor: "transparent" }]} />
      <View style={[styles.bar, count ? { height: Math.max(6, Math.round(tallest * count / most)) } : styles.none]} />
      <Text style={text.small}>{monthNames[i][0]}</Text>
    </Pressable>)}</View>}
    {item.threads.map(thread => <Pressable key={thread.id} accessibilityRole="button" accessibilityLabel={`Life thread ${thread.title}, ${monthNames[thread.from]} to ${monthNames[thread.to]}`} onPress={() => router.push({ pathname: "/thread", params: { id: thread.id } })} style={{ gap: 5, minHeight: 32, justifyContent: "center" }}>
      <Text numberOfLines={1} style={text.small}>{thread.title}</Text>
      <View style={styles.track}><View style={[styles.run, { marginLeft: `${thread.from / 12 * 100}%`, width: `${(thread.to - thread.from + 1) / 12 * 100}%` }]} /></View>
    </Pressable>)}
    {item.milestones.map(entry => <Pressable key={entry.id} accessibilityRole="button" accessibilityLabel={`Milestone. ${entry.title}. ${shortDate(entry.date)}`} onPress={() => router.push({ pathname: "/entry/[id]", params: { id: entry.id } })} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 40 }}>
      <View style={styles.dot} /><Text style={styles.moment}>{entry.title}</Text><Text style={text.small}>{shortDate(entry.date)}</Text>
    </Pressable>)}
  </View>;
}
const styles = themed(() => ({
  year: { color: palette.ink, fontFamily: serif, fontSize: 26, fontWeight: "600" },
  month: { flex: 1, height: tallest + 44, alignItems: "center", justifyContent: "flex-end", gap: 5 },
  bar: { width: "62%", maxWidth: 26, borderTopLeftRadius: 4, borderTopRightRadius: 4, backgroundColor: palette.fill },
  none: { height: 2, backgroundColor: palette.line },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: palette.green },
  track: { height: 3, borderRadius: 2, backgroundColor: palette.line },
  run: { height: 3, borderRadius: 2, backgroundColor: palette.green },
  moment: { flex: 1, color: palette.ink, fontFamily: serif, fontSize: 17, lineHeight: 23 },
}));
