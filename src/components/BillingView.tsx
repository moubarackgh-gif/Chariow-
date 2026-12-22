import { useMemo, useState, type ChangeEvent } from "react";
import { Clock3, Coins, Download, Image as ImageIcon, RefreshCw, ShieldCheck, Sparkles, Upload } from "lucide-react";
import type { AppData, CountryCode, QuotaWalletState } from "../types/app";
import {
  COUNTRY_LABELS,
  downloadTextFile,
  formatDateTime,
  formatShortDate,
  formatXof,
} from "../lib/format";
import { fetchWalletState } from "../lib/api";
import { QUOTA_PRICING, quotasForAmount, isQuotaPurchaseAmountValid } from "../lib/quotaPricing";

interface BillingViewProps {
  data: AppData;
  wallet: QuotaWalletState | null;
  onWalletUpdate: (wallet: QuotaWalletState) => void;
  onChangeProfile: (profile: AppData["profile"]) => void;
  onRestoreData: (data: AppData) => void;
  onResetWorkspace: () => void;
}

type BillingTab = "offers" | "history" | "account";

const ACTION_LABELS: Record<string, string> = {
  text_light: "Texte léger",
  text_medium: "Texte intermédiaire",
  text_long: "Réflexion longue",
  image_generate: "Génération d'image",
  image_ocr: "Lecture de texte dans une image",
};

export default function BillingView({
  data,
  wallet,
  onWalletUpdate,
  onChangeProfile,
  onRestoreData,
  onResetWorkspace,
}: BillingViewProps) {
  const [activeTab, setActiveTab] = useState<BillingTab>("offers");
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [amount, setAmount] = useState("500");
  const [confirmReset, setConfirmReset] = useState(false);

  const amountValue = Number(amount);
  const quotaPreview = quotasForAmount(amountValue);
  const amountValid = isQuotaPurchaseAmountValid(amountValue);
  const watermarkActive = Boolean(wallet?.noWatermarkUntil && Date.parse(wallet.noWatermarkUntil) > Date.now());
  const totalModelCost = useMemo(
    () => wallet?.usageLogs.reduce((sum, log) => sum + log.costXofEst, 0) || 0,
    [wallet?.usageLogs]
  );

  const refreshWallet = async () => {
    setBusy(true);
    setNotice(null);
    try {
      onWalletUpdate(await fetchWalletState());
      setNotice("Portefeuille actualisé.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Impossible d'actualiser le portefeuille.");
    } finally {
      setBusy(false);
    }
  };

  const handleExportJson = () => {
    downloadTextFile(
      `chariows-studio-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(data, null, 2),
      "application/json;charset=utf-8"
    );
  };

  const handleImportJson = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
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
    event.target.value = "";
  };

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl border border-[#E4E7EC] bg-white p-5">
          <div className="flex items-center gap-2 text-[#667085] text-[12px]"><Coins className="h-4 w-4" /> Solde de quotas</div>
          <p className="mt-2 text-[28px] font-bold font-mono tabular-nums text-[#101828]">{wallet ? wallet.balance.toLocaleString("fr-FR") : "—"}</p>
          <p className="mt-1 text-[12px] text-[#667085]">1 quota = 1 FCFA à l'achat</p>
        </div>
        <div className="rounded-xl border border-[#E4E7EC] bg-white p-5">
          <div className="flex items-center gap-2 text-[#667085] text-[12px]"><Sparkles className="h-4 w-4" /> IA gratuite restante</div>
          <p className="mt-2 text-[28px] font-bold font-mono tabular-nums text-[#101828]">{wallet ? wallet.freeTextRemaining : "—"} / {QUOTA_PRICING.freeTextRequestsPer24h}</p>
          <p className="mt-1 text-[12px] text-[#667085]">Demandes légères sur 24 heures</p>
        </div>
        <div className="rounded-xl border border-[#E4E7EC] bg-white p-5">
          <div className="flex items-center gap-2 text-[#667085] text-[12px]"><ShieldCheck className="h-4 w-4" /> Filigrane des exports</div>
          <p className="mt-2 text-[18px] font-bold text-[#101828]">{watermarkActive ? "Désactivé" : "À activer"}</p>
          <p className="mt-1 text-[12px] text-[#667085]">
            {watermarkActive ? `Jusqu'au ${formatShortDate(wallet!.noWatermarkUntil!)}` : "Le logo PNG officiel transparent doit être intégré aux exports."}
          </p>
        </div>
      </section>

      <div className="flex items-center justify-between gap-3 border-b border-[#E4E7EC]">
        <div className="flex items-center gap-6 overflow-x-auto no-scrollbar">
          {[
            { id: "offers" as BillingTab, label: "Offres & quotas" },
            { id: "history" as BillingTab, label: "Historique" },
            { id: "account" as BillingTab, label: "Compte & sauvegarde" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`whitespace-nowrap border-b-2 pb-3 text-[13.5px] font-medium transition-colors ${activeTab === tab.id ? "border-[#0F766E] text-[#0F766E]" : "border-transparent text-[#667085] hover:text-[#101828]"}`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <button type="button" onClick={refreshWallet} disabled={busy} className="mb-2 inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-[#D0D5DD] bg-white px-3 text-[12px] font-medium text-[#344054] disabled:opacity-50">
          <RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} /> Actualiser
        </button>
      </div>

      {notice && <div className="rounded-lg border border-[#D0D5DD] bg-[#F8FAFC] px-4 py-3 text-[13px] text-[#344054]">{notice}</div>}

      {activeTab === "offers" && (
        <div className="space-y-5">
          <section className="rounded-xl border border-[#E4E7EC] bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-[17px] font-semibold text-[#101828]">Offre gratuite — Freemium</h2>
                <p className="mt-1 text-[13px] text-[#667085]">Créer et travailler manuellement reste gratuit, sans limite d'abonnement.</p>
              </div>
              <span className="rounded-full bg-[#ECFDF3] px-3 py-1 text-[11px] font-semibold text-[#027A48]">Gratuit à vie</span>
            </div>
            <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-lg bg-[#F8FAFC] p-4">
                <h3 className="text-[13px] font-semibold text-[#101828]">Toujours accessibles</h3>
                <ul className="mt-2 space-y-1.5 text-[12.5px] text-[#475467]">
                  <li>• Création manuelle de publications et de visuels.</li>
                  <li>• Modification, mise en page et structuration des contenus.</li>
                  <li>• Outils manuels du Studio et organisation des projets.</li>
                  <li>• Export des créations avec le filigrane discret du logo officiel.</li>
                </ul>
              </div>
              <div className="rounded-lg bg-[#F8FAFC] p-4">
                <h3 className="text-[13px] font-semibold text-[#101828]">Intelligence artificielle limitée</h3>
                <ul className="mt-2 space-y-1.5 text-[12.5px] text-[#475467]">
                  <li>• Trois demandes de texte léger sur 24 heures.</li>
                  <li>• Pas de réflexion intermédiaire ou longue gratuite.</li>
                  <li>• Pas de génération d'images sans quotas.</li>
                  <li>• Pas de lecture IA d'image sans quotas.</li>
                </ul>
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-[#E4E7EC] bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-[17px] font-semibold text-[#101828]">Quotas IA à la demande</h2>
                <p className="mt-1 text-[13px] text-[#667085]">L'utilisateur choisit librement le montant à acheter, à partir de 500 FCFA.</p>
              </div>
              <span className="rounded-full bg-[#EFF8FF] px-3 py-1 text-[11px] font-semibold text-[#175CD3]">Sans abonnement</span>
            </div>

            <div className="mt-4 grid grid-cols-1 md:grid-cols-[1fr_1fr] gap-4">
              <div>
                <label htmlFor="quota-amount" className="block text-[12px] font-medium text-[#475467]">Montant souhaité (FCFA)</label>
                <input
                  id="quota-amount"
                  type="number"
                  min={QUOTA_PRICING.minimumPurchaseXof}
                  step="1"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  className="mt-1.5 h-11 w-full rounded-lg border border-[#D0D5DD] bg-white px-3 text-[15px] font-semibold text-[#101828] outline-none focus:border-[#0F766E]"
                />
                <p className="mt-1.5 text-[11.5px] text-[#667085]">Minimum : {formatXof(QUOTA_PRICING.minimumPurchaseXof)}. Montant libre, sans pack imposé.</p>
              </div>
              <div className="rounded-lg bg-[#F8FAFC] p-4">
                <p className="text-[12px] text-[#667085]">Tu recevras</p>
                <p className="mt-1 text-[27px] font-bold font-mono tabular-nums text-[#101828]">{quotaPreview.toLocaleString("fr-FR")} quotas</p>
                <p className="mt-1 text-[12px] text-[#667085]">Conversion simple : 1 FCFA payé = 1 quota.</p>
              </div>
            </div>
            <button
              type="button"
              disabled
              className="mt-4 h-10 w-full rounded-lg bg-[#101828] px-4 text-[13px] font-semibold text-white opacity-70 cursor-not-allowed"
              title="Le paiement SasPay sera activé à l'étape suivante."
            >
              Paiement SasPay — prochaine étape
            </button>
            {!amountValid && <p className="mt-2 text-[12px] text-[#B42318]">Entre un montant entier d'au moins 500 FCFA.</p>}

            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-[360px] text-[12.5px]">
                <thead className="text-left text-[#667085]"><tr><th className="py-2 font-medium">Exemple de paiement</th><th className="py-2 text-right font-medium">Quotas crédités</th></tr></thead>
                <tbody className="divide-y divide-[#EAECF0]">
                  {[500, 1000, 2500, 5000].map((value) => (
                    <tr key={value}><td className="py-2.5 text-[#344054]">{formatXof(value)}</td><td className="py-2.5 text-right font-mono font-semibold text-[#101828]">{quotasForAmount(value).toLocaleString("fr-FR")}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 flex items-start gap-2 text-[12px] leading-relaxed text-[#667085]"><Clock3 className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Chaque achat forme un lot indépendant valable 30 jours. Les quotas les plus proches de l'expiration sont utilisés en premier. Aucun renouvellement automatique.</p>
          </section>

          <section className="rounded-xl border border-[#E4E7EC] bg-white p-5 sm:p-6">
            <h2 className="text-[17px] font-semibold text-[#101828]">Coût des opérations IA</h2>
            <p className="mt-1 text-[13px] text-[#667085]">La grille de départ est volontairement simple et sera ajustée à partir des coûts réellement mesurés.</p>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[480px] text-[12.5px]">
                <thead className="bg-[#F8FAFC] text-left text-[#667085]"><tr><th className="px-3 py-2.5 font-medium">Opération</th><th className="px-3 py-2.5 font-medium">Accès</th><th className="px-3 py-2.5 text-right font-medium">Coût</th></tr></thead>
                <tbody className="divide-y divide-[#EAECF0]">
                  {QUOTA_PRICING.operations.map((operation) => (
                    <tr key={operation.id}>
                      <td className="px-3 py-3"><p className="font-medium text-[#101828]">{operation.label}</p><p className="mt-0.5 text-[11px] text-[#667085]">{operation.description}</p></td>
                      <td className="px-3 py-3 text-[#475467]">{operation.id === "text_light" ? "3 gratuites / 24 h, puis payant" : "Avec quotas"}</td>
                      <td className="px-3 py-3 text-right font-mono font-semibold text-[#101828]">{operation.credits} quotas</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-[11.5px] leading-relaxed text-[#667085]">La reconstruction d'une image importée sera ajoutée après validation de son moteur et mesure de son coût réel. Elle ne sera pas facturée avant d'être réellement disponible.</p>
          </section>

          <section className="rounded-xl border border-[#E4E7EC] bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <ImageIcon className="mt-0.5 h-5 w-5 text-[#475467]" />
                <div>
                  <h2 className="text-[17px] font-semibold text-[#101828]">Option sans filigrane</h2>
                  <p className="mt-1 text-[13px] text-[#667085]">Retirer le filigrane de toutes les exportations pendant 30 jours.</p>
                </div>
              </div>
              <p className="text-[21px] font-bold font-mono text-[#101828]">{formatXof(QUOTA_PRICING.noWatermarkPriceXof)} <span className="text-[12px] font-normal text-[#667085]">/ 30 jours</span></p>
            </div>
            <p className="mt-3 text-[12px] leading-relaxed text-[#667085]">Cette option est indépendante des quotas IA. Acheter des quotas ne retire pas le filigrane. Le logo officiel fourni est conservé sans recoloration ni retouche du fichier source ; les images importées originales restent intactes.</p>
            <button type="button" disabled className="mt-4 h-10 w-full rounded-lg border border-[#D0D5DD] bg-[#F8FAFC] px-4 text-[13px] font-semibold text-[#667085] cursor-not-allowed">
              Activer sans filigrane — paiement SasPay à venir
            </button>
          </section>
        </div>
      )}

      {activeTab === "history" && (
        <div className="space-y-5">
          <section className="rounded-xl border border-[#E4E7EC] bg-white p-5">
            <div className="flex items-center justify-between gap-3">
              <div><h2 className="text-[15px] font-semibold text-[#101828]">Lots de quotas</h2><p className="mt-1 text-[12px] text-[#667085]">Chaque achat conserve sa propre échéance.</p></div>
              <span className="text-[12px] font-medium text-[#667085]">{wallet?.lots.length || 0} lot(s)</span>
            </div>
            {!wallet?.lots.length ? <p className="mt-4 text-[13px] text-[#667085]">Aucun achat de quotas pour le moment.</p> : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[460px] text-[12.5px]">
                  <thead className="bg-[#F8FAFC] text-left text-[#667085]"><tr><th className="px-3 py-2.5 font-medium">Achat</th><th className="px-3 py-2.5 text-right font-medium">Solde</th><th className="px-3 py-2.5 font-medium">Expiration</th><th className="px-3 py-2.5 text-right font-medium">État</th></tr></thead>
                  <tbody className="divide-y divide-[#EAECF0]">
                    {wallet.lots.map((lot) => (
                      <tr key={lot.id}>
                        <td className="px-3 py-3"><p className="font-medium text-[#101828]">{formatXof(lot.purchaseAmountXof)}</p><p className="text-[11px] text-[#667085]">{lot.creditsTotal.toLocaleString("fr-FR")} quotas</p></td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums text-[#101828]">{lot.remainingCredits.toLocaleString("fr-FR")}</td>
                        <td className="px-3 py-3 text-[#475467]">{formatShortDate(lot.expiresAt)}</td>
                        <td className="px-3 py-3 text-right text-[#475467]">{lot.status === "active" ? "Actif" : lot.status === "exhausted" ? "Épuisé" : "Expiré"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="rounded-xl border border-[#E4E7EC] bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-[15px] font-semibold text-[#101828]">Historique des opérations IA</h2><p className="mt-1 text-[12px] text-[#667085]">Coût technique estimé, calculé à partir de la consommation du modèle.</p></div><span className="text-[12px] font-mono text-[#667085]">Dernières opérations : {totalModelCost.toFixed(2)} FCFA</span></div>
            {!wallet?.usageLogs.length ? <p className="mt-4 text-[13px] text-[#667085]">Aucune opération IA enregistrée.</p> : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[540px] text-[12px]">
                  <thead className="bg-[#F8FAFC] text-left text-[#667085]"><tr><th className="px-3 py-2.5 font-medium">Date</th><th className="px-3 py-2.5 font-medium">Opération</th><th className="px-3 py-2.5 text-right font-medium">Quotas</th><th className="px-3 py-2.5 text-right font-medium">Coût modèle</th><th className="px-3 py-2.5 text-right font-medium">État</th></tr></thead>
                  <tbody className="divide-y divide-[#EAECF0]">
                    {wallet.usageLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="px-3 py-3 whitespace-nowrap text-[#667085]">{formatDateTime(log.createdAt)}</td>
                        <td className="px-3 py-3 text-[#344054]">{ACTION_LABELS[log.action] || log.action}</td>
                        <td className="px-3 py-3 text-right font-mono">{log.creditsCharged}</td>
                        <td className="px-3 py-3 text-right font-mono">{log.costXofEst.toFixed(3)} F</td>
                        <td className="px-3 py-3 text-right text-[#475467]">{log.status === "succeeded" ? "Réussi" : log.status === "refunded" ? "Remboursé" : "En cours"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="rounded-xl border border-[#E4E7EC] bg-white p-5">
            <h2 className="text-[15px] font-semibold text-[#101828]">Journal des mouvements</h2>
            {!wallet?.ledger.length ? <p className="mt-3 text-[13px] text-[#667085]">Aucun mouvement enregistré.</p> : (
              <div className="mt-3 space-y-2">
                {wallet.ledger.map((entry) => (
                  <div key={entry.id} className="flex items-start justify-between gap-3 border-b border-[#F2F4F7] py-2 last:border-0">
                    <div className="min-w-0"><p className="text-[12.5px] text-[#344054]">{entry.note || entry.action || entry.movementType}</p><p className="mt-0.5 text-[11px] text-[#98A2B3]">{formatDateTime(entry.createdAt)}</p></div>
                    <span className={`shrink-0 font-mono text-[12.5px] font-semibold ${entry.delta >= 0 ? "text-[#027A48]" : "text-[#B42318]"}`}>{entry.delta > 0 ? "+" : ""}{entry.delta}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {activeTab === "account" && (
        <div className="space-y-5">
          <section className="rounded-xl border border-[#E4E7EC] bg-white p-5 text-[13px]">
            <h2 className="text-[15px] font-semibold text-[#101828]">Profil créateur</h2>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="space-y-1"><span className="text-[#475467]">Nom affiché</span><input type="text" value={data.profile.displayName} onChange={(event) => onChangeProfile({ ...data.profile, displayName: event.target.value })} className="h-10 w-full rounded-lg border border-[#D0D5DD] px-3" /></label>
              <label className="space-y-1"><span className="text-[#475467]">Pays principal</span><select value={data.profile.country} onChange={(event) => onChangeProfile({ ...data.profile, country: event.target.value as CountryCode })} className="h-10 w-full rounded-lg border border-[#D0D5DD] bg-white px-3">{Object.entries(COUNTRY_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
              <label className="space-y-1"><span className="text-[#475467]">Boutique Chariow</span><input type="url" value={data.profile.chariowStoreUrl} onChange={(event) => onChangeProfile({ ...data.profile, chariowStoreUrl: event.target.value })} className="h-10 w-full rounded-lg border border-[#D0D5DD] px-3" /></label>
            </div>
          </section>

          <section className="flex flex-col gap-4 rounded-xl border border-[#E4E7EC] bg-white p-5 text-[13px] sm:flex-row sm:items-center sm:justify-between">
            <div><h2 className="text-[15px] font-semibold text-[#101828]">Sauvegarde locale</h2><p className="mt-1 text-[#667085]">Exporter ou restaurer les données de cet espace au format JSON.</p></div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={handleExportJson} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0F766E] px-3.5 font-medium text-white"><Download className="h-4 w-4" /> Exporter</button>
              <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[#E4E7EC] bg-[#F7F8FA] px-3.5 font-medium text-[#101828]"><Upload className="h-4 w-4" /> Restaurer<input type="file" accept="application/json" className="hidden" onChange={handleImportJson} /></label>
              {!confirmReset ? <button type="button" onClick={() => setConfirmReset(true)} className="h-9 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3.5 font-medium text-[#B91C1C]">Réinitialiser</button> : <div className="flex items-center gap-1.5"><button type="button" onClick={() => { onResetWorkspace(); setConfirmReset(false); setNotice("Données locales réinitialisées."); }} className="h-9 rounded-lg bg-[#B91C1C] px-3 text-white">Confirmer</button><button type="button" onClick={() => setConfirmReset(false)} className="h-9 rounded-lg border border-[#E4E7EC] px-3 text-[#344054]">Annuler</button></div>}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
