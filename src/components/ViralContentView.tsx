import { useState } from "react";
import { Check, Copy, Loader2, Plus, Trash2 } from "lucide-react";
import type { ContentPost, SocialChannel, WalletState } from "../types/app";
import { formatShortDate, makeId } from "../lib/format";
import { generateAiText } from "../lib/api";

interface ViralContentViewProps {
  posts: ContentPost[];
  defaultChariowUrl: string;
  onChangePosts: (posts: ContentPost[]) => void;
  onWalletUpdate: (w: WalletState | null) => void;
}

const CHANNEL_LABELS: Record<SocialChannel, string> = {
  whatsapp: "WhatsApp",
  facebook: "Facebook",
  tiktok: "TikTok",
  instagram: "Instagram",
};

const FRAMEWORKS: Record<string, string> = {
  PAS: "Problème → Agitation → Solution",
  AIDA: "Attention → Intérêt → Désir → Action",
  Storytelling: "Situation → Déclic → Méthode → Offre",
  "Preuve sociale": "Résultat → Changement → Appel à l'action",
};

export default function ViralContentView({
  posts,
  defaultChariowUrl,
  onChangePosts,
  onWalletUpdate,
}: ViralContentViewProps) {
  const [activeTab, setActiveTab] = useState<"calendar" | "composer">("calendar");
  const [filterChannel, setFilterChannel] = useState<SocialChannel | "all">("all");
  const [channel, setChannel] = useState<SocialChannel>("whatsapp");
  const [framework, setFramework] = useState("PAS");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [chariowLink, setChariowLink] = useState(defaultChariowUrl);
  const [scheduledDate, setScheduledDate] = useState(new Date().toISOString().slice(0, 10));
  const [topic, setTopic] = useState("");
  const [loadingAi, setLoadingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const visiblePosts =
    filterChannel === "all" ? posts : posts.filter((p) => p.channel === filterChannel);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) return;
    const finalBody =
      chariowLink.trim() && !body.includes(chariowLink.trim())
        ? `${body.trim()}\n\nCommander ici : ${chariowLink.trim()}`
        : body.trim();
    const item: ContentPost = {
      id: makeId("post"),
      channel,
      framework,
      title: title.trim(),
      body: finalBody,
      chariowLink: chariowLink.trim(),
      scheduledDate,
      status: "pret",
      createdAt: new Date().toISOString().slice(0, 10),
    };
    onChangePosts([item, ...posts]);
    setTitle("");
    setBody("");
    setTopic("");
    setActiveTab("calendar");
  };

  const handleGenerateAi = async () => {
    if (!topic.trim() || loadingAi) return;
    setLoadingAi(true);
    setAiError(null);
    try {
      const res = await generateAiText({
        module: "viral_content",
        action: `post_${channel}`,
        weight: "light",
        prompt: `Rédige un contenu pour ${CHANNEL_LABELS[channel]} utilisant la structure ${framework} (${FRAMEWORKS[framework]}). Sujet / produit : "${topic}". Lien Chariow à inclure à la fin : ${chariowLink || "non précisé"}. Ton naturel, direct, adapté au public francophone d'Afrique de l'Ouest.`,
      });
      onWalletUpdate(res.wallet);
      setBody(res.text);
      if (!title.trim()) setTitle(topic.trim().slice(0, 60));
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "Échec de génération.");
      const maybeWallet = (err as { wallet?: WalletState }).wallet;
      if (maybeWallet) onWalletUpdate(maybeWallet);
    } finally {
      setLoadingAi(false);
    }
  };

  const handleCopy = (post: ContentPost) => {
    navigator.clipboard.writeText(post.body).catch(() => {});
    setCopiedId(post.id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const handleApplyTemplate = (fw: string) => {
    setFramework(fw);
    if (!body.trim()) {
      setBody(
        `[Accroche courte]\n\n[Problème vécu par votre audience]\n\n[Votre solution concrète en une phrase]\n\nDisponible sur ma boutique : ${chariowLink}`
      );
    }
  };

  return (
    <div className="space-y-6">
      {/* Unified Tabs */}
      <div className="border-b border-[#E4E7EC] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-6">
          <button
            onClick={() => setActiveTab("calendar")}
            className={`pb-3 text-[13.5px] font-medium border-b-2 cursor-pointer ${
              activeTab === "calendar"
                ? "border-[#0F766E] text-[#0F766E]"
                : "border-transparent text-[#667085] hover:text-[#101828]"
            }`}
          >
            Calendrier ({posts.length})
          </button>
          <button
            onClick={() => setActiveTab("composer")}
            className={`pb-3 text-[13.5px] font-medium border-b-2 cursor-pointer ${
              activeTab === "composer"
                ? "border-[#0F766E] text-[#0F766E]"
                : "border-transparent text-[#667085] hover:text-[#101828]"
            }`}
          >
            Nouveau contenu
          </button>
        </div>

        {activeTab === "calendar" && (
          <button
            onClick={() => setActiveTab("composer")}
            className="mb-2 h-9 px-3.5 rounded-lg bg-[#0F766E] hover:bg-[#0D9488] text-white text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Rédiger un post</span>
          </button>
        )}
      </div>

      {/* TAB 1: CALENDAR */}
      {activeTab === "calendar" && (
        <div className="space-y-4">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {(["all", "whatsapp", "facebook", "tiktok", "instagram"] as const).map((ch) => (
              <button
                key={ch}
                onClick={() => setFilterChannel(ch)}
                className={`px-3 py-1.5 rounded-lg text-[12.5px] font-medium whitespace-nowrap cursor-pointer ${
                  filterChannel === ch
                    ? "bg-[#101828] text-white"
                    : "bg-white border border-[#E4E7EC] text-[#475467] hover:text-[#101828]"
                }`}
              >
                {ch === "all" ? "Tous" : CHANNEL_LABELS[ch]}
              </button>
            ))}
          </div>

          {visiblePosts.length === 0 ? (
            <div className="bg-white border border-[#E4E7EC] rounded-xl p-10 text-center text-[14px] text-[#667085]">
              Aucun contenu pour ce canal.
            </div>
          ) : (
            <div className="bg-white border border-[#E4E7EC] rounded-xl divide-y divide-[#E4E7EC] overflow-hidden">
              {visiblePosts.map((post) => (
                <article key={post.id} className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <p className="text-[12px] text-[#667085]">
                      {CHANNEL_LABELS[post.channel]} · {post.framework} · {formatShortDate(post.scheduledDate)}
                    </p>
                    <h4 className="mt-1 text-[15px] font-semibold text-[#101828]">{post.title}</h4>
                    <p className="mt-1.5 text-[13.5px] text-[#475467] whitespace-pre-wrap line-clamp-3">
                      {post.body}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => handleCopy(post)}
                      className="h-9 px-3 rounded-lg bg-[#F0FDFA] text-[#0F766E] text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {copiedId === post.id ? (
                        <>
                          <Check className="w-3.5 h-3.5" /> Copié
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" /> Copier
                        </>
                      )}
                    </button>
                    <button
                      onClick={() => onChangePosts(posts.filter((p) => p.id !== post.id))}
                      aria-label="Supprimer le contenu"
                      className="p-2 text-[#98A2B3] hover:text-[#B91C1C] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: DISTRACTION-FREE COMPOSER */}
      {activeTab === "composer" && (
        <form
          onSubmit={handleSave}
          className="bg-white border border-[#E4E7EC] rounded-xl p-6 max-w-3xl space-y-4 text-[13px]"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="space-y-1">
              <span className="text-[#475467]">Canal</span>
              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value as SocialChannel)}
                className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] bg-white"
              >
                {Object.entries(CHANNEL_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>{label}</option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[#475467]">Structure</span>
              <select
                value={framework}
                onChange={(e) => handleApplyTemplate(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] bg-white"
              >
                {Object.entries(FRAMEWORKS).map(([fw, desc]) => (
                  <option key={fw} value={fw}>{fw} — {desc}</option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[#475467]">Date prévue</span>
              <input
                type="date"
                value={scheduledDate}
                onChange={(e) => setScheduledDate(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD]"
              />
            </label>
          </div>

          <div className="p-3.5 rounded-lg bg-[#F7F8FA] border border-[#E4E7EC] flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Sujet pour aide IA optionnelle (1 crédit texte)..."
              className="flex-1 h-9 px-3 rounded-md border border-[#D0D5DD] bg-white text-[13px]"
            />
            <button
              type="button"
              onClick={handleGenerateAi}
              disabled={loadingAi || !topic.trim()}
              className="h-9 px-4 rounded-md bg-[#0F766E] hover:bg-[#0D9488] disabled:opacity-45 text-white font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              {loadingAi && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Rédiger IA</span>
            </button>
          </div>
          {aiError && <p className="text-[12.5px] text-[#B91C1C]">{aiError}</p>}

          <label className="block space-y-1">
            <span className="text-[#475467]">Titre interne</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex. : Statut WhatsApp lancement vendredi"
              className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD]"
            />
          </label>

          <label className="block space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-[#475467]">Texte du post / script</span>
              <span className="text-[11.5px] text-[#667085] tabular-nums">{body.length} car.</span>
            </div>
            <textarea
              rows={6}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Écrivez votre publication..."
              className="w-full p-3 rounded-lg border border-[#D0D5DD] text-[14px] leading-relaxed"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-[#475467]">Lien Chariow</span>
            <input
              type="url"
              value={chariowLink}
              onChange={(e) => setChariowLink(e.target.value)}
              placeholder="https://votre-boutique.chariow.com"
              className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD]"
            />
          </label>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              disabled={!title.trim() || !body.trim()}
              className="h-10 px-5 rounded-lg bg-[#101828] hover:bg-[#1D2939] disabled:opacity-45 text-white font-medium cursor-pointer"
            >
              Enregistrer
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("calendar")}
              className="h-10 px-4 rounded-lg border border-[#E4E7EC] bg-white text-[#475467] font-medium cursor-pointer"
            >
              Annuler
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
