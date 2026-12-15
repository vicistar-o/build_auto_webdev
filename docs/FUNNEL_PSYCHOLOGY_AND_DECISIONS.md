# Aliax Funnel — Psychology, Product Architecture & Locked Decisions

> **Living decision log inside the repository (`docs/FUNNEL_PSYCHOLOGY_AND_DECISIONS.md`).**
> Every design, copy, and psychological decision agreed upon during the funnel rebuild is recorded here in full detail so each upcoming stage is built cleanly with zero drift.

---

## 1. Core Objective & Audience Reality

- **Primary Goal:** **Maximum conversion** on paid Facebook ads — capturing real leads (WhatsApp/email), converting serious prospects into the **₦5,000 Stage-1 commitment fee**, and closing full custom builds cleanly.
- **Audience:** Mature Nigerian clients (business owners, founders, professionals, and individuals with serious ideas—not exclusively existing business owners) arriving **cold from Facebook ads**, predominantly on **mobile phones (`320px–430px`)** and **tablets (`768px–1024px`)**.
- **Core Product Truth:**
  - These visitors are hiring Aliax Services to design and build their website or mobile app. **The funnel itself is the first live proof of our engineering craft.**
  - They are **not** looking for an American SaaS tool, an "MVP", or a half-baked "starter tier." Whatever idea they have in their head is the complete thing they want built.

---

## 2. Non-Negotiable Global Rules (Every Stage)

1. **Abolish Dark Theme Completely:**
   - Every customer-facing stage must use the **Aliax Light Studio** visual identity inspired by `webdev.aliax.xyz`:
     - Soft cool mint-white canvas (`#F7FAF9` / subtle mint radial wash)
     - Crisp pure white elevated cards (`#FFFFFF`) with delicate slate/emerald borders
     - Deep forest-green authority headers (`#052617`) paired with vibrant emerald accents (`#00c46a` / `#059669`)
     - Real `AX` monogram SVG (`/aliax-logo.svg` with `#060A15` solid body and transparent `A` center triangle)
     - Self-hosted offline fonts (`@fontsource/plus-jakarta-sans` + `@fontsource/jetbrains-mono` — never pull from external Google Fonts CDN)
2. **Zero Sparkle Icons Anywhere:**
   - Never use `Sparkles` or AI-sparkle iconography anywhere in the codebase. It screams "AI-generated template."
   - Use custom geometric engineering motion (such as `EngineeringMotionMark`) or crisp functional icons instead.
3. **Plain, Direct, Mature English (Zero Grammar Fluff / Zero SaaS Jargon):**
   - Every heading, prompt, button, and helper line must be understood **at a glance**.
   - Ban buzzwords and American SaaS phrasing: no `"Essential Launch Build"`, no `"client dossier"`, no `"MVP"`, no `"See a live interactive preview in seconds"`, no robotic `"Preparing your next question..."`.
   - Never assume the visitor owns a business (always stay open to personal ideas, startups, community projects, and businesses).
4. **Mobile & Tablet First:**
   - Must stay crisp, balanced, and overlap-free down to `320px` width and up through tablet viewports (`768px–1024px`).
5. **Engineering & Delivery Discipline:**
   - Always verify (`npm run typecheck`, `npm run lint`, `npm test`, `npm run build`), commit, push to Git (`origin/main`), and deploy to Cloudflare (`build.aliax.xyz` via `npx cf deploy --prebuilt`) whenever code changes are ready.
   - Never commit `.dev.vars` or leak secrets.

---

## 3. Funnel Stage Status & Build Order

We are dissecting and rebuilding the funnel **one stage at a time** in order:

| Stage | Component(s) | Status | Notes |
| --- | --- | --- | --- |
| **Stage 1: Landing Page** | `PresetEntryStage.tsx` | **Done & Live** | Light studio theme, floating `aliax` pill header (`• WEBDEV`, `our terms`), CAC `BN 9763151` + `Signed Agreement` bar, rotating typewriter headline (strictly website/mobile app phrases), 3 option cards, Section 2 CAC Verification card. |
| **Stage 2: Executive Brief** | `ScopingArchitectChat.tsx`, `worker/services/openrouter.ts` | **Done & Live** | Replaced dark chatroom with Light Executive Brief Card, `25% → 100%` endowed progress, custom geometric `EngineeringMotionMark`, `PROJECT SPEC · STRUCTURING` visualizer, typewriter reveals + spring transitions, context-smart Studio Composer, `"I don't have a name yet"` option, plain-English AI scoping prompt. |
| **Stage 3: Build Theatre & System Blueprint** | `BuildTheatreAndPreview.tsx`, `InteractivePreviewCanvas.tsx`, `BlueprintWireframeIcons.tsx`, `blueprint.css` | **Done & Live** | Light engineering graph-paper CAD Blueprint Engine powered by 1 compact JSON call (4 archetypes: `workspace_portal`, `marketplace_store`, `service_booking`, `mobile_app_suite`; 5 dynamic brand palettes; custom SVG wireframe icons; 6-beat line-by-line CAD wiring reveal; custom geometric `EngineeringMotionMark`; live interactive tabs/filters/admin-gate; non-jarring feature inspection sheet instead of abrupt redirect; plain `Back` top button with credit-smart Senior Expert note flow; `Proceed to Development →` sticky CTA). |
| **Stage 4: Commitment Flow & Final CTA** | `ProjectCommitmentModal.tsx`, `ProjectKickoffRoom.tsx`, `AdminDashboard.tsx`, `src/lib/stage4Pricing.ts`, `src/lib/korapayCheckout.ts`, `src/lib/phoneUtils.ts`, `migrations/0004_add_budget_and_timeline.sql` | **IMPLEMENTED** | 100% Aliax Light Studio teardown (Ponzi artifacts removed: no `"AI-subsidized"`, no crossed-out `₦25,000`, no dark obsidian modal). 6-beat flow with `launch_timeline` (1-tap self-generated urgency) + `budget_select` (locked Senior Expert copy + localized currency equivalents), geo-aware international phone support, Korapay multi-currency billing with safe NGN fallback, always-available voice audio gate (CTA locked until listened), and Light Studio `ProjectKickoffRoom` + `AdminDashboard` budget/timeline/currency surfacing. |

---

## 4. LOCKED DECISION FOR STAGE 4: Budget Collection & "Senior Expert" Flow

> **Do NOT hack this into the old dark Stage 4 modal prematurely.**
> Integrate this cleanly when we dissect and rebuild **Stage 4 (`ProjectCommitmentModal.tsx`)**, right after Stage 3 is completed.

### 4.1 The Real-World Psychological Problem (Manual WhatsApp Experience)
When closing clients manually on WhatsApp:
- Asking *"What is your budget?"* in a 1-on-1 chat triggers **Zero-Sum Haggling Defense**.
- Buyers fear two things:
  1. Naming a high number and getting overcharged.
  2. Naming a low number and looking broke or receiving poor work.
- So they dodge and throw the question back (*"You are the developer, tell me your price"*) in order to anchor the developer first and price them down.

### 4.2 Why We Collect Budget in Stage 4 (and Why It Boosts Conversion)
Collecting budget inside a structured web flow—at the exact right moment—flips the psychology in our favor:
1. **Resolves the silent money tension:** Mature buyers are already silently wondering about price; addressing it calmly signals a structured, high-trust agency.
2. **The "Senior Expert" Authority Reframe:**
   - Prospects hide money from a **salesperson** trying to squeeze them.
   - Prospects share their honest range with a **Senior Expert** who will review their project properly.
   - The phrase **`Senior Expert`** is psychologically crucial and must lead the framing.
3. **High-Anchor Price Contrast for the ₦5,000 Commitment Fee:**
   - Having the buyer actively tap a full-project budget between **`₦120,000`** and **`₦1,200,000`** right before seeing the **`₦5,000`** commitment step makes `₦5,000` feel tiny and effortless (less than 1–4% of what they already mentally committed to).
4. **Lead Qualification for Aliax Services:**
   - Victor and the engineering team immediately see every lead's real budget range inside the Admin Dashboard alongside their project brief and WhatsApp contact.

### 4.3 Exact Placement in the Funnel (Option 2 — Maximum Conversion)
- **NOT in Stage 2 (before the Live Preview):** Showing Naira figures to cold ad traffic *before* they experience the "Aha! Look at MY app/website!" Live Preview moment creates unnecessary early drop-off before we even capture their contact.
- **YES inside Stage 4 (`ProjectCommitmentModal.tsx`):**
  1. User completes Stage 2 Brief (zero money anxiety).
  2. User watches Stage 3 Build Theatre and plays with their **Interactive Live Preview** (trust and emotional ownership peak).
  3. User taps to unlock/claim their project → enters Ownership Setup & **Contact Info (WhatsApp / Email)** so their lead is safely captured in D1 first.
  4. **NEW STEP: `budget_select`** — Immediately after contact confirmation (`notif_confirm`), and **immediately before `final_commitment` (the ₦5,000 payment screen)**.
  5. User taps their budget range → transitions straight into **`final_commitment` (₦5,000)** while the High-Anchor Price Contrast is at peak strength.

### 4.4 Exact Approved Copy vs. Strictly Rejected Copy

#### Approved Copy
- **Headline:**
  `What budget do you have in mind for this project?`
- **Subtext (Short, authoritative, leads directly with Senior Expert):**
  `A Senior Expert will review this.`
  *(Keep it tight—no defensive extra sentences.)*

#### Strictly Rejected Copy & Mechanics (DO NOT USE)
- **DO NOT write `"This does not fix your final price."`**
  - *Why rejected:* Telling a cautious buyer that their selection doesn't affect final price backfires psychologically—it makes the choice feel consequence-free and **encourages them to randomly tap the lowest option (`₦120,000`)**.
- **DO NOT write `"and send you the real cost — nothing is charged here."`**
  - *Why rejected:* Wordy, defensive, and unnecessarily injects the word *"charged"* into their head.
- **DO NOT include a `"Not sure yet — let a Senior Expert advise me"` button.**
  - *Why rejected:* That gives Nigerian WhatsApp negotiators the **exact same dodge button** inside the app. Roughly 80% would tap it to avoid revealing their budget—destroying both qualification data and the High-Anchor Price Contrast before the ₦5,000 screen.
- **DO NOT add SaaS tier sub-labels** (e.g., `"Essential Launch Build"`, `"Full Custom Build"`, `"Growth Plan"`, `"Starter"`).
  - *Why rejected:* Nobody wants a "starter" version of their dream project. Show **only** clean Naira amounts.
- **DO NOT include an `"Under ₦120,000"` button.**
  - *Why rejected:* Invites sneaky downward anchoring from buyers who can actually afford more. Starting at `₦120,000` sets a clean, respectful floor.
- **DO NOT use a free-text input box** for budget.
  - *Why rejected:* Re-creates WhatsApp friction and lets prospects type `"you tell me"`.

### 4.5 Approved Naira Budget Ladder
- **Range floor:** Starts at **`₦120,000`**.
- **Range ceiling:** Top tier around **`₦800,000 – ₦1,200,000`**.
- **Clean 4-Option One-Tap Ladder (no sub-labels, pure Naira bands):**
  1. `₦120,000 – ₦300,000`
  2. `₦300,000 – ₦550,000`
  3. `₦550,000 – ₦800,000`
  4. `₦800,000 – ₦1,200,000`
  *(Note: When we dissect Stage 4, confirm whether the 4th card should read `₦800,000 – ₦1,200,000` or `₦800,000 – ₦1.2M+`, and whether all project types share this 4-band ladder or shift slightly for Mobile App / Both.)*

### 4.6 Stage 4 UI & Motion Spec for `budget_select`
- Matches the exact **Aliax Light Studio** aesthetic of Stages 1–3:
  - Deep forest `#052617` header bar with crisp progress indicator.
  - Clean typewriter or crisp spring headline entrance (`What budget do you have in mind for this project?`).
  - Subtle emerald authority badge/subline: **`A Senior Expert will review this.`** (paired with a crisp shield/check icon—never sparkles).
  - 4 elevated white one-tap Naira range cards (`>= 56px` thumb height on mobile), clean `Plus Jakarta Sans` bold currency typography, smooth emerald border/fill feedback on tap, auto-advancing cleanly (or instant tactile confirm) into `final_commitment`.

### 4.7 Stage 4 Implementation Summary (**IMPLEMENTED**)
1. **100% Aliax Light Studio Teardown:**
   - Rebuilt `ProjectCommitmentModal.tsx` and `ProjectKickoffRoom.tsx` in **Aliax Light Studio** (`#f5faf7` canvas, `/aliax-logo.svg` + `aliax` floating pill header, `#052617` forest header accents, crisp white cards, `#00c46a` emerald actions).
   - Removed all dark obsidian modal surfaces, sparkle icons, em-dashes, and Ponzi artifacts (zero `"AI-subsidized"` phrasing, zero crossed-out `₦25,000` anchor pricing).
2. **6-Beat Stage 4 Flow:**
   - `ownership_setup` → `workspace_entry` / `workspace_confirm` → `notif_select` / `notif_input` / `notif_confirm` → **`launch_timeline`** (1-tap self-generated urgency: `As soon as possible`, `Within 1 to 2 months`, `Flexible, no fixed rush`) → **`budget_select`** (locked `"What budget do you have in mind for this project?"` + `"A Senior Expert will review this."` copy with localized currency equivalents) → **`final_commitment`** (always-available voice audio gate with CTA locked until listened).
3. **Geo-Aware International Phone Support & Korapay Multi-Currency Billing:**
   - `src/lib/phoneUtils.ts` supports international dial codes and validation alongside Nigerian local numbers (`getDefaultDialCode`, `normalizePhoneForMarket`, `isValidInternationalOrNgPhone`, `formatPhoneDisplay`, `maskPhoneDisplay`).
   - `src/lib/stage4Pricing.ts` + `src/lib/korapayCheckout.ts` resolve localized pricing (`NGN`, `GBP`, `USD`, `EUR`, `GHS`, `KES`, `ZAR`) based on `visitorCountry` and initialize Korapay multi-currency checkout with safe NGN fallback (`forceNgn`) if needed.
4. **Database & Backend (`migrations/0004_add_budget_and_timeline.sql`, `worker/*`, `src/types.ts`):**
   - Added `budget_range`, `launch_timeline`, `payment_currency`, and `payment_amount` to `project_sessions` via `migrations/0004_add_budget_and_timeline.sql`.
   - Added `budgetRange`, `launchTimeline`, `paymentCurrency`, and `paymentAmount` to `ProjectSessionDTO`, row mappers, `PATCH /api/sessions/:id/funnel-state`, and `SavedStep4Progress`.
5. **Dashboards (`src/pages/AdminDashboard.tsx`, `src/pages/ProjectKickoffRoom.tsx`):**
   - `AdminDashboard.tsx` surfaces `budgetRange`, `launchTimeline`, `visitorCountry` (`Geo`), WhatsApp/Email contact, and localized payment currency/amount (`paymentCurrency` + `paymentAmount` / `amountNgn`) in both the leads list cards and the lead detail drawer.
   - `ProjectKickoffRoom.tsx` displays `budgetRange`, `launchTimeline`, and localized paid amount cleanly in the client's project dossier.

---

## 5. LOCKED ARCHITECTURE: Zero-AI Instant Engine & Fool-Proof Failover (`worker/services/instantEngine.ts`)

> **Goal:** Paid Facebook ads must NEVER break, stall, or drop conversion if OpenRouter runs out of credits (`402`), rate-limits (`429`), times out, or is intentionally turned off.

### 5.1 Two-Tier Engine Split: Live Sunk-Cost AI vs. Zero-AI Safety Net
- **12-Second Strict Failover Timeout (`AbortController`):** Any slow or failed OpenRouter request in Stage 2 or Stage 3 silently fails over to `instantEngine.ts` with zero user-facing errors.
- **Admin Engine Toggle (`platform_config.ai_mode` in `/admin`):**
  - `hybrid` *(default)*:
    - **Live Sunk-Cost Principal Engineer (`worker/services/openrouter.ts`, `google/gemini-2.5-flash-lite`):** Handles Turns 1, 2, and 3 conversationally in plain everyday English. Turn 1 strictly forces `suggestedReplies = []` so the client types real operational details (building sunk-cost ownership). Turn 2 responds to their real workflow with at most 1 practical insight and asks 1 concrete control/payment/geo follow-up (offering full-width Choice Cards ONLY for clean closed choices). Turn 3 absorbs their Turn 2 answer and calmly asks for the app/website name. Turn 4 name-lock runs on zero-cost `fast_path` while preserving the richer AI-synthesized `coreSummary` and `keyModules`.
    - Silent failover to `instantEngine.ts` if OpenRouter errors or exceeds 12s.
  - `instant_only`: Runs 100% on `instantEngine.ts` (strict structured 3-step `Devices → Market/Payments → Name` safety net) at **₦0 AI cost** and near-zero latency.

### 5.2 Smart Signal Extraction & Turn Engine (`runInstantScopingTurn`)
- **12 Weighted Nigerian Domain Playbooks + Universal Custom System:**
  1. School / CBT / Exams (`cbt_school`)
  2. Food / Restaurant / Catering (`food_restaurant`)
  3. Online Store / Marketplace (`ecommerce_market`)
  4. Real Estate / Property / Shortlets (`real_estate`)
  5. Clinic / Hospital / Lab (`clinic_health`)
  6. Logistics / Dispatch Riders (`logistics_dispatch`)
  7. Lending / Cooperative / Ajo (`lending_fintech`)
  8. Church / Ministry / Community (`church_community`)
  9. Payroll / Inventory / POS (`payroll_inventory`)
  10. Events / Ticketing / Travel (`events_travel`)
  11. Salon / Spa / Laundry / Artisans (`beauty_services`)
  12. Consulting / Corporate / Agency (`consulting_corporate`)
  13. Universal Custom Platform (`universal_custom`)
- **Bulletproof Name Extraction & Calm-Authority Prompt:** Turn 3 asks `"What name should appear on this <mobile app / website / website and app>?"` — zero hype, zero "Your blueprint is ready" AI fluff, matching the authoritative senior-engineer tone of Turns 0–2, with context-matched composer label (`NAME ON YOUR APP` / `NAME ON YOUR WEBSITE` / `NAME ON YOUR APP & SITE`) and calm completion transition (`"Brief recorded for <Name>. Open the system blueprint below to review the layout."`). Extracts inline names (`"called X"`, `"named X"`) or direct answers following the naming prompt, while strictly blocking device/payment chips (`"Phones & laptops"`, `"Pay online"`, `"No payment needed"`) and declining phrases (`"I don't have a name yet"`) from ever becoming `businessName`.
- **Domain Working-Name Generator:** When a client doesn't have a name yet, assigns a credible domain-fitted working name (e.g., `Crestview CBT`, `FreshPot Kitchen`, `MediCare Desk`, `SwiftDrop Logistics`, `PrimeMart Hub`, `GraceHub Connect`) — never `"Aliax Project Demo"` — and clearly informs them they can change it anytime with a Senior Expert.
- **Skip-Already-Answered Intelligence:** If the user already specified device, payment, or name in Turn 1, the engine skips redundant questions automatically.

### 5.3 Dynamic Zero-AI Blueprint Synthesizer (`buildInstantBlueprint`)
- **Project-Type Archetype Lock:** Pure `mobile_app` selections ALWAYS render the Dual-iPhone `mobile_app_suite` layout; websites & hybrid projects use the domain-optimal `workspace_portal`, `marketplace_store`, or `service_booking` blueprint.
- **Live Answer Injection:**
  - Injects detected **Nigerian city/location** across **all 36 Nigerian states, FCT, and 45+ commercial hubs** (specific cities like `Warri`, `Umuahia`, `Nnewi`, `Nsukka`, `Victoria Island`, `Alaba`, `Computer Village` resolve ahead of parent state fallbacks, and mid-chat location/brand updates override earlier answers).
  - Adapts **Payment System Card** dynamically: `"No payment needed"` completely removes Paystack/Bank Transfer cards and mobile receipt wording, swapping in **`USER ACCESS & ACCOUNTS`**; `"Bank transfer"` shows receipt upload/confirm; `"Pay online"` shows Paystack checkout.
  - Adapts **Device Overview** (`Phones only` vs `Phones & laptops` vs `Laptops only`).
- **30+ Sub-Variant & Micro-Pack Blueprints (Zero Sub-Domain Clashes):**
  - Broad domains branch cleanly into specialized sub-variants so clients never see wrong-industry copy:
    - `cbt_school` → `cbt_exam` (WAEC/NECO/UTME) vs `school_portal` (nursery/primary fees & parent notices) vs `training_driving` (driving schools, bootcamps, academies).
    - `clinic_health` → `hospital_lab` vs `pharmacy_orders` (prescription upload & drug refills) vs `vet_clinic` (pet vaccinations & boarding) vs `dental_eye`.
    - `real_estate` → `property_sales` vs `hotel_shortlet` (rooms, suites & direct check-in passes — zero land/C of O copy).
    - `church_community` → `christian_church` vs `mosque_islamic` (Jumu'ah/prayer times & audio lectures) vs `secular_org` (town unions, alumni, NGOs, estate residents — zero Sunday/sermon copy).
    - `payroll_inventory` → `payroll_hr` vs `agro_factory_fuel` (petrol stations, poultry/catfish farms, pure water & block factories — zero PAYE copy) vs `pos_fx_finance` (POS agent float & BDC/FX reconciliation).
    - `beauty_services` → `salon_spa` vs `auto_mechanic` (OBD diagnostics & roadside rescue) vs `laundry_clean` vs `tailor_fashion` vs `artisan_trade`.
    - `universal_custom` → 3 targeted micro-packs (`custom_agro_factory`, `custom_wholesale_b2b`, `custom_community_match`) + clean universal default.
- **Adversarial Offline Stress-Testing (140+ Scenarios Verified):**
  - Audited across **114 Round 2 scenarios** (93 Nigerian niches + 21 typo/Pidgin/WhatsApp-paste cases) + **26 Round 1 scenarios** + **13×2 Domain×Payment matrix** + **70/70 Nigerian locations** + **hostile/XSS/emoji/pricing/rename probes** — **114/114 passing cleanly (`0 CRITICAL`, `0 HIGH`, `0 MEDIUM`, `0 POLISH`)**.
  - Turn-1 pricing questions (`"how much?"`, `"abeg how much"`) return a warm, high-converting free-blueprint + Senior Expert cost explanation before asking for 1 short sentence.
  - Mobile 360px hardening: all phone bottom-nav labels capped at `<= 11` chars with CSS `text-overflow: ellipsis` truncation guards on `.bpa-mini-brand-row strong` and `.bpa-phone-nav-item`.

---

## 6. AI Cost Optimization Architecture (`$0.013` → `$0.00022` per Visitor — 56x Cheaper)

### 6.1 Problem Identified from Live OpenRouter Telemetry
- Original `google/gemini-3.8-flash` (`$0.825/1M` in, `$4.125/1M` out — doubling to `$1.50/$7.50` after intro pricing):
  - Verbose Blueprint JSON (`1,469` in / `1,038` out): **`$0.00499`** per blueprint (`~$0.010` after intro ends).
  - 4 Verbose Scoping Turns: **`~$0.00800`** per visitor (`~$0.015` after intro ends).
  - Total per visitor: **`~$0.013` now → `~$0.025` next year** (`$25 / 1,000` cold ad clicks).

### 6.2 Three-Part Cost Architecture (Implemented in `worker/services/openrouter.ts`)
1. **Model Split (Cold Leads vs. Paying Clients):**
   - `scoping_model` & `preview_model` default to **`google/gemini-2.5-flash-lite`** (`$0.10/1M` in, `$0.40/1M` out, `reasoning: { enabled: false }` → `0` reasoning tokens, `1.0s–1.8s` latency).
   - Paid ₦5,000 `generateStage1WorkingPrototype` automatically upgrades to **`google/gemini-3.8-flash`** whenever `preview_model` is a `flash-lite` tier.
2. **Stage 2 Smart Chip & Name Fast-Path (`$0.000079` total Stage-2 cost):**
   - Turn 1 (free-text idea) calls `gemini-2.5-flash-lite` with a **100% static cacheable system prompt** (`~260` tokens) and minified JSON keys (`r, q, p, ok, n, s, m`) → **`$0.000079`** (`0.00008` USD!).
   - Turns 2–4 when tapping quick-reply chips (`Phones only`, `Phones & laptops`, `Pay online`, `Bank transfer`, `No payment needed`, `I don't have a name yet`) or answering the brand-name prompt route straight to `instantEngine.ts` (`0ms`, **`$0.000000`**), preserving Turn 1's AI summary & modules. Free-text replies on Turn 2 still invoke AI (`$0.000079`).
3. **Stage 3 Ultra-Lean 9-Field Creative Overlay (`$0.000145` per Blueprint):**
   - `instantEngine.ts` builds the complete structural skeleton (`archetype`, `palette`, `blueprintTag`, `domainOrWindowTitle`, `<= 11`-char `360px` bottom nav, Device pillar, exact leak-proof Payment/Bank-Transfer/No-Payment backend card, Admin Approval Gate).
   - `gemini-2.5-flash-lite` receives a **100% static cacheable system prompt** + **3-line compact brief** (zero duplicate `spec` JSON or assistant transcript) and outputs ONLY the 9 bespoke creative fields (`sub`, `hero`, `tags`, `sec`, `tabs`, `cta`, `tiles[4]`, `mh`, `rows[4]`), merged through deterministic HTML-strip, placeholder-row, and payment-leak guards.
   - **Grand Total Per Full AI Funnel Session:** **`~$0.000225`** (**56x cheaper today**, **111x cheaper once Gemini 3.8 Flash doubles** — `$5` powers ~22,000 full AI sessions!).


### 6.3 Hydrogen Medium Swarm Live Taste-Test Findings & Fixes
Live end-to-end audits against `https://build.aliax.xyz` surfaced key authority, domain-drift, and microcopy gaps that were fixed across Stage 2 and Stage 3:
1. **Sunk-Cost Principal Engineer Diagnosis Opener:** Replaced generic meta-talk openers (`"Okay,"`, `"Confirming:"`, `"We will build"`) with direct 1-sentence engineering reflections of the user's mechanics, plus a calm price-question redirect when prospects ask cost first.
2. **Mandatory Nigerian Engineering Insights & Currency Guard:** Enforced practical operational follow-ups (payment verification, staff approval gates, dispatch handoffs) over UI trivia, while gating Nigerian bank-transfer notes strictly on `market.code === 'NG'` so diaspora currencies (e.g. GBP/USD) never leak Naira instructions.
3. **Turn 3 Contradiction & Skip Guards:** Prevented Turn 3 from locking `isReadyForPreview = true` without a verified brand name, blocked double-printed handoff bubbles, and preserved richer Turn 1 `coreSummary` values when Turn 2 falls back to `instantEngine.ts`.
4. **IKEA Effect Stage 3 Overlay (`tagline`, `pillars`, `systemCards`):** Expanded `LEAN_BLUEPRINT_SYSTEM` beyond the initial 9 creative fields so Stage 3 overlays bespoke `tagline`, `pillars`, and approval/records `systemCards` (while keeping payment cards leak-proof), fixed the `"a":"1w"` literal `actionLabel` bug, added domain-matched palette selection, and banned funnel fee (`₦5,000`) leaks in mobile screen rows.
5. **Estate Gate-Pass & Ajo Thrift Sub-Variants:** Added dedicated sub-variants so estate gate-pass systems (guard code verification, defaulter deactivation) never drift into `secular_org` dues/meetings, and Ajo/Esusu cooperative thrifts (treasurer + executive dual sign-off, payout rotation) never drift into `lending_fintech` loan-shark KYC.
6. **Stage 2 Microcopy Standardization (`ScopingArchitectChat.tsx`):** Standardized `reviewingTitle` on `"brief"` (`Recording your workflow...` / `Updating your brief...` / `Locking your brief...`), updated the history bar to `Brief in progress · N note(s) saved` / `Brief complete · N note(s) saved`, removed em-dashes and redundant radio helper copy, refined the composer status pill (`Ready` / `1 to 2 sentences` / `Short name`), aligned CTA copy (`Open System Blueprint`, `Add another detail first`), and raised `keyModules` display from `4` to `6`.
