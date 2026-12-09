import { useLocalSearchParams, useRouter } from "expo-router";
import { ExternalLink, ShoppingBag, Trash2 } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Platform, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import Toast from "react-native-toast-message";
import { supabase } from "../lib/supabase";
import { colors } from "../lib/theme";
import { SERVICE_URL } from "../lib/serviceUrl";
import { Button, Field, Pill } from "./ui";

const SHOPIFY_GREEN = "#4D7A2F";
const CALLBACK_ERRORS = {
  invalid: "Shopify's reply couldn't be verified. Please try again.",
  expired: "The connection took too long. Please try again.",
  token: "Shopify didn't give us access. Please try again.",
  taken: "This Shopify store is already connected to another account. Disconnect it there first.",
};
// A secret that never leaves this browser until /finish: only the browser that started a connection can finish it.
const VERIFIER_KEY = "shopify_connect_verifier";

async function newVerifierHash() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const verifier = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  sessionStorage.setItem(VERIFIER_KEY, verifier);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

async function call(path, method = "GET", body) {
  const { data: { session } } = await supabase.auth.getSession();
  const res = await fetch(`${SERVICE_URL}/integrations/shopify${path}`, {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token || ""}` },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.detail || `The service returned ${res.status}`);
  return data;
}

/**
 * Home (website): connect a Shopify store so the chat runs on it and the AI answers order and product
 * questions (README.md). Shopify sends the owner back to /home with ?shopify=finish&nonce=..., and this card
 * finishes the connection as the signed-in owner.
 */
export default function ShopifyCard({ onChange }) {
  const params = useLocalSearchParams();
  const router = useRouter();
  const [status, setStatus] = useState(null);
  const [mode, setMode] = useState("idle"); // idle | enter | disconnect
  const [shop, setShop] = useState("");
  const [busy, setBusy] = useState(false);
  const finishing = useRef(false);

  useEffect(() => {
    call("").then(setStatus).catch(() => setStatus(false));
  }, []);

  // Back from Shopify (or opened from Shopify admin). Reacts once to URL params, then clears them.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    const clearParams = () => router.replace("/home");
    if (params.shopify === "finish" && params.nonce && !finishing.current) {
      finishing.current = true;
      setBusy(true);
      const verifier = sessionStorage.getItem(VERIFIER_KEY) || "";
      sessionStorage.removeItem(VERIFIER_KEY);
      call("/finish", "POST", { nonce: String(params.nonce), verifier })
        .then((s) => {
          setStatus(s);
          setMode("idle");
          onChange?.();
          Toast.show({ type: "success", text1: "Shopify connected", text2: `${s.shop}. Now turn the chat on in Shopify.` });
        })
        .catch((e) => Toast.show({ type: "error", text1: "Couldn't connect Shopify", text2: e.message }))
        .finally(() => { setBusy(false); clearParams(); });
    } else if (params.shopify_shop) {
      setShop(String(params.shopify_shop));
      setMode("enter");
      clearParams();
    } else if (params.shopify_error) {
      Toast.show({ type: "error", text1: "Couldn't connect Shopify", text2: CALLBACK_ERRORS[params.shopify_error] || CALLBACK_ERRORS.invalid });
      clearParams();
    }
  }, [params.shopify, params.nonce, params.shopify_shop, params.shopify_error]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const connect = async () => {
    setBusy(true);
    try {
      const { auth_url } = await call("/start", "POST", { shop, verifier_hash: await newVerifierHash() });
      window.location.assign(auth_url); // Shopify's approval screen, then back to this page
    } catch (e) {
      Toast.show({ type: "error", text1: "Couldn't start the connection", text2: e.message });
      setBusy(false);
    }
  };

  const disconnect = async () => {
    setBusy(true);
    try {
      setStatus(await call("", "DELETE"));
      onChange?.();
      setMode("idle");
      setShop("");
      Toast.show({ type: "success", text1: "Shopify disconnected" });
    } catch (e) {
      Toast.show({ type: "error", text1: "Couldn't disconnect", text2: e.message });
    } finally {
      setBusy(false);
    }
  };

  if (Platform.OS !== "web" || status === null) return null;

  const connected = status && status.connected;
  const reconnect = connected && status.status === "reconnect";
  const pill = reconnect ? <Pill tone="warn">Reconnect</Pill> : connected ? <Pill tone="ok">Connected</Pill> : <Pill>Not connected</Pill>;

  return (
    <View style={styles.integrationCard}>
      <View style={styles.integrationHeader}>
        <View style={[styles.integrationIcon, { backgroundColor: SHOPIFY_GREEN + "20" }]}>
          <ShoppingBag size={24} color={SHOPIFY_GREEN} />
        </View>
        <View style={styles.integrationInfo}>
          <Text style={styles.integrationName}>Shopify</Text>
          <Text style={styles.integrationDescription}>
            Put the chat on your Shopify store and let the AI answer order and product questions.
          </Text>
        </View>
        <View style={styles.integrationStatus}>{pill}</View>
      </View>

      {status === false ? (
        <Text style={o.small}>Couldn&apos;t load the Shopify connection. Try again later.</Text>
      ) : !status.configured && !connected ? (
        <Text style={o.small}>Shopify connections aren&apos;t available yet.</Text>
      ) : mode === "enter" ? (
        <View style={{ gap: 10 }}>
          <Field
            label="Store address"
            value={shop}
            onChangeText={setShop}
            placeholder="ali-shoes.myshopify.com"
            hint="Find it in Shopify admin under Settings → Domains. You can also paste your store link."
            autoCapitalize="none"
            autoCorrect={false}
            onSubmitEditing={() => shop.trim() && connect()}
          />
          <View style={o.row}>
            <Button variant="primary" disabled={busy || !shop.trim()} onPress={connect} accessibilityLabel="Continue to Shopify">
              {busy ? "Opening Shopify…" : "Continue to Shopify"}
            </Button>
            <Button disabled={busy} onPress={() => setMode("idle")} accessibilityLabel="Cancel">Cancel</Button>
          </View>
          <Text style={o.small}>Shopify asks you to approve access, then brings you back here.</Text>
        </View>
      ) : connected ? (
        <View style={{ gap: 14 }}>
          <View style={styles.connectedPage}>
            <View style={styles.pageInfo}>
              <Text style={styles.pageName}>{status.shop}</Text>
              <Text style={styles.pageStatus}>Connected {new Date(status.connected_at).toLocaleDateString()}</Text>
            </View>
            <TouchableOpacity
              style={styles.disconnectButton}
              onPress={() => setMode("disconnect")}
              accessibilityRole="button"
              accessibilityLabel="Disconnect Shopify store"
            >
              <Trash2 size={16} color={colors.error} />
            </TouchableOpacity>
          </View>

          {mode === "disconnect" ? (
            <View style={o.box}>
              <Text style={o.label}>Disconnect {status.shop}?</Text>
              <Text style={o.small}>Our app is removed from your store, so the chat bubble disappears and the AI stops answering order questions. Past chats are kept.</Text>
              <View style={o.row}>
                <Button variant="danger" disabled={busy} onPress={disconnect} accessibilityLabel="Disconnect">Disconnect</Button>
                <Button disabled={busy} onPress={() => setMode("idle")} accessibilityLabel="Keep connected">Keep connected</Button>
              </View>
            </View>
          ) : null}

          {reconnect ? (
            <View style={o.box}>
              <Text style={[o.small, { color: colors.warning }]}>Shopify stopped accepting our access, so the AI can&apos;t look up orders. Connect again to fix it.</Text>
              <Button variant="primary" disabled={busy} onPress={() => { setShop(status.shop); setMode("enter"); }} accessibilityLabel="Reconnect Shopify">Reconnect</Button>
            </View>
          ) : null}

          <View style={{ gap: 6 }}>
            <Text style={o.label}>Chat on your store</Text>
            <Text style={o.small}>Switch the chat on once in Shopify: this opens your theme editor with our chat ready. Click Save there.</Text>
            <Button icon={ExternalLink} onPress={() => window.open(status.theme_editor_url, "_blank", "noopener")} accessibilityLabel="Turn on in Shopify" style={{ alignSelf: "flex-start" }}>
              Turn on in Shopify
            </Button>
          </View>

          <View style={{ gap: 4 }}>
            <Text style={o.label}>Order and product questions</Text>
            <Text style={o.small}>The AI shares an order only after the customer gives its order number and the email or phone used for it. It can check products and stock, but never change orders.</Text>
          </View>
        </View>
      ) : (
        <Button variant="primary" disabled={busy} onPress={() => setMode("enter")} accessibilityLabel="Connect Shopify" style={{ alignSelf: "flex-start" }}>
          {busy ? "Connecting…" : "Connect Shopify"}
        </Button>
      )}
    </View>
  );
}

const o = StyleSheet.create({
  label: { fontSize: 13, fontWeight: "600", color: colors.text },
  small: { fontSize: 12.5, lineHeight: 18, color: colors.textSecondary },
  row: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 10 },
  box: { gap: 8, backgroundColor: colors.inputBg, borderRadius: 10, padding: 12 },
});

// Card layout (was integrations.styles in chat_platform).
const styles = StyleSheet.create({
  integrationCard: { backgroundColor: colors.card, borderRadius: 12, padding: 18, borderWidth: 1, borderColor: colors.border, gap: 4 },
  integrationHeader: { flexDirection: "row", alignItems: "flex-start", marginBottom: 12 },
  integrationIcon: { width: 34, height: 34, borderRadius: 9, justifyContent: "center", alignItems: "center", marginRight: 12 },
  integrationInfo: { flex: 1 },
  integrationName: { fontSize: 14.5, fontWeight: "700", color: colors.text, marginBottom: 2 },
  integrationDescription: { fontSize: 12.5, color: colors.textSecondary, lineHeight: 18 },
  integrationStatus: { marginLeft: 8 },
  connectedPage: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 9, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.border, borderRadius: 9 },
  pageInfo: { flex: 1 },
  pageName: { fontSize: 13.5, fontWeight: "600", color: colors.text },
  pageStatus: { fontSize: 12, color: colors.textSecondary },
  disconnectButton: { padding: 4 },
});
