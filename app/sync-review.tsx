import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { useDatabase } from "@/features/archive/DatabaseProvider";
import { Button, Page } from "@/components/ui";
import { differences } from "@/features/sync/differences";
import { useSync } from "@/features/sync/SyncProvider";
import { useBack } from "@/hooks/useBack";
import { monthLabel } from "@/lib/dates";
import { base, palette, text } from "@/lib/theme";
import { listConflicts, resolveConflict, type Conflict } from "@/services/sync";

/** Records changed on two devices, one card each, until the person picks a version. */
export default function SyncReviewRoute() {
  const db = useDatabase();
  const back = useBack();
  const { revision, syncNow } = useSync();
  const [conflicts, setConflicts] = useState<Conflict[] | null>(null);
  const [problem, setProblem] = useState("");
  const load = useCallback(() => listConflicts(db).then(setConflicts, () => setProblem("These records could not be loaded.")), [db]);
  useEffect(() => { void load(); }, [load, revision]);
  async function choose(conflict: Conflict, keep: "mine" | "theirs") {
    setProblem("");
    try { await resolveConflict(db, conflict, keep); syncNow(); }
    catch { setProblem("This record could not be settled, because it changed again or could not be saved. Look at it once more."); }
    await load();
  }
  return <Page article={!conflicts?.length} backLabel="Back" onBack={back} eyebrow="Sync" title="Choose versions" intro="These records were changed in two places. Pick the version to keep. The history from both stays.">
    {!!problem && <Text accessibilityRole="alert" style={text.error}>{problem}</Text>}
    {!conflicts ? !problem && <ActivityIndicator color={palette.green} /> : conflicts.length === 0 && <Text style={text.body}>Nothing needs your attention.</Text>}
    {conflicts?.map(conflict => <View key={`${conflict.type}-${conflict.mine.id}`} style={[base.card, { padding: 16, gap: 12 }]}>
      <Text accessibilityRole="header" style={text.label}>{conflict.type === "entry" ? conflict.mine.title : `Reflection for ${monthLabel(conflict.mine.id)}`}</Text>
      {conflict.theirs.deleted ? <Text style={text.body}>This entry was deleted on another device. Here it has newer changes, a voice note or a file.</Text>
        : differences(conflict).map(item => <View key={item.label} style={{ gap: 4 }}>
          <Text style={text.eyebrow}>{item.label}</Text>
          <Text style={text.body}><Text style={text.label}>This device: </Text>{item.mine}</Text>
          <Text style={text.body}><Text style={text.label}>Other device: </Text>{item.theirs}</Text>
        </View>)}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <Button title={conflict.theirs.deleted ? "Keep this entry" : "Keep this device’s version"} onPress={() => void choose(conflict, "mine")} />
        <Button tone="plain" title={conflict.theirs.deleted ? "Delete it here too" : "Use the other version"} onPress={() => void choose(conflict, "theirs")} />
      </View>
    </View>)}
  </Page>;
}
