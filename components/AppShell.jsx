import { Link, usePathname, useRouter } from "expo-router";
import { LogOut } from "lucide-react-native";
import { useEffect, useState } from "react";
import { ActivityIndicator, Platform, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { supabase } from "../lib/supabase";
import { colors, fonts } from "../lib/theme";
import { Wordmark } from "./Logo";
import { Button } from "./ui";

const TABS = [["/home", "Home"], ["/conversations", "Conversations"], ["/tickets", "Tickets"], ["/customize", "Chatbot"], ["/account", "Account"]];

// The top bar every signed-in screen shares: logo, the tabs in a floating pill, company and Sign out. Checks the session and company, then renders children(me).
// `wide` widens the page column (720 → 1200px) for two-column screens like Chatbot.
export default function AppShell({ children, wide }) {
  const router = useRouter();
  const path = usePathname();
  const narrow = useWindowDimensions().width < 768;
  const [me, setMe] = useState(null);

  useEffect(() => {
    (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return router.replace("/auth/login");
      const { data } = await supabase
        .from("users")
        .select("full_name, company:companies(id, name, email)")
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
      <View style={[s.topBar, narrow && s.topBarNarrow]}>
        <View style={s.brand}><Wordmark size={narrow ? 19 : 21} /></View>
        {/* Phones: the pill gets its own full-width row under the logo (still scrolls on very small screens). */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={narrow ? s.tabsRow : s.tabsScroll} contentContainerStyle={s.tabsCenter}>
          <View style={s.pill} accessibilityRole="tablist">
            {TABS.map(([href, label]) => {
              const on = path === href || path.startsWith(href + "/");
              return (
                <Link key={href} href={href} accessibilityRole="tab" aria-selected={on} style={[s.tab, narrow && s.tabNarrow, on && s.tabOn]}>
                  {label}
                </Link>
              );
            })}
          </View>
        </ScrollView>
        <View style={[s.account, narrow && s.accountNarrow]}>
          {narrow ? null : <Text style={s.accountText} numberOfLines={1}>{me.company.name}</Text>}
          <Button icon={LogOut} size="sm" onPress={signOut} accessibilityLabel="Sign out">{narrow ? null : "Sign out"}</Button>
        </View>
      </View>
      <ScrollView contentContainerStyle={s.content}>
        <View style={[s.column, wide && { maxWidth: 1200 }]}>{children(me)}</View>
      </ScrollView>
    </View>
  );
}

export const shell = StyleSheet.create({
  title: { fontFamily: fonts.heading, fontSize: 30, fontWeight: "600", color: colors.text, letterSpacing: -0.5 },
  subtitle: { fontSize: 15, color: colors.textSecondary, marginTop: -8 },
});

const web = (st) => (Platform.OS === "web" ? st : {});
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  topBar: { height: 72, paddingHorizontal: 24, flexDirection: "row", alignItems: "center", gap: 16 },
  topBarNarrow: { height: "auto", paddingHorizontal: 16, paddingTop: 12, flexWrap: "wrap", justifyContent: "space-between", rowGap: 10, columnGap: 8 },
  brand: { flexDirection: "row", alignItems: "center" },
  tabsScroll: { flex: 1 },
  tabsRow: { width: "100%", order: 3 },
  tabsCenter: { flexGrow: 1, justifyContent: "center", alignItems: "center", paddingVertical: 6 },
  pill: {
    flexDirection: "row", gap: 2, padding: 4, borderRadius: 999, backgroundColor: colors.card,
    borderWidth: 1, borderColor: colors.border, ...web({ boxShadow: "0px 2px 10px rgba(4, 35, 38, 0.06)" }),
  },
  tab: {
    paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999,
    fontSize: 14, fontWeight: "600", color: colors.textSecondary, textDecorationLine: "none",
  },
  tabNarrow: { paddingHorizontal: 10, fontSize: 13.5 },
  tabOn: { backgroundColor: colors.primary, color: colors.buttonText },
  account: { flexDirection: "row", alignItems: "center", gap: 12, flexShrink: 1 },
  accountNarrow: { order: 2 },
  accountText: { fontSize: 14, color: colors.textSecondary, flexShrink: 1, maxWidth: 200 },
  content: { padding: 24, paddingTop: 12, alignItems: "center" },
  column: { width: "100%", maxWidth: 760, gap: 16 },
});
