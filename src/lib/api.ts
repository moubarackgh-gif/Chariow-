import { supabase } from "./supabase";
import type { QuotaWalletState, WalletState } from "../types/app";

function idempotencyKey(): string {
  return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now()}_${Math.random().toString(36).slice(2)}`;
}

export function quotaWalletToLegacyWallet(wallet: QuotaWalletState): WalletState {
  const now = Date.now();
  const estimatedCostMicroUsd = wallet.usageLogs.reduce(
    (sum, log) => sum + (log.costXofEst / 665) * 1_000_000,
    0
  );
  const lots = wallet.lots.map((lot) => ({
    id: lot.id,
    creditType: "text" as const,
    initialAmount: lot.creditsTotal,
    remainingAmount: lot.remainingCredits,
    label: `Achat ${lot.purchaseAmountXof} FCFA`,
    purchasedAt: lot.purchasedAt,
    expiresAt: lot.expiresAt,
    status: lot.status,
  }));
  const ledger = wallet.ledger.map((entry) => ({
    id: entry.id,
    creditType: "text" as const,
    bucket: "purchased" as const,
    delta: entry.delta,
    movementType: (
      entry.movementType === "purchase" ? "grant_pack"
        : entry.movementType === "expiry" ? "pack_expiry"
          : entry.movementType
    ) as "grant_pack" | "reserve" | "refund" | "pack_expiry" | "admin_adjust",
    status: entry.movementType === "refund" ? "refunded" as const : "settled" as const,
    module: "IA",
    action: entry.action || entry.movementType,
    note: entry.note,
    createdAt: entry.createdAt,
  }));
  const usageLogs = wallet.usageLogs.map((log) => ({
    id: log.id,
    module: "IA",
    action: log.action,
    provider: "cloudflare-workers-ai",
    model: log.model || "Workers AI",
    inputTokens: 0,
    outputTokens: 0,
    costMicroUsd: (log.costXofEst / 665) * 1_000_000,
    costXofEst: log.costXofEst,
    creditsCharged: log.creditsCharged,
    status: log.status === "succeeded" ? "succeeded" as const : log.status === "refunded" ? "refunded" as const : "failed" as const,
    latencyMs: 0,
    createdAt: log.createdAt,
  }));

  return {
    planCode: "standard",
    planName: "Freemium",
    priceXof: 0,
    monthlyTextCredits: 0,
    rolloverCap: 0,
    storageQuotaMb: 0,
    subscriptionStatus: "active",
    currentPeriodEnd: new Date(now + 30 * 24 * 60 * 60 * 1000).toISOString(),
    accessGraceEnd: null,
    creditsRetentionEnd: null,
    cancelledAt: null,
    subCreditsFrozen: false,
    imageAiEnabled: wallet.balance >= 25,
    noWatermarkUntil: wallet.noWatermarkUntil,
    aiProvider: "Cloudflare Workers AI",
    text: {
      subscription: 0,
      usableSubscription: 0,
      purchased: wallet.balance,
      totalUsable: wallet.balance,
      total: wallet.balance,
    },
    image: { subscription: 0, purchased: wallet.balance, total: wallet.balance },
    lots,
    dailyTextUsed: wallet.freeTextUsed,
    dailyTextCap: wallet.freeTextLimit,
    dailyImageUsed: 0,
    dailyImageCap: 0,
    dailyBudgetMicroUsdUsed: estimatedCostMicroUsd,
    dailyBudgetMicroUsdCap: 99_000,
    monthlyBudgetMicroUsdUsed: estimatedCostMicroUsd,
    monthlyBudgetMicroUsdCap: 2_970_000,
    monthlyAlertLevel: "none",
    ledger,
    usageLogs,
  };
}

export async function fetchWalletState(): Promise<QuotaWalletState> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error("Connecte-toi pour consulter ton portefeuille.");
  const res = await fetch("/api/wallet/state", {
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Impossible de charger le portefeuille.");
  return data.wallet as QuotaWalletState;
}

export async function generateAiText(params: {
  module: string;
  action: string;
  prompt: string;
  context?: string;
  weight?: "light" | "medium" | "long";
}): Promise<{ text: string; creditsCharged: number; costXofEst: number; wallet: WalletState | null; mode?: string }> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error("Connecte-toi pour utiliser l’assistant IA.");
  const res = await fetch("/api/ai/text", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify({ ...params, idempotencyKey: idempotencyKey() }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || "La génération IA a échoué.") as Error & { wallet?: WalletState };
    if (data.wallet) err.wallet = quotaWalletToLegacyWallet(data.wallet as QuotaWalletState);
    throw err;
  }
  return {
    ...data,
    wallet: data.wallet ? quotaWalletToLegacyWallet(data.wallet as QuotaWalletState) : null,
  };
}

export async function generateAiImage(params: {
  prompt: string;
  aspectRatio: "1:1" | "3:4" | "4:3" | "9:16" | "16:9";
  sourceImageBase64?: string | null;
  sourceMimeType?: string | null;
}): Promise<{ imageUrl: string; creditsCharged: number; costXofEst: number; wallet: WalletState | null; mode?: string }> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error("Connecte-toi pour utiliser la génération IA.");
  const res = await fetch("/api/ai/image", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify({ ...params, idempotencyKey: idempotencyKey() }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || "La génération d'image IA a échoué.") as Error & { wallet?: WalletState };
    if (data.wallet) err.wallet = quotaWalletToLegacyWallet(data.wallet as QuotaWalletState);
    throw err;
  }
  return {
    ...data,
    wallet: data.wallet ? quotaWalletToLegacyWallet(data.wallet as QuotaWalletState) : null,
  };
}

export async function createSasPayCheckout(productCode: string): Promise<{ checkoutUrl: string; orderId: string; mode: "sandbox" | "live" }> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error("Connecte-toi pour effectuer un paiement.");
  const res = await fetch("/api/payments/checkout", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify({ productCode }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Impossible de démarrer le paiement SasPay.");
  return data;
}

export async function readImageText(image: string): Promise<{ text: string; creditsCharged?: number; wallet?: WalletState | null }> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error("Connecte-toi pour analyser cette image.");
  const res = await fetch("/api/ai/image-ocr", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify({ image, idempotencyKey: idempotencyKey() }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "La lecture du texte a échoué.");
  return { ...data, wallet: data.wallet ? quotaWalletToLegacyWallet(data.wallet as QuotaWalletState) : null };
}
