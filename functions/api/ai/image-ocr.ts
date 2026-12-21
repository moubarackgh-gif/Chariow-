interface Env { AI: { run: (model: string, input: Record<string, unknown>) => Promise<any> }; }
const SUPABASE_URL = "https://vrpytytlosragvmfadev.supabase.co";
const SUPABASE_KEY = "sb_publishable_GzW2-uomhYdelZ1vo0-5TA_dC9sUXQd";
const usage = new Map<string, { startedAt: number; count: number }>();
export async function onRequestPost({ request, env }: { request: Request; env: Env }): Promise<Response> {
  const auth = request.headers.get("Authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!token) return Response.json({ error: "Connexion requise." }, { status: 401 });
  const identity = await fetch(SUPABASE_URL + "/auth/v1/user", { headers: { apikey: SUPABASE_KEY, Authorization: "Bearer " + token } });
  if (!identity.ok) return Response.json({ error: "Session expirée. Reconnecte-toi." }, { status: 401 });
  const user = await identity.json() as { id?: string };
  if (!user.id || !env.AI) return Response.json({ error: "Service IA indisponible." }, { status: 503 });
  let body: any;
  try { body = await request.json(); } catch { return Response.json({ error: "Requête invalide." }, { status: 400 }); }
  const image = String(body?.image || "");
  if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(image) || image.length > 5500000) return Response.json({ error: "Image invalide ou trop lourde (maximum 4 Mo)." }, { status: 400 });
  const now = Date.now();
  const prior = usage.get(user.id);
  if (prior && now - prior.startedAt < 600000 && prior.count >= 5) return Response.json({ error: "Limite de lecture atteinte : 5 analyses toutes les 10 minutes." }, { status: 429 });
  if (!prior || now - prior.startedAt >= 600000) usage.set(user.id, { startedAt: now, count: 1 }); else prior.count += 1;
  try {
    const result = await env.AI.run("@cf/moondream/moondream3.1-9B-A2B", {
      task: "query", image,
      question: "Transcris fidèlement tous les textes, mots, chiffres et phrases lisibles dans cette image. Conserve l'ordre de lecture et les retours à la ligne. N'invente rien. Si aucun texte n'est lisible, réponds exactement : Aucun texte lisible.",
      reasoning: false, max_tokens: 700, temperature: 0.1, stream: false
    });
    const answer = String(result?.answer || result?.response || result?.result?.answer || "").trim();
    if (!answer) return Response.json({ error: "L'IA n'a pas réussi à lire le texte de cette image." }, { status: 502 });
    return Response.json({ text: answer, provider: "moondream", mode: "ocr" });
  } catch (error) {
    console.error("[Chariows OCR]", String(error instanceof Error ? error.message : error).slice(0, 800));
    return Response.json({ error: "Lecture IA indisponible pour le moment." }, { status: 503 });
  }
}