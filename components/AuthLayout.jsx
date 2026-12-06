import { Building2, MessageCircle, PackageSearch, ShoppingBag, User } from "lucide-react-native";
import { forwardRef, useEffect, useState } from "react";
import { Dimensions, Image, Platform, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { colors, palettes } from "../lib/theme";

export const BRAND = "Shopify Chat";

const BENEFITS = [
  { Icon: ShoppingBag, text: "An AI chat on your Shopify store in one click" },
  { Icon: PackageSearch, text: "Answers \"where is my order?\" from live Shopify data" },
  { Icon: MessageCircle, text: "Helps shoppers find products, sizes and stock" },
];

/** Split-screen layout for sign in, sign up and password pages. The brand panel hides on narrow screens. */
/** `wide` gives longer forms (onboarding) a wider column. */
export default function AuthLayout({ title, subtitle, children, footer, wide: wideForm = false }) {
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

  return (
    <View style={[styles.page, width === null && { opacity: 0 }]}>
      {wide && (
        <View style={styles.brandPanel}>
          <View style={styles.brandRow}>
            <View style={styles.brandMarkWrap}>
              <Image source={require("../assets/images/logo-mark.png")} style={styles.brandMark} resizeMode="contain" />
            </View>
            <Text style={styles.brandName}>{BRAND}</Text>
          </View>
          <View style={styles.pitch}>
            <Text style={styles.pitchTitle}>Every shopper question, answered.</Text>
            {BENEFITS.map(({ Icon, text }) => (
              <View key={text} style={styles.benefit}>
                <View style={styles.benefitIcon}>
                  <Icon size={18} color="#FFFFFF" />
                </View>
                <Text style={styles.benefitText}>{text}</Text>
              </View>
            ))}
          </View>
          <Text style={styles.brandFoot}>© {new Date().getFullYear()} {BRAND}</Text>
        </View>
      )}
      <ScrollView style={styles.formSide} contentContainerStyle={styles.formSideInner} keyboardShouldPersistTaps="handled">
        <View style={[styles.formCol, wideForm && styles.formColWide]}>
          {!wide && (
            <View style={styles.brandStack}>
              <Image source={require("../assets/images/logo-mark.png")} style={styles.brandMarkLarge} resizeMode="contain" />
              <Text style={[styles.brandName, { color: colors.text, fontSize: 20 }]}>{BRAND}</Text>
            </View>
          )}
          <Text style={styles.title} accessibilityRole="header">{title}</Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
          <View style={styles.fields}>{children}</View>
          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </View>
      </ScrollView>
    </View>
  );
}

/** Text input with a visible label. Forwards its ref to the TextInput so focus chaining keeps working. */
export const AuthField = forwardRef(function AuthField({ label, style, ...inputProps }, ref) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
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

// Empty logo/avatar slot: the name's first letter on brand blue, or an icon until a name is typed.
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
// The brand panel is always the brand blue, so it uses fixed palette values.
const brand = palettes.light;

export const authStyles = StyleSheet.create({
  primaryButton: {
    backgroundColor: colors.button,
    height: 46,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
    ...web({ cursor: "pointer" }),
  },
  primaryButtonText: { color: colors.buttonText, fontSize: 15, fontWeight: "700" },
  footerText: { fontSize: 14, color: colors.textSecondary, textAlign: "center" },
  footerLink: { fontSize: 14, color: colors.primary, fontWeight: "700" },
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
  brandPanel: {
    width: "42%",
    maxWidth: 560,
    backgroundColor: brand.primary,
    paddingHorizontal: 48,
    paddingVertical: 40,
    justifyContent: "space-between",
    ...web({ backgroundImage: `linear-gradient(160deg, #1E40AF 0%, ${brand.primary} 55%, #3BA3D9 100%)` }),
  },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  brandMarkWrap: { width: 36, height: 36, borderRadius: 10, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  brandMark: { width: 26, height: 26 },
  brandStack: { alignItems: "center", gap: 10, marginBottom: 32 },
  brandMarkLarge: { width: 56, height: 56 },
  brandName: { fontSize: 18, fontWeight: "800", color: "#FFFFFF", letterSpacing: -0.2 },
  pitch: { gap: 18, maxWidth: 420 },
  pitchTitle: { fontSize: 34, lineHeight: 42, fontWeight: "800", color: "#FFFFFF", letterSpacing: -0.6, marginBottom: 8 },
  benefit: { flexDirection: "row", alignItems: "center", gap: 14 },
  benefitIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: "rgba(255, 255, 255, 0.16)", alignItems: "center", justifyContent: "center" },
  benefitText: { flex: 1, fontSize: 15, lineHeight: 22, color: "rgba(255, 255, 255, 0.92)" },
  brandFoot: { fontSize: 12.5, color: "rgba(255, 255, 255, 0.7)" },
  formSide: { flex: 1 },
  formSideInner: { flexGrow: 1, justifyContent: "center", alignItems: "center", paddingHorizontal: 24, paddingVertical: 40 },
  formCol: { width: "100%", maxWidth: 380 },
  formColWide: { maxWidth: 520 },
  title: { fontSize: 28, lineHeight: 36, fontWeight: "800", color: colors.text, letterSpacing: -0.5 },
  subtitle: { fontSize: 15, lineHeight: 22, color: colors.textSecondary, marginTop: 4 },
  fields: { marginTop: 28, gap: 16 },
  field: { gap: 6 },
  label: { fontSize: 13.5, fontWeight: "600", color: colors.text },
  input: {
    height: 46,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: 10,
    paddingHorizontal: 14,
    backgroundColor: colors.card,
    fontSize: 15,
    color: colors.text,
    ...web({ outlineStyle: "none" }),
  },
  inputFocused: { borderColor: colors.primary, ...web({ boxShadow: "0px 0px 0px 3px rgba(37, 99, 235, 0.18)" }) },
  footer: { marginTop: 24, alignItems: "center", gap: 8 },
});
