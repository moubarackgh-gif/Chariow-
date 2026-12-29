import { useEffect, useRef, useState } from "react";
import { Download, Loader2, Save, Sparkles, Trash2, Undo2, Upload, Type, Shapes, Image as PictureIcon, SlidersHorizontal } from "lucide-react";
import type { StudioAsset, StudioDraftPayload, WalletState } from "../types/app";
import { compressImageToWebp, formatShortDate, makeId } from "../lib/format";
import { generateAiImage, readImageText } from "../lib/api";
import { reconstructImageLocally } from "../lib/image-inpaint";
import { expandVisualPrompt, VISUAL_COMMANDS } from "../lib/visual-commands";
import businessCoverTemplate from "../assets/images/cover_template_business_1797706860420.jpg";
import digitalCoverTemplate from "../assets/images/cover_template_digital_1797706861533.jpg";
import deskMockupTemplate from "../assets/images/mockup_desk_stage_1797706862556.jpg";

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
    url: businessCoverTemplate,
    defaultDarkText: true,
  },
  {
    id: "tpl_digital",
    label: "Ardoise & Lumière",
    url: digitalCoverTemplate,
    defaultDarkText: false,
  },
  {
    id: "tpl_stage",
    label: "Bureau Minimaliste",
    url: deskMockupTemplate,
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

type TextFont = "Plus Jakarta Sans" | "DM Sans" | "Georgia" | "Arial" | "Impact";

interface TextLayer {
  id: string; text: string; x: number; y: number; size: number; color: string;
  weight: "400" | "500" | "700" | "800"; align: "left" | "center" | "right";
  fontFamily: TextFont; italic: boolean; outlineColor: string; outlineWidth: number;
}

interface ImageLayer {
  id: string;
  src: string;
  x: number;
  y: number;
  width: number;
  rotation: number;
  opacity: number;
}

interface ShapeLayer {
  id: string;
  kind: "rectangle" | "circle" | "line";
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  opacity: number;
}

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
  textLayers: TextLayer[];
  imageLayers: ImageLayer[];
  shapeLayers: ShapeLayer[];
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

  const [tool, setTool] = useState<"text" | "objects" | "background" | "settings">("text");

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

  const [textLayers, setTextLayers] = useState<TextLayer[]>([]);
  const [imageLayers, setImageLayers] = useState<ImageLayer[]>([]);
  const [shapeLayers, setShapeLayers] = useState<ShapeLayer[]>([]);
  const [selectedShapeLayerId, setSelectedShapeLayerId] = useState<string | null>(null);
  const [draggingShapeLayerId, setDraggingShapeLayerId] = useState<string | null>(null);
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null);
  const [selectedImageLayerId, setSelectedImageLayerId] = useState<string | null>(null);
  const [draggingLayerId, setDraggingLayerId] = useState<string | null>(null);
  const [draggingImageLayerId, setDraggingImageLayerId] = useState<string | null>(null);
  const [imageRenderVersion, setImageRenderVersion] = useState(0);
  const [zoom, setZoom] = useState(100);
  const [showGrid, setShowGrid] = useState(true);
  const [snapToGrid, setSnapToGrid] = useState(true);
  const workspaceViewportRef = useRef<HTMLDivElement | null>(null);
  const touchGestureRef = useRef<{ distance: number; centerX: number; centerY: number } | null>(null);
  const multiTouchActiveRef = useRef(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [maskMode, setMaskMode] = useState(false);
  const [maskHasMarks, setMaskHasMarks] = useState(false);
  const [brushSize, setBrushSize] = useState(30);
  const [inpaintLoading, setInpaintLoading] = useState(false);
  const [inpaintStatus, setInpaintStatus] = useState("");
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrText, setOcrText] = useState("");
  const [imageEditError, setImageEditError] = useState<string | null>(null);
  const [isPainting, setIsPainting] = useState(false);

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
  const renderPendingRef = useRef(false);
  const maskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const maskPreviewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgImageCacheRef = useRef<Record<string, HTMLImageElement>>({});
  const overlayImageCacheRef = useRef<Record<string, HTMLImageElement>>({});

  useEffect(() => {
    const dims = FORMAT_DIMENSIONS[format];
    if (!maskCanvasRef.current) maskCanvasRef.current = document.createElement("canvas");
    [maskCanvasRef.current, maskPreviewCanvasRef.current].forEach((canvas) => {
      if (canvas) { canvas.width = dims.w; canvas.height = dims.h; }
    });
    const mask = maskCanvasRef.current;
    if (mask) { const ctx = mask.getContext("2d"); if (ctx) { ctx.fillStyle = "#000000"; ctx.fillRect(0, 0, mask.width, mask.height); } }
    maskPreviewCanvasRef.current?.getContext("2d")?.clearRect(0, 0, dims.w, dims.h);
    setMaskHasMarks(false);
  }, [format]);

  useEffect(() => {
    imageLayers.forEach((layer) => {
      if (overlayImageCacheRef.current[layer.src]) return;
      const image = new Image();
      image.onload = () => {
        overlayImageCacheRef.current[layer.src] = image;
        setImageRenderVersion((version) => version + 1);
      };
      image.src = layer.src;
    });
  }, [imageLayers]);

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
    textLayers: [...textLayers],
    imageLayers: [...imageLayers],
    shapeLayers: [...shapeLayers],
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
    setTextLayers(last.textLayers ?? []);
    setImageLayers(last.imageLayers ?? []);
    setShapeLayers(last.shapeLayers ?? []);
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

      // Main title (blank when editing an imported image).
      let ty = y + h * 0.28;
      if (title.trim()) {
        c.fillStyle = ink;
        c.textBaseline = "top";
        const titleSize = Math.max(28, Math.round(w * 0.11));
        c.font = `700 ${titleSize}px "Plus Jakarta Sans", sans-serif`;
        const titleLines = wrapText(c, title, w).slice(0, 4);
        titleLines.forEach((line) => {
          c.fillText(line, x, ty);
          ty += titleSize * 1.14;
        });
      }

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

      // Independent image objects are rendered below the text layers.
      imageLayers.forEach((layer) => {
        const image = overlayImageCacheRef.current[layer.src];
        if (!image?.complete || !image.naturalWidth) return;
        const width = layer.width * c.canvas.width;
        const height = width * (image.naturalHeight / image.naturalWidth);
        c.save();
        c.globalAlpha = layer.opacity;
        c.translate(layer.x * c.canvas.width, layer.y * c.canvas.height);
        c.rotate((layer.rotation * Math.PI) / 180);
        c.drawImage(image, -width / 2, -height / 2, width, height);
        c.restore();
      });

      // Independent vector shapes (free, editable and included in PNG export).
      shapeLayers.forEach((layer) => {
        const sx = layer.x * c.canvas.width;
        const sy = layer.y * c.canvas.height;
        const sw = layer.width * c.canvas.width;
        const sh = layer.height * c.canvas.height;
        c.save();
        c.globalAlpha = layer.opacity;
        c.strokeStyle = layer.color;
        c.fillStyle = layer.color;
        c.lineWidth = Math.max(3, c.canvas.width * 0.004);
        if (layer.kind === "rectangle") {
          c.strokeRect(sx - sw / 2, sy - sh / 2, sw, sh);
        } else if (layer.kind === "circle") {
          c.beginPath();
          c.ellipse(sx, sy, sw / 2, sh / 2, 0, 0, Math.PI * 2);
          c.stroke();
        } else {
          c.beginPath();
          c.moveTo(sx - sw / 2, sy);
          c.lineTo(sx + sw / 2, sy);
          c.stroke();
        }
        c.restore();
      });

      // Additional editable text layers.
      textLayers.forEach((layer) => {
        c.save();
        c.fillStyle = layer.color;
        c.textBaseline = "middle";
        c.textAlign = layer.align;
        const fontSize = Math.max(14, Math.round(layer.size * (w / 500)));
        c.font = `${layer.italic ? "italic " : ""}${layer.weight} ${fontSize}px "${layer.fontFamily}", sans-serif`;
        const px = layer.x * c.canvas.width;
        const py = layer.y * c.canvas.height;
        const lines = wrapText(c, layer.text, Math.max(80, c.canvas.width - 24)).slice(0, 4);
        lines.forEach((line, i) => {
          const lineY = py + i * fontSize * 1.25;
          if (layer.outlineWidth > 0) {
            c.lineWidth = layer.outlineWidth * (w / 500);
            c.strokeStyle = layer.outlineColor;
            c.lineJoin = "round";
            c.strokeText(line, px, lineY);
          }
          c.fillText(line, px, lineY);
        });
        c.restore();
      });

      // Footer
      if (footerText.trim()) {
        const footSize = Math.max(14, Math.round(w * 0.036));
        c.font = `500 ${footSize}px "DM Sans", sans-serif`;
        c.fillStyle = muted;
        c.fillText(footerText.trim(), x, y + h - footSize);
      }
    };

    renderPendingRef.current = false;
    if (!bgUrl) {
      renderScene(undefined);
      return;
    }

    const cached = bgImageCacheRef.current[bgUrl];
    if (cached && cached.complete) {
      renderScene(cached);
      return;
    }

    let cancelled = false;
    renderPendingRef.current = true;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (cancelled) return;
      bgImageCacheRef.current[bgUrl] = img;
      renderScene(img);
      renderPendingRef.current = false;
    };
    img.onerror = () => {
      if (cancelled) return;
      renderPendingRef.current = false;
      setSaveNotice("Image de fond indisponible. Réimporte-la avant d’exporter.");
      renderPendingRef.current = true;
    };
    img.src = bgUrl;
    return () => { cancelled = true; };
  }, [tab, format, title, subtitle, badgeText, footerText, bgUrl, bgColor, darkText, scrim, mockupFrame, filter, textLayers, imageLayers, shapeLayers, imageRenderVersion]);

  const addTextLayer = () => {
    pushUndo();
    const layer: TextLayer = { id: makeId("layer"), text: "Votre texte", x: 0.5, y: 0.48, size: 42, color: darkText ? "#101828" : "#FFFFFF", weight: "700", align: "center", fontFamily: "Plus Jakarta Sans", italic: false, outlineColor: "#FFFFFF", outlineWidth: 0 };
    setTextLayers((prev) => [...prev, layer]); setSelectedLayerId(layer.id);
  };
  const updateSelectedLayer = (patch: Partial<TextLayer>) => {
    pushUndo();
    setTextLayers((prev) => prev.map((layer) => layer.id === selectedLayerId ? { ...layer, ...patch } : layer));
  };
  const duplicateSelectedLayer = () => {
    const selected = textLayers.find((layer) => layer.id === selectedLayerId);
    if (!selected) return;
    pushUndo();
    const copy = { ...selected, id: makeId("layer"), x: Math.min(0.94, selected.x + 0.04), y: Math.min(0.94, selected.y + 0.04) };
    setTextLayers((prev) => [...prev, copy]);
    setSelectedLayerId(copy.id);
  };
  const addShapeLayer = (kind: ShapeLayer["kind"]) => {
    pushUndo();
    const layer: ShapeLayer = { id: makeId("shape"), kind, x: 0.5, y: 0.55, width: kind === "line" ? 0.5 : 0.34, height: kind === "line" ? 0.01 : 0.22, color: "#0F766E", opacity: 1 };
    setShapeLayers((prev) => [...prev, layer]);
    setSelectedShapeLayerId(layer.id);
    setSelectedLayerId(null);
    setSelectedImageLayerId(null);
  };
  const updateSelectedShapeLayer = (patch: Partial<ShapeLayer>) => {
    if (!selectedShapeLayerId) return;
    pushUndo();
    setShapeLayers((prev) => prev.map((layer) => layer.id === selectedShapeLayerId ? { ...layer, ...patch } : layer));
  };
  const handleCanvasPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (multiTouchActiveRef.current && !maskMode) return;
    const canvas = canvasRef.current; if (!canvas) return;
    if (maskMode) {
      const mask = maskCanvasRef.current; const preview = maskPreviewCanvasRef.current;
      if (!mask || !preview) return;
      const rect = canvas.getBoundingClientRect();
      const x = ((event.clientX - rect.left) / rect.width) * canvas.width;
      const y = ((event.clientY - rect.top) / rect.height) * canvas.height;
      const m = mask.getContext("2d"); const p = preview.getContext("2d");
      if (!m || !p) return;
      m.lineCap = "round"; m.lineJoin = "round"; m.strokeStyle = "#FFFFFF"; m.lineWidth = brushSize; m.beginPath(); m.moveTo(x, y); m.lineTo(x + 0.1, y + 0.1); m.stroke(); m.beginPath(); m.moveTo(x, y);
      p.lineCap = "round"; p.lineJoin = "round"; p.strokeStyle = "rgba(239,68,68,.55)"; p.lineWidth = brushSize; p.beginPath(); p.moveTo(x, y); p.lineTo(x + 0.1, y + 0.1); p.stroke(); p.beginPath(); p.moveTo(x, y);
      setIsPainting(true); setMaskHasMarks(true); canvas.setPointerCapture(event.pointerId); return;
    }
    const rect = canvas.getBoundingClientRect();
    const px = ((event.clientX - rect.left) / rect.width) * canvas.width;
    const py = ((event.clientY - rect.top) / rect.height) * canvas.height;
    const dims = FORMAT_DIMENSIONS[format];
    const shapeHit = [...shapeLayers].reverse().find((layer) => Math.abs(px - layer.x * dims.w) <= layer.width * dims.w / 2 + 12 && Math.abs(py - layer.y * dims.h) <= Math.max(18, layer.height * dims.h / 2 + 12));
    if (shapeHit) {
      pushUndo();
      setSelectedShapeLayerId(shapeHit.id); setSelectedLayerId(null); setSelectedImageLayerId(null);
      setDraggingShapeLayerId(shapeHit.id); canvas.setPointerCapture(event.pointerId); return;
    }
    const textHit = [...textLayers].reverse().find((layer) => Math.abs(px - layer.x * dims.w) < Math.max(100, layer.size * 3) && Math.abs(py - layer.y * dims.h) < Math.max(42, layer.size * 1.3));
    if (textHit) {
      pushUndo();
      setSelectedLayerId(textHit.id); setSelectedImageLayerId(null); setSelectedShapeLayerId(null);
      setDraggingLayerId(textHit.id); canvas.setPointerCapture(event.pointerId); return;
    }
    const imageHit = [...imageLayers].reverse().find((layer) => {
      const image = overlayImageCacheRef.current[layer.src];
      if (!image?.naturalWidth) return false;
      const width = layer.width * canvas.width;
      const height = width * image.naturalHeight / image.naturalWidth;
      return Math.abs(px - layer.x * canvas.width) <= width / 2 && Math.abs(py - layer.y * canvas.height) <= height / 2;
    });
    if (imageHit) {
      pushUndo();
      setSelectedImageLayerId(imageHit.id); setSelectedLayerId(null); setSelectedShapeLayerId(null);
      setDraggingImageLayerId(imageHit.id); canvas.setPointerCapture(event.pointerId); return;
    }
    setSelectedLayerId(null); setSelectedImageLayerId(null); setSelectedShapeLayerId(null);
  };
  const handleCanvasPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (multiTouchActiveRef.current && !maskMode) return;
    if (maskMode && isPainting) {
      const canvas = canvasRef.current; const mask = maskCanvasRef.current; const preview = maskPreviewCanvasRef.current;
      if (!canvas || !mask || !preview) return;
      const rect = canvas.getBoundingClientRect();
      const x = ((event.clientX - rect.left) / rect.width) * canvas.width;
      const y = ((event.clientY - rect.top) / rect.height) * canvas.height;
      const m = mask.getContext("2d"); const p = preview.getContext("2d");
      if (!m || !p) return;
      m.lineCap = "round"; m.lineJoin = "round"; m.strokeStyle = "#FFFFFF"; m.lineWidth = brushSize; m.lineTo(x, y); m.stroke(); m.beginPath(); m.moveTo(x, y);
      p.lineCap = "round"; p.lineJoin = "round"; p.strokeStyle = "rgba(239,68,68,.55)"; p.lineWidth = brushSize; p.lineTo(x, y); p.stroke(); p.beginPath(); p.moveTo(x, y);
      setMaskHasMarks(true); return;
    }
    if (!draggingLayerId && !draggingImageLayerId && !draggingShapeLayerId) return;
    const canvas = canvasRef.current; if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    let x = Math.max(0.02, Math.min(0.98, (event.clientX - rect.left) / rect.width));
    let y = Math.max(0.02, Math.min(0.98, (event.clientY - rect.top) / rect.height));
    if (snapToGrid) { x = Math.round(x / 0.02) * 0.02; y = Math.round(y / 0.02) * 0.02; if (Math.abs(x - 0.5) < 0.012) x = 0.5; if (Math.abs(y - 0.5) < 0.012) y = 0.5; }
    if (draggingImageLayerId) setImageLayers((prev) => prev.map((layer) => layer.id === draggingImageLayerId ? { ...layer, x, y } : layer));
    else if (draggingShapeLayerId) setShapeLayers((prev) => prev.map((layer) => layer.id === draggingShapeLayerId ? { ...layer, x, y } : layer));
    else setTextLayers((prev) => prev.map((layer) => layer.id === draggingLayerId ? { ...layer, x, y } : layer));
  };
  const handleCanvasPointerUp = () => { setIsPainting(false); setDraggingLayerId(null); setDraggingImageLayerId(null); setDraggingShapeLayerId(null); };

  const reorderSelectedLayer = (direction: "front" | "back") => {
    const move = <T extends { id: string }>(items: T[], id: string | null): T[] => {
      if (!id) return items;
      const index = items.findIndex((item) => item.id === id);
      const target = direction === "front" ? index + 1 : index - 1;
      if (index < 0 || target < 0 || target >= items.length) return items;
      const next = [...items];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    };
    pushUndo();
    if (selectedLayerId) setTextLayers((items) => move(items, selectedLayerId));
    else if (selectedImageLayerId) setImageLayers((items) => move(items, selectedImageLayerId));
    else if (selectedShapeLayerId) setShapeLayers((items) => move(items, selectedShapeLayerId));
  };

  useEffect(() => {
    const handleNudge = (event: KeyboardEvent) => {
      if (!selectedLayerId && !selectedImageLayerId && !selectedShapeLayerId) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(target.tagName))) return;
      const directions: Record<string, [number, number]> = {
        ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
      };
      const delta = directions[event.key];
      if (!delta) return;
      event.preventDefault();
      const step = event.shiftKey ? 0.01 : 0.002;
      pushUndo();
      if (selectedLayerId) setTextLayers((items) => items.map((item) => item.id === selectedLayerId ? { ...item, x: Math.max(0.02, Math.min(0.98, item.x + delta[0] * step)), y: Math.max(0.02, Math.min(0.98, item.y + delta[1] * step)) } : item));
      else if (selectedImageLayerId) setImageLayers((items) => items.map((item) => item.id === selectedImageLayerId ? { ...item, x: Math.max(0.02, Math.min(0.98, item.x + delta[0] * step)), y: Math.max(0.02, Math.min(0.98, item.y + delta[1] * step)) } : item));
      else if (selectedShapeLayerId) setShapeLayers((items) => items.map((item) => item.id === selectedShapeLayerId ? { ...item, x: Math.max(0.02, Math.min(0.98, item.x + delta[0] * step)), y: Math.max(0.02, Math.min(0.98, item.y + delta[1] * step)) } : item));
    };
    window.addEventListener("keydown", handleNudge);
    return () => window.removeEventListener("keydown", handleNudge);
  }, [selectedLayerId, selectedImageLayerId, selectedShapeLayerId]);

  const zoomToFit = () => setZoom(100);

  const getTouchMetrics = (touches: React.TouchList) => {
    const first = touches[0];
    const second = touches[1];
    if (!first || !second) return null;
    return {
      distance: Math.hypot(second.clientX - first.clientX, second.clientY - first.clientY),
      centerX: (first.clientX + second.clientX) / 2,
      centerY: (first.clientY + second.clientY) / 2,
    };
  };

  const handleWorkspaceTouchStart = (event: React.TouchEvent<HTMLDivElement>) => {
    if (event.touches.length < 2) return;
    const metrics = getTouchMetrics(event.touches);
    if (!metrics) return;
    multiTouchActiveRef.current = true;
    touchGestureRef.current = metrics;
  };

  const handleWorkspaceTouchMove = (event: React.TouchEvent<HTMLDivElement>) => {
    if (event.touches.length < 2) return;
    const metrics = getTouchMetrics(event.touches);
    const previous = touchGestureRef.current;
    const viewport = workspaceViewportRef.current;
    if (!metrics || !previous || !viewport) return;
    event.preventDefault();
    if (previous.distance > 0) {
      const ratio = metrics.distance / previous.distance;
      if (Number.isFinite(ratio) && Math.abs(ratio - 1) > 0.002) {
        setZoom((current) => Math.max(25, Math.min(300, Math.round(current * ratio))));
      }
    }
    viewport.scrollLeft -= metrics.centerX - previous.centerX;
    viewport.scrollTop -= metrics.centerY - previous.centerY;
    touchGestureRef.current = metrics;
  };

  const handleWorkspaceTouchEnd = (event: React.TouchEvent<HTMLDivElement>) => {
    if (event.touches.length < 2) {
      touchGestureRef.current = null;
      multiTouchActiveRef.current = false;
    }
  };

  const handleAddImageLayer = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      if (!file.type.startsWith("image/")) throw new Error("Format invalide");
      pushUndo();
      const compressed = await compressImageToWebp(file, 1400, 0.88);
      const layer: ImageLayer = { id: makeId("image"), src: compressed.dataUrl, x: 0.5, y: 0.5, width: 0.48, rotation: 0, opacity: 1 };
      setImageLayers((prev) => [...prev, layer]);
      setSelectedImageLayerId(layer.id);
      setSelectedLayerId(null);
    } catch {
      setSaveNotice("Impossible d’importer cette image. Essayez un JPG, PNG ou WebP.");
    }
    event.target.value = "";
  };

  const updateSelectedImageLayer = (patch: Partial<ImageLayer>) => {
    if (!selectedImageLayerId) return;
    pushUndo();
    setImageLayers((prev) => prev.map((layer) => layer.id === selectedImageLayerId ? { ...layer, ...patch } : layer));
  };

  const duplicateSelectedImageLayer = () => {
    const selected = imageLayers.find((layer) => layer.id === selectedImageLayerId);
    if (!selected) return;
    pushUndo();
    const copy = { ...selected, id: makeId("image"), x: Math.min(0.92, selected.x + 0.06), y: Math.min(0.92, selected.y + 0.06) };
    setImageLayers((prev) => [...prev, copy]);
    setSelectedImageLayerId(copy.id);
  };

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


  const handleImportImageForEditing = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageEditError(null);
    try {
      if (!file.type.startsWith("image/") || file.size > 12 * 1024 * 1024) throw new Error("Choisis une image JPG, PNG ou WebP de moins de 12 Mo.");
      const compressed = await compressImageToWebp(file, 1400, 0.9);
      pushUndo();
      setBgUrl(compressed.dataUrl);
      setMockupFrame("none");
      setTitle(""); setSubtitle(""); setBadgeText(""); setFooterText("");
      setTextLayers([]); setImageLayers([]); setShapeLayers([]);
      setSelectedLayerId(null); setSelectedImageLayerId(null); setSelectedShapeLayerId(null);
      setMaskMode(false); setMaskHasMarks(false); setOcrText(""); clearRemovalMask();
      const ratio = compressed.width / compressed.height;
      const choices = [{ id: "3:4" as const, r: .75 }, { id: "1:1" as const, r: 1 }, { id: "9:16" as const, r: .5625 }, { id: "16:9" as const, r: 16/9 }];
      choices.sort((a,b)=>Math.abs(a.r-ratio)-Math.abs(b.r-ratio));
      setFormat(choices[0].id);
      setScrim(0);
      setSaveNotice("Image importée. Sélectionne les zones de texte à retirer.");
    } catch (err) {
      setImageEditError(err instanceof Error ? err.message : "Impossible d'importer cette image.");
    }
    e.target.value = "";
  };

  const clearRemovalMask = () => {
    const mask = maskCanvasRef.current; const preview = maskPreviewCanvasRef.current;
    if (mask) { const ctx = mask.getContext("2d"); if (ctx) { ctx.fillStyle = "#000000"; ctx.fillRect(0, 0, mask.width, mask.height); } }
    if (preview) preview.getContext("2d")?.clearRect(0, 0, preview.width, preview.height);
    setMaskHasMarks(false);
  };

  const prepareImageForReconstruction = async (): Promise<string> => {
    if (!bgUrl) throw new Error("Importe d'abord une image.");
    const image = new Image();
    await new Promise<void>((resolve, reject) => { image.onload = () => resolve(); image.onerror = () => reject(new Error("Impossible de lire l'image importée.")); image.src = bgUrl; });
    const dims = FORMAT_DIMENSIONS[format];
    const source = document.createElement("canvas"); source.width = dims.w; source.height = dims.h;
    const ctx = source.getContext("2d"); if (!ctx) throw new Error("Canvas non disponible.");
    const scale = Math.max(dims.w / image.naturalWidth, dims.h / image.naturalHeight);
    const width = image.naturalWidth * scale; const height = image.naturalHeight * scale;
    ctx.drawImage(image, (dims.w - width) / 2, (dims.h - height) / 2, width, height);
    return source.toDataURL("image/png");
  };

  const handleReadImageText = async () => {
    if (!bgUrl || ocrLoading) return;
    setOcrLoading(true); setImageEditError(null);
    try {
      const result = await readImageText(await prepareImageForReconstruction());
      setOcrText(result.text);
      if (result.wallet) onWalletUpdate(result.wallet);
    }
    catch (err) { setImageEditError(err instanceof Error ? err.message : "Lecture du texte impossible."); }
    finally { setOcrLoading(false); }
  };

  const addRecognizedTextLayer = () => {
    const lines = ocrText.split(/\n+/).map((line) => line.trim()).filter(Boolean).slice(0, 16);
    if (!lines.length) return;
    pushUndo();
    const layers = lines.map((text, index): TextLayer => ({
      id: makeId("layer"), text, x: 0.5, y: Math.min(0.9, 0.28 + index * 0.055),
      size: 34, color: "#FFFFFF", weight: "700", align: "center",
      fontFamily: "Plus Jakarta Sans", italic: false, outlineColor: "#101828", outlineWidth: 2,
    }));
    setTextLayers((prev) => [...prev, ...layers]); setSelectedLayerId(layers[0].id); setMaskMode(false);
  };

  const handleReconstructImage = async () => {
    if (!maskHasMarks || inpaintLoading || maskMode) return;
    setInpaintLoading(true); setImageEditError(null); setInpaintStatus("Préparation du moteur local…");
    try {
      const image = await prepareImageForReconstruction();
      const mask = maskCanvasRef.current;
      if (!mask) throw new Error("Masque de sélection indisponible.");
      const result = await reconstructImageLocally(image, mask.toDataURL("image/png"), setInpaintStatus);
      pushUndo();
      setBgUrl(result);
      setMaskMode(false); clearRemovalMask();
      setSaveNotice("Fond reconstruit sur cet appareil. Ajoute tes nouveaux textes comme calques modifiables.");
    } catch (err) { setImageEditError(err instanceof Error ? err.message : "La reconstruction locale a échoué."); }
    finally { setInpaintLoading(false); setInpaintStatus(""); }
  };

  const handleExportPng = () => {
    if (renderPendingRef.current) { setSaveNotice("Image en cours de chargement ou indisponible. Réessaie après son chargement."); return; }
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
    if (renderPendingRef.current) { setSaveNotice("Image en cours de chargement ou indisponible."); return; }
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
      const expanded = expandVisualPrompt(aiPrompt);
      const res = await generateAiImage({
        prompt: expanded.prompt,
        aspectRatio: aiRatio,
        sourceImageBase64: sourceImgBase64,
        sourceMimeType: sourceImgMime,
      });
      if (res.wallet) onWalletUpdate(res.wallet);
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
    <div className="w-full min-w-0 space-y-4 sm:space-y-6">
      {/* Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#EFF1F5] rounded-lg">
          <button
            onClick={() => setTab("editor")}
            className={`px-3.5 py-1.5 rounded-md text-[13px] font-medium whitespace-nowrap cursor-pointer ${
              tab === "editor" ? "bg-white text-[#101828] shadow-sm" : "text-[#475467]"
            }`}
          >
            Création graphique
          </button>
          <button
            onClick={() => setTab("ai")}
            title="Ouvrir l’atelier de génération d’images"
            className={`px-3.5 py-1.5 rounded-md text-[13px] font-medium whitespace-nowrap ${
              tab === "ai" ? "bg-white text-[#101828] shadow-sm" : "text-[#475467]"
            } cursor-pointer`}
          >
            Génération IA
          </button>
          <button
            onClick={() => setTab("gallery")}
            className={`px-3.5 py-1.5 rounded-md text-[13px] font-medium whitespace-nowrap cursor-pointer ${
              tab === "gallery" ? "bg-white text-[#101828] shadow-sm" : "text-[#475467]"
            }`}
          >
            Bibliothèque ({assets.length})
          </button>
        </div>

        <button
          onClick={onGoToBilling}
          className="text-[12.5px] text-[#475467] hover:text-[#0F766E] tabular-nums cursor-pointer"
        >
          {wallet?.imageAiEnabled
            ? <>Portefeuille image : <strong>{wallet.image.total}</strong> crédit(s)</>
            : "IA texte et image · mode test gratuit"}
        </button>
      </div>

      {/* TAB 1: DETERMINISTIC CANVAS EDITOR & MOCKUP STUDIO */}
      {tab === "editor" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 xl:gap-7 items-start">
          {/* Controls */}
          <div className="order-2 lg:order-1 lg:col-span-3 bg-white border border-[#E4E7EC] rounded-2xl p-3 sm:p-4 space-y-4 text-[13px] shadow-sm lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto">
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

            <div className="grid grid-cols-4 gap-1" role="group" aria-label="Outils de création">
              {([["text", Type, "Texte"], ["objects", Shapes, "Objets"], ["background", PictureIcon, "Fond"], ["settings", SlidersHorizontal, "Réglages"]] as const).map(([id, Icon, label]) => (
                <button key={id} type="button" aria-pressed={tool === id} onClick={() => setTool(id)} className={`flex min-h-12 flex-col items-center justify-center gap-1 rounded-lg text-[10px] font-semibold ${tool === id ? "bg-[#DDF5EF] text-[#087568]" : "bg-[#F2F4F7] text-[#475467]"}`}><Icon className="h-4 w-4" />{label}</button>
              ))}
            </div>
            <div hidden={tool !== "text"}>
            <section className="rounded-xl border border-[#E4E7EC] bg-[#F8FAFC] p-3 space-y-3">
              <div className="flex items-center justify-between gap-2"><div><p className="text-[12px] font-semibold text-[#101828]">Mes éléments texte</p><p className="text-[11px] text-[#667085]">Ajoutez et déplacez vos textes.</p></div><button type="button" onClick={addTextLayer} className="h-9 px-3 rounded-lg bg-[#0F766E] text-white text-[12px] font-semibold">+ Ajouter</button></div>
              <section className="rounded-lg border border-[#E4E7EC] bg-white/70 p-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2"><span className="text-[11px] font-semibold text-[#475467]">Formes et traits</span><div className="flex gap-1"><button type="button" onClick={() => addShapeLayer("rectangle")} className="h-7 px-2 rounded border text-[10px]">Rectangle</button><button type="button" onClick={() => addShapeLayer("circle")} className="h-7 px-2 rounded border text-[10px]">Cercle</button><button type="button" onClick={() => addShapeLayer("line")} className="h-7 px-2 rounded border text-[10px]">Ligne</button></div></div>
                {shapeLayers.map((shape, index) => <div key={shape.id} className={selectedShapeLayerId === shape.id ? "rounded-lg border border-[#0F766E] p-2 space-y-2" : "rounded-lg border border-[#E4E7EC] p-2"}>
                  <button type="button" onClick={() => { setSelectedShapeLayerId(shape.id); setSelectedLayerId(null); setSelectedImageLayerId(null); }} className="text-[11px] font-medium">Forme {index + 1} · {shape.kind === "rectangle" ? "Rectangle" : shape.kind === "circle" ? "Cercle" : "Ligne"}</button>
                  {selectedShapeLayerId === shape.id && <><div className="grid grid-cols-2 gap-2"><label className="text-[10px] text-[#667085]">Largeur<input type="range" min="5" max="90" value={Math.round(shape.width * 100)} onChange={(e) => updateSelectedShapeLayer({ width: Number(e.target.value) / 100 })} className="w-full accent-[#0F766E]" /></label><label className="text-[10px] text-[#667085]">Hauteur<input type="range" min="1" max="70" value={Math.max(1, Math.round(shape.height * 100))} onChange={(e) => updateSelectedShapeLayer({ height: Number(e.target.value) / 100 })} className="w-full accent-[#0F766E]" /></label></div><div className="grid grid-cols-2 gap-2"><label className="text-[10px] text-[#667085]">Couleur<input type="color" value={shape.color} onChange={(e) => updateSelectedShapeLayer({ color: e.target.value })} className="block h-8 w-full" /></label><label className="text-[10px] text-[#667085]">Opacité<input type="range" min="10" max="100" value={Math.round(shape.opacity * 100)} onChange={(e) => updateSelectedShapeLayer({ opacity: Number(e.target.value) / 100 })} className="w-full accent-[#0F766E]" /></label></div><div className="flex flex-wrap gap-2"><button type="button" onClick={() => reorderSelectedLayer("back")} className="h-7 px-2 rounded border text-[10px]">Reculer</button><button type="button" onClick={() => reorderSelectedLayer("front")} className="h-7 px-2 rounded border text-[10px]">Avancer</button><button type="button" onClick={() => { pushUndo(); setShapeLayers((prev) => prev.filter((item) => item.id !== shape.id)); setSelectedShapeLayerId(null); }} className="h-7 px-2 rounded border border-red-200 text-red-700 text-[10px]">Supprimer la forme</button></div></>}
                </div>)}
              </section>
              {textLayers.map((layer, index) => <div key={layer.id} className={`rounded-lg border p-2.5 space-y-2 ${selectedLayerId === layer.id ? "border-[#0F766E] bg-white" : "border-[#E4E7EC] bg-white/70"}`}>
                <button type="button" onClick={() => setSelectedLayerId(layer.id)} className="text-left text-[11px] font-semibold text-[#475467]">Calque {index + 1}</button>
                {selectedLayerId === layer.id && <>
                  <textarea rows={2} value={layer.text} onChange={(e) => updateSelectedLayer({ text: e.target.value })} aria-label="Texte du calque" className="w-full rounded-lg border border-[#D0D5DD] p-2 text-[13px]" />
                  <div className="grid grid-cols-2 gap-2">
                    <label className="text-[10px] text-[#667085]">Taille · {layer.size}px<input type="range" min="16" max="110" value={layer.size} onChange={(e) => updateSelectedLayer({ size: Number(e.target.value) })} className="w-full accent-[#0F766E]" /></label>
                    <label className="text-[10px] text-[#667085]">Couleur du texte<input type="color" value={layer.color} onChange={(e) => updateSelectedLayer({ color: e.target.value })} className="block h-8 w-full rounded border border-[#D0D5DD]" /></label>
                    <label className="text-[10px] text-[#667085]">Police<select value={layer.fontFamily} onChange={(e) => updateSelectedLayer({ fontFamily: e.target.value as TextFont })} className="mt-1 h-9 w-full rounded-lg border border-[#D0D5DD] bg-white px-2"><option value="Plus Jakarta Sans">Moderne</option><option value="DM Sans">Simple</option><option value="Georgia">Élégante</option><option value="Arial">Classique</option><option value="Impact">Impact</option></select></label>
                    <label className="text-[10px] text-[#667085]">Contour<input type="color" value={layer.outlineColor} onChange={(e) => updateSelectedLayer({ outlineColor: e.target.value, outlineWidth: layer.outlineWidth || 2 })} className="mt-1 block h-8 w-full rounded border border-[#D0D5DD]" /></label>
                  </div>
                  <label className="block text-[10px] text-[#667085]">Épaisseur du contour · {layer.outlineWidth}px<input type="range" min="0" max="8" value={layer.outlineWidth} onChange={(e) => updateSelectedLayer({ outlineWidth: Number(e.target.value) })} className="w-full accent-[#0F766E]" /></label>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => updateSelectedLayer({ weight: layer.weight === "700" ? "400" : "700" })} className="h-8 px-3 rounded-lg border text-[11px]">{layer.weight === "700" ? "Gras" : "Normal"}</button>
                    <button type="button" onClick={() => updateSelectedLayer({ italic: !layer.italic })} className="h-8 px-3 rounded-lg border text-[11px]">{layer.italic ? "Italique activé" : "Italique"}</button>
                    <button type="button" onClick={() => updateSelectedLayer({ align: layer.align === "left" ? "center" : layer.align === "center" ? "right" : "left" })} className="h-8 px-3 rounded-lg border text-[11px]">Alignement : {layer.align}</button>
                    <button type="button" onClick={() => reorderSelectedLayer("back")} className="h-8 px-3 rounded-lg border text-[11px]">Reculer</button><button type="button" onClick={() => reorderSelectedLayer("front")} className="h-8 px-3 rounded-lg border text-[11px]">Avancer</button><button type="button" onClick={duplicateSelectedLayer} className="h-8 px-3 rounded-lg border text-[11px]">Dupliquer</button>
                    <button type="button" onClick={() => { pushUndo(); setTextLayers((prev) => prev.filter((item) => item.id !== layer.id)); setSelectedLayerId(null); }} className="h-8 px-3 rounded-lg border border-red-200 text-red-700 text-[11px]">Supprimer</button>
                  </div>
                </>}
              </div>)}
              <div className="rounded-lg border border-[#E4E7EC] bg-white p-2.5 space-y-2"><p className="text-[11px] font-semibold text-[#475467]">Précision du placement</p><p className="text-[10px] leading-4 text-[#667085]">La grille aide à aligner les éléments. Pince deux doigts pour zoomer, déplace deux doigts pour naviguer. Flèches du clavier : déplacement précis (Maj + flèche : pas plus grand). Les boutons Avancer / Reculer règlent l’ordre des calques. La grille reste une aide visuelle, jamais exportée.</p><label className="flex items-center justify-between text-[11px] text-[#475467]"><span>Alignement automatique</span><input type="checkbox" checked={snapToGrid} onChange={(e) => setSnapToGrid(e.target.checked)} className="h-4 w-4 accent-[#0F766E]" /></label></div>
            </section>

            </div>
            <div hidden={tool !== "objects"}>
            <section className="rounded-xl border border-[#C8DDD6] bg-[#F2FAF7] p-3 space-y-3">
              <div><p className="text-[12px] font-semibold text-[#102B2A]">Reconstruction intelligente du fond</p><p className="mt-1 text-[11px] leading-5 text-[#52635D]">Active le pinceau puis peins sur les textes à retirer. Les zones rouges seront reconstruites par IA ; le reste de l'image est préservé autant que possible.</p></div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => { setMaskMode(v => !v); setImageEditError(null); }} disabled={!bgUrl || inpaintLoading} className={`h-9 rounded-lg px-3 text-[11px] font-semibold ${maskMode ? "bg-[#B42318] text-white" : "bg-[#102B2A] text-white"}`}>{maskMode ? "Terminer la sélection" : "Pinceau · sélectionner le texte"}</button>
                <button type="button" onClick={clearRemovalMask} disabled={!maskHasMarks || inpaintLoading} className="h-9 rounded-lg border border-[#D0D5DD] bg-white px-3 text-[11px]">Effacer le masque</button>
              </div>
              {maskMode && <label className="block text-[11px] text-[#52635D]">Taille du pinceau · {brushSize}px<input type="range" min="12" max="90" step="2" value={brushSize} onChange={e => setBrushSize(Number(e.target.value))} className="mt-1 w-full accent-[#0F766E]" /></label>}
              <button type="button" onClick={handleReconstructImage} disabled={!maskHasMarks || inpaintLoading || maskMode} className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#0F766E] px-3 text-[12px] font-semibold text-white disabled:opacity-40">{inpaintLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}{inpaintLoading ? (inpaintStatus || "Reconstruction locale…") : "Reconstruire le fond sur cet appareil"}</button>
              <p className="text-[10px] leading-4 text-[#52635D]">Moteur LaMa exécuté directement sur ton appareil. Aucun envoi de l’image à un serveur et aucun coût par reconstruction. Le premier chargement télécharge le modèle (environ 37 Mo), ensuite il est mis en cache sur cet appareil.</p>
              <div className="border-t border-[#D7E9E1] pt-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-[11px] font-semibold text-[#102B2A]">Lecture du texte par IA</p><p className="text-[10px] text-[#667085]">Transcris les textes visibles pour les réécrire facilement. Utilise le quota gratuit Workers AI disponible et peut être temporairement indisponible si ce quota est épuisé.</p></div><button type="button" onClick={handleReadImageText} disabled={!bgUrl || ocrLoading} className="h-8 rounded-lg border border-[#B7D7CC] bg-white px-3 text-[10px] font-semibold text-[#087568]">{ocrLoading ? "Lecture…" : "Lire les textes"}</button></div>
                {ocrText && <><textarea value={ocrText} onChange={e => setOcrText(e.target.value)} rows={4} className="w-full rounded-lg border border-[#D0D5DD] bg-white p-2 text-[12px]" /><button type="button" onClick={addRecognizedTextLayer} className="h-8 rounded-lg border border-[#B7D7CC] bg-white px-3 text-[10px] font-semibold text-[#087568]">Ajouter chaque ligne comme calque modifiable</button></>}
              </div>
              {imageEditError && <p className="rounded-lg border border-red-200 bg-red-50 p-2 text-[11px] text-red-700">{imageEditError}</p>}
            </section>
            </div>
            <div hidden={tool !== "settings"}>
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

            </div>
            <div hidden={tool !== "background"}>
            <div className="space-y-1.5">
              <span className="text-[#475467] block">Arrière-plan prédéfini ou image</span>
              <label className="flex min-h-10 items-center justify-center gap-2 rounded-lg border border-[#0F766E] bg-[#F0FDFA] px-3 text-[12px] font-semibold text-[#0F766E] cursor-pointer"><Upload className="h-4 w-4" /> Importer une image IA à modifier<input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={handleImportImageForEditing} /></label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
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
                    className={`overflow-hidden rounded-xl border p-1.5 text-left text-[11.5px] cursor-pointer ${
                      bgUrl === tpl.url && (!tpl.color || bgColor === tpl.color)
                        ? "border-[#0F766E] bg-[#F0FDFA] text-[#0F766E] font-medium"
                        : "border-[#E4E7EC] text-[#475467] hover:text-[#101828]"
                    }`}
                  >
                    <><div className="h-16 sm:h-20 rounded-lg overflow-hidden bg-[#E7ECEA] flex items-center justify-center">{tpl.url ? <img src={tpl.url} alt="" className="w-full h-full object-cover" /> : <div className="w-full h-full" style={{ backgroundColor: tpl.color }} />}</div><span className="block px-1 pt-1.5 pb-0.5 font-medium truncate">{tpl.label}</span></>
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

            <section className="rounded-xl border border-[#E4E7EC] bg-[#F8FAFC] p-3 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div><p className="text-[12px] font-semibold text-[#101828]">Mes images et objets</p><p className="text-[11px] text-[#667085]">Ajoutez une photo, puis déplacez-la sur le visuel.</p></div>
                <label className="h-9 px-3 rounded-lg bg-[#0F766E] text-white text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"><Upload className="w-3.5 h-3.5" /> Ajouter<input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={handleAddImageLayer} /></label>
              </div>
              {imageLayers.length === 0 && <p className="text-[11px] text-[#667085] rounded-lg border border-dashed border-[#D0D5DD] p-3 text-center">Aucune image ajoutée pour le moment.</p>}
              {imageLayers.map((layer, index) => <div key={layer.id} className={selectedImageLayerId === layer.id ? "rounded-lg border border-[#0F766E] bg-white p-2.5 space-y-2" : "rounded-lg border border-[#E4E7EC] bg-white/70 p-2.5 space-y-2"}>
                <button type="button" onClick={() => { setSelectedImageLayerId(layer.id); setSelectedLayerId(null); }} className="text-left text-[11px] font-semibold text-[#475467]">Image {index + 1}</button>
                {selectedImageLayerId === layer.id && <>
                  <label className="block text-[10px] text-[#667085]">Taille · {Math.round(layer.width * 100)}%<input type="range" min="10" max="90" value={Math.round(layer.width * 100)} onChange={(e) => updateSelectedImageLayer({ width: Number(e.target.value) / 100 })} className="w-full accent-[#0F766E]" /></label>
                  <label className="block text-[10px] text-[#667085]">Rotation · {layer.rotation}°<input type="range" min="-180" max="180" value={layer.rotation} onChange={(e) => updateSelectedImageLayer({ rotation: Number(e.target.value) })} className="w-full accent-[#0F766E]" /></label>
                  <label className="block text-[10px] text-[#667085]">Opacité · {Math.round(layer.opacity * 100)}%<input type="range" min="10" max="100" value={Math.round(layer.opacity * 100)} onChange={(e) => updateSelectedImageLayer({ opacity: Number(e.target.value) / 100 })} className="w-full accent-[#0F766E]" /></label>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => reorderSelectedLayer("back")} className="h-8 px-3 rounded-lg border text-[11px]">Reculer</button><button type="button" onClick={() => reorderSelectedLayer("front")} className="h-8 px-3 rounded-lg border text-[11px]">Avancer</button><button type="button" onClick={duplicateSelectedImageLayer} className="h-8 px-3 rounded-lg border text-[11px]">Dupliquer</button>
                    <button type="button" onClick={() => { pushUndo(); setImageLayers((prev) => prev.filter((item) => item.id !== layer.id)); setSelectedImageLayerId(null); }} className="h-8 px-3 rounded-lg border border-red-200 text-red-700 text-[11px]">Supprimer</button>
                  </div>
                </>}
              </div>)}
            </section>

            </div>
            <div hidden={tool !== "settings"}>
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

            </div>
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

          {/* Espace de création graphique */}
          <div className="order-1 lg:order-2 lg:col-span-9 min-w-0 rounded-2xl border border-[#DDE3EA] bg-[#E9EDF2] shadow-inner overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D7DDE5] bg-white px-3 py-2.5">
              <div className="text-[12px] font-semibold text-[#344054]">▦ Toile de création <span className="hidden sm:inline text-[10px] font-normal text-[#98A2B3]">· {FORMAT_DIMENSIONS[format].w} × {FORMAT_DIMENSIONS[format].h}</span></div>
              <div className="flex items-center gap-1.5">
                <button type="button" onClick={() => setZoom(v => Math.max(25, v - 10))} aria-label="Dézoomer" className="h-8 w-8 rounded-lg border bg-white text-lg">−</button>
                <span className="min-w-[3rem] text-center text-[11px] font-semibold tabular-nums">{zoom}%</span>
                <button type="button" onClick={() => setZoom(v => Math.min(300, v + 10))} aria-label="Zoomer" className="h-8 w-8 rounded-lg border bg-white text-lg">+</button>
                <button type="button" onClick={zoomToFit} className="h-8 rounded-lg border bg-white px-2 text-[10px]">Ajuster</button>
                <button type="button" onClick={() => setShowGrid(v => !v)} className="h-8 rounded-lg border bg-white px-2 text-[10px]">{showGrid ? "Grille ✓" : "Grille"}</button>
              </div>
            </div>
            <div
              ref={workspaceViewportRef}
              className="relative h-[min(72vh,820px)] min-h-[340px] overflow-auto p-4 sm:p-6"
              onTouchStart={handleWorkspaceTouchStart}
              onTouchMove={handleWorkspaceTouchMove}
              onTouchEnd={handleWorkspaceTouchEnd}
              onTouchCancel={handleWorkspaceTouchEnd}
              style={{ touchAction: "none", backgroundColor: "#F4F6F8", backgroundImage: "radial-gradient(#B8C3CE 1px, transparent 1px)", backgroundSize: "20px 20px" }}
            >
              <div className="relative mx-auto flex min-h-full w-full items-center justify-center">
                <div className="relative shrink-0" style={{ width: `${zoom}%`, maxWidth: zoom <= 100 ? "100%" : "none" }}>
                  <canvas ref={canvasRef} aria-label="Plan de travail. Faites glisser les éléments pour les déplacer." onPointerDown={handleCanvasPointerDown} onPointerMove={handleCanvasPointerMove} onPointerUp={handleCanvasPointerUp} onPointerCancel={handleCanvasPointerUp} style={{ display: "block", width: "100%", height: "auto", touchAction: "none", cursor: maskMode ? "crosshair" : "grab" }} className="shadow-[0_18px_55px_rgba(16,24,40,0.18)] ring-1 ring-black/5" />
                  {showGrid && <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-10 rounded-xl" style={{ backgroundImage: "linear-gradient(rgba(15,118,110,.30) 1px, transparent 1px), linear-gradient(90deg, rgba(15,118,110,.30) 1px, transparent 1px)", backgroundSize: "24px 24px", mixBlendMode: "multiply" }} />}
                  <canvas ref={maskPreviewCanvasRef} aria-hidden="true" className="pointer-events-none absolute inset-0 z-20 h-full w-full rounded-xl" />
                </div>
              </div>
            </div>
            <div className="border-t border-[#D7DDE5] bg-white px-3 py-2 text-[10px] text-[#667085]">{snapToGrid ? "Alignement magnétique activé" : "Placement libre"} · Pincement à deux doigts : zoom · Glissement à deux doigts : déplacement · Grille non exportée.</div>
          </div>
        </div>
      )}

      {/* TAB 2: AI IMAGE GENERATION */}
      {tab === "ai" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6 bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-4 text-[13.5px]">
            <div>
              <h2 className="text-[16px] font-semibold text-[#101828]">
                Générer un visuel avec l'IA
              </h2>
              <p className="mt-1 text-[13px] text-[#475467]">
                L'IA génère uniquement l'illustration et le décor : aucun texte, titre, chiffre, logo ou filigrane. Ajoutez vous-même vos textes ensuite, bloc par bloc, dans l'éditeur classique. Mode test gratuit : quota limité à 2 images toutes les 10 minutes.
              </p>
            </div>

            <label className="block space-y-1">
              <span className="text-[#475467]">Décris le visuel à créer</span>
              <textarea
                rows={4}
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder="Ex. : Décor studio moderne vert émeraude et bois clair, ambiance business africaine, lumière naturelle douce, composition élégante avec un espace dégagé pour ajouter mon titre ensuite. Sans aucun texte."
                className="w-full p-3 rounded-lg border border-[#D0D5DD]"
              />
            </label>
            <div className="space-y-2">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-[#667085]">Commandes rapides</span>
              <div className="flex flex-wrap gap-2">
                {VISUAL_COMMANDS.map((command) => (
                  <button key={command.code} type="button"
                    onClick={() => setAiPrompt((current) => current ? current.trim() + "\n" + command.code : command.code)}
                    className="min-h-9 rounded-full border border-[#D0E7E0] bg-[#F4FAF7] px-3 py-1.5 text-[11px] font-semibold text-[#087568]"
                    title={command.instruction}>
                    {command.code}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-[#667085]">Combine plusieurs commandes avec ta description. Elles sont automatiquement transformées en consignes IA.</p>
            </div>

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

              <div className="space-y-1 rounded-lg border border-dashed border-[#E4E7EC] bg-[#F8FAFC] px-3 py-2 text-[11.5px] text-[#667085]">
                L'IA produit le visuel sans écriture. Tu ajoutes ensuite titres, sous-titres et prix toi-même dans l'éditeur. La retouche d'une photo importée n'est pas encore disponible.
              </div>
            </div>



            <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
              <span className="text-[12.5px] text-[#667085] tabular-nums">
                Coût : <strong>25 quotas par génération</strong>
              </span>
              <button
                onClick={handleGenerateAiImage}
                disabled={aiLoading || !aiPrompt.trim() || !wallet?.imageAiEnabled}
                className="h-10 px-5 rounded-lg bg-[#0F766E] hover:bg-[#0D9488] disabled:opacity-45 text-white text-[13px] font-medium inline-flex items-center gap-2 cursor-pointer"
              >
                {aiLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Générer</span>
              </button>
            </div>
            {!wallet?.imageAiEnabled && (
              <button type="button" onClick={onGoToBilling} className="w-full rounded-lg border border-[#D0D5DD] bg-[#F8FAFC] px-3 py-2 text-[12px] font-medium text-[#344054]">
                Consulter les quotas IA
              </button>
            )}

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
                Votre visuel IA apparaîtra ici. Chaque génération coûte 25 quotas. Aucun quota n'est conservé si le moteur échoue.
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
