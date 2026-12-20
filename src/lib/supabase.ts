import { createClient } from "@supabase/supabase-js";

// The URL and publishable key are public client configuration, never service-role secrets.
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || "https://vrpytytlosragvmfadev.supabase.co";
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_ANON_KEY || "sb_publishable_GzW2-uomhYdelZ1vo0-5TA_dC9sUXQd";

export const supabase = createClient(supabaseUrl, supabasePublishableKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});
