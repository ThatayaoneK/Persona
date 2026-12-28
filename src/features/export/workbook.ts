import { strToU8, zipSync } from "fflate";
import type { ArchiveEntry } from "@/types/entry";
import { evidenceLabel } from "./evidence.ts";

export type Sheet = { name: string; widths: number[]; rows: (string | number)[][] };

const dates = (entry: ArchiveEntry) => [entry.date, entry.startDate, entry.targetDate, entry.completedDate];
/** The professional record: a summary and four sheets that together hold every chosen entry exactly once. */
export function professionalSheets(entries: ArchiveEntry[], createdOn: string, files: ReadonlyMap<string, number> = new Map()): Sheet[] {
  const header = ["Title", "Type", "Status", "Progress (%)", "Date", "Start date", "Target date", "Completed", "Project", "Client", "Evidence", "Links", "Notes"];
  const sheet = (name: string, kinds: ArchiveEntry["kind"][]): Sheet => ({
    name, widths: [34, 14, 14, 13, 12, 12, 12, 12, 22, 22, 26, 40, 70],
    rows: [header, ...entries.filter(entry => kinds.includes(entry.kind)).map(entry => [entry.title, entry.kind, entry.status, entry.progress, ...dates(entry), entry.project, entry.client, evidenceLabel(entry, files.get(entry.id)), entry.links.join("\n"), entry.note])],
  });
  const groups = [sheet("Achievements", ["Achievement"]), sheet("Activities", ["Activity"]), sheet("Goals", ["Intention", "Commitment"]), sheet("Learning and reflections", ["Learning", "Reflection", "Interest"])];
  const used = entries.map(entry => entry.date).sort();
  return [{
    name: "Summary", widths: [34, 24],
    rows: [["Professional archive", ""], ["Created", createdOn], ["Records included", entries.length], ["Earliest record", used[0] ?? ""], ["Latest record", used[used.length - 1] ?? ""], ...groups.map(group => [group.name, group.rows.length - 1]), ["Source", "Self-reported in Persona"]],
  }, ...groups];
}

const xmlHead = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
// eslint-disable-next-line no-control-regex
const xml = (value: string) => value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const column = (index: number) => String.fromCharCode(65 + index);
function sheetXml({ widths, rows }: Sheet): string {
  const cell = (value: string | number, row: number, col: number) => {
    const at = `r="${column(col)}${row + 1}" s="${row === 0 ? 1 : 2}"`;
    // Text is stored as text, so a title that starts with "=" can never run as a formula.
    return typeof value === "number" ? `<c ${at}><v>${value}</v></c>` : value ? `<c ${at} t="inlineStr"><is><t xml:space="preserve">${xml(value.slice(0, 32767))}</t></is></c>` : "";
  };
  return `${xmlHead}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths.map((width, i) => `<col min="${i + 1}" max="${i + 1}" width="${width}" customWidth="1"/>`).join("")}</cols><sheetData>${rows.map((row, r) => `<row r="${r + 1}">${row.map((value, c) => cell(value, r, c)).join("")}</row>`).join("")}</sheetData></worksheet>`;
}
export function makeWorkbook(sheets: Sheet[]): Uint8Array {
  const rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const pkg = "http://schemas.openxmlformats.org/package/2006";
  const type = "application/vnd.openxmlformats-officedocument.spreadsheetml";
  const files: Record<string, string> = {
    "[Content_Types].xml": `${xmlHead}<Types xmlns="${pkg}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${type}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${type}.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${type}.worksheet+xml"/>`).join("")}</Types>`,
    "_rels/.rels": `${xmlHead}<Relationships xmlns="${pkg}/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/workbook.xml": `${xmlHead}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${rel}"><sheets>${sheets.map((sheet, i) => `<sheet name="${xml(sheet.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `${xmlHead}<Relationships xmlns="${pkg}/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${rel}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${sheets.length + 1}" Type="${rel}/styles" Target="styles.xml"/></Relationships>`,
    "xl/styles.xml": `${xmlHead}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE6EFE1"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf xfId="0"/><xf xfId="0" fontId="1" fillId="2" applyFont="1" applyFill="1"/><xf xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
  };
  sheets.forEach((sheet, i) => { files[`xl/worksheets/sheet${i + 1}.xml`] = sheetXml(sheet); });
  return zipSync(Object.fromEntries(Object.entries(files).map(([name, content]) => [name, strToU8(content)])));
}
