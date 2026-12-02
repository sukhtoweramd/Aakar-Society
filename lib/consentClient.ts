// Public (not logged in) Supabase client for the consent pages (LG_06). It keeps NO session in the browser and never reads the app's login:
// the person answering a link is not a member and must not be treated as one. Only the publishable key is used.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_URL, SUPABASE_KEY } from "./supabaseClient";

let client: SupabaseClient<any, "public", any> | null = null;
export function consentClient() {
  if (!client) client = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
  return client;
}

/** A short random value kept only in this browser tab, so the database can tell "answered on the same device that created the link" (stored as a hash only). */
export async function deviceHash(): Promise<string | null> {
  try {
    let id = localStorage.getItem("consent-device");
    if (!id) { const b = new Uint8Array(16); crypto.getRandomValues(b); id = Array.from(b).map((x) => x.toString(16).padStart(2, "0")).join(""); localStorage.setItem("consent-device", id); }
    const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(id));
    return Array.from(new Uint8Array(d)).map((x) => x.toString(16).padStart(2, "0")).join("");
  } catch { return null; }
}
