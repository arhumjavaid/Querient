// The backend (backend/main.py). In production it also serves this dashboard, so it's the page's own address;
// in local dev (Expo on :8081) set EXPO_PUBLIC_API_URL=http://localhost:8000.
export const SERVICE_URL = (process.env.EXPO_PUBLIC_API_URL || (typeof window !== "undefined" ? window.location.origin : "")).replace(/\/$/, "");
