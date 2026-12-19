import express from "express";
import crypto from "crypto";
import path from "path";
import fs from "fs";
import dotenv from "dotenv";
import {
  createInitialEngineState,
  applySubscriptionRenewal,
  applyPackPurchase,
  cancelSubscriptionVoluntarily,
  enterLatePaymentGrace,
  reserveCredits,
  settleReservedLedger,
  refundCredits,
  expireDueCredits,
  serializeWallet,
} from "./src/server/creditEngine.ts";
import {
  getActiveAiProvider,
  hasProviderKey,
  generateTextWithProvider,
  generateImageWithProvider,
} from "./src/server/aiProvider.ts";

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === "production";

const IMAGE_AI_ENABLED = process.env.IMAGE_AI_ENABLED === "true";
const DAILY_AI_BUDGET_MICRO_USD =
  Number(process.env.DAILY_AI_BUDGET_MICRO_USD) || 2_000_000;
const MONTHLY_AI_BUDGET_MICRO_USD =
  Number(process.env.MONTHLY_AI_BUDGET_MICRO_USD) || 15_000_000;

const ALLOWED_ASPECT_RATIOS = new Set([
  "1:1",
  "3:4",
  "4:3",
  "9:16",
  "16:9",
]);

const ALLOWED_IMAGE_MIMES = new Set(["image/png", "image/jpeg", "image/webp"]);

const state = createInitialEngineState({
  imageAiEnabled: IMAGE_AI_ENABLED,
  aiProvider: getActiveAiProvider(),
  dailyBudgetMicroUsd: DAILY_AI_BUDGET_MICRO_USD,
  monthlyBudgetMicroUsd: MONTHLY_AI_BUDGET_MICRO_USD,
});

// Simple in-memory sliding-window rate limiter per IP
const rateLimitMap = new Map<string, number[]>();
function isRateLimited(ip: string, maxPerMin = 25): boolean {
  const now = Date.now();
  const windowStart = now - 60_000;
  const recent = (rateLimitMap.get(ip) ?? []).filter((t) => t > windowStart);
  if (recent.length >= maxPerMin) {
    rateLimitMap.set(ip, recent);
    return true;
  }
  recent.push(now);
  rateLimitMap.set(ip, recent);
  return false;
}

function sanitizeUpstreamError(err: unknown): {
  status: number;
  message: string;
} {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw === "IMAGE_AI_DISABLED") {
    return {
      status: 503,
      message:
        "Les fonctions IA d'images sont temporairement désactivées tant que le coût réel du fournisseur n'a pas été validé. Utilisez l'éditeur classique et les mockups hors ligne (0 crédit).",
    };
  }
  if (raw === "API_KEY_MISSING") {
    return {
      status: 503,
      message:
        "Clé API du fournisseur IA absente côté serveur. Les fonctions sans IA restent pleinement disponibles.",
    };
  }
  if (raw.startsWith("PROVIDER_NOT_CONFIGURED:")) {
    return {
      status: 503,
      message:
        "Ce fournisseur IA n'est pas encore configuré sur le serveur. Vos crédits ont été remboursés.",
    };
  }
  if (raw.includes("API_KEY_INVALID") || raw.includes("PERMISSION_DENIED") || raw.includes("403")) {
    return {
      status: 403,
      message:
        "Clé API IA non autorisée ou invalide. Vos crédits ont été remboursés automatiquement.",
    };
  }
  if (raw.includes("RESOURCE_EXHAUSTED") || raw.includes("429")) {
    return {
      status: 429,
      message:
        "Quota gratuit IA temporairement épuisé. Vos crédits ont été remboursés automatiquement. Toutes les fonctions sans IA (éditeur d'images, export PDF, CRM, comptabilité, élèves) restent utilisables.",
    };
  }
  if (raw.includes("404") || raw.includes("NOT_FOUND")) {
    return {
      status: 404,
      message:
        "Modèle IA indisponible sur cette clé. Vos crédits ont été remboursés automatiquement.",
    };
  }
  return {
    status: 502,
    message:
      "Le service IA n'a pas pu répondre. Vos crédits ont été remboursés automatiquement.",
  };
}

function verifyChariowSignature(rawBody: Buffer, signatureHeader: string, secret: string): boolean {
  if (!signatureHeader) return false;
  const trimmed = signatureHeader.trim();
  const providedHex = trimmed.startsWith("sha256=")
    ? trimmed.slice("sha256=".length).toLowerCase()
    : trimmed.toLowerCase();

  if (!/^[0-9a-f]{64}$/.test(providedHex)) return false;

  const expectedHex = crypto
    .createHmac("sha256", secret)
    .update(rawBody)
    .digest("hex")
    .toLowerCase();

  const sigBuf = Buffer.from(providedHex, "hex");
  const expBuf = Buffer.from(expectedHex, "hex");
  return sigBuf.length === expBuf.length && crypto.timingSafeEqual(sigBuf, expBuf);
}

async function startServer() {
  const app = express();
  app.set("trust proxy", 1);

  /**
   * Webhook Chariow Pulses (vérifié sur documentation chariow.dev) :
   * - Header signature : x-chariow-signature (sha256=<hex_digest> sur raw body)
   * - Header événement : x-pulse-event (confirmés publiquement : successful_sale, failed_sale)
   * - Header idempotence : x-pulse-delivery-id (fallback : x-pulse-id)
   * Note : les noms exacts pour renouvellement/remboursement/annulation restent à confirmer sur compte réel.
   */
  app.post(
    "/api/webhooks/chariow",
    express.raw({ type: "application/json", limit: "256kb" }),
    (req, res) => {
      const secret = process.env.CHARIOW_WEBHOOK_SECRET;
      if (!secret) {
        return res.status(503).json({
          error:
            "CHARIOW_WEBHOOK_SECRET non configuré côté serveur. Aucun webhook non signé n'est accepté.",
        });
      }

      const rawBody = Buffer.isBuffer(req.body)
        ? req.body
        : Buffer.from(JSON.stringify(req.body ?? {}));
      const signature = req.header("x-chariow-signature") ?? "";

      if (!verifyChariowSignature(rawBody, signature, secret)) {
        return res.status(401).json({ error: "Signature webhook Chariow invalide." });
      }

      let payload: Record<string, unknown> = {};
      try {
        payload = JSON.parse(rawBody.toString("utf-8"));
      } catch {
        return res.status(400).json({ error: "Charge JSON invalide." });
      }

      const deliveryId = String(
        req.header("x-pulse-delivery-id") ||
          req.header("x-pulse-id") ||
          payload.event_id ||
          ""
      ).trim();

      if (!deliveryId) {
        return res.status(400).json({ error: "Identifiant de livraison Pulse manquant." });
      }

      const dedupKey = `chariow:${deliveryId}`;
      if (state.processedEvents.has(dedupKey)) {
        return res.status(200).json({ status: "duplicate_ignored", deliveryId });
      }

      const eventName = String(
        req.header("x-pulse-event") || payload.event || ""
      ).trim();
      const dataObj =
        payload.data && typeof payload.data === "object"
          ? (payload.data as Record<string, unknown>)
          : payload;
      const sku = String(dataObj.product_sku ?? dataObj.sku ?? "").trim();

      if (eventName === "successful_sale") {
        if (sku === "plan_standard") {
          applySubscriptionRenewal(state, "standard", dedupKey);
        } else if (sku === "plan_premium") {
          applySubscriptionRenewal(state, "premium", dedupKey);
        } else if (sku === "pack_text_100") {
          applyPackPurchase(state, "text", 100, "Pack 100 crédits texte (Chariow)", dedupKey);
        } else if (sku === "pack_text_300") {
          applyPackPurchase(state, "text", 300, "Pack 300 crédits texte (Chariow)", dedupKey);
        } else {
          // Événement valide enregistré pour inspection manuelle si SKU inconnu ou image IA désactivée
          state.processedEvents.add(dedupKey);
        }
        return res.status(200).json({ status: "processed", event: eventName, deliveryId });
      }

      if (eventName === "failed_sale") {
        state.processedEvents.add(dedupKey);
        return res.status(200).json({ status: "acknowledged_failed_sale", deliveryId });
      }

      // Tout autre événement non encore confirmé publiquement est acquitté sans action destructive
      state.processedEvents.add(dedupKey);
      return res.status(200).json({
        status: "ignored_unmapped_event",
        event: eventName || "unknown",
        deliveryId,
      });
    }
  );

  app.use(express.json({ limit: "8mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      aiProvider: getActiveAiProvider(),
      hasAiKey: hasProviderKey(),
      imageAiEnabled: state.config.imageAiEnabled,
      hasSupabase: Boolean(process.env.SUPABASE_URL),
      hasChariowWebhook: Boolean(process.env.CHARIOW_WEBHOOK_SECRET),
    });
  });

  app.get("/api/wallet/state", (_req, res) => {
    res.json({ wallet: serializeWallet(state) });
  });

  // Simulation d'aperçu locale (ne remplace jamais un vrai paiement Mobile Money / Chariow)
  app.post("/api/wallet/renew", (req, res) => {
    const planCode = req.body?.planCode;
    if (planCode !== "standard" && planCode !== "premium") {
      return res.status(400).json({ error: "Plan invalide." });
    }
    const eventId = `preview_renew_${crypto.randomUUID()}`;
    const result = applySubscriptionRenewal(state, planCode, eventId);
    res.json({
      mode: "preview_local",
      kept: result.keptBeforeRenewal,
      newBalance: result.newBalance,
      clipped: result.clipped,
      wallet: serializeWallet(state),
    });
  });

  app.post("/api/wallet/pack", (req, res) => {
    const packId = String(req.body?.packId ?? "");
    const textPacks: Record<string, { amount: number; label: string }> = {
      text_50: { amount: 50, label: "Pack 50 crédits texte (lot 12 mois)" },
      text_100: { amount: 100, label: "Pack 100 crédits texte (lot 12 mois)" },
      text_300: { amount: 300, label: "Pack 300 crédits texte (lot 12 mois)" },
    };

    if (packId.startsWith("image_") && !state.config.imageAiEnabled) {
      return res.status(503).json({
        error:
          "Les packs d'images IA ne sont pas disponibles tant que le coût réel du fournisseur n'a pas été testé et validé.",
      });
    }

    const pack = textPacks[packId];
    if (!pack) {
      return res.status(400).json({ error: "Pack inconnu." });
    }
    const eventId = `preview_pack_${crypto.randomUUID()}`;
    applyPackPurchase(state, "text", pack.amount, pack.label, eventId);
    res.json({
      mode: "preview_local",
      wallet: serializeWallet(state),
    });
  });

  // Simulation annulation volontaire : gel immédiat des crédits inclus + conservation 30 jours
  app.post("/api/wallet/cancel", (_req, res) => {
    cancelSubscriptionVoluntarily(state);
    res.json({
      mode: "preview_local",
      wallet: serializeWallet(state),
    });
  });

  // Simulation retard de paiement : 7 jours de grâce d'accès (distinct des 30 jours de conservation)
  app.post("/api/wallet/simulate-late-grace", (req, res) => {
    const expiredGrace = Boolean(req.body?.expiredGrace);
    if (expiredGrace) {
      // Simule J+8 après impayé pour tester le mode lecture seule
      enterLatePaymentGrace(state, Date.now() - 8 * 86_400_000);
      expireDueCredits(state);
    } else {
      enterLatePaymentGrace(state);
    }
    res.json({
      mode: "preview_local",
      wallet: serializeWallet(state),
    });
  });

  // Vérification et expiration des lots > 12 mois, grâce > 7 j, et conservation > 30 j
  app.post("/api/wallet/expire-check", (_req, res) => {
    const result = expireDueCredits(state);
    res.json({
      mode: "preview_local",
      ...result,
      wallet: serializeWallet(state),
    });
  });

  app.post("/api/ai/text", async (req, res) => {
    const ip = req.ip || "local";
    if (isRateLimited(ip, 25)) {
      return res.status(429).json({
        error: "Trop de requêtes envoyées en une minute. Patientez quelques secondes.",
      });
    }

    if (!hasProviderKey()) {
      return res.status(503).json({
        error:
          "Clé API du fournisseur IA non détectée sur le serveur. Configurez GEMINI_API_KEY côté serveur. Toutes les fonctions sans IA restent utilisables.",
      });
    }

    const moduleName = String(req.body?.module ?? "assistant").slice(0, 40);
    const action = String(req.body?.action ?? "generation").slice(0, 60);
    const prompt = String(req.body?.prompt ?? "").trim();
    const context = String(req.body?.context ?? "").trim().slice(0, 1500);
    const idempotencyKey = String(
      req.body?.idempotencyKey ?? crypto.randomUUID()
    ).slice(0, 120);
    const weight: "light" | "medium" | "long" =
      req.body?.weight === "long"
        ? "long"
        : req.body?.weight === "medium"
        ? "medium"
        : "light";

    if (!prompt || prompt.length > 4000) {
      return res.status(400).json({
        error: "Votre demande doit contenir entre 1 et 4 000 caractères.",
      });
    }

    const creditCost = weight === "long" ? 3 : weight === "medium" ? 2 : 1;
    const lengthDirective =
      weight === "long"
        ? "Réponds de façon complète et structurée en 600 à 950 mots."
        : weight === "medium"
        ? "Réponds de façon structurée et actionnable en 250 à 450 mots."
        : "Réponds de façon concise, directe et immédiatement exploitable (moins de 200 mots).";

    const reservation = reserveCredits(
      state,
      "text",
      creditCost,
      idempotencyKey,
      moduleName,
      action
    );
    if (!reservation.ok) {
      const httpStatus =
        reservation.code === "DUPLICATE_REQUEST"
          ? 409
          : reservation.code === "MONTHLY_CIRCUIT_BREAKER" ||
            reservation.code === "DAILY_CIRCUIT_BREAKER"
          ? 503
          : 402;
      return res.status(httpStatus).json({
        error: reservation.message,
        code: reservation.code,
        wallet: serializeWallet(state),
      });
    }

    const startedAt = Date.now();
    try {
      const systemInstruction = [
        "Tu es l'assistant francophone d'Atelier Créateur, un SaaS compagnon de Chariow destiné aux créateurs de produits numériques en Afrique francophone (Bénin, Côte d'Ivoire, Sénégal, Togo, Burkina Faso).",
        "Règles strictes : réponds uniquement en français clair et naturel, utilise le FCFA (XOF) comme devise par défaut, reste concret et adapté aux réalités mobiles, WhatsApp et Mobile Money locales.",
        "N'invente jamais de faux chiffres de ventes ou de promesses irréalistes. Ne répète jamais de coordonnées personnelles.",
        lengthDirective,
      ].join(" ");

      const fullInput = context
        ? `Contexte du projet actif :\n${context}\n\nDemande :\n${prompt}`
        : prompt;

      const aiRes = await generateTextWithProvider({
        prompt: fullInput,
        systemInstruction,
        weight,
      });

      const latencyMs = Date.now() - startedAt;
      const costXofEst = Number(
        ((aiRes.costMicroUsd / 1_000_000) * state.config.xofPerUsdSafe).toFixed(2)
      );

      state.dailyMicroUsdSpent += aiRes.costMicroUsd;
      state.monthlyMicroUsdSpent += aiRes.costMicroUsd;
      state.usageLogs.unshift({
        id: `log_${crypto.randomUUID().slice(0, 8)}`,
        module: moduleName,
        action,
        provider: aiRes.provider,
        model: aiRes.model,
        inputTokens: aiRes.inputTokens,
        outputTokens: aiRes.outputTokens,
        costMicroUsd: aiRes.costMicroUsd,
        costXofEst,
        creditsCharged: creditCost,
        status: "succeeded",
        latencyMs,
        createdAt: new Date().toISOString(),
      });

      settleReservedLedger(state, reservation.reservedLedgerIds);

      return res.json({
        text: aiRes.text,
        creditsCharged: creditCost,
        costXofEst,
        wallet: serializeWallet(state),
      });
    } catch (err) {
      refundCredits(
        state,
        "text",
        reservation.fromSub,
        reservation.lotAllocations,
        moduleName,
        action,
        "Erreur fournisseur IA"
      );
      state.usageLogs.unshift({
        id: `log_${crypto.randomUUID().slice(0, 8)}`,
        module: moduleName,
        action,
        provider: getActiveAiProvider(),
        model: "gemini-helium",
        inputTokens: 0,
        outputTokens: 0,
        costMicroUsd: 0,
        costXofEst: 0,
        creditsCharged: 0,
        status: "refunded",
        latencyMs: Date.now() - startedAt,
        createdAt: new Date().toISOString(),
      });
      const mapped = sanitizeUpstreamError(err);
      return res.status(mapped.status).json({
        error: mapped.message,
        refunded: true,
        wallet: serializeWallet(state),
      });
    }
  });

  app.post("/api/ai/image", async (req, res) => {
    const ip = req.ip || "local";
    if (isRateLimited(ip, 10)) {
      return res.status(429).json({
        error: "Trop de générations d'images demandées. Patientez une minute.",
      });
    }

    // Désactivé tant que le coût réel du fournisseur image n'est pas validé
    if (!state.config.imageAiEnabled) {
      return res.status(503).json({
        error:
          "Les fonctions IA d'images sont désactivées tant que le coût réel du fournisseur n'a pas été testé et validé. L'éditeur classique et les mockups hors ligne restent 100 % accessibles (0 crédit).",
        code: "IMAGE_AI_DISABLED",
        wallet: serializeWallet(state),
      });
    }

    if (!hasProviderKey()) {
      return res.status(503).json({
        error: "Clé API du fournisseur IA absente côté serveur.",
      });
    }

    const prompt = String(req.body?.prompt ?? "").trim();
    const aspectRatio = ALLOWED_ASPECT_RATIOS.has(req.body?.aspectRatio)
      ? (String(req.body.aspectRatio) as "1:1" | "3:4" | "4:3" | "9:16" | "16:9")
      : "3:4";
    const idempotencyKey = String(
      req.body?.idempotencyKey ?? crypto.randomUUID()
    ).slice(0, 120);
    const sourceImageBase64 =
      typeof req.body?.sourceImageBase64 === "string"
        ? req.body.sourceImageBase64
        : null;
    const sourceMimeType =
      typeof req.body?.sourceMimeType === "string"
        ? req.body.sourceMimeType
        : null;

    if (!prompt || prompt.length > 1500) {
      return res.status(400).json({
        error: "La description visuelle doit contenir entre 1 et 1 500 caractères.",
      });
    }

    if (sourceImageBase64) {
      if (!sourceMimeType || !ALLOWED_IMAGE_MIMES.has(sourceMimeType)) {
        return res.status(400).json({
          error: "Format d'image non autorisé (JPG, PNG ou WebP uniquement).",
        });
      }
      if (sourceImageBase64.length > 6_500_000) {
        return res.status(400).json({
          error: "Image source trop volumineuse (max ~5 Mo).",
        });
      }
    }

    const creditCost = sourceImageBase64 ? 2 : 1;
    const action = sourceImageBase64 ? "edition_image_ia" : "generation_image_ia";

    const reservation = reserveCredits(
      state,
      "image",
      creditCost,
      idempotencyKey,
      "studio_images",
      action
    );
    if (!reservation.ok) {
      const httpStatus =
        reservation.code === "DUPLICATE_REQUEST"
          ? 409
          : reservation.code === "MONTHLY_CIRCUIT_BREAKER" ||
            reservation.code === "DAILY_CIRCUIT_BREAKER"
          ? 503
          : 402;
      return res.status(httpStatus).json({
        error: reservation.message,
        code: reservation.code,
        wallet: serializeWallet(state),
      });
    }

    const startedAt = Date.now();
    try {
      const aiRes = await generateImageWithProvider({
        prompt,
        aspectRatio,
        sourceImageBase64,
        sourceMimeType,
      });

      const costXofEst = Number(
        ((aiRes.costMicroUsd / 1_000_000) * state.config.xofPerUsdSafe).toFixed(2)
      );

      state.dailyMicroUsdSpent += aiRes.costMicroUsd;
      state.monthlyMicroUsdSpent += aiRes.costMicroUsd;
      state.usageLogs.unshift({
        id: `log_${crypto.randomUUID().slice(0, 8)}`,
        module: "studio_images",
        action,
        provider: aiRes.provider,
        model: aiRes.model,
        inputTokens: aiRes.inputTokens,
        outputTokens: aiRes.outputTokens,
        costMicroUsd: aiRes.costMicroUsd,
        costXofEst,
        creditsCharged: creditCost,
        status: "succeeded",
        latencyMs: Date.now() - startedAt,
        createdAt: new Date().toISOString(),
      });

      settleReservedLedger(state, reservation.reservedLedgerIds);

      return res.json({
        imageUrl: aiRes.dataUrl,
        creditsCharged: creditCost,
        costXofEst,
        wallet: serializeWallet(state),
      });
    } catch (err) {
      refundCredits(
        state,
        "image",
        reservation.fromSub,
        reservation.lotAllocations,
        "studio_images",
        action,
        "Erreur génération image IA"
      );
      state.usageLogs.unshift({
        id: `log_${crypto.randomUUID().slice(0, 8)}`,
        module: "studio_images",
        action,
        provider: getActiveAiProvider(),
        model: "gemini-3.1-flash-lite-image",
        inputTokens: 0,
        outputTokens: 0,
        costMicroUsd: 0,
        costXofEst: 0,
        creditsCharged: 0,
        status: "refunded",
        latencyMs: Date.now() - startedAt,
        createdAt: new Date().toISOString(),
      });
      const mapped = sanitizeUpstreamError(err);
      return res.status(mapped.status).json({
        error: mapped.message,
        refunded: true,
        wallet: serializeWallet(state),
      });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get("*", (_req, res) => {
        res.sendFile(path.resolve(distDir, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(
      `Atelier Créateur server running on http://0.0.0.0:${PORT} (imageAI=${state.config.imageAiEnabled})`
    );
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
