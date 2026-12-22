export const QUOTA_PRICING = {
  currency: "XOF",
  quotaPerXof: 1,
  minimumPurchaseXof: 500,
  validityDays: 30,
  freeTextRequestsPer24h: 3,
  noWatermarkPriceXof: 1000,
  noWatermarkValidityDays: 30,
  operations: [
    { id: "text_light", label: "Texte léger", credits: 2, description: "Petite demande ou réponse courte." },
    { id: "text_medium", label: "Texte intermédiaire", credits: 5, description: "Publication, plan ou contenu structuré." },
    { id: "text_long", label: "Réflexion longue", credits: 10, description: "Analyse approfondie et stratégie détaillée." },
    { id: "image_generate", label: "Génération d’image", credits: 25, description: "Création d’un visuel sans texte intégré." },
    { id: "image_ocr", label: "Lecture de texte dans une image", credits: 3, description: "Extraction des textes visibles." },
  ],
} as const;

export type AiQuotaAction = typeof QUOTA_PRICING.operations[number]["id"];

export function quotasForAmount(amountXof: number): number {
  if (!Number.isSafeInteger(amountXof) || amountXof < QUOTA_PRICING.minimumPurchaseXof) return 0;
  return amountXof * QUOTA_PRICING.quotaPerXof;
}

export function quotaCostForAction(action: AiQuotaAction): number {
  return QUOTA_PRICING.operations.find((operation) => operation.id === action)?.credits ?? 0;
}

export function isQuotaPurchaseAmountValid(amountXof: number): boolean {
  return quotasForAmount(amountXof) > 0;
}
