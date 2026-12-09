import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import { Platform } from "react-native";

// This product's own Supabase project (.env: EXPO_PUBLIC_SUPABASE_URL, EXPO_PUBLIC_SUPABASE_ANON_KEY).
const isWeb = Platform.OS === "web";

// A confirm-email link lands with "#…type=signup" and Supabase signs the user in from it. Read the hash before the
// client clears it, so Index can sign them out and send them to the sign-in page instead.
export const fromEmailConfirm = isWeb && typeof window !== "undefined" && /[#&]type=signup(&|$)/.test(window.location.hash);

export const supabase = createClient(process.env.EXPO_PUBLIC_SUPABASE_URL, process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY, {
  auth: {
    ...(isWeb ? {} : { storage: AsyncStorage }), // phones have no localStorage
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: isWeb, // password-reset links
  },
});

// Calls the phone-verification edge function as the signed-in user ("send" or "check").
export const verifyPhone = async (action, phone, code) => {
  const { data, error } = await supabase.functions.invoke("phone-verification", { body: { action, phone, code } });
  if (error) throw new Error((await error.context?.json?.().catch(() => null))?.error || error.message);
  return data;
};

// Uploads a picked image (expo-image-picker asset) to the public `logos` bucket under the company's folder and
// returns its public https URL, which the widget shows. The bucket allows png/jpeg/webp/gif up to 2MB.
const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];

// Web: a big photo or another format the browser can show (AVIF, BMP…) becomes a 512px PNG instead of an error.
const shrinkLogo = (blob) => new Promise((resolve, reject) => {
  const url = URL.createObjectURL(blob);
  const img = new window.Image();
  img.onload = () => {
    const scale = Math.min(1, 512 / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
    URL.revokeObjectURL(url);
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't read that image."))), "image/png");
  };
  img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Use a PNG, JPG, WEBP or GIF image.")); };
  img.src = url;
});

export const uploadLogo = async (companyId, asset) => {
  let blob = await (await fetch(asset.uri)).blob();
  let type = asset.mimeType || blob.type;
  if (isWeb && (blob.size > 2 * 1024 * 1024 || !LOGO_TYPES.includes(type))) {
    blob = await shrinkLogo(blob);
    type = "image/png";
  }
  const ext = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" }[type];
  if (!ext) throw new Error("Use a PNG, JPG, WEBP or GIF image.");
  if (blob.size > 2 * 1024 * 1024) throw new Error("The logo must be 2MB or smaller.");
  // ponytail: replaced or removed logos stay in the bucket (Delete account clears the folder); delete the old file
  // here if storage ever matters.
  const path = `${companyId}/logo-${Date.now()}.${ext}`;
  const { error } = await supabase.storage.from("logos").upload(path, blob, { contentType: type });
  if (error) throw error;
  return supabase.storage.from("logos").getPublicUrl(path).data.publicUrl;
};
