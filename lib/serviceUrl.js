import { supabase } from "./supabase";

// The backend (backend/main.py). In production it also serves this dashboard, so it's the page's own address;
// in local dev (Expo on :8081) set EXPO_PUBLIC_API_URL=http://localhost:8000.
export const SERVICE_URL = (process.env.EXPO_PUBLIC_API_URL || (typeof window !== "undefined" ? window.location.origin : "")).replace(/\/$/, "");

// A backend call as the signed-in owner. Throws the server's message on errors.
export async function authedFetch(path, method = "GET") {
  const { data: { session } } = await supabase.auth.getSession();
  const res = await fetch(`${SERVICE_URL}${path}`, { method, headers: { Authorization: `Bearer ${session?.access_token || ""}` } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.detail || `The service returned ${res.status}`);
  return data;
}
