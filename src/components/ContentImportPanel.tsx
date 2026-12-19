import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, FileText, ListChecks, Sparkles, Upload, X } from "lucide-react";
import type { CourseModule, EbookChapter } from "../types/app";
import { parseImportedContent, type ImportMode } from "../lib/content-import";

interface ContentImportPanelProps {
  mode: ImportMode;
  onImport: (payload: { chapters: EbookChapter[]; modules: CourseModule[] }, strategy: "append" | "replace") => void;
}

export default function ContentImportPanel({ mode, onImport }: ContentImportPanelProps) {
  const [source, setSource] = useState("");
  const [parsed, setParsed] = useState<{ chapters: EbookChapter[]; modules: CourseModule[] } | null>(null);
  const [strategy, setStrategy] = useState<"append" | "replace">("append");
  const [error, setError] = useState("");
  const preview = useMemo(() => parsed ? (mode === "ebook" ? parsed.chapters.length : parsed.modules.reduce((sum, module) => sum + module.lessons.length, 0)) : 0, [parsed, mode]);

  const handleAnalyze = () => {
    if (!source.trim()) { setError("Collez d’abord votre contenu."); return; }
    const result = parseImportedContent(source, mode);
    setParsed({ chapters: result.chapters, modules: result.modules });
    setError("");
  };
  const moveChapter = (index: number, direction: -1 | 1) => {
    if (!parsed) return;
    const next = [...parsed.chapters]; const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setParsed({ ...parsed, chapters: next });
  };
  const updateChapter = (id: string, patch: Partial<EbookChapter>) => {
    if (!parsed) return;
    setParsed({ ...parsed, chapters: parsed.chapters.map((chapter) => chapter.id === id ? { ...chapter, ...patch } : chapter) });
  };
  const updateModule = (moduleId: string, patch: Partial<CourseModule>) => {
    if (!parsed) return;
    setParsed({ ...parsed, modules: parsed.modules.map((module) => module.id === moduleId ? { ...module, ...patch } : module) });
  };
  const updateLesson = (moduleId: string, lessonId: string, patch: { title?: string; script?: string }) => {
    if (!parsed) return;
    setParsed({ ...parsed, modules: parsed.modules.map((module) => module.id === moduleId ? { ...module, lessons: module.lessons.map((lesson) => lesson.id === lessonId ? { ...lesson, ...patch } : lesson) } : module) });
  };
  const moveModule = (index: number, direction: -1 | 1) => {
    if (!parsed) return;
    const next = [...parsed.modules]; const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setParsed({ ...parsed, modules: next });
  };

  return (
    <section className="rounded-2xl border border-[#B9DCD5] bg-[#F4FBF9] p-4 sm:p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="h-10 w-10 rounded-xl bg-[#DDF4EE] text-[#0F766E] flex items-center justify-center shrink-0"><FileText className="w-5 h-5" /></div>
          <div><h3 className="text-[15px] font-semibold text-[#102A2A]">Importer un contenu déjà rédigé</h3><p className="text-[12.5px] text-[#54706B] mt-1">Collez ici le texte de ChatGPT, Gemini, Claude ou de votre document. L’organisation se fait sans crédit IA.</p></div>
        </div>
        <button type="button" onClick={() => { setSource(""); setParsed(null); setError(""); }} aria-label="Réinitialiser l’import" className="p-1.5 rounded-lg text-[#66817B] hover:bg-white"><X className="w-4 h-4" /></button>
      </div>
      <textarea value={source} onChange={(event) => { setSource(event.target.value); setParsed(null); }} rows={5} placeholder={mode === "ebook" ? "Collez votre ebook avec ses titres de chapitres..." : "Collez votre formation avec ses titres de modules et de leçons..."} className="w-full rounded-xl border border-[#C8DAD6] bg-white p-3 text-[13px] leading-relaxed text-[#172D2A] focus:border-[#0F766E]" />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11.5px] text-[#66817B]">{source.trim() ? source.trim().split(/\s+/).length.toLocaleString("fr-FR") + " mots détectés" : "Texte conservé tel quel · aucune réécriture"}</span>
        <div className="flex items-center gap-2">
          <label className="h-9 px-3 rounded-lg border border-[#C8DAD6] bg-white text-[#45635D] text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer"><Upload className="w-3.5 h-3.5" /> Importer TXT / MD<input type="file" accept=".txt,.md,.markdown,text/plain,text/markdown" className="hidden" onChange={async (event) => { const file = event.target.files?.[0]; if (file) { setSource(await file.text()); setParsed(null); setError(""); } event.target.value = ""; }} /></label>
          <button type="button" onClick={handleAnalyze} className="h-9 px-4 rounded-lg bg-[#0F766E] hover:bg-[#0B625B] text-white text-[12.5px] font-semibold inline-flex items-center gap-2"><Sparkles className="w-4 h-4" /> Analyser</button>
        </div>
      </div>
      {error && <p className="text-[12px] text-red-700">{error}</p>}
      {parsed && <div className="rounded-xl border border-[#D8E8E3] bg-white p-3 sm:p-4 space-y-3">
        <div className="flex items-center gap-2 text-[#0F766E]"><ListChecks className="w-4 h-4" /><p className="text-[13px] font-semibold">Vérifiez et corrigez avant import : {mode === "ebook" ? parsed.chapters.length + " chapitres" : parsed.modules.length + " modules · " + preview + " leçons"}</p></div>
        <div className="max-h-[440px] overflow-y-auto space-y-3">
          {mode === "ebook" ? parsed.chapters.map((chapter, index) => <div key={chapter.id} className="rounded-xl border border-[#E8EFED] bg-[#FBFDFC] p-3 space-y-2">
            <div className="flex items-center gap-2"><span className="text-[11px] font-semibold text-[#0F766E]">CHAPITRE {index + 1}</span><div className="ml-auto flex gap-1"><button type="button" disabled={index === 0} onClick={() => moveChapter(index, -1)} className="p-1 rounded border disabled:opacity-30" aria-label="Monter"><ArrowUp className="w-3.5 h-3.5" /></button><button type="button" disabled={index === parsed.chapters.length - 1} onClick={() => moveChapter(index, 1)} className="p-1 rounded border disabled:opacity-30" aria-label="Descendre"><ArrowDown className="w-3.5 h-3.5" /></button></div></div>
            <input value={chapter.title} onChange={(event) => updateChapter(chapter.id, { title: event.target.value })} className="w-full rounded-lg border border-[#D8E3DF] px-2.5 py-2 text-[12.5px] font-semibold" aria-label="Titre du chapitre" />
            <textarea rows={3} value={chapter.body} onChange={(event) => updateChapter(chapter.id, { body: event.target.value })} className="w-full rounded-lg border border-[#E2EAE7] bg-white p-2.5 text-[11.5px] leading-relaxed" aria-label="Contenu du chapitre" />
          </div>) : parsed.modules.map((module, index) => <div key={module.id} className="rounded-xl border border-[#E8EFED] bg-[#FBFDFC] p-3 space-y-2">
            <div className="flex items-center gap-2"><span className="text-[11px] font-semibold text-[#0F766E]">MODULE {index + 1}</span><div className="ml-auto flex gap-1"><button type="button" disabled={index === 0} onClick={() => moveModule(index, -1)} className="p-1 rounded border disabled:opacity-30" aria-label="Monter le module"><ArrowUp className="w-3.5 h-3.5" /></button><button type="button" disabled={index === parsed.modules.length - 1} onClick={() => moveModule(index, 1)} className="p-1 rounded border disabled:opacity-30" aria-label="Descendre le module"><ArrowDown className="w-3.5 h-3.5" /></button></div></div>
            <input value={module.title} onChange={(event) => updateModule(module.id, { title: event.target.value })} className="w-full rounded-lg border border-[#D8E3DF] px-2.5 py-2 text-[12.5px] font-semibold" aria-label="Titre du module" />
            {module.lessons.map((lesson, lessonIndex) => <div key={lesson.id} className="ml-2 border-l-2 border-[#CFE7E0] pl-3 py-1 space-y-1.5"><p className="text-[10px] font-semibold text-[#71817E]">LEÇON {lessonIndex + 1}</p><input value={lesson.title} onChange={(event) => updateLesson(module.id, lesson.id, { title: event.target.value })} className="w-full rounded-lg border border-[#E2EAE7] px-2.5 py-2 text-[11.5px] font-medium" aria-label="Titre de la leçon" /><textarea rows={2} value={lesson.script} onChange={(event) => updateLesson(module.id, lesson.id, { script: event.target.value })} className="w-full rounded-lg border border-[#E2EAE7] bg-white p-2 text-[11px] leading-relaxed" aria-label="Contenu de la leçon" /></div>)}
          </div>)}
        </div>
        {strategy === "replace" && <p className="text-[11.5px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2">Attention : les chapitres ou modules actuels seront remplacés.</p>}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-[#E8EFED] pt-3">
          <div className="flex gap-2 text-[12px]"><button type="button" onClick={() => setStrategy("append")} className={`px-3 py-2 rounded-lg border ${strategy === "append" ? "border-[#0F766E] bg-[#EAF7F3] text-[#0F766E] font-semibold" : "border-[#E4E7EC] text-[#667085]"}`}>Ajouter à l’existant</button><button type="button" onClick={() => setStrategy("replace")} className={`px-3 py-2 rounded-lg border ${strategy === "replace" ? "border-[#0F766E] bg-[#EAF7F3] text-[#0F766E] font-semibold" : "border-[#E4E7EC] text-[#667085]"}`}>Remplacer</button></div>
          <button type="button" onClick={() => { onImport(parsed, strategy); setSource(""); setParsed(null); }} className="h-10 px-4 rounded-lg bg-[#102A2A] text-white text-[12.5px] font-semibold">Confirmer l’importation</button>
        </div>
      </div>}
    </section>
  );
}
