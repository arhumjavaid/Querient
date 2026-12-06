// Shared building blocks for the redesigned pages (matches the approved prototype).
import { forwardRef, useState } from "react";
import { Image, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import Svg, { Circle, Polygon, Polyline } from "react-native-svg";
import { colors } from "../lib/theme";

const web = (s) => (Platform.OS === "web" ? s : {});

// ---------- channels ----------
export const CHANNELS = {
  facebook: { label: "Facebook", color: "#1877F2" },
  instagram: { label: "Instagram", color: "#E1306C" },
  whatsapp: { label: "WhatsApp", color: "#16A34A" },
  web: { label: "Web chat", color: "#7C3AED" },
  email: { label: "Email", color: "#EA580C" },
  voice: { label: "Voice", color: "#0891B2" },
};
// The website widget stores its conversations as "chatbot"; agents know it as web chat.
export const normalizeChannel = (c) => (c === "chatbot" ? "web" : c || "other");
export const channelInfo = (c) => CHANNELS[normalizeChannel(c)] || { label: c ? c[0].toUpperCase() + c.slice(1) : "Other", color: "#94A3B8" };

export function ChannelDot({ channel, size = 8, style }) {
  return <View style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: channelInfo(channel).color }, style]} />;
}
export function ChannelLabel({ channel, textStyle }) {
  return (
    <View style={s.row6}>
      <ChannelDot channel={channel} />
      <Text style={[s.small, textStyle]} numberOfLines={1}>{channelInfo(channel).label}</Text>
    </View>
  );
}

// ---------- avatar ----------
const AV = ["#2563EB", "#DB2777", "#059669", "#D97706", "#7C3AED", "#0891B2", "#DC2626", "#4F46E5"];
const hash = (str = "") => [...str].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
export const initials = (name = "") => name.trim().split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase() || "?";
export function Avatar({ name, uri, size = 32, channel }) {
  const bg = AV[hash(name) % AV.length];
  return (
    <View style={{ width: size, height: size }}>
      {uri ? (
        <Image source={{ uri }} style={{ width: size, height: size, borderRadius: size / 2 }} />
      ) : (
        <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ color: "#FFFFFF", fontWeight: "700", fontSize: Math.round(size * 0.38) }}>{initials(name)}</Text>
        </View>
      )}
      {channel ? (
        <View style={[s.avatarDot, { width: size * 0.4, height: size * 0.4, borderRadius: size * 0.2, backgroundColor: channelInfo(channel).color }]} />
      ) : null}
    </View>
  );
}

// ---------- pills, chips, buttons ----------
const TONES = {
  info: [colors.primarySoft, colors.activeText],
  ok: [colors.successSoft, colors.success],
  warn: [colors.warningSoft, colors.warning],
  bad: [colors.errorSoft, colors.error],
  ai: [colors.aiBubble, colors.aiText],
  neutral: [colors.hover, colors.textSecondary],
};
export function Pill({ tone = "neutral", children, style }) {
  const [bg, fg] = TONES[tone] || TONES.neutral;
  return (
    <View style={[s.pill, { backgroundColor: bg }, style]}>
      <Text style={[s.pillText, { color: fg }]} numberOfLines={1}>{children}</Text>
    </View>
  );
}

export function Chip({ on, children, onPress, accessibilityLabel }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected: !!on }}
      style={[s.chip, on && s.chipOn]}
    >
      <Text style={[s.chipText, on && s.chipTextOn]}>{children}</Text>
    </Pressable>
  );
}

export function Button({ variant = "secondary", size = "md", icon: Icon, children, onPress, disabled, accessibilityLabel, style }) {
  const [hover, setHover] = useState(false);
  const primary = variant === "primary";
  const danger = variant === "danger";
  const ai = variant === "ai";
  const fg = primary ? colors.buttonText : danger ? colors.error : ai ? colors.aiText : colors.text;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      onHoverIn={() => setHover(true)}
      onHoverOut={() => setHover(false)}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={[
        s.btn,
        size === "sm" && s.btnSm,
        primary ? s.btnPrimary : ai ? s.btnAi : s.btnSecondary,
        hover && !disabled && (primary || ai ? { opacity: 0.85 } : { backgroundColor: colors.hover }),
        disabled && { opacity: 0.55 },
        style,
      ]}
    >
      {Icon ? <Icon size={size === "sm" ? 14 : 16} color={fg} /> : null}
      {children ? <Text style={[s.btnText, size === "sm" && { fontSize: 12.5 }, { color: fg }]}>{children}</Text> : null}
    </Pressable>
  );
}

export function IconButton({ icon: Icon, onPress, accessibilityLabel, active, size = 34 }) {
  const [hover, setHover] = useState(false);
  return (
    <Pressable
      onPress={onPress}
      onHoverIn={() => setHover(true)}
      onHoverOut={() => setHover(false)}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={[s.iconBtn, { width: size, height: size }, (hover || active) && { backgroundColor: colors.hover }]}
    >
      <Icon size={17} color={active || hover ? colors.text : colors.textSecondary} />
    </Pressable>
  );
}

export function Segmented({ options, value, onChange, accessibilityLabel }) {
  return (
    <View style={s.seg} accessibilityRole="radiogroup" accessibilityLabel={accessibilityLabel}>
      {options.map(([k, label]) => (
        <Pressable
          key={k}
          onPress={() => onChange(k)}
          accessibilityRole="radio"
          accessibilityState={{ checked: value === k }}
          style={[s.segBtn, value === k && s.segBtnOn]}
        >
          <Text style={[s.segText, value === k && s.segTextOn]}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function Toggle({ value, onChange, accessibilityLabel }) {
  return (
    <Pressable
      onPress={() => onChange(!value)}
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: !!value }}
      style={[s.toggle, value && { backgroundColor: colors.primary }]}
    >
      <View style={[s.toggleKnob, value && { left: 18 }]} />
    </Pressable>
  );
}

// ---------- layout ----------
export function Card({ children, style, padded = true }) {
  return <View style={[s.card, padded && { padding: 18 }, style]}>{children}</View>;
}
export function CardHeader({ title, right, children }) {
  return (
    <View style={s.cardHeader}>
      <Text style={s.cardTitle}>{title}</Text>
      {children}
      {typeof right === "string" ? <Text style={s.small}>{right}</Text> : right}
    </View>
  );
}
export function SectionLabel({ children, style }) {
  return <Text style={[s.sectionLabel, style]}>{children}</Text>;
}
export function EmptyState({ icon: Icon, title, text, style }) {
  return (
    <View style={[s.empty, style]}>
      {Icon ? <Icon size={34} color={colors.textSecondary} strokeWidth={1.5} /> : null}
      {title ? <Text style={s.emptyTitle}>{title}</Text> : null}
      {text ? <Text style={s.emptyText}>{text}</Text> : null}
    </View>
  );
}

export const Field = forwardRef(function Field({ label, hint, style, inputStyle, multiline, ...props }, ref) {
  return (
    <View style={[{ gap: 6 }, style]}>
      {label ? <Text style={s.fieldLabel}>{label}</Text> : null}
      <TextInput
        ref={ref}
        accessibilityLabel={label}
        placeholderTextColor={colors.placeholder}
        multiline={multiline}
        {...props}
        style={[s.input, multiline && { height: 84, paddingTop: 10, textAlignVertical: "top" }, inputStyle]}
      />
      {hint ? <Text style={s.small}>{hint}</Text> : null}
    </View>
  );
});

// ---------- charts ----------
export function Sparkline({ values = [], color = colors.primary, width = 84, height = 32 }) {
  if (values.length < 2) return <View style={{ width, height }} />;
  const max = Math.max(...values), min = Math.min(...values), r = max - min || 1;
  const pts = values.map((v, i) => [2 + (i * (width - 4)) / (values.length - 1), height - 4 - ((v - min) / r) * (height - 8)]);
  const line = pts.map((p) => p.join(",")).join(" ");
  const last = pts[pts.length - 1];
  return (
    <Svg width={width} height={height}>
      <Polygon points={`2,${height} ${line} ${last[0]},${height}`} fill={color} opacity={0.12} />
      <Polyline points={line} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      <Circle cx={last[0]} cy={last[1]} r={2.8} fill={color} />
    </Svg>
  );
}

export const ui = StyleSheet.create({
  small: { fontSize: 12.5, color: colors.textSecondary },
  body: { fontSize: 13.5, color: colors.text },
  strong: { fontSize: 13.5, fontWeight: "600", color: colors.text },
  muted: { color: colors.textSecondary },
});

const s = StyleSheet.create({
  row6: { flexDirection: "row", alignItems: "center", gap: 6 },
  small: { fontSize: 12.5, color: colors.textSecondary },
  avatarDot: { position: "absolute", right: -2, bottom: -2, borderWidth: 2, borderColor: colors.card },
  pill: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", height: 21, paddingHorizontal: 8, borderRadius: 11 },
  pillText: { fontSize: 11.5, fontWeight: "600" },
  chip: { height: 28, paddingHorizontal: 11, borderRadius: 14, borderWidth: 1, borderColor: colors.border, justifyContent: "center", ...web({ cursor: "pointer" }) },
  chipOn: { backgroundColor: colors.text, borderColor: colors.text },
  chipText: { fontSize: 12.5, fontWeight: "600", color: colors.textSecondary },
  chipTextOn: { color: colors.background },
  btn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, height: 34, paddingHorizontal: 13, borderRadius: 8, ...web({ cursor: "pointer" }) },
  btnSm: { height: 28, paddingHorizontal: 10 },
  btnPrimary: { backgroundColor: colors.primary },
  btnSecondary: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  btnAi: { backgroundColor: colors.aiBubble },
  btnText: { fontSize: 13.5, fontWeight: "600" },
  iconBtn: { borderRadius: 8, alignItems: "center", justifyContent: "center", ...web({ cursor: "pointer" }) },
  seg: { flexDirection: "row", borderWidth: 1, borderColor: colors.border, borderRadius: 9, padding: 3, gap: 2, backgroundColor: colors.card },
  segBtn: { paddingHorizontal: 12, height: 28, justifyContent: "center", borderRadius: 6, ...web({ cursor: "pointer" }) },
  segBtnOn: { backgroundColor: colors.primarySoft },
  segText: { fontSize: 12.5, fontWeight: "600", color: colors.textSecondary },
  segTextOn: { color: colors.activeText },
  toggle: { width: 36, height: 20, borderRadius: 10, backgroundColor: colors.border, ...web({ cursor: "pointer" }) },
  toggleKnob: { position: "absolute", top: 2, left: 2, width: 16, height: 16, borderRadius: 8, backgroundColor: "#FFFFFF" },
  card: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 12, minWidth: 0 },
  cardHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 14 },
  cardTitle: { fontSize: 14, fontWeight: "700", color: colors.text },
  sectionLabel: { fontSize: 11, fontWeight: "600", letterSpacing: 0.8, textTransform: "uppercase", color: colors.textSecondary },
  empty: { alignItems: "center", justifyContent: "center", gap: 6, padding: 24 },
  emptyTitle: { fontSize: 15, fontWeight: "700", color: colors.text, marginTop: 6 },
  emptyText: { fontSize: 13, color: colors.textSecondary, textAlign: "center", maxWidth: 360 },
  fieldLabel: { fontSize: 12.5, fontWeight: "600", color: colors.text },
  input: { height: 38, borderWidth: 1, borderColor: colors.border, borderRadius: 8, paddingHorizontal: 10, backgroundColor: colors.card, color: colors.text, fontSize: 13.5, ...web({ outlineStyle: "none" }) },
});
