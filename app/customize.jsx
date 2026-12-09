import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { Link } from "expo-router";
import { ExternalLink, FileText, Plus, RotateCcw, Trash2, Upload, X } from "lucide-react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Image, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Toast from "react-native-toast-message";
import AppShell, { shell } from "../components/AppShell";
import { Button, Card, CardHeader, EmptyState, Field, IconButton, Pill, Segmented, ui } from "../components/ui";
import { authedFetch, SERVICE_URL } from "../lib/serviceUrl";
import { supabase, uploadLogo } from "../lib/supabase";
import { colors } from "../lib/theme";

const SWATCHES = ["#17736F", "#042326", "#B47C3A", "#2563EB", "#BE185D", "#111827"];
const SECTIONS = [["appearance", "Appearance"], ["knowledge", "Knowledge"], ["flow", "Chatbot flow"]];
// Columns of chatbot_settings the dashboard edits (defaults come from GET /chatbot/settings).
const TEXT_FIELDS = ["header_title", "header_color", "logo", "welcome_message", "steps", "rules", "fallback_phone", "fallback_email", "fallback_hours", "ticket_confirmation"];
const OPTIONAL = ["header_title", "header_color", "logo", "fallback_phone", "fallback_email", "fallback_hours", "ticket_confirmation"]; // blank → null (the default)
const FLOW_FIELDS = ["welcome_message", "quick_replies", "steps", "rules", "ticket_types", "ticket_confirmation"]; // "Reset to default"
const TICKET_MODES = [["ask", "Ask first"], ["auto", "Automatic"], ["off", "Off"]];
const TICKET_PRIORITIES = [["low", "Low"], ["medium", "Medium"], ["high", "High"], ["urgent", "Urgent"]];

const newSessionId = () => "preview_" + Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, "0")).join("");

// Server settings → form state (inputs want strings, not nulls).
const toForm = (data) => ({
  ...Object.fromEntries(TEXT_FIELDS.map((k) => [k, data[k] ?? ""])),
  quick_replies: [...(data.quick_replies || [])],
  ticket_types: (data.ticket_types || []).map((t) => ({ label: t.label || "", mode: t.mode || "ask", priority: t.priority || "medium" })),
});

// Friendly versions of the table's CHECKs.
function validate(f) {
  if (f.header_color.trim() && !/^#[0-9A-Fa-f]{6}$/.test(f.header_color.trim())) return "Brand colour must be a hex code like #17736F.";
  if (f.header_title.trim().length > 80) return "The header title can be at most 80 characters.";
  if (f.welcome_message.length > 500) return "The welcome message can be at most 500 characters.";
  const replies = f.quick_replies.map((q) => q.trim()).filter(Boolean);
  if (replies.length > 6) return "You can have at most 6 quick replies.";
  if (replies.some((q) => q.length > 40)) return "Each quick reply can be at most 40 characters.";
  if (f.steps.length > 2000) return "Steps can be at most 2,000 characters.";
  if (f.rules.length > 2000) return "Rules can be at most 2,000 characters.";
  if (f.fallback_phone.trim().length > 40) return "The contact phone can be at most 40 characters.";
  if (f.fallback_email.trim().length > 200) return "The contact email can be at most 200 characters.";
  if (f.fallback_email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.fallback_email.trim())) return "Enter a valid contact email, or leave it blank.";
  if (f.fallback_hours.trim().length > 200) return "Hours can be at most 200 characters.";
  const types = f.ticket_types.filter((t) => t.label.trim());
  if (types.length > 10) return "You can have at most 10 ticket types.";
  if (types.some((t) => t.label.trim().length > 60)) return "Each ticket type can be at most 60 characters.";
  if (f.ticket_confirmation.length > 300) return "The ticket confirmation can be at most 300 characters.";
  return null;
}

// Form → the widget's config shape, for chatWidget.update() in the preview (same mapping as GET /widget/config:
// no chat logo = the company logo).
const widgetConfig = (f, company, companyLogo) => ({
  name: f.header_title.trim() || company.name,
  logo: f.logo || companyLogo || null,
  starterMessage: f.welcome_message.replaceAll("{store}", company.name) || null,
  theme: { header: /^#[0-9A-Fa-f]{6}$/.test(f.header_color.trim()) ? f.header_color.trim() : "#17736F" },
  quickReplies: f.quick_replies.map((q) => q.trim()).filter(Boolean),
  fallback: { phone: f.fallback_phone.trim() || null, email: f.fallback_email.trim() || company.email || null, hours: f.fallback_hours.trim() || null },
});

// The real widget, isolated from the dashboard's styles. A new sessionId (Clear chat) reloads it. The iframe is
// sandboxed (opaque origin: it can't reach the dashboard's session), so restyling goes by postMessage: the frame
// says it's ready, the dashboard sends {chatPreviewConfig}. The widget's API calls work from it (CORS allows any
// origin, without credentials).
const PREVIEW_KEYS = ["name", "logo", "starterMessage", "theme", "quickReplies", "fallback"];
const previewDoc = (companyId, sessionId) => `<!DOCTYPE html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;height:100%;background:#F8F8F8}</style></head><body>
<script>window.SHOPIFY_CHAT_API_BASE = ${JSON.stringify(SERVICE_URL)};</script>
<script src="${SERVICE_URL}/chat_widgets.js"></script>
<script>
  window.addEventListener("message", function (e) {
    var c = e.source === parent && e.data && e.data.chatPreviewConfig;
    if (!c || typeof c !== "object" || !window.chatWidget.update) return;
    var changes = {};
    ${JSON.stringify(PREVIEW_KEYS)}.forEach(function (k) { if (k in c) changes[k] = c[k]; });
    window.chatWidget.update(changes);
  });
  window.chatWidget.load({ id: ${JSON.stringify(companyId)}, sessionId: ${JSON.stringify(sessionId)}, preview: true })
    .then(function () { parent.postMessage({ chatPreviewReady: true }, "*"); });
</script></body></html>`;

export default function Chatbot() {
  return <AppShell wide>{(me) => <ChatbotScreen company={me.company} />}</AppShell>;
}

function ChatbotScreen({ company }) {
  const twoColumns = useWindowDimensions().width >= 1100;
  const [section, setSection] = useState("appearance");
  const [defaults, setDefaults] = useState(null);
  const [saved, setSaved] = useState(null);
  const [form, setForm] = useState(null);
  const [companyLogo, setCompanyLogo] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [sessionId, setSessionId] = useState(newSessionId);
  const iframe = useRef(null);

  const load = useCallback(() => {
    authedFetch("/chatbot/settings")
      .then((data) => {
        setDefaults(toForm(data.defaults));
        setSaved(toForm(data));
        setForm(toForm(data));
        setCompanyLogo(data.company_logo);
      })
      .catch((e) => setLoadError(e.message));
  }, []);
  useEffect(load, [load]);

  // Live preview: restyle the running widget on every edit, and once it has loaded.
  const config = useMemo(() => (form ? widgetConfig(form, company, companyLogo) : null), [form, company, companyLogo]);
  const pushConfig = useCallback(() => {
    // "*": a sandboxed frame's origin is "null", which postMessage can't target. The config isn't secret.
    if (config) iframe.current?.contentWindow?.postMessage({ chatPreviewConfig: config }, "*");
  }, [config]);
  useEffect(pushConfig, [pushConfig]);
  useEffect(() => {
    const onMessage = (e) => e.source === iframe.current?.contentWindow && e.data?.chatPreviewReady === true && pushConfig();
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [pushConfig]);

  const set = (key) => (value) => { setForm((f) => ({ ...f, [key]: value })); setError(""); };
  const dirty = form && JSON.stringify(form) !== JSON.stringify(saved);

  const save = async () => {
    const problem = validate(form);
    if (problem) return setError(problem);
    setSaving(true);
    const row = {
      company_id: company.id,
      ...Object.fromEntries(TEXT_FIELDS.map((k) => [k, OPTIONAL.includes(k) ? form[k].trim() || null : form[k]])),
      quick_replies: form.quick_replies.map((q) => q.trim()).filter(Boolean),
      ticket_types: form.ticket_types.filter((t) => t.label.trim()).map((t) => ({ ...t, label: t.label.trim() })),
      updated_at: new Date().toISOString(),
    };
    const { error: e } = await supabase.from("chatbot_settings").upsert(row);
    setSaving(false);
    if (e) return setError(`Couldn't save: ${e.message}`);
    const next = { ...form, quick_replies: row.quick_replies, ticket_types: row.ticket_types };
    setForm(next);
    setSaved(next);
    Toast.show({ type: "success", text1: "Saved", text2: "Your website's chat shows the changes after a page reload." });
  };

  const pickLogo = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 });
    if (result.canceled || !result.assets?.length) return;
    setUploading(true);
    try {
      set("logo")(await uploadLogo(company.id, result.assets[0]));
    } catch (e) {
      Toast.show({ type: "error", text1: "Couldn't upload the logo", text2: e.message });
    }
    setUploading(false);
  };

  if (loadError) {
    return (
      <Card>
        <EmptyState title="Couldn't load your chatbot settings" text={loadError} />
        <Button onPress={() => { setLoadError(""); load(); }} style={{ alignSelf: "center" }}>Try again</Button>
      </Card>
    );
  }
  if (!form) return <ActivityIndicator color={colors.primary} style={{ marginTop: 40 }} />;

  return (
    <>
      <View style={s.header}>
        <View style={{ flex: 1, gap: 12 }}>
          <Text style={shell.title} accessibilityRole="header">Chatbot</Text>
          <Text style={shell.subtitle}>How the chat looks and talks on your website.</Text>
        </View>
        <Button variant="primary" onPress={save} disabled={!dirty || saving}>{saving ? "Saving…" : "Save changes"}</Button>
      </View>
      {error ? <Text style={s.error} accessibilityRole="alert">{error}</Text> : null}

      <View style={[s.columns, twoColumns && s.columnsWide]}>
        <View style={[s.left, twoColumns && { flex: 1 }]}>
          <Segmented options={SECTIONS} value={section} onChange={setSection} accessibilityLabel="Chatbot sections" />

          {section === "appearance" ? (
            <>
              <Card style={s.gap}>
                <CardHeader title="Look" />
                <View style={{ gap: 6 }}>
                  <Text style={s.label}>Brand colour</Text>
                  <View style={s.row}>
                    {SWATCHES.map((c) => (
                      <Pressable
                        key={c}
                        onPress={() => set("header_color")(c)}
                        accessibilityRole="button"
                        accessibilityLabel={`Brand colour ${c}`}
                        accessibilityState={{ selected: form.header_color.toUpperCase() === c }}
                        style={[s.swatch, { backgroundColor: c }, form.header_color.toUpperCase() === c && s.swatchOn]}
                      />
                    ))}
                    <Field value={form.header_color} onChangeText={set("header_color")} placeholder="#17736F" maxLength={7} autoCapitalize="none" style={{ width: 110 }} accessibilityLabel="Brand colour hex code" />
                  </View>
                  <Text style={ui.small}>Header text turns black or white automatically.</Text>
                </View>
                <Field label="Header title" value={form.header_title} onChangeText={set("header_title")} placeholder={company.name} maxLength={80} />
                <Field label="Welcome message" value={form.welcome_message} onChangeText={set("welcome_message")} multiline maxLength={500} hint="Also the chatbot flow's greeting. {store} becomes your business name." />
                <View style={{ gap: 6 }}>
                  <Text style={s.label}>Logo</Text>
                  <View style={s.row}>
                    {form.logo ? <Image source={{ uri: form.logo }} style={s.logo} /> : null}
                    <Button icon={Upload} onPress={pickLogo} disabled={uploading}>{uploading ? "Uploading…" : form.logo ? "Change logo" : "Upload logo"}</Button>
                    {form.logo ? <Button onPress={() => set("logo")("")}>Remove</Button> : null}
                  </View>
                  <Text style={ui.small}>PNG, JPG, WEBP or GIF, up to 2MB. Without one, the chat shows your company logo (Account), else your initials.</Text>
                </View>
              </Card>
              <Card style={s.gap}>
                <CardHeader title="When the AI is unavailable" />
                <Text style={[ui.small, { marginTop: -8 }]}>Shown to visitors if the AI can&apos;t reply. Leave blank to show your company email only.</Text>
                <Field label="Phone" value={form.fallback_phone} onChangeText={set("fallback_phone")} placeholder="+1 555 123 4567" maxLength={40} />
                <Field label="Email" value={form.fallback_email} onChangeText={set("fallback_email")} placeholder={company.email || "support@yourbusiness.com"} autoCapitalize="none" maxLength={200} />
                <Field label="Hours" value={form.fallback_hours} onChangeText={set("fallback_hours")} placeholder="Mon–Fri, 9am–5pm" maxLength={200} />
              </Card>
            </>
          ) : null}

          {section === "knowledge" ? <Knowledge company={company} /> : null}

          {section === "flow" ? (
            <Card style={s.gap}>
              <CardHeader
                title="Chatbot flow"
                right={
                  <Button
                    size="sm"
                    icon={RotateCcw}
                    onPress={() => setForm((f) => ({ ...f, ...Object.fromEntries(FLOW_FIELDS.map((k) => [k, defaults[k]])) }))}
                  >
                    Reset to default
                  </Button>
                }
              />
              <Field label="Greeting" value={form.welcome_message} onChangeText={set("welcome_message")} multiline maxLength={500} hint="Same as the welcome message. {store} becomes your business name." />
              <View style={{ gap: 6 }}>
                <Text style={s.label}>Quick replies</Text>
                {form.quick_replies.map((q, i) => (
                  <View key={i} style={s.row}>
                    <Field
                      value={q}
                      onChangeText={(v) => set("quick_replies")(form.quick_replies.map((x, j) => (j === i ? v : x)))}
                      maxLength={40}
                      style={{ flex: 1 }}
                      accessibilityLabel={`Quick reply ${i + 1}`}
                    />
                    <IconButton icon={X} accessibilityLabel={`Remove quick reply ${i + 1}`} onPress={() => set("quick_replies")(form.quick_replies.filter((_, j) => j !== i))} />
                  </View>
                ))}
                {form.quick_replies.length < 6 ? (
                  <Button size="sm" icon={Plus} style={{ alignSelf: "flex-start" }} onPress={() => set("quick_replies")([...form.quick_replies, ""])}>Add quick reply</Button>
                ) : null}
                <Text style={ui.small}>Buttons under the greeting, until the visitor writes. Up to 6, 40 characters each.</Text>
              </View>
              <Field label="Steps" value={form.steps} onChangeText={set("steps")} multiline maxLength={2000} inputStyle={{ height: 140 }} hint="How the AI handles a chat, in order." />
              <Field label="Rules" value={form.rules} onChangeText={set("rules")} multiline maxLength={2000} hint="Things the AI must always or never do. Visitors never see steps or rules." />
            </Card>
          ) : null}
          {section === "flow" ? <TicketTypes form={form} set={set} /> : null}
        </View>

        <View style={[s.right, twoColumns && s.rightWide]}>
          <Card style={s.gap}>
            <CardHeader title="Live preview" right={<Pill tone="ai">Test mode</Pill>} />
            <Text style={[ui.small, { marginTop: -8 }]}>Test chats are saved separately and never appear in Conversations or your stats.</Text>
            {Platform.OS === "web" ? (
              <iframe
                ref={iframe}
                title="Chat preview"
                sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
                srcDoc={previewDoc(company.id, sessionId)}
                style={{ border: 0, width: "100%", height: 640, borderRadius: 10, background: "#F8F8F8" }}
              />
            ) : null}
            <Button icon={RotateCcw} onPress={() => setSessionId(newSessionId())} style={{ alignSelf: "flex-start" }}>Clear chat</Button>
          </Card>
        </View>
      </View>
    </>
  );
}

// ---------- Tickets: which requests the AI hands to the owner (Tickets tab) ----------
function TicketTypes({ form, set }) {
  const types = form.ticket_types;
  const change = (i, patch) => set("ticket_types")(types.map((t, j) => (j === i ? { ...t, ...patch } : t)));
  return (
    <Card style={s.gap}>
      <CardHeader title="Tickets" right={<Link href="/tickets" style={s.link}>Open tickets</Link>} />
      <Text style={[ui.small, { marginTop: -8 }]}>
        When the AI can&apos;t finish something itself, it takes the visitor&apos;s name and email or phone and opens a ticket for you. &quot;Ask first&quot; offers it to the visitor; &quot;Automatic&quot; opens it right away.
      </Text>
      {types.map((t, i) => (
        <View key={i} style={s.ticketType}>
          <View style={s.row}>
            <Field value={t.label} onChangeText={(v) => change(i, { label: v })} placeholder="e.g. Question for the team" maxLength={60} style={{ flex: 1 }} accessibilityLabel={`Ticket type ${i + 1}`} />
            <IconButton icon={X} accessibilityLabel={`Remove ${t.label || "ticket type"}`} onPress={() => set("ticket_types")(types.filter((_, j) => j !== i))} />
          </View>
          <View style={s.row}>
            <Segmented options={TICKET_MODES} value={t.mode} onChange={(v) => change(i, { mode: v })} accessibilityLabel={`${t.label || "Ticket"}: when to open it`} />
            <Segmented options={TICKET_PRIORITIES} value={t.priority} onChange={(v) => change(i, { priority: v })} accessibilityLabel={`${t.label || "Ticket"}: priority`} />
          </View>
        </View>
      ))}
      {!types.length ? <Text style={ui.small}>The AI won&apos;t open tickets. Visitors get your contact details instead.</Text> : null}
      {types.length < 10 ? (
        <Button size="sm" icon={Plus} style={{ alignSelf: "flex-start" }} onPress={() => set("ticket_types")([...types, { label: "", mode: "ask", priority: "medium" }])}>Add ticket type</Button>
      ) : null}
      <Field label="Confirmation message" value={form.ticket_confirmation} onChangeText={set("ticket_confirmation")} maxLength={300}
        placeholder="Your request #{number} is created. The team will contact you soon." hint="What the AI tells the visitor. {number} becomes the ticket number." />
    </Card>
  );
}

// ---------- Knowledge: store policies (live from Shopify) + the owner's documents ----------
const DOC_TYPES = { pdf: "application/pdf", txt: "text/plain", json: "application/json" };
const MAX_BYTES = 10 * 1024 * 1024;
const STATUS = { ready: ["ok", "Ready"], processing: ["warn", "Processing"], pending: ["warn", "Processing"], failed: ["bad", "Failed"] };
const fmtSize = (n) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const fmtDate = (d) => new Date(d).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
// Still "processing" after 2 minutes: the request reading it was stopped (the host's limit is 60s). Same as the backend.
const STUCK = "Reading this file took too long. Try again, or split it into smaller files.";
const stuck = (d) => (d.status === "pending" || d.status === "processing") && Date.now() - new Date(d.updated_at) > 2 * 60 * 1000;
const shown = (d) => (stuck(d) ? { ...d, status: "failed", error_message: STUCK } : d);

function Knowledge({ company }) {
  return (
    <>
      <Policies />
      <Documents company={company} />
    </>
  );
}

function Policies() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    authedFetch("/integrations/shopify/policies").then(setData).catch((e) => setError(e.message));
  }, []);

  let body;
  if (error) body = <Text style={ui.small}>{error}</Text>;
  else if (!data) body = <ActivityIndicator color={colors.primary} />;
  else if (!data.connected) body = <Text style={ui.small}>Connect your store on <Link href="/home" style={s.link}>Home</Link> and the AI answers from its policies.</Text>;
  else if (data.missing_scope) {
    body = (
      <View style={{ gap: 4 }}>
        <Text style={s.label}>Reconnect your store to let the AI read your policies</Text>
        <Text style={ui.small}>Your store was connected before this permission existed. Disconnect and connect it again on <Link href="/home" style={s.link}>Home</Link>.</Text>
      </View>
    );
  } else if (!data.policies.length) body = <Text style={ui.small}>Your store has no policies yet. Add them in Shopify admin → Settings → Policies.</Text>;
  else {
    body = data.policies.map((p) => (
      <View key={p.type} style={s.policy}>
        <View style={s.row}>
          <Text style={[s.label, { flex: 1 }]}>{p.title}</Text>
          {p.updated_at ? <Text style={ui.small}>Updated {fmtDate(p.updated_at)}</Text> : null}
        </View>
        <Text style={ui.small} numberOfLines={3}>{p.preview}</Text>
      </View>
    ));
  }
  return (
    <Card style={s.gap}>
      <CardHeader
        title="Store policies (from Shopify)"
        right={data?.admin_url ? <Button size="sm" icon={ExternalLink} onPress={() => window.open(data.admin_url, "_blank", "noopener")}>Edit in Shopify admin</Button> : null}
      />
      <Text style={[ui.small, { marginTop: -8 }]}>Read live from your store, so the AI always has the latest version. Used for returns, shipping, privacy and terms.</Text>
      {body}
    </Card>
  );
}

function Documents({ company }) {
  const [docs, setDocs] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(null);

  const load = useCallback(() => supabase.from("documents")
    .select("id, file_name, size_bytes, status, error_message, created_at, updated_at, storage_path")
    .order("created_at", { ascending: false })
    .then(({ data, error: e }) => (e ? setError(`Couldn't load your documents: ${e.message}`) : setDocs(data.map(shown)))), []);
  useEffect(() => { load(); }, [load]);

  // While a file is being read, check again every 3 seconds.
  const working = docs?.some((d) => d.status === "pending" || d.status === "processing");
  useEffect(() => {
    if (!working) return;
    const timer = setInterval(load, 3000);
    return () => clearInterval(timer);
  }, [working, load]);

  const upload = async () => {
    setError("");
    const result = await DocumentPicker.getDocumentAsync({ type: Object.values(DOC_TYPES), copyToCacheDirectory: false });
    if (result.canceled || !result.assets?.length) return;
    const asset = result.assets[0];
    const ext = asset.name.split(".").pop().toLowerCase();
    if (!DOC_TYPES[ext]) return setError("Upload a PDF, TXT or JSON file.");
    setBusy(true);
    try {
      const blob = asset.file || (await (await fetch(asset.uri)).blob());
      if (blob.size > MAX_BYTES) throw new Error("Files can be at most 10MB.");
      // Straight to the private bucket (big files never pass through our server), then the row, then reading it.
      const path = `${company.id}/${Date.now()}_${asset.name.replace(/[^A-Za-z0-9._-]+/g, "_").slice(-80)}`;
      const { error: upErr } = await supabase.storage.from("documents").upload(path, blob, { contentType: DOC_TYPES[ext] });
      if (upErr) throw upErr;
      const { data: row, error: rowErr } = await supabase.from("documents")
        .insert({ company_id: company.id, storage_path: path, file_name: asset.name.slice(0, 200), file_type: ext, size_bytes: blob.size })
        .select("id").single();
      if (rowErr) {
        await supabase.storage.from("documents").remove([path]);
        throw rowErr;
      }
      await load();
      const done = await authedFetch(`/documents/${row.id}/process`, "POST");
      if (done.status === "ready") Toast.show({ type: "success", text1: "Ready", text2: `The AI can now answer from ${asset.name}.` });
    } catch (e) {
      setError(`Couldn't upload the file: ${e.message}`);
    }
    setBusy(false);
    load();
  };

  const retry = async (doc) => {
    setError("");
    setDocs((list) => list.map((d) => (d.id === doc.id ? { ...d, status: "processing", updated_at: new Date().toISOString() } : d)));
    try {
      await authedFetch(`/documents/${doc.id}/process`, "POST");
    } catch (e) {
      setError(`Couldn't read ${doc.file_name}: ${e.message}`);
    }
    load();
  };

  const remove = async (doc) => {
    setConfirming(null);
    // Row first (chunks cascade): if the file delete then fails, only an unreferenced file is left, never a broken row.
    const { error: rowErr } = await supabase.from("documents").delete().eq("id", doc.id);
    const { error: stErr } = rowErr ? {} : await supabase.storage.from("documents").remove([doc.storage_path]);
    if (rowErr || stErr) setError(`Couldn't delete ${doc.file_name}: ${(rowErr || stErr).message}`);
    load();
  };

  const count = (st) => docs?.filter((d) => (st === "processing" ? d.status === "pending" || d.status === "processing" : d.status === st)).length || 0;
  return (
    <Card style={s.gap}>
      <CardHeader title="Your documents" right={<Button size="sm" variant="primary" icon={Upload} onPress={upload} disabled={busy}>{busy ? "Uploading…" : "Upload"}</Button>} />
      <Text style={[ui.small, { marginTop: -8 }]}>FAQs, size guides, care instructions… The AI answers from them. PDF, TXT or JSON, up to 10MB each.</Text>
      <View style={s.row}>
        <Pill tone="ok">{count("ready")} Ready</Pill>
        <Pill tone="warn">{count("processing")} Processing</Pill>
        <Pill tone="bad">{count("failed")} Failed</Pill>
      </View>
      {error ? <Text style={s.error} accessibilityRole="alert">{error}</Text> : null}
      {!docs && !error ? <ActivityIndicator color={colors.primary} /> : null}
      {docs && !docs.length ? <EmptyState icon={FileText} title="No documents yet" text="Upload a file and the AI will use it to answer visitors." /> : null}
      {docs?.map((d) => {
        const [tone, label] = STATUS[d.status] || STATUS.pending;
        return (
          <View key={d.id} style={s.doc}>
            <FileText size={18} color={colors.textSecondary} />
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Text style={s.label} numberOfLines={1}>{d.file_name}</Text>
              <Text style={ui.small}>{fmtSize(d.size_bytes)} · {fmtDate(d.created_at)}</Text>
              {d.status === "failed" && d.error_message ? <Text style={[ui.small, { color: colors.error }]}>{d.error_message}</Text> : null}
            </View>
            <Pill tone={tone}>{label}</Pill>
            {d.status === "failed" ? <Button size="sm" icon={RotateCcw} onPress={() => retry(d)}>Try again</Button> : null}
            {confirming === d.id ? (
              <>
                <Button size="sm" variant="danger" onPress={() => remove(d)}>Delete</Button>
                <Button size="sm" onPress={() => setConfirming(null)}>Cancel</Button>
              </>
            ) : (
              <IconButton icon={Trash2} accessibilityLabel={`Delete ${d.file_name}`} onPress={() => setConfirming(d.id)} />
            )}
          </View>
        );
      })}
    </Card>
  );
}

const s = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  error: { color: colors.error, fontSize: 13.5, fontWeight: "600" },
  columns: { gap: 16 },
  columnsWide: { flexDirection: "row", alignItems: "flex-start" },
  left: { gap: 16, minWidth: 0 },
  right: { minWidth: 0 },
  rightWide: { width: 440, position: "sticky", top: 0 },
  gap: { gap: 16 },
  row: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  label: { fontSize: 12.5, fontWeight: "600", color: colors.text },
  swatch: { width: 30, height: 30, borderRadius: 15, borderWidth: 2, borderColor: "transparent", cursor: "pointer" },
  swatchOn: { borderColor: colors.card, boxShadow: `0 0 0 2px ${colors.text}` },
  logo: { width: 40, height: 40, borderRadius: 8, borderWidth: 1, borderColor: colors.border },
  link: { color: colors.primary, fontWeight: "600" },
  policy: { gap: 4, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.borderSoft },
  ticketType: { gap: 8, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.borderSoft },
  doc: { flexDirection: "row", alignItems: "center", gap: 10, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.borderSoft, flexWrap: "wrap" },
});
