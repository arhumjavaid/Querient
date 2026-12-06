/*
  # Shopify Chat: the whole schema

  - companies, users: the account. Sign up creates an auth user; onboarding creates the company and the
    owner's users row (the same columns as chat_platform's onboarding form).
  - shopify_integrations, shopify_oauth_pending, shopify_privacy_requests: the connected store (README.md).
  - chat_messages: what shoppers and the AI said, per chat (session_id from the widget).
  - order_lookup_attempts: the wrong-guess limit on order lookups.

  The app (anon/authenticated) can only reach companies and users, through RLS. Everything else holds
  secrets or shoppers' messages: RLS on with no policies, so only the backend (service role) reads it.
*/

-- ---------------------------------------------------------------------------
-- Account
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.companies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  email text NOT NULL,
  description text,
  logo text,
  admin_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS companies_name_key ON public.companies (lower(name));
CREATE UNIQUE INDEX IF NOT EXISTS companies_email_key ON public.companies (lower(email));

CREATE TABLE IF NOT EXISTS public.users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id uuid UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  company_id uuid REFERENCES public.companies(id) ON DELETE CASCADE,
  full_name text,
  email text,
  phone text,
  phone_verified boolean NOT NULL DEFAULT false,
  profile_pic_url text,
  role text NOT NULL DEFAULT 'Owner' CHECK (role IN ('Owner', 'Admin')),
  status text NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- The caller's company, read without going through users' RLS (no recursion).
CREATE OR REPLACE FUNCTION public.my_company_id() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT company_id FROM users WHERE auth_user_id = auth.uid() LIMIT 1;
$$;

ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read own company" ON public.companies FOR SELECT TO authenticated
  USING (id = public.my_company_id() OR admin_user_id = auth.uid());
CREATE POLICY "Create own company" ON public.companies FOR INSERT TO authenticated
  WITH CHECK (admin_user_id = auth.uid());
CREATE POLICY "Owner updates company" ON public.companies FOR UPDATE TO authenticated
  USING (admin_user_id = auth.uid()) WITH CHECK (admin_user_id = auth.uid());
CREATE POLICY "Owner deletes company" ON public.companies FOR DELETE TO authenticated
  USING (admin_user_id = auth.uid());

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read own row and teammates" ON public.users FOR SELECT TO authenticated
  USING (auth_user_id = auth.uid() OR company_id = public.my_company_id());
CREATE POLICY "Insert own first row into own new company" ON public.users FOR INSERT TO authenticated
  WITH CHECK (
    auth_user_id = auth.uid()
    AND public.my_company_id() IS NULL
    AND company_id IN (SELECT id FROM public.companies WHERE admin_user_id = auth.uid())
  );
CREATE POLICY "Update own row" ON public.users FOR UPDATE TO authenticated
  USING (auth_user_id = auth.uid()) WITH CHECK (auth_user_id = auth.uid());
CREATE POLICY "Delete self" ON public.users FOR DELETE TO authenticated
  USING (auth_user_id = auth.uid());

-- Your own row is editable, but not who you are: role, company and auth link change only through the service role.
CREATE OR REPLACE FUNCTION public.users_protect_identity() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF auth.role() IN ('anon', 'authenticated') AND (
    NEW.role IS DISTINCT FROM OLD.role
    OR NEW.company_id IS DISTINCT FROM OLD.company_id
    OR NEW.auth_user_id IS DISTINCT FROM OLD.auth_user_id
  ) THEN
    RAISE EXCEPTION 'role, company_id and auth_user_id can''t be changed from the app' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER users_protect_identity BEFORE UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.users_protect_identity();

-- phone_verified can't be set from the app: true only for the number the phone-verification edge function
-- checked with Twilio (saved on the auth user as app_metadata.verified_phone), or an unchanged verified number.
CREATE OR REPLACE FUNCTION public.users_guard_phone_verified() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.role() IN ('anon', 'authenticated') THEN
    NEW.phone_verified := NEW.phone IS NOT NULL AND (
      (TG_OP = 'UPDATE' AND coalesce(OLD.phone_verified, false) AND NEW.phone IS NOT DISTINCT FROM OLD.phone)
      OR EXISTS (
        SELECT 1 FROM auth.users u
        WHERE u.id = NEW.auth_user_id AND u.raw_app_meta_data ->> 'verified_phone' = NEW.phone
      )
    );
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER users_guard_phone_verified BEFORE INSERT OR UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.users_guard_phone_verified();

-- Onboarding: is this company name or email already used? (Case-insensitive; reveals nothing else.)
CREATE OR REPLACE FUNCTION public.company_taken(p_name text, p_email text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'name', EXISTS (SELECT 1 FROM companies WHERE lower(name) = lower(trim(p_name))),
    'email', EXISTS (SELECT 1 FROM companies WHERE lower(email) = lower(trim(p_email)))
  );
$$;
REVOKE EXECUTE ON FUNCTION public.company_taken(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.company_taken(text, text) TO authenticated;

-- ---------------------------------------------------------------------------
-- Shopify
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.shopify_integrations (
  company_id uuid PRIMARY KEY REFERENCES public.companies(id) ON DELETE CASCADE,
  shop text NOT NULL UNIQUE,
  -- ponytail: plain columns locked to the service role; Supabase Vault if more secrets land.
  access_token text NOT NULL,
  refresh_token text,
  access_expires_at timestamptz,
  refresh_expires_at timestamptz,
  scope text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'reconnect')),
  connected_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- A token Shopify just gave us, waiting for the company's signed-in owner to confirm it (the "finish" step).
CREATE TABLE IF NOT EXISTS public.shopify_oauth_pending (
  nonce text PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  shop text NOT NULL,
  verifier_hash text NOT NULL,  -- sha256 of a secret kept in the browser that started the connection
  access_token text NOT NULL,
  refresh_token text,
  access_expires_at timestamptz,
  refresh_expires_at timestamptz,
  scope text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Shopify's customers/data_request and customers/redact webhooks, for the team to handle within 30 days.
CREATE TABLE IF NOT EXISTS public.shopify_privacy_requests (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  shop text NOT NULL,
  topic text NOT NULL,
  payload jsonb NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  handled_at timestamptz
);

-- ---------------------------------------------------------------------------
-- Chats
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.chat_messages (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  session_id text NOT NULL,
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  content text NOT NULL,
  page_url text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS chat_messages_session_idx ON public.chat_messages (company_id, session_id, created_at);

-- Order lookups that didn't match (yet): 5 per order number, or per chat, per hour. Kept in the database so
-- every server instance (serverless) shares the count.
CREATE TABLE IF NOT EXISTS public.order_lookup_attempts (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  key text NOT NULL,  -- "order:<number>" or "chat:<session id>"
  attempted_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS order_lookup_attempts_key_idx ON public.order_lookup_attempts (company_id, key, attempted_at);

-- Counts a try BEFORE the lookup: NULL when any key already has p_max tries in the window, else the new tries' ids
-- (the backend deletes them when the order matches). Per-key locks, so parallel guesses can't all slip past.
CREATE OR REPLACE FUNCTION public.order_lookup_try(p_company uuid, p_keys text[], p_max int, p_window_seconds int)
RETURNS bigint[] LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  k text;
  ids bigint[] := '{}';
  new_id bigint;
BEGIN
  FOR k IN SELECT DISTINCT unnest(p_keys) ORDER BY 1 LOOP  -- same order everywhere: no deadlocks
    PERFORM pg_advisory_xact_lock(hashtextextended(p_company::text || '|' || k, 0));
  END LOOP;
  DELETE FROM order_lookup_attempts
    WHERE company_id = p_company AND attempted_at < now() - make_interval(secs => p_window_seconds);
  IF EXISTS (
    SELECT 1 FROM order_lookup_attempts WHERE company_id = p_company AND key = ANY (p_keys)
    GROUP BY key HAVING count(*) >= p_max
  ) THEN
    RETURN NULL;
  END IF;
  FOREACH k IN ARRAY p_keys LOOP
    INSERT INTO order_lookup_attempts (company_id, key) VALUES (p_company, k) RETURNING id INTO new_id;
    ids := ids || new_id;
  END LOOP;
  RETURN ids;
END $$;
REVOKE EXECUTE ON FUNCTION public.order_lookup_try(uuid, text[], int, int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.order_lookup_try(uuid, text[], int, int) TO service_role;

ALTER TABLE public.shopify_integrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shopify_oauth_pending ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shopify_privacy_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_lookup_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.shopify_integrations, public.shopify_oauth_pending, public.shopify_privacy_requests, public.chat_messages,
  public.order_lookup_attempts FROM anon, authenticated;
GRANT ALL ON public.shopify_integrations, public.shopify_oauth_pending, public.shopify_privacy_requests, public.chat_messages,
  public.order_lookup_attempts TO service_role;
