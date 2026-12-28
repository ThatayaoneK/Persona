import { useState } from "react";
import { Linking, Pressable, Text, TextInput, View } from "react-native";
import { Button, IconButton } from "@/components/ui";
import { linkLabel, maxLinks, toLink } from "@/features/archive/links";
import { base, palette, text } from "@/lib/theme";

/** `typed` belongs to the form, so an address that was not added yet is still saved with the entry. */
export function Links({ links, typed = "", onChange }: { links: string[]; typed?: string; onChange?: (next: { links?: string[]; link: string }) => void }) {
  const [error, setError] = useState("");
  function add() {
    const link = toLink(typed);
    if (!link) { setError("Enter a full web address, such as example.com/page."); return; }
    setError("");
    onChange?.({ links: links.includes(link) ? links : [...links, link], link: "" });
  }
  async function open(link: string) {
    setError("");
    // Checked again, because a link can also come from a backup.
    try { if (!toLink(link)) throw new Error("Not a web page"); await Linking.openURL(link); } catch { setError("That link could not be opened."); }
  }
  return <View style={{ gap: 10 }}>
    <Text style={text.label}>Links</Text>
    {links.map(link => <View key={link} style={[base.card, { flexDirection: "row", alignItems: "center", gap: 12, padding: 10, borderRadius: 14 }]}>
      <Pressable accessibilityRole="link" accessibilityLabel={`Open ${linkLabel(link)}`} onPress={() => void open(link)} style={{ flex: 1, minWidth: 0, minHeight: 44, justifyContent: "center" }}><Text numberOfLines={2} style={text.link}>{linkLabel(link)}</Text></Pressable>
      {onChange && <IconButton icon="trash-outline" label={`Remove link ${linkLabel(link)}`} onPress={() => onChange({ links: links.filter(item => item !== link), link: typed })} />}
    </View>)}
    {onChange && links.length < maxLinks && <View style={{ flexDirection: "row", gap: 8 }}>
      <TextInput accessibilityLabel="Add a link" value={typed} onChangeText={link => { setError(""); onChange({ link }); }} onSubmitEditing={add} submitBehavior="submit" autoCapitalize="none" autoCorrect={false} keyboardType="url" inputMode="url" maxLength={2000} placeholder="example.com/page" placeholderTextColor={palette.muted} style={[base.field, { flex: 1, minWidth: 0 }]} />
      <Button tone="plain" title="Add link" disabled={!typed.trim()} onPress={add} />
    </View>}
    {!!error && <Text accessibilityRole="alert" style={text.error}>{error}</Text>}
  </View>;
}
