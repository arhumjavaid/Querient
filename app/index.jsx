import { useRouter } from "expo-router";
import { useEffect } from "react";
import { ActivityIndicator, Platform, View } from "react-native";
import Landing from "../components/landing/Landing";
import { fromEmailConfirm, supabase } from "../lib/supabase";
import { colors } from "../lib/theme";

// Where to go: signed out → sign in; signed in without a company → onboarding; otherwise → Home.
export async function nextScreen() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return "/auth/login";
  const { data } = await supabase.from("users").select("company_id").eq("auth_user_id", session.user.id).maybeSingle();
  return data?.company_id ? "/home" : "/onboarding";
}

// On the web, / is the public landing page. A confirm-email link (it lands on /) and the phone app still redirect.
export default function Index() {
  return Platform.OS === "web" && !fromEmailConfirm ? <Landing /> : <Redirect />;
}

function Redirect() {
  const router = useRouter();
  useEffect(() => {
    // Just confirmed their email: drop the session the link created, so they sign in themselves.
    const next = fromEmailConfirm
      ? supabase.auth.getSession().then(() => supabase.auth.signOut({ scope: "local" })).then(() => "/auth/login?confirmed=1")
      : nextScreen();
    next.then((path) => router.replace(path)).catch(() => router.replace("/auth/login"));
  }, [router]);
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.background }}>
      <ActivityIndicator color={colors.primary} />
    </View>
  );
}
