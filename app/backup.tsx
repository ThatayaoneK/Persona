import { useState } from "react";
import { Text, View } from "react-native";
import { useDatabase } from "@/features/archive/DatabaseProvider";
import { Button, Page, Section } from "@/components/ui";
import { BackupError, BackupTooLargeError, readBackup, writeBackup } from "@/features/export/backup";
import { useBack } from "@/hooks/useBack";
import { todayKey } from "@/lib/dates";
import { base, text } from "@/lib/theme";
import { countMissingAudio, exportArchive, restoreArchive } from "@/services/database";
import { giveLargeFile, readChosenFile } from "@/services/files";

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

export default function BackupRoute() {
  const db = useDatabase();
  const back = useBack();
  const [busy, setBusy] = useState<"" | "export" | "restore">("");
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  async function backUp() {
    setBusy("export"); setResult(null);
    try {
      const archive = await exportArchive(db);
      const missing = await countMissingAudio(db);
      let files = 0;
      await giveLargeFile(`persona-archive-${todayKey()}.zip`, "application/zip", async write => { files = await writeBackup(archive, new Date().toISOString(), write); });
      setResult({ ok: true, message: `Backup made with ${plural(archive.entries.length, "entry", "entries")}, ${plural(archive.reflections.length, "monthly reflection", "monthly reflections")} and ${plural(files, "voice note or file", "voice notes and files")}.${missing ? ` ${plural(missing, "voice note or file has", "voice notes or files have")} not arrived from your account yet, so ${missing === 1 ? "it is" : "they are"} not in this backup.` : ""}` });
    } catch (error) { setResult({ ok: false, message: error instanceof BackupTooLargeError ? "Your archive is too large for one backup file. Nothing in it was changed." : "The backup could not be made. Your archive is unchanged." }); }
    finally { setBusy(""); }
  }
  async function restore() {
    setResult(null);
    try {
      const restored = await readChosenFile(["application/zip", "application/x-zip-compressed"], async source => { setBusy("restore"); return restoreArchive(db, await readBackup(source)); });
      if (!restored) return;
      const { added, kept } = restored;
      setResult({ ok: true, message: `${added ? `Restored ${plural(added, "record", "records")}.` : "Nothing new to restore."}${kept ? ` ${plural(kept, "record was", "records were")} already here and stayed as they are.` : ""}` });
    } catch (error) { setResult({ ok: false, message: error instanceof BackupError ? error.message : "The backup could not be restored. Your archive is unchanged." }); }
    finally { setBusy(""); }
  }
  return <Page backLabel="Back" onBack={back} eyebrow="Your data" title="Backup and restore" intro="A backup is a file with everything in it, including voice notes, photos and files. Use it to keep a copy or move to another device.">
    <Section title="Make a backup"><View style={[base.card, { padding: 16, gap: 12 }]}><Text style={text.body}>One ZIP file with every entry, its history, your monthly reflections, voice notes, photos and files. It is not encrypted, so keep it somewhere private.</Text><Button icon="download-outline" title={busy === "export" ? "Making your backup…" : "Export everything"} disabled={!!busy} onPress={() => void backUp()} /></View></Section>
    <Section title="Restore a backup"><View style={[base.card, { padding: 16, gap: 12 }]}><Text style={text.body}>Adds what is missing here. Nothing already on this device is changed or removed.</Text><Button tone="plain" icon="folder-open-outline" title={busy === "restore" ? "Restoring…" : "Choose a backup file"} disabled={!!busy} onPress={() => void restore()} /></View></Section>
    {result && <Text accessibilityRole="alert" style={result.ok ? text.link : text.error}>{result.message}</Text>}
  </Page>;
}
