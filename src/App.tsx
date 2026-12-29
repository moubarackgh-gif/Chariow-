import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import AuthScreen from "./components/AuthScreen";
import { supabase } from "./lib/supabase";
import type {
  AppData,
  ModuleId,
  ProductIdea,
  StudioDraftPayload,
  WalletState,
  QuotaWalletState,
} from "./types/app";
import { loadWorkspaceData, loadCloudWorkspaceData, saveCloudWorkspaceData, resetWorkspaceData, saveWorkspaceData, listCloudWorkspaceVersions, loadCloudWorkspaceVersion, type CloudWorkspaceVersion } from "./lib/storage";
import { fetchWalletState, quotaWalletToLegacyWallet } from "./lib/api";
import { makeId } from "./lib/format";
import Layout from "./components/Layout";
import DashboardView from "./components/DashboardView";
import ProductGeniusView from "./components/ProductGeniusView";
import ViralContentView from "./components/ViralContentView";
import StudioWorkspace, { type StudioSection } from "./components/StudioWorkspace";
import ClientLoopView from "./components/ClientLoopView";
import StudentTrackView from "./components/StudentTrackView";
import ProfitBoardView from "./components/ProfitBoardView";
import BillingView from "./components/BillingView";
import AssistantDrawer from "./components/AssistantDrawer";
import AboutView from "./components/AboutView";

export default function App() {
  const [session, setSession] = useState<import("./lib/supabase").AuthSession | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudReadyUserId, setCloudReadyUserId] = useState<string | null>(null);
  const [cloudLoadError, setCloudLoadError] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<"saved" | "saving" | "error" | "conflict">("saving");
  const cloudRevisionRef = useRef(0);
  const [networkOnline, setNetworkOnline] = useState(() => typeof navigator === "undefined" ? true : navigator.onLine);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyRows, setHistoryRows] = useState<CloudWorkspaceVersion[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [data, setData] = useState<AppData>(() => loadWorkspaceData());
  const [activeModule, setActiveModule] = useState<ModuleId>("dashboard");
  const [wallet, setWallet] = useState<WalletState | null>(null);
  const [quotaWallet, setQuotaWallet] = useState<QuotaWalletState | null>(null);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [studioDraft, setStudioDraft] = useState<StudioDraftPayload | null>(null);
  const [studioSection, setStudioSection] = useState<StudioSection>("home");

  const handleNavigate = useCallback((module: ModuleId) => {
    if (module === "ebook_forge") { setStudioSection("ebooks"); setActiveModule("ebook_forge"); return; }
    if (module === "course_builder") { setStudioSection("courses"); setActiveModule("course_builder"); return; }
    if (module === "image_studio") { setStudioSection("visuals"); setActiveModule("image_studio"); return; }
    setActiveModule(module);
  }, []);

  useEffect(() => {
    const updateNetwork = () => setNetworkOnline(navigator.onLine);
    window.addEventListener("online", updateNetwork);
    window.addEventListener("offline", updateNetwork);
    return () => {
      window.removeEventListener("online", updateNetwork);
      window.removeEventListener("offline", updateNetwork);
    };
  }, []);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data: { session: current } }) => {
      if (!active) return;
      setSession(current);
      setAuthReady(true);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, current) => {
      setSession(current);

    });
    return () => { active = false; subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    let active = true;
    const userId = session?.user.id;
    setCloudReadyUserId(null);
    setCloudLoadError(null);
    if (!userId) return () => { active = false; };
    (async () => {
      try {
        const cloud = await loadCloudWorkspaceData(userId);
        if (!active) return;
        if (cloud) {
          cloudRevisionRef.current = cloud.revision;
          setData({
            ...cloud.data,
            profile: {
              ...cloud.data.profile,
              displayName: cloud.data.profile.displayName || String(session?.user.user_metadata?.full_name || ""),
            },
          });
        } else {
          cloudRevisionRef.current = 0;
          const local = loadWorkspaceData(userId);
          const initial = {
            ...local,
            profile: {
              ...local.profile,
              displayName: local.profile.displayName || String(session?.user.user_metadata?.full_name || ""),
            },
          };
          setData(initial);
          cloudRevisionRef.current = await saveCloudWorkspaceData(initial, userId, () => 0);
        }
        if (active) setCloudReadyUserId(userId);
      } catch (error) {
        console.error("Cloud workspace hydration failed:", error);
        if (active) setCloudLoadError(error instanceof Error ? error.message : "Synchronisation indisponible.");
      }
    })();
    return () => { active = false; };
  }, [session?.user.id]);

  useEffect(() => {
    const userId = session?.user.id;
    if (!userId || cloudReadyUserId !== userId) return;
    saveWorkspaceData(data, userId);
  }, [data, session?.user.id, cloudReadyUserId, networkOnline]);

  useEffect(() => {
    const userId = session?.user.id;
    if (!userId || cloudReadyUserId !== userId) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      if (!networkOnline) {
        setSaveStatus("error");
        return;
      }
      setSaveStatus("saving");
      const delays = [0, 1500, 4000];
      let lastError: unknown;
      for (const delay of delays) {
        if (delay) await new Promise((resolve) => window.setTimeout(resolve, delay));
        if (cancelled) return;
        if (!networkOnline) {
          lastError = new Error("Connexion internet indisponible.");
          break;
        }
        try {
          const nextRevision = await saveCloudWorkspaceData(data, userId, () => cloudRevisionRef.current);
          cloudRevisionRef.current = nextRevision;
          if (!cancelled) setSaveStatus("saved");
          return;
        } catch (error) {
          lastError = error;
          if ((error as Error & { code?: string }).code === "WORKSPACE_CONFLICT") {
            if (!cancelled) setSaveStatus("conflict");
            console.error("Workspace conflict:", error);
            return;
          }
          console.error("Cloud workspace save attempt failed:", error);
        }
      }
      if (!cancelled) {
        setSaveStatus("error");
        console.error("Cloud workspace save failed after retries:", lastError);
      }
    }, 900);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [data, session?.user.id, cloudReadyUserId, networkOnline]);

  useEffect(() => {
    if (!session) {
      setWallet(null);
      setQuotaWallet(null);
      return;
    }
    let active = true;
    fetchWalletState()
      .then((quotaState) => {
        if (!active) return;
        setQuotaWallet(quotaState);
        setWallet(quotaWalletToLegacyWallet(quotaState));
      })
      .catch(() => {
        // Le portefeuille peut être rechargé depuis l'onglet de facturation.
      });
    return () => { active = false; };
  }, [session]);

  const handleLegacyWalletUpdate = useCallback((legacyState: WalletState | null) => {
    setWallet(legacyState);
    if (!legacyState) {
      setQuotaWallet(null);
      return;
    }
    void fetchWalletState()
      .then((quotaState) => {
        setQuotaWallet(quotaState);
        setWallet(quotaWalletToLegacyWallet(quotaState));
      })
      .catch(() => {});
  }, []);

  const handleQuotaWalletUpdate = useCallback((quotaState: QuotaWalletState) => {
    setQuotaWallet(quotaState);
    setWallet(quotaWalletToLegacyWallet(quotaState));
  }, []);

  const contextSummary = useMemo(() => {
    if (activeModule === "image_studio") {
      if (studioSection === "ebooks" && data.ebooks[0]) return `Studio · Ebook actif : ${data.ebooks[0].title}.`;
      if (studioSection === "courses" && data.courses[0]) return `Studio · Formation active : ${data.courses[0].title}.`;
      if (studioSection === "visuals") return `Studio visuel · ${data.studioAssets.length} création(s) enregistrée(s).`;
    }
    if (activeModule === "ebook_forge" && data.ebooks[0]) {
      return `Ebook actif : ${data.ebooks[0].title} (${data.ebooks[0].priceXof} FCFA)`;
    }
    if (activeModule === "course_builder" && data.courses[0]) {
      return `Formation active : ${data.courses[0].title} (${data.courses[0].modules.length} modules)`;
    }
    if (activeModule === "product_genius") {
      return `${data.ideas.length} idées de produits enregistrées.`;
    }
    if (activeModule === "profit_board") {
      const ca = data.financeEntries
        .filter((e) => e.entryType === "income")
        .reduce((s, e) => s + e.amountXof, 0);
      return `CA brut saisi : ${ca} FCFA.`;
    }
    return `Créateur basé dans la zone ${data.profile.country}, boutique Chariow : ${data.profile.chariowStoreUrl || "non renseignée"}.`;
  }, [activeModule, data, studioSection]);

  const workspaceContext = useMemo(() => {
    const income = data.financeEntries.filter((entry) => entry.entryType === "income").reduce((sum, entry) => sum + entry.amountXof, 0);
    const expenses = data.financeEntries.filter((entry) => entry.entryType === "expense").reduce((sum, entry) => sum + entry.amountXof, 0);
    const fees = data.financeEntries.reduce((sum, entry) => sum + entry.feesXof, 0);
    return JSON.stringify({
      profil: { nom: data.profile.displayName, pays: data.profile.country, boutique: data.profile.chariowStoreUrl },
      idees: data.ideas.slice(0, 12).map(({ title, niche, format, priceXof, status, angle, notes }) => ({ title, niche, format, priceXof, status, angle, notes })),
      publications: data.posts.slice(0, 10).map(({ channel, title, body, status }) => ({ channel, title, body: body.slice(0, 500), status })),
      ebooks: data.ebooks.slice(0, 8).map(({ title, subtitle, priceXof, chapters }) => ({ title, subtitle, priceXof, chapitres: chapters.map((chapter) => chapter.title) })),
      formations: data.courses.slice(0, 8).map(({ title, audience, priceXof, modules }) => ({ title, audience, priceXof, modules: modules.map((module) => ({ titre: module.title, lecons: module.lessons.map((lesson) => lesson.title) })) })),
      visuels: data.studioAssets.slice(0, 8).map(({ title, format, source }) => ({ title, format, source })),
      activite: { nombreClients: data.contacts.length, nombreApprenants: data.enrollments.length, chiffreAffairesXof: income, depensesXof: expenses, fraisXof: fees, beneficeNetXof: income - expenses - fees },
    });
  }, [data]);

  const handleConvertIdeaToEbook = useCallback((idea: ProductIdea) => {
    const chId = makeId("ch");
    setData((prev) => ({
      ...prev,
      ideas: prev.ideas.map((i) => (i.id === idea.id ? { ...i, status: "convertie" } : i)),
      ebooks: [
        {
          id: makeId("eb"),
          title: idea.title,
          subtitle: idea.angle || `Guide pratique — ${idea.niche}`,
          author: prev.profile.displayName,
          theme: "emerald",
          priceXof: idea.priceXof,
          chariowUrl: prev.profile.chariowStoreUrl,
          backCover: idea.notes,
          chapters: [{ id: chId, title: "Introduction", body: "" }],
          updatedAt: new Date().toISOString().slice(0, 10),
        },
        ...prev.ebooks,
      ],
    }));
    setStudioSection("ebooks");
    setActiveModule("ebook_forge");
  }, []);

  const handleConvertIdeaToCourse = useCallback((idea: ProductIdea) => {
    setData((prev) => ({
      ...prev,
      ideas: prev.ideas.map((i) => (i.id === idea.id ? { ...i, status: "convertie" } : i)),
      courses: [
        {
          id: makeId("crs"),
          title: idea.title,
          audience: idea.niche,
          priceXof: idea.priceXof,
          chariowUrl: prev.profile.chariowStoreUrl,
          updatedAt: new Date().toISOString().slice(0, 10),
          modules: [
            {
              id: makeId("mod"),
              title: "Introduction et mise en route",
              lessons: [
                {
                  id: makeId("les"),
                  title: "Bienvenue dans la formation",
                  durationMinutes: 10,
                  script: idea.angle,
                  recorded: false,
                },
              ],
            },
          ],
        },
        ...prev.courses,
      ],
    }));
    setStudioSection("courses");
    setActiveModule("course_builder");
  }, []);

  const handleSendToStudio = useCallback((draft: StudioDraftPayload) => {
    setStudioDraft(draft);
    setStudioSection("visuals");
    setActiveModule("image_studio");
  }, []);

  const recoveryFlow = typeof window !== "undefined" && (window.location.hash.includes("type=recovery") || new URLSearchParams(window.location.search).get("auth") === "recovery");
  if (!authReady) return <div className="min-h-screen bg-[#F7F8FA] grid place-items-center text-sm text-[#667085]">Préparation de votre espace…</div>;
  if (!session || recoveryFlow) return <AuthScreen recoveryFlow={recoveryFlow} onComplete={() => { window.history.replaceState({}, document.title, window.location.pathname); }} />;
  if (cloudLoadError) return (
    <div className="min-h-screen bg-[#F7F8FA] grid place-items-center p-6">
      <div className="w-full max-w-md rounded-2xl border border-[#E4E7EC] bg-white p-6 text-center shadow-sm">
        <div className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-full bg-[#FEF3F2] text-[#B42318]">!</div>
        <h1 className="text-lg font-semibold text-[#101828]">Synchronisation momentanément indisponible</h1>
        <p className="mt-2 text-sm text-[#667085]">Nous n'avons pas pu vérifier vos données cloud. Pour protéger vos créations et éviter d'afficher un ancien espace, reconnectez-vous lorsque la connexion sera rétablie.</p>
        <p className="mt-2 text-xs text-[#98A2B3]">{cloudLoadError}</p>
        <button className="mt-5 w-full rounded-xl bg-[#101828] px-4 py-3 text-sm font-medium text-white" onClick={() => window.location.reload()}>Réessayer</button>
      </div>
    </div>
  );
  if (cloudReadyUserId !== session.user.id) return <div className="min-h-screen bg-[#F7F8FA] grid place-items-center text-sm text-[#667085]">Chargement sécurisé de votre espace…</div>;

  return (
    <Layout
      userEmail={session.user.email ?? ""}
      onSignOut={() => { void supabase.auth.signOut(); }}
      activeModule={activeModule}
      onSelectModule={handleNavigate}
      wallet={wallet}
      onOpenAssistant={() => setAssistantOpen(true)}
    >
      <div className="mb-4 flex flex-wrap items-center justify-end gap-2">
        <button type="button" onClick={async () => {
          setHistoryOpen(true);
          setHistoryLoading(true);
          setHistoryError("");
          try { setHistoryRows(await listCloudWorkspaceVersions(session.user.id)); }
          catch (error) { setHistoryError(error instanceof Error ? error.message : "Historique indisponible."); }
          finally { setHistoryLoading(false); }
        }} className="rounded-full border border-[#D0D5DD] bg-white px-3 py-1.5 text-[11px] font-medium text-[#344054] hover:bg-[#F9FAFB]">
          Historique des versions
        </button>
        <div
          role="status"
          aria-live="polite"
          className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] font-medium ${
            saveStatus === "saved"
              ? "border-[#D1FADF] bg-[#ECFDF3] text-[#027A48]"
              : saveStatus === "saving"
                ? "border-[#FEDF89] bg-[#FFFAEB] text-[#B54708]"
                : "border-[#FECDCA] bg-[#FEF3F2] text-[#B42318]"
          }`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${
            saveStatus === "saved" ? "bg-[#12B76A]" : saveStatus === "saving" ? "bg-[#F79009]" : "bg-[#F04438]"
          }`} />
          {saveStatus === "saved" ? "Données synchronisées" : saveStatus === "saving" ? "Synchronisation…" : saveStatus === "conflict" ? "Modifications sur un autre appareil · Recharge nécessaire" : "Synchronisation à vérifier"}
        </div>
      </div>
      {activeModule === "dashboard" && (
        <DashboardView data={data} wallet={wallet} onNavigate={handleNavigate} onOpenAssistant={() => setAssistantOpen(true)} />
      )}

      {activeModule === "product_genius" && (
        <ProductGeniusView
          ideas={data.ideas}
          onChangeIdeas={(ideas) => setData((prev) => ({ ...prev, ideas }))}
          onConvertToEbook={handleConvertIdeaToEbook}
          onConvertToCourse={handleConvertIdeaToCourse}
          onWalletUpdate={handleLegacyWalletUpdate}
        />
      )}

      {activeModule === "viral_content" && (
        <ViralContentView
          posts={data.posts}
          defaultChariowUrl={data.profile.chariowStoreUrl}
          onChangePosts={(posts) => setData((prev) => ({ ...prev, posts }))}
          onWalletUpdate={handleLegacyWalletUpdate}
        />
      )}

      {(activeModule === "image_studio" || activeModule === "ebook_forge" || activeModule === "course_builder") && (
        <StudioWorkspace
          section={activeModule === "image_studio" ? "visuals" : activeModule === "ebook_forge" ? "ebooks" : "courses"}
          onSectionChange={(section) => handleNavigate(section === "ebooks" ? "ebook_forge" : section === "courses" ? "course_builder" : "image_studio")}
          ebooks={data.ebooks}
          courses={data.courses}
          assets={data.studioAssets}
          profile={data.profile}
          initialDraft={studioDraft}
          onConsumeDraft={() => setStudioDraft(null)}
          onChangeEbooks={(ebooks) => setData((prev) => ({ ...prev, ebooks }))}
          onChangeCourses={(courses) => setData((prev) => ({ ...prev, courses }))}
          onChangeAssets={(studioAssets) => setData((prev) => ({ ...prev, studioAssets }))}
          onSendToStudio={handleSendToStudio}
          wallet={wallet}
          onWalletUpdate={handleLegacyWalletUpdate}
          onGoToBilling={() => handleNavigate("billing")}
        />
      )}

      {activeModule === "client_loop" && (
        <ClientLoopView
          contacts={data.contacts}
          onChangeContacts={(contacts) => setData((prev) => ({ ...prev, contacts }))}
          onAddFinanceEntry={(entry) =>
            setData((prev) => ({ ...prev, financeEntries: [entry, ...prev.financeEntries] }))
          }
          onWalletUpdate={handleLegacyWalletUpdate}
        />
      )}

      {activeModule === "student_track" && (
        <StudentTrackView
          contacts={data.contacts}
          courses={data.courses}
          enrollments={data.enrollments}
          onChangeEnrollments={(enrollments) =>
            setData((prev) => ({ ...prev, enrollments }))
          }
          onWalletUpdate={handleLegacyWalletUpdate}
        />
      )}

      {activeModule === "profit_board" && (
        <ProfitBoardView
          entries={data.financeEntries}
          onChangeEntries={(financeEntries) =>
            setData((prev) => ({ ...prev, financeEntries }))
          }
          onWalletUpdate={handleLegacyWalletUpdate}
        />
      )}

      {activeModule === "about" && <AboutView />}

      {activeModule === "billing" && (
        <BillingView
          data={data}
          wallet={quotaWallet}
          onWalletUpdate={handleQuotaWalletUpdate}
          onChangeProfile={(profile) => setData((prev) => ({ ...prev, profile }))}
          onRestoreData={(restored) => setData(restored)}
          onResetWorkspace={() => setData(resetWorkspaceData())}
        />
      )}

      {historyOpen && (
        <div className="fixed inset-0 z-[100] flex items-end justify-center bg-[#101828]/50 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="history-title">
          <div className="max-h-[82vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 id="history-title" className="text-lg font-semibold text-[#101828]">Historique des créations</h2>
                <p className="mt-1 text-xs text-[#667085]">Jusqu’aux 25 dernières versions cloud de votre espace.</p>
              </div>
              <button type="button" onClick={() => setHistoryOpen(false)} className="rounded-full px-3 py-2 text-sm text-[#667085] hover:bg-[#F2F4F7]">Fermer</button>
            </div>
            {historyLoading && <p className="py-8 text-center text-sm text-[#667085]">Chargement de l’historique…</p>}
            {historyError && <p className="mt-4 rounded-xl bg-[#FEF3F2] p-3 text-sm text-[#B42318]">{historyError}</p>}
            {!historyLoading && !historyError && historyRows.length === 0 && <p className="py-8 text-center text-sm text-[#667085]">Aucune ancienne version enregistrée pour le moment. Les versions apparaîtront après les prochaines sauvegardes.</p>}
            <div className="mt-4 space-y-2">
              {historyRows.map((version) => (
                <div key={version.revision} className="flex items-center justify-between gap-3 rounded-2xl border border-[#EAECF0] p-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#344054]">Version {version.revision}</p>
                    <p className="text-xs text-[#667085]">{new Date(version.created_at).toLocaleString("fr-FR")}</p>
                  </div>
                  <button type="button" onClick={async () => {
                    if (!window.confirm("Restaurer cette version ? Votre version actuelle sera conservée dans l’historique avant la restauration.")) return;
                    try {
                      const restored = await loadCloudWorkspaceVersion(session.user.id, version.revision);
                      setData(restored);
                      setHistoryOpen(false);
                      setSaveStatus("saving");
                    } catch (error) { setHistoryError(error instanceof Error ? error.message : "Restauration impossible."); }
                  }} className="shrink-0 rounded-xl bg-[#087E70] px-3 py-2 text-xs font-semibold text-white hover:bg-[#06695E]">Restaurer</button>
                </div>
              ))}
            </div>
            <p className="mt-4 text-[11px] leading-relaxed text-[#98A2B3]">La restauration remplace le contenu courant. Les images conservées uniquement sur cet appareil peuvent ne pas être disponibles sur un autre appareil.</p>
          </div>
        </div>
      )}
      <AssistantDrawer
        open={assistantOpen}
        onClose={() => setAssistantOpen(false)}
        activeModule={activeModule}
        contextSummary={contextSummary}
        workspaceContext={workspaceContext}
        wallet={wallet}
        onWalletUpdate={handleLegacyWalletUpdate}
        onNavigate={handleNavigate}
      />
    </Layout>
  );
}
