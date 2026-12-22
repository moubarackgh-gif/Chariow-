import {
  actionErrorResponse,
  assertAiBillingReady,
  authenticateAiUser,
  costXofFromNeurons,
  finalizeAiOperation,
  getQuotaWalletState,
  reserveAiOperation,
  type AiEnvironment,
} from "../_shared/aiQuota";

interface Env extends AiEnvironment {}

const MODEL = "@cf/black-forest-labs/flux-1-schnell";
const DIMENSIONS: Record<string, [number, number]> = {
  "1:1": [512, 512],
  "3:4": [512, 682],
  "4:3": [682, 512],
  "9:16": [512, 910],
  "16:9": [910, 512],
};

function toBase64(value: any): string {
  if (typeof value === "string") {
    const cleaned = value.replace(/^data:image\/[^;]+;base64,/i, "").trim();
    return /^[A-Za-z0-9+/=]+$/.test(cleaned) ? cleaned : "";
  }
  const bytes = value instanceof Uint8Array
    ? value
    : value instanceof ArrayBuffer
      ? new Uint8Array(value)
      : ArrayBuffer.isView(value)
        ? new Uint8Array(value.buffer, value.byteOffset, value.byteLength)
        : null;
  if (!bytes?.length) return "";
  let binary = "";
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, Math.min(offset + chunkSize, bytes.length)));
  }
  return btoa(binary);
}

export async function onRequestPost(context: { request: Request; env: Env }): Promise<Response> {
  const { request, env } = context;
  const auth = await authenticateAiUser(request);
  if (auth instanceof Response) return auth;
  const billingReady = assertAiBillingReady(env);
  if (billingReady) return billingReady;

  if (!env.AI || typeof env.AI.run !== "function") {
    return Response.json({ error: "Le service IA n'est pas configuré sur ce déploiement." }, { status: 503 });
  }

  let body: any;
  try { body = await request.json(); } catch {
    return Response.json({ error: "Requête invalide." }, { status: 400 });
  }
  const prompt = String(body?.prompt || "").trim();
  const ratio = Object.prototype.hasOwnProperty.call(DIMENSIONS, body?.aspectRatio) ? body.aspectRatio : "1:1";
  const idempotencyKey = String(body?.idempotencyKey || crypto.randomUUID()).trim();

  if (!prompt || prompt.length > 1500) {
    return Response.json({ error: "La description doit contenir entre 1 et 1 500 caractères." }, { status: 400 });
  }
  if (body?.sourceImageBase64) {
    return Response.json({ error: "La reconstruction d'une image importée sera activée après validation de son moteur dédié." }, { status: 400 });
  }
  if (idempotencyKey.length < 16 || idempotencyKey.length > 128) {
    return Response.json({ error: "Identifiant de demande invalide. Réessaie." }, { status: 400 });
  }

  const reservation = await reserveAiOperation(auth.token, idempotencyKey, "image_generate");
  if (!reservation.ok) {
    return actionErrorResponse(reservation.code || "QUOTA_REQUIRED", reservation.balance, reservation.required);
  }

  const [width, height] = DIMENSIONS[ratio];
  const composition = ratio === "3:4" ? "vertical 3:4"
    : ratio === "9:16" ? "vertical 9:16"
      : ratio === "16:9" ? "horizontal 16:9"
        : ratio === "4:3" ? "horizontal 4:3" : "carré 1:1";
  const fullPrompt = [
    "Crée uniquement une illustration visuelle de qualité professionnelle.",
    prompt,
    "Composition " + composition + ".",
    "CONTRAINTE ABSOLUE : aucun texte, aucun mot, aucune lettre, aucun chiffre, aucune typographie, aucun logo, aucune signature, aucun filigrane, aucune interface, aucun panneau avec écriture.",
    "Ne reproduis jamais les mots éventuellement présents dans la description. Laisse les zones destinées à recevoir un titre ou du texte propres et visuellement dégagées. L'utilisateur ajoutera lui-même les textes dans l'éditeur.",
  ].join(" ");

  const startedAt = Date.now();
  try {
    const result = await env.AI.run(MODEL, {
      prompt: fullPrompt,
      width,
      height,
      steps: 4,
    });
    const image = toBase64(result?.image ?? result);
    if (!image) throw new Error("EMPTY_IMAGE");
    const tiles = Math.ceil(width / 512) * Math.ceil(height / 512);
    const neurons = tiles * (4.8 + 9.6 * 4);

    try {
      await finalizeAiOperation({
        token: auth.token, userId: auth.user.id, idempotencyKey, success: true,
        provider: "cloudflare-workers-ai", model: MODEL,
        neurons, latencyMs: Date.now() - startedAt, env,
      });
    } catch (settlementError) {
      console.error("[Chariows image] Image créée, journalisation à reprendre:", String(settlementError).slice(0, 400));
    }

    const wallet = await getQuotaWalletState(auth.token, auth.user.id).catch(() => null);
    return Response.json({
      imageUrl: "data:image/png;base64," + image,
      creditsCharged: reservation.credits_charged || 0,
      costXofEst: costXofFromNeurons(neurons),
      wallet,
      provider: "cloudflare-workers-ai",
      model: MODEL,
      mode: "quotas",
      dimensions: { width, height },
    });
  } catch (error) {
    await finalizeAiOperation({
      token: auth.token, userId: auth.user.id, idempotencyKey, success: false,
      provider: "cloudflare-workers-ai", model: MODEL,
      errorCode: "IMAGE_GENERATION_FAILED", latencyMs: Date.now() - startedAt, env,
    }).catch((refundError) => {
      console.error("[Chariows image] Remboursement à reprendre:", String(refundError).slice(0, 400));
    });
    console.error("[Chariows image] Échec de génération:", String(error instanceof Error ? error.message : error).slice(0, 800));
    return Response.json({
      error: "La génération d'image a échoué. Les quotas réservés ont été restitués si la demande avait été débitée.",
    }, { status: 503 });
  }
}
