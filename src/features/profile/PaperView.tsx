import { useState } from "react";
import { Platform, Text, View } from "react-native";
import { Button, Section, ToggleRow } from "@/components/ui";
import { paperDocument, type Paper, type PaperOptions } from "@/features/profile/paper";
import { base, palette, serif, text } from "@/lib/theme";
import { givePdf } from "@/services/files";

/** Shows exactly what the page will hold, and makes it. */
export function PaperView({ make }: { make: (options: PaperOptions) => Paper }) {
  const [options, setOptions] = useState<PaperOptions>({ notes: false, links: true });
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState("");
  const paper = make(options);
  async function pdf() {
    setBusy(true); setResult("");
    try { await givePdf(paperDocument(paper)); setResult(Platform.OS === "web" ? "Choose “Save as PDF” in the print window." : "PDF ready."); }
    catch { setResult("The file could not be created. Your records are unchanged."); }
    finally { setBusy(false); }
  }
  return <Section title="What it will say">
    <View style={[base.card, { paddingHorizontal: 16, paddingVertical: 6 }]}>
      <ToggleRow title="Include my notes" detail="The words you wrote under each record." value={options.notes} onChange={notes => setOptions({ ...options, notes })} />
      <ToggleRow title="Include links" value={options.links} onChange={links => setOptions({ ...options, links })} />
    </View>
    <View style={[base.card, { padding: 20, gap: 16 }]}>
      <View style={{ gap: 4 }}><Text style={{ color: palette.ink, fontFamily: serif, fontSize: 28, lineHeight: 34 }}>{paper.title}</Text>{paper.lines.map(line => <Text key={line} style={text.body}>{line}</Text>)}{!!paper.words && <Text style={[text.body, { color: palette.ink, marginTop: 6 }]}>{paper.words}</Text>}</View>
      {paper.sections.map(section => <View key={section.title} style={{ gap: 10 }}>
        <Text style={text.eyebrow}>{section.title}</Text>
        {section.items.map((item, i) => <View key={i} style={{ gap: 2 }}><Text style={text.label}>{item.title}</Text><Text style={text.small}>{item.detail}</Text>{!!item.note && <Text style={text.body}>{item.note}</Text>}{item.links.map(link => <Text key={link} style={text.small}>{link}</Text>)}</View>)}
      </View>)}
    </View>
    <Button icon="document-text-outline" title={Platform.OS === "web" ? "Print or save as PDF" : "PDF"} disabled={busy} onPress={() => void pdf()} />
    {!!result && <Text accessibilityRole="alert" style={text.link}>{result}</Text>}
  </Section>;
}
