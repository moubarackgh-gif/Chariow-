import type { CourseModule, EbookChapter } from "../types/app";
import { makeId } from "./format";

export type ImportMode = "ebook" | "course";
export interface ParsedImport { chapters: EbookChapter[]; modules: CourseModule[]; sourceText: string; }

const moduleHeading = /^(?:module|partie)\s+(?:\d+|[ivxlcdm]+|[a-z])\b/i;
const lessonHeading = /^(?:leçon|lecon|séance|seance)\s+(?:\d+|[ivxlcdm]+|[a-z])\b/i;
const chapterHeading = /^(?:chapitre|partie)\s+(?:\d+|[ivxlcdm]+|[a-z])\b/i;

function headingText(line: string) { return line.trim().replace(/^#{1,3}\s+/, "").replace(/\*\*/g, "").trim(); }
function cleanTitle(line: string) {
  return headingText(line)
    .replace(/^(?:module|leçon|lecon|chapitre|séance|seance|partie)\s+(?:\d+|[ivxlcdm]+|[a-z])\s*[:.\-–—]?\s*/i, "")
    .replace(/^\d+(?:\.\d+)*[.)]?\s+/, "").trim() || "Section sans titre";
}

export function parseImportedContent(raw: string, mode: ImportMode): ParsedImport {
  const sourceText = raw.trim();
  const lines = sourceText.replace(/\r\n?/g, "\n").split("\n");
  const sections: Array<{ title: string; body: string; kind: "module" | "lesson" | "chapter" | "text" }> = [];
  let current: (typeof sections)[number] | null = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    const markdown = /^(#{1,3})\s+/.exec(line);
    const normalized = headingText(line);
    const explicit = moduleHeading.test(normalized) || lessonHeading.test(normalized) || chapterHeading.test(normalized);
    const numbered = /^\d+(?:\.\d+)*[.)]?\s+/.test(line);
    const isHeading = mode === "ebook"
      ? Boolean(markdown?.[1] === "#") || chapterHeading.test(normalized) || /^\d+[.)]\s+/.test(line)
      : Boolean(markdown) || explicit || numbered;

    if (isHeading && line.length <= 140) {
      let kind: (typeof sections)[number]["kind"] = "text";
      if (mode === "ebook") kind = chapterHeading.test(normalized) || markdown?.[1] === "#" || /^\d+[.)]\s+/.test(line) ? "chapter" : "text";
      else if (moduleHeading.test(normalized) || (markdown?.[1] === "#" && !lessonHeading.test(normalized))) kind = "module";
      else if (lessonHeading.test(normalized) || markdown?.[1] === "##" || numbered) kind = "lesson";
      current = { title: cleanTitle(line), body: "", kind };
      sections.push(current);
    } else {
      if (!current) {
        current = { title: mode === "ebook" ? "Introduction" : "Contenu principal", body: "", kind: "text" };
        sections.push(current);
      }
      current.body += (current.body ? "\n" : "") + rawLine;
    }
  }

  if (mode === "ebook") {
    const chapters = sections.filter((section) => section.kind === "chapter" || section.kind === "text")
      .map((section) => ({ id: makeId("ch"), title: section.title, body: section.body.trim() }));
    return { chapters: chapters.length ? chapters : [{ id: makeId("ch"), title: "Contenu importé", body: sourceText }], modules: [], sourceText };
  }

  const modules: CourseModule[] = [];
  let active: CourseModule | null = null;
  for (const section of sections) {
    if (section.kind === "module") {
      active = { id: makeId("mod"), title: section.title, lessons: [] };
      modules.push(active);
      if (section.body.trim()) active.lessons.push({ id: makeId("les"), title: "Introduction", durationMinutes: 10, script: section.body.trim(), recorded: false });
      continue;
    }
    if (!active) {
      active = { id: makeId("mod"), title: "Contenu importé", lessons: [] };
      modules.push(active);
    }
    if (section.body.trim() || section.title) {
      active.lessons.push({ id: makeId("les"), title: section.title || "Leçon", durationMinutes: 10, script: section.body.trim(), recorded: false });
    }
  }
  if (!modules.length) modules.push({ id: makeId("mod"), title: "Contenu importé", lessons: [{ id: makeId("les"), title: "Contenu principal", durationMinutes: 10, script: sourceText, recorded: false }] });
  return { chapters: [], modules, sourceText };
}
