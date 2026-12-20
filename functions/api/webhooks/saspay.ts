interface Env { SASPAY_WEBHOOK_SECRET?: string; SUPABASE_SERVICE_ROLE_KEY?: string; }
const SUPABASE_URL = "https://vrpytytlosragvmfadev.supabase.co";
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
export async function onRequestPost({ request, env }: { request: Request; env: Env }): Promise<Response> {
  if (!env.SASPAY_WEBHOOK_SECRET || !env.SUPABASE_SERVICE_ROLE_KEY) return new Response("Webhook not configured", { status: 503 });
  const raw = await request.text();
  if (raw.length > 64000) return new Response("Payload too large", { status: 413 });
  const timestamp = request.headers.get("X-Webhook-Timestamp") || "";
  const signature = request.headers.get("X-Webhook-Signature") || "";
  const seconds = Number(timestamp);
  if (!/^[0-9]{10}$/.test(timestamp) || !Number.isFinite(seconds) || Math.abs(Date.now() / 1000 - seconds) > 300) return new Response("Invalid timestamp", { status: 403 });
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(env.SASPAY_WEBHOOK_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const digest = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(timestamp + "." + raw));
  const expected = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
  if (!safeEqual(signature.toLowerCase(), expected)) return new Response("Invalid signature", { status: 403 });
  let payload: any;
  try { payload = JSON.parse(raw); } catch { return new Response("Invalid JSON", { status: 400 }); }
  const event = String(payload?.event || request.headers.get("X-Webhook-Event") || "");
  const data = payload?.data || {};
  if (!["transaction.success", "transaction.failed", "transaction.cancelled"].includes(event)) return new Response("Ignored", { status: 200 });
  const orderId = String(data?.metadata?.order_id || "");
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) return new Response("Missing order metadata", { status: 400 });
  const status = event === "transaction.success" && data.status === "SUCCESS" ? "paid" : event === "transaction.failed" ? "failed" : event === "transaction.cancelled" ? "cancelled" : null;
  if (!status) return new Response("Unconfirmed transaction", { status: 202 });
  const update = await fetch(SUPABASE_URL + "/rest/v1/saspay_payment_orders?id=eq." + encodeURIComponent(orderId) + "&status=eq.pending", {
    method: "PATCH",
    headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: "Bearer " + env.SUPABASE_SERVICE_ROLE_KEY, "Content-Type": "application/json", Prefer: "return=minimal" },
    body: JSON.stringify({ status, saspay_transaction_id: data.id || null, paid_at: status === "paid" ? new Date().toISOString() : null, event_payload: payload, updated_at: new Date().toISOString() })
  });
  if (!update.ok) { console.error("[SasPay webhook] Database update failed.", await update.text().catch(() => "")); return new Response("Persistence failed", { status: 500 }); }
  return new Response("OK", { status: 200 });
}