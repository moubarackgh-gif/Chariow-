import { authenticateAiUser, getQuotaWalletState } from "../_shared/aiQuota";

export async function onRequestGet({ request }: { request: Request }): Promise<Response> {
  const auth = await authenticateAiUser(request);
  if (auth instanceof Response) return auth;
  try {
    const wallet = await getQuotaWalletState(auth.token, auth.user.id);
    return Response.json({ wallet });
  } catch (error) {
    console.error("[Chariows wallet] Read failed:", String(error instanceof Error ? error.message : error).slice(0, 500));
    return Response.json({ error: "Impossible de charger le portefeuille de quotas." }, { status: 503 });
  }
}
