import { Component, type ErrorInfo, type ReactNode } from "react";
import { ArrowRight, BookOpen, GraduationCap, Image as ImageIcon, Layers3, Plus, Sparkles, Upload } from "lucide-react";
import type { CourseProject, EbookProject, StudioAsset, StudioDraftPayload, WalletState, WorkspaceProfile } from "../types/app";
import EbookForgeView from "./EbookForgeView";
import CourseBuilderView from "./CourseBuilderView";
import ImageStudioView from "./ImageStudioView";


class VisualStudioBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[Chariows Studio] Visual editor crashed:", error, info.componentStack);
  }
  render() {
    if (this.state.failed) return (
      <section role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-[#78350F]">
        <h3 className="font-semibold">L’éditeur visuel a rencontré un problème.</h3>
        <p className="mt-2 text-sm leading-6">Tes autres espaces restent accessibles. Recharge uniquement l’éditeur pour réessayer ; tes créations déjà enregistrées ne sont pas supprimées.</p>
        <button type="button" onClick={() => this.setState({ failed: false })} className="mt-4 min-h-10 rounded-lg bg-[#102B2A] px-4 text-sm font-semibold text-white">Réessayer l’éditeur</button>
      </section>
    );
    return this.props.children;
  }
}

export type StudioSection = "home" | "ebooks" | "courses" | "visuals";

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
  onWalletUpdate: (wallet: WalletState | null) => void;
  onGoToBilling: () => void;
}

const sections = [
  { id: "home", label: "Accueil", hint: "Votre espace de travail", icon: Layers3 },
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

  const totalLessons = courses.reduce((sum, course) => sum + course.modules.reduce((n, module) => n + module.lessons.length, 0), 0);

  if (section === "visuals") return <VisualStudioBoundary><ImageStudioView assets={assets} initialDraft={initialDraft} onConsumeDraft={onConsumeDraft} onChangeAssets={onChangeAssets} wallet={wallet} onWalletUpdate={onWalletUpdate} onGoToBilling={onGoToBilling} /></VisualStudioBoundary>;
  if (section === "ebooks") return <EbookForgeView ebooks={ebooks} authorDefault={profile.displayName} onChangeEbooks={onChangeEbooks} onSendToStudio={onSendToStudio} onWalletUpdate={onWalletUpdate} />;
  if (section === "courses") return <CourseBuilderView courses={courses} onChangeCourses={onChangeCourses} onWalletUpdate={onWalletUpdate} />;
  return (
    <div className="w-full min-w-0 space-y-5">
      <section className="overflow-hidden rounded-2xl border border-[#DDE7E4] bg-white">
        <div className="bg-[#102B2A] px-5 py-6 text-white sm:px-7 sm:py-7">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-2xl">
              <p className="text-[11px] font-semibold uppercase tracking-[.16em] text-[#8DD8C8]">CHARIOWS · ESPACE DE PRODUCTION</p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">Chariows Studio</h2>
              <p className="mt-2 max-w-xl text-[13px] leading-relaxed text-[#D0E3DF]">Passez de vos idées et contenus IA à des produits numériques organisés, prêts à être finalisés et vendus.</p>
            </div>
            <div className="rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-[11px] text-[#E2F3EF]">
              <span className="block font-semibold text-white">{profile.displayName || "Votre espace"}</span>
              <span>Vos créations restent dans cet espace</span>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-3 divide-x divide-[#E8EEEC] bg-white">
          <div className="px-3 py-3 text-center"><p className="text-xl font-bold tabular-nums text-[#102B2A]">{ebooks.length}</p><p className="text-[10px] text-[#667085] sm:text-xs">Ebooks</p></div>
          <div className="px-3 py-3 text-center"><p className="text-xl font-bold tabular-nums text-[#102B2A]">{courses.length}</p><p className="text-[10px] text-[#667085] sm:text-xs">Formations</p></div>
          <div className="px-3 py-3 text-center"><p className="text-xl font-bold tabular-nums text-[#102B2A]">{assets.length}</p><p className="text-[10px] text-[#667085] sm:text-xs">Visuels</p></div>
        </div>
      </section>

      <nav className="flex gap-1 overflow-x-auto rounded-xl border border-[#E4E7EC] bg-white p-1 no-scrollbar" aria-label="Navigation du Studio">
        {sections.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return <button key={item.id} type="button" onClick={() => onSectionChange(item.id)} aria-current={active ? "page" : undefined}
            className={`flex min-h-10 shrink-0 items-center gap-2 rounded-lg px-3 text-[12px] font-semibold transition-colors sm:px-4 ${active ? "bg-[#EAF6F2] text-[#087568]" : "text-[#667085] hover:bg-[#F7F9F8] hover:text-[#172D2A]"}`}>
            <Icon className="h-4 w-4" /><span>{item.label}</span>
          </button>;
        })}
      </nav>

      {section === "home" && <div className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-2"><div><h3 className="text-lg font-bold text-[#172D2A]">Que souhaitez-vous faire ?</h3><p className="mt-1 text-[12.5px] text-[#667085]">Choisissez une action. Vous pourrez reprendre votre travail à tout moment.</p></div></div>
        <div className="grid gap-3 md:grid-cols-2">
          <button type="button" onClick={() => onSectionChange("ebooks")} className="group rounded-2xl border border-[#DCE8E3] bg-white p-4 text-left transition hover:border-[#8BC8B7] hover:shadow-sm sm:p-5">
            <div className="flex items-start justify-between"><span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#EAF6F2] text-[#087568]"><BookOpen className="h-5 w-5" /></span><ArrowRight className="h-4 w-4 text-[#98A2B3] transition group-hover:translate-x-1 group-hover:text-[#087568]" /></div>
            <h4 className="mt-4 text-[15px] font-bold text-[#172D2A]">Créer ou organiser un ebook</h4>
            <p className="mt-1 text-[12px] leading-relaxed text-[#667085]">Importez un texte généré par une IA, séparez les chapitres, corrigez les titres puis préparez votre PDF.</p>
            <span className="mt-4 inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#087568]"><Upload className="h-3.5 w-3.5" /> Importer ou commencer</span>
          </button>
          <button type="button" onClick={() => onSectionChange("courses")} className="group rounded-2xl border border-[#DCE8E3] bg-white p-4 text-left transition hover:border-[#8BC8B7] hover:shadow-sm sm:p-5">
            <div className="flex items-start justify-between"><span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#EEF2FF] text-[#4F46A5]"><GraduationCap className="h-5 w-5" /></span><ArrowRight className="h-4 w-4 text-[#98A2B3] transition group-hover:translate-x-1 group-hover:text-[#087568]" /></div>
            <h4 className="mt-4 text-[15px] font-bold text-[#172D2A]">Construire une formation</h4>
            <p className="mt-1 text-[12px] leading-relaxed text-[#667085]">Transformez un contenu brut en modules et leçons modifiables, sans refaire la rédaction.</p>
            <span className="mt-4 inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#087568]"><Upload className="h-3.5 w-3.5" /> Importer ou commencer</span>
          </button>
          <button type="button" onClick={() => onSectionChange("visuals")} className="group rounded-2xl border border-[#DCE8E3] bg-white p-4 text-left transition hover:border-[#8BC8B7] hover:shadow-sm sm:p-5">
            <div className="flex items-start justify-between"><span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#FFF4E8] text-[#B45309]"><ImageIcon className="h-5 w-5" /></span><ArrowRight className="h-4 w-4 text-[#98A2B3] transition group-hover:translate-x-1 group-hover:text-[#087568]" /></div>
            <h4 className="mt-4 text-[15px] font-bold text-[#172D2A]">Concevoir des visuels</h4>
            <p className="mt-1 text-[12px] leading-relaxed text-[#667085]">Préparez couvertures, mockups et visuels promotionnels avec vos propres images et modèles.</p>
            <span className="mt-4 inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#087568]"><Sparkles className="h-3.5 w-3.5" /> Ouvrir l’atelier visuel</span>
          </button>
          <div className="rounded-2xl border border-dashed border-[#C9D8D2] bg-[#F8FBF9] p-4 sm:p-5">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-[#087568]"><Layers3 className="h-5 w-5" /></div>
            <h4 className="mt-4 text-[15px] font-bold text-[#172D2A]">Votre production en cours</h4>
            <p className="mt-1 text-[12px] leading-relaxed text-[#667085]">{ebooks.length} ebook(s), {courses.length} formation(s), {totalLessons} leçon(s) et {assets.length} visuel(s) enregistrés dans votre espace.</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button onClick={() => onSectionChange("ebooks")} className="rounded-lg border border-[#D7E2DD] bg-white px-3 py-2 text-[11px] font-semibold text-[#344B45]"><Plus className="mr-1 inline h-3 w-3" />Ebook</button>
              <button onClick={() => onSectionChange("courses")} className="rounded-lg border border-[#D7E2DD] bg-white px-3 py-2 text-[11px] font-semibold text-[#344B45]"><Plus className="mr-1 inline h-3 w-3" />Formation</button>
            </div>
          </div>
        </div>
        <div className="rounded-xl border border-[#DCE8E3] bg-white p-4">
          <p className="text-[12px] font-bold text-[#172D2A]">Un point essentiel</p>
          <p className="mt-1 text-[12px] leading-relaxed text-[#667085]">L’import et l’organisation de vos contenus existants ne consomment aucun crédit IA. Le Studio structure votre travail ; il ne remplace pas votre contenu et ne le réécrit pas sans votre demande.</p>
        </div>
      </div>}

      {section === ("ebooks" as StudioSection) && <EbookForgeView ebooks={ebooks} authorDefault={profile.displayName} onChangeEbooks={onChangeEbooks} onSendToStudio={(draft) => { onSendToStudio(draft); onSectionChange("visuals"); }} onWalletUpdate={onWalletUpdate} />}
      {section === ("courses" as StudioSection) && <CourseBuilderView courses={courses} onChangeCourses={onChangeCourses} onWalletUpdate={onWalletUpdate} />}
      {section === ("visuals" as StudioSection) && <VisualStudioBoundary><ImageStudioView assets={assets} initialDraft={initialDraft} onConsumeDraft={onConsumeDraft} onChangeAssets={onChangeAssets} wallet={wallet} onWalletUpdate={onWalletUpdate} onGoToBilling={onGoToBilling} /></VisualStudioBoundary>}
    </div>
  );
}
