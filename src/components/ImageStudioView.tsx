import { useEffect, useRef, useState } from "react";
import { Download, Loader2, Save, Trash2, Undo2, Upload } from "lucide-react";
import type { StudioAsset, StudioDraftPayload, WalletState } from "../types/app";
import { compressImageToWebp, formatShortDate, makeId } from "../lib/format";
import { generateAiImage } from "../lib/api";

interface ImageStudioViewProps {
  assets: StudioAsset[];
  initialDraft: StudioDraftPayload | null;
  onConsumeDraft: () => void;
  onChangeAssets: (assets: StudioAsset[]) => void;
  wallet: WalletState | null;
  onWalletUpdate: (w: WalletState) => void;
  onGoToBilling: () => void;
}

const TEMPLATES = [
  {
    id: "tpl_business",
    label: "Émeraude & Laiton",
    url: "/src/assets/images/cover_template_business_1797706860420.jpg",
    defaultDarkText: true,
  },
  {
    id: "tpl_digital",
    label: "Ardoise & Lumière",
    url: "/src/assets/images/cover_template_digital_1797706861533.jpg",
    defaultDarkText: false,
  },
  {
    id: "tpl_stage",
    label: "Bureau Minimaliste",
    url: "/src/assets/images/mockup_desk_stage_1797706862556.jpg",
    defaultDarkText: true,
  },
  {
    id: "tpl_emerald_solid",
    label: "Uni Émeraude",
    url: "",
    color: "#0F766E",
    defaultDarkText: false,
  },
  {
    id: "tpl_ink_solid",
    label: "Uni Noir Encre",
    url: "",
    color: "#101828",
    defaultDarkText: false,
  },
];

const FORMAT_DIMENSIONS: Record<"3:4" | "1:1" | "9:16" | "16:9", { w: number; h: number; label: string }> = {
  "3:4": { w: 750, h: 1000, label: "Couverture Ebook (3:4)" },
  "1:1": { w: 900, h: 900, label: "Carré Social (1:1)" },
  "9:16": { w: 675, h: 1200, label: "Statut / Story (9:16)" },
  "16:9": { w: 1200, h: 675, label: "Bannière Chariow (16:9)" },
};

type MockupFrame = "none" | "book" | "phone";
type FilterMode = "none" | "bw" | "warm" | "contrast";

interface EditorSnapshot {
  title: string;
  subtitle: string;
  badgeText: string;
  footerText: string;
  bgUrl: string;
  bgColor: string;
  darkText: boolean;
  scrim: number;
  mockupFrame: MockupFrame;
  filter: FilterMode;
  format: "3:4" | "1:1" | "9:16" | "16:9";
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export default function ImageStudioView({
  assets,
  initialDraft,
  onConsumeDraft,
  onChangeAssets,
  wallet,
  onWalletUpdate,
  onGoToBilling,
}: ImageStudioViewProps) {
  const [tab, setTab] = useState<"editor" | "ai" | "gallery">("editor");

  // Editor state
  const [format, setFormat] = useState<"3:4" | "1:1" | "9:16" | "16:9">("3:4");
  const [title, setTitle] = useState("Vendre tous les jours sur WhatsApp");
  const [subtitle, setSubtitle] = useState("Guide pratique & scripts prêts à l'emploi");
  const [badgeText, setBadgeText] = useState("3 500 FCFA");
  const [footerText, setFooterText] = useState("Atelier Créateur · Édition numérique");
  const [bgUrl, setBgUrl] = useState(TEMPLATES[0].url);
  const [bgColor, setBgColor] = useState("#0F766E");
  const [darkText, setDarkText] = useState(true);
  const [scrim, setScrim] = useState(12);
  const [mockupFrame, setMockupFrame] = useState<MockupFrame>("book");
  const [filter, setFilter] = useState<FilterMode>("none");
  const [undoStack, setUndoStack] = useState<EditorSnapshot[]>([]);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  // AI Atelier state
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiRatio, setAiRatio] = useState<"3:4" | "1:1" | "9:16" | "16:9">("3:4");
  const [sourceImgUrl, setSourceImgUrl] = useState<string | null>(null);
  const [sourceImgBase64, setSourceImgBase64] = useState<string | null>(null);
  const [sourceImgMime, setSourceImgMime] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiGeneratedUrl, setAiGeneratedUrl] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgImageCacheRef = useRef<Record<string, HTMLImageElement>>({});

  useEffect(() => {
    if (!initialDraft) return;
    if (initialDraft.title) setTitle(initialDraft.title);
    if (initialDraft.subtitle) setSubtitle(initialDraft.subtitle);
    if (initialDraft.priceLabel) setBadgeText(initialDraft.priceLabel);
    if (initialDraft.backgroundUrl) setBgUrl(initialDraft.backgroundUrl);
    if (initialDraft.targetTab) setTab(initialDraft.targetTab);
    onConsumeDraft();
  }, [initialDraft, onConsumeDraft]);

  const snapshotCurrent = (): EditorSnapshot => ({
    title,
    subtitle,
    badgeText,
    footerText,
    bgUrl,
    bgColor,
    darkText,
    scrim,
    mockupFrame,
    filter,
    format,
  });

  const pushUndo = () => {
    setUndoStack((prev) => [snapshotCurrent(), ...prev].slice(0, 12));
  };

  const handleUndo = () => {
    const [last, ...rest] = undoStack;
    if (!last) return;
    setTitle(last.title);
    setSubtitle(last.subtitle);
    setBadgeText(last.badgeText);
    setFooterText(last.footerText);
    setBgUrl(last.bgUrl);
    setBgColor(last.bgColor);
    setDarkText(last.darkText);
    setScrim(last.scrim);
    setMockupFrame(last.mockupFrame);
    setFilter(last.filter);
    setFormat(last.format);
    setUndoStack(rest);
  };

  // Redraw canvas deterministically whenever editor parameters change
  useEffect(() => {
    if (tab !== "editor") return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dims = FORMAT_DIMENSIONS[format];
    canvas.width = dims.w;
    canvas.height = dims.h;

    const renderScene = (imgEl?: HTMLImageElement) => {
      // Backdrop
      ctx.save();
      ctx.filter =
        filter === "bw"
          ? "grayscale(100%)"
          : filter === "contrast"
          ? "contrast(118%) saturate(110%)"
          : filter === "warm"
          ? "sepia(22%) saturate(108%)"
          : "none";

      if (mockupFrame === "none") {
        if (imgEl) {
          const scale = Math.max(dims.w / imgEl.width, dims.h / imgEl.height);
          const sw = imgEl.width * scale;
          const sh = imgEl.height * scale;
          ctx.drawImage(imgEl, (dims.w - sw) / 2, (dims.h - sh) / 2, sw, sh);
        } else {
          ctx.fillStyle = bgColor;
          ctx.fillRect(0, 0, dims.w, dims.h);
        }
        ctx.restore();

        if (scrim > 0) {
          ctx.fillStyle = darkText
            ? `rgba(255,255,255,${scrim / 100})`
            : `rgba(16,24,40,${scrim / 100})`;
          ctx.fillRect(0, 0, dims.w, dims.h);
        }

        drawTypography(ctx, 64, 64, dims.w - 128, dims.h - 128);
      } else {
        // Clean neutral stage for mockups
        ctx.restore();
        const grad = ctx.createLinearGradient(0, 0, dims.w, dims.h);
        grad.addColorStop(0, "#F1F5F4");
        grad.addColorStop(1, "#E2E8E6");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, dims.w, dims.h);

        // Draw mockup container
        const isBook = mockupFrame === "book";
        const fw = isBook ? Math.min(dims.w * 0.62, 470) : Math.min(dims.w * 0.52, 390);
        const fh = isBook ? fw * 1.38 : fw * 1.92;
        const clampedH = Math.min(fh, dims.h * 0.8);
        const clampedW = isBook ? clampedH / 1.38 : clampedH / 1.92;
        const fx = (dims.w - clampedW) / 2;
        const fy = (dims.h - clampedH) / 2;

        // Soft ambient drop shadow
        ctx.save();
        ctx.shadowColor = "rgba(16,24,40,0.22)";
        ctx.shadowBlur = 36;
        ctx.shadowOffsetX = isBook ? 14 : 0;
        ctx.shadowOffsetY = 22;
        ctx.fillStyle = isBook ? "#FFFFFF" : "#101828";
        drawRoundedRect(ctx, fx, fy, clampedW, clampedH, isBook ? 10 : 34);
        ctx.fill();
        ctx.restore();

        // Book spine highlight
        const pad = isBook ? 0 : 12;
        const ix = fx + pad;
        const iy = fy + pad;
        const iw = clampedW - pad * 2;
        const ih = clampedH - pad * 2;

        ctx.save();
        drawRoundedRect(ctx, ix, iy, iw, ih, isBook ? 8 : 24);
        ctx.clip();

        ctx.filter =
          filter === "bw"
            ? "grayscale(100%)"
            : filter === "contrast"
            ? "contrast(118%) saturate(110%)"
            : filter === "warm"
            ? "sepia(22%) saturate(108%)"
            : "none";

        if (imgEl) {
          const scale = Math.max(iw / imgEl.width, ih / imgEl.height);
          const sw = imgEl.width * scale;
          const sh = imgEl.height * scale;
          ctx.drawImage(imgEl, ix + (iw - sw) / 2, iy + (ih - sh) / 2, sw, sh);
        } else {
          ctx.fillStyle = bgColor;
          ctx.fillRect(ix, iy, iw, ih);
        }
        ctx.filter = "none";

        if (scrim > 0) {
          ctx.fillStyle = darkText
            ? `rgba(255,255,255,${scrim / 100})`
            : `rgba(16,24,40,${scrim / 100})`;
          ctx.fillRect(ix, iy, iw, ih);
        }

        if (isBook) {
          const spine = ctx.createLinearGradient(ix, 0, ix + 24, 0);
          spine.addColorStop(0, "rgba(0,0,0,0.18)");
          spine.addColorStop(0.5, "rgba(255,255,255,0.22)");
          spine.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = spine;
          ctx.fillRect(ix, iy, 24, ih);
        }

        drawTypography(ctx, ix + 34, iy + 40, iw - 68, ih - 80);
        ctx.restore();

        // Phone speaker notch
        if (!isBook) {
          ctx.fillStyle = "#101828";
          drawRoundedRect(ctx, fx + clampedW / 2 - 42, fy + 18, 84, 14, 7);
          ctx.fill();
        }
      }
    };

    const drawTypography = (
      c: CanvasRenderingContext2D,
      x: number,
      y: number,
      w: number,
      h: number
    ) => {
      const ink = darkText ? "#101828" : "#FFFFFF";
      const muted = darkText ? "#344054" : "rgba(255,255,255,0.88)";

      // Price badge (compact FCFA pill inside cover design)
      if (badgeText.trim()) {
        c.font = `600 ${Math.max(18, Math.round(w * 0.055))}px "Plus Jakarta Sans", sans-serif`;
        const textW = c.measureText(badgeText.trim()).width;
        const bw = textW + 28;
        const bh = Math.max(36, Math.round(w * 0.1));
        c.fillStyle = "#0F766E";
        drawRoundedRect(c, x, y, bw, bh, 8);
        c.fill();
        c.fillStyle = "#FFFFFF";
        c.textBaseline = "middle";
        c.fillText(badgeText.trim(), x + 14, y + bh / 2 + 1);
      }

      // Title
      c.fillStyle = ink;
      c.textBaseline = "top";
      const titleSize = Math.max(28, Math.round(w * 0.11));
      c.font = `700 ${titleSize}px "Plus Jakarta Sans", sans-serif`;
      const titleLines = wrapText(c, title || "Votre titre", w).slice(0, 4);
      let ty = y + h * 0.28;
      titleLines.forEach((line) => {
        c.fillText(line, x, ty);
        ty += titleSize * 1.14;
      });

      // Subtitle
      if (subtitle.trim()) {
        const subSize = Math.max(16, Math.round(w * 0.048));
        c.font = `500 ${subSize}px "DM Sans", sans-serif`;
        c.fillStyle = muted;
        const subLines = wrapText(c, subtitle, w).slice(0, 3);
        let sy = ty + 16;
        subLines.forEach((line) => {
          c.fillText(line, x, sy);
          sy += subSize * 1.32;
        });
      }

      // Footer
      if (footerText.trim()) {
        const footSize = Math.max(14, Math.round(w * 0.036));
        c.font = `500 ${footSize}px "DM Sans", sans-serif`;
        c.fillStyle = muted;
        c.fillText(footerText.trim(), x, y + h - footSize);
      }
    };

    if (!bgUrl) {
      renderScene(undefined);
      return;
    }

    const cached = bgImageCacheRef.current[bgUrl];
    if (cached && cached.complete) {
      renderScene(cached);
      return;
    }

    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      bgImageCacheRef.current[bgUrl] = img;
      renderScene(img);
    };
    img.onerror = () => renderScene(undefined);
    img.src = bgUrl;
  }, [tab, format, title, subtitle, badgeText, footerText, bgUrl, bgColor, darkText, scrim, mockupFrame, filter]);

  const handleUploadEditorBg = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      pushUndo();
      const compressed = await compressImageToWebp(file, 1200, 0.85);
      setBgUrl(compressed.dataUrl);
    } catch {
      // ignore invalid file
    }
    e.target.value = "";
  };

  const handleExportPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = url;
    a.download = `visuel-${(title || "atelier").toLowerCase().replace(/[^a-z0-9]+/gi, "-").slice(0, 32)}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleSaveToGallery = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL("image/webp", 0.78);
    const asset: StudioAsset = {
      id: makeId("img"),
      title: title.trim() || "Visuel sans titre",
      dataUrl,
      format,
      source: "editor",
      createdAt: new Date().toISOString(),
    };
    onChangeAssets([asset, ...assets]);
    setSaveNotice("Enregistré dans votre galerie.");
    setTimeout(() => setSaveNotice(null), 2000);
  };

  const handleUploadAiSource = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAiError(null);
    try {
      const compressed = await compressImageToWebp(file, 1024, 0.82);
      setSourceImgUrl(compressed.dataUrl);
      setSourceImgBase64(compressed.base64);
      setSourceImgMime(compressed.mimeType);
    } catch {
      setAiError("Fichier image invalide ou trop lourd.");
    }
    e.target.value = "";
  };

  const handleGenerateAiImage = async () => {
    if (!aiPrompt.trim() || aiLoading) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await generateAiImage({
        prompt: aiPrompt.trim(),
        aspectRatio: aiRatio,
        sourceImageBase64: sourceImgBase64,
        sourceMimeType: sourceImgMime,
      });
      onWalletUpdate(res.wallet);
      setAiGeneratedUrl(res.imageUrl);
      onChangeAssets([
        {
          id: makeId("img"),
          title: aiPrompt.trim().slice(0, 48),
          dataUrl: res.imageUrl,
          format: aiRatio,
          source: "ai",
          createdAt: new Date().toISOString(),
        },
        ...assets,
      ]);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "Échec de la génération image.");
      const maybeWallet = (err as { wallet?: WalletState }).wallet;
      if (maybeWallet) onWalletUpdate(maybeWallet);
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#EFF1F5] rounded-lg">
          <button
            onClick={() => setTab("editor")}
            className={`px-3.5 py-1.5 rounded-md text-[13px] font-medium whitespace-nowrap cursor-pointer ${
              tab === "editor" ? "bg-white text-[#101828] shadow-sm" : "text-[#475467]"
            }`}
          >
            Éditeur & Mockups (0 crédit)
          </button>
          <button
            onClick={() => setTab("ai")}
            className={`px-3.5 py-1.5 rounded-md text-[13px] font-medium whitespace-nowrap cursor-pointer ${
              tab === "ai" ? "bg-white text-[#101828] shadow-sm" : "text-[#475467]"
            }`}
          >
            {wallet?.imageAiEnabled ? "Atelier IA (crédits image)" : "Atelier IA (en attente)"}
          </button>
          <button
            onClick={() => setTab("gallery")}
            className={`px-3.5 py-1.5 rounded-md text-[13px] font-medium whitespace-nowrap cursor-pointer ${
              tab === "gallery" ? "bg-white text-[#101828] shadow-sm" : "text-[#475467]"
            }`}
          >
            Ma galerie ({assets.length})
          </button>
        </div>

        <button
          onClick={onGoToBilling}
          className="text-[12.5px] text-[#475467] hover:text-[#0F766E] tabular-nums cursor-pointer"
        >
          {wallet?.imageAiEnabled
            ? <>Portefeuille image : <strong>{wallet.image.total}</strong> crédit(s)</>
            : "Image IA désactivée · 0 crédit inclus"}
        </button>
      </div>

      {/* TAB 1: DETERMINISTIC CANVAS EDITOR & MOCKUP STUDIO */}
      {tab === "editor" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 xl:gap-7 items-start">
          {/* Controls */}
          <div className="lg:col-span-4 bg-white border border-[#E4E7EC] rounded-2xl p-4 sm:p-5 space-y-4 text-[13px] shadow-sm lg:sticky lg:top-20">
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-semibold text-[#101828]">Réglages visuels</h2>
              <button
                onClick={handleUndo}
                disabled={undoStack.length === 0}
                className="inline-flex items-center gap-1 text-[12px] text-[#475467] hover:text-[#101828] disabled:opacity-35 cursor-pointer"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>Annuler</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-[#475467]">Format</span>
                <select
                  value={format}
                  onChange={(e) => {
                    pushUndo();
                    setFormat(e.target.value as "3:4" | "1:1" | "9:16" | "16:9");
                  }}
                  className="w-full h-10 px-3 rounded-xl border border-[#D0D5DD] bg-white"
                >
                  {Object.entries(FORMAT_DIMENSIONS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[#475467]">Mockup</span>
                <select
                  value={mockupFrame}
                  onChange={(e) => {
                    pushUndo();
                    setMockupFrame(e.target.value as MockupFrame);
                  }}
                  className="w-full h-9 px-2.5 rounded-lg border border-[#D0D5DD] bg-white"
                >
                  <option value="book">Livre numérique</option>
                  <option value="phone">Smartphone</option>
                  <option value="none">Plein format</option>
                </select>
              </label>
            </div>

            <div className="space-y-1.5">
              <span className="text-[#475467] block">Arrière-plan prédéfini ou image</span>
              <div className="flex flex-wrap gap-1.5">
                {TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      pushUndo();
                      setBgUrl(tpl.url);
                      if (tpl.color) setBgColor(tpl.color);
                      setDarkText(tpl.defaultDarkText);
                    }}
                    className={`px-2.5 py-1.5 rounded-md border text-[12px] cursor-pointer ${
                      bgUrl === tpl.url && (!tpl.color || bgColor === tpl.color)
                        ? "border-[#0F766E] bg-[#F0FDFA] text-[#0F766E] font-medium"
                        : "border-[#E4E7EC] text-[#475467] hover:text-[#101828]"
                    }`}
                  >
                    {tpl.label}
                  </button>
                ))}
                <label className="px-2.5 py-1.5 rounded-md border border-dashed border-[#D0D5DD] text-[12px] text-[#475467] hover:text-[#101828] inline-flex items-center gap-1 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Importer</span>
                  <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={handleUploadEditorBg} />
                </label>
              </div>
            </div>

            <label className="block space-y-1">
              <span className="text-[#475467]">Titre principal</span>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-[#D0D5DD] bg-white"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[#475467]">Sous-titre</span>
              <input
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD]"
              />
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="space-y-1">
                <span className="text-[#475467]">Badge prix</span>
                <input
                  type="text"
                  value={badgeText}
                  onChange={(e) => setBadgeText(e.target.value)}
                  placeholder="Ex. 5 000 FCFA"
                  className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[#475467]">Filtre photo</span>
                <select
                  value={filter}
                  onChange={(e) => setFilter(e.target.value as FilterMode)}
                  className="w-full h-9 px-2.5 rounded-lg border border-[#D0D5DD] bg-white"
                >
                  <option value="none">Naturel</option>
                  <option value="warm">Ton chaud</option>
                  <option value="contrast">Contraste +</option>
                  <option value="bw">Noir & blanc</option>
                </select>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3 items-center pt-1">
              <label className="space-y-1">
                <span className="text-[#475467] tabular-nums">Voile lisibilité ({scrim}%)</span>
                <input
                  type="range"
                  min={0}
                  max={65}
                  value={scrim}
                  onChange={(e) => setScrim(Number(e.target.value))}
                  className="w-full accent-[#0F766E]"
                />
              </label>
              <button
                type="button"
                onClick={() => setDarkText((v) => !v)}
                className="h-9 px-3 rounded-lg border border-[#E4E7EC] bg-[#F7F8FA] text-[12.5px] font-medium text-[#101828] cursor-pointer"
              >
                Texte : {darkText ? "Foncé" : "Blanc"}
              </button>
            </div>

            <label className="block space-y-1">
              <span className="text-[#475467]">Signature / auteur</span>
              <input
                type="text"
                value={footerText}
                onChange={(e) => setFooterText(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD]"
              />
            </label>

            <div className="pt-2 flex flex-wrap gap-2">
              <button
                onClick={handleExportPng}
                className="flex-1 h-10 px-4 rounded-lg bg-[#0F766E] hover:bg-[#0D9488] text-white text-[13px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Télécharger PNG</span>
              </button>
              <button
                onClick={handleSaveToGallery}
                className="h-10 px-4 rounded-lg bg-white border border-[#E4E7EC] hover:bg-[#F7F8FA] text-[#101828] text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>Enregistrer</span>
              </button>
            </div>
            {saveNotice && <p className="text-[12.5px] text-[#0F766E]">{saveNotice}</p>}
          </div>

          {/* Live Canvas Preview */}
          <div className="lg:col-span-8 bg-[#E9EDF2] border border-[#DDE3EA] rounded-2xl p-4 sm:p-7 flex items-center justify-center min-h-[480px] shadow-inner">
            <canvas
              ref={canvasRef}
              className="max-w-full max-h-[580px] rounded-lg shadow-md bg-white"
            />
          </div>
        </div>
      )}

      {/* TAB 2: AI IMAGE GENERATION & EDITING (DISABLED BY DEFAULT UNTIL REAL BENCHMARK) */}
      {tab === "ai" && !wallet?.imageAiEnabled && (
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 sm:p-8 max-w-2xl space-y-4">
          <h2 className="text-[17px] font-semibold text-[#101828]">
            Génération et retouche d'images IA temporairement désactivées
          </h2>
          <p className="text-[14px] text-[#475467] leading-relaxed">
            Conformément à la maîtrise stricte des coûts, les fonctions IA d'images restent désactivées tant que le coût réel du fournisseur n'a pas été testé et validé. Aucun crédit image gratuit n'est inclus dans les abonnements Standard et Premium, et aucun tarif de pack image n'est figé avant benchmark.
          </p>
          <p className="text-[13.5px] text-[#475467] leading-relaxed">
            En attendant, vous pouvez importer vos propres photos, utiliser les modèles professionnels, créer des mockups livre/smartphone, appliquer des filtres, ajouter vos titres et prix en FCFA et exporter vos PNG gratuitement (0 crédit, fonctionne hors ligne).
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              onClick={() => setTab("editor")}
              className="h-10 px-5 rounded-lg bg-[#0F766E] hover:bg-[#0D9488] text-white text-[13px] font-medium cursor-pointer"
            >
              Ouvrir l'éditeur classique (0 crédit)
            </button>
            <button
              onClick={onGoToBilling}
              className="h-10 px-4 rounded-lg border border-[#E4E7EC] bg-[#F7F8FA] hover:bg-[#EFF1F5] text-[#101828] text-[13px] font-medium cursor-pointer"
            >
              Voir les portefeuilles
            </button>
          </div>
        </div>
      )}

      {tab === "ai" && wallet?.imageAiEnabled && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6 bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-4 text-[13.5px]">
            <div>
              <h2 className="text-[16px] font-semibold text-[#101828]">
                Générer ou modifier une image avec l'IA
              </h2>
              <p className="mt-1 text-[13px] text-[#475467]">
                Utilise uniquement votre portefeuille <strong>Image</strong> (les crédits texte ne sont jamais débités). Ajoutez vos titres français nets ensuite dans l'éditeur sans IA.
              </p>
            </div>

            <label className="block space-y-1">
              <span className="text-[#475467]">Description de l'image ou de la retouche</span>
              <textarea
                rows={4}
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder="Ex. : Fond studio moderne vert émeraude et bois clair pour une couverture d'ebook business africain, lumière douce naturelle, espace libre au centre."
                className="w-full p-3 rounded-lg border border-[#D0D5DD]"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-[#475467]">Format</span>
                <select
                  value={aiRatio}
                  onChange={(e) => setAiRatio(e.target.value as "3:4" | "1:1" | "9:16" | "16:9")}
                  className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] bg-white"
                >
                  <option value="3:4">Couverture 3:4</option>
                  <option value="1:1">Carré 1:1</option>
                  <option value="9:16">Story / Statut 9:16</option>
                  <option value="16:9">Bannière 16:9</option>
                </select>
              </label>

              <div className="space-y-1">
                <span className="text-[#475467] block">Image à modifier (optionnel)</span>
                <label className="h-10 px-3 rounded-lg border border-dashed border-[#D0D5DD] flex items-center justify-center gap-1.5 text-[12.5px] text-[#475467] cursor-pointer hover:bg-[#F7F8FA]">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{sourceImgUrl ? "Image chargée" : "Importer photo"}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={handleUploadAiSource}
                  />
                </label>
              </div>
            </div>

            {sourceImgUrl && (
              <div className="flex items-center justify-between bg-[#F7F8FA] rounded-lg p-2.5 border border-[#E4E7EC]">
                <img
                  src={sourceImgUrl}
                  alt="Image source importée"
                  className="h-12 w-12 rounded object-cover"
                />
                <span className="text-[12px] text-[#475467]">Mode édition · 2 crédits image</span>
                <button
                  onClick={() => {
                    setSourceImgUrl(null);
                    setSourceImgBase64(null);
                    setSourceImgMime(null);
                  }}
                  className="text-[12px] text-[#B91C1C] cursor-pointer"
                >
                  Retirer
                </button>
              </div>
            )}

            <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
              <span className="text-[12.5px] text-[#667085] tabular-nums">
                Coût : <strong>{sourceImgBase64 ? 2 : 1} crédit(s) image</strong>
              </span>
              <button
                onClick={handleGenerateAiImage}
                disabled={aiLoading || !aiPrompt.trim()}
                className="h-10 px-5 rounded-lg bg-[#0F766E] hover:bg-[#0D9488] disabled:opacity-45 text-white text-[13px] font-medium inline-flex items-center gap-2 cursor-pointer"
              >
                {aiLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Générer</span>
              </button>
            </div>

            {aiError && (
              <div className="rounded-lg bg-[#FEF2F2] border border-[#FECACA] p-3 text-[12.5px] text-[#B91C1C]">
                {aiError}
              </div>
            )}
          </div>

          <div className="lg:col-span-6 bg-white border border-[#E4E7EC] rounded-xl p-6 flex flex-col items-center justify-center min-h-[360px] gap-4">
            {aiGeneratedUrl ? (
              <>
                <img
                  src={aiGeneratedUrl}
                  alt="Visuel généré par IA"
                  className="max-h-[400px] rounded-lg border border-[#E4E7EC]"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => {
                      setBgUrl(aiGeneratedUrl);
                      setDarkText(false);
                      setTab("editor");
                    }}
                    className="h-9 px-4 rounded-lg bg-[#0F766E] text-white text-[13px] font-medium cursor-pointer"
                  >
                    Ajouter mon titre dans l'éditeur
                  </button>
                  <a
                    href={aiGeneratedUrl}
                    download="visuel-ia.png"
                    className="h-9 px-4 rounded-lg border border-[#E4E7EC] text-[13px] font-medium text-[#101828] inline-flex items-center gap-1.5"
                  >
                    <Download className="w-4 h-4" />
                    <span>Télécharger</span>
                  </a>
                </div>
              </>
            ) : (
              <p className="text-[13.5px] text-[#667085] text-center max-w-[34ch]">
                Votre visuel IA apparaîtra ici. Pensez à vérifier que votre solde image est suffisant avant de lancer.
              </p>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: GALLERY */}
      {tab === "gallery" && (
        <div>
          {assets.length === 0 ? (
            <div className="bg-white border border-[#E4E7EC] rounded-xl p-10 text-center text-[14px] text-[#667085]">
              Votre galerie est vide. Enregistrez un mockup depuis l'éditeur ou générez un visuel IA.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {assets.map((asset) => (
                <div
                  key={asset.id}
                  className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden flex flex-col"
                >
                  <div className="aspect-[4/3] bg-[#F1F5F4] overflow-hidden flex items-center justify-center">
                    <img
                      src={asset.dataUrl}
                      alt={asset.title}
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div className="p-4 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[13.5px] font-semibold text-[#101828] truncate">
                        {asset.title}
                      </p>
                      <p className="text-[11.5px] text-[#667085]">
                        {asset.source === "ai" ? "Studio IA" : "Éditeur"} · {asset.format} · {formatShortDate(asset.createdAt)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => {
                          setBgUrl(asset.dataUrl);
                          setTab("editor");
                        }}
                        className="px-2.5 py-1.5 rounded-md bg-[#F7F8FA] text-[12px] font-medium text-[#0F766E] cursor-pointer"
                      >
                        Ouvrir
                      </button>
                      <button
                        onClick={() => onChangeAssets(assets.filter((a) => a.id !== asset.id))}
                        aria-label="Supprimer l'image"
                        className="p-1.5 text-[#667085] hover:text-[#B91C1C] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
