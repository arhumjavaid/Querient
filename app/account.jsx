import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { LogOut, Trash2, Upload } from "lucide-react-native";
import { useEffect, useState } from "react";
import { ActivityIndicator, Image, StyleSheet, Text, View } from "react-native";
import Toast from "react-native-toast-message";
import AppShell, { shell } from "../components/AppShell";
import { Button, Card, CardHeader, Field, ui } from "../components/ui";
import { authedFetch } from "../lib/serviceUrl";
import { supabase, uploadLogo } from "../lib/supabase";
import { colors } from "../lib/theme";

const same = (a, b) => (a || "").trim().toLowerCase() === (b || "").trim().toLowerCase();
const SHOPIFY_NOTE = "Also remove the app in your Shopify admin (Settings → Apps).";

// Account: company profile, password, sign out, delete account.
export default function Account() {
  return (
    <AppShell>
      {(me) => (
        <>
          <Text style={shell.title} accessibilityRole="header">Account</Text>
          <Profile companyId={me.company.id} />
          <Password />
          <Danger />
        </>
      )}
    </AppShell>
  );
}

// A small form rather than CompanyProfileForm: that one is the onboarding flow (owner, phone, inserts).
function Profile({ companyId }) {
  const [saved, setSaved] = useState(null); // the row as stored, to tell what changed
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  useEffect(() => {
    supabase.from("companies").select("name, email, description, logo").eq("id", companyId).single()
      .then(({ data, error: e }) => (e ? setError(e.message) : (setSaved(data), setForm(data))));
  }, [companyId]);

  const pickLogo = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 });
    if (result.canceled || !result.assets?.length) return;
    setBusy(true);
    try {
      set("logo")(await uploadLogo(companyId, result.assets[0]));
    } catch (e) {
      Toast.show({ type: "error", text1: "Couldn't upload the logo", text2: e.message });
    }
    setBusy(false);
  };

  const save = async () => {
    const name = form.name.trim(), email = form.email.trim();
    if (!name || !email) return setError("Company name and email are required.");
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError("Enter a valid email.");
    if (/@(gmail|hotmail|yahoo)\./i.test(email)) return setError("Please use a business email (not gmail, hotmail, yahoo).");
    setBusy(true);
    setError("");
    // company_taken can't exclude us, so only ask about what changed (a case change of our own name is ours).
    const nameChanged = !same(name, saved.name), emailChanged = !same(email, saved.email);
    if (nameChanged || emailChanged) {
      const { data: taken, error: e } = await supabase.rpc("company_taken", { p_name: name, p_email: email });
      const msg = e ? e.message : nameChanged && taken?.name ? "Another company already uses this name."
        : emailChanged && taken?.email ? "Another company already uses this email." : "";
      if (msg) return setBusy(false), setError(msg);
    }
    const row = { name, email, description: form.description?.trim() || null, logo: form.logo || null };
    const { data: updated, error: e } = await supabase.from("companies").update(row).eq("id", companyId).select("id");
    setBusy(false);
    if (e) return setError(e.code === "23505" ? "Another company already uses this name or email." : e.message);
    if (!updated?.length) return setError("Only the account owner can change the company profile."); // RLS: owner-only
    setSaved(row);
    Toast.show({ type: "success", text1: "Profile saved" });
  };

  if (!form) {
    return <Card>{error ? <Text style={s.error}>{error}</Text> : <ActivityIndicator color={colors.primary} />}</Card>;
  }
  return (
    <Card style={s.gap}>
      <CardHeader title="Company profile" />
      <Field label="Company name" value={form.name} onChangeText={set("name")} />
      <Field label="Company email" value={form.email} onChangeText={set("email")} keyboardType="email-address" autoCapitalize="none" />
      <Field label="Description" value={form.description || ""} onChangeText={set("description")} multiline />
      <View style={s.row}>
        {form.logo ? <Image source={{ uri: form.logo }} style={s.logo} accessibilityLabel="Company logo" /> : null}
        <Button icon={Upload} onPress={pickLogo} disabled={busy}>{form.logo ? "Change logo" : "Upload logo"}</Button>
        {form.logo ? <Button onPress={() => set("logo")("")}>Remove</Button> : null}
      </View>
      {error ? <Text style={s.error}>{error}</Text> : null}
      <Button variant="primary" onPress={save} disabled={busy} style={s.end}>{busy ? "Saving…" : "Save profile"}</Button>
    </Card>
  );
}

function Password() {
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const change = async () => {
    if (pw.length < 8) return setError("Use at least 8 characters.");
    if (pw !== confirm) return setError("The passwords don't match.");
    setBusy(true);
    const { error: e } = await supabase.auth.updateUser({ password: pw });
    setBusy(false);
    if (e) return setError(e.message);
    setError("");
    setPw("");
    setConfirm("");
    Toast.show({ type: "success", text1: "Password changed" });
  };

  return (
    <Card style={s.gap}>
      <CardHeader title="Change password" />
      <Field label="New password" value={pw} onChangeText={setPw} secureTextEntry autoComplete="new-password" />
      <Field label="Confirm new password" value={confirm} onChangeText={setConfirm} secureTextEntry autoComplete="new-password" />
      {error ? <Text style={s.error}>{error}</Text> : null}
      <Button variant="primary" onPress={change} disabled={busy || !pw} style={s.end}>{busy ? "Saving…" : "Change password"}</Button>
    </Card>
  );
}

function Danger() {
  const router = useRouter();
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const signOut = async () => {
    await supabase.auth.signOut().catch(() => {});
    router.replace("/auth/login");
  };

  const remove = async () => {
    setBusy(true);
    setError("");
    try {
      await authedFetch("/api/account", "DELETE");
    } catch (e) {
      setBusy(false);
      return setError(e.message);
    }
    Toast.show({ type: "success", text1: "Account deleted", text2: SHOPIFY_NOTE, visibilityTime: 10000 });
    await signOut();
  };

  return (
    <>
      <Card style={s.gap}>
        <CardHeader title="Sign out" />
        <Button icon={LogOut} onPress={signOut} style={s.start}>Sign out</Button>
      </Card>
      <Card style={[s.gap, { borderColor: colors.error }]}>
        <CardHeader title="Delete account" />
        <Text style={ui.body}>
          Deletes your company, store connection, chats, documents and chatbot settings, and your sign-in. This can&apos;t
          be undone. {SHOPIFY_NOTE}
        </Text>
        <Field label='Type "DELETE" to confirm' value={typed} onChangeText={setTyped} autoCapitalize="characters" />
        {error ? <Text style={s.error}>{error}</Text> : null}
        <Button variant="danger" icon={Trash2} onPress={remove} disabled={busy || typed !== "DELETE"} style={s.start}>
          {busy ? "Deleting…" : "Delete account"}
        </Button>
      </Card>
    </>
  );
}

const s = StyleSheet.create({
  gap: { gap: 12 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, flexWrap: "wrap" },
  logo: { width: 40, height: 40, borderRadius: 8, borderWidth: 1, borderColor: colors.border },
  error: { fontSize: 13, color: colors.error },
  end: { alignSelf: "flex-end" },
  start: { alignSelf: "flex-start" },
});
