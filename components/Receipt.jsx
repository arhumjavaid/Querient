import { Platform, StyleSheet, Text, View } from "react-native";
import Svg, { Polygon } from "react-native-svg";
import { fonts } from "../lib/theme";

// The till receipt on the sign in / sign up panel. "night": what the AI answered overnight (sample data, labelled
// as Acme Store under it). "setup": the three setup steps, with `step` highlighted.
const NIGHT = [
  ["02:14", "Ship to Canada?", "ANSWERED"],
  ["03:40", "Where is #1042?", "TRACKED"],
  ["04:05", "Linen shirt in XL?", "2 ITEMS"],
  ["05:51", "Can I return it?", "ANSWERED"],
  ["06:58", "Gift wrap?", "ANSWERED"],
];
const SETUP = [
  ["Your account", "1 MIN"],
  ["Company details", "2 MIN"],
  ["Connect your store", "1 CLICK"],
];
const BARS = [3, 1, 2, 1, 1, 3, 2, 1, 3, 1, 2, 2, 1, 3, 1, 1, 2, 3, 1, 2, 1, 3, 1, 1, 2, 1, 3, 2, 1, 1, 2, 3, 1, 2, 1, 1, 3, 1, 2, 1];
const W = 340;
const PAPER = "#FFFDF7";
const INK = "#1D1D1B";
// Zigzag bottom edge: 24 teeth, 8px deep.
const TEETH = Array.from({ length: 25 }, (_, i) => `${(W / 24) * i},${i % 2 ? 8 : 0}`).join(" ");

export default function Receipt({ kind = "night", step = 1 }) {
  const night = kind === "night";
  return (
    <View style={[s.wrap, { transform: [{ rotate: night ? "-2.5deg" : "2deg" }] }]} accessible accessibilityLabel={night ? "Sample overnight report" : `Setup receipt, step ${step} of 3`}>
      <View style={s.paper}>
        <View style={s.head}>
          <Text style={[s.t, s.title]}>{night ? "OVERNIGHT REPORT" : "SETUP RECEIPT"}</Text>
          <Text style={s.t}>{night ? "acme-store.myshopify.com" : "Querient by Braxeno"}</Text>
          <Text style={s.t}>{night ? "Tue · 00:00 to 08:00" : "Order for: your store"}</Text>
        </View>
        <View style={s.dash} />
        {night ? (
          NIGHT.map(([time, q, done]) => (
            <View key={time} style={s.row}>
              <Text style={[s.t, s.dim]}>{time}</Text>
              <Text style={[s.t, { flex: 1 }]}>{q}</Text>
              <Text style={[s.t, s.bold]}>{done}</Text>
            </View>
          ))
        ) : (
          <>
            <View style={s.spread}><Text style={[s.t, s.dim]}>ITEM</Text><Text style={[s.t, s.dim]}>TIME</Text></View>
            {SETUP.map(([item, time], i) => (
              <View key={item} style={s.row}>
                <Text style={[s.t, s.num, i + 1 === step && s.numOn]}>{i + 1}</Text>
                <Text style={[s.t, { flex: 1 }, i + 1 === step && s.bold]}>{item}</Text>
                <Text style={[s.t, s.bold]}>{time}</Text>
              </View>
            ))}
          </>
        )}
        <View style={s.dash} />
        {night ? (
          <>
            <View style={s.spread}><Text style={[s.t, s.bold]}>QUESTIONS ANSWERED</Text><Text style={[s.t, s.bold]}>23</Text></View>
            <View style={s.spread}><Text style={[s.t, s.bold]}>YOUR TIME SPENT</Text><Text style={[s.t, s.bold]}>0 MIN</Text></View>
          </>
        ) : (
          <>
            <View style={s.spread}><Text style={[s.t, s.bold]}>TOTAL</Text><Text style={[s.t, s.bold]}>ABOUT 5 MIN</Text></View>
            <View style={s.spread}><Text style={s.t}>AFTER THAT</Text><Text style={s.t}>CHECK IN NOW AND THEN</Text></View>
          </>
        )}
        <View style={s.dash} />
        <View style={s.barcode}>
          {BARS.map((w, i) => <View key={i} style={{ width: w, backgroundColor: INK }} />)}
        </View>
        <Text style={[s.t, { textAlign: "center", fontSize: 12 }]}>{night ? "THANKS FOR SLEEPING IN" : "WELCOME ABOARD"}</Text>
      </View>
      <Svg width={W} height={8} style={{ marginTop: -0.5 }}>
        <Polygon points={`0,0 ${W},0 ${TEETH.split(" ").reverse().join(" ")}`} fill={PAPER} />
      </Svg>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { width: W, ...(Platform.OS === "web" ? { filter: "drop-shadow(0px 20px 24px rgba(0, 0, 0, 0.35))" } : {}) },
  paper: { backgroundColor: PAPER, paddingHorizontal: 24, paddingTop: 26, paddingBottom: 16, gap: 10 },
  head: { alignItems: "center", gap: 2 },
  t: { fontFamily: fonts.mono, fontSize: 13, lineHeight: 18, color: INK },
  title: { fontSize: 15, fontWeight: "600", letterSpacing: 2 },
  dim: { color: "#5E5E58" },
  bold: { fontWeight: "600" },
  row: { flexDirection: "row", gap: 10 },
  spread: { flexDirection: "row", justifyContent: "space-between", gap: 10 },
  num: { paddingHorizontal: 5 },
  numOn: { backgroundColor: INK, color: PAPER },
  dash: { borderTopWidth: 1.5, borderStyle: "dashed", borderColor: INK },
  barcode: { flexDirection: "row", gap: 2, height: 38, justifyContent: "center" },
});
