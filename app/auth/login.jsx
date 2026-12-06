import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Text, TouchableOpacity } from "react-native";
import Toast from "react-native-toast-message";
import AuthLayout, { AuthField, authStyles } from "../../components/AuthLayout";
import { supabase } from "../../lib/supabase";
import { nextScreen } from "../index";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const { confirmed } = useLocalSearchParams();

  useEffect(() => {
    if (confirmed) Toast.show({ type: "success", text1: "Email confirmed", text2: "Sign in to set up your company." });
  }, [confirmed]);

  const handleLogin = async () => {
    if (!email || !password) {
      Toast.show({ type: "error", text1: "Error", text2: "Please enter both email and password." });
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    if (error) {
      setBusy(false);
      const message = (error.message || "").toLowerCase();
      if (message.includes("email not confirmed")) {
        Toast.show({ type: "error", text1: "Email Not Verified", text2: "Please click the link in the email we sent you first." });
      } else if (message.includes("invalid login credentials")) {
        Toast.show({ type: "error", text1: "Invalid Credentials", text2: "The email or password you entered is incorrect. Please try again." });
      } else {
        Toast.show({ type: "error", text1: "Error", text2: error.message || "Invalid email or password. Please try again." });
      }
      return;
    }
    // Onboarding for a new account, else Home.
    router.replace(await nextScreen().catch(() => "/home"));
  };

  return (
    <AuthLayout
      title="Sign in"
      subtitle="Your overnight report is waiting."
      footer={
        <TouchableOpacity onPress={() => router.replace("/auth/signup")} accessibilityRole="link">
          <Text style={authStyles.footerText}>
            New here? <Text style={authStyles.footerLink}>Create an account</Text>
          </Text>
        </TouchableOpacity>
      }
    >
      <AuthField
        label="Email"
        placeholder="you@company.com"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
        autoComplete="email"
      />
      <AuthField
        label="Password"
        labelRight={
          <TouchableOpacity
            onPress={() => router.push({ pathname: "/auth/reset-password", params: email.trim() ? { email: email.trim() } : {} })}
            accessibilityRole="link"
          >
            <Text style={[authStyles.footerLink, { fontSize: 14 }]}>Forgot password?</Text>
          </TouchableOpacity>
        }
        placeholder="Your password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="current-password"
        onSubmitEditing={handleLogin}
      />
      <TouchableOpacity style={[authStyles.primaryButton, busy && { opacity: 0.6 }]} onPress={handleLogin} disabled={busy} accessibilityRole="button">
        <Text style={authStyles.primaryButtonText}>{busy ? "Signing in…" : "Sign in"}</Text>
      </TouchableOpacity>
    </AuthLayout>
  );
}
