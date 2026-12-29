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
  onOpenAssistant: () => void;
}

export default function DashboardView({
  data,
  wallet,
  onNavigate,
  onOpenAssistant,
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
      title: "Trouver une idée",
      desc: "Idées de produits et seuil de rentabilité",
      meta: `${data.ideas.length} idées`,
      icon: Lightbulb,
    },
    {
      id: "viral_content" as ModuleId,
      title: "Créer une publication",
      desc: "Posts Facebook, TikTok, Instagram et WhatsApp",
      meta: `${data.posts.length} posts`,
      icon: Megaphone,
    },
    {
      id: "ebook_forge" as ModuleId,
      title: "Construire un ebook",
      desc: "Rédaction et export PDF pour Chariow",
      meta: `${data.ebooks.length} livres`,
      icon: BookOpen,
    },
    {
      id: "course_builder" as ModuleId,
      title: "Créer une formation",
      desc: "Modules, scripts et fiches de formation",
      meta: `${data.courses.length} cours`,
      icon: GraduationCap,
    },
    {
      id: "image_studio" as ModuleId,
      title: "Studio visuel",
      desc: "Couvertures et mockups hors ligne (0 crédit)",
      meta: `${data.studioAssets.length} visuels`,
      icon: ImageIcon,
    },
  ];

  const businessModules = [
    {
      id: "client_loop" as ModuleId,
      title: "Gérer mes clients",
      desc: "Clients, achats et relances WhatsApp",
      meta: `${data.contacts.length} clients`,
      icon: Users,
    },
    {
      id: "student_track" as ModuleId,
      title: "Suivre mes apprenants",
      desc: "Progression et suivi des apprenants",
      meta: `${data.enrollments.length} inscrits`,
      icon: UserCheck,
    },
    {
      id: "profit_board" as ModuleId,
      title: "Suivre mes finances",
      desc: "Ventes, frais, dépenses et bénéfice net",
      meta: formatXof(netProfit),
      icon: LineChart,
    },
  ];

  return (
    <div className="space-y-5 lg:space-y-8">
      <section className="rounded-2xl bg-gradient-to-br from-[#064E46] via-[#0F766E] to-[#16877D] p-5 sm:p-8 lg:p-10 text-white shadow-sm">
        <p className="text-sm text-teal-100">{COUNTRY_LABELS[data.profile.country]} · Votre espace créateur</p>
        <h2 className="mt-1 text-2xl sm:text-3xl font-bold">Bonjour {data.profile.displayName.split(" ")[0]}</h2>
        <p className="mt-2 text-sm text-teal-50">Que souhaitez-vous faire aujourd’hui ? Choisissez une tâche ou demandez de l’aide à l’IA.</p>
        <button onClick={onOpenAssistant} className="mt-4 min-h-11 rounded-xl bg-white px-4 font-semibold text-[#0F766E]">✦ Demander à l’assistant IA</button>
      </section>
      <section className="space-y-3">
        <h3 className="text-lg font-semibold">Commencer une création</h3>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5 xl:gap-4">
          {[createModules[0], createModules[4], createModules[1], createModules[2], createModules[3]].map((mod, i) => {
            const Icon = mod.icon;
            const colors = ["bg-amber-50 text-amber-700", "bg-violet-50 text-violet-700", "bg-rose-50 text-rose-700", "bg-sky-50 text-sky-700", "bg-emerald-50 text-emerald-700"];
            return <button key={mod.id} onClick={() => onNavigate(mod.id)} className="rounded-2xl border border-[#E4E7EC] bg-white p-4 lg:p-5 text-left shadow-sm transition hover:border-[#0F766E] hover:shadow-md focus-visible:outline-2 focus-visible:outline-[#0F766E]">
              <span className={`inline-flex rounded-xl p-2.5 ${colors[i]}`}><Icon className="h-5 w-5" /></span>
              <p className="mt-3 font-semibold text-[#101828]">{mod.title}</p>
              <p className="mt-1 text-xs text-[#475467]">{mod.desc}</p>
            </button>;
          })}
        </div>
      </section>
      <h3 className="text-lg font-semibold">Mon activité</h3>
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
          <p className="text-[12px] text-[#667085]">Quotas IA</p>
          <p className="mt-1 text-[20px] font-bold font-mono tabular-nums text-[#101828]">
            {wallet ? wallet.text.totalUsable : "—"}
          </p>
          <p className="mt-0.5 text-[11.5px] text-[#667085] tabular-nums">
            {wallet
              ? wallet.subCreditsFrozen
                ? `${wallet.text.purchased} achetés · ${wallet.text.subscription} gelés`
                : `${Math.max(0, wallet.dailyTextCap - wallet.dailyTextUsed)} demandes gratuites / 24 h · ${wallet.text.purchased} quotas`
              : "Chargement"}
          </p>
        </button>

        <button
          onClick={() => onNavigate("billing")}
          className="text-left p-5 hover:bg-[#FAFAFB] transition-colors cursor-pointer"
        >
          <p className="text-[12px] text-[#667085]">Images IA</p>
          <p className="mt-1 text-[20px] font-bold font-mono tabular-nums text-[#101828]">
            {wallet ? (wallet.imageAiEnabled ? "Disponible" : "Verrouillé") : "—"}
          </p>
          <p className="mt-0.5 text-[11.5px] text-[#667085]">
            {wallet?.imageAiEnabled ? "Génération activée · 25 quotas/image" : "25 quotas nécessaires par image"}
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
