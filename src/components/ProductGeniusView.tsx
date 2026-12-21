import { useState } from "react";
import { ArrowRight, Loader2, Plus, Trash2, X } from "lucide-react";
import type { CountryCode, ProductIdea, WalletState } from "../types/app";
import { COUNTRY_LABELS, calculateIdeaScore, formatXof, makeId } from "../lib/format";
import { generateAiText } from "../lib/api";

interface ProductGeniusViewProps {
  ideas: ProductIdea[];
  onChangeIdeas: (ideas: ProductIdea[]) => void;
  onConvertToEbook: (idea: ProductIdea) => void;
  onConvertToCourse: (idea: ProductIdea) => void;
  onWalletUpdate: (w: WalletState | null) => void;
}

type PgTab = "ideas" | "brainstorm" | "calculator";

export default function ProductGeniusView({
  ideas,
  onChangeIdeas,
  onConvertToEbook,
  onConvertToCourse,
  onWalletUpdate,
}: ProductGeniusViewProps) {
  const [activeTab, setActiveTab] = useState<PgTab>("ideas");
  const [showAddForm, setShowAddForm] = useState(false);

  const [nicheQuery, setNicheQuery] = useState("");
  const [targetCountry, setTargetCountry] = useState<CountryCode>("BJ");
  const [aiResult, setAiResult] = useState<string | null>(null);
  const [loadingAi, setLoadingAi] = useState(false);
  const [copiedBlock, setCopiedBlock] = useState<string | null>(null);
  const [copyError, setCopyError] = useState("");
  const copyResult = async (value: string, key: string) => {
    setCopyError("");
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(value);
      } else {
        const field = document.createElement("textarea");
        field.value = value;
        field.style.position = "fixed";
        field.style.opacity = "0";
        document.body.appendChild(field);
        field.select();
        const ok = document.execCommand("copy");
        field.remove();
        if (!ok) throw new Error("Copie indisponible");
      }
      setCopiedBlock(key);
    } catch {
      setCopyError("Copie impossible sur cet appareil. Sélectionnez le texte pour le copier manuellement.");
    }
  };
  const [aiError, setAiError] = useState<string | null>(null);

  const [newTitle, setNewTitle] = useState("");
  const [newNiche, setNewNiche] = useState("");
  const [newFormat, setNewFormat] = useState<"ebook" | "course" | "template">("ebook");
  const [newPrice, setNewPrice] = useState(3500);
  const [newAdBudget] = useState(15000);

  const [calcPrice, setCalcPrice] = useState(5000);
  const [calcFeePct, setCalcFeePct] = useState(5);
  const [calcAdBudget, setCalcAdBudget] = useState(20000);
  const [calcTargetProfit, setCalcTargetProfit] = useState(100000);

  const netUnit = Math.max(1, calcPrice * (1 - calcFeePct / 100));
  const breakEvenSales = Math.ceil(calcAdBudget / netUnit);
  const targetSales = Math.ceil((calcAdBudget + calcTargetProfit) / netUnit);

  const handleAddIdea = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const item: ProductIdea = {
      id: makeId("idea"),
      title: newTitle.trim(),
      niche: newNiche.trim() || "Général",
      targetCountry,
      format: newFormat,
      priceXof: Math.max(500, Number(newPrice) || 3000),
      adBudgetXof: Math.max(0, Number(newAdBudget) || 0),
      demandScore: 4,
      easeScore: 4,
      marginScore: 4,
      competitionScore: 3,
      angle: "",
      notes: "",
      status: "exploration",
      createdAt: new Date().toISOString().slice(0, 10),
    };
    onChangeIdeas([item, ...ideas]);
    setNewTitle("");
    setNewNiche("");
    setShowAddForm(false);
  };

  const handleUpdateIdea = (id: string, patch: Partial<ProductIdea>) => {
    onChangeIdeas(ideas.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const handleDeleteIdea = (id: string) => {
    onChangeIdeas(ideas.filter((item) => item.id !== id));
  };

  const handleGenerateIdeas = async () => {
    if (!nicheQuery.trim() || loadingAi) return;
    setLoadingAi(true);
    setAiError(null);
    setAiResult(null);
    try {
      const res = await generateAiText({
        module: "product_genius",
        action: "ideation_produits",
        weight: "medium",
        prompt: `Propose 3 idées concrètes de produits numériques faciles à vendre sur Chariow en ${COUNTRY_LABELS[targetCountry]} dans la niche : "${nicheQuery}". Pour chaque idée, donne : titre accrocheur, format (ebook/formation/template), prix conseillé en FCFA, promesse principale et principale objection client à lever. Sépare chaque idée par une ligne contenant uniquement ---.`,
      });
      onWalletUpdate(res.wallet);
      setAiResult(res.text);
      setCopiedBlock(null);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "Échec de la génération.");
      const maybeWallet = (err as { wallet?: WalletState }).wallet;
      if (maybeWallet) onWalletUpdate(maybeWallet);
    } finally {
      setLoadingAi(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Unified Tabs + Action */}
      <div className="border-b border-[#E4E7EC] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-6 overflow-x-auto no-scrollbar">
          {[
            { id: "ideas" as PgTab, label: `Mes idées (${ideas.length})` },
            { id: "brainstorm" as PgTab, label: "Recherche IA" },
            { id: "calculator" as PgTab, label: "Seuil de rentabilité" },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`pb-3 text-[13.5px] font-medium whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                activeTab === tab.id
                  ? "border-[#0F766E] text-[#0F766E]"
                  : "border-transparent text-[#667085] hover:text-[#101828]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === "ideas" && (
          <button
            onClick={() => setShowAddForm((v) => !v)}
            className="mb-2 h-9 px-3.5 rounded-lg bg-[#0F766E] hover:bg-[#0D9488] text-white text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            {showAddForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            <span>{showAddForm ? "Fermer" : "Nouvelle idée"}</span>
          </button>
        )}
      </div>

      {/* TAB 1: IDEAS LIST */}
      {activeTab === "ideas" && (
        <div className="space-y-4">
          {showAddForm && (
            <form
              onSubmit={handleAddIdea}
              className="bg-white border border-[#E4E7EC] rounded-xl p-5 grid grid-cols-1 md:grid-cols-12 gap-3 items-end text-[13px]"
            >
              <label className="md:col-span-4 space-y-1">
                <span className="text-[#475467]">Titre du produit</span>
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Ex. : Guide coiffure afro rentable"
                  className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD]"
                />
              </label>
              <label className="md:col-span-2 space-y-1">
                <span className="text-[#475467]">Niche</span>
                <input
                  type="text"
                  value={newNiche}
                  onChange={(e) => setNewNiche(e.target.value)}
                  placeholder="Beauté"
                  className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD]"
                />
              </label>
              <label className="md:col-span-2 space-y-1">
                <span className="text-[#475467]">Format</span>
                <select
                  value={newFormat}
                  onChange={(e) => setNewFormat(e.target.value as "ebook" | "course" | "template")}
                  className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] bg-white"
                >
                  <option value="ebook">Ebook</option>
                  <option value="course">Formation</option>
                  <option value="template">Modèles</option>
                </select>
              </label>
              <label className="md:col-span-2 space-y-1">
                <span className="text-[#475467]">Prix (FCFA)</span>
                <input
                  type="number"
                  value={newPrice}
                  onChange={(e) => setNewPrice(Number(e.target.value))}
                  className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono tabular-nums"
                />
              </label>
              <button
                type="submit"
                disabled={!newTitle.trim()}
                className="md:col-span-2 h-10 px-4 rounded-lg bg-[#101828] hover:bg-[#1D2939] disabled:opacity-45 text-white font-medium cursor-pointer"
              >
                Ajouter
              </button>
            </form>
          )}

          {ideas.length === 0 ? (
            <div className="bg-white border border-[#E4E7EC] rounded-xl p-10 text-center text-[14px] text-[#667085]">
              Aucune idée enregistrée. Ajoutez-en une ou lancez une recherche IA.
            </div>
          ) : (
            <div className="bg-white border border-[#E4E7EC] rounded-xl divide-y divide-[#E4E7EC] overflow-hidden">
              {ideas.map((idea) => {
                const score = calculateIdeaScore(idea);
                return (
                  <div key={idea.id} className="p-5 space-y-3.5">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div>
                        <p className="text-[12px] text-[#667085]">
                          {idea.format === "ebook" ? "Ebook" : idea.format === "course" ? "Formation" : "Modèles"}
                          {" · "}
                          {idea.niche}
                          {" · "}
                          {COUNTRY_LABELS[idea.targetCountry]}
                          {" · "}
                          <span className="font-mono tabular-nums">{formatXof(idea.priceXof)}</span>
                        </p>
                        <h4 className="mt-1 text-[15.5px] font-semibold text-[#101828]">{idea.title}</h4>
                        {idea.angle && <p className="mt-0.5 text-[13px] text-[#475467]">{idea.angle}</p>}
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="text-[18px] font-bold font-mono tabular-nums text-[#0F766E]">
                          {score}/100
                        </span>
                        <button
                          onClick={() => handleDeleteIdea(idea.id)}
                          aria-label="Supprimer l'idée"
                          className="p-1.5 text-[#98A2B3] hover:text-[#B91C1C] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 text-[12px]">
                      {[
                        { key: "demandScore" as const, label: "Demande" },
                        { key: "marginScore" as const, label: "Marge" },
                        { key: "easeScore" as const, label: "Facilité" },
                        { key: "competitionScore" as const, label: "Concurrence (5=faible)" },
                      ].map((metric) => (
                        <label key={metric.key} className="flex items-center justify-between gap-2 rounded-lg bg-[#F7F8FA] px-3 py-1.5">
                          <span className="text-[#667085] truncate">{metric.label}</span>
                          <select
                            value={idea[metric.key]}
                            onChange={(e) =>
                              handleUpdateIdea(idea.id, { [metric.key]: Number(e.target.value) })
                            }
                            className="bg-transparent font-mono tabular-nums font-medium text-[#101828]"
                          >
                            {[1, 2, 3, 4, 5].map((n) => (
                              <option key={n} value={n}>{n}/5</option>
                            ))}
                          </select>
                        </label>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        onClick={() => onConvertToEbook(idea)}
                        className="h-8 px-3 rounded-lg bg-[#F0FDFA] text-[#0F766E] text-[12.5px] font-medium inline-flex items-center gap-1 cursor-pointer"
                      >
                        <span>Envoyer vers EbookForge</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => onConvertToCourse(idea)}
                        className="h-8 px-3 rounded-lg border border-[#E4E7EC] bg-white text-[#101828] text-[12.5px] font-medium inline-flex items-center gap-1 cursor-pointer"
                      >
                        <span>Envoyer vers CourseBuilder</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: AI BRAINSTORM */}
      {activeTab === "brainstorm" && (
        <section className="bg-white border border-[#E4E7EC] rounded-xl p-6 max-w-2xl space-y-4">
          <div>
            <h2 className="text-[16px] font-semibold text-[#101828]">Trouver 3 idées calibrées en FCFA</h2>
            <p className="mt-1 text-[13.5px] text-[#475467]">
              Coût : 2 crédits texte par recherche.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              value={nicheQuery}
              onChange={(e) => setNicheQuery(e.target.value)}
              placeholder="Ex. : cuisine maison, couture, Canva..."
              className="sm:col-span-2 h-10 px-3.5 rounded-lg border border-[#D0D5DD] text-[13.5px]"
            />
            <select
              value={targetCountry}
              onChange={(e) => setTargetCountry(e.target.value as CountryCode)}
              className="h-10 px-3 rounded-lg border border-[#D0D5DD] text-[13.5px] bg-white"
            >
              {Object.entries(COUNTRY_LABELS).map(([code, label]) => (
                <option key={code} value={code}>{label}</option>
              ))}
            </select>
          </div>
          <button
            onClick={handleGenerateIdeas}
            disabled={loadingAi || !nicheQuery.trim()}
            className="h-10 px-4 rounded-lg bg-[#0F766E] hover:bg-[#0D9488] disabled:opacity-45 text-white text-[13px] font-medium inline-flex items-center gap-2 cursor-pointer"
          >
            {loadingAi && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>Générer 3 idées</span>
          </button>

          {aiError && (
            <p className="text-[13px] text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg p-3">
              {aiError}
            </p>
          )}
          {aiResult && (
            <div className="space-y-3">
              <button type="button" onClick={() => void copyResult(aiResult, "all")} className="min-h-10 rounded-lg border border-[#D0D5DD] bg-white px-3 text-sm font-semibold text-[#0F766E]">
                {copiedBlock === "all" ? "Tout copié ✓" : "Copier tout le résultat"}
              </button>
              {aiResult.split(/^\s*---\s*$/m).map((block, index) => block.trim()).filter(Boolean).map((block, index) => (
                <article key={index} className="rounded-lg border border-[#E4E7EC] bg-[#F7F8FA] p-4">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <strong className="text-sm text-[#101828]">Bloc {index + 1}</strong>
                    <button type="button" onClick={() => void copyResult(block, String(index))} className="min-h-10 rounded-lg bg-[#0F766E] px-3 text-sm font-medium text-white">
                      {copiedBlock === String(index) ? "Copié ✓" : "Copier ce bloc"}
                    </button>
                  </div>
                  <div className="whitespace-pre-wrap break-words text-[13.5px] leading-relaxed text-[#101828]">{block}</div>
                </article>
              ))}
              {copyError && <p role="alert" className="text-sm text-[#B91C1C]">{copyError}</p>}
            </div>
          )}
        </section>
      )}

      {/* TAB 3: BREAK-EVEN CALCULATOR */}
      {activeTab === "calculator" && (
        <section className="bg-white border border-[#E4E7EC] rounded-xl p-6 max-w-xl space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-[16px] font-semibold text-[#101828]">Seuil de rentabilité</h2>
            <span className="text-[12px] text-[#667085]">Calcul local · 0 crédit</span>
          </div>
          <div className="grid grid-cols-2 gap-3 text-[13px]">
            <label className="space-y-1">
              <span className="text-[#475467]">Prix de vente (FCFA)</span>
              <input
                type="number"
                value={calcPrice}
                onChange={(e) => setCalcPrice(Number(e.target.value) || 0)}
                className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#475467]">Frais totaux (%)</span>
              <input
                type="number"
                value={calcFeePct}
                min={0}
                max={40}
                onChange={(e) => setCalcFeePct(Number(e.target.value) || 0)}
                className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#475467]">Budget pub (FCFA)</span>
              <input
                type="number"
                value={calcAdBudget}
                onChange={(e) => setCalcAdBudget(Number(e.target.value) || 0)}
                className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#475467]">Objectif bénéfice</span>
              <input
                type="number"
                value={calcTargetProfit}
                onChange={(e) => setCalcTargetProfit(Number(e.target.value) || 0)}
                className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono tabular-nums"
              />
            </label>
          </div>
          <div className="pt-4 border-t border-[#E4E7EC] grid grid-cols-3 gap-3">
            <div>
              <p className="text-[11.5px] text-[#667085]">Net / vente</p>
              <p className="mt-0.5 text-[16px] font-bold font-mono tabular-nums text-[#101828]">
                {formatXof(netUnit)}
              </p>
            </div>
            <div>
              <p className="text-[11.5px] text-[#667085]">Point mort</p>
              <p className="mt-0.5 text-[16px] font-bold font-mono tabular-nums text-[#101828]">
                {breakEvenSales} ventes
              </p>
            </div>
            <div>
              <p className="text-[11.5px] text-[#667085]">Pour l'objectif</p>
              <p className="mt-0.5 text-[16px] font-bold font-mono tabular-nums text-[#0F766E]">
                {targetSales} ventes
              </p>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
