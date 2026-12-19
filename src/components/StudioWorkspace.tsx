import { BookOpen, GraduationCap, Image as ImageIcon } from "lucide-react";
import type { CourseProject, EbookProject, StudioAsset, StudioDraftPayload, WalletState, WorkspaceProfile } from "../types/app";
import EbookForgeView from "./EbookForgeView";
import CourseBuilderView from "./CourseBuilderView";
import ImageStudioView from "./ImageStudioView";

export type StudioSection = "ebooks" | "courses" | "visuals";

interface StudioWorkspaceProps {
  section: StudioSection;
  onSectionChange: (section: StudioSection) => void;
  ebooks: EbookProject[];
  courses: CourseProject[];
  assets: StudioAsset[];
  profile: WorkspaceProfile;
  initialDraft: StudioDraftPayload | null;
  onConsumeDraft: () => void;
  onChangeEbooks: (ebooks: EbookProject[]) => void;
  onChangeCourses: (courses: CourseProject[]) => void;
  onChangeAssets: (assets: StudioAsset[]) => void;
  onSendToStudio: (draft: StudioDraftPayload) => void;
  wallet: WalletState | null;
  onWalletUpdate: (wallet: WalletState) => void;
  onGoToBilling: () => void;
}

const sections = [
  { id: "ebooks", label: "Ebooks", hint: "Rédiger et structurer", icon: BookOpen },
  { id: "courses", label: "Formations", hint: "Modules et leçons", icon: GraduationCap },
  { id: "visuals", label: "Visuels", hint: "Couvertures et créations", icon: ImageIcon },
] as const;

export default function StudioWorkspace(props: StudioWorkspaceProps) {
  const {
    section, onSectionChange, ebooks, courses, assets, profile, initialDraft,
    onConsumeDraft, onChangeEbooks, onChangeCourses, onChangeAssets,
    onSendToStudio, wallet, onWalletUpdate, onGoToBilling,
  } = props;

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-[#E4E7EC] bg-white p-4 sm:p-5">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[.14em] text-[#0F766E]">Espace de création</p>
            <h2 className="mt-1 text-xl sm:text-2xl font-bold tracking-tight text-[#101828]">Studio</h2>
            <p className="mt-1 text-[13px] text-[#667085]">Importez, organisez, rédigez et concevez vos produits au même endroit.</p>
          </div>
          <span className="mt-2 sm:mt-0 text-[11px] text-[#667085]">Un seul espace · Plusieurs formats</span>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2" role="tablist" aria-label="Outils du Studio">
          {sections.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSectionChange(item.id)}
                className={`min-w-0 rounded-xl border px-2.5 py-3 text-left transition-colors sm:px-4 ${active ? "border-[#0F766E] bg-[#F0FDFA] text-[#0F766E] shadow-sm" : "border-[#E4E7EC] bg-[#FAFBFC] text-[#475467] hover:border-[#B8D8D1] hover:bg-white"}`}
              >
                <span className="flex items-center gap-2">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate text-[12px] sm:text-[13px] font-semibold">{item.label}</span>
                </span>
                <span className={`mt-1 hidden text-[11px] sm:block ${active ? "text-[#397C73]" : "text-[#667085]"}`}>{item.hint}</span>
              </button>
            );
          })}
        </div>
      </section>

      <div role="tabpanel">
        {section === "ebooks" && (
          <EbookForgeView
            ebooks={ebooks}
            authorDefault={profile.displayName}
            onChangeEbooks={onChangeEbooks}
            onSendToStudio={(draft) => {
              onSendToStudio(draft);
              onSectionChange("visuals");
            }}
            onWalletUpdate={onWalletUpdate}
          />
        )}
        {section === "courses" && (
          <CourseBuilderView courses={courses} onChangeCourses={onChangeCourses} onWalletUpdate={onWalletUpdate} />
        )}
        {section === "visuals" && (
          <ImageStudioView
            assets={assets}
            initialDraft={initialDraft}
            onConsumeDraft={onConsumeDraft}
            onChangeAssets={onChangeAssets}
            wallet={wallet}
            onWalletUpdate={onWalletUpdate}
            onGoToBilling={onGoToBilling}
          />
        )}
      </div>
    </div>
  );
}
