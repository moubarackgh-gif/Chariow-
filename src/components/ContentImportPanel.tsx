import { useMemo, useState } from "react";
import { FileText, ListChecks, Sparkles, X } from "lucide-react";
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
        <button type="button" onClick={handleAnalyze} className="h-9 px-4 rounded-lg bg-[#0F766E] hover:bg-[#0B625B] text-white text-[12.5px] font-semibold inline-flex items-center gap-2"><Sparkles className="w-4 h-4" /> Analyser la structure</button>
      </div>
      {error && <p className="text-[12px] text-red-700">{error}</p>}
      {parsed && <div className="rounded-xl border border-[#D8E8E3] bg-white p-3 sm:p-4 space-y-3">
        <div className="flex items-center gap-2 text-[#0F766E]"><ListChecks className="w-4 h-4" /><p className="text-[13px] font-semibold">Aperçu avant import : {mode === "ebook" ? parsed.chapters.length + " chapitres" : parsed.modules.length + " modules · " + preview + " leçons"}</p></div>
        <div className="max-h-52 overflow-y-auto space-y-2">
          {mode === "ebook" ? parsed.chapters.map((chapter, index) => <div key={chapter.id} className="rounded-lg bg-[#F7FAF9] px-3 py-2"><p className="text-[12.5px] font-semibold text-[#173C37]">{index + 1}. {chapter.title}</p><p className="text-[11px] text-[#71817E] mt-1 line-clamp-2">{chapter.body.slice(0, 180) || "Aucun texte dans cette section"}</p></div>) : parsed.modules.map((module, index) => <div key={module.id} className="rounded-lg bg-[#F7FAF9] px-3 py-2"><p className="text-[12.5px] font-semibold text-[#173C37]">{index + 1}. {module.title}</p>{module.lessons.map((lesson, lessonIndex) => <p key={lesson.id} className="text-[11px] text-[#71817E] mt-1 ml-3">{lessonIndex + 1}. {lesson.title} · {lesson.script.length.toLocaleString("fr-FR")} caractères</p>)}</div>)}
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-[#E8EFED] pt-3">
          <div className="flex gap-2 text-[12px]"><button type="button" onClick={() => setStrategy("append")} className={`px-3 py-2 rounded-lg border ${strategy === "append" ? "border-[#0F766E] bg-[#EAF7F3] text-[#0F766E] font-semibold" : "border-[#E4E7EC] text-[#667085]"}`}>Ajouter à l’existant</button><button type="button" onClick={() => setStrategy("replace")} className={`px-3 py-2 rounded-lg border ${strategy === "replace" ? "border-[#0F766E] bg-[#EAF7F3] text-[#0F766E] font-semibold" : "border-[#E4E7EC] text-[#667085]"}`}>Remplacer</button></div>
          <button type="button" onClick={() => { onImport(parsed, strategy); setSource(""); setParsed(null); }} className="h-10 px-4 rounded-lg bg-[#102A2A] text-white text-[12.5px] font-semibold">Confirmer l’importation</button>
        </div>
      </div>}
    </section>
  );
}
