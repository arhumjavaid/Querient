import { StyleSheet, Text, View } from "react-native";
import Svg, { Path, Rect } from "react-native-svg";
import { fonts } from "../lib/theme";

const INK = ["#01040D", "#F8F8F8"];
const COLORS = { light: ["#0F766E", "#1F928D", "#B47C3A"], dark: ["#0D9488", "#14B8A6", "#C98A4B"] };

// The Querient mark ("Talking bag"): a shopping bag with a speech bubble; the typing dots are Braxeno bronze.
// Same paths as assets/images/logo.svg, but the viewBox is cropped to the drawing so it centres next to text.
export default function Logo({ size = 28, dark = false }) {
  const c = COLORS[dark ? "dark" : "light"];
  return (
    <Svg width={size} height={size} viewBox="13 19 74 74" accessibilityLabel="Querient logo">
      <Path d="M33 37C33 19 67 19 67 37" fill="none" stroke={c[0]} strokeWidth={5} strokeLinecap="round" />
      <Path d="M26 36h48a8 8 0 0 1 8 8l2 40a8 8 0 0 1-8 8H24a8 8 0 0 1-8-8l2-40a8 8 0 0 1 8-8z" fill={c[1]} />
      <Path d="M26 36h14L17 59l1-15a8 8 0 0 1 8-8z" fill={c[0]} />
      <Path d="M36 52h28a7 7 0 0 1 7 7v10a7 7 0 0 1-7 7H42l-8 7v-7.5a7 7 0 0 1-5-6.5V59a7 7 0 0 1 7-7z" fill="#FFFFFF" />
      {[37, 47, 57].map((x) => <Rect key={x} x={x} y={61} width={6} height={6} fill={c[2]} />)}
    </Svg>
  );
}

// The wordmark: lowercase "querient" whose i-dot is one of the logo's bronze typing dots.
// `mark` puts the bag in front; `stacked` puts it above.
export function Wordmark({ size = 20, dark = false, mark = true, stacked = false }) {
  const t = { fontFamily: fonts.heading, fontSize: size, lineHeight: size * 1.15, fontWeight: "700", letterSpacing: -size * 0.045, color: INK[dark ? 1 : 0] };
  const dot = size * 0.19;
  return (
    <View style={[s.row, stacked && s.stack, { gap: size * 0.35 }]}>
      {mark ? <Logo size={size * (stacked ? 2.4 : 1.45)} dark={dark} /> : null}
      <View style={s.word} accessible accessibilityRole="header" accessibilityLabel="Querient">
        <Text style={t}>quer</Text>
        <View>
          <Text style={t}>{"ı"}</Text>
          <View style={{ position: "absolute", top: size * 0.19, left: "50%", marginLeft: -dot / 2, width: dot, height: dot, borderRadius: dot * 0.2, backgroundColor: COLORS[dark ? "dark" : "light"][2] }} />
        </View>
        <Text style={t}>ent</Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center" },
  stack: { flexDirection: "column" },
  word: { flexDirection: "row" },
});
