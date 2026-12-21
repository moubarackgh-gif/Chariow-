import { supabase } from "./supabase";
import type { WalletState } from "../types/app";

function idempotencyKey(): string {
  return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now()}_${Math.random().toString(36).slice(2)}`;
}

export async function fetchWalletState(): Promise<WalletState> {
  const res = await fetch("/api/wallet/state");
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Impossible de charger le portefeuille.");
  return data.wallet as WalletState;
}

export async function simulatePlanRenewal(
  planCode: "standard" | "premium"
): Promise<{ wallet: WalletState; clipped?: number; kept?: number; newBalance?: number }> {
  const res = await fetch("/api/wallet/renew", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ planCode }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Échec du renouvellement d'aperçu.");
  return data;
}

export async function simulatePackPurchase(packId: string): Promise<WalletState> {
  const res = await fetch("/api/wallet/pack", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ packId }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Échec de l'achat de pack d'aperçu.");
  return data.wallet as WalletState;
}

export async function simulateCancelSubscription(): Promise<WalletState> {
  const res = await fetch("/api/wallet/cancel", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Échec de la simulation d'annulation.");
  return data.wallet as WalletState;
}

export async function simulateLateGrace(expiredGrace = false): Promise<WalletState> {
  const res = await fetch("/api/wallet/simulate-late-grace", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ expiredGrace }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Échec de la simulation de grâce.");
  return data.wallet as WalletState;
}

export async function runExpirationCheck(): Promise<{
  wallet: WalletState;
  expiredLots: number;
  expiredSubCredits: number;
  movedToReadOnly: boolean;
}> {
  const res = await fetch("/api/wallet/expire-check", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Échec du contrôle d'expiration.");
  return data;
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
    body: JSON.stringify({
      ...params,
      idempotencyKey: idempotencyKey(),
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    const err = new Error(data.error || "La génération IA a échoué.") as Error & {
      wallet?: WalletState;
    };
    if (data.wallet) err.wallet = data.wallet;
    throw err;
  }
  return data;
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
    body: JSON.stringify({
      ...params,
      idempotencyKey: idempotencyKey(),
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    const err = new Error(data.error || "La génération d'image IA a échoué.") as Error & {
      wallet?: WalletState;
    };
    if (data.wallet) err.wallet = data.wallet;
    throw err;
  }
  return data;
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

export async function reconstructImageText(params: { image: string; mask: string }): Promise<{ imageUrl: string; provider: string; model: string }> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error("Connecte-toi pour reconstruire cette image.");
  const res = await fetch("/api/ai/image-inpaint", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` }, body: JSON.stringify(params) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "La reconstruction de l'image a échoué.");
  return data;
}

export async function readImageText(image: string): Promise<{ text: string }> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error("Connecte-toi pour analyser cette image.");
  const res = await fetch("/api/ai/image-ocr", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` }, body: JSON.stringify({ image }) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "La lecture du texte a échoué.");
  return data;
}
