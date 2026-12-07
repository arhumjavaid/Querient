# Plan: dashboard tabs (Home, Conversations, Chatbot, Account)

Written 2026-12-06 and approved by the product owner. Read `README.md` first (and `CLAUDE.md` if present): they
describe the product, the stack, the Shopify connection flow, setup and how to run everything. This plan adds four tabs to the dashboard. Today it has only
sign in/up, onboarding and Home.

**Product rule:** owners set it up once and check on it now and then. Nothing here may turn the product into
customer-service software. That means no replying to shoppers, no assigning, no team inbox. (Tickets were added on 2026-12-08: the AI opens them, the owner follows up by email or phone.) When in
doubt, leave it out.

**Code rule (ponytail):** take the shortest working change. Reuse what already exists here before writing anything
new. Don't add a new dependency for something a few lines can do. Non-trivial logic leaves one small runnable
check: extend `backend/test_main.py` / `backend/test_shopify.py`, with no frameworks.

---

## Decisions already made (don't reopen)

| Topic | Decision |
|---|---|
| Tabs | 4 tabs: **Home, Conversations, Chatbot, Account** |
| Chatbot tab | One tab holding the widget's look, the knowledge (documents + store policies) and the chatbot flow, with a live preview |
| Kept from chat_platform's widget screen | Brand colour, header title, welcome message, logo, "When the AI is unavailable" (phone, email, hours), live preview in test mode |
| **Dropped** | "Privacy on shared computers" (idle timers, End chat button): shoppers use their own devices |
| **Added 2026-12-08** (was dropped) | Tickets, ported from chat_platform: ticket types (ask/auto/off, priority) and confirmation in Chatbot → Chatbot flow; a Tickets tab where the owner sets the status. No assigning: tickets go to the owner. |
| **Dropped** | Collecting name/phone before helping: it puts shoppers off. Order lookup already asks for the order number and email when needed. |
| **Dropped** | Industry templates (Fuel, Healthcare, Industrial…): there's one Shopify default |
| Chatbot flow | A Shopify-style default: greeting, quick-reply buttons, steps, rules. All editable. |
| Knowledge | **Both**: store policies pulled from Shopify automatically, plus documents the owner uploads |
| Embeddings | Gemini embeddings on the **same `GEMINI_API_KEY`**. No Google Cloud / Vertex service account. |
| Not in scope | Team members, billing, analytics charts, multiple stores per account, replying to shoppers, weekly email digest |

---

## Phase 0: navigation shell

**Goal:** a top bar that every signed-in screen shares, with tabs Home · Conversations · Chatbot · Account, plus
the company name and Sign out on the right. The top bar now inside `app/home.jsx` moves into it.

- Add `components/AppShell.jsx`. It holds the top bar (logo + `BRAND`, tab links, company name, Sign out) and does
  the session/company check currently in `home.jsx`: no session → `/auth/login`, no company → `/onboarding`. It
  renders `children` and passes the loaded `me` / company to them (a render prop or a tiny context, whichever is
  shorter).
- Routes: `/home` (exists), `/conversations`, `/conversations/[session]`, `/chatbot`, `/account`, all as plain
  files in `app/`. Don't add a `(tabs)` group unless Expo Router forces one: a top bar with links is enough.
- Narrow screens (<768px): the tab links scroll horizontally. No hamburger menu.
- **`vercel.json`**: add rewrites for `/conversations`, `/conversations/:path*`, `/chatbot` and `/account` →
  `/index.html`. Without them, reloading those pages on Vercel gives a 404.
- `app/index.jsx` `nextScreen()` still lands on `/home`.

**Done when** all four tabs open, the active tab is highlighted, Sign out works from every tab, and a hard reload
on each route works in `npm run dev` and in the Docker build.

---

## Phase 1: database migration

Add a **new** file `supabase/migrations/20261207120000_dashboard_tabs.sql`. Don't edit the init migration: it may
already be applied to the hosted project. Follow the patterns already in the init file: `my_company_id()`, RLS on
everything, and service-only tables with RLS on and no policies.

```sql
CREATE EXTENSION IF NOT EXISTS vector;

-- One row per company. Owners edit it from the dashboard (RLS). The backend reads it.
CREATE TABLE public.chatbot_settings (
  company_id uuid PRIMARY KEY REFERENCES public.companies(id) ON DELETE CASCADE,
  header_title text,                -- null = company name
  header_color text CHECK (header_color ~ '^#[0-9A-Fa-f]{6}$'),
  logo text CHECK (logo IS NULL OR logo LIKE 'https://%'),
  welcome_message text CHECK (char_length(welcome_message) <= 500),
  quick_replies text[] NOT NULL DEFAULT '{}' CHECK (cardinality(quick_replies) <= 6),
  steps text CHECK (char_length(steps) <= 2000),
  rules text CHECK (char_length(rules) <= 2000),
  fallback_phone text, fallback_email text, fallback_hours text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
-- RLS: owner/admin of the company may SELECT, INSERT and UPDATE where company_id = my_company_id().

-- Uploaded documents. Owners list, add and delete them (RLS). The backend fills in status and chunks.
CREATE TABLE public.documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  storage_path text NOT NULL,
  file_name text NOT NULL,
  file_type text NOT NULL CHECK (file_type IN ('pdf','txt','json')),
  size_bytes int NOT NULL CHECK (size_bytes <= 10485760),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','processing','ready','failed')),
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- RLS: SELECT/INSERT/DELETE where company_id = my_company_id(); INSERT must have status = 'pending'.
-- No UPDATE policy: only the backend changes status.

CREATE TABLE public.document_chunks (              -- service-only (RLS on, no policies)
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  document_id uuid NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  chunk_index int NOT NULL,
  page_number int,
  content text NOT NULL,
  embedding vector(768) NOT NULL
);
CREATE INDEX ON public.document_chunks USING hnsw (embedding vector_cosine_ops);  -- hnsw, not ivfflat: ivfflat recall is poor on small tables
CREATE INDEX ON public.document_chunks (company_id);

-- match_document_chunks(query_embedding vector(768), match_company_id uuid, match_count int)
--   returns content, file_name, page_number, similarity. Only ready documents count.
--   GRANT EXECUTE to service_role only (same pattern as order_lookup_try).

-- Test chats from the live preview, and the flag behind "Needed help".
ALTER TABLE public.chat_messages ADD COLUMN is_test boolean NOT NULL DEFAULT false;
ALTER TABLE public.chat_messages ADD COLUMN needs_help boolean NOT NULL DEFAULT false;
CREATE INDEX ON public.chat_messages (company_id, is_test, created_at DESC);

-- Counts for the Home stats.
CREATE TABLE public.chat_events (                   -- service-only
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('order_lookup','product_search')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- conversation_list(p_company uuid, p_search text, p_needs_help bool, p_before timestamptz, p_limit int)
--   One row per session (is_test = false): session_id, started_at, last_at, first user message (cut to 140
--   characters), page_url of the first message, message count, bool_or(needs_help). Newest first. p_search
--   matches content with ILIKE (escape % and _). Keyset paging on last_at. GRANT EXECUTE to service_role only.
```

**Storage buckets** (create them in the same migration via `storage.buckets` inserts, plus `storage.objects`
policies):
- `documents`: **private**. Owners may insert, select and delete objects whose first path folder =
  `my_company_id()::text`. The backend downloads with the service role.
- `logos`: **public read**. Owners may insert, update and delete under their own `company_id/` folder. Files must
  be images and at most 2MB.

**Done when** the migration applies cleanly on top of the init migration in a throwaway local Postgres 16 (Docker)
with Supabase stubbed: an `auth` schema with `auth.users` and `auth.uid()` reading a session setting, the roles
`anon`/`authenticated`/`service_role`, and a minimal `storage` schema (`buckets`, `objects`, `storage.foldername()`). Also: a second company can't see, insert or delete another
company's settings, documents or storage objects, and `authenticated` can't touch the service-only tables or RPCs.

---

## Phase 2: Chatbot tab, part 1 (look and flow, with live preview)

Screen `app/chatbot.jsx`. Two columns ≥1100px wide, one column below that. The **left** column has a segmented
control with three sections: **Appearance · Knowledge · Chatbot flow**. The **right** column is the live preview,
always visible (sticky on desktop). One **Save changes** button in the page header saves Appearance and Chatbot
flow. Knowledge saves per action (upload/delete).

### Appearance (match the screenshot the owner gave of chat_platform's screen)
- **Brand colour:** 6 swatches plus a hex input. Header text turns black or white automatically (the widget
  already does this).
- **Header title:** defaults to the company name.
- **Welcome message:** this is also the flow's greeting (one field, stored once).
- **Logo:** upload to the `logos` bucket and save the public https URL. Also fix onboarding: today
  `CompanyProfileForm.jsx` saves `logo.uri`, which is a local file path, so the widget ignores it. It should upload
  to `logos` the same way.
- **When the AI is unavailable:** phone, email, hours. Help text: "Shown to shoppers if the AI can't reply. Leave
  blank to show your company email only."

### Chatbot flow (Shopify default; every field editable, with a "Reset to default" link)
When a company has no `chatbot_settings` row, the backend and the dashboard both use these defaults. Keep them in
one place in the backend (`DEFAULT_SETTINGS`) and serve them via the settings endpoint, so they aren't defined twice:
- Greeting: `Hi 👋 Welcome to {store}! Looking for something, or need help with an order?`
- Quick replies: `Track my order` · `Find a product` · `Shipping & returns`. Up to 6, max 40 characters each.
- Steps:
  1. Find out what the shopper needs.
  2. For an order, ask for the order number and the email or phone used for it, then look it up.
  3. For products, suggest up to 3 matching items with links.
  4. For shipping, returns or other policies, answer from the store policies.
- Rules: `Never promise delivery dates. Never offer discounts or codes you weren't given. Keep replies short.`

### Backend
- `GET /chatbot/settings` (JWT via `company_for_token`): returns the saved settings merged over
  `DEFAULT_SETTINGS`, plus `defaults` (for "Reset to default").
- The dashboard saves with a direct upsert through RLS. The table CHECKs enforce the limits. Also validate in the
  form so errors are friendly.
- `GET /widget/config/{company_id}` returns `name` (header_title or company name), `logo`, `starter_message`
  (greeting with `{store}` filled in), `header_color`, `quick_replies`, and `fallback` {phone, email, hours}.
  **Never** return steps or rules: they're private prompt text.
- `base_instructions()` appends the owner's steps and rules under clear headings. Owner rules come after the safety
  rules and never override them: no customer data without verification, no made-up ticket numbers or links.
- `unavailable_message()` and `shopify_instructions(contact)` use fallback phone/email/hours when set, and the
  company email otherwise.

### Widget (`widget/chat_widgets.js`)
- Read `quick_replies` from config and `fallback.phone` / `fallback.hours` (it reads only `email` today).
- Show quick replies as chips under the welcome message, only until the shopper sends their first message. Tapping
  one sends its text. Include them in `chatWidget.update()` so the preview restyles live.

### Live preview (copy the pattern from chat_platform's widget screen)
- The real widget runs in an **iframe** (`srcDoc`), isolated from the dashboard's styles. Set
  `window.SHOPIFY_CHAT_API_BASE = SERVICE_URL` first so a dev build previews the local backend. Then call
  `chatWidget.load({ id: companyId, sessionId: "preview_<random>", preview: true })`.
- Edits call `iframe.contentWindow.chatWidget.update(config)` so the test chat isn't wiped. **Clear chat** makes a
  new preview session id.
- Show a "Test mode" pill and the line: "Test chats are saved separately and never appear in Conversations or your
  stats."
- Backend: `ChatRequest` gains `preview: bool = False`. Preview turns are saved with `is_test = true`, so history
  works across turns, and record **no** `chat_events`. Opportunistically delete `is_test` rows older than 24h, as
  `purge_shopify_pending` does. A shopper faking `preview` only hides their own chat from the owner, which is
  harmless.

**Done when** saving updates the preview and a real store embed (after reload), a preview chat answers with the
real AI and doesn't appear in Conversations, quick replies show and send, and the widget config never contains
steps or rules (add an assert in `test_main.py`).

---

## Phase 3: Chatbot tab, part 2 (Knowledge)

The Knowledge section shows two cards: **Store policies (from Shopify)** on top, **Your documents** below.

### 3a. Store policies (live from Shopify, no copy stored)
Policies are small and change rarely, so the simplest correct approach is to **read them live** through a tool.
There's no sync job and no stale copy.
- Add `read_legal_policies` to `SCOPES` in `backend/shopify.py` **and** to `shopify/shopify.app.toml`. Keep them in
  sync, as the comment there says.
- `shopify.py`: `POLICIES_QUERY` = `{ shop { shopPolicies { type title body url updatedAt } } }`, plus
  `format_policies(nodes, wanted)` that turns the HTML body into plain text (stdlib `html.parser`), with each
  policy cut to about 6,000 characters. *Verify the query against Shopify's Admin GraphQL schema for API version
  2026-10 before relying on it (the plugin's `graphql_schema` tool or shopify.dev).*
- AI tool `shopify_store_policies(topic)`, where topic is one of refund, shipping, privacy, terms, contact, all.
  Its docstring says to use it for returns, refunds, shipping, privacy and terms questions.
- Dashboard: `GET /integrations/shopify/policies` (JWT) returns title, updatedAt, url and the first 200 characters
  of each policy, read-only, with a "Edit in Shopify admin" link (`https://{shop}/admin/settings/legal`). With no
  policies, show: "Your store has no policies yet. Add them in Shopify admin → Settings → Policies."
- **Stores connected before this change** don't have the new permission. If Shopify returns an access-denied
  error, the tool returns `UNAVAILABLE` and the card shows "Reconnect your store to let the AI read your policies".
  Add `missing_scopes` to `shopify_status()` so Home can show the same message.

### 3b. Documents (upload → read → split → embed → search)
- **Upload (dashboard):** pick a PDF, TXT or JSON file (`expo-document-picker`, which is already a chat_platform
  dependency, so add it here) of at most 10MB. Upload it **straight to the private `documents` bucket** at
  `{company_id}/{timestamp}_{safe_name}`. The browser talks to Supabase directly, which avoids Vercel's ~4.5MB
  request limit. Then insert the `documents` row (status `pending`) and call `POST /documents/{id}/process` (JWT).
- **Process (backend), all inside that one request.** Vercel may stop background work after the response, so
  don't use `BackgroundTasks`. Steps:
  1. Check the document belongs to the caller's company. Set status to `processing`.
  2. Download it with the service role.
  3. Extract text: `pypdf` for PDF (add it to `requirements.txt`), utf-8 decode for TXT, pretty-printed text for
     JSON.
  4. `chunk_text(text, 3000, 400)` splits it into pieces of about 3,000 characters with 400 overlapping, per page.
  5. Cap at 400 chunks. If there are more, fail with "This file is too long. Split it into smaller files."
  6. Embed with **`gemini-embedding-001`** via
     `POST https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:batchEmbedContents`,
     header `x-goog-api-key: GEMINI_API_KEY`, `taskType: RETRIEVAL_DOCUMENT`, `outputDimensionality: 768`, at most
     100 texts per call, using `httpx`. Normalise each vector, since 768-dim outputs aren't unit length. *Check the
     current request shape on ai.google.dev before writing it.*
  7. Insert the chunks in batches of 100, then set status to `ready`.
  8. On any error: status `failed`, a short `error_message`, delete partial chunks, and log
     `DOCUMENT_FAILED company=… doc=…`.
  `maxDuration` is 60s in `vercel.json`. A 10MB / 400-chunk file must finish well inside that, so measure it once
  with a real PDF.
- **AI tool** `search_store_documents(query)`: embed the query with `taskType: RETRIEVAL_QUERY`, call
  `match_document_chunks` with 5 matches, and return `[file (page N)]: text` blocks. Return nothing below about
  0.5 similarity, so the AI says "I don't know" rather than guessing. Only add the tool when the company has at
  least one ready document (one cheap count query per reply, or skip the check if it isn't worth it).
- **Delete:** remove the storage object, then the row (chunks cascade). Both are done by the dashboard through RLS.
- **UI:** a list of name, size, uploaded date and status pill (Ready / Processing / Failed + error), with a delete
  button. Ready/Processing/Failed counts go on the card, as in chat_platform's knowledge screen. While a file is
  processing, poll its row every 3 seconds.

### Tool priority (put this in the instructions)
Order or product question → Shopify tools. Returns, shipping or policies → `shopify_store_policies`. Anything else
about the store → `search_store_documents`. Not found → say so and give the fallback contact. Never invent
policies, prices, dates or links.

**Done when** `chunk_text` and `format_policies` have asserts in the tests, a real PDF reaches Ready and the
preview answers a question only that PDF contains, a store-policy question is answered from the live policy, and a
store missing the new permission shows the reconnect message without breaking chat.

---

## Phase 4: Conversations tab

Read-only. No replying, no assigning, no tags.

- `GET /conversations?search=&needs_help=&before=` (JWT): calls the `conversation_list` RPC and returns 30 rows per
  page.
- `GET /conversations/{session_id}` (JWT): all non-test messages of that session for the caller's company, oldest
  first. Return 404 if the session isn't theirs.
- `app/conversations.jsx`: a search box, a "Needed help" toggle, and a list of rows showing date/time relative
  ("2h ago"), the first message, the page path, and a message count. "Load more" at the bottom. Empty state: "No
  chats yet. Turn on the chat in your theme from Home."
- `app/conversations/[session].jsx`: a chat transcript with bubbles (shopper on the right, AI on the left). Render
  markdown the same way the widget does: `marked` is in `widget/`, but in React Native Web plain text with links is
  enough. Show the page the chat started on.
- **Needed help:** set `needs_help = true` on the assistant row when (a) `ai_unavailable`, or (b) in that reply a
  tool returned `UNAVAILABLE` or documents/policies found nothing. Track it on `ChatContext`, which `save_turn`
  reads. Don't ask the AI to judge this itself.

**Done when** paging, search and the toggle work, and the tests prove one company can't open another company's
session.

---

## Phase 5: Home additions

Above the existing `ShopifyCard`:
- **Setup checklist** (hide it once all three are done):
  1. Connect your store: done when the integration is active.
  2. Turn on the chat in your theme: done when any non-test chat exists. The button opens `theme_editor_url`,
     which already comes from `shopify_status()`.
  3. Customize your chatbot: done when a `chatbot_settings` row exists. The button opens `/chatbot`.
- **Last 7 days:** 3 numbers. **Chats** (distinct non-test sessions), **Orders looked up** (`chat_events`
  `order_lookup`, recorded when `shopify_order_status` returns a verified order), **Product searches**
  (`chat_events` `product_search`, recorded when the search returns at least 1 product). Serve them from
  `GET /stats` (JWT) with 3 count queries. Don't draw charts.
- The "Reconnect to let the AI read your policies" notice when `missing_scopes` isn't empty.

---

## Phase 6: Account tab

`app/account.jsx`:
- **Company profile:** reuse `CompanyProfileForm.jsx` in an **edit** mode. Load the existing company and user row
  and `update` them instead of `insert`ing. Name and email still go through `company_taken` (excluding itself).
  The phone keeps the verification flow, and the `users_guard_phone_verified` trigger already handles a changed
  phone. If an edit mode makes that 1,000-line file messy, make a small separate form with only name,
  description, email and logo. Either is fine, and shorter wins.
- **Change password:** `supabase.auth.updateUser({ password })`, with a new password and a confirm field (min 8).
- **Sign out.**
- **Delete account** (danger zone, typed confirmation "DELETE"): `DELETE /account` (JWT, Owner only). It deletes
  storage objects under `documents/{company_id}/` and `logos/{company_id}/`, then the company row (everything
  cascades: Shopify tokens, chats, documents, settings), then the auth user (service-role admin API). Then the
  dashboard signs out. Tell the owner to also remove the app in Shopify admin. Our `app/uninstalled` webhook
  handles that safely even after deletion.

---

## Phase 7: verify and hand back

- `npm run lint` and `npm run build` are clean. Both self-checks pass:
  `python -m backend.test_main && python -m backend.test_shopify`, run from the folder root.
- The new migration is verified on Postgres 16 with the RLS checks from Phase 1.
- Docker build and run. Click through all four tabs with a real Supabase project and the preview chat.
- Update `CLAUDE.md` (if present): the screens, endpoints, tables and verified/unverified status. Update `README.md`: the
  `read_legal_policies` scope, the storage buckets and running the new migration.
- Still unverified until someone has the real accounts: a Vercel deploy, a real Shopify store, and Gemini embedding
  limits on the free tier.

---

## Known gaps to note, not fix now
- `customers/redact` only records the request. Chats may contain a shopper's email in the message text. A later
  job could delete chat sessions that mention the email or phone in the payload.
- Embeddings on Gemini's free tier are rate-limited. A big upload could hit 429s. Retry once with backoff, then
  fail with a clear message.
- The live policy tool calls Shopify on each policy question. That's fine at this scale. Cache it per company for
  10 minutes if it ever matters.
