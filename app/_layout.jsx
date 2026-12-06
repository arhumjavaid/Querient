import { Stack } from "expo-router";
import { useEffect } from "react";
import { Platform } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import Toast from "react-native-toast-message";
import { themeCss } from "../lib/theme";

const FONT = "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
// React Native Web gives every Text/TextInput a base class with the system font: swap it for the brand font.
const FONT_CSS = `html body [class*="css-text-"]:not([class*="r-fontFamily-"]),html body [class*="css-textinput-"]:not([class*="r-fontFamily-"]){font-family:${FONT}}`;

export default function RootLayout() {
  // On web every color in lib/theme.js is a CSS variable: define them once.
  useEffect(() => {
    if (Platform.OS !== "web" || document.getElementById("theme-vars")) return;
    const style = document.createElement("style");
    style.id = "theme-vars";
    style.textContent = themeCss() + FONT_CSS + "html,body{background:var(--c-background)}";
    document.head.appendChild(style);
    const font = document.createElement("link");
    font.rel = "stylesheet";
    font.href = "https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap";
    document.head.appendChild(font);
  }, []);

  return (
    <SafeAreaProvider>
      <Stack screenOptions={{ headerShown: false }} />
      <Toast />
    </SafeAreaProvider>
  );
}
