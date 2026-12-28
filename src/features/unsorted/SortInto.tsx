import { useState } from "react";
import { Text, View } from "react-native";
import { Button } from "@/components/ui";
import { useDatabase } from "@/features/archive/DatabaseProvider";
import { sortInto } from "@/features/archive/draft";
import { updateEntry } from "@/features/entry/updateEntry";
import { text } from "@/lib/theme";
import { entryKinds, kindNames, type ArchiveEntry, type EntryKind } from "@/types/entry";

/** Gives an entry that was kept without a type one, with a single press. */
export function SortInto({ entry, onSorted }: { entry: ArchiveEntry; onSorted: () => void }) {
  const db = useDatabase();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function choose(kind: EntryKind) {
    setBusy(true); setError("");
    try { await updateEntry(db, entry.id, now => sortInto(now, kind)); onSorted(); }
    catch { setError("That could not be saved. Please try again."); }
    finally { setBusy(false); }
  }
  return <View style={{ gap: 8 }}>
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{entryKinds.map(kind => <Button key={kind} tone="plain" title={kindNames[kind]} label={`${kindNames[kind]}: ${entry.title}`} disabled={busy} onPress={() => void choose(kind)} />)}</View>
    {!!error && <Text accessibilityRole="alert" style={text.error}>{error}</Text>}
  </View>;
}
