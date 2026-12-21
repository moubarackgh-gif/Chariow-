interface Env {
  AI: { run: (model: string, input: Record<string, unknown>) => Promise<any> };
}

const SUPABASE_URL = "https://vrpytytlosragvmfadev.supabase.co";
const SUPABASE_KEY = "sb_publishable_GzW2-uomhYdelZ1vo0-5TA_dC9sUXQd";

// Limite de test par compte et par instance Pages.
const imageUsage = new Map<string, { startedAt: number; count: number }>();
const WINDOW_MS = 10 * 60 * 1000;
const MAX_IMAGES_PER_WINDOW = 2;

export async function onRequestPost(context: { request: Request; env: Env }): Promise<Response> {
  const { request, env } = context;
  const auth = request.headers.get("Authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!token) return Response.json({ error: "Connexion requise." }, { status: 401 });

  const identity = await fetch(SUPABASE_URL + "/auth/v1/user", {
    headers: { apikey: SUPABASE_KEY, Authorization: "Bearer " + token },
  });
  if (!identity.ok) return Response.json({ error: "Session expirée. Reconnecte-toi." }, { status: 401 });
  const user = await identity.json() as { id?: string };
  if (!user.id) return Response.json({ error: "Compte utilisateur non vérifié." }, { status: 401 });
  if (!env.AI || typeof env.AI.run !== "function") {
    return Response.json({ error: "Le service IA n'est pas configuré sur ce déploiement." }, { status: 503 });
  }

  let body: any;
  try { body = await request.json(); } catch {
    return Response.json({ error: "Requête invalide." }, { status: 400 });
  }
  const prompt = String(body?.prompt || "").trim();
  const ratio = ["1:1", "3:4", "4:3", "9:16", "16:9"].includes(body?.aspectRatio) ? body.aspectRatio : "1:1";
  if (!prompt || prompt.length > 1500) {
    return Response.json({ error: "La description doit contenir entre 1 et 1 500 caractères." }, { status: 400 });
  }
  if (body?.sourceImageBase64) {
    return Response.json({ error: "La retouche d'une image importée n'est pas incluse dans ce test. Lance une création à partir d'une description." }, { status: 400 });
  }

  const now = Date.now();
  const usage = imageUsage.get(user.id);
  if (!usage || now - usage.startedAt >= WINDOW_MS) {
    imageUsage.set(user.id, { startedAt: now, count: 1 });
  } else if (usage.count >= MAX_IMAGES_PER_WINDOW) {
    return Response.json(
      { error: "Limite de test atteinte : 2 images toutes les 10 minutes. Réessaie un peu plus tard." },
      { status: 429, headers: { "Retry-After": String(Math.ceil((WINDOW_MS - (now - usage.startedAt)) / 1000)) } }
    );
  } else {
    usage.count += 1;
  }

  const composition = ratio === "3:4" ? "vertical 3:4" : ratio === "9:16" ? "vertical 9:16" : ratio === "16:9" ? "horizontal 16:9" : ratio === "4:3" ? "horizontal 4:3" : "carré 1:1";
  try {
    const result = await env.AI.run("@cf/black-forest-labs/flux-1-schnell", {
      prompt: "Crée uniquement une illustration visuelle, sans aucun élément typographique. " + prompt + ". Composition " + composition + ". CONTRAINTE ABSOLUE : image sans texte, sans mots, sans lettres, sans chiffres, sans typographie, sans logo, sans signature, sans filigrane, sans interface, sans panneau avec écriture. Ne tente jamais de reproduire les mots éventuellement présents dans la demande. Laisse les zones où un titre ou un texte pourrait être ajouté propres et visuellement dégagées. L’utilisateur ajoutera lui-même tous les textes dans l’éditeur.",
      steps: 4,
    });
    const image = String(result?.image || "").trim();
    if (!image) throw new Error("EMPTY_IMAGE");
    return Response.json({
      imageUrl: "data:image/jpeg;charset=utf-8;base64," + image,
      creditsCharged: 0,
      costXofEst: 0,
      wallet: null,
      provider: "cloudflare-workers-ai",
      model: "@cf/black-forest-labs/flux-1-schnell",
      mode: "test_gratuit",
    });
  } catch {
    return Response.json({ error: "Le quota IA gratuit ou le service de génération est temporairement indisponible. Réessaie plus tard." }, { status: 503 });
  }
}
