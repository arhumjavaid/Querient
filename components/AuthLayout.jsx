import { Building2, User } from "lucide-react-native";
import { forwardRef, useEffect, useState } from "react";
import { Dimensions, Platform, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { colors, fonts } from "../lib/theme";
import { Wordmark } from "./Logo";
import Receipt from "./Receipt";

export const BRAND = "Querient";

/**
 * Split layout for sign in, sign up, password and onboarding pages: an ink panel with a till receipt on the left
 * (hidden on narrow screens), the form on the right. `receipt` "night" shows a sample overnight report, "setup" the
 * three setup steps with `step` highlighted. `badge` is a small chip above the title. `wide` widens the form column.
 */
export default function AuthLayout({ title, subtitle, badge, children, footer, wide: wideForm = false, receipt = "night", step = 1 }) {
  // These pages are pre-rendered at build time (web "static" output), where the window size is unknown.
  // Measure after mount so the first client render matches the HTML; stay invisible for that one frame.
  const [width, setWidth] = useState(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- must run after hydration (see above)
    setWidth(Dimensions.get("window").width);
    const sub = Dimensions.addEventListener("change", ({ window }) => setWidth(window.width));
    return () => sub?.remove();
  }, []);
  const wide = width !== null && width >= 900;
  const caption = receipt === "night" ? `A night at Acme Store, answered by ${BRAND}.` : `Three items. You're on item ${step}.`;

  return (
    <View style={[styles.page, width === null && { opacity: 0 }]}>
      {wide && (
        <View style={styles.panel}>
          <Wordmark size={22} dark />
          <View style={styles.panelCenter}>
            <Receipt kind={receipt} step={step} />
            <Text style={styles.caption}>{caption}</Text>
          </View>
          <Text style={styles.brandFoot}>© {new Date().getFullYear()} {BRAND} by Braxeno</Text>
        </View>
      )}
      <ScrollView style={styles.formSide} contentContainerStyle={styles.formSideInner} keyboardShouldPersistTaps="handled">
        <View style={[styles.formCol, wideForm && styles.formColWide]}>
          {!wide && (
            <View style={styles.brandStack}><Wordmark size={24} stacked /></View>
          )}
          {badge ? <Text style={styles.badge}>{badge}</Text> : null}
          <Text style={styles.title} accessibilityRole="header">{title}</Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
          <View style={styles.fields}>{children}</View>
          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </View>
      </ScrollView>
    </View>
  );
}

/**
 * Text input with a visible label. Forwards its ref to the TextInput so focus chaining keeps working.
 * `labelRight` sits at the right end of the label row (e.g. a "Forgot password?" link).
 */
export const AuthField = forwardRef(function AuthField({ label, labelRight, style, ...inputProps }, ref) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.field}>
      <View style={styles.labelRow}>
        <Text style={styles.label}>{label}</Text>
        {labelRight}
      </View>
      <TextInput
        ref={ref}
        accessibilityLabel={label}
        placeholderTextColor={colors.placeholder}
        {...inputProps}
        onFocus={(e) => { setFocused(true); inputProps.onFocus?.(e); }}
        onBlur={(e) => { setFocused(false); inputProps.onBlur?.(e); }}
        style={[styles.input, focused && styles.inputFocused, style]}
      />
    </View>
  );
});

// Empty logo/avatar slot: the name's first letter on the soft teal, or an icon until a name is typed.
export function UploadPlaceholder({ name, round = false }) {
  const letter = name?.trim()[0]?.toUpperCase();
  const Icon = round ? User : Building2;
  return (
    <View style={[authStyles.uploadPreview, authStyles.uploadPlaceholder, round && { borderRadius: 28 }]}>
      {letter ? <Text style={authStyles.uploadPlaceholderText}>{letter}</Text> : <Icon size={24} color={colors.primary} />}
    </View>
  );
}

const web = (s) => (Platform.OS === "web" ? s : {});

export const authStyles = StyleSheet.create({
  primaryButton: {
    backgroundColor: colors.button,
    height: 50,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
    ...web({ cursor: "pointer" }),
  },
  primaryButtonText: { color: colors.buttonText, fontSize: 16, fontWeight: "600" },
  footerText: { fontSize: 15, color: colors.textSecondary },
  footerLink: { fontSize: 15, color: colors.primary, fontWeight: "600" },
  sectionTitle: {
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.8,
    textTransform: "uppercase",
    color: colors.textSecondary,
    marginTop: 8,
  },
  label: { fontSize: 13.5, fontWeight: "600", color: colors.text },
  multiline: { height: 96, paddingTop: 12, textAlignVertical: "top" },
  uploadRow: { flexDirection: "row", alignItems: "center", gap: 14 },
  uploadPreview: { width: 56, height: 56, borderRadius: 12, backgroundColor: colors.inputBg, borderWidth: 1, borderColor: colors.border },
  uploadPlaceholder: { backgroundColor: colors.primarySoft, borderColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  uploadPlaceholderText: { fontSize: 22, fontWeight: "700", color: colors.primary },
  secondaryButton: {
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    alignItems: "center",
    justifyContent: "center",
    ...web({ cursor: "pointer" }),
  },
  secondaryButtonText: { fontSize: 14, fontWeight: "600", color: colors.text },
  readOnlyBox: {
    minHeight: 46,
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: colors.inputBg,
  },
  readOnlyText: { fontSize: 15, color: colors.textSecondary },
  workspaceCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  workspaceName: { fontSize: 15.5, fontWeight: "700", color: colors.text },
  workspaceMeta: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  errorText: { fontSize: 14, color: colors.error },
  successText: { fontSize: 14, color: colors.success, fontWeight: "600" },
  signOutLink: { fontSize: 14, color: colors.textSecondary, fontWeight: "600" },
});

const styles = StyleSheet.create({
  page: { flex: 1, flexDirection: "row", backgroundColor: colors.background },
  panel: { width: "50%", maxWidth: 680, backgroundColor: colors.ink, paddingHorizontal: 40, paddingVertical: 32, justifyContent: "space-between", overflow: "hidden" },
  panelCenter: { alignItems: "center", gap: 26, paddingVertical: 24 },
  caption: { fontSize: 14, color: colors.inkMuted, textAlign: "center" },
  brandFoot: { fontSize: 12.5, color: colors.inkMuted },
  brandStack: { alignItems: "center", gap: 10, marginBottom: 32 },
  formSide: { flex: 1 },
  formSideInner: { flexGrow: 1, justifyContent: "center", alignItems: "center", paddingHorizontal: 24, paddingVertical: 40 },
  formCol: { width: "100%", maxWidth: 380 },
  formColWide: { maxWidth: 520 },
  badge: {
    alignSelf: "flex-start", marginBottom: 14, paddingHorizontal: 12, paddingVertical: 5, borderRadius: 999,
    backgroundColor: colors.primarySoft, color: colors.activeText, fontSize: 13, fontWeight: "600",
  },
  title: { fontFamily: fonts.heading, fontSize: 38, lineHeight: 44, fontWeight: "600", color: colors.text, letterSpacing: -0.6 },
  subtitle: { fontSize: 16, lineHeight: 24, color: colors.textSecondary, marginTop: 6 },
  fields: { marginTop: 28, gap: 18 },
  field: { gap: 7 },
  labelRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  label: { fontSize: 14, fontWeight: "600", color: colors.text },
  input: {
    height: 48,
    borderWidth: 1.5,
    borderColor: colors.inputBorder,
    borderRadius: 10,
    paddingHorizontal: 14,
    backgroundColor: colors.card,
    fontSize: 15,
    color: colors.text,
    ...web({ outlineStyle: "none" }),
  },
  inputFocused: { borderColor: colors.primary, ...web({ boxShadow: "0px 0px 0px 3px rgba(23, 115, 111, 0.18)" }) },
  footer: { marginTop: 24, alignItems: "flex-start", gap: 8 },
});
