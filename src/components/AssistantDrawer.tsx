import { useState } from "react";
import { Check, Copy, Loader2, Send, X } from "lucide-react";
import type { ModuleId, WalletState } from "../types/app";
import { generateAiText } from "../lib/api";

interface AssistantDrawerProps {
  open: boolean;
  onClose: () => void;
  activeModule: ModuleId;
  contextSummary: string;
  wallet: WalletState | null;
  onWalletUpdate: (w: WalletState) => void;
  onNavigate: (m: ModuleId) => void;
}

interface ChatTurn {
  role: "user" | "assistant";
  text: string;
  costLabel?: string;
  actionModule?: ModuleId;
  actionLabel?: string;
}

// Remove only a leading conversational greeting, not words inside the answer.
function withoutOpeningGreeting(text: string): string {
  return text.replace(/^\s*(?:(?:bonjour|bonsoir|salut|coucou|hello|hey)(?:\s+(?:à\s+toi|tout\s+le\s+monde))?)[\s!,.…:;—-]+/iu, "").trimStart();
}

const SHORTCUTS: Array<{ match: RegExp; reply: string; module: ModuleId; label: string }> = [
  {
    match: /(ebook|pdf|livre)/i,
    reply: "Pour créer ou exporter votre livre numérique en PDF (0 crédit), ouvrez directement le module EbookForge.",
    module: "ebook_forge",
    label: "Ouvrir EbookForge",
  },
  {
    match: /(mockup|couverture|image|logo)/i,
    reply: "Pour créer une couverture ou un mockup avec des badges FCFA sans dépenser de crédit, utilisez l'éditeur sans IA du Studio d'images.",
    module: "image_studio",
    label: "Ouvrir Studio d'images",
  },
  {
    match: /(marge|bénéfice|benefice|dépense|depense|calcul)/i,
    reply: "Tous les calculs de chiffre d'affaires, frais et marge nette se font gratuitement par le code dans ProfitBoard.",
    module: "profit_board",
    label: "Ouvrir ProfitBoard",
  },
];

export default function AssistantDrawer({
  open,
  onClose,
  activeModule,
  contextSummary,
  wallet,
  onWalletUpdate,
  onNavigate,
}: AssistantDrawerProps) {
  const suggestions = activeModule === "image_studio" ? ["Comment créer une couverture ?", "Comment importer une image ?", "Aide-moi à choisir des couleurs"] : activeModule === "ebook_forge" ? ["Propose un plan d’ebook", "Aide-moi à structurer un chapitre"] : activeModule === "course_builder" ? ["Structure ma formation", "Propose des leçons"] : ["Trouver une idée de produit", "Où exporter mon ebook PDF ?", "Aide-moi à préparer une publication"];
  const [prompt, setPrompt] = useState("");
  const [turns, setTurns] = useState<ChatTurn[]>([
    {
      role: "assistant",
      text: "Salut ! Décrivez votre objectif ou choisissez une suggestion ci-dessous. Je peux vous aider à avancer dans votre espace.",
      costLabel: "Test gratuit · 8 demandes / 10 min",
    },
  ]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  if (!open) return null;

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const clean = prompt.trim();
    if (!clean || loading) return;

    setError(null);
    setPrompt("");

    // Routeur déterministe local (0 crédit, 0 token)
    const lower = clean.toLowerCase();
    const wantsNavigation =
      lower.startsWith("où ") ||
      lower.startsWith("ou ") ||
      lower.startsWith("ouvre") ||
      lower.startsWith("aller ");
    if (wantsNavigation) {
      const hit = SHORTCUTS.find((s) => s.match.test(clean));
      if (hit) {
        setTurns((prev) => [
          ...prev,
          { role: "user", text: clean },
          {
            role: "assistant",
            text: hit.reply,
            costLabel: "0 crédit (raccourci local)",
            actionModule: hit.module,
            actionLabel: hit.label,
          },
        ]);
        return;
      }
    }

    setTurns((prev) => [...prev, { role: "user", text: clean }]);
    setLoading(true);

    try {
      const result = await generateAiText({
        module: "assistant",
        action: `copilot_${activeModule}`,
        prompt: clean,
        context: `${contextSummary}\nConsigne de conversation : une salutation a déjà été affichée au début. Ne salue plus, ne commence pas par bonjour, bonsoir, salut ou coucou. Réponds directement à la demande, même si le message précédent était une salutation.\nÉchanges précédents de cette session (contexte uniquement) :\n${turns.slice(1).slice(-12).map((t) => `${t.role === "user" ? "Utilisateur" : "Assistant"} : ${t.text.slice(0, 1200)}`).join("\n")}`,
        weight: "light",
      });
      if (result.wallet) onWalletUpdate(result.wallet);
      setTurns((prev) => [
        ...prev,
        {
          role: "assistant",
          text: withoutOpeningGreeting(result.text) || result.text,
          costLabel: result.mode === "test_gratuit" ? "Test gratuit · 0 crédit" : `${result.creditsCharged} crédit texte · ~${result.costXofEst} FCFA`,
        },
      ]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erreur de génération.";
      setError(msg);
      const maybeWallet = (err as { wallet?: WalletState }).wallet;
      if (maybeWallet) onWalletUpdate(maybeWallet);
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = (text: string, idx: number) => {
    navigator.clipboard.writeText(text).catch(() => {});
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 1500);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        aria-label="Fermer l'assistant"
        className="fixed inset-0 bg-black/35 backdrop-blur-[1px]"
        onClick={onClose}
      />
      <aside className="relative w-full max-w-[440px] lg:max-w-[500px] bg-white h-full border-l border-[#E4E7EC] flex flex-col shadow-xl">
        <div className="h-14 px-5 border-b border-[#E4E7EC] flex items-center justify-between">
          <div>
            <h2 className="text-[15px] font-semibold text-[#101828]">Assistant IA central</h2>
            <p className="text-[11.5px] text-[#667085] tabular-nums">
              Solde texte utilisable : {wallet ? wallet.text.totalUsable : "—"}
              {wallet?.subCreditsFrozen && wallet.text.subscription > 0
                ? ` (${wallet.text.subscription} gelés)`
                : ""}{" "}
              · Mode test gratuit
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Fermer"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center text-[#475467] hover:text-[#101828] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {turns.map((turn, idx) => (
            <div
              key={idx}
              className={`rounded-xl p-3.5 text-[13.5px] leading-relaxed ${
                turn.role === "user"
                  ? "bg-[#101828] text-white ml-8"
                  : "bg-[#F7F8FA] text-[#101828] border border-[#E4E7EC] mr-4"
              }`}
            >
              <p className="whitespace-pre-wrap">{turn.text}</p>
              {turn.role === "assistant" && (
                <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px] text-[#667085]">
                  <span>{turn.costLabel || "Réponse IA"}</span>
                  <button
                    onClick={() => handleCopy(turn.text, idx)}
                    className="inline-flex items-center gap-1 hover:text-[#0F766E] cursor-pointer"
                  >
                    {copiedIdx === idx ? (
                      <>
                        <Check className="w-3.5 h-3.5" /> Copié
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" /> Copier
                      </>
                    )}
                  </button>
                </div>
              )}
              {turn.actionModule && turn.actionLabel && (
                <button
                  onClick={() => {
                    onNavigate(turn.actionModule!);
                    onClose();
                  }}
                  className="mt-2.5 px-3 py-1.5 rounded-md bg-white border border-[#E4E7EC] text-[12px] font-medium text-[#0F766E] hover:bg-[#F0FDFA] cursor-pointer"
                >
                  {turn.actionLabel}
                </button>
              )}
            </div>
          ))}

          {loading && (
            <div className="flex items-center gap-2 text-[13px] text-[#475467] px-2">
              <Loader2 className="w-4 h-4 animate-spin text-[#0F766E]" />
              <span>Rédaction en cours…</span>
            </div>
          )}

          {error && (
            <div className="rounded-lg bg-[#FEF2F2] border border-[#FECACA] p-3 text-[12.5px] text-[#B91C1C]">
              {error}
            </div>
          )}
        </div>

        <form onSubmit={handleSend} className="p-4 border-t border-[#E4E7EC] bg-white">
          <div className="flex flex-wrap gap-1.5 mb-2.5">
            {[
              ...suggestions,
            ].map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => setPrompt(q)}
                className="text-[11.5px] px-2.5 py-1 rounded-md bg-[#F7F8FA] border border-[#E4E7EC] text-[#475467] hover:text-[#101828] cursor-pointer"
              >
                {q}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Décrivez votre besoin..."
              className="flex-1 h-11 px-3.5 rounded-lg border border-[#D0D5DD] text-[14px] focus:border-[#0F766E] focus:ring-1 focus:ring-[#0F766E]"
            />
            <button
              type="submit"
              disabled={loading || !prompt.trim()}
              aria-label="Envoyer"
              className="h-11 w-11 rounded-lg bg-[#0F766E] hover:bg-[#0D9488] disabled:opacity-45 text-white flex items-center justify-center shrink-0 cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
}
