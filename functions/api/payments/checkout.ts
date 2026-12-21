interface Env {
  SASPAY_API_KEY?: string;
  SASPAY_ENV?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
}
const SUPABASE_URL = "https://vrpytytlosragvmfadev.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_GzW2-uomhYdelZ1vo0-5TA_dC9sUXQd";
const CATALOG: Record<string, { type: "subscription" | "credit_pack"; amount: number; description: string }> = {
  standard: { type: "subscription", amount: 3000, description: "Abonnement Chariows Studio Standard - 1 mois" },
  premium: { type: "subscription", amount: 5000, description: "Abonnement Chariows Studio Premium - 1 mois" },
  text_50: { type: "credit_pack", amount: 600, description: "Pack Chariows Studio - 50 crédits texte" },
  text_100: { type: "credit_pack", amount: 1000, description: "Pack Chariows Studio - 100 crédits texte" },
  text_300: { type: "credit_pack", amount: 2500, description: "Pack Chariows Studio - 300 crédits texte" },
};
export async function onRequestPost({ request, env }: { request: Request; env: Env }): Promise<Response> {
  const auth = request.headers.get("Authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!token) return Response.json({ error: "Connexion requise." }, { status: 401 });
  const identity = await fetch(SUPABASE_URL + "/auth/v1/user", { headers: { apikey: SUPABASE_ANON_KEY, Authorization: "Bearer " + token } });
  if (!identity.ok) return Response.json({ error: "Session invalide. Reconnecte-toi." }, { status: 401 });
  const user = await identity.json() as { id?: string; email?: string; user_metadata?: Record<string, unknown> };
  if (!user.id || !user.email) return Response.json({ error: "Adresse e-mail du compte introuvable." }, { status: 400 });
  if (!env.SASPAY_API_KEY || !env.SUPABASE_SERVICE_ROLE_KEY) {
    return Response.json({ error: "Configuration SasPay incomplète : les clés doivent être ajoutées aux secrets Cloudflare avant tout paiement." }, { status: 503 });
  }
  const mode: string = "sandbox"; // Live désactivé tant que l’activation des droits après paiement n’est pas finalisée.
  if (env.SASPAY_ENV === "live") return Response.json({ error: "Les paiements réels sont verrouillés jusqu’à la validation de la livraison automatique des abonnements et crédits." }, { status: 403 });
  if ((mode === "sandbox" && !env.SASPAY_API_KEY.startsWith("sk_test_")) || (mode === "live" && !env.SASPAY_API_KEY.startsWith("sk_live_"))) {
    return Response.json({ error: "La clé SasPay ne correspond pas à l'environnement sélectionné. Paiement bloqué par sécurité." }, { status: 503 });
  }
  let body: { productCode?: string };
  try { body = await request.json() as { productCode?: string }; } catch { return Response.json({ error: "Requête invalide." }, { status: 400 }); }
  const product = body.productCode ? CATALOG[body.productCode] : undefined;
  if (!product) return Response.json({ error: "Offre inconnue." }, { status: 400 });
  const orderId = crypto.randomUUID();
  const displayName = String(user.user_metadata?.full_name || user.user_metadata?.name || user.email.split("@")[0]).slice(0, 120);
  const base = mode === "live" ? "https://api.saspay.me/api/v1" : "https://sandbox-api.saspay.me/api/v1";
  let providerResponse: Response;
  try {
    providerResponse = await fetch(base + "/checkout-sessions/", {
      method: "POST",
      headers: { Authorization: "Bearer " + env.SASPAY_API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({
        amount: product.amount.toFixed(2), currency: "XOF", description: product.description,
        country: "BJ", customer_email: user.email, customer_name: displayName,
        return_url: "https://chariows-studio.pages.dev/?payment=return",
        metadata: { order_id: orderId, user_id: user.id, product_code: body.productCode, order_type: product.type }
      }),
      signal: AbortSignal.timeout(15000)
    });
  } catch {
    return Response.json({ error: "SasPay ne répond pas. Aucun paiement n'a été confirmé ; vérifie l'historique avant de réessayer." }, { status: 502 });
  }
  const provider = await providerResponse.json().catch(() => ({})) as any;
  const checkout = provider?.data || provider;
  if (!providerResponse.ok || provider?.success === false || typeof checkout?.checkout_url !== "string" || !checkout.checkout_url.startsWith("https://")) {
    const message = provider?.error?.message || provider?.message || "SasPay n'a pas pu créer la session de paiement.";
    return Response.json({ error: String(message).slice(0, 240) }, { status: providerResponse.status >= 400 && providerResponse.status < 600 ? providerResponse.status : 502 });
  }
  const saved = await fetch(SUPABASE_URL + "/rest/v1/saspay_payment_orders", {
    method: "POST",
    headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: "Bearer " + env.SUPABASE_SERVICE_ROLE_KEY, "Content-Type": "application/json", Prefer: "return=minimal" },
    body: JSON.stringify({
      id: orderId, user_id: user.id, order_type: product.type, product_code: body.productCode,
      amount_xof: product.amount, status: "pending", saspay_checkout_id: checkout.id, checkout_url: checkout.checkout_url
    })
  });
  if (!saved.ok) {
    console.error("[SasPay] Checkout created but local order persistence failed.", await saved.text().catch(() => ""));
    return Response.json({ error: "La session a été créée mais son suivi local a échoué. Contacte le support avant tout nouvel essai." }, { status: 502 });
  }
  return Response.json({ checkoutUrl: checkout.checkout_url, orderId, mode });
}
