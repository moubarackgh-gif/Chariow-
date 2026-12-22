import { useState, type ReactNode } from "react";
import {
  CreditCard,
  Home,
  Image as ImageIcon,
  Lightbulb,
  LineChart,
  Megaphone,
  Menu,
  MessageSquareText,
  UserCheck,
  Users,
  WifiOff,
  X,
  LogOut,
  Info,
  BookOpen,
} from "lucide-react";
import type { ModuleId, WalletState } from "../types/app";
import { useOnlineStatus } from "../hooks/useOnlineStatus";
import { PWAInstallButton } from "./PWAInstallButton";
import UserGuide from "./UserGuide";

interface LayoutProps {
  userEmail: string;
  onSignOut: () => void;
  activeModule: ModuleId;
  onSelectModule: (m: ModuleId) => void;
  wallet: WalletState | null;
  onOpenAssistant: () => void;
  children: ReactNode;
}

interface NavItem {
  id: ModuleId;
  label: string;
  icon: typeof Home;
}

const NAV_GROUPS: Array<{ title: string; items: NavItem[] }> = [
  {
    title: "Mon atelier",
    items: [
      { id: "dashboard", label: "Accueil", icon: Home },
      { id: "product_genius", label: "Idées de produits", icon: Lightbulb },
      { id: "ebook_forge", label: "Construction · Ebooks", icon: BookOpen },
      { id: "course_builder", label: "Construction · Formations", icon: Users },
      { id: "image_studio", label: "Studio visuel", icon: ImageIcon },
      { id: "viral_content", label: "Publications", icon: Megaphone },
    ],
  },
  {
    title: "Vendre & suivre",
    items: [
      { id: "client_loop", label: "Mes clients", icon: Users },
      { id: "student_track", label: "Mes apprenants", icon: UserCheck },
      { id: "profit_board", label: "Mes finances", icon: LineChart },
      { id: "billing", label: "Abonnement", icon: CreditCard },
      { id: "about", label: "À propos", icon: Info },
    ],
  },
];

const MODULE_TITLES: Record<ModuleId, string> = {
  dashboard: "Accueil",
  product_genius: "Idées de produits",
  viral_content: "Publications",
  ebook_forge: "Construction · Ebooks",
  course_builder: "Construction · Formations",
  image_studio: "Studio visuel",
  client_loop: "Mes clients",
  student_track: "Mes apprenants",
  profit_board: "Mes finances",
  billing: "Abonnement & crédits",
  about: "À propos de Chariows Studio",
};

const MOBILE_TABS: NavItem[] = [
  { id: "dashboard", label: "Accueil", icon: Home },
  { id: "image_studio", label: "Studio visuel", icon: ImageIcon },
  { id: "product_genius", label: "Idées", icon: Lightbulb },
  { id: "ebook_forge", label: "Ebooks", icon: BookOpen },
  { id: "course_builder", label: "Cours", icon: Users },
];

export default function Layout({
  userEmail,
  onSignOut,
  activeModule,
  onSelectModule,
  wallet,
  onOpenAssistant,
  children,
}: LayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const isOnline = useOnlineStatus();

  const handleNavigate = (id: ModuleId) => {
    onSelectModule(id);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: "auto" });
  };

  return (
    <div className="w-full min-w-0 min-h-screen bg-[#F4F7F8] text-[#101828] flex flex-col lg:flex-row">
      {/* Desktop Sidebar — unified, 2 calm groups */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[260px] lg:fixed lg:inset-y-0 lg:left-0 bg-white border-r border-[#E4E7EC] z-30">
        <div className="h-16 px-5 flex items-center border-b border-[#E4E7EC]">
          <button
            onClick={() => handleNavigate("dashboard")}
            className="text-[16px] font-bold tracking-tight text-[#101828] whitespace-nowrap cursor-pointer flex items-center gap-2"
          >
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#0F766E] text-white"><ImageIcon className="h-4 w-4" /></span> Chariows Studio
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-6">
          {NAV_GROUPS.map((group) => (
            <div key={group.title}>
              <p className="px-2.5 mb-1.5 text-[11px] font-medium text-[#667085] uppercase tracking-wider">
                {group.title}
              </p>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = activeModule === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => handleNavigate(item.id)}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? "bg-[#DDF5EF] text-[#0F766E]"
                          : "text-[#475467] hover:bg-[#F7F8FA] hover:text-[#101828]"
                      }`}
                    >
                      <Icon className="w-[17px] h-[17px] shrink-0" strokeWidth={active ? 2.1 : 1.75} />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="p-3 border-t border-[#E4E7EC] space-y-2">
          <button onClick={onOpenAssistant} className="w-full flex items-center gap-2 rounded-xl bg-[#E0F2EF] px-3 py-3 text-left text-sm font-semibold text-[#0F766E] hover:bg-[#C8EAE4]"><MessageSquareText className="h-5 w-5" /> Assistant IA</button>
          {wallet && (
            <button
              onClick={() => handleNavigate("billing")}
              className="w-full text-left px-3 py-2.5 rounded-lg bg-[#F7F8FA] hover:bg-[#EFF1F5] transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between text-[12px]">
                <span className="font-semibold text-[#101828]">{wallet.planName}</span>
                <span className="font-mono tabular-nums text-[#475467]">
                  {wallet.text.totalUsable} créd.
                </span>
              </div>
              {wallet.subCreditsFrozen && wallet.text.subscription > 0 && (
                <p className="mt-0.5 text-[11px] text-[#9A3412] tabular-nums">
                  {wallet.text.subscription} inclus gelés
                </p>
              )}
            </button>
          )}
          <PWAInstallButton compact />
        </div>
      </aside>

      {/* Main Column */}
      <div className="w-full min-w-0 flex-1 lg:pl-[260px] flex flex-col">
        <header className="sticky top-0 z-20 h-16 bg-white/95 backdrop-blur-sm border-b border-[#E4E7EC] px-4 lg:px-7 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Ouvrir le menu"
              className="lg:hidden min-h-[40px] min-w-[40px] -ml-2 flex items-center justify-center text-[#475467] hover:text-[#101828] cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-[16px] lg:text-[17px] font-semibold text-[#101828] truncate">
              {MODULE_TITLES[activeModule]}
            </h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {wallet && (
              <button
                onClick={() => handleNavigate("billing")}
                className="hidden sm:inline-block text-[12.5px] text-[#667085] hover:text-[#101828] tabular-nums cursor-pointer whitespace-nowrap"
              >
                {wallet.text.totalUsable} crédits texte
              </button>
            )}
            <button
              onClick={onSignOut}
              title={`Déconnexion — ${userEmail}`}
              className="h-9 w-9 rounded-xl border border-[#E4E7EC] text-[#667085] hover:text-[#101828] hover:bg-[#F7F8FA] inline-flex items-center justify-center cursor-pointer"
              aria-label="Se déconnecter"
            >
              <LogOut className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setGuideOpen(true)}
              aria-label="Ouvrir le guide utilisateur"
              title="Guide utilisateur"
              className="h-10 w-10 rounded-xl border border-[#E4E7EC] text-[#475467] hover:bg-[#F7F8FA] inline-flex items-center justify-center cursor-pointer"
            >
              <BookOpen className="w-4 h-4" />
            </button>
            <button
              onClick={onOpenAssistant}
              aria-label="Ouvrir l’assistant IA" title="Assistant IA"
              className="h-10 px-2 sm:px-4 rounded-xl bg-[#0F766E] hover:bg-[#0D9488] text-white text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
            >
              <MessageSquareText className="w-4 h-4 shrink-0" />
              <span>IA</span><span className="hidden sm:inline"> · Assistant</span>
            </button>
          </div>
        </header>

        {!isOnline && (
          <div className="bg-[#FEF3C7] border-b border-[#FCD34D] px-4 lg:px-7 py-2 flex items-center gap-2 text-[12.5px] text-[#92400E]">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>Hors ligne — vos modules sans IA restent utilisables.</span>
          </div>
        )}

        {wallet?.subscriptionStatus === "read_only" && (
          <div className="bg-[#FEF2F2] border-b border-[#FECACA] px-4 lg:px-7 py-2 flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-[#991B1B]">
            <span>Lecture seule (grâce de 7 jours expirée). Consultation et exports maintenus.</span>
            <button
              onClick={() => handleNavigate("billing")}
              className="font-semibold underline underline-offset-2 cursor-pointer"
            >
              Voir le compte
            </button>
          </div>
        )}

        <main className="flex-1 px-3 py-5 sm:px-4 lg:px-8 xl:px-10 lg:py-8 pb-28 lg:pb-10 w-full max-w-[1440px] mx-auto min-w-0 [overflow-wrap:anywhere]">
          {children}
        </main>
      </div>

      {guideOpen && <UserGuide onClose={() => setGuideOpen(false)} />}

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Navigation principale mobile"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#E4E7EC] grid grid-cols-6 pt-1 pb-safe"
      >
        {MOBILE_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeModule === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => handleNavigate(tab.id)}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium transition-colors cursor-pointer ${
                active ? "text-[#0F766E]" : "text-[#667085]"
              }`}
            >
              <Icon className="w-5 h-5" strokeWidth={active ? 2.1 : 1.75} />
              <span className="whitespace-nowrap">{tab.label}</span>
            </button>
          );
        })}
        <button onClick={() => setMobileMenuOpen(true)} aria-label="Plus de modules" className="min-h-[48px] flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium text-[#475467]">
          <Menu className="w-5 h-5" /><span>Plus</span>
        </button>
      </nav>

      {/* Mobile Full Module Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <button
            aria-label="Fermer le menu"
            className="fixed inset-0 bg-black/40 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-[272px] max-w-[84vw] bg-white h-full flex flex-col shadow-xl">
            <div className="h-14 px-5 flex items-center justify-between border-b border-[#E4E7EC]">
              <span className="text-[16px] font-bold text-[#101828]">Chariows Studio</span>
              <button
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Fermer"
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center text-[#475467]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
              {NAV_GROUPS.map((group) => (
                <div key={group.title}>
                  <p className="px-3 mb-1.5 text-[11px] font-medium text-[#667085] uppercase tracking-wider">
                    {group.title}
                  </p>
                  <div className="space-y-0.5">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const active = activeModule === item.id;
                      return (
                        <button
                          key={item.id}
                          onClick={() => handleNavigate(item.id)}
                          className={`w-full min-h-[44px] flex items-center gap-3 px-3 rounded-lg text-sm font-medium ${
                            active
                              ? "bg-[#F0FDFA] text-[#0F766E]"
                              : "text-[#475467] hover:bg-[#F7F8FA]"
                          }`}
                        >
                          <Icon className="w-[18px] h-[18px] shrink-0" />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
            <div className="p-4 border-t border-[#E4E7EC] space-y-2">
              <button onClick={() => { setMobileMenuOpen(false); onOpenAssistant(); }} className="w-full min-h-11 rounded-xl bg-[#E0F2EF] text-[#0F766E] font-semibold">Assistant IA</button>
              <PWAInstallButton />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
