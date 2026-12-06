/*
  # Dashboard tabs (docs/PLAN.md, Phase 1)

  - chatbot_settings: the widget's look and flow, one row per company. Owners edit it through RLS.
  - documents: uploaded files. Owners list, add (status 'pending' only) and delete them; the backend sets status.
  - document_chunks, chat_events: service-only (RLS on, no policies).
  - chat_messages gains is_test (live-preview chats) and needs_help.
  - match_document_chunks, conversation_list: backend-only RPCs (service_role EXECUTE only).
  - Storage buckets: documents (private) and logos (public read, images <= 2MB), both foldered by company id.
*/

-- Supabase keeps extensions in the "extensions" schema. Functions below put it on their search_path so the
-- vector type and <=> resolve wherever pgvector already lives.
CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;
SET search_path = public, extensions;

-- ---------------------------------------------------------------------------
-- Chatbot settings
-- ---------------------------------------------------------------------------
-- Every element present and at most max characters (CHECKs can't hold subqueries, so a function).
CREATE FUNCTION public.short_texts(arr text[], max int) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT coalesce(bool_and(t IS NOT NULL AND char_length(t) <= max), true) FROM unnest(arr) t
$$;

CREATE TABLE public.chatbot_settings (
  company_id uuid PRIMARY KEY REFERENCES public.companies(id) ON DELETE CASCADE,
  header_title text CHECK (char_length(header_title) <= 80),  -- null = company name
  header_color text CHECK (header_color ~ '^#[0-9A-Fa-f]{6}$'),
  logo text CHECK (logo IS NULL OR logo LIKE 'https://%'),
  welcome_message text CHECK (char_length(welcome_message) <= 500),
  quick_replies text[] NOT NULL DEFAULT '{}' CHECK (cardinality(quick_replies) <= 6 AND public.short_texts(quick_replies, 40)),
  steps text CHECK (char_length(steps) <= 2000),
  rules text CHECK (char_length(rules) <= 2000),
  fallback_phone text CHECK (char_length(fallback_phone) <= 40),
  fallback_email text CHECK (char_length(fallback_email) <= 200),
  fallback_hours text CHECK (char_length(fallback_hours) <= 200),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.chatbot_settings ENABLE ROW LEVEL SECURITY;
-- users.role only allows Owner/Admin today; the check keeps it that way if other roles are added.
CREATE POLICY "Owner reads settings" ON public.chatbot_settings FOR SELECT TO authenticated
  USING (company_id = public.my_company_id() AND EXISTS (
    SELECT 1 FROM public.users WHERE auth_user_id = auth.uid() AND role IN ('Owner', 'Admin')));
CREATE POLICY "Owner creates settings" ON public.chatbot_settings FOR INSERT TO authenticated
  WITH CHECK (company_id = public.my_company_id() AND EXISTS (
    SELECT 1 FROM public.users WHERE auth_user_id = auth.uid() AND role IN ('Owner', 'Admin')));
CREATE POLICY "Owner updates settings" ON public.chatbot_settings FOR UPDATE TO authenticated
  USING (company_id = public.my_company_id() AND EXISTS (
    SELECT 1 FROM public.users WHERE auth_user_id = auth.uid() AND role IN ('Owner', 'Admin')))
  WITH CHECK (company_id = public.my_company_id());
REVOKE ALL ON public.chatbot_settings FROM anon;
REVOKE DELETE, TRUNCATE ON public.chatbot_settings FROM authenticated;

-- ---------------------------------------------------------------------------
-- Documents
-- ---------------------------------------------------------------------------
CREATE TABLE public.documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  storage_path text NOT NULL,
  file_name text NOT NULL,
  file_type text NOT NULL CHECK (file_type IN ('pdf','txt','json')),
  size_bytes int NOT NULL CHECK (size_bytes BETWEEN 0 AND 10485760),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','processing','ready','failed')),
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()  -- set when processing starts: older than 2 minutes = it died
);
CREATE INDEX ON public.documents (company_id, created_at DESC);

ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read own documents" ON public.documents FOR SELECT TO authenticated
  USING (company_id = public.my_company_id());
CREATE POLICY "Add own pending documents" ON public.documents FOR INSERT TO authenticated
  WITH CHECK (company_id = public.my_company_id() AND status = 'pending' AND error_message IS NULL
    AND storage_path LIKE public.my_company_id()::text || '/%');
CREATE POLICY "Delete own documents" ON public.documents FOR DELETE TO authenticated
  USING (company_id = public.my_company_id());
-- No UPDATE policy: only the backend changes status.
REVOKE ALL ON public.documents FROM anon;
REVOKE UPDATE, TRUNCATE ON public.documents FROM authenticated;

CREATE TABLE public.document_chunks (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  document_id uuid NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  chunk_index int NOT NULL,
  page_number int,
  content text NOT NULL,
  embedding vector(768) NOT NULL,
  UNIQUE (document_id, chunk_index)  -- two overlapping process requests can't both store a copy
);
CREATE INDEX ON public.document_chunks USING hnsw (embedding vector_cosine_ops);  -- hnsw: ivfflat recall is poor on small tables
CREATE INDEX ON public.document_chunks (company_id);

-- The closest chunks of the company's ready documents. similarity = 1 - cosine distance.
-- ponytail: the company filter runs after the hnsw scan (ef_search 40 candidates); with many companies sharing
-- the index, raise hnsw.ef_search or switch to iterative scans (pgvector 0.8) if a company gets too few matches.
CREATE FUNCTION public.match_document_chunks(query_embedding vector(768), match_company_id uuid, match_count int)
RETURNS TABLE (content text, file_name text, page_number int, similarity float8)
LANGUAGE sql STABLE SET search_path = public, extensions AS $$
  SELECT c.content, d.file_name, c.page_number, 1 - (c.embedding <=> query_embedding) AS similarity
  FROM document_chunks c
  JOIN documents d ON d.id = c.document_id
  WHERE c.company_id = match_company_id AND d.company_id = match_company_id AND d.status = 'ready'
  ORDER BY c.embedding <=> query_embedding
  LIMIT least(greatest(coalesce(match_count, 5), 1), 50);
$$;
REVOKE EXECUTE ON FUNCTION public.match_document_chunks(vector, uuid, int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.match_document_chunks(vector, uuid, int) TO service_role;

-- ---------------------------------------------------------------------------
-- Chats: test flag, "Needed help", event counts
-- ---------------------------------------------------------------------------
ALTER TABLE public.chat_messages ADD COLUMN is_test boolean NOT NULL DEFAULT false;
ALTER TABLE public.chat_messages ADD COLUMN needs_help boolean NOT NULL DEFAULT false;
CREATE INDEX ON public.chat_messages (company_id, is_test, created_at DESC);

CREATE TABLE public.chat_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('order_lookup','product_search')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.chat_events (company_id, kind, created_at);

-- One row per real (non-test) chat, newest first. p_search: ILIKE on any message (% and _ are literal).
-- p_needs_help: null = all, true/false = only chats that did / didn't need help. Page with p_before = last row's last_at.
-- ponytail: keyset on last_at alone; two chats ending in the same microsecond could straddle a page. Add
-- session_id as a tie-breaker if that ever shows up.
CREATE FUNCTION public.conversation_list(
  p_company uuid, p_search text DEFAULT NULL, p_needs_help boolean DEFAULT NULL,
  p_before timestamptz DEFAULT NULL, p_limit int DEFAULT 30
) RETURNS TABLE (
  session_id text, started_at timestamptz, last_at timestamptz, first_message text, page_url text,
  message_count bigint, needs_help boolean
) LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT m.session_id,
    min(m.created_at),
    max(m.created_at),
    left((array_agg(m.content ORDER BY m.created_at, m.id) FILTER (WHERE m.role = 'user'))[1], 140),
    (array_agg(m.page_url ORDER BY m.created_at, m.id) FILTER (WHERE m.role = 'user'))[1],
    count(*),
    bool_or(m.needs_help)
  FROM chat_messages m
  WHERE m.company_id = p_company AND NOT m.is_test
  GROUP BY m.session_id
  HAVING (coalesce(p_search, '') = '' OR bool_or(m.content ILIKE
            '%' || replace(replace(replace(p_search, '\', '\\'), '%', '\%'), '_', '\_') || '%'))
     AND (p_needs_help IS NULL OR bool_or(m.needs_help) = p_needs_help)
     AND (p_before IS NULL OR max(m.created_at) < p_before)
  ORDER BY max(m.created_at) DESC
  LIMIT least(greatest(coalesce(p_limit, 30), 1), 100);
$$;
REVOKE EXECUTE ON FUNCTION public.conversation_list(uuid, text, boolean, timestamptz, int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.conversation_list(uuid, text, boolean, timestamptz, int) TO service_role;

-- Service-only tables: RLS on, no policies, no grants to the app.
ALTER TABLE public.document_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.document_chunks, public.chat_events FROM anon, authenticated;
GRANT ALL ON public.chatbot_settings, public.documents, public.document_chunks, public.chat_events TO service_role;

-- ---------------------------------------------------------------------------
-- Storage: <bucket>/<company_id>/<file>
-- ---------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types) VALUES
  ('documents', 'documents', false, 10485760, NULL),
  -- No SVG: a public bucket would serve its scripts from our storage domain.
  ('logos', 'logos', true, 2097152, ARRAY['image/png', 'image/jpeg', 'image/webp', 'image/gif'])
ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public, file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE POLICY "documents: owner reads own folder" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'documents' AND (storage.foldername(name))[1] = public.my_company_id()::text);
CREATE POLICY "documents: owner uploads to own folder" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'documents' AND (storage.foldername(name))[1] = public.my_company_id()::text);
CREATE POLICY "documents: owner deletes own folder" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'documents' AND (storage.foldername(name))[1] = public.my_company_id()::text);

-- Public reads go through the public URL (bucket public = true). The SELECT policy lets upsert/replace work.
CREATE POLICY "logos: owner reads own folder" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'logos' AND (storage.foldername(name))[1] = public.my_company_id()::text);
CREATE POLICY "logos: owner uploads to own folder" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'logos' AND (storage.foldername(name))[1] = public.my_company_id()::text);
CREATE POLICY "logos: owner replaces in own folder" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'logos' AND (storage.foldername(name))[1] = public.my_company_id()::text)
  WITH CHECK (bucket_id = 'logos' AND (storage.foldername(name))[1] = public.my_company_id()::text);
CREATE POLICY "logos: owner deletes own folder" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'logos' AND (storage.foldername(name))[1] = public.my_company_id()::text);
