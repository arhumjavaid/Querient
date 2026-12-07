import { Link } from "expo-router";
import { Inbox, Mail, MessageSquare, Phone } from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import Toast from "react-native-toast-message";
import AppShell, { shell } from "../components/AppShell";
import { Card, EmptyState, Pill, Segmented, ui } from "../components/ui";
import { supabase } from "../lib/supabase";
import { colors } from "../lib/theme";

const STATUS = { open: ["bad", "Open"], in_progress: ["warn", "In progress"], resolved: ["ok", "Resolved"], closed: ["neutral", "Closed"] };
const PRIORITY = { urgent: ["bad", "Urgent"], high: ["warn", "High"], medium: ["neutral", "Medium"], low: ["neutral", "Low"] };
const FILTERS = [["active", "To do"], ["done", "Solved"], ["all", "All"]];
const IN = { active: ["open", "in_progress"], done: ["resolved", "closed"] };

// Tickets: what the AI couldn't finish in a chat. The owner follows up by email or phone and sets the status.
export default function Tickets() {
  return <AppShell>{() => <TicketsScreen />}</AppShell>;
}

function TicketsScreen() {
  const [filter, setFilter] = useState("active");
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(null);

  const load = useCallback(() => {
    let q = supabase.from("tickets")
      .select("id, ticket_number, session_id, type, title, summary, priority, status, customer_name, customer_email, customer_phone, created_at")
      .order("created_at", { ascending: false }).limit(200);
    if (IN[filter]) q = q.in("status", IN[filter]);
    return q.then(({ data, error: e }) => (e ? setError(e.message) : (setRows(data), setError(""))));
  }, [filter]);
  useEffect(() => { load(); }, [load]);

  const setStatus = async (t, status) => {
    if (status === t.status) return;
    setRows((list) => list.map((r) => (r.id === t.id ? { ...r, status } : r)));
    const { error: e } = await supabase.from("tickets").update({ status, updated_at: new Date().toISOString() }).eq("id", t.id);
    if (e) {
      Toast.show({ type: "error", text1: "Couldn't update the ticket", text2: e.message });
      return load();
    }
    Toast.show({ type: "success", text1: `#${t.ticket_number} is ${STATUS[status][1].toLowerCase()}` });
  };

  return (
    <>
      <Text style={shell.title} accessibilityRole="header">Tickets</Text>
      <Text style={shell.subtitle}>Requests the AI couldn&apos;t finish in a chat. Contact the shopper, then mark the ticket resolved.</Text>
      <Segmented options={FILTERS} value={filter} onChange={(v) => { setRows(null); setFilter(v); }} accessibilityLabel="Which tickets" />
      <Card padded={false}>
        {error ? (
          <Text style={[ui.small, s.pad, { color: colors.error }]}>Couldn&apos;t load tickets: {error}</Text>
        ) : rows === null ? (
          <ActivityIndicator color={colors.primary} style={s.pad} />
        ) : rows.length === 0 ? (
          <EmptyState icon={Inbox} text={filter === "active" ? "Nothing to do. New tickets from the AI show up here." : "No tickets here yet."} />
        ) : (
          rows.map((t) => {
            const expanded = open === t.id;
            return (
              <View key={t.id} style={s.row}>
                <Pressable onPress={() => setOpen(expanded ? null : t.id)} accessibilityRole="button" accessibilityState={{ expanded }} style={{ gap: 4 }}>
                  <View style={s.rowTop}>
                    <Text style={[ui.strong, { flex: 1 }]} numberOfLines={1}>#{t.ticket_number} · {t.title}</Text>
                    {t.priority === "urgent" || t.priority === "high" ? <Pill tone={PRIORITY[t.priority][0]}>{PRIORITY[t.priority][1]}</Pill> : null}
                    <Pill tone={STATUS[t.status][0]}>{STATUS[t.status][1]}</Pill>
                  </View>
                  <Text style={ui.small} numberOfLines={1}>
                    {[t.type, t.customer_name, new Date(t.created_at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })].filter(Boolean).join(" · ")}
                  </Text>
                  <Text style={[ui.body, s.summary]} numberOfLines={expanded ? undefined : 2}>{t.summary}</Text>
                </Pressable>
                {expanded ? (
                  <View style={{ gap: 12 }}>
                    <View style={s.contact}>
                      {t.customer_email ? <Text href={`mailto:${t.customer_email}`} style={s.link}><Mail size={13} color={colors.primary} /> {t.customer_email}</Text> : null}
                      {t.customer_phone ? <Text href={`tel:${t.customer_phone.replace(/[^\d+]/g, "")}`} style={s.link}><Phone size={13} color={colors.primary} /> {t.customer_phone}</Text> : null}
                      {!t.customer_email && !t.customer_phone ? <Text style={ui.small}>The shopper left no email or phone. Read the chat for details.</Text> : null}
                      <Link href={`/conversations/${t.session_id}`} style={s.link}><MessageSquare size={13} color={colors.primary} /> View chat</Link>
                    </View>
                    <Segmented options={Object.entries(STATUS).map(([k, [, label]]) => [k, label])} value={t.status} onChange={(v) => setStatus(t, v)} accessibilityLabel={`Status of ticket ${t.ticket_number}`} />
                  </View>
                ) : null}
              </View>
            );
          })
        )}
      </Card>
    </>
  );
}

const s = StyleSheet.create({
  pad: { padding: 18 },
  row: { paddingVertical: 14, paddingHorizontal: 18, gap: 12, borderBottomWidth: 1, borderBottomColor: colors.borderSoft },
  rowTop: { flexDirection: "row", alignItems: "center", gap: 8 },
  summary: { color: colors.textSecondary },
  contact: { flexDirection: "row", flexWrap: "wrap", gap: 16, alignItems: "center" },
  link: { color: colors.primary, fontWeight: "600", fontSize: 13.5, textDecorationLine: "none" },
});
