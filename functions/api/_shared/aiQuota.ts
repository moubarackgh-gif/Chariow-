export interface AiEnvironment {
  AI?: { run: (model: string, input: Record<string, unknown>) => Promise<any> };
  AI_USAGE_SIGNING_SECRET?: string;
}

export interface AuthenticatedAiUser {
  id: string;
  email?: string;
  user_metadata?: { full_name?: string; name?: string; [key: string]: unknown };
}

export interface QuotaWalletState {
  balance: number;
  noWatermarkUntil: string | null;
  freeTextUsed: number;
  freeTextLimit: number;
  freeTextRemaining: number;
  freeTextResetAt: string | null;
  lots: Array<{
    id: string;
    purchaseAmountXof: number;
    creditsTotal: number;
    remainingCredits: number;
    purchasedAt: string;
    expiresAt: string;
    status: "active" | "exhausted" | "expired";
  }>;
  ledger: Array<{
    id: string;
    delta: number;
    movementType: string;
    action: string | null;
    note: string;
    createdAt: string;
  }>;
  usageLogs: Array<{
    id: string;
    action: string;
    creditsCharged: number;
    status: "reserved" | "succeeded" | "refunded";
    model: string | null;
    actualNeurons: number | null;
    costXofEst: number;
    createdAt: string;
    errorCode: string | null;
  }>;
}

export const SUPABASE_URL = "https://vrpytytlosragvmfadev.supabase.co";
export const SUPABASE_KEY = "sb_publishable_GzW2-uomhYdelZ1vo0-5TA_dC9sUXQd";
const FREE_TEXT_LIMIT = 3;
const USD_TO_XOF_ESTIMATE = 665;
const WORKERS_AI_USD_PER_1000_NEURONS = 0.011;

export async function authenticateAiUser(request: Request): Promise<{ token: string; user: AuthenticatedAiUser } | Response> {
  const authorization = request.headers.get("Authorization") || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!token) return Response.json({ error: "Connexion requise." }, { status: 401 });

  const response = await fetch(SUPABASE_URL + "/auth/v1/user", {
    headers: { apikey: SUPABASE_KEY, Authorization: "Bearer " + token },
  });
  if (!response.ok) return Response.json({ error: "Session expirée. Reconnecte-toi." }, { status: 401 });
  const user = await response.json() as AuthenticatedAiUser;
  if (!user.id) return Response.json({ error: "Compte utilisateur non vérifié." }, { status: 401 });
  return { token, user };
}

async function supabaseRequest<T>(path: string, token: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(SUPABASE_URL + path, {
    ...init,
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = typeof payload?.message === "string" ? payload.message : "Le portefeuille IA est momentanément indisponible.";
    throw new Error(message);
  }
  return payload as T;
}

export interface ReservationResult {
  ok: boolean;
  code?: string;
  free?: boolean;
  event_id?: string;
  credits_charged?: number;
  balance?: number;
  required?: number;
  free_remaining?: number;
}

export function assertAiBillingReady(env: AiEnvironment): Response | null {
  if (!env.AI_USAGE_SIGNING_SECRET || env.AI_USAGE_SIGNING_SECRET.length < 32) {
    return Response.json({ error: "Le portefeuille IA n'est pas encore configuré de manière sécurisée." }, { status: 503 });
  }
  return null;
}

export async function reserveAiOperation(token: string, idempotencyKey: string, action: string): Promise<ReservationResult> {
  try {
    return await supabaseRequest<ReservationResult>("/rest/v1/rpc/reserve_ai_operation", token, {
      method: "POST",
      body: JSON.stringify({ p_idempotency_key: idempotencyKey, p_action: action }),
    });
  } catch (error) {
    console.error("[Chariows AI] Quota reservation unavailable:", String(error).slice(0, 400));
    return { ok: false, code: "AI_RESERVATION_FAILED" };
  }
}

async function hmacSignature(secret: string, value: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value));
  return Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function finalizeAiOperation(args: {
  token: string;
  userId: string;
  idempotencyKey: string;
  success: boolean;
  provider: string;
  model: string;
  promptTokens?: number;
  completionTokens?: number;
  neurons?: number;
  errorCode?: string;
  latencyMs: number;
  env: AiEnvironment;
}): Promise<void> {
  const secret = args.env.AI_USAGE_SIGNING_SECRET;
  if (!secret) throw new Error("AI_USAGE_SIGNING_SECRET_MISSING");
  const signedValue = args.userId + "|" + args.idempotencyKey + "|" + (args.success ? "1" : "0");
  const signature = await hmacSignature(secret, signedValue);
  const neurons = Math.max(0, args.neurons || 0);
  const costXofEst = neurons * WORKERS_AI_USD_PER_1000_NEURONS / 1000 * USD_TO_XOF_ESTIMATE;
  const result = await supabaseRequest<{ ok?: boolean; code?: string }>("/rest/v1/rpc/finalize_ai_operation", args.token, {
    method: "POST",
    body: JSON.stringify({
      p_idempotency_key: args.idempotencyKey,
      p_success: args.success,
      p_provider: args.provider,
      p_model: args.model,
      p_prompt_tokens: Math.max(0, args.promptTokens || 0),
      p_completion_tokens: Math.max(0, args.completionTokens || 0),
      p_actual_neurons: neurons,
      p_cost_xof_est: costXofEst,
      p_latency_ms: Math.max(0, args.latencyMs),
      p_error_code: args.errorCode || null,
      p_signature: signature,
    }),
  });
  if (result?.ok === false) throw new Error(result.code || "AI_FINALIZE_FAILED");
}

async function readRows<T>(table: string, query: Record<string, string>, token: string): Promise<T[]> {
  const params = new URLSearchParams({ select: "*", ...query });
  return supabaseRequest<T[]>(`/rest/v1/${table}?${params.toString()}`, token);
}

export async function getQuotaWalletState(token: string, userId: string): Promise<QuotaWalletState> {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const [walletRows, lotRows, ledgerRows, usageRows, freeRows] = await Promise.all([
    readRows<{ no_watermark_until: string | null }>("ai_credit_wallets", { user_id: "eq." + userId }, token),
    readRows<any>("ai_credit_lots", { user_id: "eq." + userId, order: "expires_at.asc" }, token),
    readRows<any>("ai_credit_ledger", { user_id: "eq." + userId, order: "created_at.desc", limit: "50" }, token),
    readRows<any>("ai_usage_events", { user_id: "eq." + userId, order: "created_at.desc", limit: "50" }, token),
    readRows<{ created_at: string }>("ai_usage_events", {
      user_id: "eq." + userId,
      action: "eq.text_light",
      free_request: "eq.true",
      status: "in.(reserved,succeeded)",
      created_at: "gte." + since,
      order: "created_at.asc",
      limit: "20",
    }, token),
  ]);

  const now = Date.now();
  const lots = lotRows.map((lot) => {
    const expired = new Date(lot.expires_at).getTime() <= now;
    const status = expired && Number(lot.remaining_credits) > 0 ? "expired" : lot.status;
    return {
      id: String(lot.id),
      purchaseAmountXof: Number(lot.purchase_amount_xof),
      creditsTotal: Number(lot.credits_total),
      remainingCredits: expired ? 0 : Number(lot.remaining_credits),
      purchasedAt: String(lot.purchased_at),
      expiresAt: String(lot.expires_at),
      status: status as "active" | "exhausted" | "expired",
    };
  });

  const freeTextUsed = freeRows.length;
  const freeTextResetAt = freeTextUsed >= FREE_TEXT_LIMIT && freeRows[0]
    ? new Date(new Date(freeRows[0].created_at).getTime() + 24 * 60 * 60 * 1000).toISOString()
    : null;

  return {
    balance: lots.reduce((sum, lot) => sum + (lot.status === "active" ? lot.remainingCredits : 0), 0),
    noWatermarkUntil: walletRows[0]?.no_watermark_until || null,
    freeTextUsed,
    freeTextLimit: FREE_TEXT_LIMIT,
    freeTextRemaining: Math.max(0, FREE_TEXT_LIMIT - freeTextUsed),
    freeTextResetAt,
    lots,
    ledger: ledgerRows.map((row) => ({
      id: String(row.id),
      delta: Number(row.delta),
      movementType: String(row.movement_type),
      action: row.action ? String(row.action) : null,
      note: String(row.note || ""),
      createdAt: String(row.created_at),
    })),
    usageLogs: usageRows.map((row) => ({
      id: String(row.id),
      action: String(row.action),
      creditsCharged: Number(row.credits_reserved || 0),
      status: row.status,
      model: row.model ? String(row.model) : null,
      actualNeurons: row.actual_neurons === null ? null : Number(row.actual_neurons),
      costXofEst: Number(row.cost_xof_est || 0),
      createdAt: String(row.created_at),
      errorCode: row.error_code ? String(row.error_code) : null,
    })),
  };
}

export function costXofFromNeurons(neurons: number): number {
  return Math.max(0, neurons) * WORKERS_AI_USD_PER_1000_NEURONS / 1000 * USD_TO_XOF_ESTIMATE;
}

export function actionErrorResponse(code: string, balance?: number, required?: number): Response {
  if (code === "QUOTA_REQUIRED") {
    return Response.json({
      error: "Tes quotas sont insuffisants pour cette opération. Les outils manuels restent disponibles.",
      code,
      balance: balance ?? 0,
      required: required ?? 0,
    }, { status: 402 });
  }
  if (code === "AI_DAILY_BUDGET_REACHED") {
    return Response.json({ error: "Le plafond quotidien du service IA est atteint. Réessaie demain.", code }, { status: 429 });
  }
  if (code === "DUPLICATE_REQUEST") {
    return Response.json({ error: "Cette demande a déjà été traitée. Actualise ton espace avant de réessayer.", code }, { status: 409 });
  }
  if (code === "AI_TEMPORARILY_DISABLED" || code === "AI_RESERVATION_FAILED") {
    return Response.json({ error: "Le service IA est temporairement indisponible. Aucun quota n'a été consommé.", code }, { status: 503 });
  }
  return Response.json({ error: "Impossible de réserver cette opération IA.", code }, { status: 400 });
}
