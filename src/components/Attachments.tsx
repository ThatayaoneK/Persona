import { useState } from "react";
import { Image, Platform, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useDatabase } from "@/features/archive/DatabaseProvider";
import { Button, IconButton } from "@/components/ui";
import { usePhoto } from "@/hooks/usePhoto";
import { newId } from "@/lib/ids";
import { base, palette, text } from "@/lib/theme";
import { getVoiceAudio } from "@/services/database";
import { fileSize, giveFile, maxFileSize, pickFiles } from "@/services/files";
import type { VoiceNote, VoiceRecording } from "@/types/entry";

type Props = { files: (VoiceNote | VoiceRecording)[]; onAdd: (files: VoiceRecording[]) => void; onRemove: (id: string) => void };
/** The files, the buttons and any problem, for a screen to place where it needs them. */
export function useAttachments({ files, onAdd, onRemove }: Props, titles: { photos: string; files: string; both: string; bothLabel?: string }) {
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
  return {
    list: files.map(file => <FileRow key={file.id} file={file} onRemove={() => onRemove(file.id)} />),
    buttons: <>
      {Platform.OS !== "web" && <Button tone="plain" icon="image-outline" title={titles.photos} disabled={busy} onPress={() => void add("photos")} />}
      <Button tone="plain" icon="attach" title={busy ? "Adding…" : Platform.OS === "web" ? titles.both : titles.files} label={busy || Platform.OS !== "web" ? undefined : titles.bothLabel} disabled={busy} onPress={() => void add("files")} />
    </>,
    problem: !!error && <Text accessibilityRole="alert" style={text.error}>{error}</Text>,
  };
}
/** Photos and files that belong to an entry. */
export function Attachments(props: Props) {
  const { list, buttons, problem } = useAttachments(props, { photos: "Add photos", files: "Add files", both: "Add photos or files" });
  const { files } = props;
  return <View style={{ gap: 10 }}>
    <Text style={text.label}>Photos and files</Text>
    {list}
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{buttons}</View>
    {problem}
    {files.length > 0 && <Text style={text.small}>These support your own record. They do not mean someone else confirmed it.</Text>}
  </View>;
}

function FileRow({ file, onRemove }: { file: VoiceNote | VoiceRecording; onRemove: () => void }) {
  const db = useDatabase();
  const { uri: photo, failed } = usePhoto(file);
  const [message, setMessage] = useState("");
  const isPhoto = file.mimeType.startsWith("image/");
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
    {!!photo && <Image accessibilityLabel={`Photo: ${file.name}`} source={{ uri: photo }} onError={failed} resizeMode="contain" style={{ width: "100%", height: 240, backgroundColor: palette.wash }} />}
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 10 }}>
      {!photo && <Ionicons name={isPhoto ? "image-outline" : "document-outline"} size={20} color={palette.green} />}
      <View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={2} style={text.label}>{file.name}</Text>{!!message && <Text accessibilityRole="alert" style={text.small}>{message}</Text>}</View>
      <IconButton icon="download-outline" label={`Save a copy of ${file.name}`} onPress={() => void save()} />
      <IconButton icon="trash-outline" label={`Remove ${file.name}`} onPress={onRemove} />
    </View>
  </View>;
}
