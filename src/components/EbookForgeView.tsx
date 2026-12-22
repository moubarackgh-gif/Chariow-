import { useState } from "react";
import { ArrowDown, ArrowUp, Download, Image as ImageIcon, Loader2, Plus, Trash2 } from "lucide-react";
import type { EbookProject, StudioDraftPayload, WalletState } from "../types/app";
import { makeId } from "../lib/format";
import { exportEbookPdf } from "../lib/pdf";
import { generateAiText } from "../lib/api";
import ContentImportPanel from "./ContentImportPanel";

interface EbookForgeViewProps {
  ebooks: EbookProject[];
  authorDefault: string;
  onChangeEbooks: (ebooks: EbookProject[]) => void;
  onSendToStudio: (draft: StudioDraftPayload) => void;
  onWalletUpdate: (w: WalletState | null) => void;
}

export default function EbookForgeView({
  ebooks,
  authorDefault,
  onChangeEbooks,
  onSendToStudio,
  onWalletUpdate,
}: EbookForgeViewProps) {
  const [selectedId, setSelectedId] = useState<string>(ebooks[0]?.id ?? "");
  const [activeChapterId, setActiveChapterId] = useState<string>(
    ebooks[0]?.chapters[0]?.id ?? ""
  );
  const [loadingAi, setLoadingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const currentBook = ebooks.find((b) => b.id === selectedId) ?? ebooks[0];
  const currentChapter =
    currentBook?.chapters.find((c) => c.id === activeChapterId) ??
    currentBook?.chapters[0];

  const updateBook = (id: string, patch: Partial<EbookProject>) => {
    onChangeEbooks(
      ebooks.map((b) =>
        b.id === id ? { ...b, ...patch, updatedAt: new Date().toISOString().slice(0, 10) } : b
      )
    );
  };

  const handleCreateBook = () => {
    const chId = makeId("ch");
    const book: EbookProject = {
      id: makeId("eb"),
      title: "Nouveau guide pratique",
      subtitle: "Sous-titre orienté bénéfice client",
      author: authorDefault,
      theme: "emerald",
      priceXof: 3000,
      chariowUrl: "",
      backCover: "",
      chapters: [{ id: chId, title: "Introduction", body: "" }],
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    onChangeEbooks([book, ...ebooks]);
    setSelectedId(book.id);
    setActiveChapterId(chId);
  };

  const handleAddChapter = () => {
    if (!currentBook) return;
    const chId = makeId("ch");
    updateBook(currentBook.id, {
      chapters: [
        ...currentBook.chapters,
        { id: chId, title: `Chapitre ${currentBook.chapters.length + 1}`, body: "" },
      ],
    });
    setActiveChapterId(chId);
  };

  const handleUpdateChapter = (body: string, title?: string) => {
    if (!currentBook || !currentChapter) return;
    updateBook(currentBook.id, {
      chapters: currentBook.chapters.map((c) =>
        c.id === currentChapter.id
          ? { ...c, body, title: title !== undefined ? title : c.title }
          : c
      ),
    });
  };

  const handleDeleteChapter = (chapterId: string) => {
    if (!currentBook || currentBook.chapters.length <= 1) return;
    const remaining = currentBook.chapters.filter((c) => c.id !== chapterId);
    updateBook(currentBook.id, { chapters: remaining });
    setActiveChapterId(remaining[0].id);
  };

  const handleMoveChapter = (index: number, direction: -1 | 1) => {
    if (!currentBook) return;
    const target = index + direction;
    if (target < 0 || target >= currentBook.chapters.length) return;
    const next = [...currentBook.chapters];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    updateBook(currentBook.id, { chapters: next });
  };

  const handleAiOutline = async () => {
    if (!currentBook || loadingAi) return;
    if (currentBook.chapters.some((chapter) => chapter.body.trim()) && !window.confirm("Remplacer tous les chapitres et leur contenu par un nouveau plan IA ? Cette action effacera le contenu actuel.")) return;
    setLoadingAi(true);
    setAiError(null);
    try {
      const res = await generateAiText({
        module: "ebook_forge",
        action: "plan_ebook",
        weight: "medium",
        context: `Titre: ${currentBook.title}\nSous-titre: ${currentBook.subtitle}`,
        prompt: "Propose exactement 5 titres de chapitres courts et actionnables, un par ligne, sans numérotation ni texte superflu.",
      });
      onWalletUpdate(res.wallet);
      const titles = res.text
        .split("\n")
        .map((line) => line.replace(/^[\d.\-*•\s]+/, "").trim())
        .filter(Boolean)
        .slice(0, 6);
      if (titles.length > 0) {
        const nextChapters = titles.map((t) => ({ id: makeId("ch"), title: t, body: "" }));
        updateBook(currentBook.id, { chapters: nextChapters });
        setActiveChapterId(nextChapters[0].id);
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "Échec de génération du plan.");
      const maybeWallet = (err as { wallet?: WalletState }).wallet;
      if (maybeWallet) onWalletUpdate(maybeWallet);
    } finally {
      setLoadingAi(false);
    }
  };

  const handleAiDraftChapter = async () => {
    if (!currentBook || !currentChapter || loadingAi) return;
    setLoadingAi(true);
    setAiError(null);
    try {
      const res = await generateAiText({
        module: "ebook_forge",
        action: "redaction_chapitre",
        weight: "long",
        context: `Livre: ${currentBook.title} (${currentBook.subtitle})\nChapitre: ${currentChapter.title}`,
        prompt: `Rédige le contenu complet, clair et pédagogique de ce chapitre pour un lecteur francophone africain sur smartphone. Utilise des paragraphes courts et des exemples concrets.`,
      });
      onWalletUpdate(res.wallet);
      handleUpdateChapter(
        currentChapter.body.trim()
          ? `${currentChapter.body.trim()}\n\n${res.text}`
          : res.text
      );
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "Échec de rédaction du chapitre.");
      const maybeWallet = (err as { wallet?: WalletState }).wallet;
      if (maybeWallet) onWalletUpdate(maybeWallet);
    } finally {
      setLoadingAi(false);
    }
  };

  const handleAiBackCover = async () => {
    if (!currentBook || loadingAi) return;
    setLoadingAi(true);
    setAiError(null);
    try {
      const res = await generateAiText({
        module: "ebook_forge",
        action: "quatrieme_couverture",
        weight: "light",
        context: `Titre : ${currentBook.title}\nSous-titre : ${currentBook.subtitle}\nPrix : ${currentBook.priceXof} FCFA`,
        prompt:
          "Rédige une 4e de couverture vendeuse et claire (80 à 120 mots) prête à coller sur une fiche produit Chariow, avec 3 bénéfices concrets sans promesses irréalistes.",
      });
      onWalletUpdate(res.wallet);
      updateBook(currentBook.id, { backCover: res.text });
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "Échec de génération.");
      const maybeWallet = (err as { wallet?: WalletState }).wallet;
      if (maybeWallet) onWalletUpdate(maybeWallet);
    } finally {
      setLoadingAi(false);
    }
  };

  const totalWords = currentBook
    ? currentBook.chapters.reduce(
        (sum, c) => sum + (c.body.trim() ? c.body.trim().split(/\s+/).length : 0),
        0
      )
    : 0;
  const estPages = Math.max(2, Math.ceil(totalWords / 280) + 2);

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-sky-100 bg-gradient-to-r from-sky-50 to-white p-4 sm:p-6">
        <p className="text-xs font-semibold uppercase tracking-wide text-sky-700">Construction · Ebooks</p>
        <h2 className="mt-1 text-xl font-bold text-[#101828] sm:text-2xl">Votre atelier d’écriture</h2>
        <p className="mt-2 text-sm text-[#475467]">Créez un livre ou importez votre contenu, organisez les chapitres puis exportez votre PDF.</p>
      </header>
      <ContentImportPanel mode="ebook" onImport={({ chapters }, strategy) => {
        if (!currentBook) {
          const book: EbookProject = { id: makeId("eb"), title: "Mon ebook importé", subtitle: "", author: authorDefault, theme: "emerald", priceXof: 3000, chariowUrl: "", backCover: "", chapters, updatedAt: new Date().toISOString().slice(0, 10) };
          onChangeEbooks([book, ...ebooks]); setSelectedId(book.id); setActiveChapterId(chapters[0]?.id ?? ""); return;
        }
        const nextChapters = strategy === "replace" ? chapters : [...currentBook.chapters, ...chapters];
        updateBook(currentBook.id, { chapters: nextChapters });
        setActiveChapterId(chapters[0]?.id ?? nextChapters[0]?.id ?? "");
      }} />
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 max-w-full items-center gap-2 overflow-x-auto no-scrollbar">
          {ebooks.map((book) => (
            <button
              key={book.id}
              onClick={() => {
                setSelectedId(book.id);
                setActiveChapterId(book.chapters[0]?.id ?? "");
              }}
              className={`h-9 px-3.5 rounded-lg text-[13px] font-medium whitespace-nowrap shrink-0 cursor-pointer border ${
                currentBook?.id === book.id
                  ? "bg-[#F0FDFA] border-[#0F766E]/40 text-[#0F766E]"
                  : "bg-white border-[#E4E7EC] text-[#475467] hover:text-[#101828]"
              }`}
            >
              {book.title}
            </button>
          ))}
          <button
            onClick={handleCreateBook}
            className="h-9 px-3 rounded-lg bg-white border border-dashed border-[#D0D5DD] text-[13px] text-[#475467] hover:text-[#101828] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Nouveau livre</span>
          </button>
        </div>

        {currentBook && (
          <div className="flex items-center gap-2">
            <button
              onClick={() =>
                onSendToStudio({
                  title: currentBook.title,
                  subtitle: currentBook.subtitle,
                  priceLabel: `${currentBook.priceXof.toLocaleString("fr-FR")} FCFA`,
                  targetTab: "editor",
                })
              }
              className="h-9 px-3.5 rounded-lg bg-white border border-[#E4E7EC] text-[13px] font-medium text-[#101828] hover:bg-[#F7F8FA] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <ImageIcon className="w-4 h-4 text-[#0F766E]" />
              <span>Créer la couverture</span>
            </button>
            <button
              onClick={() => exportEbookPdf(currentBook)}
              className="h-9 px-4 rounded-lg bg-[#0F766E] hover:bg-[#0D9488] text-white text-[13px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Exporter PDF (0 crédit)</span>
            </button>
          </div>
        )}
      </div>

      {!currentBook ? (
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 sm:p-10 text-center text-[14px] text-[#667085]">
          <p>Créez votre premier livre numérique pour commencer.</p>
          <button onClick={handleCreateBook} className="mt-4 rounded-xl bg-[#0F766E] px-5 py-3 font-semibold text-white">Créer mon premier ebook</button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Book Meta & Chapters Sidebar */}
          <aside className="lg:col-span-4 space-y-4 lg:sticky lg:top-20">
            <div className="bg-white border border-[#E4E7EC] rounded-xl p-5 space-y-3 text-[13px]">
              <h2 className="text-[15px] font-semibold text-[#101828]">Fiche du livre</h2>
              <label className="block space-y-1">
                <span className="text-[#475467]">Titre</span>
                <input
                  type="text"
                  value={currentBook.title}
                  onChange={(e) => updateBook(currentBook.id, { title: e.target.value })}
                  className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[#475467]">Sous-titre</span>
                <input
                  type="text"
                  value={currentBook.subtitle}
                  onChange={(e) => updateBook(currentBook.id, { subtitle: e.target.value })}
                  className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD]"
                />
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <label className="space-y-1">
                  <span className="text-[#475467]">Prix (FCFA)</span>
                  <input
                    type="number"
                    value={currentBook.priceXof}
                    onChange={(e) =>
                      updateBook(currentBook.id, { priceXof: Number(e.target.value) || 0 })
                    }
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#475467]">Thème PDF</span>
                  <select
                    value={currentBook.theme}
                    onChange={(e) =>
                      updateBook(currentBook.id, {
                        theme: e.target.value as EbookProject["theme"],
                      })
                    }
                    className="w-full h-10 px-2.5 rounded-lg border border-[#D0D5DD] bg-white"
                  >
                    <option value="emerald">Émeraude</option>
                    <option value="slate">Ardoise</option>
                    <option value="ink">Noir encre</option>
                  </select>
                </label>
              </div>
              <p className="text-[12px] text-[#667085] pt-1 tabular-nums">
                {totalWords} mots · environ {estPages} pages PDF
              </p>
            </div>

            <div className="bg-white border border-[#E4E7EC] rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-[14px] font-semibold text-[#101828]">
                  Chapitres ({currentBook.chapters.length})
                </h3>
                <button
                  onClick={handleAddChapter}
                  className="text-[12.5px] font-medium text-[#0F766E] hover:underline cursor-pointer"
                >
                  + Ajouter
                </button>
              </div>
              <div className="space-y-1">
                {currentBook.chapters.map((ch, idx) => (
                  <div
                    key={ch.id}
                    className={`flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-[13px] ${
                      currentChapter?.id === ch.id
                        ? "bg-[#F0FDFA] text-[#0F766E] font-medium"
                        : "hover:bg-[#F7F8FA] text-[#475467]"
                    }`}
                  >
                    <button
                      onClick={() => setActiveChapterId(ch.id)}
                      className="text-left truncate flex-1 cursor-pointer"
                    >
                      {idx + 1}. {ch.title || "Sans titre"}
                    </button>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleMoveChapter(idx, -1)}
                        disabled={idx === 0}
                        aria-label="Monter le chapitre"
                        className="p-0.5 text-[#98A2B3] hover:text-[#101828] disabled:opacity-25 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveChapter(idx, 1)}
                        disabled={idx === currentBook.chapters.length - 1}
                        aria-label="Descendre le chapitre"
                        className="p-0.5 text-[#98A2B3] hover:text-[#101828] disabled:opacity-25 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      {currentBook.chapters.length > 1 && (
                        <button
                          onClick={() => handleDeleteChapter(ch.id)}
                          aria-label="Supprimer le chapitre"
                          className="p-0.5 text-[#98A2B3] hover:text-[#B91C1C] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
              <button
                onClick={handleAiOutline}
                disabled={loadingAi}
                className="w-full h-9 rounded-lg border border-[#E4E7EC] bg-[#F7F8FA] hover:bg-[#EFF1F5] text-[12.5px] font-medium text-[#101828] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {loadingAi && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Générer un plan IA (2 crédits)</span>
              </button>
            </div>
          </aside>

          {/* Active Chapter Editor */}
          <section className="lg:col-span-8 min-w-0 bg-white border border-[#E4E7EC] rounded-xl p-4 sm:p-6 lg:p-8 space-y-4">
            {aiError && (
              <p className="text-[13px] text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg p-3">
                {aiError}
              </p>
            )}

            {currentChapter && (
              <>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <input
                    type="text"
                    value={currentChapter.title}
                    onChange={(e) => handleUpdateChapter(currentChapter.body, e.target.value)}
                    placeholder="Titre du chapitre"
                    className="flex-1 text-[20px] font-semibold text-[#101828] border-b border-transparent focus:border-[#0F766E] pb-1 bg-transparent"
                  />
                  <button
                    onClick={handleAiDraftChapter}
                    disabled={loadingAi}
                    className="h-9 px-3.5 rounded-lg bg-[#0F766E] hover:bg-[#0D9488] disabled:opacity-45 text-white text-[12.5px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    {loadingAi && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Rédiger avec l'IA (3 crédits)</span>
                  </button>
                </div>

                <textarea
                  rows={14}
                  value={currentChapter.body}
                  onChange={(e) => handleUpdateChapter(e.target.value)}
                  placeholder="Rédigez votre chapitre ici avec des paragraphes courts et lisibles sur téléphone..."
                  className="w-full p-4 rounded-lg border border-[#E4E7EC] text-[14.5px] leading-relaxed text-[#101828] focus:border-[#0F766E]"
                />
              </>
            )}

            <div className="pt-3 border-t border-[#E4E7EC] space-y-2 text-[13px]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-[#101828]">4e de couverture / fiche Chariow</span>
                <button
                  type="button"
                  onClick={handleAiBackCover}
                  disabled={loadingAi}
                  className="text-[12px] font-medium text-[#0F766E] hover:underline disabled:opacity-45 cursor-pointer"
                >
                  Générer avec l'IA (1 crédit)
                </button>
              </div>
              <textarea
                rows={3}
                value={currentBook.backCover}
                onChange={(e) => updateBook(currentBook.id, { backCover: e.target.value })}
                placeholder="Résumé vendeur prêt à copier dans votre boutique Chariow..."
                className="w-full p-3 rounded-lg border border-[#E4E7EC] text-[13.5px]"
              />
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
