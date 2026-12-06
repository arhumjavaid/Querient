import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import { Platform, Text, TouchableOpacity } from "react-native";
import Toast from "react-native-toast-message";
import AuthLayout, { AuthField, authStyles } from "../../components/AuthLayout";
import { supabase } from "../../lib/supabase";

export default function Signup() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const passwordRef = useRef(null);
  const confirmPasswordRef = useRef(null);
  const router = useRouter();

  const handleSignup = async () => {
    if (!email || !password || !confirmPassword) {
      Toast.show({ type: "error", text1: "Error", text2: "Please fill in all fields." });
      return;
    }
    if (password.length < 8) {
      Toast.show({ type: "error", text1: "Password too short", text2: "Use at least 8 characters." });
      return;
    }
    if (password !== confirmPassword) {
      Toast.show({ type: "error", text1: "Error", text2: "Passwords do not match." });
      return;
    }
    const trimmedEmail = email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(trimmedEmail)) {
      Toast.show({ type: "error", text1: "Error", text2: "Please enter a valid email address." });
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.signUp({
      email: trimmedEmail,
      password,
      options: Platform.OS === "web" ? { emailRedirectTo: window.location.origin } : undefined,
    });
    setBusy(false);
    if (error) {
      const message = (error.message || "").toLowerCase();
      const exists = message.includes("already registered") || message.includes("already exists");
      Toast.show({ type: "error", text1: "Error", text2: exists ? "User already registered with this email." : error.message || "Sign up failed. Try again." });
      return;
    }
    // The company is created on the onboarding form after the first sign in.
    Toast.show({ type: "success", text1: "Verify Email", text2: "Check your email to verify your account." });
    setTimeout(() => router.replace("/auth/login"), 1800);
  };

  return (
    <AuthLayout
      receipt="setup"
      step={1}
      badge="Step 1 of 3"
      title="Create your account"
      subtitle="Five minutes now. Answers all night after."
      footer={
        <TouchableOpacity onPress={() => router.replace("/auth/login")} accessibilityRole="link">
          <Text style={authStyles.footerText}>
            Already have an account? <Text style={authStyles.footerLink}>Sign in</Text>
          </Text>
        </TouchableOpacity>
      }
    >
      <AuthField
        label="Work email"
        placeholder="you@company.com"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
        autoComplete="email"
        returnKeyType="next"
        onSubmitEditing={() => passwordRef.current?.focus()}
      />
      <AuthField
        ref={passwordRef}
        label="Password"
        placeholder="At least 8 characters"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="new-password"
        returnKeyType="next"
        onSubmitEditing={() => confirmPasswordRef.current?.focus()}
      />
      <AuthField
        ref={confirmPasswordRef}
        label="Confirm password"
        placeholder="Type it again"
        value={confirmPassword}
        onChangeText={setConfirmPassword}
        secureTextEntry
        autoComplete="new-password"
        returnKeyType="done"
        onSubmitEditing={handleSignup}
      />
      <TouchableOpacity style={[authStyles.primaryButton, busy && { opacity: 0.6 }]} onPress={handleSignup} disabled={busy} accessibilityRole="button">
        <Text style={authStyles.primaryButtonText}>{busy ? "Creating account…" : "Create account"}</Text>
      </TouchableOpacity>
    </AuthLayout>
  );
}
