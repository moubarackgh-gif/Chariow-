interface Env {
  AI: { run: (model: string, input: Record<string, unknown>) => Promise<any> };
}
const SUPABASE_URL = "https://vrpytytlosragvmfadev.supabase.co";
const SUPABASE_KEY = "sb_publishable_GzW2-uomhYdelZ1vo0-5TA_dC9sUXQd";
const usage = new Map<string, { startedAt: number; count: number }>();
const WINDOW_MS = 10 * 60 * 1000;
const MAX_RECONSTRUCTIONS = 2;
function dataUriBytes(value: string): number { return Math.floor((value.split(",")[1] || "").length * 0.75); }
export async function onRequestPost({ request, env }: { request: Request; env: Env }): Promise<Response> {
  const auth = request.headers.get("Authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!token) return Response.json({ error: "Connexion requise." }, { status: 401 });
  const identity = await fetch(SUPABASE_URL + "/auth/v1/user", { headers: { apikey: SUPABASE_KEY, Authorization: "Bearer " + token } });
  if (!identity.ok) return Response.json({ error: "Session expirée. Reconnecte-toi." }, { status: 401 });
  const user = await identity.json() as { id?: string };
  if (!user.id) return Response.json({ error: "Compte utilisateur non vérifié." }, { status: 401 });
  if (!env.AI || typeof env.AI.run !== "function") return Response.json({ error: "Le service IA n'est pas configuré." }, { status: 503 });
  let body: any;
  try { body = await request.json(); } catch { return Response.json({ error: "Requête invalide." }, { status: 400 }); }
  const image = String(body?.image || "");
  const mask = String(body?.mask || "");
  const prompt = String(body?.prompt || "Remove all text and lettering from the masked area. Reconstruct the original background naturally, preserving nearby textures, lighting, colors and objects. Do not add any text, letters, logos or watermark.");
  if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(image) || !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(mask)) {
    return Response.json({ error: "Image ou masque invalide. Utilise un PNG, JPG ou WebP." }, { status: 400 });
  }
  if (dataUriBytes(image) > 4_500_000 || dataUriBytes(mask) > 4_500_000) return Response.json({ error: "Image trop lourde. Réduis sa taille avant de recommencer." }, { status: 413 });
  const now = Date.now();
  const window = usage.get(user.id);
  if (!window || now - window.startedAt >= WINDOW_MS) usage.set(user.id, { startedAt: now, count: 1 });
  else if (window.count >= MAX_RECONSTRUCTIONS) return Response.json({ error: "Limite de test atteinte : 2 reconstructions toutes les 10 minutes." }, { status: 429, headers: { "Retry-After": String(Math.ceil((WINDOW_MS - (now - window.startedAt)) / 1000)) } });
  else window.count += 1;
  try {
    const result = await env.AI.run("black-forest-labs/flux-fill-pro", {
      image, mask, prompt, steps: 28, guidance: 45, output_format: "png", prompt_upsampling: false,
    });
    const output = result?.result || result;
    const imageUrl = typeof output?.image === "string" ? output.image : typeof output?.url === "string" ? output.url : "";
    if (!imageUrl || (!imageUrl.startsWith("https://") && !imageUrl.startsWith("data:image/"))) {
      console.error("[Chariows inpaint] Unexpected provider output.", JSON.stringify(result).slice(0, 1200));
      return Response.json({ error: "Le moteur de reconstruction n'a pas renvoyé d'image exploitable." }, { status: 502 });
    }
    return Response.json({ imageUrl, provider: "black-forest-labs", model: "flux-fill-pro", mode: "inpainting" });
  } catch (error) {
    console.error("[Chariows inpaint] Provider error.", String(error instanceof Error ? error.message : error).slice(0, 1000));
    return Response.json({ error: "La reconstruction IA est indisponible pour le moment. Vérifie que le service FLUX Fill est activé sur Cloudflare." }, { status: 503 });
  }
}