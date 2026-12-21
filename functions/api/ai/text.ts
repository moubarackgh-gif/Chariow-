interface Env {
  AI: { run: (model: string, input: Record<string, unknown>) => Promise<any> };
}

const SUPABASE_URL = "https://vrpytytlosragvmfadev.supabase.co";
const SUPABASE_KEY = "sb_publishable_GzW2-uomhYdelZ1vo0-5TA_dC9sUXQd";

// Limitation de test par compte (best-effort par instance Pages).
const usageWindows = new Map<string, { startedAt: number; count: number }>();
const WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 8;
const MODEL = "@cf/meta/llama-3.1-8b-fast-v2";

function responseText(result: any): string {
  const candidates = [
    result?.response,
    result?.result?.response,
    result?.choices?.[0]?.message?.content,
    result?.result?.choices?.[0]?.message?.content,
  ];
  return candidates.find((value) => typeof value === "string" && value.trim())?.trim() || "";
}

function providerStatus(error: unknown): number {
  const message = String(error instanceof Error ? error.message : error).toLowerCase();
  if (/429|rate.?limit|too many requests|quota exceeded|capacity/i.test(message)) return 429;
  return 503;
}

export async function onRequestPost(context: { request: Request; env: Env }): Promise<Response> {
  const { request, env } = context;
  const auth = request.headers.get("Authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!token) return Response.json({ error: "Connexion requise." }, { status: 401 });

  const identity = await fetch(SUPABASE_URL + "/auth/v1/user", {
    headers: { apikey: SUPABASE_KEY, Authorization: "Bearer " + token },
  });
  if (!identity.ok) return Response.json({ error: "Session expirée. Reconnecte-toi." }, { status: 401 });
  const user = await identity.json() as { id?: string; email?: string; user_metadata?: { full_name?: string; name?: string } };
  const displayName = String(user.user_metadata?.full_name || user.user_metadata?.name || "").trim().replace(/[\\r\\n\\t]/g, " ").slice(0, 80);
  if (!user.id) return Response.json({ error: "Compte utilisateur non vérifié." }, { status: 401 });

  if (!env.AI || typeof env.AI.run !== "function") {
    console.error("[Chariows AI] Binding AI absent sur cette instance.");
    return Response.json({ error: "Le service IA n'est pas configuré sur ce déploiement." }, { status: 503 });
  }

  let body: any;
  try { body = await request.json(); } catch {
    return Response.json({ error: "Requête invalide." }, { status: 400 });
  }
  const prompt = String(body?.prompt || "").trim();
  const contextText = String(body?.context || "").trim().slice(0, 1200);
  const weight = body?.weight === "long" ? "long" : body?.weight === "medium" ? "medium" : "light";
  if (!prompt || prompt.length > 4000) {
    return Response.json({ error: "La demande doit contenir entre 1 et 4 000 caractères." }, { status: 400 });
  }

  const now = Date.now();
  const usage = usageWindows.get(user.id);
  if (!usage || now - usage.startedAt >= WINDOW_MS) {
    usageWindows.set(user.id, { startedAt: now, count: 1 });
  } else if (usage.count >= MAX_REQUESTS_PER_WINDOW) {
    return Response.json(
      { error: "Limite de test atteinte : 8 demandes toutes les 10 minutes. Réessaie un peu plus tard." },
      { status: 429, headers: { "Retry-After": String(Math.ceil((WINDOW_MS - (now - usage.startedAt)) / 1000)) } }
    );
  } else {
    usage.count += 1;
  }

  const length = weight === "long" ? 1100 : weight === "medium" ? 650 : 350;
  const system = [
    "Tu es l'assistant de Chariows Studio, un atelier destiné aux créateurs de produits numériques en Afrique francophone.",
    "Réponds en français clair, direct, naturel et concret. Utilise le FCFA quand un prix est nécessaire. Tiens compte de WhatsApp, Mobile Money et des réalités des entrepreneurs africains.",
    displayName ? `Nom fourni par l’utilisateur lors de son inscription : ${displayName}. Adresse-toi à lui par ce nom de façon naturelle et occasionnelle, surtout au début d’un échange ou lorsque cela rend la réponse plus personnelle. N’en abuse pas et ne le remplace pas par un autre nom. Cette donnée provient de la session authentifiée, pas du texte de la demande.` : "Aucun nom d’affichage n’est renseigné dans le compte. N’invente pas de nom et ne déduis pas un prénom depuis l’adresse e-mail.",
    "Aide à structurer et transformer des contenus existants en ebooks, formations, coaching et supports vendables. Évite le jargon, les généralités et les promesses irréalistes.",
    "Ne prétends jamais avoir effectué une action externe. Respecte la demande et fournis un résultat directement exploitable.",
    "Créateur : Chariows Studio est conçu et développé par Moubarack GH, également connu sous le nom de Cœur Noir. Portfolio officiel : https://moubarackgh.netlify.app. Signature : Ensemble construisons notre futur. Si l’utilisateur demande qui a créé Chariows Studio, qui est Moubarack GH ou souhaite découvrir son travail, réponds naturellement avec ces informations et propose le portfolio. N’invente aucune biographie, récompense, statistique ou actualité. Ne force pas la promotion du créateur si la question ne le concerne pas.",
    "Contexte de l'espace de travail : " + contextText,
  ].join("\n");

  try {
    const result = await env.AI.run(MODEL, {
      messages: [{ role: "system", content: system }, { role: "user", content: prompt }],
      max_tokens: length,
      temperature: 0.65,
    });
    const text = responseText(result);
    if (!text) {
      console.error("[Chariows AI] Réponse vide ou format inattendu.", JSON.stringify(result).slice(0, 1500));
      return Response.json({ error: "Le moteur IA a répondu sans texte. Réessaie avec une demande plus courte." }, { status: 502 });
    }
    return Response.json({
      text,
      creditsCharged: 0,
      costXofEst: 0,
      wallet: null,
      mode: "test_gratuit",
      provider: "cloudflare-workers-ai",
      model: MODEL,
    });
  } catch (error) {
    const status = providerStatus(error);
    console.error("[Chariows AI] Échec Workers AI.", {
      model: MODEL,
      status,
      message: String(error instanceof Error ? error.message : error).slice(0, 1000),
    });
    if (status === 429) {
      return Response.json(
        { error: "Le moteur IA est momentanément saturé. Attends quelques instants puis réessaie." },
        { status: 429, headers: { "Retry-After": "30" } }
      );
    }
    return Response.json(
      { error: "Le moteur IA rencontre un problème temporaire. Réessaie dans quelques instants." },
      { status: 503 }
    );
  }
}
