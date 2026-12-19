import { useState } from "react";
import { ChevronDown, Download, RefreshCw, ShieldAlert, Upload } from "lucide-react";
import type { AppData, CountryCode, WalletState } from "../types/app";
import {
  COUNTRY_LABELS,
  downloadTextFile,
  formatDateTime,
  formatShortDate,
  formatXof,
} from "../lib/format";
import {
  runExpirationCheck,
  simulateCancelSubscription,
  simulateLateGrace,
  simulatePackPurchase,
  simulatePlanRenewal,
} from "../lib/api";

interface BillingViewProps {
  data: AppData;
  wallet: WalletState | null;
  onWalletUpdate: (w: WalletState) => void;
  onChangeProfile: (profile: AppData["profile"]) => void;
  onRestoreData: (data: AppData) => void;
  onResetWorkspace: () => void;
}

const TEXT_PACKS = [
  { id: "text_50", label: "50 crédits texte", priceXof: 600, note: "Valable 12 mois" },
  { id: "text_100", label: "100 crédits texte", priceXof: 1000, note: "Valable 12 mois" },
  { id: "text_300", label: "300 crédits texte", priceXof: 2500, note: "Valable 12 mois" },
];

const STATUS_LABELS: Record<WalletState["subscriptionStatus"], string> = {
  active: "Actif",
  grace_period: "Grâce retard 7 j",
  cancelled: "Annulé (gelé 30 j)",
  read_only: "Lecture seule",
  expired: "Expiré",
};

type BillingTab = "plans" | "history" | "account";

export default function BillingView({
  data,
  wallet,
  onWalletUpdate,
  onChangeProfile,
  onRestoreData,
  onResetWorkspace,
}: BillingViewProps) {
  const [activeTab, setActiveTab] = useState<BillingTab>("plans");
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [showSimulator, setShowSimulator] = useState(false);

  const handleRenew = async (planCode: "standard" | "premium") => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await simulatePlanRenewal(planCode);
      onWalletUpdate(res.wallet);
      const cap = planCode === "standard" ? 200 : 500;
      const alloc = planCode === "standard" ? 100 : 250;
      setNotice(
        `Renouvellement ${planCode === "standard" ? "Standard" : "Premium"} : MIN(${res.kept ?? 0} + ${alloc}, ${cap}) = ${res.newBalance ?? res.wallet.text.subscription}` +
          (res.clipped ? ` (surplus écrêté : ${res.clipped})` : ".")
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Erreur de simulation.");
    } finally {
      setBusy(false);
    }
  };

  const handleBuyPack = async (packId: string) => {
    setBusy(true);
    setNotice(null);
    try {
      const updated = await simulatePackPurchase(packId);
      onWalletUpdate(updated);
      setNotice("Lot texte ajouté dans « Achetés » (validité 12 mois, ordre FEFO).");
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Erreur de simulation.");
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const updated = await simulateCancelSubscription();
      onWalletUpdate(updated);
      setNotice("Annulation simulée : crédits inclus gelés dès aujourd'hui et conservés 30 jours.");
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Erreur.");
    } finally {
      setBusy(false);
    }
  };

  const handleLateGrace = async (expiredGrace: boolean) => {
    setBusy(true);
    setNotice(null);
    try {
      const updated = await simulateLateGrace(expiredGrace);
      onWalletUpdate(updated);
      setNotice(
        expiredGrace
          ? "Simulation J+8 : accès passé en lecture seule (exports maintenus)."
          : "Simulation retard : 7 jours de grâce accordés (distinct des 30 jours de conservation)."
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Erreur.");
    } finally {
      setBusy(false);
    }
  };

  const handleExpireCheck = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await runExpirationCheck();
      onWalletUpdate(res.wallet);
      setNotice(
        `Expirations vérifiées : ${res.expiredLots} lot(s), ${res.expiredSubCredits} crédit(s) inclus` +
          (res.movedToReadOnly ? ", passage lecture seule." : ".")
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Erreur.");
    } finally {
      setBusy(false);
    }
  };

  const handleExportJson = () => {
    downloadTextFile(
      `atelier-createur-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(data, null, 2),
      "application/json;charset=utf-8"
    );
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as AppData;
      if (parsed && Array.isArray(parsed.ideas) && Array.isArray(parsed.contacts)) {
        onRestoreData(parsed);
        setNotice("Sauvegarde JSON restaurée.");
      } else {
        setNotice("Fichier JSON non reconnu.");
      }
    } catch {
      setNotice("Lecture du fichier JSON impossible.");
    }
    e.target.value = "";
  };

  const totalCostXof = wallet
    ? wallet.usageLogs.reduce((s, l) => s + l.costXofEst, 0)
    : 0;
  const dailyUserPct = wallet ? Math.min(100, Math.round((wallet.dailyTextUsed / Math.max(1, wallet.dailyTextCap)) * 100)) : 0;
  const dailyGlobalPct = wallet ? Math.min(100, Math.round((wallet.dailyBudgetMicroUsdUsed / Math.max(1, wallet.dailyBudgetMicroUsdCap)) * 100)) : 0;
  const monthlyGlobalPct = wallet ? Math.min(100, Math.round((wallet.monthlyBudgetMicroUsdUsed / Math.max(1, wallet.monthlyBudgetMicroUsdCap)) * 100)) : 0;

  return (
    <div className="space-y-6">
      {/* Unified Summary Strip */}
      <section className="bg-white border border-[#E4E7EC] rounded-xl grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#E4E7EC]">
        <div className="p-5">
          <p className="text-[12px] text-[#667085]">Crédits texte utilisables</p>
          <p className="mt-1 text-[24px] font-bold font-mono tabular-nums text-[#101828]">
            {wallet ? wallet.text.totalUsable : "—"}
          </p>
          <p className="mt-0.5 text-[12px] text-[#667085] tabular-nums">
            {wallet
              ? `${wallet.text.subscription} abo${wallet.subCreditsFrozen ? " (gelés)" : ""} · ${wallet.text.purchased} achetés`
              : "Chargement"}
          </p>
        </div>

        <div className="p-5">
          <p className="text-[12px] text-[#667085]">Portefeuille image IA</p>
          <p className="mt-1 text-[24px] font-bold font-mono tabular-nums text-[#101828]">
            {wallet?.imageAiEnabled ? wallet.image.total : "Désactivé"}
          </p>
          <p className="mt-0.5 text-[12px] text-[#667085]">
            0 inclus · tarifs à définir après test
          </p>
        </div>

        <div className="p-5">
          <p className="text-[12px] text-[#667085]">Abonnement actuel</p>
          <p className="mt-1 text-[20px] font-bold text-[#101828]">
            {wallet ? `${wallet.planName} · ${STATUS_LABELS[wallet.subscriptionStatus]}` : "—"}
          </p>
          {wallet && (
            <p className="mt-0.5 text-[12px] text-[#667085] font-mono tabular-nums">
              Échéance : {formatShortDate(wallet.currentPeriodEnd)}
            </p>
          )}
        </div>
      </section>

      {/* Clean Underline Tabs */}
      <div className="border-b border-[#E4E7EC] flex items-center gap-6 overflow-x-auto no-scrollbar">
        {[
          { id: "plans" as BillingTab, label: "Abonnement & packs" },
          { id: "history" as BillingTab, label: "Lots & historique" },
          { id: "account" as BillingTab, label: "Compte & outils" },
        ].map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`pb-3 text-[13.5px] font-medium whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                active
                  ? "border-[#0F766E] text-[#0F766E]"
                  : "border-transparent text-[#667085] hover:text-[#101828]"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {notice && (
        <div className="bg-[#F0FDFA] border border-[#99F6E4] rounded-lg px-4 py-3 text-[13px] text-[#0F766E]">
          {notice}
        </div>
      )}

      {/* TAB 1: PLANS & PACKS */}
      {activeTab === "plans" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              {
                code: "standard" as const,
                name: "Standard",
                price: 3000,
                monthly: 100,
                cap: 200,
                formula: "MIN(solde + 100, 200)",
                storage: "200 Mo",
              },
              {
                code: "premium" as const,
                name: "Premium",
                price: 5000,
                monthly: 250,
                cap: 500,
                formula: "MIN(solde + 250, 500)",
                storage: "1 Go",
              },
            ].map((plan) => {
              const active = wallet?.planCode === plan.code;
              return (
                <div
                  key={plan.code}
                  className={`bg-white rounded-xl p-6 border ${
                    active ? "border-[#0F766E]" : "border-[#E4E7EC]"
                  } flex flex-col justify-between gap-4`}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <h3 className="text-[17px] font-bold text-[#101828]">{plan.name}</h3>
                      {active && (
                        <span className="text-[12px] font-medium text-[#0F766E]">Actuel</span>
                      )}
                    </div>
                    <p className="mt-1.5 text-[24px] font-bold font-mono tabular-nums text-[#101828]">
                      {formatXof(plan.price)}
                      <span className="text-[13px] font-sans font-normal text-[#667085]"> / mois</span>
                    </p>
                    <ul className="mt-4 space-y-1.5 text-[13px] text-[#475467] tabular-nums">
                      <li>{plan.monthly} crédits texte / mois · plafond {plan.cap} ({plan.formula})</li>
                      <li>0 crédit image inclus · stockage cible {plan.storage}</li>
                    </ul>
                  </div>
                  <button
                    onClick={() => handleRenew(plan.code)}
                    disabled={busy}
                    className="h-10 px-4 rounded-lg bg-[#0F766E] hover:bg-[#0D9488] disabled:opacity-45 text-white text-[13px] font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Simuler renouvellement</span>
                  </button>
                </div>
              );
            })}
          </div>

          <section className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E4E7EC] flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[14px] font-semibold text-[#101828]">
                Packs de crédits texte (séparés, valables 12 mois)
              </h3>
              <span className="text-[12px] text-[#667085]">
                Packs image IA en attente de benchmark réel
              </span>
            </div>
            <div className="divide-y divide-[#E4E7EC]">
              {TEXT_PACKS.map((pack) => (
                <div
                  key={pack.id}
                  className="px-5 py-3.5 flex items-center justify-between gap-4"
                >
                  <div>
                    <p className="text-[14px] font-medium text-[#101828]">{pack.label}</p>
                    <p className="text-[12px] text-[#667085]">{pack.note} · ordre FEFO</p>
                  </div>
                  <div className="flex items-center gap-4 shrink-0">
                    <span className="text-[14px] font-semibold font-mono tabular-nums text-[#101828]">
                      {formatXof(pack.priceXof)}
                    </span>
                    <button
                      onClick={() => handleBuyPack(pack.id)}
                      disabled={busy}
                      className="h-9 px-3.5 rounded-lg bg-[#101828] hover:bg-[#1D2939] disabled:opacity-45 text-white text-[12.5px] font-medium cursor-pointer"
                    >
                      Ajouter
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <p className="text-[12.5px] text-[#667085] leading-relaxed">
            <strong>Règles d'interruption :</strong> en cas de retard de paiement, l'accès bénéficie de <strong>7 jours de grâce</strong> puis passe en lecture seule (exports maintenus). En cas d'annulation volontaire, les crédits inclus sont <strong>gelés dès le jour 0</strong> et conservés <strong>30 jours</strong> pour réactivation.
          </p>
        </div>
      )}

      {/* TAB 2: LOTS, BUDGETS & HISTORY */}
      {activeTab === "history" && wallet && (
        <div className="space-y-6">
          <section className="bg-white border border-[#E4E7EC] rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[14.5px] font-semibold text-[#101828]">Plafonds IA</h3>
              {wallet.monthlyAlertLevel !== "none" && (
                <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[#B45309]">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  {wallet.monthlyAlertLevel === "cap_100"
                    ? "Plafond mensuel atteint"
                    : wallet.monthlyAlertLevel === "warn_80"
                    ? "Alerte mensuelle (≥ 80 %)"
                    : "Suivi mensuel (≥ 50 %)"}
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-[12.5px]">
              {[
                {
                  label: "Quota jour (compte)",
                  value: `${wallet.dailyTextUsed} / ${wallet.dailyTextCap}`,
                  pct: dailyUserPct,
                },
                {
                  label: "Budget jour (global)",
                  value: `${(wallet.dailyBudgetMicroUsdUsed / 1_000_000).toFixed(4)} / ${(wallet.dailyBudgetMicroUsdCap / 1_000_000).toFixed(2)} $`,
                  pct: dailyGlobalPct,
                },
                {
                  label: "Budget mois (global)",
                  value: `${(wallet.monthlyBudgetMicroUsdUsed / 1_000_000).toFixed(4)} / ${(wallet.monthlyBudgetMicroUsdCap / 1_000_000).toFixed(2)} $`,
                  pct: monthlyGlobalPct,
                },
              ].map((bar) => (
                <div key={bar.label} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#475467]">{bar.label}</span>
                    <span className="font-mono tabular-nums text-[#101828]">{bar.value}</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[#EFF1F5] overflow-hidden">
                    <div
                      className={`h-full ${
                        bar.pct >= 100
                          ? "bg-[#B91C1C]"
                          : bar.pct >= 80
                          ? "bg-[#D97706]"
                          : "bg-[#0F766E]"
                      }`}
                      style={{ width: `${bar.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E4E7EC] flex items-center justify-between">
              <h3 className="text-[14.5px] font-semibold text-[#101828]">Lots achetés (FEFO · 12 mois)</h3>
              <span className="text-[12px] text-[#667085]">{wallet.lots.length} lot(s)</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-[12.5px] min-w-[500px]">
                <thead className="bg-[#F7F8FA] text-[#475467] text-left">
                  <tr>
                    <th className="py-2.5 px-5 font-medium">Lot</th>
                    <th className="py-2.5 px-3 font-medium text-right">Solde</th>
                    <th className="py-2.5 px-3 font-medium">Expiration</th>
                    <th className="py-2.5 px-4 font-medium text-right">Statut</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E7EC]">
                  {wallet.lots.map((lot) => (
                    <tr key={lot.id}>
                      <td className="py-2.5 px-5 text-[#101828] font-medium">{lot.label}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {lot.remainingAmount} / {lot.initialAmount}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-[#475467]">
                        {formatShortDate(lot.expiresAt)}
                      </td>
                      <td className="py-2.5 px-4 text-right text-[#475467]">
                        {lot.status === "active" ? "Actif" : lot.status === "exhausted" ? "Épuisé" : "Expiré"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E4E7EC] flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[14.5px] font-semibold text-[#101828]">
                Appels IA ({wallet.usageLogs.length})
              </h3>
              <span className="text-[12px] text-[#667085] font-mono tabular-nums">
                Total est. : {totalCostXof.toFixed(2)} FCFA
              </span>
            </div>
            {wallet.usageLogs.length === 0 ? (
              <p className="p-5 text-[13px] text-[#667085]">Aucun appel IA sur cette session.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-[12.5px] min-w-[540px]">
                  <thead className="bg-[#F7F8FA] text-[#475467] text-left">
                    <tr>
                      <th className="py-2.5 px-5 font-medium">Date</th>
                      <th className="py-2.5 px-3 font-medium">Module</th>
                      <th className="py-2.5 px-3 font-medium text-right">Tokens</th>
                      <th className="py-2.5 px-3 font-medium text-right">Coût</th>
                      <th className="py-2.5 px-4 font-medium text-right">Statut</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E7EC]">
                    {wallet.usageLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="py-2.5 px-5 text-[#667085] whitespace-nowrap">{formatDateTime(log.createdAt)}</td>
                        <td className="py-2.5 px-3 font-medium text-[#101828]">{log.module}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#475467]">{log.inputTokens}/{log.outputTokens}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{log.costXofEst.toFixed(2)} F</td>
                        <td className="py-2.5 px-4 text-right text-[#475467]">{log.status === "succeeded" ? "Facturé" : "Remboursé"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E4E7EC]">
              <h3 className="text-[14.5px] font-semibold text-[#101828]">Journal des crédits</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-[12.5px] min-w-[520px]">
                <thead className="bg-[#F7F8FA] text-[#475467] text-left">
                  <tr>
                    <th className="py-2.5 px-5 font-medium">Date</th>
                    <th className="py-2.5 px-3 font-medium">Poche</th>
                    <th className="py-2.5 px-3 font-medium">Opération</th>
                    <th className="py-2.5 px-4 font-medium text-right">Var.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E7EC]">
                  {wallet.ledger.map((row) => (
                    <tr key={row.id}>
                      <td className="py-2.5 px-5 text-[#667085] whitespace-nowrap">{formatDateTime(row.createdAt)}</td>
                      <td className="py-2.5 px-3 text-[#475467]">{row.bucket === "subscription" ? "Abo" : "Acheté"}</td>
                      <td className="py-2.5 px-3 text-[#475467]">{row.note}</td>
                      <td className={`py-2.5 px-4 text-right font-mono tabular-nums font-medium ${row.delta >= 0 ? "text-[#15803D]" : "text-[#B91C1C]"}`}>
                        {row.delta >= 0 ? "+" : ""}{row.delta}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: ACCOUNT, BACKUP & COLLAPSIBLE TEST SIMULATOR */}
      {activeTab === "account" && (
        <div className="space-y-5">
          <div className="bg-white border border-[#E4E7EC] rounded-xl p-5 space-y-4 text-[13px]">
            <h3 className="text-[15px] font-semibold text-[#101828]">Profil créateur</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="space-y-1">
                <span className="text-[#475467]">Nom affiché</span>
                <input
                  type="text"
                  value={data.profile.displayName}
                  onChange={(e) => onChangeProfile({ ...data.profile, displayName: e.target.value })}
                  className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[#475467]">Pays principal</span>
                <select
                  value={data.profile.country}
                  onChange={(e) => onChangeProfile({ ...data.profile, country: e.target.value as CountryCode })}
                  className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] bg-white"
                >
                  {Object.entries(COUNTRY_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>{label}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[#475467]">Boutique Chariow</span>
                <input
                  type="url"
                  value={data.profile.chariowStoreUrl}
                  onChange={(e) => onChangeProfile({ ...data.profile, chariowStoreUrl: e.target.value })}
                  className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD]"
                />
              </label>
            </div>
          </div>

          <div className="bg-white border border-[#E4E7EC] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-[13px]">
            <div>
              <h3 className="text-[15px] font-semibold text-[#101828]">Sauvegarde locale</h3>
              <p className="text-[#667085] mt-0.5">Exportez ou restaurez toutes vos données en JSON.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={handleExportJson}
                className="h-9 px-3.5 rounded-lg bg-[#0F766E] text-white font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Exporter</span>
              </button>
              <label className="h-9 px-3.5 rounded-lg border border-[#E4E7EC] bg-[#F7F8FA] text-[#101828] font-medium inline-flex items-center gap-1.5 cursor-pointer">
                <Upload className="w-4 h-4" />
                <span>Restaurer</span>
                <input type="file" accept="application/json" className="hidden" onChange={handleImportJson} />
              </label>
              {!confirmReset ? (
                <button
                  onClick={() => setConfirmReset(true)}
                  className="h-9 px-3.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] font-medium cursor-pointer"
                >
                  Réinitialiser
                </button>
              ) : (
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => {
                      onResetWorkspace();
                      setConfirmReset(false);
                      setNotice("Données locales réinitialisées.");
                    }}
                    className="h-9 px-3 rounded-lg bg-[#B91C1C] text-white font-medium cursor-pointer"
                  >
                    Confirmer
                  </button>
                  <button
                    onClick={() => setConfirmReset(false)}
                    className="h-9 px-3 rounded-lg border border-[#E4E7EC] bg-white text-[#344054] font-medium cursor-pointer"
                  >
                    Annuler
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
            <button
              type="button"
              onClick={() => setShowSimulator((v) => !v)}
              className="w-full px-5 py-3.5 flex items-center justify-between text-[14px] font-medium text-[#475467] hover:bg-[#FAFAFB] cursor-pointer"
            >
              <span>Outils de test (aperçu local des délais et expirations)</span>
              <ChevronDown className={`w-4 h-4 transition-transform ${showSimulator ? "rotate-180" : ""}`} />
            </button>
            {showSimulator && (
              <div className="px-5 py-4 border-t border-[#E4E7EC] flex flex-wrap gap-2">
                <button
                  onClick={handleCancel}
                  disabled={busy}
                  className="h-9 px-3 rounded-lg border border-[#E4E7EC] bg-white hover:bg-[#F7F8FA] text-[12.5px] font-medium text-[#101828] disabled:opacity-45 cursor-pointer"
                >
                  Annulation volontaire (gel 30 j)
                </button>
                <button
                  onClick={() => handleLateGrace(false)}
                  disabled={busy}
                  className="h-9 px-3 rounded-lg border border-[#E4E7EC] bg-white hover:bg-[#F7F8FA] text-[12.5px] font-medium text-[#101828] disabled:opacity-45 cursor-pointer"
                >
                  Impayé (grâce 7 j)
                </button>
                <button
                  onClick={() => handleLateGrace(true)}
                  disabled={busy}
                  className="h-9 px-3 rounded-lg border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[12.5px] font-medium text-[#991B1B] disabled:opacity-45 cursor-pointer"
                >
                  J+8 (lecture seule)
                </button>
                <button
                  onClick={handleExpireCheck}
                  disabled={busy}
                  className="h-9 px-3 rounded-lg border border-[#E4E7EC] bg-[#F7F8FA] hover:bg-[#EFF1F5] text-[12.5px] font-medium text-[#344054] disabled:opacity-45 cursor-pointer"
                >
                  Vérifier expirations
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
