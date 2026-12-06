import { useRouter } from "expo-router";
import { useEffect } from "react";
import { ActivityIndicator, View } from "react-native";
import { supabase } from "../lib/supabase";
import { colors } from "../lib/theme";

// Where to go: signed out → sign in; signed in without a company → onboarding; otherwise → Home.
export async function nextScreen() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return "/auth/login";
  const { data } = await supabase.from("users").select("company_id").eq("auth_user_id", session.user.id).maybeSingle();
  return data?.company_id ? "/home" : "/onboarding";
}

export default function Index() {
  const router = useRouter();
  useEffect(() => {
    nextScreen().then((path) => router.replace(path)).catch(() => router.replace("/auth/login"));
  }, [router]);
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.background }}>
      <ActivityIndicator color={colors.primary} />
    </View>
  );
}
