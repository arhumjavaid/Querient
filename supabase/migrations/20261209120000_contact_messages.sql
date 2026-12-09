-- Messages from the landing page's contact form. Only the backend (service role) writes or reads them:
-- RLS is on with no policies, so the anon and authenticated roles see nothing.
CREATE TABLE IF NOT EXISTS public.contact_messages (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL,
  email text NOT NULL,
  company text,
  message text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.contact_messages ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.contact_messages TO service_role;
