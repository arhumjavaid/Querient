# Querient UI and theme Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebrand the dashboard as **Querient** with the approved look: Ink and teal colours, a floating pill menu, the "Talking bag" logo, and the "overnight receipt" sign in and sign up.

**Architecture:** Every screen reads colours from `lib/theme.js` (CSS variables on web), so the palette swap restyles most of the app in one file. New pieces are small components: `components/Logo.jsx` (SVG mark), `components/Receipt.jsx` (the till receipt on the auth panel). `AppShell` gets the pill menu and `AuthLayout` gets the receipt panel. No data, API or route changes.

**Tech Stack:** Expo Router (web), React Native Web, react-native-svg, lucide-react-native, Google Fonts.

**Spec:** the approved design canvas ("Shopify Chat — UI and theme directions", Final page): boards "Final · Ink and teal with the pill menu", "Logo concepts" (concept C, Talking bag) and "Sign in A · The overnight receipt". The decisions are restated below so this plan stands alone.

## Global Constraints

- Product name: **Querient** (was "Shopify Chat"). Tagline under the logo where a byline is shown: "by Braxeno".
- Colours (light only): page `#F8F8F8`, card `#FFFFFF`, text `#01040D`, secondary text `#55605F`, border `#E3E8E7`, action/primary `#17736F` (white text, 5.6:1), brand teal `#1F928D` (accents only, never under text), soft tint `#E3F1F0` with text `#0E4F4C`, ink `#042326` (auth panel), bronze `#B47C3A` (logo only).
- Logo (Talking bag), viewBox 0 0 100 100. Light: deep `#0F766E`, mid `#1F928D`, bronze `#B47C3A`. Dark: deep `#0D9488`, mid `#14B8A6`, bronze `#C98A4B`. Paths exactly as on the canvas `Mark.dc.html` "bag" branch.
- Fonts: headings Space Grotesk 600/700, body Inter, receipt IBM Plex Mono.
- Menu: logo + "Querient" on the left, a white rounded pill holding Home · Conversations · Chatbot · Account in the middle (active tab = teal pill, white text), company name + Sign out on the right. Under 768px the pill scrolls sideways and the brand name and company name hide.
- Auth: ink panel on the left (hidden under 900px, as today) with the receipt; form on the right. Copy fixed by the spec:
  - Sign in: title "Sign in", subtitle "Your overnight report is waiting.", fields Email / Password ("Forgot password?" link at the right of the Password label), button "Sign in", footer "New here? Create an account".
  - Sign up: chip "Step 1 of 3", title "Create your account", subtitle "Five minutes now. Answers all night after.", fields Work email / Password (placeholder "At least 8 characters") / Confirm password (placeholder "Type it again"), button "Create account", footer "Already have an account? Sign in".
  - Receipt "night" (sign in, password reset): OVERNIGHT REPORT, 5 sample rows, QUESTIONS ANSWERED 23, YOUR TIME SPENT 0 MIN, barcode, THANKS FOR SLEEPING IN; caption "A night at Acme Store, answered by Querient."
  - Receipt "setup" (sign up step 1, onboarding step 2): SETUP RECEIPT, items 1 Your account 1 MIN, 2 Company details 2 MIN, 3 Connect your store 1 CLICK, the current step highlighted, TOTAL ABOUT 5 MIN, AFTER THAT CHECK IN NOW AND THEN, WELCOME ABOARD; caption "Three items. You're on item {step}."
- The chat widget on stores keeps the store's own colour; only its default (no colour saved) changes to `#17736F`.
- Code rule (ponytail): shortest working change, no new dependencies, delete dead code that the old omnichannel UI left behind.
- Internal identifiers stay (`shopify-chat` package name, `shopifychat` scheme, folder names, `SHOPIFY_CHAT_API_BASE`): renaming them breaks links and buys nothing.

## Review Focus

1. Narrow screens (375px): the pill menu must scroll, not wrap or overflow; the auth panel must hide and the form must stay usable. Checked in Task 6 with the mobile viewport.
2. Contrast: secondary text and placeholders on white and on `#F8F8F8` must stay ≥ 4.5:1. Checked in Task 1 by the contrast script.
3. Onboarding (the long `CompanyProfileForm`, `wide` layout) must still fit next to the receipt panel at 1280px. Checked in Task 6.
4. Pages that show the logo before fonts load must not jump in layout: the logo is SVG at a fixed size. Checked visually in Task 6.
5. The Chatbot preview iframe and the widget default colour must agree (`#17736F`). Checked in Task 5 by grep and in Task 6 in the preview.

---

### Task 1: Theme tokens and fonts

**Files:**
- Modify: `lib/theme.js` (palettes)
- Modify: `app/_layout.jsx` (font link and base font)

**Interfaces:**
- Produces: `colors.*` keys unchanged in name for every key still used (`primary, background, card, text, textSecondary, placeholder, border, inputBorder, inputBg, button, buttonText, success, warning, error, agentBubble, customerBubble, agentText, customerText, hover, activeText, primarySoft, successSoft, warningSoft, errorSoft, borderSoft, aiBubble, aiText`), new `colors.ink`, `colors.brandTeal`, `colors.bronze`; `export const fonts = { heading: "'Space Grotesk', …", body: "Inter, …", mono: "'IBM Plex Mono', …" }`.

- [ ] **Step 1:** Replace the light palette with the Global Constraints colours. Drop keys no file reads (`secondary, accent, cardShadow, muted, buttonSecondary, buttonSecondaryText, info, tabBar*, online, offline, away, sidebar, overlay, noteBg, noteBorder`). Keep a dark palette only if something switches to it (nothing does: delete it and simplify `themeCss`).
- [ ] **Step 2:** `_layout.jsx`: load Inter 400/500/600/700, Space Grotesk 500/600/700, IBM Plex Mono 400/500/600 in one Google Fonts link; base font Inter.
- [ ] **Step 3:** Run a contrast check (WCAG formula) over text/background pairs. Expected: every text pair ≥ 4.5:1.
- [ ] **Step 4:** `npm run lint`. Expected: clean.

### Task 2: Querient name and the Talking bag logo

**Files:**
- Create: `components/Logo.jsx`, `assets/images/logo.svg`
- Modify: `assets/images/icon.png`, `favicon.png`, `logo-mark.png` (re-rendered from `logo.svg`), `components/AuthLayout.jsx` (`BRAND`), `app.json` (`name`), `shopify/shopify.app.toml` and `shopify/extensions/chat-embed/shopify.extension.toml` (`name`), `shopify/extensions/chat-embed/blocks/chat-embed.liquid` (schema `name`), `README.md` (title and first lines), `.env.example` comments

**Interfaces:**
- Produces: `export default function Logo({ size = 28, dark = false })` (react-native-svg), `export const BRAND = "Querient"`.

- [ ] **Step 1:** Write `logo.svg` (light colours) and `Logo.jsx` with the same paths.
- [ ] **Step 2:** Render the PNGs from `logo.svg` with macOS QuickLook (`qlmanage -t -s 1024`), then `sips` to 1024 (icon), 48 (favicon), 128 (logo-mark). Expected: the files open and show the bag.
- [ ] **Step 3:** Rename the user-facing strings. `grep -rn "Shopify Chat"` outside `docs/`, `supabase/migrations/`, comments. Expected: no user-facing hits left.

### Task 3: Pill menu in AppShell

**Files:**
- Modify: `components/AppShell.jsx`

**Interfaces:**
- Consumes: `Logo`, `BRAND`, `fonts`.

- [ ] **Step 1:** Replace the top bar: page-coloured bar, `Logo` + `BRAND` (Space Grotesk 700) left, a white pill (`borderRadius: 999`, border, soft shadow) holding the `TABS` links (active: `colors.primary` background, white text), right: company name + Sign out. Under 768px: hide brand name and company name, the pill's `ScrollView` scrolls horizontally.
- [ ] **Step 2:** Headings: `shell.title` uses `fonts.heading`. Delete the unused `ComingSoon`.
- [ ] **Step 3:** `npm run lint`. Expected: clean.

### Task 4: Overnight receipt sign in, sign up, reset and onboarding

**Files:**
- Create: `components/Receipt.jsx`
- Modify: `components/AuthLayout.jsx`, `app/auth/login.jsx`, `app/auth/signup.jsx`, `app/auth/reset-password.jsx`, `components/CompanyProfileForm.jsx` (passes the receipt props)

**Interfaces:**
- Produces: `Receipt({ kind: "night" | "setup", step = 1 })`; `AuthLayout` gains props `receipt = "night"`, `step = 1`, `badge` (string chip above the title); `AuthField` gains `labelRight` (node shown at the right of the label).

- [ ] **Step 1:** `Receipt.jsx`: the receipt from the spec, IBM Plex Mono, `#FFFDF7` paper, rotated −2.5° (night) / 2° (setup), zigzag bottom edge drawn with an SVG strip, barcode from a fixed list of bar widths.
- [ ] **Step 2:** `AuthLayout`: ink panel (`colors.ink`) with `Logo dark` + `BRAND` at the top left, the receipt centred, caption under it. Remove the blue gradient and the benefits list. Inputs 48px high, focus ring in teal. Title in Space Grotesk 40.
- [ ] **Step 3:** Pages: login (`receipt="night"`, copy from the spec, `labelRight` "Forgot password?"), signup (`receipt="setup" step={1} badge="Step 1 of 3"`), reset-password (night), onboarding (`receipt="setup" step={2} badge="Step 2 of 3"`).
- [ ] **Step 4:** `npm run lint`. Expected: clean.

### Task 5: Tab screens and widget default

**Files:**
- Modify: `components/ui.jsx`, `app/customize.jsx`, `widget/chat_widgets.js`, `backend/main.py` (comment only), `components/ShopifyCard.jsx` (only if a colour clashes)

- [ ] **Step 1:** `ui.jsx`: delete the dead omnichannel pieces (`CHANNELS`, `ChannelDot`, `ChannelLabel`, `Avatar`, `Chip`, `SectionLabel`, `Sparkline`, the `ai` button variant if unused). Card title in Space Grotesk. Segmented: soft track, white active segment.
- [ ] **Step 2:** `customize.jsx`: swatches `["#17736F", "#042326", "#B47C3A", "#2563EB", "#BE185D", "#111827"]`, default/placeholder `#17736F`, preview background `#F8F8F8`.
- [ ] **Step 3:** `chat_widgets.js`: default header `#17736F` in both places. `grep -rn "2563EB"` in app, components and widget. Expected: no hits.
- [ ] **Step 4:** `npm run lint`. Expected: clean.

### Task 6: Verify

- [ ] **Step 1:** `npm run lint` and `npm run build`. Expected: both clean.
- [ ] **Step 2:** `python -m backend.test_main && python -m backend.test_shopify`. Expected: both pass.
- [ ] **Step 3:** `npm run dev`, open in the browser pane at 1280×800 and 375×812: sign in, sign up, forgot password. Compare with the canvas: receipt, copy, colours, button, links, the panel hiding on mobile.
- [ ] **Step 4:** Signed in (the owner signs in in the pane; Claude never types their password): Home, Conversations, a chat, Chatbot (preview colour), Account, onboarding if reachable. Check the pill menu (active state, Sign out, mobile scroll).
- [ ] **Step 5:** Report what passed, what wasn't reachable and screenshots of each screen. Nothing is committed unless the owner asks.
