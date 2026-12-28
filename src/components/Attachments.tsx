import { useEffect, useState } from "react";
import { Image, Platform, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useDatabase } from "@/features/archive/DatabaseProvider";
import { Button, IconButton } from "@/components/ui";
import { newId } from "@/lib/ids";
import { base, palette, text } from "@/lib/theme";
import { getVoiceAudio } from "@/services/database";
import { fileSize, giveFile, maxFileSize, openFile, pickFiles } from "@/services/files";
import type { VoiceNote, VoiceRecording } from "@/types/entry";

type Props = { files: (VoiceNote | VoiceRecording)[]; onAdd: (files: VoiceRecording[]) => void; onRemove: (id: string) => void };
/** Photos and files that belong to an entry. */
export function Attachments({ files, onAdd, onRemove }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function add(from: "photos" | "files") {
    setBusy(true); setError("");
    try {
      const { picked, tooLarge } = await pickFiles(from);
      if (tooLarge.length) setError(`${tooLarge.join(", ")} ${tooLarge.length === 1 ? "is" : "are"} larger than ${fileSize(maxFileSize)}, so ${tooLarge.length === 1 ? "it was" : "they were"} not added.`);
      if (picked.length) onAdd(picked.map(({ name, mimeType, data }) => ({ id: newId(), name, recordedAt: new Date().toISOString(), durationMs: 0, mimeType, audio: data })));
    } catch { setError("That could not be added. Please try again."); }
    finally { setBusy(false); }
  }
  return <View style={{ gap: 10 }}>
    <Text style={text.label}>Photos and files</Text>
    {files.map(file => <FileRow key={file.id} file={file} onRemove={() => onRemove(file.id)} />)}
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {Platform.OS !== "web" && <Button tone="plain" icon="image-outline" title="Add photos" disabled={busy} onPress={() => void add("photos")} />}
      <Button tone="plain" icon="attach" title={busy ? "Adding…" : Platform.OS === "web" ? "Add photos or files" : "Add files"} disabled={busy} onPress={() => void add("files")} />
    </View>
    {!!error && <Text accessibilityRole="alert" style={text.error}>{error}</Text>}
    {files.length > 0 && <Text style={text.small}>These support your own record. They do not mean someone else confirmed it.</Text>}
  </View>;
}

function FileRow({ file, onRemove }: { file: VoiceNote | VoiceRecording; onRemove: () => void }) {
  const db = useDatabase();
  const [photo, setPhoto] = useState("");
  const [message, setMessage] = useState("");
  const isPhoto = file.mimeType.startsWith("image/");
  useEffect(() => {
    if (!isPhoto) return;
    let stopped = false;
    let release: (() => void) | undefined;
    void (async () => {
      try {
        const data = "audio" in file ? file.audio : await getVoiceAudio(db, file.id);
        if (!data?.length || stopped) return;
        const opened = await openFile(file.id, file.name, data, file.mimeType);
        if (stopped) { opened.release(); return; }
        release = opened.release;
        setPhoto(opened.uri);
      } catch { /* The row still offers to save the file. */ }
    })();
    return () => { stopped = true; release?.(); };
    // A file never changes once it is added.
  }, [db, file.id, isPhoto]);
  async function save() {
    setMessage("");
    try {
      const data = "audio" in file ? file.audio : await getVoiceAudio(db, file.id);
      if (!data) throw new Error("Missing file");
      if (!data.length) { setMessage("Still arriving from your account. Try again after the next sync."); return; }
      await giveFile(file.name, data, file.mimeType);
    } catch { setMessage("This file could not be opened."); }
  }
  return <View style={[base.card, { overflow: "hidden", borderRadius: 14 }]}>
    {!!photo && <Image accessibilityLabel={`Photo: ${file.name}`} source={{ uri: photo }} onError={() => setPhoto("")} resizeMode="contain" style={{ width: "100%", height: 240, backgroundColor: palette.wash }} />}
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 10 }}>
      {!photo && <Ionicons name={isPhoto ? "image-outline" : "document-outline"} size={20} color={palette.green} />}
      <View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={2} style={text.label}>{file.name}</Text>{!!message && <Text accessibilityRole="alert" style={text.small}>{message}</Text>}</View>
      <IconButton icon="download-outline" label={`Save a copy of ${file.name}`} onPress={() => void save()} />
      <IconButton icon="trash-outline" label={`Remove ${file.name}`} onPress={onRemove} />
    </View>
  </View>;
}
