import { Link } from "expo-router";
import { MessageSquare, Search } from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import AppShell, { shell } from "../../components/AppShell";
import { Button, Card, EmptyState, Field, Pill, Toggle, ui } from "../../components/ui";
import { authedFetch } from "../../lib/serviceUrl";
import { colors } from "../../lib/theme";

// "2h ago"; older than a week shows the date.
const ago = (iso) => {
  const m = Math.round((Date.now() - new Date(iso)) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  if (m < 1440) return `${Math.round(m / 60)}h ago`;
  if (m < 10080) return `${Math.round(m / 1440)}d ago`;
  return new Date(iso).toLocaleDateString();
};

// page_url is "Title (https://…)" or a bare URL: the path of the URL in it.
const pagePath = (page) => {
  const url = (page || "").match(/https?:\/\/[^\s)]+/g)?.pop();
  try {
    return url ? new URL(url).pathname : "";
  } catch {
    return "";
  }
};

// Conversations: every real chat, read-only. No replying, assigning or tags.
export default function Conversations() {
  return <AppShell>{() => <ConversationsScreen />}</AppShell>;
}

function ConversationsScreen() {
  const [search, setSearch] = useState("");
  const [needsHelp, setNeedsHelp] = useState(false);
  const [rows, setRows] = useState(null);
  const [next, setNext] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const latest = useRef(0); // only the newest request may fill the list (an older search can answer last)

  const load = useCallback(async (before) => {
    const id = ++latest.current;
    setLoading(true);
    const q = new URLSearchParams({ search: search.trim() });
    if (needsHelp) q.set("needs_help", "true");
    if (before) q.set("before", before);
    try {
      const data = await authedFetch(`/api/conversations?${q}`);
      if (id !== latest.current) return;
      setRows((r) => (before ? [...r, ...data.conversations] : data.conversations));
      setNext(data.next_before);
      setError("");
    } catch (e) {
      if (id !== latest.current) return;
      setError(e.message);
    }
    setLoading(false);
  }, [search, needsHelp]);

  useEffect(() => {
    const t = setTimeout(() => load(), 300); // waits for typing to pause
    return () => clearTimeout(t);
  }, [load]);

  const filtered = search.trim() || needsHelp;
  const refilter = (setter) => (v) => { setter(v); setNext(null); }; // the old cursor belongs to the old filter
  return (
    <>
      <Text style={shell.title} accessibilityRole="header">Conversations</Text>
      <Text style={shell.subtitle}>Every chat shoppers had with your AI. Test chats from the Chatbot tab aren&apos;t shown.</Text>
      <View style={s.filters}>
        <View style={s.searchBox}>
          <Search size={16} color={colors.textSecondary} style={s.searchIcon} />
          <Field value={search} onChangeText={refilter(setSearch)} placeholder="Search messages" accessibilityLabel="Search messages" inputStyle={{ paddingLeft: 32 }} />
        </View>
        <View style={s.toggle}>
          <Toggle value={needsHelp} onChange={refilter(setNeedsHelp)} accessibilityLabel="Only chats that needed help" />
          <Text style={ui.body}>Needed help</Text>
        </View>
      </View>
      <Card padded={false}>
        {error ? (
          <Text style={[ui.small, s.pad, { color: colors.error }]}>Couldn&apos;t load chats: {error}</Text>
        ) : rows === null ? (
          <ActivityIndicator color={colors.primary} style={s.pad} />
        ) : rows.length === 0 ? (
          <EmptyState icon={MessageSquare} text={filtered ? "No chats match." : "No chats yet. Turn on the chat in your theme from Home."} />
        ) : (
          rows.map((r) => (
            <Link key={r.session_id} href={`/conversations/${r.session_id}`} asChild>
              <Pressable style={s.row} accessibilityRole="link">
                <View style={s.rowTop}>
                  <Text style={[ui.strong, { flex: 1 }]} numberOfLines={1}>{r.first_message || "(no message)"}</Text>
                  {r.needs_help ? <Pill tone="warn">Needed help</Pill> : null}
                  <Text style={ui.small}>{ago(r.last_at)}</Text>
                </View>
                <Text style={ui.small} numberOfLines={1}>
                  {[pagePath(r.page_url), `${r.message_count} message${r.message_count === 1 ? "" : "s"}`].filter(Boolean).join(" · ")}
                </Text>
              </Pressable>
            </Link>
          ))
        )}
      </Card>
      {next ? (
        <Button disabled={loading} onPress={() => load(next)} style={{ alignSelf: "center" }} accessibilityLabel="Load more chats">
          {loading ? "Loading…" : "Load more"}
        </Button>
      ) : null}
    </>
  );
}

const s = StyleSheet.create({
  filters: { flexDirection: "row", alignItems: "center", gap: 16, flexWrap: "wrap" },
  searchBox: { flex: 1, minWidth: 220 },
  searchIcon: { position: "absolute", left: 10, top: 11, zIndex: 1 },
  toggle: { flexDirection: "row", alignItems: "center", gap: 8 },
  pad: { padding: 18 },
  row: { paddingVertical: 12, paddingHorizontal: 18, gap: 4, borderBottomWidth: 1, borderBottomColor: colors.borderSoft },
  rowTop: { flexDirection: "row", alignItems: "center", gap: 10 },
});
