import { useRouter } from "expo-router";
import { CheckCircle2, Circle } from "lucide-react-native";
import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import AppShell, { shell } from "../components/AppShell";
import ShopifyCard from "../components/ShopifyCard";
import { Button, Card, CardHeader, ui } from "../components/ui";
import { authedFetch } from "../lib/serviceUrl";
import { colors, fonts } from "../lib/theme";

// Home: setup checklist, the last 7 days, and the store connection.
export default function Home() {
  const [version, setVersion] = useState(0); // bumped when the store connection changes, so Overview refetches
  return (
    <AppShell>
      {(me) => (
        <>
          <Text style={shell.title} accessibilityRole="header">Welcome{me.full_name ? `, ${me.full_name.split(" ")[0]}` : ""}</Text>
          <Text style={shell.subtitle}>Connect your store, switch the chat on, and the AI answers your visitors.</Text>
          <Overview key={version} />
          <ShopifyCard onChange={() => setVersion((v) => v + 1)} />
        </>
      )}
    </AppShell>
  );
}

function Overview() {
  const router = useRouter();
  const [data, setData] = useState(null);
  useEffect(() => {
    authedFetch("/stats").then(setData).catch(() => setData(null));
  }, []);
  if (!data) return null;

  const { setup, shopify } = data;
  const themeUrl = shopify.theme_editor_url;
  const steps = [
    ["Connect your store", setup.store, null],
    ["Turn on the chat in your theme", setup.chat, themeUrl ? ["Turn on chat", () => window.open(themeUrl, "_blank", "noopener")] : null],
    ["Customize your chatbot", setup.customized, ["Customize", () => router.push("/customize")]],
  ];
  return (
    <>
      {steps.every(([, done]) => done) ? null : (
        <Card>
          <CardHeader title="Get set up" right={`${steps.filter(([, done]) => done).length} of 3 done`} />
          <View style={{ gap: 12 }}>
            {steps.map(([label, done, action]) => (
              <View key={label} style={s.step}>
                {done ? <CheckCircle2 size={18} color={colors.primary} /> : <Circle size={18} color={colors.textSecondary} />}
                <Text style={[ui.body, { flex: 1 }, done && { color: colors.textSecondary, textDecorationLine: "line-through" }]}>{label}</Text>
                {!done && action ? <Button size="sm" onPress={action[1]} accessibilityLabel={action[0]}>{action[0]}</Button> : null}
              </View>
            ))}
          </View>
        </Card>
      )}
      {shopify.missing_scopes?.length ? (
        <Card style={{ gap: 4, borderColor: colors.warning }}>
          <Text style={ui.strong}>Reconnect to let the AI read your policies</Text>
          <Text style={ui.small}>Your store was connected before this permission existed. Disconnect and connect it again below.</Text>
        </Card>
      ) : null}
      <Card>
        <CardHeader title="Last 7 days" />
        <View style={s.stats}>
          {[["Chats", data.chats], ["Orders looked up", data.order_lookups], ["Product searches", data.product_searches]].map(([label, n]) => (
            <View key={label} style={s.stat}>
              <Text style={s.number}>{n}</Text>
              <Text style={ui.small}>{label}</Text>
            </View>
          ))}
        </View>
      </Card>
    </>
  );
}

const s = StyleSheet.create({
  step: { flexDirection: "row", alignItems: "center", gap: 10 },
  stats: { flexDirection: "row", gap: 16 },
  stat: { flex: 1, gap: 2 },
  number: { fontFamily: fonts.heading, fontSize: 30, fontWeight: "600", color: colors.text },
});
