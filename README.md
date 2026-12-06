# Shopify Chat

An AI chat for Shopify stores, sold as its own product. The store owner signs up, fills in the onboarding form,
connects their store from **Home**, and switches the chat on in Shopify's theme editor. After that, the AI on
their store:

- answers **"where is my order?"** from live Shopify data, after the shopper proves the order is theirs
  (order number + the email or phone used for it);
- answers **product, price and stock** questions, with links to the products.

It never changes orders: for cancellations, returns or refunds it points the shopper to the store's email.

This folder is self-contained: its own Supabase project, its own `.env`, its own Shopify app. Nothing is
imported from or shared with chat_platform, so it can move to its own repository as is.

## What's inside

| Path | What |
|---|---|
| `app/` | Dashboard screens (Expo Router, web): sign in, sign up, forgot password, onboarding, Home |
| `components/` | Auth layout, onboarding form, Shopify card, small UI kit |
| `lib/` | Supabase client, theme, backend address |
| `main.py` | Vercel entrypoint (imports `backend.main:app`) |
| `backend/main.py` | FastAPI: chat API, widget settings, Shopify connect/disconnect/webhooks |
| `backend/shopify.py` | Shopify plumbing: OAuth, HMAC checks, token refresh, GraphQL, what the AI sees |
| `backend/test_*.py` | Self-checks: `python -m backend.test_shopify`, `python -m backend.test_main` |
| `widget/` | The chat bubble shoppers see (`chat_widgets.js`) and the files it loads |
| `shopify/` | Shopify app config and the theme app extension that puts the bubble on the store |
| `supabase/` | Database schema (one migration) and the `phone-verification` edge function |
| `vercel.json` | Vercel build, function settings and dashboard routes |

## Screens

1. **Sign in / Sign up / Forgot password**: Supabase email + password.
2. **Onboarding**: the same form as chat_platform (company name, logo, description, business email; your name,
   picture, phone with SMS verification). Creates the company and the owner.
3. **Home**: company name and **Sign out** at the top; the Shopify card (connect, reconnect, disconnect,
   "Turn on in Shopify").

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

When a shopper chats, the widget sends the message to `POST /chatbot`. The AI gets two tools when the store is
connected: `shopify_order_status` (5 wrong tries per order number or per chat in an hour, then it stops; counted in the
`order_lookup_attempts` table so every serverless instance shares it) and
`shopify_product_search` (active, published products only; "only N left" for 5 or fewer, never exact stock).
Messages are saved in `chat_messages`, so an open chat survives a page change.

## Setup

### 1. Supabase (a new project for this product)

```bash
supabase link --project-ref YOUR-PROJECT-REF
supabase db push
supabase functions deploy phone-verification
supabase secrets set TWILIO_ACCOUNT_SID=... TWILIO_AUTH_TOKEN=...
```

In the dashboard, Authentication → URL configuration: set the Site URL to the dashboard address and add
`<dashboard>/auth/new-password` to the redirect URLs.

### 2. Shopify (a new app for this product)

1. In the Shopify Dev Dashboard, create the app. Copy the **Client ID** and **Client secret**.
2. In `shopify/shopify.app.toml` set `client_id` and replace every `https://YOUR-BACKEND-URL`. Do the same in
   `shopify/extensions/chat-embed/blocks/chat-embed.liquid`. Then from `shopify/`: `shopify app deploy`.
3. **Protected customer data**: request access to customer **email** and **phone** (needed to check the
   shopper owns the order).
4. Distribution: **Custom distribution** for the first clients, App Store later.

### 3. Gemini

Create an API key in Google AI Studio (aistudio.google.com → Get API key) and use it as `GEMINI_API_KEY`.
The model is `gemini-2.5-flash`.

### 4. Deploy on Vercel (`shopify-chat.xyz.com`)

One Vercel project serves everything on one domain: the dashboard and widget from Vercel's CDN (`public/`, made
by `npm run build`), and the API as one Python function (Vercel finds `app` in the root `main.py`).

1. Push this folder as its own Git repository and import it in Vercel. Root directory: the repository root.
2. Project → Settings → Environment Variables: every value from `.env.example` except `EXPO_PUBLIC_API_URL` and
   `FRONTEND_URL`. `SHOPIFY_APP_URL` is `https://shopify-chat.xyz.com`.
3. Project → Settings → Domains: add `shopify-chat.xyz.com`, then add the CNAME record Vercel shows at your
   domain's DNS provider.
4. In Supabase → Authentication → URL Configuration: Site URL `https://shopify-chat.xyz.com`, redirect URL
   `https://shopify-chat.xyz.com/auth/new-password`.
5. In `shopify/shopify.app.toml` and `chat-embed.liquid`, `YOUR-BACKEND-URL` becomes `shopify-chat.xyz.com`.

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
- Chats are stored but not shown in the dashboard yet.
- The onboarding form saves the logo and picture as the browser's local file address (same as chat_platform),
  so the widget shows initials instead of the logo until real uploads are added.
