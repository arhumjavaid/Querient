// Shared building blocks for the dashboard screens (Querient: Ink and teal).
import { forwardRef, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { colors, fonts } from "../lib/theme";

const web = (s) => (Platform.OS === "web" ? s : {});

// ---------- pills and buttons ----------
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

export function Button({ variant = "secondary", size = "md", icon: Icon, children, onPress, disabled, accessibilityLabel, style }) {
  const [hover, setHover] = useState(false);
  const primary = variant === "primary";
  const danger = variant === "danger";
  const fg = primary ? colors.buttonText : danger ? colors.error : colors.text;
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
        primary ? s.btnPrimary : s.btnSecondary,
        hover && !disabled && (primary ? { opacity: 0.85 } : { backgroundColor: colors.hover }),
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

export const ui = StyleSheet.create({
  small: { fontSize: 12.5, color: colors.textSecondary },
  body: { fontSize: 13.5, color: colors.text },
  strong: { fontSize: 13.5, fontWeight: "600", color: colors.text },
  muted: { color: colors.textSecondary },
});

const s = StyleSheet.create({
  small: { fontSize: 12.5, color: colors.textSecondary },
  pill: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", height: 21, paddingHorizontal: 8, borderRadius: 11 },
  pillText: { fontSize: 11.5, fontWeight: "600" },
  btn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, height: 36, paddingHorizontal: 14, borderRadius: 9, ...web({ cursor: "pointer" }) },
  btnSm: { height: 32, paddingHorizontal: 12 },
  btnPrimary: { backgroundColor: colors.primary },
  btnSecondary: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  btnText: { fontSize: 13.5, fontWeight: "600" },
  iconBtn: { borderRadius: 8, alignItems: "center", justifyContent: "center", ...web({ cursor: "pointer" }) },
  seg: { flexDirection: "row", borderRadius: 10, padding: 3, gap: 2, backgroundColor: colors.primarySoft, alignSelf: "flex-start" },
  segBtn: { paddingHorizontal: 14, height: 30, justifyContent: "center", borderRadius: 8, ...web({ cursor: "pointer" }) },
  segBtnOn: { backgroundColor: colors.card, ...web({ boxShadow: "0px 1px 2px rgba(1, 4, 13, 0.1)" }) },
  segText: { fontSize: 13, fontWeight: "600", color: colors.activeText },
  segTextOn: { color: colors.text },
  toggle: { width: 36, height: 20, borderRadius: 10, backgroundColor: colors.border, ...web({ cursor: "pointer" }) },
  toggleKnob: { position: "absolute", top: 2, left: 2, width: 16, height: 16, borderRadius: 8, backgroundColor: "#FFFFFF" },
  card: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 14, minWidth: 0 },
  cardHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 14 },
  cardTitle: { fontFamily: fonts.heading, fontSize: 16, fontWeight: "600", color: colors.text },
  empty: { alignItems: "center", justifyContent: "center", gap: 6, padding: 24 },
  emptyTitle: { fontFamily: fonts.heading, fontSize: 16, fontWeight: "600", color: colors.text, marginTop: 6 },
  emptyText: { fontSize: 13, color: colors.textSecondary, textAlign: "center", maxWidth: 360 },
  fieldLabel: { fontSize: 12.5, fontWeight: "600", color: colors.text },
  input: { height: 40, borderWidth: 1.5, borderColor: colors.inputBorder, borderRadius: 9, paddingHorizontal: 10, backgroundColor: colors.card, color: colors.text, fontSize: 13.5, ...web({ outlineStyle: "none" }) },
});
