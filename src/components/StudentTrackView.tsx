import { useState } from "react";
import { CheckCircle2, Circle, Loader2, MessageCircle, Plus, Trash2 } from "lucide-react";
import type { Contact, CourseProject, Enrollment, WalletState } from "../types/app";
import { buildWhatsAppLink, makeId } from "../lib/format";
import { generateAiText } from "../lib/api";

interface StudentTrackViewProps {
  contacts: Contact[];
  courses: CourseProject[];
  enrollments: Enrollment[];
  onChangeEnrollments: (enrollments: Enrollment[]) => void;
  onWalletUpdate: (w: WalletState | null) => void;
}

export default function StudentTrackView({
  contacts,
  courses,
  enrollments,
  onChangeEnrollments,
  onWalletUpdate,
}: StudentTrackViewProps) {
  const [selectedContactId, setSelectedContactId] = useState(contacts[0]?.id ?? "");
  const [selectedCourseId, setSelectedCourseId] = useState(courses[0]?.id ?? "");
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiDraft, setAiDraft] = useState<{ contactId: string; text: string } | null>(null);

  const handleEnroll = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedContactId || !selectedCourseId) return;
    const exists = enrollments.some(
      (en) => en.contactId === selectedContactId && en.courseId === selectedCourseId
    );
    if (exists) return;
    onChangeEnrollments([
      {
        id: makeId("enr"),
        contactId: selectedContactId,
        courseId: selectedCourseId,
        completedModuleIds: [],
        coachNotes: "",
        lastFollowupAt: new Date().toISOString().slice(0, 10),
      },
      ...enrollments,
    ]);
  };

  const handleToggleModule = (enrollmentId: string, moduleId: string) => {
    onChangeEnrollments(
      enrollments.map((en) => {
        if (en.id !== enrollmentId) return en;
        const done = en.completedModuleIds.includes(moduleId);
        return {
          ...en,
          completedModuleIds: done
            ? en.completedModuleIds.filter((id) => id !== moduleId)
            : [...en.completedModuleIds, moduleId],
          lastFollowupAt: new Date().toISOString().slice(0, 10),
        };
      })
    );
  };

  const handleUpdateNote = (enrollmentId: string, coachNotes: string) => {
    onChangeEnrollments(
      enrollments.map((en) => (en.id === enrollmentId ? { ...en, coachNotes } : en))
    );
  };

  const handleAiEncourage = async (en: Enrollment, contact: Contact, course: CourseProject, pct: number) => {
    setLoadingId(en.id);
    setAiError(null);
    try {
      // Données strictement anonymisées : aucun nom, email ni téléphone transmis
      const res = await generateAiText({
        module: "student_track",
        action: "encouragement_eleve",
        weight: "light",
        prompt: `Rédige un court message WhatsApp encourageant (max 50 mots) pour un apprenant qui a complété ${pct} % de la formation « ${course.title} ». Utilise [PRENOM] à la place de son nom. Reste chaleureux, concret et bienveillant.`,
      });
      onWalletUpdate(res.wallet);
      setAiDraft({
        contactId: contact.id,
        text: res.text.replace(/\[PRENOM\]/g, contact.fullName.split(" ")[0]),
      });
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "Échec de génération.");
      const maybeWallet = (err as { wallet?: WalletState }).wallet;
      if (maybeWallet) onWalletUpdate(maybeWallet);
    } finally {
      setLoadingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleEnroll}
        className="bg-white border border-[#E4E7EC] rounded-xl p-5 flex flex-col sm:flex-row sm:items-end gap-3 text-[13px]"
      >
        <label className="flex-1 space-y-1">
          <span className="text-[#475467]">Contact (base unifiée ClientLoop)</span>
          <select
            value={selectedContactId}
            onChange={(e) => setSelectedContactId(e.target.value)}
            className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] bg-white"
          >
            {contacts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.fullName}
              </option>
            ))}
          </select>
        </label>
        <label className="flex-1 space-y-1">
          <span className="text-[#475467]">Formation (CourseBuilder)</span>
          <select
            value={selectedCourseId}
            onChange={(e) => setSelectedCourseId(e.target.value)}
            className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] bg-white"
          >
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        </label>
        <button
          type="submit"
          className="h-10 px-4 rounded-lg bg-[#101828] hover:bg-[#1D2939] text-white text-[13px] font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Inscrire</span>
        </button>
      </form>

      {(aiDraft || aiError) && (
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-5 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-[14px] font-semibold text-[#101828]">
              Message d'encouragement IA (anonymisé)
            </h3>
            <button
              onClick={() => {
                setAiDraft(null);
                setAiError(null);
              }}
              className="text-[12px] text-[#667085] cursor-pointer"
            >
              Fermer
            </button>
          </div>
          {aiError && <p className="text-[13px] text-[#B91C1C]">{aiError}</p>}
          {aiDraft && (() => {
            const ct = contacts.find((c) => c.id === aiDraft.contactId);
            const wa = ct ? buildWhatsAppLink(ct.whatsappPhone, aiDraft.text) : null;
            return (
              <>
                <p className="text-[13.5px] text-[#101828] whitespace-pre-wrap bg-[#F7F8FA] p-3 rounded-lg border border-[#E4E7EC]">
                  {aiDraft.text}
                </p>
                {wa && (
                  <a
                    href={wa}
                    target="_blank"
                    rel="noreferrer"
                    className="h-9 px-4 rounded-lg bg-[#0F766E] text-white text-[12.5px] font-medium inline-flex items-center gap-1.5"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>Envoyer sur WhatsApp</span>
                  </a>
                )}
              </>
            );
          })()}
        </div>
      )}

      {enrollments.length === 0 ? (
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-10 text-center text-[14px] text-[#667085]">
          Aucun apprenant inscrit pour le moment.
        </div>
      ) : (
        <div className="space-y-4">
          {enrollments.map((en) => {
            const contact = contacts.find((c) => c.id === en.contactId);
            const course = courses.find((c) => c.id === en.courseId);
            if (!contact || !course) return null;

            const totalModules = Math.max(1, course.modules.length);
            const completedCount = course.modules.filter((m) =>
              en.completedModuleIds.includes(m.id)
            ).length;
            const pct = Math.round((completedCount / totalModules) * 100);
            const waUrl = buildWhatsAppLink(
              contact.whatsappPhone,
              `Bonjour ${contact.fullName.split(" ")[0]}, bravo pour votre progression (${pct}%) dans « ${course.title} » ! Avez-vous besoin d'aide sur le module suivant ?`
            );

            return (
              <section
                key={en.id}
                className="bg-white border border-[#E4E7EC] rounded-xl p-5 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-[15.5px] font-semibold text-[#101828]">
                      {contact.fullName}
                    </h3>
                    <p className="text-[12.5px] text-[#667085] mt-0.5 tabular-nums">
                      {course.title} · {completedCount}/{course.modules.length} modules ({pct} %)
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleAiEncourage(en, contact, course, pct)}
                      disabled={loadingId === en.id}
                      className="h-9 px-3 rounded-lg border border-[#E4E7EC] bg-white text-[12.5px] font-medium text-[#101828] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {loadingId === en.id && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>Message IA (1 crédit)</span>
                    </button>
                    {waUrl && (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="h-9 px-3 rounded-lg bg-[#F0FDFA] text-[#0F766E] text-[12.5px] font-medium inline-flex items-center gap-1.5"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>Encourager</span>
                      </a>
                    )}
                    <button
                      onClick={() =>
                        onChangeEnrollments(enrollments.filter((x) => x.id !== en.id))
                      }
                      aria-label="Retirer l'inscription"
                      className="p-2 text-[#98A2B3] hover:text-[#B91C1C] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Deterministic progress bar */}
                <div className="h-2 rounded-full bg-[#EFF1F5] overflow-hidden">
                  <div
                    className="h-full bg-[#0F766E] transition-all duration-200"
                    style={{ width: `${pct}%` }}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {course.modules.map((mod) => {
                    const done = en.completedModuleIds.includes(mod.id);
                    return (
                      <button
                        key={mod.id}
                        onClick={() => handleToggleModule(en.id, mod.id)}
                        className={`text-left p-2.5 rounded-lg border text-[13px] flex items-center gap-2 cursor-pointer ${
                          done
                            ? "border-[#0F766E]/35 bg-[#F0FDFA] text-[#0F766E]"
                            : "border-[#E4E7EC] text-[#475467] hover:bg-[#F7F8FA]"
                        }`}
                      >
                        {done ? (
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                        ) : (
                          <Circle className="w-4 h-4 shrink-0 text-[#98A2B3]" />
                        )}
                        <span className="truncate">{mod.title}</span>
                      </button>
                    );
                  })}
                </div>

                <input
                  type="text"
                  value={en.coachNotes}
                  onChange={(e) => handleUpdateNote(en.id, e.target.value)}
                  placeholder="Notes d'accompagnement..."
                  className="w-full h-9 px-3 rounded-lg bg-[#F7F8FA] border border-[#E4E7EC] text-[13px]"
                />
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
