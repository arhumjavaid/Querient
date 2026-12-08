-- Newer Supabase projects no longer grant SELECT/INSERT/UPDATE/DELETE on new public tables by default. The earlier
-- migrations relied on that for these tables, so grant explicitly what they had (row-level security still applies).
-- On a project that had the old defaults this changes nothing.

GRANT SELECT, INSERT, UPDATE, DELETE ON public.companies, public.users TO authenticated;
GRANT ALL ON public.companies, public.users TO service_role;

-- 20261207120000 revoked DELETE from authenticated on chatbot_settings and UPDATE on documents: keep those out.
GRANT SELECT, INSERT, UPDATE ON public.chatbot_settings TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.documents TO authenticated;
