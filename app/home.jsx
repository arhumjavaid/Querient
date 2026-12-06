import { useRouter } from "expo-router";
import { LogOut } from "lucide-react-native";
import { useEffect, useState } from "react";
import { ActivityIndicator, Image, ScrollView, StyleSheet, Text, View } from "react-native";
import { BRAND } from "../components/AuthLayout";
import ShopifyCard from "../components/ShopifyCard";
import { Button } from "../components/ui";
import { supabase } from "../lib/supabase";
import { colors } from "../lib/theme";

// Home: the store connection. Everything a Shopify Chat owner manages lives here.
export default function Home() {
  const router = useRouter();
  const [me, setMe] = useState(null);

  useEffect(() => {
    (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return router.replace("/auth/login");
      const { data } = await supabase
        .from("users")
        .select("full_name, company:companies(name)")
        .eq("auth_user_id", session.user.id)
        .maybeSingle();
      if (!data?.company) return router.replace("/onboarding");
      setMe(data);
    })();
  }, [router]);

  const signOut = async () => {
    await supabase.auth.signOut().catch(() => {});
    router.replace("/auth/login");
  };

  if (!me) {
    return (
      <View style={[s.page, { alignItems: "center", justifyContent: "center" }]}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  return (
    <View style={s.page}>
      <View style={s.topBar}>
        <View style={s.brand}>
          <Image source={require("../assets/images/logo-mark.png")} style={s.logo} resizeMode="contain" />
          <Text style={s.brandName}>{BRAND}</Text>
        </View>
        <View style={s.account}>
          <Text style={s.accountText} numberOfLines={1}>{me.company.name}</Text>
          <Button icon={LogOut} size="sm" onPress={signOut} accessibilityLabel="Sign out">Sign out</Button>
        </View>
      </View>
      <ScrollView contentContainerStyle={s.content}>
        <View style={s.column}>
          <Text style={s.title} accessibilityRole="header">Welcome{me.full_name ? `, ${me.full_name.split(" ")[0]}` : ""}</Text>
          <Text style={s.subtitle}>Connect your store, switch the chat on, and the AI answers your shoppers.</Text>
          <ShopifyCard />
        </View>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  topBar: {
    height: 60, paddingHorizontal: 20, flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    borderBottomWidth: 1, borderBottomColor: colors.border, backgroundColor: colors.card,
  },
  brand: { flexDirection: "row", alignItems: "center", gap: 10 },
  logo: { width: 28, height: 28 },
  brandName: { fontSize: 16, fontWeight: "800", color: colors.text },
  account: { flexDirection: "row", alignItems: "center", gap: 12, flexShrink: 1, marginLeft: 12 },
  accountText: { fontSize: 13.5, color: colors.textSecondary, flexShrink: 1 },
  content: { padding: 24, alignItems: "center" },
  column: { width: "100%", maxWidth: 720, gap: 16 },
  title: { fontSize: 24, fontWeight: "800", color: colors.text, letterSpacing: -0.4 },
  subtitle: { fontSize: 14.5, color: colors.textSecondary, marginTop: -8 },
});
