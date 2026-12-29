import { useMemo, useState, type ReactNode } from "react";
import { Pressable, Text, TextInput, View, useWindowDimensions } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { AppShell } from "@/components/AppShell";
import { ArchiveStatus, EntryList } from "@/components/EntryList";
import { site as wideStyles, sticky } from "@/components/Site";
import { Button, Choices, ToggleRow } from "@/components/ui";
import { filterEntries, filterReflections, namesUsed, noFilters, type Filters } from "@/features/archive/filters";
import { GlanceView } from "@/features/archive/GlanceView";
import { groupFor } from "@/features/archive/groups";
import { useArchive } from "@/hooks/useArchive";
import { useSite } from "@/hooks/useSite";
import { monthLabel, monthNames } from "@/lib/dates";
import { WIDE, base, palette, serif, text, themed } from "@/lib/theme";
import { onWeb } from "@/lib/web";
import { entryKinds, entryStatuses, kindNames, statusNames, unsortedName, type Workspace } from "@/types/entry";

const typeNames = { All: "All", ...kindNames, Unsorted: unsortedName };
const allProjects = "All projects";
const anyTime = "Any time";
/** Long lists are drawn a part at a time, so a large archive stays quick to open and search. */
const rowsAtATime = 60;
const copy = {
  Personal: { eyebrow: "Your workspace", intro: "Make room for interests, intentions, and everyday moments." },
  Work: { eyebrow: "Your workspace", intro: "Keep a record of your projects, goals, accomplishments, and learning." },
  Timeline: { eyebrow: "Your life archive", intro: "Find the moments you’ve kept, in the order they happened." },
} as const;

export function ArchiveScreen({ screen }: { screen: "Personal" | "Work" | "Timeline" }) {
  const router = useRouter();
  const { entries, threads, reflections, files, loading, error, refresh } = useArchive();
  // Overview links here with a filter. A new request replaces whatever filters were set before.
  const { show, request } = useLocalSearchParams<{ show?: string; request?: string }>();
  const linked: Filters = useMemo(() => ({ ...noFilters, ...(show === "achievements" ? { kind: "Achievement", status: "Completed" } : show === "inProgress" ? { status: "In progress" } : {}) }), [show]);
  const [chosen, setChosen] = useState<{ request?: string; filters: Filters }>();
  const [panel, setPanel] = useState<"" | "filters" | "time">("");
  const { site, roomy } = useSite();
  const wide = useWindowDimensions().width >= WIDE;
  const [whole, setWhole] = useState(false);
  const [limit, setLimit] = useState(rowsAtATime);
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const filters = chosen && chosen.request === request ? chosen.filters : linked;
  const change = (next: Partial<Filters>) => { setLimit(rowsAtATime); setChosen({ request, filters: { ...filters, ...next } }); };
  const toggle = (next: typeof panel) => setPanel(now => now === next ? "" : next);

  const area: Workspace | undefined = screen === "Timeline" ? undefined : screen;
  const inScope = useMemo(() => area ? entries.filter(entry => entry.area === area) : entries, [area, entries]);
  const notes = useMemo(() => area ? [] : reflections.filter(item => item.note), [area, reflections]);
  const visible = useMemo(() => filterEntries(inScope, filters, files), [files, filters, inScope]);
  const words = useMemo(() => filterReflections(notes, filters), [filters, notes]);
  const projects = namesUsed(inScope, "project");
  const active = [
    filters.area !== "All" && { label: filters.area, off: { area: "All" } },
    filters.kind !== "All" && { label: typeNames[filters.kind], off: { kind: "All" } }, filters.status !== "All" && { label: statusNames[filters.status], off: { status: "All" } },
    filters.milestones && { label: "Milestones", off: { milestones: false } },
    filters.project && { label: filters.project, off: { project: "" } },
  ].filter(item => !!item) as { label: string; off: Partial<Filters> }[];
  const filtering = active.length > 0 || !!filters.time || !!filters.query.trim();
  const groups = useMemo(() => groupFor(screen, visible, words, filtering), [filtering, screen, visible, words]);
  const empty = !visible.length && !words.length;

  const glancing = !area && whole;

  // Only as many rows as were asked for. A project shows its latest few until it is opened.
  let left = limit;
  let more = false;
  const drawn = groups.flatMap(group => {
    if (left <= 0) { more = true; return []; }
    const most = group.shortTo && !opened.has(group.key) ? Math.min(group.shortTo, left) : left;
    const rows = group.entries.slice(0, most);
    if (rows.length < Math.min(group.entries.length, (!opened.has(group.key) && group.shortTo) || Infinity)) more = true;
    left -= Math.max(rows.length, 1);
    return [{ ...group, rows }];
  });

  const months = [...inScope.map(entry => entry.date.slice(0, 7)), ...notes.map(item => item.month)];
  const search = <TextInput accessibilityLabel={area ? `Search ${area}` : "Search your archive"} value={filters.query} onChangeText={query => change({ query })} placeholder={area ? `Search ${area}` : "Search your archive"} placeholderTextColor={palette.muted} style={[base.field, !site && { flex: 1, minWidth: 0 }]} />;
  const status = !loading && !error && (inScope.length > 0 || notes.length > 0) && <View style={styles.status}>
      <Text accessibilityLiveRegion="polite" style={[text.body, { marginRight: 4 }]}>{visible.length} {visible.length === 1 ? "entry" : "entries"}{words.length > 0 && ` · ${words.length} monthly ${words.length === 1 ? "reflection" : "reflections"}`}</Text>
      {active.map(({ label, off }) => <Pressable key={label} accessibilityRole="button" accessibilityLabel={`Remove filter: ${label}`} hitSlop={6} onPress={() => change(off)} style={styles.chip}><Text style={styles.chipText}>{label}</Text><Ionicons name="close" size={15} color={palette.green} /></Pressable>)}
      {filtering && <Pressable accessibilityRole="button" accessibilityLabel="Clear search and filters" onPress={() => { change(noFilters); setPanel(""); }} style={styles.clear}><Text style={text.link}>Clear</Text></Pressable>}
    </View>;
  const choices = <>
      {!area && <><Text style={[text.label, site && { marginTop: 10 }]}>Area</Text><Choices list={site} label="Area" values={["All", "Personal", "Work"]} selected={filters.area} onSelect={value => change({ area: value })} /></>}
      <Text style={[text.label, site && { marginTop: 10 }]}>Type</Text><Choices list={site} label="Type" values={["All", ...entryKinds, ...(inScope.some(entry => entry.extra.unsorted) || filters.kind === "Unsorted" ? ["Unsorted" as const] : [])]} names={typeNames} selected={filters.kind} onSelect={value => change({ kind: value })} />
      <Text style={[text.label, site && { marginTop: 10 }]}>Status</Text><Choices list={site} label="Status" values={["All", ...entryStatuses]} names={{ All: "All", ...statusNames }} selected={filters.status} onSelect={value => change({ status: value })} />
      {inScope.some(entry => entry.extra.milestone) && <ToggleRow title="Only milestones" value={filters.milestones} onChange={milestones => change({ milestones })} />}
      {projects.length > 0 && <><Text style={[text.label, site && { marginTop: 10 }]}>Project</Text><Choices list={site} label="Project" values={[allProjects, ...projects]} selected={filters.project || allProjects} onSelect={value => change({ project: value === allProjects ? "" : value })} /></>}
  </>;
  const view = <Choices label="Show Timeline as" values={["A list", "Life at a glance"]} selected={glancing ? "Life at a glance" : "A list"} onSelect={value => setWhole(value !== "A list")} />;
  const work = screen === "Work" && inScope.length > 0 && <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}><Button tone="plain" icon="person-outline" title="Professional profile" onPress={() => router.push("/profile")} /><Button tone="plain" icon="download-outline" title="Professional export" onPress={() => router.push("/export-work")} /></View>;
  const state = <ArchiveStatus loading={loading} error={error} retry={() => void refresh()} />;
  const dated = roomy && screen !== "Work";
  const projectCards = roomy && screen === "Work";
  const inGrid = (cards: ReactNode) => projectCards ? <View style={styles.projects}>{cards}</View> : cards;
  const results = <>
      {empty && <View style={[base.card, { padding: 20, gap: 12 }]}>
        <Text style={text.heading}>{filtering && (inScope.length || notes.length) ? "No entries found" : "Nothing here yet"}</Text>
        <Text style={text.body}>{filtering && (inScope.length || notes.length) ? "Try a different search or clear your filters." : "Capture something you did, noticed or want to remember."}</Text>
      </View>}
      {glancing && <GlanceView entries={visible} threads={threads} onMonth={time => { change({ time }); setWhole(false); }} />}
      {!glancing && inGrid(drawn.map(group => {
        const heading = screen === "Work" ? <View style={{ marginTop: 8 }}><Text accessibilityRole="header" style={text.heading}>{group.title}</Text>{group.open > 0 && <Text style={text.small}>{group.open} still open</Text>}</View> : <Text accessibilityRole="header" style={text.eyebrow}>{group.title}</Text>;
        const body = <>
        {!!group.reflection && <Pressable accessibilityRole="button" accessibilityLabel={`Monthly reflection for ${group.title}. Open the monthly plan`} onPress={() => router.push({ pathname: "/monthly-plan", params: { month: group.key } })} style={styles.reflection}>
          <Text style={text.small}>Monthly reflection</Text><Text numberOfLines={5} style={styles.words}>{group.reflection}</Text>
        </Pressable>}
        {group.rows.length > 0 && <EntryList entries={group.rows} files={files} empty="" hideArea={!!area} hideProject={screen === "Work"} />}
        {!!group.shortTo && group.entries.length > group.shortTo && <Button tone="plain" title={opened.has(group.key) ? "Show fewer" : `Show all ${group.entries.length}`} label={opened.has(group.key) ? `Show fewer from ${group.title}` : `Show all ${group.entries.length} from ${group.title}`} onPress={() => setOpened(now => { const next = new Set(now); if (!next.delete(group.key)) next.add(group.key); return next; })} />}
        </>;
        // Beside its entries on a wide page, and above them everywhere else.
        if (dated) return <View key={group.key} style={styles.dated}><View style={styles.datedLabel}>{heading}</View><View style={{ flex: 1, minWidth: 0, gap: 8 }}>{body}</View></View>;
        return <View key={group.key} style={[{ gap: 8 }, projectCards && styles.project]}>{heading}{body}</View>;
      }))}
      {more && !glancing && <Button tone="plain" title="Show more" onPress={() => setLimit(limit + rowsAtATime)} />}
  </>;
  const onNearEnd = more ? () => setLimit(limit + rowsAtATime) : undefined;

  if (site) return <AppShell screen={screen} onNearEnd={onNearEnd}>
    <View style={styles.siteTop}>
      <View style={{ flex: 1, gap: 8 }}><Text style={text.eyebrow}>{copy[screen].eyebrow}</Text><Text accessibilityRole="header" style={[wideStyles.display, wideStyles.article]}>{screen}</Text><Text style={[wideStyles.lead, { fontSize: 16 }]}>{copy[screen].intro}</Text></View>
      {work}{!area && entries.length > 0 && view}
    </View>
    {state}
    {!loading && !error && <View style={wideStyles.columns}>
      {(inScope.length > 0 || notes.length > 0) && <View {...onWeb({ role: "search" })} aria-label="Search and filters" style={[styles.rail, sticky()]}>
        {search}
        {!area && <TimeChoices plain months={months} time={filters.time} onChange={time => change({ time })} />}
        {choices}
      </View>}
      <View style={{ flex: 1, minWidth: 0, gap: 18 }}>{status}{results}</View>
    </View>}
  </AppShell>;
  return <AppShell screen={screen} onNearEnd={onNearEnd}>
    <View style={{ gap: 6 }}><Text style={text.eyebrow}>{copy[screen].eyebrow}</Text><Text accessibilityRole="header" style={text.title}>{screen}</Text><Text style={text.body}>{copy[screen].intro}</Text></View>
    <View style={styles.row}>
      {search}
      <Button tone="plain" title="Filters" icon={panel === "filters" ? "chevron-up" : "options-outline"} onPress={() => toggle("filters")} />
    </View>
    {!area && (inScope.length > 0 || notes.length > 0) && <Pressable accessibilityRole="button" accessibilityLabel={`${filters.time ? monthLabel(filters.time) : anyTime}. Go to a year or month`} accessibilityState={{ expanded: panel === "time" }} onPress={() => toggle("time")} style={styles.time}>
      <Ionicons name="calendar-outline" size={18} color={palette.green} /><Text style={[text.label, { flex: 1 }]}>{filters.time ? monthLabel(filters.time) : "Go to a year or month"}</Text><Ionicons name={panel === "time" ? "chevron-up" : "chevron-down"} size={16} color={palette.muted} />
    </Pressable>}
    {status}
    {panel === "time" && <TimeChoices months={months} time={filters.time} onChange={time => { change({ time }); if (time.length !== 4) setPanel(""); }} />}
    {panel === "filters" && <View style={[base.card, { padding: 14, gap: 10 }]}>
      {choices}
      <Button title={empty ? "Nothing matches" : `Show ${visible.length} ${visible.length === 1 ? "entry" : "entries"}`} disabled={empty} onPress={() => setPanel("")} />
    </View>}
    {!area && entries.length > 0 && <>
      {!wide && <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}><Button tone="plain" icon="git-commit-outline" title="Life threads" onPress={() => router.push("/threads")} /><Button tone="plain" icon="leaf-outline" title="Growth map" onPress={() => router.push("/growth")} /></View>}
      {view}
    </>}
    {work}
    {state}
    {!loading && !error && <>
      {results}
    </>}
  </AppShell>;
}

/** Years that hold something, then the months of the chosen year that do. */
function TimeChoices({ months, time, onChange, plain }: { /** Without a card around it. */ plain?: boolean; months: string[]; time: string; onChange: (time: string) => void }) {
  const held = [...new Set(months)].sort();
  const year = time.slice(0, 4);
  const years = [...new Set(held.map(month => month.slice(0, 4)))].reverse();
  const inYear = held.filter(month => month.startsWith(year));
  const whole = `All of ${year}`;
  return <View style={plain ? { gap: 10 } : [base.card, { padding: 14, gap: 10 }]}>
    <Text style={[text.label, plain && { marginTop: 10 }]}>Year</Text><Choices small={plain} label="Year" values={[anyTime, ...years]} selected={year || anyTime} onSelect={value => onChange(value === anyTime ? "" : value)} />
    {!!year && <><Text style={text.label}>Month</Text><Choices small={plain} label="Month" values={[year, ...inYear]} names={Object.fromEntries([[year, whole], ...inYear.map(month => [month, monthNames[Number(month.slice(5)) - 1]])]) as Record<string, string>} selected={time} onSelect={onChange} /></>}
  </View>;
}
const styles = themed(() => ({
  row: { flexDirection: "row", gap: 8 },
  siteTop: { flexDirection: "row", alignItems: "flex-end", gap: 32, paddingBottom: 28, borderBottomWidth: 1, borderBottomColor: palette.line },
  rail: { width: 244, gap: 10, paddingRight: 4, paddingBottom: 8 },
  dated: { flexDirection: "row", gap: 24, marginBottom: 6 }, datedLabel: { width: 124, paddingTop: 16 },
  projects: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-start", gap: 24 }, project: { flexBasis: "45%", flexGrow: 1, minWidth: 0 },
  time: { ...base.field, flexDirection: "row", alignItems: "center", gap: 10 },
  status: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, minHeight: 36 },
  chip: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 36, paddingHorizontal: 12, borderRadius: 18, backgroundColor: palette.wash },
  chipText: { color: palette.green, fontSize: 13, fontWeight: "600" },
  clear: { minHeight: 44, justifyContent: "center", paddingHorizontal: 6 },
  reflection: { borderLeftWidth: 3, borderLeftColor: palette.fill, paddingLeft: 14, paddingVertical: 4, gap: 4 },
  words: { color: palette.ink, fontSize: 18, lineHeight: 26, fontStyle: "italic", fontFamily: serif },
}));
