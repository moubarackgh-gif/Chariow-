import { useState } from "react";
import { CheckCircle2, Circle, Download, Loader2, Plus, Trash2 } from "lucide-react";
import type { CourseProject, WalletState } from "../types/app";
import { formatXof, makeId } from "../lib/format";
import { exportCourseSyllabusPdf } from "../lib/pdf";
import { generateAiText } from "../lib/api";
import ContentImportPanel from "./ContentImportPanel";

interface CourseBuilderViewProps {
  courses: CourseProject[];
  onChangeCourses: (courses: CourseProject[]) => void;
  onWalletUpdate: (w: WalletState | null) => void;
}

export default function CourseBuilderView({
  courses,
  onChangeCourses,
  onWalletUpdate,
}: CourseBuilderViewProps) {
  const [selectedId, setSelectedId] = useState(courses[0]?.id ?? "");
  const [loadingAi, setLoadingAi] = useState(false);
  const [scriptLoadingId, setScriptLoadingId] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  const currentCourse = courses.find((c) => c.id === selectedId) ?? courses[0];

  const updateCourse = (id: string, patch: Partial<CourseProject>) => {
    onChangeCourses(
      courses.map((c) =>
        c.id === id ? { ...c, ...patch, updatedAt: new Date().toISOString().slice(0, 10) } : c
      )
    );
  };

  const handleCreateCourse = () => {
    const course: CourseProject = {
      id: makeId("crs"),
      title: "Nouvelle formation",
      audience: "Entrepreneurs et créateurs",
      priceXof: 10000,
      chariowUrl: "",
      updatedAt: new Date().toISOString().slice(0, 10),
      modules: [
        {
          id: makeId("mod"),
          title: "Démarrage rapide",
          lessons: [
            {
              id: makeId("les"),
              title: "Bienvenue et objectifs",
              durationMinutes: 8,
              script: "",
              recorded: false,
            },
          ],
        },
      ],
    };
    onChangeCourses([course, ...courses]);
    setSelectedId(course.id);
  };

  const handleAddModule = () => {
    if (!currentCourse) return;
    updateCourse(currentCourse.id, {
      modules: [
        ...currentCourse.modules,
        {
          id: makeId("mod"),
          title: `Module ${currentCourse.modules.length + 1}`,
          lessons: [],
        },
      ],
    });
  };

  const handleAddLesson = (moduleId: string) => {
    if (!currentCourse) return;
    updateCourse(currentCourse.id, {
      modules: currentCourse.modules.map((m) =>
        m.id === moduleId
          ? {
              ...m,
              lessons: [
                ...m.lessons,
                {
                  id: makeId("les"),
                  title: "Nouvelle leçon",
                  durationMinutes: 10,
                  script: "",
                  recorded: false,
                },
              ],
            }
          : m
      ),
    });
  };

  const handleToggleRecorded = (moduleId: string, lessonId: string) => {
    if (!currentCourse) return;
    updateCourse(currentCourse.id, {
      modules: currentCourse.modules.map((m) =>
        m.id === moduleId
          ? {
              ...m,
              lessons: m.lessons.map((l) =>
                l.id === lessonId ? { ...l, recorded: !l.recorded } : l
              ),
            }
          : m
      ),
    });
  };

  const handleUpdateLesson = (
    moduleId: string,
    lessonId: string,
    patch: { title?: string; durationMinutes?: number; script?: string }
  ) => {
    if (!currentCourse) return;
    updateCourse(currentCourse.id, {
      modules: currentCourse.modules.map((m) =>
        m.id === moduleId
          ? {
              ...m,
              lessons: m.lessons.map((l) => (l.id === lessonId ? { ...l, ...patch } : l)),
            }
          : m
      ),
    });
  };

  const handleDeleteLesson = (moduleId: string, lessonId: string) => {
    if (!currentCourse) return;
    updateCourse(currentCourse.id, {
      modules: currentCourse.modules.map((m) =>
        m.id === moduleId ? { ...m, lessons: m.lessons.filter((l) => l.id !== lessonId) } : m
      ),
    });
  };

  const handleDeleteModule = (moduleId: string) => {
    if (!currentCourse || currentCourse.modules.length <= 1) return;
    updateCourse(currentCourse.id, {
      modules: currentCourse.modules.filter((m) => m.id !== moduleId),
    });
  };

  const handleAiLessonScript = async (moduleId: string, modTitle: string, lessonId: string, lessonTitle: string, minutes: number) => {
    if (!currentCourse || scriptLoadingId) return;
    setScriptLoadingId(lessonId);
    setAiError(null);
    try {
      const res = await generateAiText({
        module: "course_builder",
        action: "script_lecon",
        weight: "light",
        context: `Formation : ${currentCourse.title}\nModule : ${modTitle}\nLeçon : ${lessonTitle} (${minutes} min)`,
        prompt:
          "Rédige les points clés structurés (accroche, 3 étapes pratiques, action immédiate) pour enregistrer cette leçon en moins de 150 mots.",
      });
      onWalletUpdate(res.wallet);
      handleUpdateLesson(moduleId, lessonId, { script: res.text });
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "Échec de génération du script.");
      const maybeWallet = (err as { wallet?: WalletState }).wallet;
      if (maybeWallet) onWalletUpdate(maybeWallet);
    } finally {
      setScriptLoadingId(null);
    }
  };

  const handleAiSyllabus = async () => {
    if (!currentCourse || loadingAi) return;
    setLoadingAi(true);
    setAiError(null);
    try {
      const res = await generateAiText({
        module: "course_builder",
        action: "programme_formation",
        weight: "medium",
        context: `Formation : ${currentCourse.title}\nPublic : ${currentCourse.audience}`,
        prompt:
          "Propose exactement 4 titres de modules progressifs (un par ligne, format court sans numérotation).",
      });
      onWalletUpdate(res.wallet);
      const titles = res.text
        .split("\n")
        .map((line) => line.replace(/^[\d.\-*•\s]+/, "").trim())
        .filter(Boolean)
        .slice(0, 4);
      if (titles.length > 0) {
        updateCourse(currentCourse.id, {
          modules: titles.map((t) => ({
            id: makeId("mod"),
            title: t,
            lessons: [
              {
                id: makeId("les"),
                title: "Leçon principale",
                durationMinutes: 12,
                script: "",
                recorded: false,
              },
            ],
          })),
        });
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "Échec de génération du programme.");
      const maybeWallet = (err as { wallet?: WalletState }).wallet;
      if (maybeWallet) onWalletUpdate(maybeWallet);
    } finally {
      setLoadingAi(false);
    }
  };

  const totalLessons = currentCourse
    ? currentCourse.modules.reduce((s, m) => s + m.lessons.length, 0)
    : 0;
  const recordedLessons = currentCourse
    ? currentCourse.modules.reduce((s, m) => s + m.lessons.filter((l) => l.recorded).length, 0)
    : 0;
  const totalMinutes = currentCourse
    ? currentCourse.modules.reduce(
        (s, m) => s + m.lessons.reduce((ls, l) => ls + (l.durationMinutes || 0), 0),
        0
      )
    : 0;

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-indigo-100 bg-gradient-to-r from-indigo-50 to-white p-4 sm:p-6">
        <p className="text-xs font-semibold uppercase tracking-wide text-indigo-700">Construction · Formations</p>
        <h2 className="mt-1 text-xl font-bold text-[#101828] sm:text-2xl">Votre atelier de formation</h2>
        <p className="mt-2 text-sm text-[#475467]">Créez ou importez une formation, organisez vos modules et préparez votre programme PDF.</p>
      </header>
      <ContentImportPanel mode="course" onImport={({ modules }, strategy) => {
        if (!currentCourse) {
          const course: CourseProject = { id: makeId("crs"), title: "Ma formation importée", audience: "À définir", priceXof: 10000, chariowUrl: "", modules, updatedAt: new Date().toISOString().slice(0, 10) };
          onChangeCourses([course, ...courses]); setSelectedId(course.id); return;
        }
        const nextModules = strategy === "replace" ? modules : [...currentCourse.modules, ...modules];
        updateCourse(currentCourse.id, { modules: nextModules });
      }} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 max-w-full items-center gap-2 overflow-x-auto no-scrollbar">
          {courses.map((course) => (
            <button
              key={course.id}
              onClick={() => setSelectedId(course.id)}
              className={`h-9 px-3.5 rounded-lg text-[13px] font-medium whitespace-nowrap shrink-0 cursor-pointer border ${
                currentCourse?.id === course.id
                  ? "bg-[#F0FDFA] border-[#0F766E]/40 text-[#0F766E]"
                  : "bg-white border-[#E4E7EC] text-[#475467] hover:text-[#101828]"
              }`}
            >
              {course.title}
            </button>
          ))}
          <button
            onClick={handleCreateCourse}
            className="h-9 px-3 rounded-lg bg-white border border-dashed border-[#D0D5DD] text-[13px] text-[#475467] inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Nouvelle formation</span>
          </button>
        </div>

        {currentCourse && (
          <button
            onClick={() => exportCourseSyllabusPdf(currentCourse)}
            className="h-9 px-4 rounded-lg bg-[#0F766E] hover:bg-[#0D9488] text-white text-[13px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Programme PDF (0 crédit)</span>
          </button>
        )}
      </div>

      {!currentCourse && <div className="rounded-2xl border border-[#E4E7EC] bg-white p-6 text-center"><p className="text-[#475467]">Aucune formation pour le moment.</p><button onClick={handleCreateCourse} className="mt-4 rounded-xl bg-[#0F766E] px-5 py-3 font-semibold text-white">Créer ma première formation</button></div>}
      {currentCourse && (
        <>
          <section className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 text-[13px]">
              <label className="md:col-span-5 space-y-1">
                <span className="text-[#475467]">Titre de la formation</span>
                <input
                  type="text"
                  value={currentCourse.title}
                  onChange={(e) => updateCourse(currentCourse.id, { title: e.target.value })}
                  className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD]"
                />
              </label>
              <label className="md:col-span-4 space-y-1">
                <span className="text-[#475467]">Public cible</span>
                <input
                  type="text"
                  value={currentCourse.audience}
                  onChange={(e) => updateCourse(currentCourse.id, { audience: e.target.value })}
                  className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD]"
                />
              </label>
              <label className="md:col-span-3 space-y-1">
                <span className="text-[#475467]">Prix (FCFA)</span>
                <input
                  type="number"
                  value={currentCourse.priceXof}
                  onChange={(e) =>
                    updateCourse(currentCourse.id, { priceXof: Number(e.target.value) || 0 })
                  }
                  className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono tabular-nums"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#E4E7EC]">
              <p className="text-[13px] text-[#475467] tabular-nums">
                {currentCourse.modules.length} modules · {recordedLessons}/{totalLessons} leçons enregistrées · {totalMinutes} min · {formatXof(currentCourse.priceXof)}
              </p>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleAiSyllabus}
                  disabled={loadingAi}
                  className="h-9 px-3.5 rounded-lg bg-[#F7F8FA] hover:bg-[#EFF1F5] border border-[#E4E7EC] text-[12.5px] font-medium text-[#101828] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {loadingAi && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Générer programme IA (2 crédits)</span>
                </button>
                <button
                  onClick={handleAddModule}
                  className="h-9 px-3.5 rounded-lg bg-[#101828] text-white text-[12.5px] font-medium inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Module</span>
                </button>
              </div>
            </div>
            {aiError && <p className="text-[13px] text-[#B91C1C]">{aiError}</p>}
          </section>

          <div className="space-y-4">
            {currentCourse.modules.map((mod, mIdx) => (
              <section key={mod.id} className="bg-white border border-[#E4E7EC] rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <input
                    type="text"
                    value={mod.title}
                    onChange={(e) =>
                      updateCourse(currentCourse.id, {
                        modules: currentCourse.modules.map((m) =>
                          m.id === mod.id ? { ...m, title: e.target.value } : m
                        ),
                      })
                    }
                    className="flex-1 text-[16px] font-semibold text-[#101828] bg-transparent border-b border-transparent focus:border-[#0F766E] pb-0.5"
                    aria-label={`Titre du module ${mIdx + 1}`}
                  />
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => handleAddLesson(mod.id)}
                      className="text-[12.5px] font-medium text-[#0F766E] hover:underline whitespace-nowrap cursor-pointer"
                    >
                      + Leçon
                    </button>
                    {currentCourse.modules.length > 1 && (
                      <button
                        onClick={() => handleDeleteModule(mod.id)}
                        aria-label="Supprimer le module"
                        className="p-1 text-[#98A2B3] hover:text-[#B91C1C] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="divide-y divide-[#E4E7EC]">
                  {mod.lessons.map((lesson) => (
                    <div key={lesson.id} className="py-3 flex flex-col sm:flex-row sm:items-start gap-3">
                      <button
                        onClick={() => handleToggleRecorded(mod.id, lesson.id)}
                        aria-label={lesson.recorded ? "Marquer à enregistrer" : "Marquer enregistrée"}
                        className="mt-1 shrink-0 text-[#0F766E] cursor-pointer"
                      >
                        {lesson.recorded ? (
                          <CheckCircle2 className="w-5 h-5" />
                        ) : (
                          <Circle className="w-5 h-5 text-[#98A2B3]" />
                        )}
                      </button>
                      <div className="flex-1 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            value={lesson.title}
                            onChange={(e) =>
                              handleUpdateLesson(mod.id, lesson.id, { title: e.target.value })
                            }
                            className="flex-1 min-w-[200px] h-9 px-2.5 rounded-md border border-[#E4E7EC] text-[13.5px] font-medium"
                          />
                          <div className="flex items-center gap-1.5 text-[12.5px] text-[#667085]">
                            <input
                              type="number"
                              min={1}
                              value={lesson.durationMinutes}
                              onChange={(e) =>
                                handleUpdateLesson(mod.id, lesson.id, {
                                  durationMinutes: Number(e.target.value) || 1,
                                })
                              }
                              className="w-16 h-9 px-2 rounded-md border border-[#E4E7EC] font-mono tabular-nums text-right"
                            />
                            <span>min</span>
                          </div>
                          <button
                            onClick={() => handleDeleteLesson(mod.id, lesson.id)}
                            aria-label="Supprimer la leçon"
                            className="p-2 text-[#98A2B3] hover:text-[#B91C1C] cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            value={lesson.script}
                            onChange={(e) =>
                              handleUpdateLesson(mod.id, lesson.id, { script: e.target.value })
                            }
                            placeholder="Points clés / notes d'enregistrement..."
                            className="flex-1 h-9 px-2.5 rounded-md bg-[#F7F8FA] border border-[#E4E7EC] text-[13px] text-[#475467]"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              handleAiLessonScript(mod.id, mod.title, lesson.id, lesson.title, lesson.durationMinutes)
                            }
                            disabled={scriptLoadingId === lesson.id}
                            className="h-9 px-3 rounded-md border border-[#E4E7EC] bg-white text-[12px] font-medium text-[#0F766E] inline-flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer disabled:opacity-45"
                          >
                            {scriptLoadingId === lesson.id && (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            )}
                            <span>Script IA (1 crédit)</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                  {mod.lessons.length === 0 && (
                    <p className="py-3 text-[13px] text-[#667085]">
                      Aucune leçon dans ce module. Cliquez sur « + Leçon ».
                    </p>
                  )}
                </div>
              </section>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
