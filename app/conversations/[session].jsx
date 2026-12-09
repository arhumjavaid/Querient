import { Link, useLocalSearchParams } from "expo-router";
import { ArrowLeft } from "lucide-react-native";
import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import AppShell, { shell } from "../../components/AppShell";
import { Card, Pill, ui } from "../../components/ui";
import { authedFetch } from "../../lib/serviceUrl";
import { supabase } from "../../lib/supabase";
import { colors } from "../../lib/theme";

// Markdown links and bare URLs. split() with these groups gives: text, label, url, bare url, text, …
const LINK = /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)|(https?:\/\/[^\s)]+)/;

// Plain text with clickable links (the widget renders full markdown; here links are enough).
function LinkText({ text, style }) {
  const parts = String(text || "").replaceAll("**", "").split(new RegExp(LINK, "g"));
  const out = [];
  for (let i = 0; i < parts.length; i += 4) {
    if (parts[i]) out.push(parts[i]);
    const url = parts[i + 2] || parts[i + 3];
    if (url) {
      out.push(
        <Text key={i} href={url} hrefAttrs={{ target: "_blank", rel: "noopener noreferrer" }} style={s.link}>
          {parts[i + 1] || url}
        </Text>,
      );
    }
  }
  return <Text style={style}>{out}</Text>;
}

// One chat, read-only: shopper on the right, AI on the left.
export default function Conversation() {
  return <AppShell>{() => <Transcript />}</AppShell>;
}

function Transcript() {
  const { session } = useLocalSearchParams();
  const [messages, setMessages] = useState(null);
  const [error, setError] = useState("");
  const [tickets, setTickets] = useState([]);

  useEffect(() => {
    supabase.from("tickets").select("ticket_number, title").eq("session_id", String(session)).order("created_at")
      .then(({ data }) => setTickets(data || []));
  }, [session]);

  useEffect(() => {
    authedFetch(`/api/conversations/${encodeURIComponent(String(session))}`)
      .then((d) => setMessages(d.messages))
      .catch((e) => setError(e.message === "Chat not found" ? "This chat wasn't found." : `Couldn't load this chat: ${e.message}`));
  }, [session]);

  const start = messages?.find((m) => m.page_url)?.page_url;
  return (
    <>
      <Link href="/conversations" style={s.back}>
        <ArrowLeft size={14} color={colors.textSecondary} /> All chats
      </Link>
      <Text style={shell.title} accessibilityRole="header">Chat</Text>
      {messages?.length ? (
        <Text style={shell.subtitle}>
          {new Date(messages[0].created_at).toLocaleString()}
          {start ? <> · Started on <LinkText text={start} /></> : null}
        </Text>
      ) : null}
      {tickets.length ? (
        <View style={s.tickets}>
          {tickets.map((t) => (
            <Link key={t.ticket_number} href="/tickets" style={s.link}><Pill tone="info">Ticket #{t.ticket_number} · {t.title}</Pill></Link>
          ))}
        </View>
      ) : null}
      <Card style={{ gap: 10 }}>
        {error ? (
          <Text style={[ui.small, { color: colors.error }]}>{error}</Text>
        ) : !messages ? (
          <ActivityIndicator color={colors.primary} />
        ) : (
          messages.map((m, i) => {
            const shopper = m.role === "user";
            return (
              <View key={i} style={[s.bubbleRow, shopper && { alignItems: "flex-end" }]}>
                <View style={[s.bubble, shopper ? s.shopper : s.ai]}>
                  <LinkText text={m.content} style={[s.text, shopper && { color: colors.agentText }]} />
                </View>
                <View style={s.meta}>
                  {m.needs_help ? <Pill tone="warn">Needed help</Pill> : null}
                  <Text style={ui.small}>{shopper ? "Visitor" : "AI"} · {new Date(m.created_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</Text>
                </View>
              </View>
            );
          })
        )}
      </Card>
    </>
  );
}

const s = StyleSheet.create({
  back: { fontSize: 13, color: colors.textSecondary, textDecorationLine: "none" },
  bubbleRow: { alignItems: "flex-start", gap: 4 },
  bubble: { maxWidth: "80%", paddingVertical: 9, paddingHorizontal: 13, borderRadius: 14 },
  shopper: { backgroundColor: colors.agentBubble, borderBottomRightRadius: 4 },
  ai: { backgroundColor: colors.customerBubble, borderBottomLeftRadius: 4 },
  text: { fontSize: 13.5, lineHeight: 20, color: colors.customerText },
  link: { textDecorationLine: "underline" },
  tickets: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  meta: { flexDirection: "row", alignItems: "center", gap: 6 },
});
