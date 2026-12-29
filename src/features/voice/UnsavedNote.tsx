import { useCallback, useState } from "react";
import { Text, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { Button } from "@/components/ui";
import { useDatabase } from "@/features/archive/DatabaseProvider";
import { handSkill } from "@/features/growth/growth";
import { draftPlace } from "@/features/voice/draftPlace";
import { momentLabel } from "@/lib/dates";
import { base, text } from "@/lib/theme";
import { listUnsavedDrafts, moveDraftFiles, type UnsavedDraft } from "@/services/captures";
import type { ArchiveEntry } from "@/types/entry";

/** Leads back to recordings and files that were never saved, for example because the phone switched off. */
export function UnsavedNote({ entries }: { entries: ArchiveEntry[] }) {
  const db = useDatabase();
  const router = useRouter();
  const [unsaved, setUnsaved] = useState<UnsavedDraft[]>([]);
  useFocusEffect(useCallback(() => {
    let active = true;
    // It waits for a form that was closed a moment ago to finish keeping its recording.
    const timer = setTimeout(() => { listUnsavedDrafts(db).then(found => { if (active) setUnsaved(found); }, () => undefined); }, 400);
    return () => { active = false; clearTimeout(timer); };
  }, [db]));
  async function open({ draft }: UnsavedDraft) {
    const place = draftPlace(draft);
    if (place.id === "new") router.push({ pathname: "/entry/[id]", params: { ...place, ...(place.skill && { skill: handSkill(place.skill) }) } });
    else if (entries.some(entry => entry.id === place.id)) router.push({ pathname: "/entry/[id]", params: { id: place.id, edit: "yes" } });
    else {
      // The entry was deleted on another device. What was recorded for it becomes the start of a new one.
      await moveDraftFiles(db, draft, "draft:::").catch(() => undefined);
      router.push({ pathname: "/entry/[id]", params: { id: "new" } });
    }
  }
  return unsaved.slice(0, 3).map(item => <View key={item.draft} style={[base.card, { padding: 16, gap: 10, alignItems: "flex-start" }]}>
    <Text style={text.body}>{`${item.recordings ? item.recordings === 1 ? "A recording" : `${item.recordings} recordings` : item.files === 1 ? "A file" : `${item.files} files`} from ${momentLabel(item.latest)} ${item.recordings + item.files === 1 || (item.recordings === 1) ? "is" : "are"} kept here and not part of your archive yet.`}</Text>
    <Button tone="plain" title={item.recordings ? "Open the recording" : "Open it"} onPress={() => void open(item)} />
  </View>);
}
