import { useState } from "react";
import { Download, Loader2, MessageCircle, Plus, Search, Trash2, Upload } from "lucide-react";
import type { Contact, CountryCode, FinanceEntry, WalletState } from "../types/app";
import {
  COUNTRY_LABELS,
  buildWhatsAppLink,
  downloadTextFile,
  formatXof,
  makeId,
  parseCsv,
  toCsv,
} from "../lib/format";
import { generateAiText } from "../lib/api";

interface ClientLoopViewProps {
  contacts: Contact[];
  onChangeContacts: (contacts: Contact[]) => void;
  onAddFinanceEntry: (entry: FinanceEntry) => void;
  onWalletUpdate: (w: WalletState | null) => void;
}

export default function ClientLoopView({
  contacts,
  onChangeContacts,
  onAddFinanceEntry,
  onWalletUpdate,
}: ClientLoopViewProps) {
  const [search, setSearch] = useState("");
  const [segment, setSegment] = useState<"all" | "vip" | "repeat" | "followup">("all");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [country, setCountry] = useState<CountryCode>("BJ");
  const [firstProduct, setFirstProduct] = useState("");
  const [firstAmount, setFirstAmount] = useState(0);
  const [syncProfit, setSyncProfit] = useState(true);

  const [aiDraft, setAiDraft] = useState<string | null>(null);
  const [aiTargetId, setAiTargetId] = useState<string | null>(null);
  const [loadingAi, setLoadingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [csvNotice, setCsvNotice] = useState<string | null>(null);
  const [orderTargetId, setOrderTargetId] = useState<string | null>(null);
  const [newOrderProduct, setNewOrderProduct] = useState("");
  const [newOrderAmount, setNewOrderAmount] = useState(0);
  const [newOrderFees, setNewOrderFees] = useState(0);
  const [newOrderSync, setNewOrderSync] = useState(true);
  const [showAddForm, setShowAddForm] = useState(false);

  const filtered = contacts.filter((c) => {
    const q = search.toLowerCase().trim();
    const matchesSearch =
      !q ||
      c.fullName.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q) ||
      c.whatsappPhone.includes(q);
    if (!matchesSearch) return false;
    if (segment === "vip") return c.tags.includes("VIP");
    if (segment === "repeat") return c.orders.length >= 2;
    if (segment === "followup") return c.tags.includes("À relancer");
    return true;
  });

  const handleAddContact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const orderId = makeId("ord");
    const orders =
      firstProduct.trim() && firstAmount > 0
        ? [
            {
              id: orderId,
              productName: firstProduct.trim(),
              amountXof: Math.round(firstAmount),
              feesXof: Math.round(firstAmount * 0.05),
              source: "manual" as const,
              purchasedAt: new Date().toISOString().slice(0, 10),
            },
          ]
        : [];
    const contact: Contact = {
      id: makeId("ct"),
      fullName: name.trim(),
      whatsappPhone: phone.trim(),
      email: email.trim(),
      country,
      tags: orders.length >= 2 ? ["VIP"] : ["À relancer"],
      notes: "",
      orders,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    onChangeContacts([contact, ...contacts]);
    if (orders.length > 0 && syncProfit) {
      onAddFinanceEntry({
        id: makeId("fin"),
        entryType: "income",
        category: "Ventes Chariow",
        label: `${firstProduct.trim()} (${name.trim()})`,
        amountXof: orders[0].amountXof,
        feesXof: orders[0].feesXof,
        entryDate: orders[0].purchasedAt,
        linkedOrderId: orderId,
      });
    }
    setName("");
    setPhone("");
    setEmail("");
    setFirstProduct("");
    setFirstAmount(0);
    setShowAddForm(false);
  };

  const handleAddOrderToContact = (e: React.FormEvent, contact: Contact) => {
    e.preventDefault();
    if (!newOrderProduct.trim() || newOrderAmount <= 0) return;
    const orderId = makeId("ord");
    const purchasedAt = new Date().toISOString().slice(0, 10);
    const amountXof = Math.round(newOrderAmount);
    const feesXof = Math.round(newOrderFees || 0);
    const nextOrders = [
      {
        id: orderId,
        productName: newOrderProduct.trim(),
        amountXof,
        feesXof,
        source: "manual" as const,
        purchasedAt,
      },
      ...contact.orders,
    ];
    const nextTags =
      nextOrders.length >= 2 && !contact.tags.includes("VIP")
        ? [...contact.tags.filter((t) => t !== "À relancer"), "VIP"]
        : contact.tags;
    onChangeContacts(
      contacts.map((c) =>
        c.id === contact.id ? { ...c, orders: nextOrders, tags: nextTags } : c
      )
    );
    if (newOrderSync) {
      onAddFinanceEntry({
        id: makeId("fin"),
        entryType: "income",
        category: "Ventes Chariow",
        label: `${newOrderProduct.trim()} (${contact.fullName})`,
        amountXof,
        feesXof,
        entryDate: purchasedAt,
        linkedOrderId: orderId,
      });
    }
    setOrderTargetId(null);
    setNewOrderProduct("");
    setNewOrderAmount(0);
    setNewOrderFees(0);
  };

  const handleImportCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const rows = parseCsv(text);
    if (rows.length < 2) {
      setCsvNotice("Fichier CSV vide ou invalide.");
      return;
    }
    const headers = rows[0].map((h) => h.toLowerCase());
    const idxName = headers.findIndex((h) => h.includes("nom") || h.includes("name"));
    const idxPhone = headers.findIndex((h) => h.includes("tel") || h.includes("phone") || h.includes("whatsapp"));
    const idxEmail = headers.findIndex((h) => h.includes("mail"));
    const imported: Contact[] = rows.slice(1).map((r) => ({
      id: makeId("ct"),
      fullName: (idxName >= 0 ? r[idxName] : r[0]) || "Client importé",
      whatsappPhone: idxPhone >= 0 ? r[idxPhone] || "" : "",
      email: idxEmail >= 0 ? r[idxEmail] || "" : "",
      country: "BJ",
      tags: ["À relancer"],
      notes: "Import CSV",
      orders: [],
      createdAt: new Date().toISOString().slice(0, 10),
    }));
    onChangeContacts([...imported, ...contacts]);
    setCsvNotice(`${imported.length} contact(s) importé(s).`);
    setTimeout(() => setCsvNotice(null), 3000);
    e.target.value = "";
  };

  const handleExportCsv = () => {
    const csv = toCsv(
      ["Nom", "WhatsApp", "Email", "Pays", "Nb achats", "Total FCFA", "Tags"],
      contacts.map((c) => [
        c.fullName,
        c.whatsappPhone,
        c.email,
        COUNTRY_LABELS[c.country],
        c.orders.length,
        c.orders.reduce((s, o) => s + o.amountXof, 0),
        c.tags.join("|"),
      ])
    );
    downloadTextFile("clients-clientloop.csv", csv, "text/csv;charset=utf-8");
  };

  const handleAiFollowup = async (contact: Contact) => {
    setLoadingAi(true);
    setAiError(null);
    setAiTargetId(contact.id);
    try {
      // Anonymisation stricte : aucun téléphone ni email transmis au modèle IA
      const purchased = contact.orders.map((o) => o.productName).join(", ") || "aucun produit encore";
      const res = await generateAiText({
        module: "client_loop",
        action: "message_relance",
        weight: "light",
        prompt: `Rédige un court message WhatsApp chaleureux et poli (max 60 mots) pour relancer un client en ${COUNTRY_LABELS[contact.country]}. Utilise [PRENOM] à la place de son nom. Produits déjà achetés : ${purchased}. Objectif : proposer de l'aide ou annoncer une nouvelle offre utile sans être insistant.`,
      });
      onWalletUpdate(res.wallet);
      setAiDraft(res.text.replace(/\[PRENOM\]/g, contact.fullName.split(" ")[0]));
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "Échec de génération.");
      const maybeWallet = (err as { wallet?: WalletState }).wallet;
      if (maybeWallet) onWalletUpdate(maybeWallet);
    } finally {
      setLoadingAi(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Compact Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="h-9 px-3.5 rounded-lg bg-[#0F766E] hover:bg-[#0D9488] text-white text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{showAddForm ? "Fermer" : "Nouveau client"}</span>
          </button>
          <label className="h-9 px-3 rounded-lg border border-[#E4E7EC] bg-white text-[12.5px] font-medium text-[#344054] inline-flex items-center gap-1.5 cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            <span>Importer CSV</span>
            <input type="file" accept=".csv,text/csv" className="hidden" onChange={handleImportCsv} />
          </label>
          <button
            type="button"
            onClick={handleExportCsv}
            className="h-9 px-3 rounded-lg border border-[#E4E7EC] bg-white text-[12.5px] font-medium text-[#344054] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Exporter</span>
          </button>
        </div>
        {csvNotice && <p className="text-[12.5px] text-[#0F766E]">{csvNotice}</p>}
      </div>

      {/* Collapsible Add Contact Form */}
      {showAddForm && (
        <form
          onSubmit={handleAddContact}
          className="bg-white border border-[#E4E7EC] rounded-xl p-5 space-y-3 text-[13px]"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nom complet"
              className="h-10 px-3 rounded-lg border border-[#D0D5DD]"
            />
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="WhatsApp (ex. 22997001122)"
              className="h-10 px-3 rounded-lg border border-[#D0D5DD]"
            />
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="E-mail (optionnel)"
              className="h-10 px-3 rounded-lg border border-[#D0D5DD]"
            />
            <select
              value={country}
              onChange={(e) => setCountry(e.target.value as CountryCode)}
              className="h-10 px-3 rounded-lg border border-[#D0D5DD] bg-white"
            >
              {Object.entries(COUNTRY_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={firstProduct}
              onChange={(e) => setFirstProduct(e.target.value)}
              placeholder="Produit (optionnel)"
              className="h-10 px-3 rounded-lg border border-[#D0D5DD]"
            />
            <input
              type="number"
              value={firstAmount || ""}
              onChange={(e) => setFirstAmount(Number(e.target.value) || 0)}
              placeholder="Montant FCFA"
              className="h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono tabular-nums"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-[12.5px] text-[#475467]">
              <input
                type="checkbox"
                checked={syncProfit}
                onChange={(e) => setSyncProfit(e.target.checked)}
                className="accent-[#0F766E]"
              />
              <span>Enregistrer automatiquement la vente dans ProfitBoard</span>
            </label>
            <button
              type="submit"
              disabled={!name.trim()}
              className="h-9 px-4 rounded-lg bg-[#101828] hover:bg-[#1D2939] disabled:opacity-45 text-white text-[13px] font-medium cursor-pointer"
            >
              Ajouter le contact
            </button>
          </div>
        </form>
      )}

      {/* AI Draft Banner if generated */}
      {(aiDraft || aiError) && (
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-5 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-[14px] font-semibold text-[#101828]">
              Message WhatsApp suggéré (données contact anonymisées)
            </h3>
            <button
              onClick={() => {
                setAiDraft(null);
                setAiError(null);
                setAiTargetId(null);
              }}
              className="text-[12px] text-[#667085] cursor-pointer"
            >
              Fermer
            </button>
          </div>
          {aiError && <p className="text-[13px] text-[#B91C1C]">{aiError}</p>}
          {aiDraft && (
            <>
              <p className="text-[13.5px] text-[#101828] whitespace-pre-wrap bg-[#F7F8FA] p-3 rounded-lg border border-[#E4E7EC]">
                {aiDraft}
              </p>
              {(() => {
                const target = contacts.find((c) => c.id === aiTargetId);
                const link = target ? buildWhatsAppLink(target.whatsappPhone, aiDraft) : null;
                return link ? (
                  <a
                    href={link}
                    target="_blank"
                    rel="noreferrer"
                    className="h-9 px-4 rounded-lg bg-[#0F766E] text-white text-[12.5px] font-medium inline-flex items-center gap-1.5"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>Ouvrir dans WhatsApp</span>
                  </a>
                ) : null;
              })()}
            </>
          )}
        </div>
      )}

      {/* Search & Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-[#667085] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher un client..."
            className="w-full h-10 pl-9 pr-3 rounded-lg border border-[#D0D5DD] bg-white text-[13.5px]"
          />
        </div>
        <div className="flex items-center gap-1 p-1 bg-[#EFF1F5] rounded-lg overflow-x-auto no-scrollbar">
          {[
            { id: "all" as const, label: "Tous" },
            { id: "vip" as const, label: "VIP" },
            { id: "repeat" as const, label: "Multi-acheteurs" },
            { id: "followup" as const, label: "À relancer" },
          ].map((f) => (
            <button
              key={f.id}
              onClick={() => setSegment(f.id)}
              className={`px-3 py-1.5 rounded-md text-[12px] font-medium whitespace-nowrap cursor-pointer ${
                segment === f.id ? "bg-white text-[#101828] shadow-sm" : "text-[#475467]"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Contacts Table / List */}
      <section className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <p className="p-8 text-center text-[14px] text-[#667085]">Aucun contact trouvé.</p>
        ) : (
          <div className="divide-y divide-[#E4E7EC]">
            {filtered.map((contact) => {
              const totalSpent = contact.orders.reduce((s, o) => s + o.amountXof, 0);
              const waUrl = buildWhatsAppLink(
                contact.whatsappPhone,
                `Bonjour ${contact.fullName.split(" ")[0]}, merci pour votre confiance ! Comment puis-je vous aider avec votre produit ?`
              );
              return (
                <div
                  key={contact.id}
                  className="p-4 sm:px-5 space-y-3 hover:bg-[#FAFAFB]"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[14.5px] font-semibold text-[#101828] truncate">
                        {contact.fullName}
                      </p>
                      <p className="text-[12.5px] text-[#667085] mt-0.5 tabular-nums">
                        {COUNTRY_LABELS[contact.country]} · {contact.orders.length} achat(s) · {formatXof(totalSpent)}
                        {contact.tags.length > 0 ? ` · ${contact.tags.join(", ")}` : ""}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setOrderTargetId(orderTargetId === contact.id ? null : contact.id)
                        }
                        className="h-9 px-3 rounded-lg border border-[#E4E7EC] bg-white text-[12.5px] font-medium text-[#101828] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Achat</span>
                      </button>
                      {waUrl && (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="h-9 px-3 rounded-lg bg-[#F0FDFA] text-[#0F766E] text-[12.5px] font-medium inline-flex items-center gap-1.5"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>WhatsApp</span>
                        </a>
                      )}
                      <button
                        onClick={() => handleAiFollowup(contact)}
                        disabled={loadingAi}
                        className="h-9 px-3 rounded-lg border border-[#E4E7EC] bg-white text-[12.5px] font-medium text-[#101828] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        {loadingAi && aiTargetId === contact.id && (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        )}
                        <span>Relance IA (1 crédit)</span>
                      </button>
                      <button
                        onClick={() => onChangeContacts(contacts.filter((c) => c.id !== contact.id))}
                        aria-label="Supprimer le contact"
                        className="p-2 text-[#98A2B3] hover:text-[#B91C1C] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  {orderTargetId === contact.id && (
                    <form
                      onSubmit={(e) => handleAddOrderToContact(e, contact)}
                      className="rounded-lg border border-[#E4E7EC] bg-[#F7F8FA] p-3 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center text-[12.5px]"
                    >
                      <input
                        type="text"
                        value={newOrderProduct}
                        onChange={(e) => setNewOrderProduct(e.target.value)}
                        placeholder="Produit acheté"
                        className="sm:col-span-4 h-9 px-2.5 rounded-md border border-[#D0D5DD] bg-white"
                      />
                      <input
                        type="number"
                        value={newOrderAmount || ""}
                        onChange={(e) => setNewOrderAmount(Number(e.target.value) || 0)}
                        placeholder="Montant FCFA"
                        className="sm:col-span-3 h-9 px-2.5 rounded-md border border-[#D0D5DD] bg-white font-mono tabular-nums"
                      />
                      <input
                        type="number"
                        value={newOrderFees || ""}
                        onChange={(e) => setNewOrderFees(Number(e.target.value) || 0)}
                        placeholder="Frais"
                        className="sm:col-span-2 h-9 px-2.5 rounded-md border border-[#D0D5DD] bg-white font-mono tabular-nums"
                      />
                      <div className="sm:col-span-3 flex items-center gap-2 justify-end">
                        <label className="inline-flex items-center gap-1 text-[11.5px] text-[#475467]">
                          <input
                            type="checkbox"
                            checked={newOrderSync}
                            onChange={(e) => setNewOrderSync(e.target.checked)}
                            className="accent-[#0F766E]"
                          />
                          <span>Compta</span>
                        </label>
                        <button
                          type="submit"
                          disabled={!newOrderProduct.trim() || newOrderAmount <= 0}
                          className="h-9 px-3 rounded-md bg-[#0F766E] text-white font-medium disabled:opacity-45 cursor-pointer"
                        >
                          Valider
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
