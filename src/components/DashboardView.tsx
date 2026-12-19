import {
  ArrowRight,
  BookOpen,
  ChevronRight,
  GraduationCap,
  Image as ImageIcon,
  Lightbulb,
  LineChart,
  Megaphone,
  UserCheck,
  Users,
} from "lucide-react";
import type { AppData, ModuleId, WalletState } from "../types/app";
import { COUNTRY_LABELS, formatXof } from "../lib/format";

interface DashboardViewProps {
  data: AppData;
  wallet: WalletState | null;
  onNavigate: (m: ModuleId) => void;
}

export default function DashboardView({
  data,
  wallet,
  onNavigate,
}: DashboardViewProps) {
  const grossIncome = data.financeEntries
    .filter((e) => e.entryType === "income")
    .reduce((sum, e) => sum + e.amountXof, 0);
  const totalFees = data.financeEntries.reduce((sum, e) => sum + e.feesXof, 0);
  const totalExpenses = data.financeEntries
    .filter((e) => e.entryType === "expense")
    .reduce((sum, e) => sum + e.amountXof, 0);
  const netProfit = grossIncome - totalFees - totalExpenses;

  const createModules = [
    {
      id: "product_genius" as ModuleId,
      title: "ProductGenius",
      desc: "Idées de produits et seuil de rentabilité",
      meta: `${data.ideas.length} idées`,
      icon: Lightbulb,
    },
    {
      id: "viral_content" as ModuleId,
      title: "ViralContent",
      desc: "Posts Facebook, TikTok, Instagram et WhatsApp",
      meta: `${data.posts.length} posts`,
      icon: Megaphone,
    },
    {
      id: "ebook_forge" as ModuleId,
      title: "EbookForge",
      desc: "Rédaction et export PDF pour Chariow",
      meta: `${data.ebooks.length} livres`,
      icon: BookOpen,
    },
    {
      id: "course_builder" as ModuleId,
      title: "CourseBuilder",
      desc: "Modules, scripts et fiches de formation",
      meta: `${data.courses.length} cours`,
      icon: GraduationCap,
    },
    {
      id: "image_studio" as ModuleId,
      title: "Studio d'images",
      desc: "Couvertures et mockups hors ligne (0 crédit)",
      meta: `${data.studioAssets.length} visuels`,
      icon: ImageIcon,
    },
  ];

  const businessModules = [
    {
      id: "client_loop" as ModuleId,
      title: "ClientLoop",
      desc: "Clients, achats et relances WhatsApp",
      meta: `${data.contacts.length} clients`,
      icon: Users,
    },
    {
      id: "student_track" as ModuleId,
      title: "StudentTrack",
      desc: "Progression et suivi des apprenants",
      meta: `${data.enrollments.length} inscrits`,
      icon: UserCheck,
    },
    {
      id: "profit_board" as ModuleId,
      title: "ProfitBoard",
      desc: "Ventes, frais, dépenses et bénéfice net",
      meta: formatXof(netProfit),
      icon: LineChart,
    },
  ];

  return (
    <div className="space-y-7">
      {/* Compact Header Strip */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-5 rounded-2xl bg-white border border-[#E4E7EC] p-5 sm:p-7 shadow-sm">
        <div>
          <p className="text-[12.5px] text-[#667085]">
            {COUNTRY_LABELS[data.profile.country]} · Compagnon Chariow
          </p>
          <h2 className="mt-1 text-[27px] lg:text-[32px] font-bold tracking-tight text-[#101828]">
            Bonjour {data.profile.displayName.split(" ")[0]}
          </h2>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => onNavigate("image_studio")}
            className="h-9 px-3.5 rounded-lg bg-white hover:bg-[#F7F8FA] border border-[#E4E7EC] text-[#101828] text-[13px] font-medium whitespace-nowrap cursor-pointer"
          >
            Créer un visuel
          </button>
          <button
            onClick={() => onNavigate("ebook_forge")}
            className="h-9 px-4 rounded-lg bg-[#0F766E] hover:bg-[#0D9488] text-white text-[13px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <span>Ouvrir EbookForge</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </section>

      {/* Unified KPI Bar (single calm surface with clean dividers) */}
      <section className="bg-white border border-[#E4E7EC] rounded-2xl grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-[#E4E7EC] overflow-hidden">
        <button
          onClick={() => onNavigate("profit_board")}
          className="text-left p-5 sm:p-6 hover:bg-[#FAFAFB] transition-colors cursor-pointer"
        >
          <p className="text-[12px] text-[#667085]">Bénéfice net</p>
          <p className={`mt-1 text-[20px] font-bold font-mono tabular-nums ${netProfit >= 0 ? "text-[#101828]" : "text-[#B91C1C]"}`}>
            {formatXof(netProfit)}
          </p>
          <p className="mt-0.5 text-[11.5px] text-[#667085] tabular-nums">
            CA : {formatXof(grossIncome)}
          </p>
        </button>

        <button
          onClick={() => onNavigate("billing")}
          className="text-left p-5 hover:bg-[#FAFAFB] transition-colors cursor-pointer"
        >
          <p className="text-[12px] text-[#667085]">Crédits texte</p>
          <p className="mt-1 text-[20px] font-bold font-mono tabular-nums text-[#101828]">
            {wallet ? wallet.text.totalUsable : "—"}
          </p>
          <p className="mt-0.5 text-[11.5px] text-[#667085] tabular-nums">
            {wallet
              ? wallet.subCreditsFrozen
                ? `${wallet.text.purchased} achetés · ${wallet.text.subscription} gelés`
                : `${wallet.text.usableSubscription} abo · ${wallet.text.purchased} achetés`
              : "Chargement"}
          </p>
        </button>

        <button
          onClick={() => onNavigate("billing")}
          className="text-left p-5 hover:bg-[#FAFAFB] transition-colors cursor-pointer"
        >
          <p className="text-[12px] text-[#667085]">Images IA</p>
          <p className="mt-1 text-[20px] font-bold font-mono tabular-nums text-[#101828]">
            {wallet ? (wallet.imageAiEnabled ? wallet.image.total : "Désactivé") : "—"}
          </p>
          <p className="mt-0.5 text-[11.5px] text-[#667085]">
            {wallet?.imageAiEnabled ? "Portefeuille séparé" : "Éditeur classique actif"}
          </p>
        </button>

        <button
          onClick={() => onNavigate("client_loop")}
          className="text-left p-5 hover:bg-[#FAFAFB] transition-colors cursor-pointer"
        >
          <p className="text-[12px] text-[#667085]">Contacts & élèves</p>
          <p className="mt-1 text-[20px] font-bold font-mono tabular-nums text-[#101828]">
            {data.contacts.length}
          </p>
          <p className="mt-0.5 text-[11.5px] text-[#667085] tabular-nums">
            {data.enrollments.length} inscrit(s)
          </p>
        </button>
      </section>

      {/* Two clean grouped lists instead of 8 scattered floating cards */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5 xl:gap-7 items-start">
        <div className="bg-white border border-[#E4E7EC] rounded-2xl overflow-hidden shadow-sm">
          <div className="px-5 py-3.5 border-b border-[#E4E7EC]">
            <h3 className="text-[13px] font-semibold text-[#101828]">Créer & publier</h3>
          </div>
          <div className="divide-y divide-[#E4E7EC]">
            {createModules.map((mod) => {
              const Icon = mod.icon;
              return (
                <button
                  key={mod.id}
                  onClick={() => onNavigate(mod.id)}
                  className="w-full px-5 py-4 flex items-center gap-3.5 text-left hover:bg-[#FAFAFB] transition-colors cursor-pointer"
                >
                  <Icon className="w-[18px] h-[18px] text-[#0F766E] shrink-0" strokeWidth={1.85} />
                  <div className="flex-1 min-w-0">
                    <p className="text-[14px] font-semibold text-[#101828]">{mod.title}</p>
                    <p className="text-[12.5px] text-[#667085] truncate">{mod.desc}</p>
                  </div>
                  <span className="text-[12px] text-[#667085] tabular-nums shrink-0">{mod.meta}</span>
                  <ChevronRight className="w-4 h-4 text-[#98A2B3] shrink-0" />
                </button>
              );
            })}
          </div>
        </div>

        <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E4E7EC]">
            <h3 className="text-[13px] font-semibold text-[#101828]">Vendre & piloter</h3>
          </div>
          <div className="divide-y divide-[#E4E7EC]">
            {businessModules.map((mod) => {
              const Icon = mod.icon;
              return (
                <button
                  key={mod.id}
                  onClick={() => onNavigate(mod.id)}
                  className="w-full px-5 py-3.5 flex items-center gap-3.5 text-left hover:bg-[#FAFAFB] transition-colors cursor-pointer"
                >
                  <Icon className="w-[18px] h-[18px] text-[#0F766E] shrink-0" strokeWidth={1.85} />
                  <div className="flex-1 min-w-0">
                    <p className="text-[14px] font-semibold text-[#101828]">{mod.title}</p>
                    <p className="text-[12.5px] text-[#667085] truncate">{mod.desc}</p>
                  </div>
                  <span className="text-[12px] text-[#667085] tabular-nums shrink-0">{mod.meta}</span>
                  <ChevronRight className="w-4 h-4 text-[#98A2B3] shrink-0" />
                </button>
              );
            })}
          </div>
          <div className="px-5 py-3.5 bg-[#F7F8FA] border-t border-[#E4E7EC] text-[12px] text-[#667085]">
            Complète votre boutique Chariow : vous conservez vos paiements Mobile Money et livraisons automatiques.
          </div>
        </div>
      </section>
    </div>
  );
}
