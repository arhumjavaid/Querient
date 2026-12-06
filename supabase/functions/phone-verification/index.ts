// Phone verification through Twilio Verify: Twilio creates, texts and checks the code, so it
// never reaches the app. Callers must be signed in; a checked number is saved on their auth user
// (app_metadata.verified_phone), which the users_guard_phone_verified trigger trusts.
//   { action: "send",  phone: "+15551234567" }
//   { action: "check", phone: "+15551234567", code: "123456" }
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const admin = createClient(
  Deno.env.get("SUPABASE_URL") ?? "",
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
);

const twilioAuth = "Basic " + btoa(`${Deno.env.get("TWILIO_ACCOUNT_SID")}:${Deno.env.get("TWILIO_AUTH_TOKEN")}`);
const SERVICE_NAME = "Agentic Dialog"; // shown in the SMS: "Your Agentic Dialog verification code is ..."

const twilio = async (path: string, params?: Record<string, string>) => {
  const res = await fetch(`https://verify.twilio.com/v2/${path}`, {
    method: params ? "POST" : "GET",
    headers: { Authorization: twilioAuth, "Content-Type": "application/x-www-form-urlencoded" },
    body: params && new URLSearchParams(params),
  });
  return { ok: res.ok, status: res.status, data: await res.json().catch(() => ({})) };
};

// The Verify service is found (or created) by name, so no extra secret is needed.
// ponytail: two cold starts racing could each create one; harmless, set TWILIO_VERIFY_SERVICE_SID to pin it.
let serviceSid = Deno.env.get("TWILIO_VERIFY_SERVICE_SID");
const getService = async () => {
  if (serviceSid) return serviceSid;
  const list = await twilio("Services?PageSize=100");
  if (!list.ok) throw new Error(`Twilio: ${list.data.message ?? list.status}`);
  serviceSid = list.data.services?.find((s: { friendly_name: string }) => s.friendly_name === SERVICE_NAME)?.sid;
  if (!serviceSid) {
    const created = await twilio("Services", { FriendlyName: SERVICE_NAME, CodeLength: "6" });
    if (!created.ok) throw new Error(`Twilio: ${created.data.message ?? created.status}`);
    serviceSid = created.data.sid;
  }
  return serviceSid!;
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

  try {
    const jwt = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "") ?? "";
    const { data: { user } } = await admin.auth.getUser(jwt);
    if (!user) return json({ error: "Please sign in again." }, 401);

    const { action, phone, code } = await req.json().catch(() => ({}));
    if (!/^\+[1-9]\d{6,14}$/.test(phone ?? "")) return json({ error: "Invalid phone number." }, 400);
    const service = await getService();

    if (action === "send") {
      const r = await twilio(`Services/${service}/Verifications`, { To: phone, Channel: "sms" });
      if (!r.ok) return json({ error: r.data.message ?? "Could not send the code." }, 400);
      return json({ success: true });
    }

    if (action === "check") {
      if (!/^\d{4,10}$/.test(code ?? "")) return json({ error: "Please enter the 6-digit code." }, 400);
      const r = await twilio(`Services/${service}/VerificationCheck`, { To: phone, Code: code });
      // 404: no pending code for this number (expired, already used, or too many attempts)
      if (r.status === 404) return json({ error: "This code has expired. Please request a new one." }, 400);
      if (!r.ok) return json({ error: r.data.message ?? "Could not check the code." }, 400);
      if (r.data.status !== "approved") return json({ error: "Incorrect code. Please try again." }, 400);

      const { error: metaError } = await admin.auth.admin.updateUserById(user.id, {
        app_metadata: { ...user.app_metadata, verified_phone: phone },
      });
      if (metaError) throw metaError;
      // Invited users already have a row; new company owners get theirs when the form is submitted.
      const { error: rowError } = await admin.from("users").update({ phone, phone_verified: true }).eq("auth_user_id", user.id);
      if (rowError) throw rowError;
      return json({ success: true });
    }

    return json({ error: 'Unknown action. Use "send" or "check".' }, 400);
  } catch (error) {
    console.error("phone-verification:", error); // details stay in the function logs
    return json({ error: "Phone verification is unavailable right now. Please try again later." }, 500);
  }
});
