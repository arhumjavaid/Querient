-- RLS / grant checks for 20261208120000_tickets.sql. Run by run.sh after dashboard_tabs_rls.sql (reuses its
-- test schema and fixtures: companies A and B, A's Owner and Admin, B's Owner).
\set QUIET on
SET client_min_messages = notice;

INSERT INTO public.tickets (id, company_id, session_id, type, title, summary, customer_email) VALUES
  ('e0000000-0000-0000-0000-0000000000a1', 'a0000000-0000-0000-0000-00000000000a', 's1', 'Order problem', 'A ticket', 'broken', 'x@a.test'),
  ('e0000000-0000-0000-0000-0000000000b1', 'b0000000-0000-0000-0000-00000000000b', 's5', 'Order problem', 'B ticket', 'late', NULL);
SELECT test.ok((SELECT min(ticket_number) FROM public.tickets) >= 1001, 'ticket numbers start at 1001');

-- Company B's owner
SELECT set_config('request.jwt.claim.sub', 'bbbbbbbb-0000-0000-0000-000000000001', false), set_config('request.jwt.claim.role', 'authenticated', false) \gset
SET ROLE authenticated;
SELECT test.ok((SELECT array_agg(title) FROM public.tickets) = ARRAY['B ticket'], 'B sees only its own ticket');
SELECT test.ok(test.rows($$UPDATE public.tickets SET status = 'closed' WHERE company_id = 'a0000000-0000-0000-0000-00000000000a'$$) = 0,
  'B updates 0 of A''s tickets');
SELECT test.ok(test.rows($$UPDATE public.tickets SET status = 'resolved', priority = 'urgent', updated_at = now()$$) = 1,
  'B sets status and priority on its own ticket');
SELECT test.throws($$UPDATE public.tickets SET summary = 'edited'$$, 'owners cannot edit the summary');
SELECT test.throws($$UPDATE public.tickets SET customer_email = 'x@y.z'$$, 'owners cannot edit contact details');
SELECT test.throws($$UPDATE public.tickets SET company_id = 'a0000000-0000-0000-0000-00000000000a'$$, 'owners cannot move a ticket');
SELECT test.throws($$UPDATE public.tickets SET status = 'done'$$, 'status CHECK enforced');
SELECT test.throws($$INSERT INTO public.tickets (company_id, session_id, type, title) VALUES ('b0000000-0000-0000-0000-00000000000b', 's', 't', 't')$$,
  'owners cannot create tickets (the AI does)');
SELECT test.throws($$DELETE FROM public.tickets$$, 'owners cannot delete tickets');
SELECT test.ok(test.rows($$UPDATE public.chatbot_settings SET ticket_types = '[{"label": "Order problem", "mode": "ask", "priority": "high"}]', ticket_confirmation = 'Ticket #{number}'$$) = 1,
  'B saves ticket types and confirmation');
SELECT test.throws($$UPDATE public.chatbot_settings SET ticket_types = '{"label": "x"}'$$, 'ticket_types must be an array');
SELECT test.throws($$UPDATE public.chatbot_settings SET ticket_confirmation = repeat('c', 301)$$, 'ticket_confirmation over 300 rejected');
RESET ROLE;

-- Company A's Admin reads A's tickets.
SELECT set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-000000000002', false), set_config('request.jwt.claim.role', 'authenticated', false) \gset
SET ROLE authenticated;
SELECT test.ok((SELECT array_agg(title) FROM public.tickets) = ARRAY['A ticket'], 'A''s admin sees A''s ticket');
RESET ROLE;

SET ROLE anon;
SELECT test.throws($$SELECT * FROM public.tickets$$, 'anon cannot read tickets');
RESET ROLE;

-- Deleting a company deletes its tickets (Account → Delete account).
DELETE FROM public.companies WHERE id = 'b0000000-0000-0000-0000-00000000000b';
SELECT test.ok((SELECT count(*) FROM public.tickets WHERE company_id = 'b0000000-0000-0000-0000-00000000000b') = 0,
  'deleting a company deletes its tickets');
