import crypto from "crypto";

export type PlanCode = "standard" | "premium";
export type SubscriptionStatus =
  | "active"
  | "grace_period"   // Retard de paiement : 7 jours de grâce d'accès
  | "cancelled"      // Annulation volontaire : crédits inclus gelés dès J0, conservés 30 jours
  | "read_only"      // Après 7 jours de grâce impayés : lecture & export uniquement
  | "expired";       // Après expiration des 30 jours de conservation

export interface PlanConfig {
  code: PlanCode;
  name: string;
  priceXof: number;
  monthlyTextCredits: number;
  rolloverCap: number; // Plafond TOTAL absolu après renouvellement
  storageQuotaMb: number;
}

export const PLANS: Record<PlanCode, PlanConfig> = {
  standard: {
    code: "standard",
    name: "Standard",
    priceXof: 3000,
    monthlyTextCredits: 100,
    rolloverCap: 200,
    storageQuotaMb: 200,
  },
  premium: {
    code: "premium",
    name: "Premium",
    priceXof: 5000,
    monthlyTextCredits: 250,
    rolloverCap: 500,
    storageQuotaMb: 1024,
  },
};

export interface CreditLot {
  id: string;
  creditType: "text" | "image";
  initialAmount: number;
  remainingAmount: number;
  label: string;
  purchasedAt: string;
  expiresAt: string; // +12 mois exacts
  status: "active" | "exhausted" | "expired";
}

export interface LedgerRow {
  id: string;
  creditType: "text" | "image";
  bucket: "subscription" | "purchased";
  delta: number;
  movementType:
    | "grant_sub"
    | "grant_pack"
    | "reserve"
    | "refund"
    | "rollover_cap_expiry"
    | "pack_expiry"
    | "subscription_post_cancel_expiry"
    | "admin_adjust";
  status: "reserved" | "settled" | "refunded";
  lotId?: string;
  module: string;
  action: string;
  note: string;
  createdAt: string;
}

export interface UsageLogRow {
  id: string;
  module: string;
  action: string;
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  costMicroUsd: number;
  costXofEst: number;
  creditsCharged: number;
  status: "succeeded" | "failed" | "refunded";
  latencyMs: number;
  createdAt: string;
}

export interface ReservationResult {
  ok: true;
  fromSub: number;
  lotAllocations: Array<{ lotId: string; amount: number }>;
  reservedLedgerIds: string[];
}

export interface EngineState {
  planCode: PlanCode;
  subscriptionStatus: SubscriptionStatus;
  currentPeriodEnd: string;
  accessGraceEnd: string | null;       // J+7 après échéance impayée
  creditsRetentionEnd: string | null;  // J+30 après résiliation ou fin de période
  cancelledAt: string | null;
  textSubscription: number;
  imageSubscription: number; // Toujours 0 dans les deux plans
  lots: CreditLot[];
  dailyTextUsed: number;
  dailyImageUsed: number;
  dailyMicroUsdSpent: number;
  monthlyMicroUsdSpent: number;
  lastResetDate: string;
  lastResetMonth: string;
  processedKeys: Set<string>;
  processedEvents: Set<string>;
  ledger: LedgerRow[];
  usageLogs: UsageLogRow[];
  config: {
    dailyUserTextCreditCap: number;
    dailyUserImageCreditCap: number;
    dailyGlobalBudgetMicroUsd: number;
    monthlyGlobalBudgetMicroUsd: number;
    xofPerUsdSafe: number;
    imageAiEnabled: boolean;
    aiProvider: string;
  };
}

const DAY_MS = 86_400_000;

export function addDaysIso(fromMs: number, days: number): string {
  return new Date(fromMs + days * DAY_MS).toISOString();
}

export function createInitialEngineState(options?: {
  imageAiEnabled?: boolean;
  aiProvider?: string;
  dailyBudgetMicroUsd?: number;
  monthlyBudgetMicroUsd?: number;
}): EngineState {
  const now = Date.now();
  const today = new Date(now).toISOString().slice(0, 10);
  const month = today.slice(0, 7);

  const initialTextLot: CreditLot = {
    id: "lot_init_txt_1",
    creditType: "text",
    initialAmount: 25,
    remainingAmount: 25,
    label: "Pack texte supplémentaire",
    purchasedAt: new Date(now - 10 * DAY_MS).toISOString(),
    expiresAt: addDaysIso(now - 10 * DAY_MS, 365),
    status: "active",
  };

  return {
    planCode: "standard",
    subscriptionStatus: "active",
    currentPeriodEnd: addDaysIso(now, 24),
    accessGraceEnd: addDaysIso(now, 31),
    creditsRetentionEnd: addDaysIso(now, 54),
    cancelledAt: null,
    textSubscription: 85,
    imageSubscription: 0, // Strictement 0 image incluse
    lots: [initialTextLot],
    dailyTextUsed: 0,
    dailyImageUsed: 0,
    dailyMicroUsdSpent: 0,
    monthlyMicroUsdSpent: 0,
    lastResetDate: today,
    lastResetMonth: month,
    processedKeys: new Set(),
    processedEvents: new Set(),
    ledger: [
      {
        id: "led_init_1",
        creditType: "text",
        bucket: "subscription",
        delta: 100,
        movementType: "grant_sub",
        status: "settled",
        module: "abonnement",
        action: "renouvellement",
        note: "Allocation mensuelle Standard",
        createdAt: new Date(now - 6 * DAY_MS).toISOString(),
      },
      {
        id: "led_init_2",
        creditType: "text",
        bucket: "purchased",
        delta: 25,
        movementType: "grant_pack",
        status: "settled",
        lotId: initialTextLot.id,
        module: "boutique",
        action: "pack_texte",
        note: "Lot texte acheté (valable 12 mois)",
        createdAt: initialTextLot.purchasedAt,
      },
    ],
    usageLogs: [],
    config: {
      dailyUserTextCreditCap: 60,
      dailyUserImageCreditCap: 15,
      dailyGlobalBudgetMicroUsd: options?.dailyBudgetMicroUsd ?? 2_000_000,   // 2 $/jour
      monthlyGlobalBudgetMicroUsd: options?.monthlyBudgetMicroUsd ?? 15_000_000, // 15 $/mois
      xofPerUsdSafe: 665,
      imageAiEnabled: Boolean(options?.imageAiEnabled),
      aiProvider: options?.aiProvider || "gemini",
    },
  };
}

export function resetPeriodsIfNeeded(state: EngineState, nowIso = new Date().toISOString()) {
  const today = nowIso.slice(0, 10);
  const month = today.slice(0, 7);
  if (state.lastResetDate !== today) {
    state.lastResetDate = today;
    state.dailyTextUsed = 0;
    state.dailyImageUsed = 0;
    state.dailyMicroUsdSpent = 0;
  }
  if (state.lastResetMonth !== month) {
    state.lastResetMonth = month;
    state.monthlyMicroUsdSpent = 0;
  }
}

export function getActiveLots(
  state: EngineState,
  creditType: "text" | "image",
  nowMs = Date.now()
): CreditLot[] {
  return state.lots
    .filter(
      (l) =>
        l.creditType === creditType &&
        l.status === "active" &&
        l.remainingAmount > 0 &&
        new Date(l.expiresAt).getTime() > nowMs
    )
    .sort((a, b) => new Date(a.expiresAt).getTime() - new Date(b.expiresAt).getTime());
}

export function getPurchasedBalance(
  state: EngineState,
  creditType: "text" | "image",
  nowMs = Date.now()
): number {
  return getActiveLots(state, creditType, nowMs).reduce(
    (sum, l) => sum + l.remainingAmount,
    0
  );
}

/**
 * Formule corrigée V2 :
 * - Standard : MIN(solde_abo_actuel + 100, 200)
 * - Premium  : MIN(solde_abo_actuel + 250, 500)
 */
export function applySubscriptionRenewal(
  state: EngineState,
  planCode: PlanCode,
  eventId: string,
  nowMs = Date.now()
): { duplicate: boolean; keptBeforeRenewal: number; newBalance: number; clipped: number } {
  if (state.processedEvents.has(eventId)) {
    return {
      duplicate: true,
      keptBeforeRenewal: state.textSubscription,
      newBalance: state.textSubscription,
      clipped: 0,
    };
  }
  state.processedEvents.add(eventId);

  const plan = PLANS[planCode];
  const retentionAlive =
    !state.creditsRetentionEnd || new Date(state.creditsRetentionEnd).getTime() > nowMs;
  const startingBalance = retentionAlive ? state.textSubscription : 0;

  const rawTotal = startingBalance + plan.monthlyTextCredits;
  const newBalance = Math.min(rawTotal, plan.rolloverCap);
  const clipped = Math.max(0, rawTotal - plan.rolloverCap);

  state.planCode = planCode;
  state.subscriptionStatus = "active";
  state.cancelledAt = null;
  state.currentPeriodEnd = addDaysIso(nowMs, 30);
  state.accessGraceEnd = addDaysIso(nowMs, 37);
  state.creditsRetentionEnd = addDaysIso(nowMs, 60);
  state.textSubscription = newBalance;

  const nowIso = new Date(nowMs).toISOString();
  if (clipped > 0) {
    state.ledger.unshift({
      id: `led_${crypto.randomUUID().slice(0, 8)}`,
      creditType: "text",
      bucket: "subscription",
      delta: -clipped,
      movementType: "rollover_cap_expiry",
      status: "settled",
      module: "abonnement",
      action: "plafond_report",
      note: `Écrêtement plafond total ${plan.name} (${plan.rolloverCap} max)`,
      createdAt: nowIso,
    });
  }
  state.ledger.unshift({
    id: `led_${crypto.randomUUID().slice(0, 8)}`,
    creditType: "text",
    bucket: "subscription",
    delta: plan.monthlyTextCredits,
    movementType: "grant_sub",
    status: "settled",
    module: "abonnement",
    action: "renouvellement",
    note: `Allocation ${plan.name} : MIN(${startingBalance} + ${plan.monthlyTextCredits}, ${plan.rolloverCap}) = ${newBalance}`,
    createdAt: nowIso,
  });

  return { duplicate: false, keptBeforeRenewal: startingBalance, newBalance, clipped };
}

/**
 * Ajoute un lot acheté indépendant, valable exactement 12 mois.
 */
export function applyPackPurchase(
  state: EngineState,
  creditType: "text" | "image",
  amount: number,
  label: string,
  eventId: string,
  nowMs = Date.now()
): { duplicate: boolean; lot?: CreditLot } {
  if (amount <= 0) throw new Error("INVALID_AMOUNT");
  if (state.processedEvents.has(eventId)) return { duplicate: true };
  state.processedEvents.add(eventId);

  const purchasedAt = new Date(nowMs).toISOString();
  const expiresAt = addDaysIso(nowMs, 365);
  const lot: CreditLot = {
    id: `lot_${crypto.randomUUID().slice(0, 8)}`,
    creditType,
    initialAmount: amount,
    remainingAmount: amount,
    label,
    purchasedAt,
    expiresAt,
    status: "active",
  };
  state.lots.push(lot);
  state.ledger.unshift({
    id: `led_${crypto.randomUUID().slice(0, 8)}`,
    creditType,
    bucket: "purchased",
    delta: amount,
    movementType: "grant_pack",
    status: "settled",
    lotId: lot.id,
    module: "boutique",
    action: creditType === "text" ? "pack_texte" : "pack_image",
    note: `${label} (valable 12 mois jusqu'au ${expiresAt.slice(0, 10)})`,
    createdAt: purchasedAt,
  });
  return { duplicate: false, lot };
}

/**
 * Annulation volontaire :
 * - Consommation des crédits inclus GELÉE dès J0
 * - Crédits inclus CONSERVÉS pendant 30 jours dans creditsRetentionEnd
 * - Lots achetés (12 mois) intacts
 */
export function cancelSubscriptionVoluntarily(state: EngineState, nowMs = Date.now()) {
  const nowIso = new Date(nowMs).toISOString();
  state.subscriptionStatus = "cancelled";
  state.cancelledAt = nowIso;
  state.creditsRetentionEnd = addDaysIso(nowMs, 30);
  // L'accès lecture/export reste possible mais les crédits inclus ne sont plus consommables
  state.ledger.unshift({
    id: `led_${crypto.randomUUID().slice(0, 8)}`,
    creditType: "text",
    bucket: "subscription",
    delta: 0,
    movementType: "admin_adjust",
    status: "settled",
    module: "abonnement",
    action: "annulation_volontaire",
    note: `Annulation : ${state.textSubscription} crédits inclus gelés et conservés jusqu'au ${state.creditsRetentionEnd.slice(0, 10)} (30 j)`,
    createdAt: nowIso,
  });
}

/**
 * Retard de paiement : 7 jours de grâce d'accès (séparé des 30 jours de conservation).
 */
export function enterLatePaymentGrace(state: EngineState, nowMs = Date.now()) {
  state.subscriptionStatus = "grace_period";
  state.currentPeriodEnd = new Date(nowMs).toISOString();
  state.accessGraceEnd = addDaysIso(nowMs, 7);
  state.creditsRetentionEnd = addDaysIso(nowMs, 30);
}

/**
 * Réserve atomique :
 * 1. Triple plafond budgétaire IA (user/jour, global/jour, global/mois)
 * 2. Idempotence
 * 3. Débit sous-poche abonnement EN PREMIER (sauf si gelé/annulé/read_only/expired)
 * 4. Débit lots achetés par ordre FEFO (expires_at le plus proche d'abord)
 */
export function reserveCredits(
  state: EngineState,
  creditType: "text" | "image",
  cost: number,
  idempotencyKey: string,
  moduleName: string,
  action: string,
  nowMs = Date.now()
): ReservationResult | { ok: false; code: string; message: string } {
  const nowIso = new Date(nowMs).toISOString();
  resetPeriodsIfNeeded(state, nowIso);

  if (cost <= 0 || !Number.isInteger(cost)) {
    return { ok: false, code: "INVALID_COST", message: "Coût de crédits invalide." };
  }
  if (state.processedKeys.has(idempotencyKey)) {
    return {
      ok: false,
      code: "DUPLICATE_REQUEST",
      message: "Requête déjà traitée : aucun double débit effectué.",
    };
  }
  if (state.monthlyMicroUsdSpent >= state.config.monthlyGlobalBudgetMicroUsd) {
    return {
      ok: false,
      code: "MONTHLY_CIRCUIT_BREAKER",
      message:
        "Plafond budgétaire mensuel IA atteint. Toutes les fonctions sans IA restent pleinement disponibles.",
    };
  }
  if (state.dailyMicroUsdSpent >= state.config.dailyGlobalBudgetMicroUsd) {
    return {
      ok: false,
      code: "DAILY_CIRCUIT_BREAKER",
      message:
        "Plafond budgétaire quotidien IA atteint. Réessayez demain ; les fonctions sans IA restent actives.",
    };
  }
  if (
    creditType === "text" &&
    state.dailyTextUsed + cost > state.config.dailyUserTextCreditCap
  ) {
    return {
      ok: false,
      code: "DAILY_USER_CAP",
      message: `Plafond individuel atteint (${state.config.dailyUserTextCreditCap} crédits texte/jour).`,
    };
  }
  if (
    creditType === "image" &&
    state.dailyImageUsed + cost > state.config.dailyUserImageCreditCap
  ) {
    return {
      ok: false,
      code: "DAILY_USER_CAP",
      message: `Plafond individuel atteint (${state.config.dailyUserImageCreditCap} crédits image/jour).`,
    };
  }

  // Crédits inclus utilisables UNIQUEMENT si actif ou grâce retard 7j (jamais si annulé/gelé)
  const subUsable =
    creditType === "text" &&
    (state.subscriptionStatus === "active" || state.subscriptionStatus === "grace_period")
      ? state.textSubscription
      : 0;

  const activeLots = getActiveLots(state, creditType, nowMs);
  const purchasedTotal = activeLots.reduce((s, l) => s + l.remainingAmount, 0);

  if (subUsable + purchasedTotal < cost) {
    const frozenNote =
      creditType === "text" && state.subscriptionStatus === "cancelled" && state.textSubscription > 0
        ? ` (Vos ${state.textSubscription} crédits inclus sont gelés suite à l'annulation volontaire.)`
        : "";
    return {
      ok: false,
      code: "INSUFFICIENT_CREDITS",
      message:
        creditType === "text"
          ? `Solde texte disponible insuffisant (${subUsable + purchasedTotal} disponible, ${cost} requis).${frozenNote}`
          : `Solde image insuffisant (${purchasedTotal} disponible, ${cost} requis).`,
    };
  }

  const fromSub = Math.min(subUsable, cost);
  let needed = cost - fromSub;
  const lotAllocations: Array<{ lotId: string; amount: number }> = [];
  const reservedLedgerIds: string[] = [];

  if (fromSub > 0) {
    state.textSubscription -= fromSub;
    const ledId = `led_${crypto.randomUUID().slice(0, 8)}`;
    reservedLedgerIds.push(ledId);
    state.ledger.unshift({
      id: ledId,
      creditType,
      bucket: "subscription",
      delta: -fromSub,
      movementType: "reserve",
      status: "reserved",
      module: moduleName,
      action,
      note: `Débit abonnement (${moduleName})`,
      createdAt: nowIso,
    });
  }

  if (needed > 0) {
    for (const lot of activeLots) {
      if (needed <= 0) break;
      const take = Math.min(lot.remainingAmount, needed);
      lot.remainingAmount -= take;
      if (lot.remainingAmount === 0) lot.status = "exhausted";
      lotAllocations.push({ lotId: lot.id, amount: take });
      const ledId = `led_${crypto.randomUUID().slice(0, 8)}`;
      reservedLedgerIds.push(ledId);
      state.ledger.unshift({
        id: ledId,
        creditType,
        bucket: "purchased",
        delta: -take,
        movementType: "reserve",
        status: "reserved",
        lotId: lot.id,
        module: moduleName,
        action,
        note: `Débit lot ${lot.id} (exp. ${lot.expiresAt.slice(0, 10)})`,
        createdAt: nowIso,
      });
      needed -= take;
    }
  }

  if (creditType === "text") state.dailyTextUsed += cost;
  else state.dailyImageUsed += cost;
  state.processedKeys.add(idempotencyKey);

  return { ok: true, fromSub, lotAllocations, reservedLedgerIds };
}

export function settleReservedLedger(state: EngineState, reservedLedgerIds: string[]) {
  const idSet = new Set(reservedLedgerIds);
  for (const row of state.ledger) {
    if (idSet.has(row.id) && row.status === "reserved") {
      row.status = "settled";
    }
  }
}

/**
 * Remboursement exact restaurant les mêmes sous-poches et lots FEFO d'origine.
 */
export function refundCredits(
  state: EngineState,
  creditType: "text" | "image",
  fromSub: number,
  lotAllocations: Array<{ lotId: string; amount: number }>,
  moduleName: string,
  action: string,
  reason: string,
  nowMs = Date.now()
) {
  const nowIso = new Date(nowMs).toISOString();
  let refundedTotal = 0;

  if (fromSub > 0) {
    state.textSubscription += fromSub;
    refundedTotal += fromSub;
    state.ledger.unshift({
      id: `led_${crypto.randomUUID().slice(0, 8)}`,
      creditType,
      bucket: "subscription",
      delta: fromSub,
      movementType: "refund",
      status: "refunded",
      module: moduleName,
      action,
      note: `Remboursement auto : ${reason}`,
      createdAt: nowIso,
    });
  }

  for (const alloc of lotAllocations) {
    const lot = state.lots.find((l) => l.id === alloc.lotId);
    if (lot) {
      lot.remainingAmount = Math.min(lot.initialAmount, lot.remainingAmount + alloc.amount);
      if (lot.remainingAmount > 0 && new Date(lot.expiresAt).getTime() > nowMs) {
        lot.status = "active";
      }
    }
    refundedTotal += alloc.amount;
    state.ledger.unshift({
      id: `led_${crypto.randomUUID().slice(0, 8)}`,
      creditType,
      bucket: "purchased",
      delta: alloc.amount,
      movementType: "refund",
      status: "refunded",
      lotId: alloc.lotId,
      module: moduleName,
      action,
      note: `Remboursement lot ${alloc.lotId} : ${reason}`,
      createdAt: nowIso,
    });
  }

  if (creditType === "text") state.dailyTextUsed = Math.max(0, state.dailyTextUsed - refundedTotal);
  else state.dailyImageUsed = Math.max(0, state.dailyImageUsed - refundedTotal);
}

/**
 * Job d'expiration :
 * - Lots achetés expirés (> 12 mois)
 * - Grâce d'accès impayée dépassée (> 7 jours) → mode lecture seule
 * - Conservation des crédits inclus dépassée (> 30 jours) → solde abonnement mis à 0
 */
export function expireDueCredits(state: EngineState, nowMs = Date.now()) {
  const nowIso = new Date(nowMs).toISOString();
  let expiredLots = 0;
  let expiredSubCredits = 0;
  let movedToReadOnly = false;

  for (const lot of state.lots) {
    if (lot.status === "active" && lot.remainingAmount > 0 && new Date(lot.expiresAt).getTime() <= nowMs) {
      const lost = lot.remainingAmount;
      lot.remainingAmount = 0;
      lot.status = "expired";
      expiredLots += 1;
      state.ledger.unshift({
        id: `led_${crypto.randomUUID().slice(0, 8)}`,
        creditType: lot.creditType,
        bucket: "purchased",
        delta: -lost,
        movementType: "pack_expiry",
        status: "settled",
        lotId: lot.id,
        module: "systeme",
        action: "expiration_lot_12m",
        note: `Expiration du lot acheté ${lot.id} (12 mois)`,
        createdAt: nowIso,
      });
    }
  }

  if (
    state.subscriptionStatus === "grace_period" &&
    state.accessGraceEnd &&
    new Date(state.accessGraceEnd).getTime() <= nowMs
  ) {
    state.subscriptionStatus = "read_only";
    movedToReadOnly = true;
  }

  if (
    (state.subscriptionStatus === "cancelled" || state.subscriptionStatus === "read_only") &&
    state.creditsRetentionEnd &&
    new Date(state.creditsRetentionEnd).getTime() <= nowMs &&
    state.textSubscription > 0
  ) {
    expiredSubCredits = state.textSubscription;
    state.textSubscription = 0;
    state.subscriptionStatus = "expired";
    state.ledger.unshift({
      id: `led_${crypto.randomUUID().slice(0, 8)}`,
      creditType: "text",
      bucket: "subscription",
      delta: -expiredSubCredits,
      movementType: "subscription_post_cancel_expiry",
      status: "settled",
      module: "abonnement",
      action: "expiration_30j",
      note: "Expiration des crédits inclus (délai de conservation de 30 jours dépassé)",
      createdAt: nowIso,
    });
  }

  return { expiredLots, expiredSubCredits, movedToReadOnly };
}

export function serializeWallet(state: EngineState, nowMs = Date.now()) {
  resetPeriodsIfNeeded(state, new Date(nowMs).toISOString());
  const plan = PLANS[state.planCode];
  const textPurchased = getPurchasedBalance(state, "text", nowMs);
  const imagePurchased = getPurchasedBalance(state, "image", nowMs);
  const subFrozen =
    state.subscriptionStatus === "cancelled" ||
    state.subscriptionStatus === "read_only" ||
    state.subscriptionStatus === "expired";

  const monthlyRatio =
    state.config.monthlyGlobalBudgetMicroUsd > 0
      ? state.monthlyMicroUsdSpent / state.config.monthlyGlobalBudgetMicroUsd
      : 0;
  const monthlyAlertLevel: "none" | "warn_50" | "warn_80" | "cap_100" =
    monthlyRatio >= 1
      ? "cap_100"
      : monthlyRatio >= 0.8
      ? "warn_80"
      : monthlyRatio >= 0.5
      ? "warn_50"
      : "none";

  return {
    planCode: state.planCode,
    planName: plan.name,
    priceXof: plan.priceXof,
    monthlyTextCredits: plan.monthlyTextCredits,
    rolloverCap: plan.rolloverCap,
    storageQuotaMb: plan.storageQuotaMb,
    subscriptionStatus: state.subscriptionStatus,
    currentPeriodEnd: state.currentPeriodEnd,
    accessGraceEnd: state.accessGraceEnd,
    creditsRetentionEnd: state.creditsRetentionEnd,
    cancelledAt: state.cancelledAt,
    subCreditsFrozen: subFrozen,
    imageAiEnabled: state.config.imageAiEnabled,
    aiProvider: state.config.aiProvider,
    text: {
      subscription: state.textSubscription,
      usableSubscription: subFrozen ? 0 : state.textSubscription,
      purchased: textPurchased,
      totalUsable: (subFrozen ? 0 : state.textSubscription) + textPurchased,
      total: state.textSubscription + textPurchased,
    },
    image: {
      subscription: 0,
      purchased: imagePurchased,
      total: imagePurchased,
    },
    lots: [...state.lots].sort(
      (a, b) => new Date(a.expiresAt).getTime() - new Date(b.expiresAt).getTime()
    ),
    dailyTextUsed: state.dailyTextUsed,
    dailyTextCap: state.config.dailyUserTextCreditCap,
    dailyImageUsed: state.dailyImageUsed,
    dailyImageCap: state.config.dailyUserImageCreditCap,
    dailyBudgetMicroUsdUsed: state.dailyMicroUsdSpent,
    dailyBudgetMicroUsdCap: state.config.dailyGlobalBudgetMicroUsd,
    monthlyBudgetMicroUsdUsed: state.monthlyMicroUsdSpent,
    monthlyBudgetMicroUsdCap: state.config.monthlyGlobalBudgetMicroUsd,
    monthlyAlertLevel,
    ledger: state.ledger.slice(0, 60),
    usageLogs: state.usageLogs.slice(0, 60),
  };
}
