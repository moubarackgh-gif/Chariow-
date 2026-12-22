import {
  actionErrorResponse,
  assertAiBillingReady,
  authenticateAiUser,
  finalizeAiOperation,
  getQuotaWalletState,
  reserveAiOperation,
  type AiEnvironment,
} from "../_shared/aiQuota";

interface Env extends AiEnvironment {}

const MODEL = "@cf/moondream/moondream3.1-9B-A2B";

export async function onRequestPost({ request, env }: { request: Request; env: Env }): Promise<Response> {
  const auth = await authenticateAiUser(request);
  if (auth instanceof Response) return auth;
  const billingReady = assertAiBillingReady(env);
  if (billingReady) return billingReady;
  if (!env.AI || typeof env.AI.run !== "function") {
    return Response.json({ error: "Service IA indisponible." }, { status: 503 });
  }

  let body: any;
  try { body = await request.json(); } catch {
    return Response.json({ error: "Requête invalide." }, { status: 400 });
  }
  const image = String(body?.image || "");
  const idempotencyKey = String(body?.idempotencyKey || crypto.randomUUID()).trim();
  if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(image) || image.length > 5500000) {
    return Response.json({ error: "Image invalide ou trop lourde (maximum 4 Mo)." }, { status: 400 });
  }
  if (idempotencyKey.length < 16 || idempotencyKey.length > 128) {
    return Response.json({ error: "Identifiant de demande invalide. Réessaie." }, { status: 400 });
  }

  const reservation = await reserveAiOperation(auth.token, idempotencyKey, "image_ocr");
  if (!reservation.ok) {
    return actionErrorResponse(reservation.code || "QUOTA_REQUIRED", reservation.balance, reservation.required);
  }

  const startedAt = Date.now();
  let result: any;
  try {
    result = await env.AI.run(MODEL, {
      task: "query",
      image,
      question: "Transcris fidèlement tous les textes, mots, chiffres et phrases lisibles dans cette image. Conserve l'ordre de lecture et les retours à la ligne. N'invente rien. Si aucun texte n'est lisible, réponds exactement : Aucun texte lisible.",
      reasoning: false,
      max_tokens: 700,
      temperature: 0.1,
      stream: false,
    });
    const answer = String(
      result?.answer || result?.response || result?.description ||
      result?.result?.answer || result?.result?.response || result?.result?.description || ""
    ).trim();
    if (!answer) throw new Error("EMPTY_OCR_RESPONSE");

    const usage = result?.usage || result?.result?.usage || {};
    const neurons = Number(usage.neurons || 40);
    await finalizeAiOperation({
      token: auth.token, userId: auth.user.id, idempotencyKey, success: true,
      provider: "cloudflare-workers-ai", model: MODEL,
      promptTokens: Number(usage.prompt_tokens || 0),
      completionTokens: Number(usage.completion_tokens || 0),
      neurons, latencyMs: Date.now() - startedAt, env,
    }).catch((settlementError) => {
      console.error("[Chariows OCR] Lecture terminée, journalisation à reprendre:", String(settlementError).slice(0, 400));
    });

    const wallet = await getQuotaWalletState(auth.token, auth.user.id).catch(() => null);
    return Response.json({
      text: answer,
      creditsCharged: reservation.credits_charged || 0,
      wallet,
      provider: "cloudflare-workers-ai",
      model: MODEL,
      mode: "quotas",
    });
  } catch (error) {
    const usage = result?.usage || result?.result?.usage || {};
    await finalizeAiOperation({
      token: auth.token, userId: auth.user.id, idempotencyKey, success: false,
      provider: "cloudflare-workers-ai", model: MODEL,
      promptTokens: Number(usage.prompt_tokens || 0),
      completionTokens: Number(usage.completion_tokens || 0),
      neurons: Number(usage.neurons || 0),
      errorCode: "OCR_FAILED",
      latencyMs: Date.now() - startedAt, env,
    }).catch((refundError) => {
      console.error("[Chariows OCR] Remboursement à reprendre:", String(refundError).slice(0, 400));
    });
    console.error("[Chariows OCR] Échec:", String(error instanceof Error ? error.message : error).slice(0, 800));
    return Response.json({ error: "La lecture IA a échoué. Les quotas réservés ont été restitués si la demande avait été débitée." }, { status: 503 });
  }
}
