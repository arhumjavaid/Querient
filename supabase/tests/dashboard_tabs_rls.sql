-- RLS / grant checks for 20261207120000_dashboard_tabs.sql. Run by run.sh after the stub and all migrations.
-- Each check raises on failure (psql ON_ERROR_STOP), so reaching the end means everything passed.
\set QUIET on
SET client_min_messages = notice;

CREATE SCHEMA test;
GRANT USAGE ON SCHEMA test TO anon, authenticated, service_role;

CREATE FUNCTION test.ok(cond boolean, msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF cond IS NOT TRUE THEN RAISE EXCEPTION 'FAIL: %', msg; END IF;
  RAISE NOTICE 'ok - %', msg;
END $$;

-- Runs sql as the current role; passes only if it errors.
CREATE FUNCTION test.throws(sql text, msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE sql;
  EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'ok - % (%)', msg, SQLERRM;
    RETURN;
  END;
  RAISE EXCEPTION 'FAIL: % (no error)', msg;
END $$;

-- Runs sql as the current role; returns how many rows it touched.
CREATE FUNCTION test.rows(sql text) RETURNS int LANGUAGE plpgsql AS $$
DECLARE n int;
BEGIN
  EXECUTE sql;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;

-- One-hot 768-dim vector.
CREATE FUNCTION test.vec(i int) RETURNS vector LANGUAGE sql IMMUTABLE AS $$
  SELECT array_agg(CASE WHEN g = i THEN 1 ELSE 0 END ORDER BY g)::real[]::vector FROM generate_series(1, 768) g
$$;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA test TO anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Fixtures (as postgres): companies A and B, an Admin in A, a signed-up user with no company.
-- ---------------------------------------------------------------------------
INSERT INTO auth.users (id, email) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000001', 'a@a.test'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'admin@a.test'),
  ('bbbbbbbb-0000-0000-0000-000000000001', 'b@b.test'),
  ('cccccccc-0000-0000-0000-000000000001', 'c@c.test');
INSERT INTO public.companies (id, name, email, admin_user_id) VALUES
  ('a0000000-0000-0000-0000-00000000000a', 'A', 'a@a.test', 'aaaaaaaa-0000-0000-0000-000000000001'),
  ('b0000000-0000-0000-0000-00000000000b', 'B', 'b@b.test', 'bbbbbbbb-0000-0000-0000-000000000001');
INSERT INTO public.users (auth_user_id, company_id, role) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-00000000000a', 'Owner'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-00000000000a', 'Admin'),
  ('bbbbbbbb-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-00000000000b', 'Owner');

INSERT INTO public.chatbot_settings (company_id, header_title) VALUES ('a0000000-0000-0000-0000-00000000000a', 'A bot');
INSERT INTO public.documents (id, company_id, storage_path, file_name, file_type, size_bytes, status) VALUES
  ('d0000000-0000-0000-0000-0000000000a1', 'a0000000-0000-0000-0000-00000000000a', 'a/1.pdf', 'a-ready.pdf', 'pdf', 10, 'ready'),
  ('d0000000-0000-0000-0000-0000000000a2', 'a0000000-0000-0000-0000-00000000000a', 'a/2.pdf', 'a-pending.pdf', 'pdf', 10, 'pending'),
  ('d0000000-0000-0000-0000-0000000000b1', 'b0000000-0000-0000-0000-00000000000b', 'b/1.pdf', 'b-ready.pdf', 'pdf', 10, 'ready');
INSERT INTO public.document_chunks (document_id, company_id, chunk_index, page_number, content, embedding) VALUES
  ('d0000000-0000-0000-0000-0000000000a1', 'a0000000-0000-0000-0000-00000000000a', 0, 1, 'A ready exact', test.vec(1)),
  ('d0000000-0000-0000-0000-0000000000a1', 'a0000000-0000-0000-0000-00000000000a', 1, 2, 'A ready other', test.vec(2)),
  ('d0000000-0000-0000-0000-0000000000a2', 'a0000000-0000-0000-0000-00000000000a', 0, 1, 'A pending exact', test.vec(1)),
  ('d0000000-0000-0000-0000-0000000000b1', 'b0000000-0000-0000-0000-00000000000b', 0, 1, 'B ready exact', test.vec(1));
INSERT INTO storage.objects (bucket_id, name) VALUES
  ('documents', 'a0000000-0000-0000-0000-00000000000a/1.pdf'),
  ('logos', 'a0000000-0000-0000-0000-00000000000a/logo.png'),
  ('documents', 'b0000000-0000-0000-0000-00000000000b/1.pdf');

-- Chats for conversation_list (company A unless noted).
INSERT INTO public.chat_messages (company_id, session_id, role, content, page_url, is_test, needs_help, created_at) VALUES
  ('a0000000-0000-0000-0000-00000000000a', 's1', 'user', 'Is 100% of order_x shipped?', 'https://s.test/p1', false, false, '2026-12-01 10:00Z'),
  ('a0000000-0000-0000-0000-00000000000a', 's1', 'assistant', 'Yes.', NULL, false, false, '2026-12-01 10:01Z'),
  ('a0000000-0000-0000-0000-00000000000a', 's2', 'user', repeat('x', 200), 'https://s.test/p2', false, false, '2026-12-02 10:00Z'),
  ('a0000000-0000-0000-0000-00000000000a', 's2', 'assistant', 'Sorry, I''m not sure.', NULL, false, true, '2026-12-02 10:01Z'),
  ('a0000000-0000-0000-0000-00000000000a', 's2', 'user', 'second', 'https://s.test/other', false, false, '2026-12-02 10:02Z'),
  ('a0000000-0000-0000-0000-00000000000a', 's3', 'user', 'test 100% order_x', 'https://s.test/t', true, false, '2026-12-05 10:00Z'),
  ('a0000000-0000-0000-0000-00000000000a', 's4', 'user', 'I want 100 percent of orderXx', 'https://s.test/p4', false, false, '2026-12-03 10:00Z'),
  ('b0000000-0000-0000-0000-00000000000b', 's5', 'user', 'B 100% order_x', 'https://s.test/b', false, false, '2026-12-04 10:00Z');

-- ---------------------------------------------------------------------------
-- Company B's owner against company A's rows
-- ---------------------------------------------------------------------------
SELECT set_config('request.jwt.claim.sub', 'bbbbbbbb-0000-0000-0000-000000000001', false),
       set_config('request.jwt.claim.role', 'authenticated', false) \gset
SET ROLE authenticated;

SELECT test.ok((SELECT count(*) FROM public.chatbot_settings) = 0, 'B sees no settings (A has a row)');
SELECT test.throws($$INSERT INTO public.chatbot_settings (company_id) VALUES ('a0000000-0000-0000-0000-00000000000a')$$,
  'B cannot insert settings for A');
SELECT test.ok(test.rows($$UPDATE public.chatbot_settings SET header_title = 'hacked'$$) = 0, 'B updates 0 settings rows');
SELECT test.throws($$DELETE FROM public.chatbot_settings$$, 'authenticated cannot delete settings');
SELECT test.ok(test.rows($$INSERT INTO public.chatbot_settings (company_id, header_color) VALUES ('b0000000-0000-0000-0000-00000000000b', '#112233')$$) = 1,
  'B can insert own settings');
SELECT test.throws($$UPDATE public.chatbot_settings SET company_id = 'a0000000-0000-0000-0000-00000000000a'$$,
  'B cannot move own settings to A');
SELECT test.throws($$UPDATE public.chatbot_settings SET header_color = 'red'$$, 'header_color CHECK enforced');
SELECT test.throws($$UPDATE public.chatbot_settings SET quick_replies = ARRAY[repeat('q', 41)]$$, 'quick reply over 40 characters rejected');
SELECT test.throws($$UPDATE public.chatbot_settings SET quick_replies = ARRAY['ok', NULL]$$, 'NULL quick reply rejected');
SELECT test.ok(test.rows($$UPDATE public.chatbot_settings SET quick_replies = ARRAY[repeat('q', 40), 'Track my order']$$) = 1,
  'quick replies up to 40 characters accepted');
SELECT test.throws($$UPDATE public.chatbot_settings SET header_title = repeat('t', 81)$$, 'header_title over 80 rejected');
SELECT test.throws($$UPDATE public.chatbot_settings SET fallback_phone = repeat('1', 41)$$, 'fallback_phone over 40 rejected');
SELECT test.throws($$UPDATE public.chatbot_settings SET fallback_email = repeat('e', 201)$$, 'fallback_email over 200 rejected');
SELECT test.throws($$UPDATE public.chatbot_settings SET fallback_hours = repeat('h', 201)$$, 'fallback_hours over 200 rejected');

SELECT test.ok((SELECT count(*) FROM public.documents WHERE company_id <> 'b0000000-0000-0000-0000-00000000000b') = 0,
  'B sees none of A''s documents');
SELECT test.throws($$INSERT INTO public.documents (company_id, storage_path, file_name, file_type, size_bytes)
  VALUES ('a0000000-0000-0000-0000-00000000000a', 'x', 'x.pdf', 'pdf', 1)$$, 'B cannot insert documents for A');
SELECT test.ok(test.rows($$DELETE FROM public.documents WHERE company_id = 'a0000000-0000-0000-0000-00000000000a'$$) = 0,
  'B deletes 0 of A''s documents');
SELECT test.throws($$INSERT INTO public.documents (company_id, storage_path, file_name, file_type, size_bytes, status)
  VALUES ('b0000000-0000-0000-0000-00000000000b', 'x', 'x.pdf', 'pdf', 1, 'ready')$$, 'insert with status ready rejected');
SELECT test.ok(test.rows($$INSERT INTO public.documents (company_id, storage_path, file_name, file_type, size_bytes)
  VALUES ('b0000000-0000-0000-0000-00000000000b', 'b0000000-0000-0000-0000-00000000000b/x.pdf', 'x.pdf', 'pdf', 1)$$) = 1,
  'B can insert own pending document');
SELECT test.throws($$INSERT INTO public.documents (company_id, storage_path, file_name, file_type, size_bytes)
  VALUES ('b0000000-0000-0000-0000-00000000000b', 'a0000000-0000-0000-0000-00000000000a/1.pdf', 'x.pdf', 'pdf', 1)$$,
  'B cannot insert a document row pointing into A''s folder');
SELECT test.throws($$INSERT INTO public.documents (company_id, storage_path, file_name, file_type, size_bytes)
  VALUES ('b0000000-0000-0000-0000-00000000000b', 'b0000000-0000-0000-0000-00000000000b/y.pdf', 'y.pdf', 'pdf', -1)$$,
  'negative size_bytes rejected');
SELECT test.ok((SELECT updated_at IS NOT NULL FROM public.documents WHERE storage_path = 'b0000000-0000-0000-0000-00000000000b/x.pdf'),
  'documents.updated_at defaults to now()');
SELECT test.throws($$UPDATE public.documents SET status = 'ready'$$, 'authenticated cannot update documents');

SELECT test.ok((SELECT count(*) FROM storage.objects WHERE name LIKE 'a0000000%') = 0, 'B sees none of A''s storage objects');
SELECT test.throws($$INSERT INTO storage.objects (bucket_id, name) VALUES ('documents', 'a0000000-0000-0000-0000-00000000000a/evil.pdf')$$,
  'B cannot upload into A''s documents folder');
SELECT test.throws($$INSERT INTO storage.objects (bucket_id, name) VALUES ('logos', 'a0000000-0000-0000-0000-00000000000a/evil.png')$$,
  'B cannot upload into A''s logos folder');
SELECT test.throws($$INSERT INTO storage.objects (bucket_id, name) VALUES ('documents', 'evil.pdf')$$,
  'B cannot upload to the bucket root');
SELECT test.ok(test.rows($$DELETE FROM storage.objects WHERE name LIKE 'a0000000%'$$) = 0, 'B deletes 0 of A''s storage objects');
SELECT test.ok(test.rows($$UPDATE storage.objects SET name = 'b0000000-0000-0000-0000-00000000000b/x.png' WHERE bucket_id = 'logos'$$) = 0,
  'B updates 0 of A''s logos');
SELECT test.ok(test.rows($$INSERT INTO storage.objects (bucket_id, name) VALUES ('documents', 'b0000000-0000-0000-0000-00000000000b/2.pdf')$$) = 1,
  'B can upload into own documents folder');
SELECT test.ok(test.rows($$INSERT INTO storage.objects (bucket_id, name) VALUES ('logos', 'b0000000-0000-0000-0000-00000000000b/logo.png')$$) = 1,
  'B can upload into own logos folder');
SELECT test.throws($$UPDATE storage.objects SET name = 'a0000000-0000-0000-0000-00000000000a/logo2.png' WHERE name = 'b0000000-0000-0000-0000-00000000000b/logo.png'$$,
  'B cannot move own logo into A''s folder');
SELECT test.ok(test.rows($$DELETE FROM storage.objects WHERE name = 'b0000000-0000-0000-0000-00000000000b/2.pdf'$$) = 1,
  'B can delete own document object');

-- Service-only tables and RPCs
SELECT test.throws($$SELECT * FROM public.document_chunks$$, 'authenticated cannot read document_chunks');
SELECT test.throws($$INSERT INTO public.document_chunks (document_id, company_id, chunk_index, content, embedding)
  VALUES ('d0000000-0000-0000-0000-0000000000b1', 'b0000000-0000-0000-0000-00000000000b', 9, 'x', test.vec(3))$$,
  'authenticated cannot write document_chunks');
SELECT test.throws($$SELECT * FROM public.chat_events$$, 'authenticated cannot read chat_events');
SELECT test.throws($$INSERT INTO public.chat_events (company_id, kind) VALUES ('b0000000-0000-0000-0000-00000000000b', 'order_lookup')$$,
  'authenticated cannot write chat_events');
SELECT test.throws($$SELECT * FROM public.match_document_chunks(test.vec(1), 'b0000000-0000-0000-0000-00000000000b', 5)$$,
  'authenticated cannot execute match_document_chunks');
SELECT test.throws($$SELECT * FROM public.conversation_list('b0000000-0000-0000-0000-00000000000b', NULL, NULL, NULL, 30)$$,
  'authenticated cannot execute conversation_list');
SELECT test.throws($$SELECT * FROM public.chat_messages$$, 'authenticated still cannot read chat_messages');
RESET ROLE;

-- Nothing of A's changed.
SELECT test.ok((SELECT header_title FROM public.chatbot_settings WHERE company_id = 'a0000000-0000-0000-0000-00000000000a') = 'A bot',
  'A''s settings untouched');
SELECT test.ok((SELECT count(*) FROM public.documents WHERE company_id = 'a0000000-0000-0000-0000-00000000000a') = 2, 'A''s documents untouched');
SELECT test.ok((SELECT count(*) FROM storage.objects WHERE name LIKE 'a0000000%') = 2, 'A''s storage objects untouched');

-- ---------------------------------------------------------------------------
-- A's Admin: same rights as the owner
-- ---------------------------------------------------------------------------
SELECT set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-000000000002', false) \gset
SET ROLE authenticated;
SELECT test.ok((SELECT header_title FROM public.chatbot_settings) = 'A bot', 'A''s Admin reads A''s settings only');
SELECT test.ok(test.rows($$UPDATE public.chatbot_settings SET welcome_message = 'Hi'$$) = 1, 'A''s Admin updates A''s settings');
SELECT test.ok((SELECT count(*) FROM public.documents) = 2, 'A''s Admin sees A''s 2 documents');
SELECT test.ok((SELECT count(*) FROM storage.objects) = 2, 'A''s Admin sees A''s 2 objects');
SELECT test.throws($$UPDATE public.users SET role = 'Owner' WHERE auth_user_id = auth.uid()$$, 'Admin cannot promote self (init trigger)');
RESET ROLE;

-- ---------------------------------------------------------------------------
-- Signed up but no company yet (my_company_id() is NULL), and anon
-- ---------------------------------------------------------------------------
SELECT set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-000000000001', false) \gset
SET ROLE authenticated;
SELECT test.ok((SELECT count(*) FROM public.chatbot_settings) = 0
  AND (SELECT count(*) FROM public.documents) = 0
  AND (SELECT count(*) FROM storage.objects) = 0, 'user without a company sees nothing');
SELECT test.throws($$INSERT INTO public.chatbot_settings (company_id) VALUES ('a0000000-0000-0000-0000-00000000000a')$$,
  'user without a company cannot insert settings');
SELECT test.throws($$INSERT INTO public.documents (company_id, storage_path, file_name, file_type, size_bytes)
  VALUES ('a0000000-0000-0000-0000-00000000000a', 'x', 'x.pdf', 'pdf', 1)$$, 'user without a company cannot insert documents');
SELECT test.throws($$INSERT INTO storage.objects (bucket_id, name) VALUES ('logos', 'a0000000-0000-0000-0000-00000000000a/x.png')$$,
  'user without a company cannot upload');
RESET ROLE;

SELECT set_config('request.jwt.claim.sub', '', false), set_config('request.jwt.claim.role', 'anon', false) \gset
SET ROLE anon;
SELECT test.throws($$SELECT * FROM public.chatbot_settings$$, 'anon cannot read chatbot_settings');
SELECT test.throws($$SELECT * FROM public.documents$$, 'anon cannot read documents');
SELECT test.throws($$SELECT * FROM public.match_document_chunks(test.vec(1), 'a0000000-0000-0000-0000-00000000000a', 5)$$,
  'anon cannot execute match_document_chunks');
SELECT test.throws($$SELECT * FROM public.conversation_list('a0000000-0000-0000-0000-00000000000a')$$,
  'anon cannot execute conversation_list');
SELECT test.ok((SELECT count(*) FROM storage.objects) = 0, 'anon sees no storage objects');
RESET ROLE;

-- ---------------------------------------------------------------------------
-- Backend (service_role)
-- ---------------------------------------------------------------------------
SELECT set_config('request.jwt.claim.role', 'service_role', false) \gset
SET ROLE service_role;

SELECT test.ok((SELECT array_agg(content ORDER BY similarity DESC)
                FROM public.match_document_chunks(test.vec(1), 'a0000000-0000-0000-0000-00000000000a', 5))
               = ARRAY['A ready exact', 'A ready other'], 'match_document_chunks: only A''s ready docs, best first');
SELECT test.ok((SELECT similarity FROM public.match_document_chunks(test.vec(1), 'a0000000-0000-0000-0000-00000000000a', 1)) = 1
  AND (SELECT file_name FROM public.match_document_chunks(test.vec(1), 'a0000000-0000-0000-0000-00000000000a', 1)) = 'a-ready.pdf'
  AND (SELECT page_number FROM public.match_document_chunks(test.vec(1), 'a0000000-0000-0000-0000-00000000000a', 1)) = 1,
  'match_document_chunks: similarity 1, file_name and page_number of the exact match');
SELECT test.ok((SELECT count(*) FROM public.match_document_chunks(test.vec(1), 'b0000000-0000-0000-0000-00000000000b', 5)) = 1,
  'match_document_chunks: B gets only its own chunk');
-- POST /documents/{id}/process: status updates, then chunks whose embedding arrives as JSON-array text
-- (json.dumps through PostgREST), then search with a text query vector, as search_store_documents sends it.
SELECT test.ok(test.rows($$UPDATE public.documents SET status = 'processing', error_message = NULL WHERE id = 'd0000000-0000-0000-0000-0000000000a2'$$) = 1,
  'service_role sets a document to processing');
SELECT test.ok(test.rows(format($$INSERT INTO public.document_chunks (document_id, company_id, chunk_index, page_number, content, embedding)
  VALUES ('d0000000-0000-0000-0000-0000000000a2', 'a0000000-0000-0000-0000-00000000000a', 1, NULL, 'A processed', %L)$$,
  replace(test.vec(3)::text, ',', ', '))) = 1, 'service_role inserts a chunk with a JSON-text embedding');
SELECT test.ok((SELECT count(*) FROM public.match_document_chunks(test.vec(3)::text::vector, 'a0000000-0000-0000-0000-00000000000a', 5)
                WHERE content = 'A processed') = 0, 'a processing document is not searchable yet');
SELECT test.throws(format($$INSERT INTO public.document_chunks (document_id, company_id, chunk_index, page_number, content, embedding)
  VALUES ('d0000000-0000-0000-0000-0000000000a2', 'a0000000-0000-0000-0000-00000000000a', 1, NULL, 'duplicate', %L)$$, test.vec(4)),
  'a second chunk with the same (document_id, chunk_index) is rejected');
SELECT test.ok(test.rows($$UPDATE public.documents SET status = 'processing', updated_at = now()
  WHERE id = 'd0000000-0000-0000-0000-0000000000a2' AND status = 'pending'$$) = 0, 'claiming a document someone else claimed updates 0 rows');
SELECT test.ok(test.rows($$UPDATE public.documents SET status = 'ready' WHERE id = 'd0000000-0000-0000-0000-0000000000a2'$$) = 1,
  'service_role sets a document to ready');
SELECT test.ok((SELECT content FROM public.match_document_chunks(replace(test.vec(3)::text, ',', ', ')::vector, 'a0000000-0000-0000-0000-00000000000a', 1))
  = 'A processed', 'ready: found by a text query vector');
SELECT test.ok(test.rows($$UPDATE public.documents SET status = 'pending' WHERE id = 'd0000000-0000-0000-0000-0000000000a2'$$) = 1,
  'reset the pending document for the checks below');
SELECT test.ok(test.rows($$INSERT INTO public.chat_events (company_id, kind) VALUES ('a0000000-0000-0000-0000-00000000000a', 'order_lookup')$$) = 1,
  'service_role writes chat_events');

SELECT test.ok((SELECT array_agg(session_id) FROM public.conversation_list('a0000000-0000-0000-0000-00000000000a'))
  = ARRAY['s4', 's2', 's1'], 'conversation_list: A''s non-test chats, newest first');
SELECT test.ok((SELECT row(started_at, last_at, length(first_message), page_url, message_count, needs_help)
                FROM public.conversation_list('a0000000-0000-0000-0000-00000000000a') WHERE session_id = 's2')
  = row('2026-12-02 10:00Z'::timestamptz, '2026-12-02 10:02Z'::timestamptz, 140, 'https://s.test/p2'::text, 3::bigint, true),
  'conversation_list: s2 columns (140-char first message, first page, count 3, needs_help)');
SELECT test.ok((SELECT row(first_message, page_url, message_count, needs_help)
                FROM public.conversation_list('a0000000-0000-0000-0000-00000000000a') WHERE session_id = 's1')
  = row('Is 100% of order_x shipped?'::text, 'https://s.test/p1'::text, 2::bigint, false), 'conversation_list: s1 columns');
SELECT test.ok((SELECT array_agg(session_id) FROM public.conversation_list('a0000000-0000-0000-0000-00000000000a', '%')) = ARRAY['s1'],
  'conversation_list: % is literal');
SELECT test.ok((SELECT array_agg(session_id) FROM public.conversation_list('a0000000-0000-0000-0000-00000000000a', 'r_x')) = ARRAY['s1'],
  'conversation_list: _ is literal');
SELECT test.ok((SELECT array_agg(session_id) FROM public.conversation_list('a0000000-0000-0000-0000-00000000000a', 'SORRY')) = ARRAY['s2'],
  'conversation_list: search is case-insensitive and covers AI replies');
SELECT test.ok((SELECT count(*) FROM public.conversation_list('a0000000-0000-0000-0000-00000000000a', 'test 100')) = 0,
  'conversation_list: search never returns test chats');
SELECT test.ok((SELECT array_agg(session_id) FROM public.conversation_list('a0000000-0000-0000-0000-00000000000a', '', true)) = ARRAY['s2'],
  'conversation_list: needs_help filter');
SELECT test.ok((SELECT array_agg(session_id) FROM public.conversation_list('a0000000-0000-0000-0000-00000000000a', NULL, false)) = ARRAY['s4', 's1'],
  'conversation_list: needs_help = false filter');
SELECT test.ok((SELECT array_agg(session_id) FROM public.conversation_list('a0000000-0000-0000-0000-00000000000a', NULL, NULL, NULL, 2)) = ARRAY['s4', 's2'],
  'conversation_list: page 1 (limit 2)');
SELECT test.ok((SELECT array_agg(session_id) FROM public.conversation_list('a0000000-0000-0000-0000-00000000000a', NULL, NULL,
                  (SELECT min(last_at) FROM public.conversation_list('a0000000-0000-0000-0000-00000000000a', NULL, NULL, NULL, 2)), 2))
  = ARRAY['s1'], 'conversation_list: page 2 via p_before = last row''s last_at');
SELECT test.ok((SELECT array_agg(session_id) FROM public.conversation_list('b0000000-0000-0000-0000-00000000000b')) = ARRAY['s5'],
  'conversation_list: B sees only its own chat');
RESET ROLE;

-- Buckets
SELECT test.ok((SELECT public FROM storage.buckets WHERE id = 'documents') = false, 'documents bucket is private');
SELECT test.ok((SELECT public AND file_size_limit = 2097152 AND allowed_mime_types <@ ARRAY['image/png','image/jpeg','image/webp','image/gif']
                FROM storage.buckets WHERE id = 'logos'), 'logos bucket: public, 2MB, images only');

-- Deleting a document cascades its chunks.
DELETE FROM public.documents WHERE id = 'd0000000-0000-0000-0000-0000000000a1';
SELECT test.ok((SELECT count(*) FROM public.document_chunks WHERE document_id = 'd0000000-0000-0000-0000-0000000000a1') = 0,
  'deleting a document deletes its chunks');
