import { useState } from "react";
import { Text, TextInput, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { AppShell } from "@/components/AppShell";
import { ArchiveStatus, EntryList } from "@/components/EntryList";
import { Button, Choices } from "@/components/ui";
import { filterEntries, groupByMonth, namesUsed, noFilters, type Filters } from "@/features/archive/filters";
import { useArchive } from "@/hooks/useArchive";
import { monthLabel } from "@/lib/dates";
import { base, palette, text, themed } from "@/lib/theme";
import { entryKinds, entryStatuses, type Workspace } from "@/types/entry";

const allProjects = "All projects";
const copy = {
  Personal: { eyebrow: "Your workspace", intro: "Make room for interests, intentions, and everyday moments.", add: "New entry" },
  Work: { eyebrow: "Your workspace", intro: "Keep a record of your projects, goals, accomplishments, and learning.", add: "Add work entry" },
  Timeline: { eyebrow: "Your life archive", intro: "Find the moments you’ve kept, in the order they happened.", add: "" },
} as const;

export function ArchiveScreen({ screen }: { screen: "Personal" | "Work" | "Timeline" }) {
  const router = useRouter();
  const { entries, loading, error, refresh } = useArchive();
  // Overview links here with a filter. A new request replaces whatever filters were set before.
  const { show, request } = useLocalSearchParams<{ show?: string; request?: string }>();
  const linked: Filters = { ...noFilters, ...(show === "achievements" ? { kind: "Achievement", status: "Completed" } : show === "inProgress" ? { status: "In progress" } : {}) };
  const [chosen, setChosen] = useState<{ request?: string; filters: Filters }>();
  const [showFilters, setShowFilters] = useState(false);
  const filters = chosen && chosen.request === request ? chosen.filters : linked;
  const change = (next: Partial<Filters>) => setChosen({ request, filters: { ...filters, ...next } });

  const area: Workspace | undefined = screen === "Timeline" ? undefined : screen;
  const inScope = area ? entries.filter(entry => entry.area === area) : entries;
  const visible = filterEntries(inScope, filters);
  const activeCount = [filters.area, filters.kind, filters.status].filter(value => value !== "All").length + (filters.project ? 1 : 0);
  const projects = namesUsed(inScope, "project");
  const filtering = activeCount > 0 || !!filters.query.trim();
  const add = () => router.push({ pathname: "/entry/[id]", params: { id: "new", area: area ?? "Personal" } });

  return <AppShell screen={screen}>
    <View style={{ gap: 6 }}><Text style={text.eyebrow}>{copy[screen].eyebrow}</Text><Text accessibilityRole="header" style={text.title}>{screen}</Text><Text style={text.body}>{copy[screen].intro}</Text></View>
    <View style={styles.searchRow}>
      <TextInput accessibilityLabel={area ? `Search ${area}` : "Search your archive"} value={filters.query} onChangeText={query => change({ query })} placeholder={area ? `Search ${area}` : "Search your archive"} placeholderTextColor={palette.muted} style={[base.field, { flex: 1, minWidth: 0 }]} />
      <Button tone="plain" title={activeCount ? `Filters · ${activeCount}` : "Filters"} icon={showFilters ? "chevron-up" : "options-outline"} onPress={() => setShowFilters(!showFilters)} />
    </View>
    {showFilters && <View style={[base.card, { padding: 14, gap: 10 }]}>
      {!area && <><Text style={text.label}>Area</Text><Choices label="Area" values={["All", "Personal", "Work"]} selected={filters.area} onSelect={value => change({ area: value })} /></>}
      <Text style={text.label}>Type</Text><Choices label="Type" values={["All", ...entryKinds]} selected={filters.kind} onSelect={value => change({ kind: value })} />
      <Text style={text.label}>Status</Text><Choices label="Status" values={["All", ...entryStatuses]} selected={filters.status} onSelect={value => change({ status: value })} />
      {projects.length > 0 && <><Text style={text.label}>Project</Text><Choices label="Project" values={[allProjects, ...projects]} selected={filters.project || allProjects} onSelect={value => change({ project: value === allProjects ? "" : value })} /></>}
    </View>}
    {!!copy[screen].add && <Button title={copy[screen].add} icon="add" onPress={add} />}
    {screen === "Work" && entries.some(entry => entry.area === "Work") && <Button tone="plain" icon="download-outline" title="Professional export" onPress={() => router.push("/export-work")} />}
    <ArchiveStatus loading={loading} error={error} retry={() => void refresh()} />
    {!loading && !error && <>
      {(inScope.length > 0 || filtering) && <Text accessibilityLiveRegion="polite" style={text.body}>{visible.length} {visible.length === 1 ? "entry" : "entries"}</Text>}
      {!visible.length ? <View style={[base.card, { padding: 20, gap: 12 }]}>
        <Text style={text.heading}>{filtering && inScope.length ? "No entries found" : "Nothing here yet"}</Text>
        <Text style={text.body}>{filtering && inScope.length ? "Try a different search or clear your filters." : "Capture something you did, noticed or want to remember."}</Text>
        {filtering && inScope.length ? <Button tone="plain" title="Clear filters" onPress={() => change(noFilters)} /> : <Button tone="plain" title="Capture a moment" onPress={add} />}
      </View> : screen === "Timeline"
        ? groupByMonth(visible).map(group => <View key={group.month} style={{ gap: 8 }}><Text accessibilityRole="header" style={text.eyebrow}>{monthLabel(group.month)}</Text><EntryList entries={group.entries} empty="" /></View>)
        : <EntryList entries={visible} empty="" />}
    </>}
  </AppShell>;
}
const styles = themed(() => ({ searchRow: { flexDirection: "row", gap: 8 } }));
