import type { CourseModule, EbookChapter } from "../types/app";
import { makeId } from "./format";

export type ImportMode = "ebook" | "course";

export interface ParsedImport {
  chapters: EbookChapter[];
  modules: CourseModule[];
  sourceText: string;
}

const headingPattern = /^(?:#{1,3}\s+|(?:module|leçon|lecon|chapitre|séance|seance|partie)\s+(?:\d+|[ivxlcdm]+|[a-z])\s*[:.\-–—]?\s*|\d+(?:\.\d+)*[.)]?\s+)(.+)$/i;
const modulePattern = /^(?:module|partie)\s+(?:\d+|[ivxlcdm]+|[a-z])\b/i;
const lessonPattern = /^(?:leçon|lecon|séance|seance)\s+(?:\d+|[ivxlcdm]+|[a-z])\b/i;
const chapterPattern = /^(?:chapitre|partie)\s+(?:\d+|[ivxlcdm]+|[a-z])\b/i;

function cleanHeading(line: string): string {
  return line
    .replace(/^#{1,3}\s+/, "")
    .replace(/^(?:module|leçon|lecon|chapitre|séance|seance|partie)\s+(?:\d+|[ivxlcdm]+|[a-z])\s*[:.\-–—]?\s*/i, "")
    .replace(/^\d+(?:\.\d+)*[.)]?\s+/, "")
    .replace(/\*\*/g, "")
    .trim();
}

function isHeading(line: string, mode: ImportMode): boolean {
  const value = line.trim();
  if (!value || value.length > 120) return false;
  if (/^#{1,3}\s+/.test(value)) return true;
  if (mode === "ebook") return chapterPattern.test(value) || /^\d+[.)]\s+/.test(value);
  return modulePattern.test(value) || lessonPattern.test(value) || /^#{1,3}\s+/.test(value) || /^\d+(?:\.\d+)*[.)]?\s+/.test(value);
}

export function parseImportedContent(raw: string, mode: ImportMode): ParsedImport {
  const sourceText = raw.trim();
  const lines = sourceText.replace(/\r\n?/g, "\n").split("\n");
  const sections: Array<{ title: string; body: string; kind: "module" | "lesson" | "chapter" | "text" }> = [];
  let current: (typeof sections)[number] | null = null;

  for (const line of lines) {
    const trimmed = line.trim();
    if (isHeading(trimmed, mode)) {
      const title = cleanHeading(trimmed) || "Section sans titre";
      let kind: (typeof sections)[number]["kind"] = "text";
      if (mode === "ebook") kind = chapterPattern.test(trimmed) || /^\d+[.)]\s+/.test(trimmed) ? "chapter" : "text";
      else if (modulePattern.test(trimmed)) kind = "module";
      else if (lessonPattern.test(trimmed)) kind = "lesson";
      else kind = "text";
      current = { title, body: "", kind };
      sections.push(current);
    } else {
      if (!current) {
        current = { title: mode === "ebook" ? "Introduction" : "Contenu principal", body: "", kind: "text" };
        sections.push(current);
      }
      current.body += (current.body ? "\n" : "") + line;
    }
  }

  if (mode === "ebook") {
    const chapterSections = sections.filter((section) => section.kind === "chapter" || section.kind === "text");
    const chapters = (chapterSections.length ? chapterSections : [{ title: "Contenu importé", body: sourceText }]).map((section) => ({
      id: makeId("ch"),
      title: section.title,
      body: section.body.trim(),
    }));
    return { chapters, modules: [], sourceText };
  }

  const modules: CourseModule[] = [];
  let activeModule: CourseModule | null = null;
  const hasModuleHeadings = sections.some((section) => section.kind === "module");
  for (const section of sections) {
    if (section.kind === "module" || !activeModule) {
      if (section.kind === "module" || !activeModule) {
        activeModule = { id: makeId("mod"), title: section.kind === "module" ? section.title : "Contenu importé", lessons: [] };
        modules.push(activeModule);
        if (section.kind === "module" && section.body.trim()) {
          activeModule.lessons.push({ id: makeId("les"), title: "Introduction", durationMinutes: 10, script: section.body.trim(), recorded: false });
        } else if (section.kind !== "module" && section.body.trim()) {
          activeModule.lessons.push({ id: makeId("les"), title: section.title, durationMinutes: 10, script: section.body.trim(), recorded: false });
        }
        continue;
      }
    }
    if (section.kind === "lesson" || section.kind === "text") {
      activeModule.lessons.push({ id: makeId("les"), title: section.title, durationMinutes: 10, script: section.body.trim(), recorded: false });
    }
  }
  if (!hasModuleHeadings && modules.length === 1 && modules[0].lessons.length === 0) {
    modules[0].lessons.push({ id: makeId("les"), title: "Contenu principal", durationMinutes: 10, script: sourceText, recorded: false });
  }
  if (!modules.length) {
    modules.push({ id: makeId("mod"), title: "Contenu importé", lessons: [{ id: makeId("les"), title: "Contenu principal", durationMinutes: 10, script: sourceText, recorded: false }] });
  }
  return { chapters: [], modules, sourceText };
}
