import { useState } from "react";
import { Download, Loader2, Plus, Trash2, Upload } from "lucide-react";
import type { FinanceEntry, WalletState } from "../types/app";
import { downloadTextFile, formatShortDate, formatXof, makeId, parseCsv, toCsv } from "../lib/format";
import { generateAiText } from "../lib/api";

interface ProfitBoardViewProps {
  entries: FinanceEntry[];
  onChangeEntries: (entries: FinanceEntry[]) => void;
  onWalletUpdate: (w: WalletState | null) => void;
}

export default function ProfitBoardView({
  entries,
  onChangeEntries,
  onWalletUpdate,
}: ProfitBoardViewProps) {
  const [entryType, setEntryType] = useState<"income" | "expense">("income");
  const [category, setCategory] = useState("Ventes Chariow");
  const [label, setLabel] = useState("");
  const [amountXof, setAmountXof] = useState(0);
  const [feesXof, setFeesXof] = useState(0);
  const [entryDate, setEntryDate] = useState(new Date().toISOString().slice(0, 10));

  const [aiSummary, setAiSummary] = useState<string | null>(null);
  const [loadingAi, setLoadingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [csvNotice, setCsvNotice] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);

  // Calculs 100 % déterministes en code (0 crédit IA)
  const grossIncome = entries
    .filter((e) => e.entryType === "income")
    .reduce((sum, e) => sum + e.amountXof, 0);
  const totalFees = entries.reduce((sum, e) => sum + e.feesXof, 0);
  const totalExpenses = entries
    .filter((e) => e.entryType === "expense")
    .reduce((sum, e) => sum + e.amountXof, 0);
  const adSpend = entries
    .filter((e) => e.entryType === "expense" && e.category.toLowerCase().includes("pub"))
    .reduce((sum, e) => sum + e.amountXof, 0);
  const netProfit = grossIncome - totalFees - totalExpenses;
  const marginPct = grossIncome > 0 ? Math.round((netProfit / grossIncome) * 100) : 0;
  const adRoi = adSpend > 0 ? ((grossIncome - adSpend) / adSpend).toFixed(1) : "—";

  const chartMax = Math.max(1, grossIncome, totalExpenses + totalFees, Math.abs(netProfit));

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim() || amountXof <= 0) return;
    onChangeEntries([
      {
        id: makeId("fin"),
        entryType,
        category,
        label: label.trim(),
        amountXof: Math.round(amountXof),
        feesXof: Math.round(feesXof || 0),
        entryDate,
      },
      ...entries,
    ]);
    setLabel("");
    setAmountXof(0);
    setFeesXof(0);
    setShowAddForm(false);
  };

  const handleExportCsv = () => {
    const csv = toCsv(
      ["Date", "Type", "Catégorie", "Libellé", "Montant FCFA", "Frais FCFA"],
      entries.map((e) => [
        e.entryDate,
        e.entryType === "income" ? "Revenu" : "Dépense",
        e.category,
        e.label,
        e.amountXof,
        e.feesXof,
      ])
    );
    downloadTextFile("profitboard-finances.csv", csv, "text/csv;charset=utf-8");
  };

  const handleImportCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const rows = parseCsv(await file.text());
      if (rows.length < 2) {
        setCsvNotice("Fichier CSV vide ou invalide.");
        return;
      }
      const headers = rows[0].map((h) => h.toLowerCase());
      const idxDate = headers.findIndex((h) => h.includes("date"));
      const idxType = headers.findIndex((h) => h.includes("type"));
      const idxCat = headers.findIndex((h) => h.includes("cat"));
      const idxLabel = headers.findIndex((h) => h.includes("libell") || h.includes("label") || h.includes("prod"));
      const idxAmt = headers.findIndex((h) => h.includes("montant") || h.includes("amount") || h.includes("prix"));
      const idxFees = headers.findIndex((h) => h.includes("frais") || h.includes("fee"));

      const imported: FinanceEntry[] = rows
        .slice(1)
        .map((r) => {
          const rawAmt = Number(String(idxAmt >= 0 ? r[idxAmt] : "0").replace(/[^\d.-]/g, "")) || 0;
          const rawFees = Number(String(idxFees >= 0 ? r[idxFees] : "0").replace(/[^\d.-]/g, "")) || 0;
          const rawType = String(idxType >= 0 ? r[idxType] : "revenu").toLowerCase();
          return {
            id: makeId("fin"),
            entryType: (rawType.includes("dép") || rawType.includes("dep") || rawType.includes("exp"))
              ? ("expense" as const)
              : ("income" as const),
            category: (idxCat >= 0 && r[idxCat]) || "Import CSV",
            label: (idxLabel >= 0 && r[idxLabel]) || "Écriture importée",
            amountXof: Math.max(0, Math.round(rawAmt)),
            feesXof: Math.max(0, Math.round(rawFees)),
            entryDate: (idxDate >= 0 && r[idxDate]) || new Date().toISOString().slice(0, 10),
          };
        })
        .filter((x) => x.amountXof > 0);

      if (imported.length === 0) {
        setCsvNotice("Aucune ligne exploitable trouvée (vérifiez la colonne Montant).");
      } else {
        onChangeEntries([...imported, ...entries]);
        setCsvNotice(`${imported.length} écriture(s) importée(s) avec succès.`);
      }
    } catch {
      setCsvNotice("Lecture du fichier CSV impossible.");
    }
    e.target.value = "";
  };

  const handleAiNarrative = async () => {
    setLoadingAi(true);
    setAiError(null);
    try {
      const res = await generateAiText({
        module: "profit_board",
        action: "synthese_financiere",
        weight: "light",
        // Uniquement des agrégats déjà calculés en code : jamais de calcul confié à l'IA
        prompt: `À partir de ces chiffres déjà calculés (ne recalcule rien), donne 3 recommandations concrètes et courtes pour améliorer la rentabilité d'un créateur Chariow :\n- CA brut : ${formatXof(grossIncome)}\n- Frais encaissement : ${formatXof(totalFees)}\n- Dépenses totales : ${formatXof(totalExpenses)} (dont pub : ${formatXof(adSpend)})\n- Bénéfice net : ${formatXof(netProfit)}\n- Marge nette : ${marginPct} %`,
      });
      onWalletUpdate(res.wallet);
      setAiSummary(res.text);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "Échec de l'analyse.");
      const maybeWallet = (err as { wallet?: WalletState }).wallet;
      if (maybeWallet) onWalletUpdate(maybeWallet);
    } finally {
      setLoadingAi(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Unified KPI Strip */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-[#E4E7EC] overflow-hidden">
        <div className="p-5">
          <p className="text-[12px] text-[#667085]">Chiffre d'affaires brut</p>
          <p className="mt-1 text-[20px] font-bold font-mono tabular-nums text-[#101828]">
            {formatXof(grossIncome)}
          </p>
        </div>
        <div className="p-5">
          <p className="text-[12px] text-[#667085]">Frais & dépenses</p>
          <p className="mt-1 text-[20px] font-bold font-mono tabular-nums text-[#B91C1C]">
            {formatXof(totalExpenses + totalFees)}
          </p>
        </div>
        <div className="p-5">
          <p className="text-[12px] text-[#667085]">Bénéfice net</p>
          <p className={`mt-1 text-[20px] font-bold font-mono tabular-nums ${netProfit >= 0 ? "text-[#15803D]" : "text-[#B91C1C]"}`}>
            {formatXof(netProfit)}
          </p>
        </div>
        <div className="p-5">
          <p className="text-[12px] text-[#667085]">Marge nette · ROI pub</p>
          <p className="mt-1 text-[20px] font-bold font-mono tabular-nums text-[#101828]">
            {marginPct} % · {adRoi === "—" ? "—" : `×${adRoi}`}
          </p>
        </div>
      </div>

      {/* Inline SVG Comparison Bar Chart + AI narrative option */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-7 bg-white border border-[#E4E7EC] rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-[16px] font-semibold text-[#101828]">Synthèse financière</h2>
            <span className="text-[12px] text-[#667085]">Calcul déterministe · 0 crédit</span>
          </div>
          <svg viewBox="0 0 420 150" className="w-full h-auto" role="img" aria-label="Comparaison revenus, charges et bénéfice net">
            {[
              { label: "CA brut", value: grossIncome, color: "#0F766E", y: 20 },
              { label: "Charges + frais", value: totalExpenses + totalFees, color: "#D97706", y: 65 },
              { label: "Bénéfice net", value: Math.max(0, netProfit), color: "#15803D", y: 110 },
            ].map((bar) => {
              const barW = Math.max(6, Math.round((bar.value / chartMax) * 230));
              return (
                <g key={bar.label}>
                  <text x="0" y={bar.y + 16} fontSize="12" fill="#475467" fontFamily="DM Sans, sans-serif">
                    {bar.label}
                  </text>
                  <rect x="108" y={bar.y} width={barW} height="24" rx="5" fill={bar.color} />
                  <text x={118 + barW} y={bar.y + 16} fontSize="11.5" fill="#101828" fontFamily="JetBrains Mono, monospace">
                    {bar.value.toLocaleString("fr-FR")} F
                  </text>
                </g>
              );
            })}
          </svg>
        </section>

        <section className="lg:col-span-5 bg-white border border-[#E4E7EC] rounded-xl p-6 flex flex-col justify-between gap-4">
          <div>
            <h3 className="text-[15px] font-semibold text-[#101828]">Lecture stratégique IA</h3>
            <p className="mt-1 text-[13px] text-[#475467]">
              Seuls les totaux calculés ci-contre sont envoyés pour obtenir 3 conseils pratiques.
            </p>
            {aiError && <p className="mt-3 text-[12.5px] text-[#B91C1C]">{aiError}</p>}
            {aiSummary && (
              <p className="mt-3 text-[13px] text-[#101828] whitespace-pre-wrap bg-[#F7F8FA] p-3 rounded-lg border border-[#E4E7EC]">
                {aiSummary}
              </p>
            )}
          </div>
          <button
            onClick={handleAiNarrative}
            disabled={loadingAi}
            className="self-start h-9 px-4 rounded-lg bg-[#0F766E] hover:bg-[#0D9488] disabled:opacity-45 text-white text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            {loadingAi && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>Analyser mes chiffres (1 crédit)</span>
          </button>
        </section>
      </div>

      {/* Compact Action Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setShowAddForm((v) => !v)}
          className="h-9 px-3.5 rounded-lg bg-[#0F766E] hover:bg-[#0D9488] text-white text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{showAddForm ? "Fermer le formulaire" : "Ajouter une écriture"}</span>
        </button>
      </div>

      {showAddForm && (
        <form
          onSubmit={handleAdd}
          className="bg-white border border-[#E4E7EC] rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-end text-[13px]"
        >
          <label className="lg:col-span-2 space-y-1">
            <span className="text-[#475467]">Type</span>
            <select
              value={entryType}
              onChange={(e) => {
                const next = e.target.value as "income" | "expense";
                setEntryType(next);
                setCategory(next === "income" ? "Ventes Chariow" : "Publicité");
              }}
              className="w-full h-10 px-2.5 rounded-lg border border-[#D0D5DD] bg-white"
            >
              <option value="income">Revenu</option>
              <option value="expense">Dépense</option>
            </select>
          </label>
          <label className="lg:col-span-2 space-y-1">
            <span className="text-[#475467]">Catégorie</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full h-10 px-2.5 rounded-lg border border-[#D0D5DD] bg-white"
            >
              {entryType === "income" ? (
                <>
                  <option value="Ventes Chariow">Ventes Chariow</option>
                  <option value="Accompagnement">Accompagnement</option>
                  <option value="Autre revenu">Autre revenu</option>
                </>
              ) : (
                <>
                  <option value="Publicité">Publicité</option>
                  <option value="Outils & Internet">Outils & Internet</option>
                  <option value="Sous-traitance">Sous-traitance</option>
                  <option value="Autre dépense">Autre dépense</option>
                </>
              )}
            </select>
          </label>
          <label className="lg:col-span-3 space-y-1">
            <span className="text-[#475467]">Libellé</span>
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Ex. : Ventes ebook semaine 2"
              className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD]"
            />
          </label>
          <label className="lg:col-span-2 space-y-1">
            <span className="text-[#475467]">Montant (FCFA)</span>
            <input
              type="number"
              value={amountXof || ""}
              onChange={(e) => setAmountXof(Number(e.target.value) || 0)}
              className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono tabular-nums"
            />
          </label>
          <label className="lg:col-span-1 space-y-1">
            <span className="text-[#475467]">Frais</span>
            <input
              type="number"
              value={feesXof || ""}
              onChange={(e) => setFeesXof(Number(e.target.value) || 0)}
              className="w-full h-10 px-2 rounded-lg border border-[#D0D5DD] font-mono tabular-nums"
            />
          </label>
          <button
            type="submit"
            disabled={!label.trim() || amountXof <= 0}
            className="lg:col-span-2 h-10 px-3 rounded-lg bg-[#101828] hover:bg-[#1D2939] disabled:opacity-45 text-white font-medium cursor-pointer"
          >
            Enregistrer
          </button>
        </form>
      )}

      {/* Ledger Table */}
      <section className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E4E7EC] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-[15px] font-semibold text-[#101828]">
              Journal ({entries.length} écritures)
            </h3>
            {csvNotice && <p className="text-[12px] text-[#0F766E] mt-0.5">{csvNotice}</p>}
          </div>
          <div className="flex items-center gap-3">
            <label className="text-[12.5px] font-medium text-[#344054] inline-flex items-center gap-1.5 cursor-pointer hover:text-[#101828]">
              <Upload className="w-3.5 h-3.5" />
              <span>Importer CSV</span>
              <input type="file" accept=".csv,text/csv" className="hidden" onChange={handleImportCsv} />
            </label>
            <button
              onClick={handleExportCsv}
              className="text-[12.5px] font-medium text-[#0F766E] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Exporter CSV</span>
            </button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-[13px] min-w-[600px]">
            <thead className="bg-[#F7F8FA] text-[#475467] text-left">
              <tr>
                <th className="py-2.5 px-5 font-medium">Date</th>
                <th className="py-2.5 px-3 font-medium">Libellé</th>
                <th className="py-2.5 px-3 font-medium">Catégorie</th>
                <th className="py-2.5 px-3 font-medium text-right">Montant</th>
                <th className="py-2.5 px-3 font-medium text-right">Frais</th>
                <th className="py-2.5 px-4 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E7EC]">
              {entries.map((entry) => (
                <tr key={entry.id} className="hover:bg-[#FAFAFB]">
                  <td className="py-3 px-5 text-[#667085] whitespace-nowrap">
                    {formatShortDate(entry.entryDate)}
                  </td>
                  <td className="py-3 px-3 font-medium text-[#101828]">{entry.label}</td>
                  <td className="py-3 px-3 text-[#475467]">{entry.category}</td>
                  <td
                    className={`py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap ${
                      entry.entryType === "income" ? "text-[#15803D]" : "text-[#B91C1C]"
                    }`}
                  >
                    {entry.entryType === "income" ? "+" : "-"}
                    {formatXof(entry.amountXof)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-[#667085] whitespace-nowrap">
                    {formatXof(entry.feesXof)}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      onClick={() => onChangeEntries(entries.filter((e) => e.id !== entry.id))}
                      aria-label="Supprimer l'écriture"
                      className="p-1 text-[#98A2B3] hover:text-[#B91C1C] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
