export interface AuthUser {
  id: string;
  email?: string;
  user_metadata?: Record<string, unknown>;
}
export interface AuthSession {
  access_token: string;
  refresh_token: string;
  expires_at: number;
  user: AuthUser;
}

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || "https://vrpytytlosragvmfadev.supabase.co";
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || "sb_publishable_GzW2-uomhYdelZ1vo0-5TA_dC9sUXQd";
const STORAGE_KEY = "chariows_studio_auth_session";
type AuthEvent = "INITIAL_SESSION" | "SIGNED_IN" | "SIGNED_OUT" | "TOKEN_REFRESHED" | "PASSWORD_RECOVERY";
type Listener = (event: AuthEvent, session: AuthSession | null) => void;
const listeners = new Set<Listener>();
let currentSession: AuthSession | null = null;

function persist(session: AuthSession | null) {
  currentSession = session;
  try {
    if (session) localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    else localStorage.removeItem(STORAGE_KEY);
  } catch { /* storage may be unavailable */ }
}
function emit(event: AuthEvent, session: AuthSession | null) {
  for (const listener of listeners) listener(event, session);
}
function readSaved(): AuthSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    return parsed?.access_token && parsed?.refresh_token ? parsed : null;
  } catch { return null; }
}
function authHeaders(token?: string): HeadersInit {
  return { apikey: SUPABASE_KEY, "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) };
}
async function parseResponse<T>(response: Response): Promise<T> {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = data.msg || data.message || data.error_description || data.error || "La demande n'a pas abouti.";
    throw new Error(String(message));
  }
  return data as T;
}
function normalizeSession(data: any): AuthSession | null {
  if (!data?.access_token || !data?.refresh_token || !data?.user) return null;
  return {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: Number(data.expires_at || (Math.floor(Date.now() / 1000) + Number(data.expires_in || 3600))),
    user: data.user,
  };
}
async function refreshSession(): Promise<AuthSession | null> {
  const saved = currentSession || readSaved();
  if (!saved?.refresh_token) return null;
  try {
    const response = await fetch(SUPABASE_URL + "/auth/v1/token?grant_type=refresh_token", {
      method: "POST", headers: authHeaders(), body: JSON.stringify({ refresh_token: saved.refresh_token }),
    });
    const next = normalizeSession(await parseResponse<any>(response));
    if (!next) throw new Error("Session invalide");
    persist(next); emit("TOKEN_REFRESHED", next); return next;
  } catch {
    persist(null); emit("SIGNED_OUT", null); return null;
  }
}
async function initializeFromUrl() {
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  const accessToken = hash.get("access_token");
  const refreshToken = hash.get("refresh_token");
  if (accessToken && refreshToken) {
    try {
      const response = await fetch(SUPABASE_URL + "/auth/v1/user", { headers: authHeaders(accessToken) });
      const user = await parseResponse<AuthUser>(response);
      const session: AuthSession = {
        access_token: accessToken, refresh_token: refreshToken,
        expires_at: Math.floor(Date.now() / 1000) + Number(hash.get("expires_in") || 3600),
        user,
      };
      persist(session);
      emit(hash.get("type") === "recovery" ? "PASSWORD_RECOVERY" : "SIGNED_IN", session);
    } catch { /* invalid or expired callback */ }
  } else {
    currentSession = readSaved();
    if (currentSession && currentSession.expires_at <= Math.floor(Date.now() / 1000) + 90) await refreshSession();
  }
}
const ready = typeof window !== "undefined" ? initializeFromUrl() : Promise.resolve();

export const supabase = {
  auth: {
    async refreshSession() {
      const session = await refreshSession();
      return { data: { session } };
    },
    async getSession() {
      await ready;
      let session = currentSession || readSaved();
      if (session && session.expires_at <= Math.floor(Date.now() / 1000) + 90) session = await refreshSession();
      return { data: { session } };
    },
    onAuthStateChange(callback: Listener) {
      listeners.add(callback);
      void this.getSession().then(({ data }) => callback("INITIAL_SESSION", data.session));
      return { data: { subscription: { unsubscribe: () => listeners.delete(callback) } } };
    },
    async signUp({ email, password, options }: { email: string; password: string; options?: { data?: Record<string, unknown>; emailRedirectTo?: string } }) {
      const redirect = options?.emailRedirectTo ? "?redirect_to=" + encodeURIComponent(options.emailRedirectTo) : "";
      const response = await fetch(SUPABASE_URL + "/auth/v1/signup" + redirect, {
        method: "POST", headers: authHeaders(), body: JSON.stringify({ email, password, data: options?.data || {} }),
      });
      const data = await parseResponse<any>(response);
      const session = normalizeSession(data);
      if (session) { persist(session); emit("SIGNED_IN", session); }
      return { data: { session, user: data.user || null }, error: null };
    },
    async signInWithPassword({ email, password }: { email: string; password: string }) {
      const response = await fetch(SUPABASE_URL + "/auth/v1/token?grant_type=password", {
        method: "POST", headers: authHeaders(), body: JSON.stringify({ email, password }),
      });
      const data = await parseResponse<any>(response);
      const session = normalizeSession(data);
      if (!session) throw new Error("Supabase n'a pas retourné de session valide.");
      persist(session); emit("SIGNED_IN", session);
      return { data: { session, user: session.user }, error: null };
    },
    async resetPasswordForEmail(email: string, options?: { redirectTo?: string }) {
      const redirect = options?.redirectTo ? "?redirect_to=" + encodeURIComponent(options.redirectTo) : "";
      const response = await fetch(SUPABASE_URL + "/auth/v1/recover" + redirect, {
        method: "POST", headers: authHeaders(), body: JSON.stringify({ email }),
      });
      await parseResponse<any>(response);
      return { data: {}, error: null };
    },
    async updateUser(attributes: { password: string }) {
      const { data: { session } } = await this.getSession();
      if (!session) throw new Error("Le lien de récupération est expiré. Demande-en un nouveau.");
      const response = await fetch(SUPABASE_URL + "/auth/v1/user", {
        method: "PUT", headers: authHeaders(session.access_token), body: JSON.stringify(attributes),
      });
      const user = await parseResponse<AuthUser>(response);
      return { data: { user }, error: null };
    },
    async signOut() {
      const { data: { session } } = await this.getSession();
      if (session) {
        await fetch(SUPABASE_URL + "/auth/v1/logout?scope=global", { method: "POST", headers: authHeaders(session.access_token) }).catch(() => {});
      }
      persist(null); emit("SIGNED_OUT", null);
      return { error: null };
    },
  },
};

if (typeof window !== "undefined") {
  window.setInterval(() => {
    const session = currentSession || readSaved();
    if (session && session.expires_at <= Math.floor(Date.now() / 1000) + 120) void refreshSession();
  }, 60_000);
}
