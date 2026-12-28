import { useState } from "react";
import { Text, View } from "react-native";
import { Button, DateField } from "@/components/ui";
import { useDatabase } from "@/features/archive/DatabaseProvider";
import { statusChange } from "@/features/archive/draft";
import { updateEntry } from "@/features/entry/updateEntry";
import { passedPlans, planKey } from "@/features/overview/summary";
import { useSetting } from "@/hooks/useSetting";
import { shortDate, todayKey } from "@/lib/dates";
import { base, text } from "@/lib/theme";
import type { ArchiveEntry } from "@/types/entry";

const nothingKept: string[] = [];
/** One hope whose day has passed, asked about once. It is never called late. */
export function PassedPlan({ entries, today, onChanged }: { entries: ArchiveEntry[]; today: string; onChanged: () => void }) {
  const db = useDatabase();
  const kept = useSetting("kept-in-mind", nothingKept);
  const [dating, setDating] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const entry = kept.value && passedPlans(entries, today, kept.value)[0];
  if (!entry) return null;
  async function act(work: () => Promise<unknown>) {
    setBusy(true); setError("");
    try { await work(); setDating(""); onChanged(); } catch { setError("That could not be saved. Please try again."); }
    finally { setBusy(false); }
  }
  return <View style={[base.card, { padding: 16, gap: 10 }]}>
    <Text style={text.eyebrow}>Still on your mind?</Text>
    <Text style={text.label}>{entry.title}</Text>
    <Text style={text.body}>You had {shortDate(entry.targetDate)} in mind for this.</Text>
    {dating === entry.id && <DateField startOpen label="New date" value={entry.targetDate} onChange={targetDate => void act(() => updateEntry(db, entry.id, now => ({ targetDate, startDate: now.startDate > targetDate ? "" : now.startDate })))} />}
    {!!error && <Text accessibilityRole="alert" style={text.error}>{error}</Text>}
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      <Button tone="plain" title="Keep it" disabled={busy} onPress={() => void kept.save([...(kept.value ?? []), planKey(entry)].slice(-200))} />
      <Button tone="plain" title="Change the date" disabled={busy} onPress={() => setDating(now => now === entry.id ? "" : entry.id)} />
      <Button tone="plain" title="Let it go" disabled={busy} onPress={() => void act(() => updateEntry(db, entry.id, now => statusChange(now, "Abandoned", todayKey())))} />
    </View>
  </View>;
}
