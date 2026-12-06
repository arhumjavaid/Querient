import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import CompanyProfileForm from "../components/CompanyProfileForm";
import { supabase } from "../lib/supabase";
import { colors } from "../lib/theme";

// The same onboarding form as chat_platform: company + owner details, then Home.
export default function Onboarding() {
  const router = useRouter();
  const [user, setUser] = useState(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data?.user) setUser(data.user);
      else router.replace("/auth/login");
    });
  }, [router]);

  if (!user) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: colors.background }}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }
  return <CompanyProfileForm authUserId={user.id} initialEmail={user.email || ""} onAlreadyFilled={() => router.replace("/home")} />;
}
