const MODEL_URL = "https://huggingface.co/othytenk/lama-int4-int8/resolve/b52ebb642126086fe3da1524a3b1d7629ae4c6a9/lama_int4_int8_r4.onnx";
const MODEL_CACHE = "chariows-lama-model-v1";
const MODEL_KEY = new Request(MODEL_URL);
let runtimeSession: any = null;
let runtimeOrt: any = null;
let runtimeKind: "webgpu" | "wasm" | null = null;
let sessionPromise: Promise<{ ort: any; session: any; kind: "webgpu" | "wasm" }> | null = null;
const ORT_BASE = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.30.0/dist/";
async function loadOrtRuntime(webgpu: boolean): Promise<any> {
  const url = webgpu
    ? "https://esm.sh/onnxruntime-web@1.30.0/webgpu"
    : "https://esm.sh/onnxruntime-web@1.30.0";
  const runtime = await import(/* @vite-ignore */ url) as any;
  if (runtime.env?.wasm) runtime.env.wasm.wasmPaths = ORT_BASE;
  return runtime;
}

async function getModelBuffer(onStatus: (status: string) => void): Promise<ArrayBuffer> {
  if ("caches" in window) {
    const cache = await caches.open(MODEL_CACHE);
    const cached = await cache.match(MODEL_KEY);
    if (cached) { onStatus("Modèle local prêt…"); return cached.arrayBuffer(); }
    onStatus("Téléchargement du modèle LaMa (environ 37 Mo)…");
    const response = await fetch(MODEL_URL);
    if (!response.ok) throw new Error("Téléchargement du moteur impossible. Vérifie ta connexion puis réessaie.");
    const clone = response.clone();
    const buffer = await response.arrayBuffer();
    try { await cache.put(MODEL_KEY, clone); } catch { /* Storage quota: use this download for the current session. */ }
    return buffer;
  }
  onStatus("Téléchargement du modèle LaMa…");
  const response = await fetch(MODEL_URL);
  if (!response.ok) throw new Error("Téléchargement du moteur impossible.");
  return response.arrayBuffer();
}

async function getSession(onStatus: (status: string) => void) {
  if (runtimeSession && runtimeKind && runtimeOrt) return { ort: runtimeOrt, session: runtimeSession, kind: runtimeKind };
  if (sessionPromise) return sessionPromise;
  sessionPromise = (async () => {
    const model = await getModelBuffer(onStatus);
    onStatus("Initialisation du moteur IA local…");
    try {
      const ort = await loadOrtRuntime(true);
      const session = await ort.InferenceSession.create(model, {
        executionProviders: ["webgpu"],
        extra: { session: { disable_quant_qdq: "1" } },
        graphOptimizationLevel: "all",
      });
      runtimeSession = session; runtimeKind = "webgpu"; runtimeOrt = ort;
      return { ort, session, kind: "webgpu" as const };
    } catch {
      onStatus("GPU non compatible : activation du mode CPU…");
      const ort = await loadOrtRuntime(false);
      const session = await ort.InferenceSession.create(model, {
        executionProviders: ["wasm"],
        extra: { session: { disable_quant_qdq: "1" } },
        graphOptimizationLevel: "all",
      });
      runtimeSession = session; runtimeKind = "wasm"; runtimeOrt = ort;
      return { ort, session, kind: "wasm" as const };
    }
  })();
  try { return await sessionPromise; } catch (error) { sessionPromise = null; throw error; }
}

function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Image ou masque illisible."));
    image.src = dataUrl;
  });
}

export async function reconstructImageLocally(
  imageDataUrl: string,
  maskDataUrl: string,
  onStatus: (status: string) => void = () => undefined,
): Promise<string> {
  if (typeof window === "undefined" || typeof document === "undefined") throw new Error("La reconstruction locale nécessite un navigateur récent.");
  const [image, mask] = await Promise.all([loadImage(imageDataUrl), loadImage(maskDataUrl)]);
  const width = image.naturalWidth;
  const height = image.naturalHeight;
  if (!width || !height || width * height > 3_000_000) throw new Error("Image trop grande pour le traitement local. Réimporte une image moins lourde.");
  const inputCanvas = document.createElement("canvas");
  inputCanvas.width = 512; inputCanvas.height = 512;
  const inputCtx = inputCanvas.getContext("2d", { willReadFrequently: true });
  if (!inputCtx) throw new Error("Canvas indisponible sur cet appareil.");
  inputCtx.drawImage(image, 0, 0, 512, 512);
  const pixels = inputCtx.getImageData(0, 0, 512, 512).data;
  const maskCanvas = document.createElement("canvas");
  maskCanvas.width = 512; maskCanvas.height = 512;
  const maskCtx = maskCanvas.getContext("2d", { willReadFrequently: true });
  if (!maskCtx) throw new Error("Masque indisponible.");
  maskCtx.drawImage(mask, 0, 0, 512, 512);
  const maskPixels = maskCtx.getImageData(0, 0, 512, 512).data;
  const rgb = new Float32Array(3 * 512 * 512);
  const maskData = new Float32Array(512 * 512);
  let marked = 0;
  for (let i = 0; i < 512 * 512; i++) {
    rgb[i] = pixels[i * 4] / 255;
    rgb[512 * 512 + i] = pixels[i * 4 + 1] / 255;
    rgb[2 * 512 * 512 + i] = pixels[i * 4 + 2] / 255;
    const selected = maskPixels[i * 4] > 8 || maskPixels[i * 4 + 1] > 8 || maskPixels[i * 4 + 2] > 8;
    maskData[i] = selected ? 1 : 0;
    if (selected) marked++;
  }
  if (!marked) throw new Error("Sélectionne d’abord les zones à reconstruire avec le pinceau.");
  onStatus("Préparation des pixels…");
  const { ort, session, kind } = await getSession(onStatus);
  onStatus(kind === "webgpu" ? "Reconstruction sur le GPU de ton appareil…" : "Reconstruction sur le processeur de ton appareil…");
  const feeds = {
    image: new ort.Tensor("float32", rgb, [1, 3, 512, 512]),
    mask: new ort.Tensor("float32", maskData, [1, 1, 512, 512]),
  };
  const results = await session.run(feeds);
  const output = results.output?.data as Float32Array | undefined;
  if (!output || output.length !== 3 * 512 * 512) throw new Error("Le moteur a renvoyé un résultat invalide.");
  const outCanvas = document.createElement("canvas");
  outCanvas.width = 512; outCanvas.height = 512;
  const outCtx = outCanvas.getContext("2d");
  if (!outCtx) throw new Error("Canvas de sortie indisponible.");
  const outPixels = outCtx.createImageData(512, 512);
  for (let i = 0; i < 512 * 512; i++) {
    outPixels.data[i * 4] = Math.max(0, Math.min(255, output[i]));
    outPixels.data[i * 4 + 1] = Math.max(0, Math.min(255, output[512 * 512 + i]));
    outPixels.data[i * 4 + 2] = Math.max(0, Math.min(255, output[2 * 512 * 512 + i]));
    outPixels.data[i * 4 + 3] = 255;
  }
  outCtx.putImageData(outPixels, 0, 0);
  const finalCanvas = document.createElement("canvas");
  finalCanvas.width = width; finalCanvas.height = height;
  const finalCtx = finalCanvas.getContext("2d");
  if (!finalCtx) throw new Error("Canvas final indisponible.");
  finalCtx.drawImage(image, 0, 0, width, height);
  const fillCanvas = document.createElement("canvas");
  fillCanvas.width = width; fillCanvas.height = height;
  const fillCtx = fillCanvas.getContext("2d");
  if (!fillCtx) throw new Error("Masque final indisponible.");
  fillCtx.drawImage(outCanvas, 0, 0, width, height);
  fillCtx.globalCompositeOperation = "destination-in";
  fillCtx.drawImage(mask, 0, 0, width, height);
  finalCtx.drawImage(fillCanvas, 0, 0);
  onStatus("Terminé.");
  return finalCanvas.toDataURL("image/png");
}
