import { useState } from "react";
import { useDatabase } from "@/features/archive/DatabaseProvider";
import { Platform, Text, View } from "react-native";
import { ArchiveStatus } from "@/components/EntryList";
import { RecordPicker } from "@/components/RecordPicker";
import { Button, Choices, Page, Section } from "@/components/ui";
import { professionalDocument } from "@/features/export/document";
import { makeWorkbook, professionalSheets } from "@/features/export/workbook";
import { caseStudyPaper } from "@/features/profile/paper";
import { PaperView } from "@/features/profile/PaperView";
import { useArchive } from "@/hooks/useArchive";
import { useBack } from "@/hooks/useBack";
import { todayKey } from "@/lib/dates";
import { base, palette, text } from "@/lib/theme";
import { countFiles } from "@/services/database";
import { giveFile, givePdf } from "@/services/files";

const kinds = [["Achievements", ["Achievement"]], ["Activities", ["Activity"]], ["Goals", ["Intention", "Commitment"]], ["Learning and reflections", ["Learning", "Reflection", "Interest"]]] as const;

export default function ExportWorkRoute() {
  const db = useDatabase();
  const back = useBack();
  const { entries, loading, error, refresh } = useArchive();
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const [shape, setShape] = useState<"Every detail" | "Case study">("Every detail");
  const [project, setProject] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState("");
  const allWork = entries.filter(entry => entry.area === "Work" && !(shape === "Case study" && entry.extra.unsorted));
  const projects = [...new Set(allWork.map(entry => entry.project).filter(Boolean))];
  const study = shape === "Case study" ? projects.includes(project) ? project : projects[0] ?? "" : "";
  const work = shape === "Case study" ? allWork.filter(entry => entry.project === study) : allWork;
  const selected = work.filter(entry => chosen.has(entry.id));
  const groups = kinds.map(([title, list]) => ({ title, entries: work.filter(entry => list.some(kind => kind === entry.kind)) })).filter(group => group.entries.length);
  const today = todayKey();
  async function run(work: () => Promise<void>, done: string) {
    setBusy(true); setResult("");
    try { await work(); setResult(done); } catch { setResult("The file could not be created. Your records are unchanged."); }
    finally { setBusy(false); }
  }
  const workbook = () => run(async () => giveFile(`persona-work-${today}.xlsx`, makeWorkbook(professionalSheets(selected, today, await countFiles(db))), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"), Platform.OS === "web" ? "Workbook downloaded." : "Workbook ready.");
  const pdf = () => run(async () => givePdf(professionalDocument(selected, today, await countFiles(db))), Platform.OS === "web" ? "Choose “Save as PDF” in the print window." : "PDF ready.");
  return <Page backLabel="Back to Work" onBack={back} eyebrow="Work" title="Professional export" intro="Choose the Work records to include. Personal records are never part of this export. Photos, files and recordings stay here.">
    <ArchiveStatus loading={loading} error={error} retry={() => void refresh()} />
    {!loading && !error && <>
      {work.length > 0 && <View style={{ gap: 8 }}>
        <Choices label="Shape" values={projects.length ? ["Every detail", "Case study"] : ["Every detail"]} selected={shape} onSelect={value => { setResult(""); setShape(value); }} />
        <Text style={text.body}>{shape === "Case study" ? "One project, told from its aim to what came of it, in the words of the records you tick." : "Every field of each record you tick, with its notes and links, as a workbook or a PDF."}</Text>
        {shape === "Case study" && projects.length > 1 && <Choices label="Project" values={projects} selected={study} onSelect={setProject} />}
      </View>}
      {groups.length ? <RecordPicker groups={groups} chosen={chosen} onChange={next => { setResult(""); setChosen(next); }} /> : <Text style={text.body}>You have no Work records to export yet.</Text>}
      {selected.length > 0 && shape === "Case study" && <PaperView key={study} make={options => caseStudyPaper(study, selected, options)} />}
      {selected.length > 0 && shape === "Every detail" && <>
        <Section title="Preview"><View style={[base.card, { padding: 14, gap: 10 }]}>
          <Text style={text.label}>{selected.length} {selected.length === 1 ? "record" : "records"}</Text>
          {selected.map(entry => <View key={entry.id} style={{ gap: 2 }}><Text style={{ color: palette.ink }}>{entry.title}</Text><Text style={text.small}>{entry.kind} · {entry.status} · {entry.date}</Text></View>)}
        </View></Section>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}><Button icon="grid-outline" title="Excel workbook" disabled={busy} onPress={() => void workbook()} /><Button tone="plain" icon="document-text-outline" title={Platform.OS === "web" ? "Print or save as PDF" : "PDF"} disabled={busy} onPress={() => void pdf()} /></View>
      </>}
      {!!result && <Text accessibilityRole="alert" style={text.link}>{result}</Text>}
    </>}
  </Page>;
}
