import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Platform, Text, TouchableOpacity } from "react-native";
import { SERVICE_URL } from "../../lib/serviceUrl";
import Toast from "react-native-toast-message";
import { supabase } from "../../lib/supabase";
import AuthLayout, { AuthField, authStyles } from "../../components/AuthLayout";

// Forgot password: ask for the email and send a reset link. The emailed link opens /auth/new-password
// (this screen with settingNew) with a recovery session that supabase-js reads from the URL, so the
// user can choose a new password.
export default function ResetPassword({ settingNew = false }) {
  const router = useRouter();
  const params = useLocalSearchParams();
  const [email, setEmail] = useState(typeof params.email === "string" ? params.email : "");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [linkOk, setLinkOk] = useState(null); // null while checking the emailed link
  const confirmRef = useRef(null);

  useEffect(() => {
    if (!settingNew) return;
    // getSession waits for supabase-js to finish reading the link; an expired link leaves no session.
    supabase.auth.getSession().then(({ data }) => setLinkOk(!!data?.session));
  }, [settingNew]);

  const sendLink = async () => {
    const value = email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(value)) {
      Toast.show({ type: "error", text1: "Enter your email", text2: "Use the email you sign in with." });
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(value, {
      redirectTo: `${Platform.OS === 'web' ? window.location.origin : SERVICE_URL}/auth/new-password`,
    });
    setBusy(false);
    // Same message whether or not the account exists, so this page can't be used to find accounts.
    if (error && /rate|too many|seconds/i.test(error.message || "")) {
      Toast.show({ type: "error", text1: "Please wait", text2: "Too many reset emails. Try again in a few minutes." });
      return;
    }
    setSent(true);
  };

  const savePassword = async () => {
    if (password.length < 6) {
      Toast.show({ type: "error", text1: "Password too short", text2: "Use at least 6 characters." });
      return;
    }
    if (password !== confirm) {
      Toast.show({ type: "error", text1: "Passwords do not match" });
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      setBusy(false);
      Toast.show({ type: "error", text1: "Couldn't update password", text2: error.message });
      return;
    }
    await supabase.auth.signOut();
    Toast.show({ type: "success", text1: "Password updated", text2: "Sign in with your new password." });
    router.replace("/auth/login");
  };

  const backToSignIn = (
    <TouchableOpacity onPress={() => router.replace("/auth/login")} accessibilityRole="link">
      <Text style={authStyles.footerLink}>Back to sign in</Text>
    </TouchableOpacity>
  );

  if (settingNew && linkOk === null) {
    return <AuthLayout title="Reset password" footer={backToSignIn}><ActivityIndicator /></AuthLayout>;
  }

  if (settingNew && !linkOk) {
    return (
      <AuthLayout title="Link expired" subtitle="This reset link is no longer valid. Links work once and expire after an hour." footer={backToSignIn}>
        <TouchableOpacity style={authStyles.primaryButton} onPress={() => router.replace("/auth/reset-password")} accessibilityRole="button">
          <Text style={authStyles.primaryButtonText}>Send a new link</Text>
        </TouchableOpacity>
      </AuthLayout>
    );
  }

  if (settingNew) {
    return (
      <AuthLayout title="Choose a new password" subtitle="You'll sign in with it from now on." footer={backToSignIn}>
        <AuthField
          label="New password"
          placeholder="At least 6 characters"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="new-password"
          returnKeyType="next"
          onSubmitEditing={() => confirmRef.current?.focus()}
        />
        <AuthField
          ref={confirmRef}
          label="Confirm new password"
          placeholder="Repeat the new password"
          value={confirm}
          onChangeText={setConfirm}
          secureTextEntry
          autoComplete="new-password"
          onSubmitEditing={savePassword}
        />
        <TouchableOpacity style={authStyles.primaryButton} onPress={savePassword} disabled={busy} accessibilityRole="button">
          <Text style={authStyles.primaryButtonText}>{busy ? "Saving…" : "Update password"}</Text>
        </TouchableOpacity>
      </AuthLayout>
    );
  }

  if (sent) {
    return (
      <AuthLayout title="Check your email" subtitle={`If ${email.trim()} has an account, we've sent a link to reset the password. It expires in an hour.`} footer={backToSignIn}>
        <TouchableOpacity style={authStyles.secondaryButton} onPress={() => setSent(false)} accessibilityRole="button">
          <Text style={authStyles.secondaryButtonText}>Use a different email</Text>
        </TouchableOpacity>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Forgot password?" subtitle="Enter your email and we'll send you a link to reset it." footer={backToSignIn}>
      <AuthField
        label="Email"
        placeholder="you@company.com"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
        autoComplete="email"
        onSubmitEditing={sendLink}
      />
      <TouchableOpacity style={authStyles.primaryButton} onPress={sendLink} disabled={busy} accessibilityRole="button">
        <Text style={authStyles.primaryButtonText}>{busy ? "Sending…" : "Send reset link"}</Text>
      </TouchableOpacity>
    </AuthLayout>
  );
}
