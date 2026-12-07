# Querient

Querient (by Braxeno) is an AI chat for Shopify stores, sold as its own product. Code, folders and env names still
say `shopify-chat`; only the product name changed. The store owner signs up, fills in the onboarding form,
connects their store from **Home**, and switches the chat on in Shopify's theme editor. After that, the AI on
their store:

- answers **"where is my order?"** from live Shopify data, after the shopper proves the order is theirs
  (order number + the email or phone used for it);
- answers **product, price and stock** questions, with links to the products;
- answers **returns, shipping and other policy** questions from the store's own Shopify policies;
- answers anything else from **documents the owner uploads** (FAQs, size guides, care instructions).

It never changes orders: for cancellations, returns or refunds it points the shopper to the store's email.

This folder is self-contained: its own Supabase project, its own `.env`, its own Shopify app. Nothing is
imported from or shared with chat_platform, so it can move to its own repository as is.

## What's inside

| Path | What |
|---|---|
| `app/` | Dashboard screens (Expo Router, web): sign in, sign up, forgot password, onboarding, and the tabs Home, Conversations, Chatbot (`/customize`), Account |
| `components/` | Top bar shared by the tabs (`AppShell`), auth layout, onboarding form, Shopify card, small UI kit |
| `lib/` | Supabase client, theme, backend address |
| `api/index.py` | Vercel entrypoint (imports `backend.main:app`) |
| `backend/main.py` | FastAPI: chat API, widget settings, documents, conversations, stats, account deletion, Shopify connect/disconnect/webhooks |
| `backend/shopify.py` | Shopify plumbing: OAuth, HMAC checks, token refresh, GraphQL, what the AI sees |
| `backend/test_*.py` | Self-checks: `python -m backend.test_shopify`, `python -m backend.test_main` |
| `widget/` | The chat bubble shoppers see (`chat_widgets.js`) and the files it loads |
| `shopify/` | Shopify app config and the theme app extension that puts the bubble on the store |
| `supabase/` | Database migrations (`migrations/`), RLS checks (`tests/run.sh`, needs Docker) and the `phone-verification` edge function |
| `vercel.json` | Vercel build, function settings and dashboard routes |

## Screens

1. **Sign in / Sign up / Forgot password**: Supabase email + password. The confirm-email link doesn't sign the owner in: it
   lands on Sign in with an "Email confirmed" message, and they sign in themselves.
2. **Onboarding**: the same form as chat_platform (company name, logo, description, business email; your name,
   picture, phone with SMS verification). Creates the company and the owner.
3. Signed in, a top bar (company name, **Sign out**) with five tabs. On narrow screens the tabs scroll sideways.
   - **Home** (`/home`): the last 7 days (chats, orders looked up, product searches), a setup checklist, and the
     Shopify card (connect, reconnect, disconnect, "Turn on in Shopify").
   - **Conversations** (`/conversations`, `/conversations/<session>`): every real chat, read-only, newest first,
     with search and a "Needed help" filter (the AI was down or a tool couldn't answer). Live-preview chats are
     never shown. No replying or assigning, by design.
   - **Tickets** (`/tickets`): requests the AI couldn't finish (order problems, returns…), with the shopper's name
     and email or phone. The owner follows up outside the app and sets the status. Ticket types are set in
     Chatbot → Chatbot flow.
   - **Chatbot** (`/customize`; the tab is labelled Chatbot): the widget's look (brand colour, header title,
     welcome message, logo, contact details shown when the AI is unavailable), the knowledge (store policies read
     live from Shopify, plus uploaded PDF/TXT/JSON documents), and the chatbot flow (greeting, quick replies,
     steps, rules), with a live preview of the real widget in test mode. Steps and rules are never sent to
     shoppers.
   - **Account** (`/account`): company profile, change password, sign out, delete account.

The Chatbot page is `/customize`, not `/chatbot`: `vercel.json` rewrites match every method, so a page at
`/chatbot` would send `POST /chatbot` (every shopper message) to the dashboard. `backend/test_main.py` checks that
no rewrite matches an API path.

## How the connection works

```
Home (owner)                 Backend                                Shopify
────────────                 ───────                                ───────
Enter "ali-shoes" ──POST /integrations/shopify/start──►
                              check owner, check store address,
                              sign a 10-minute state (company + store + browser)
       ◄── auth_url ─────────
browser goes to ─────────────────────────────────────────────────► approval screen
                                                                   owner clicks Install
                              GET /integrations/shopify/callback ◄─ ?code&shop&state&hmac
                              • HMAC from Shopify? state ours, same store, not expired?
                              • code → expiring offline token (+ refresh token)
                              • saved as PENDING under a random one-time code
browser lands on /home?shopify=finish&nonce=… ◄─
POST /integrations/shopify/finish (signed-in owner) ──►
                              • pending belongs to THIS owner's company, same browser, < 15 min old
                              • store not connected to another account
                              • save to shopify_integrations
                              • write company id to an app-data metafield (the embed reads it)
       ◄── connected ────────
"Turn on in Shopify" opens the theme editor with our app embed ready ─► owner clicks Save
```

The "finish" step stops someone from starting a connection for their company and sending the Shopify link to a
real store owner: only the signed-in owner, in the browser that started it, can finish.

When a shopper chats, the widget sends the message to `POST /chatbot`. The AI gets these tools when the store is
connected: `shopify_order_status` (5 wrong tries per order number or per chat in an hour, then it stops; counted in the
`order_lookup_attempts` table so every serverless instance shares it),
`shopify_product_search` (active, published products only; "only N left" for 5 or fewer, never exact stock) and
`shopify_store_policies`. With at least one ready document it also gets `search_store_documents`.
Messages are saved in `chat_messages`, so an open chat survives a page change. Each AI call times out after 20s
(one retry) and the whole reply after 45s, so a slow AI still gets the "contact us" fallback saved inside
Vercel's 60s.

## API

| Endpoint | Who | What |
|---|---|---|
| `POST /chatbot`, `POST /chatbot/history` | widget (public) | a shopper message and its reply; redraw an open chat |
| `GET /widget/config/{company_id}` | widget (public) | look, welcome message, quick replies, fallback contact (never steps or rules) |
| `GET /chatbot/settings` | owner/admin | the Chatbot tab's saved settings, the defaults and the company logo |
| `POST /documents/{id}/process` | owner/admin | reads an uploaded document into searchable chunks (a run older than 2 minutes counts as failed and can be retried) |
| `GET /api/conversations`, `GET /api/conversations/{session}` | owner/admin | Conversations list (search, `needs_help`, `before` paging) and one chat |
| `GET /stats` | owner/admin | Home's numbers and checklist |
| `GET /integrations/shopify`, `GET /integrations/shopify/policies` | owner/admin | store connection; policy list for the Chatbot tab |
| `POST /integrations/shopify/start`, `/finish`, `DELETE /integrations/shopify` | owner/admin | connect / disconnect (below) |
| `DELETE /api/account` | owner only | deletes the company's files, the company (every row cascades) and the sign-in |

Dashboard-only paths (`/conversations`, `/account`) sit under `/api/` on the backend so they never clash with a page.

## Setup

### 1. Supabase (a new project for this product)

```bash
npx supabase link --project-ref YOUR-PROJECT-REF
npx supabase db push
npx supabase functions deploy phone-verification
npx supabase secrets set TWILIO_ACCOUNT_SID=... TWILIO_AUTH_TOKEN=...
```

`db push` applies every file in `supabase/migrations/` that isn't applied yet: `20261206120000_init.sql` (companies,
users, chats, Shopify) and `20261207120000_dashboard_tabs.sql` (the tabs: `chatbot_settings`, `documents`,
`document_chunks` with pgvector, `chat_events`, the `is_test` / `needs_help` columns, two backend-only RPCs and
the storage buckets). Never edit a migration that is already applied: add a new one. To check the policies
locally first: `bash supabase/tests/run.sh` (Docker; prints `ALL CHECKS PASSED`).

The second migration creates two storage buckets, both foldered by company id (`<bucket>/<company_id>/<file>`):

- `documents`: private, up to 10MB a file. The dashboard uploads straight into it; the backend reads it.
- `logos`: public read, PNG/JPG/WEBP/GIF up to 2MB (no SVG). The onboarding form, Account and the Chatbot tab
  upload logos here and save the public https URL.

In the dashboard, Authentication → URL configuration: set the Site URL to the dashboard address and add
`<dashboard>/auth/new-password` to the redirect URLs.

### 2. Shopify (a new app for this product)

1. In the Shopify Dev Dashboard, create the app. Copy the **Client ID** and **Client secret**.
2. In `shopify/shopify.app.toml` set `client_id` (the backend address is already `querient.braxeno.co` there and in
   `shopify/extensions/chat-embed/blocks/chat-embed.liquid`). Then from `shopify/`: `shopify app deploy`.
3. **Protected customer data**: request access to customer **email** and **phone** (needed to check the
   shopper owns the order).
4. Distribution: **Custom distribution** for the first clients, App Store later.

### 3. Gemini

Create an API key in Google AI Studio (aistudio.google.com → Get API key) and use it as `GEMINI_API_KEY`.
The model is `gemini-2.5-flash`. Uploaded documents are embedded with `gemini-embedding-001` (768 dims) on the
same key. The free tier allows 30,000 embedding tokens a minute, which is about 40 chunks or roughly 100KB of
text. Bigger documents fail with a "reading limit" message until the key has billing enabled.

The AI reads store policies live from Shopify, which needs the `read_legal_policies` scope (in
`shopify/shopify.app.toml` and `SCOPES` in `backend/shopify.py`). After changing scopes, run `shopify app deploy`
from `shopify/`. Stores connected before that must disconnect and connect again; until they do, Home and the
Chatbot tab show "Reconnect your store…" and the chat carries on without policies.

### 4. Deploy on Vercel (`querient.braxeno.co`)

One Vercel project serves everything on one domain: the dashboard and widget from Vercel's CDN (`public/`, made
by `npm run build`), and the API as one Python function (`api/index.py`; `vercel.json` rewrites everything else to it).

1. Push this folder as its own Git repository and import it in Vercel. Root directory: the repository root.
2. Project → Settings → Environment Variables: every value from `.env.example` except `EXPO_PUBLIC_API_URL` and
   `FRONTEND_URL`. `SHOPIFY_APP_URL` is `https://querient.braxeno.co`.
3. Project → Settings → Domains: add `querient.braxeno.co`, then add the CNAME record Vercel shows at your
   domain's DNS provider.
4. In Supabase → Authentication → URL Configuration: Site URL `https://querient.braxeno.co`, redirect URL
   `https://querient.braxeno.co/auth/new-password`.
5. `shopify/shopify.app.toml` and `chat-embed.liquid` already point at `querient.braxeno.co`.

On the first preview deploy, check: `/health` answers, `/chat_widgets.js` loads, `/home` shows the dashboard
(see `vercel.json`). AI replies can take a while with tool calls: `maxDuration` is 60 seconds.

### 5. Run locally

`cp .env.example .env` and fill it in.

```bash
pip install -r requirements.txt
uvicorn backend.main:app --reload --port 8000
```

```bash
npm install
npm run dev
```

Shopify needs a public HTTPS address for OAuth and webhooks: use a tunnel (e.g. `cloudflared`) as
`SHOPIFY_APP_URL`, and set `FRONTEND_URL=http://localhost:8081`. The `Dockerfile` runs everything in one container
locally (`npm run build` output + backend).

## Limits (version 1)

- One Shopify store per company, one owner per company (no team invites).
- Orders from the last 60 days only (older needs `read_all_orders`, which Shopify must approve).
- We can't tell whether the owner actually switched the embed on; the card always offers "Turn on in Shopify".
- A store with no lookups for 90 days lets its refresh token expire; the owner must reconnect.
- Privacy webhooks are recorded in `shopify_privacy_requests`, not handled automatically.
- Uploaded documents: up to 400 chunks (about 1MB of text) each; on the free Gemini tier, about 40 chunks a minute.
  Scanned PDFs (photos of pages) can't be read.
- A replaced logo stays in the `logos` bucket until the account is deleted.
- The onboarding form's personal picture is still saved as the browser's local file address (the company logo
  is uploaded).
