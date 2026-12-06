import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import { Platform } from "react-native";

// This product's own Supabase project (.env: EXPO_PUBLIC_SUPABASE_URL, EXPO_PUBLIC_SUPABASE_ANON_KEY).
const isWeb = Platform.OS === "web";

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
