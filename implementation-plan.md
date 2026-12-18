# Pixlume — Phase-by-Phase Implementation Plan

> **Scope Notice:** This document is a technical planning and architecture blueprint only. No application source code has been written, no project directories have been initialized, and no dependencies have been installed. Each phase must satisfy its acceptance criteria and completion checkpoint before the next phase begins.

---

## Approved Decisions (these override PRD.md)

The following product, architecture, security, and integration decisions are finalized for the Pixlume MVP. Whenever any item below differs from `PRD.md` or `design-preference/` mockups, **these Approved Decisions take precedence** (`PRD.md` and `design-preference/` remain untouched):

1. **Theme & Billing Architecture:**
   - Dark-only Neon Lime design system (`#D5FF40`, `#0F0F0F`, `#1A1A1A`, `#202020`, `#C0C2B8`, `#FFFFFF`); zero Light/Dark theme toggle in MVP.
   - **Manual Monthly Renewal (30-Day Pro Access):** One-time 30-day Pro purchases via **Razorpay Orders API** — zero Razorpay Subscriptions API, zero automatic recurring billing, zero `/subscriptions/cancel`.
   - **Razorpay Test Mode Environment Restriction:** Razorpay Test Mode (`rzp_test_*`) is strictly restricted to **Local Development and Staging** and is explicitly prohibited from handling user purchases in Production.
   - **Storage Usage Display:** Compute and display actual user storage usage (`storageUsedBytes`) from verified `ready` assets without any fixed `500 MB` quota or enforcement.
2. **Upload Limits (Configurable MVP Free-Plan Defaults — Tier Confirmation Pending):**
   - Initial configurable MVP defaults are **`10 MB`** (`MAX_UPLOAD_SIZE_MB=10` / `VITE_MAX_UPLOAD_SIZE_MB=10`) AND **`25 megapixels`** (`MAX_UPLOAD_MEGAPIXELS=25` / `VITE_MAX_UPLOAD_MEGAPIXELS=25`, i.e., `25,000,000` pixels), reflecting **Cloudinary Free-plan limits**. **Confirmation of the actual Cloudinary account tier remains pending**; if a paid tier is provisioned later, update frontend and backend configurable env limits in lockstep.
   - **Explicit PRD Override:** These configurable limits **override `PRD.md`'s original `20 MB` requirement** for the MVP (and Stitch's `25 MB` UI copy). `PRD.md` is **not modified silently** — this override is recorded explicitly here and in `CNF-05`.
   - **Authoritative Server Enforcement (Client Dimensions Preliminary Only):** Frontend checks (MIME, file byte size, and decoded `width`/`height` pixel count) and `POST /api/v1/images/upload-signature` bounds are **preliminary validation only and MUST NEVER be trusted as authoritative**. Before registering an `Image` document in MongoDB or allowing processing, `POST /api/v1/images` MUST fetch actual stored asset metadata via **Cloudinary Resource API** (`cloudinary.api.resource`), verify bytes/pixels/format/folder, and immediately reject + destroy (`cloudinary.uploader.destroy`) violating assets.
3. **Image Resizer Bounds, Presets & Crop Modes:** `width` and `height` each permitted from **`16–8000` px**, with combined pixel area **`width × height <= 25,000,000`**. Supported presets: `1080×1080` (`instagram_square`), `1080×1350` (`instagram_portrait`), `1080×1920` (`instagram_story`), `1280×720` (`youtube_thumbnail`), `1920×1080` (**`hd`** — added to the preset enum), and **`custom`**. Supported crop modes: **`fit`**, **`fill`**, **`scale`**, **`pad`**.
4. **Iconography:** Use **Google Material Symbols Outlined** (`material-symbols-outlined`) across all UI views (overrides `PRD.md` Section 7.2's `lucide-react` proposal).
5. **Settings & Workspace Topbar Scope:** Settings supports ONLY **`displayName`**, **read-only `email`**, **read-only Google `avatarUrl`**, **Logout**, and **Logout All Devices** (`allDevices: true`). Remove **`Change Photo`**, export defaults, EXIF metadata toggle, email credit alerts, **`Delete Workspace`**, sticky topbar **notifications bell**, and sticky topbar **global search**. Keep image search exclusively inside **My Images**.
6. **Image Filters Controls & Export:** Support all **8 filters** (`grayscale`, `sepia`, `brightness`, `contrast`, `saturation`, `blur`, `sharpen`, `vignette`), each with an **intensity control or toggle**, **per-filter reset**, **`Reset All`**, and a **single `"Save & Download"`** button executing history save + file download together.
7. **Post-Login Navigation:** After Google OAuth completion (and auth-guard restoration), redirect **directly to `/dashboard` or the preserved `?redirect=` path** (omit the manual pause on Stitch's `pixlume_auth_success` welcome card).
8. **Configurable Plan & Proposed Commercial Pricing Defaults (`.env` — Final Commercial Price Pending Approval):**
   - Free plan configurable monthly credits (initial test default): **`5`** (`FREE_PLAN_MONTHLY_CREDITS=5`)
   - Pro plan configurable 30-day credits (initial test default): **`100`** (`PRO_PLAN_MONTHLY_CREDITS=100`)
   - **Proposed Pro 30-day price placeholder (UNPUBLISHED as a confirmed commercial price):** **`19900` paise (`₹199` INR, `PRO_PLAN_PRICE_PAISE=19900`, `PRO_PLAN_CURRENCY=INR`)**. Used strictly in local/staging test flows and kept completely configurable via `.env`; **MUST remain unpublished as a confirmed commercial price** (`PRO_CHECKOUT_ENABLED=false` / pricing marked unconfirmed in production) until explicit commercial approval.
9. **Development Sequence, Production Safety & Mandatory Technical Corrections:**
   - **Required Phase Sequence:** **Phase 1** Setup & Initialization -> **Phase 2** Complete Mock-Backed Frontend -> **Phase 3** Complete Independent Backend -> **Phase 4** Frontend-Backend Integration -> **Phase 5** Security Audit & Hardening -> **Phase 6** Functional, Integration, Responsive & Accessibility Testing -> **Phase 7** Staging & Production Deployment (Separate Environments/Databases) -> **Phase 8** Final Acceptance Verification.
   - **Production Mock Fail-Safe:** `VITE_USE_MOCK_API` is permitted ONLY in local dev / pre-backend frontend development (`Phase 2`). Production builds and production runtime **MUST reject `VITE_USE_MOCK_API=true` and fail safely** (build error / fatal config error screen) rather than silently displaying mock data.
   - **Non-Blocking Backend Startup & Graceful Shutdown:** `server.js` MUST bind and start the Express HTTP server (`app.listen()`) immediately without blocking on initial MongoDB connection success, initialize MongoDB connection asynchronously with retry/recovery, expose `GET /api/v1/health` independently of database readiness (`503` when DB unavailable, `200` when connected), and drain HTTP/workers/DB cleanly on `SIGINT`/`SIGTERM`.
   - **Database Architecture (`9` Collections) & Durable Recovery (`ProcessingOperation`):** Retain all 8 PRD collections plus **1 proposed technical addition: `ProcessingOperation` (`processing_operations`)** paired with a DB-backed recovery worker (`recoveryWorker.js`), while keeping `CreditTransaction` (`credit_transactions`) strictly an **immutable append-only audit ledger**. Signup provisioning and bidirectional subscription transitions (**exact 7-step Pro upgrade TX** + **exact 6-step Expired-Pro-to-Free TX**) execute in MongoDB ACID transactions (`withTransaction()`, tested on `MongoMemoryReplSet`) while preserving the single-active-subscription unique index.
   - **Durable Razorpay Webhooks & Bidirectional Sync:** Verify raw-body HMAC, read `x-razorpay-event-id`, atomically deduplicate and persist a durable `WebhookEvent` receipt (`processingStatus: 'received'`) **before returning `200 OK`**, recover pending/interrupted webhook events via `recoveryWorker.js` (never relying solely on Razorpay webhook delivery retries), and enforce business-level payment fulfillment idempotency. Unified `syncSubscriptionAndCredits` runs before balance reads and every debit.
   - **Security, Git & Testing Guarantees:** Configurable **`1000` req / 15 min** global rate limiter + strict Auth/Transform/AI limiters; **CSRF protection** + **safe multi-tab token refresh coordination**; `.env.example` stays trackable in Git; separate Staging and Production environments/databases; tests must pass cleanly without imposing an artificial **100% code coverage** requirement.
10. **ClearBackdrop AI Contract (Verified Specs vs. Internal Pixlume Optimizations):**
    - **Verified Endpoint:** `POST https://clearbackdrop.com/api/v1/remove-background` (**never use `www`**).
    - **Verified Auth & Request:** Header **`X-API-Key`**, body **`multipart/form-data`** with field name **`"image"`**.
    - **Verified Response:** Returns a **binary transparent PNG** output directly.
    - **Verified Limits & Shared Key Quota:** Provider maximum input file size is **`15 MB`**. Free API key quota is **`80 images/day` and `40 images/hour`** — this quota is **shared across all requests using the same backend `CLEARBACKDROP_API_KEY`** (shared across Pixlume users and any environments sharing that key).
    - **Internal Optimization (Pixlume Design Decision — NOT a Provider Requirement):** ClearBackdrop does **not** impose a documented `2500 px` pixel cap. Any longest-side downscale (e.g., `c_limit,w_2500,h_2500`, configurable via `CLEARBACKDROP_MAX_LONGEST_SIDE`) before calling ClearBackdrop is an optional **Pixlume internal optimization** for server latency/memory control and keeping returned PNGs within Cloudinary upload limits.
    - **Durable Credit Protection, Crash Recovery & `> 10 MB` Output Handling:** Every credit-consuming AI job writes a persistent `ProcessingOperation` state record before calling ClearBackdrop so `recoveryWorker.js` recovers process crashes after deduction, during provider call, after provider response before Cloudinary persistence, or during refund, plus duplicate retries. On HTTP **`429`** (including shared key quota exhaustion) or any failure, durably refund the user's credit via deterministic `refund:<opId>` append-only ledger entry and show a clear user-facing error message. Explicitly handle any returned **PNG result larger than `MAX_UPLOAD_SIZE_MB` (default `10 MB`)** **without losing the user's credit**.

---

## 1. Inspection Summary & Current Project State

### 1.1 Existing Workspace Inventory (Verified)

Inspection of `c:\Users\SARVADNYA\OneDrive\Desktop\SHERYIANS -COHORT-2.0\pixLume` confirms the repository is currently in pre-implementation state (no source code, `package.json`, or `node_modules` directories exist):

| Path | Size / Status | Purpose & Findings |
| :--- | :--- | :--- |
| [PRD.md](file:///c:/Users/SARVADNYA/OneDrive/Desktop/SHERYIANS%20-COHORT-2.0/pixLume/PRD.md) | 127,996 bytes (1,553 lines) | Primary source of truth for functional requirements, data schemas, API contracts, security, and MVP boundaries. |
| [design-preference/README.md](file:///c:/Users/SARVADNYA/OneDrive/Desktop/SHERYIANS%20-COHORT-2.0/pixLume/design-preference/README.md) | 0 bytes (empty) | Placeholder file; contains no instructions. |
| [pixlume_design_system.md](file:///c:/Users/SARVADNYA/OneDrive/Desktop/SHERYIANS%20-COHORT-2.0/pixLume/design-preference/stitch_pixlume_ai_image_editor/pixlume_design_system.md) | 10,007 bytes (262 lines) | Canonical Stitch design system ("Pixlume — Precision Dark Studio") defining colors, typography, spacing, shapes, motion, and voice. |
| [screen.png](file:///c:/Users/SARVADNYA/OneDrive/Desktop/SHERYIANS%20-COHORT-2.0/pixLume/design-preference/stitch_pixlume_ai_image_editor/screenshot_2026_12_12_233903_40c919.png/screen.png) | 339,046 bytes (PNG) | Split-screen authentication mockup screenshot (contains Magic Link UI — see Conflict `CNF-04`). |
| `design-preference/stitch_pixlume_ai_image_editor/*/code.html` | 14 HTML files | Extracted Stitch Tailwind CSS + HTML UI references for landing, 4 auth states, dashboard, 5 editing tools, gallery, billing, and settings. |

**Existing Implementation Status:**
- `package.json`, `.gitignore`, `.env*`, frontend React source files, and backend Express source files **do not exist yet**.
- `design-preference/stitch_pixlume_ai_image_editor/components/` (referenced via `@components/*` inside `pixlume_design_system.md` lines 252–262) **does not exist** in the workspace; component patterns must be extracted directly from the `data-component-id` blocks in the 14 `code.html` files.

### 1.2 Confirmed Technology Stack & Constraints

| Layer | Confirmed Technology | Constraints & Notes |
| :--- | :--- | :--- |
| **Frontend** | React.js (JavaScript) + Vite + Tailwind CSS | **Preserve React.js (JavaScript)** — do NOT replace with Next.js or introduce TypeScript. Uses **React Router**, **Axios**, and **Material Symbols Outlined**. |
| **Backend** | Node.js + Express.js | REST API architecture. Do NOT introduce Redis, Docker, or unrelated runtimes without explicit justification. |
| **Database** | MongoDB Atlas + Mongoose | Cloud replica-set database with Mongoose ODM schemas, indexes, and multi-document transactions. Separate Staging & Production DBs. |
| **Authentication** | Google OAuth 2.0 + JWT | Passwordless Google OAuth only + Access/Refresh JWT strategy + CSRF protection + multi-tab refresh coordination. |
| **Image Storage** | Cloudinary | Signed direct uploads and durable asset storage; Free-plan configurable defaults `10 MB` & `25 MP` (**actual Cloudinary account-tier confirmation pending**; overrides PRD `20 MB` for MVP); server enforces limits authoritatively via Cloudinary Resource API and destroys violating uploads. |
| **Image Processing** | Cloudinary Transformations | Used for Resize, Compress, Filters, and Format Conversion. |
| **AI Background Removal** | ClearBackdrop API | Server-side proxy only: verified `POST https://clearbackdrop.com/api/v1/remove-background` (non-`www`), `X-API-Key`, `multipart/form-data` `"image"`, binary PNG output, verified `15 MB` input & `80/day` + `40/hour` free-key quota shared across requests using the same key (optional `<= 2500 px` downscale is a Pixlume internal optimization). |
| **Payment Gateway** | Razorpay (Test Mode in Dev/Staging) | One-time Orders API + Checkout (30-day Manual Monthly Renewal; no Razorpay Subscriptions API in MVP); Test Mode strictly restricted to Local Dev & Staging (`APP_ENV !== 'production'`); `₹199` (`19900` paise) is a test placeholder and **remains unpublished as a confirmed commercial price** until explicitly approved. |
| **Deployment & VCS** | Vercel (FE) + Render (BE) + Git/GitHub | Separate Staging and Production deployments; `.env.example` remains tracked in Git. |

### 1.3 Proposed Supporting Packages (Not Pre-Installed)

Because the repository contains no `package.json`, the following ecosystem packages are **proposed** strictly to implement the confirmed stack safely:

| Scope | Proposed Package | Purpose |
| :--- | :--- | :--- |
| **Frontend (Proposed)** | `vite`, `@vitejs/plugin-react` | Modern React build tool and local dev server (`VITE_*` env prefix). |
| | `react-router-dom` | Implements PRD sitemap routing and `ProtectedRoute` navigation. |
| | `axios` | HTTP client, upload progress events, cancellation, CSRF headers, and multi-tab refresh interceptors. |
| | `@react-oauth/google` | Official React wrapper for Google OAuth authorization code flow. |
| | `tailwindcss`, `postcss`, `autoprefixer` | Build-time Tailwind CSS compilation using Stitch design tokens. |
| **Frontend Testing (Proposed)** | `vitest`, `@testing-library/react`, `@testing-library/jest-dom` | Unit/component and mock-flow verification (no artificial 100% coverage rule). |
| **Backend (Proposed)** | `dotenv` | Local/staging environment variable loading. |
| | `cors`, `helmet`, `cookie-parser`, `express-rate-limit` | Origin restriction, HTTP security headers, `HttpOnly` cookie parsing, and tiered rate limiting (`1000/15m` global + strict route limiters). |
| | `zod` | Strict request body/query/params schema validation (per PRD Section 18.7). |
| | `jsonwebtoken`, `google-auth-library` | JWT signing/verification and Google OAuth code/ID-token verification. |
| | `cloudinary`, `razorpay` | Official Node SDKs for Cloudinary signed uploads/transforms/admin checks and Razorpay Orders. |
| | Node built-ins (`crypto`, `fetch`, `FormData`, `Blob`) | UUID generation, timing-safe HMAC/SHA-256, and ClearBackdrop `multipart/form-data` `"image"` proxy without extra HTTP packages. |
| **Backend Testing (Proposed)** | `vitest` (or `jest`), `supertest`, `mongodb-memory-server` (`MongoMemoryReplSet`) | API integration, CSRF/security boundary, idempotency, and ACID multi-document transaction tests. |

---

## 2. Source Conflicts, Missing Assets & Unresolved Decisions

Before implementing code across phases, all discrepancies across `PRD.md`, `design-preference/`, and Approved Decisions are explicitly tracked here (`PRD.md` and `design-preference/` remain unmodified):

### 2.1 Documented Conflicts

| ID | Conflict Area | `PRD.md` Position | Design Reference / Brand Position | Resolution / Decision |
| :--- | :--- | :--- | :--- | :--- |
| **CNF-01** | **Color Palette & Visual Style** | PRD Section 12.1 specifies Deep Indigo (`#1E1B4B`), Electric Violet (`#7C3AED`), Soft Blue (`#38BDF8`), light surfaces (`#F8FAFC`), and glassmorphic navbar (`Section 11.3`). | `pixlume_design_system.md`, all 14 Stitch `code.html` screens, `screen.png`, and Brand Direction mandate **Neon Lime (`#D5FF40`)**, **Almost Black (`#0F0F0F`)**, **Charcoal (`#1A1A1A`)**, **Dark Surface (`#202020`)**, **Muted Grey (`#C0C2B8`)**, **White (`#FFFFFF`)**, NO purple/blue/pink, NO backdrop-blur/glassmorphism. | **Resolved for MVP (Design System Approved):** Neon Lime + Dark Studio design system is approved for MVP. `PRD.md` Section 12.1 conflict remains documented (`PRD.md` left unmodified). |
| **CNF-02** | **Typography & Icons** | PRD Section 12.1 proposes `Plus Jakarta Sans` / `Inter` + `JetBrains Mono`; Section 7.2 proposes `lucide-react`. | `pixlume_design_system.md` & all Stitch HTML screens use **Poppins** + **Source Code Pro**, and **Material Symbols Outlined** (`material-symbols-outlined`). | **Resolved — Approved Decision #4:** Confirmed as **Poppins** + **Source Code Pro** + **Material Symbols Outlined** across all screens (`lucide-react` excluded for MVP). |
| **CNF-03** | **Light/Dark Theme Toggle** | PRD (`FR-AUTH-07`, `Section 13.1`, `Section 14.3`) includes `preferences.theme` (`light`/`dark`/`system`) and topbar theme toggle. | `pixlume_design_system.md` & all 14 Stitch HTML files are strictly dark-first (`#0F0F0F`) with **no theme switcher** in topbar or Settings. | **Resolved — Approved (Dark-Only MVP):** No Light/Dark theme toggle in MVP; `light`/`system` theme options removed from MVP API/UI while keeping CSS tokens & `preferences` extensible for future Light Mode. |
| **CNF-04** | **Auth Screen Variant (`screen.png` vs `code.html` vs PRD)** | PRD Section 16.1 & 24 explicitly restrict auth to **Google OAuth only** and exclude Magic Links / Email login from MVP. | `pixlume_authentication/code.html` matches PRD (single centered card, Google OAuth only). `screen.png` shows a 2-column split screen with **Work Email + "Send Magic Link"**. | **Resolved by PRD Priority:** Do **not** implement Magic Link / Email input from `screen.png`; follow `pixlume_authentication/code.html` + `pixlume_auth_{loading,error}/code.html` (with direct redirect per `CNF-12`). |
| **CNF-05** | **Max Upload Limit (PRD `20 MB` vs Stitch `25 MB` vs Free-Plan `10 MB` + `25 MP`)** | PRD (`FR-UPL-02`, `Section 19.2`) sets initial configurable upload cap to **20 MB** (`MAX_UPLOAD_SIZE_MB=20`) with no megapixel limit. | `pixlume_ai_background_remover/code.html` line 373 displays *"Max size 25 MB"*. | **Partially Resolved — Pending Cloudinary Account-Tier Confirmation (MVP Override Documented):** Configurable initial defaults are **`10 MB`** (`MAX_UPLOAD_SIZE_MB=10`) **AND** **`25 MP`** (`MAX_UPLOAD_MEGAPIXELS=25`) reflecting **Cloudinary Free-plan limits** (**actual Cloudinary account-tier confirmation remains pending**). Frontend checks are preliminary only; `POST /images` enforces authoritative Cloudinary Resource API limits and destroys exceeding assets. Explicitly **overrides `PRD.md`'s original `20 MB` requirement** for MVP without modifying `PRD.md`. |
| **CNF-06** | **Demo Numbers, Unpublished Proposed Pro Pricing, Staging Test Mode & Storage Quota** | PRD (`FR-PAY-01`, Section 22.1) requires configurable plan pricing & credit allowances. PRD has no `500 MB` quota or `Yearly` billing interval. | Stitch files display sample values: `48 / 50` credits, `$0 / month`, `18.4 MB / 500 MB used`, `500 MB workspace image storage`, and `Monthly / Yearly` toggle. | **Partially Resolved (`Proposed ₹199 Unpublished Until Commercial Approval`):** (1) **Billing:** One-time 30-day Pro via Razorpay Orders (Manual Monthly Renewal — omit `Monthly / Yearly`; bidirectional 7-step upgrade TX & 6-step expiry-to-Free TX; Razorpay Test Mode restricted to Local Dev & Staging). (2) **Storage:** Display actual `storageUsedBytes` without any `500 MB` quota. (3) **Configurable Pricing & Credits:** Env defaults: Free **`5` credits**, Pro **`100` credits**, test placeholder **`19900` paise (`₹199` INR)** — **unpublished as a confirmed commercial price** until explicit commercial approval. |
| **CNF-07** | **Settings & Topbar Controls** | PRD `PATCH /users/profile` covers `displayName` and `preferences`; no custom avatar upload, export defaults, EXIF, email alerts, account delete, or notifications bell APIs. | `pixlume_settings/code.html` renders **Change Photo**, **Default Output Format**, **Compression Quality**, **Preserve EXIF Metadata**, **Email Credit Alerts**, and **Delete Workspace**. Workspace topbars show **Notifications bell** & **Global Search**. | **Resolved — Approved Decision #5:** Settings keeps ONLY `displayName`, read-only `email`, read-only Google `avatarUrl`, Logout, and Logout All Devices. Remove `Change Photo`, export defaults, EXIF toggle, email alerts, `Delete Workspace`, topbar notifications bell, and topbar global search. Keep search exclusively in **My Images**. |
| **CNF-08** | **Image Resizer Presets & Crop Modes** | PRD `FR-RSZ-03/04` lists IG Square (`1080×1080`), IG Portrait (`1080×1350`), IG Story (`1080×1920`), YT Thumbnail (`1280×720`), Custom, `fit`/`fill`/`scale`/`pad`, and `16–8000` (no pixel area cap). | `pixlume_image_resizer/code.html` lists IG Post (`1080×1080`), IG Story (`1080×1920`), YT Thumbnail (`1280×720`), **HD (`1920×1080`)**, and Custom; omits IG Portrait and `cropMode`. | **Resolved — Approved Decision #3:** Enforce `width` & `height` **`16–8000`** AND **`width × height <= 25,000,000`**. Include all 6 presets (`1080×1080`, `1080×1350`, `1080×1920`, `1280×720`, `1920×1080` with **`"hd"`** added to enum, and `custom`) plus crop modes **`fit`**, **`fill`**, **`scale`**, **`pad`**. |
| **CNF-09** | **Image Filters Controls & Save Flow** | PRD `FR-FLT-01` defines 8 adjustable filters + individual/all reset + Save to History. | `pixlume_image_filters/code.html` splits 4 chips + 4 sliders, `Hold for Original`, `Download Image`, and `Reset Filters` (no explicit Save button). | **Resolved — Approved Decision #6:** Provide intensity controls or toggles for **all 8 filters**, **per-filter reset**, **`Reset All`**, and **one `"Save & Download"` button** executing save-to-history + file download together. |
| **CNF-10** | **My Images Filter Chips & Re-Edit Action** | PRD `FR-HIS-03/04` requires filtering all types (incl. Uploads & Filtered), sorting, search, and re-edit launch (`?imageId=`). | `pixlume_my_images/code.html` omits `Uploads` and `Filtered` chips (Card 5 mismatch) and shows only `Download` + `Delete`. | **Implementation Fix (Phase 2 & 4):** Add `Uploads` and `Filtered` filter chips, retain My Images search/sort bar, and add an `Edit` action menu on each card to open tools via `?imageId=`. |
| **CNF-11** | **Billing Page Tables, Renewal & Cancellation** | PRD `FR-PAY-07` requires Payment History & Credit Activity; PRD Sec. 13.4/14.7 include `POST /subscriptions/cancel` & `cancelAtPeriodEnd`. | `pixlume_billing/code.html` shows Credit Activity only, lacks Payment History and expiry controls. | **Resolved — Approved (Manual Monthly Renewal):** Omit `/subscriptions/cancel` & `cancelAtPeriodEnd`; expired Pro automatically reverts to active Free + Free allowance; display Pro expiry date, manual renew CTA, and both **Payment History** & **Credit Activity** tables. |
| **CNF-12** | **Auth Success Intermediate Screen** | PRD Section 10.1 redirects authenticated users directly to `/dashboard` (or `?redirect=`). | `pixlume_auth_success/code.html` shows a "Welcome to Pixlume, Maya" card with a `Go to Dashboard` button. | **Resolved — Approved Decision #7:** Redirect immediately after Google OAuth completion to **`/dashboard`** or preserved **`?redirect=`** (bypass `pixlume_auth_success` pause). |

### 2.2 Missing Design Assets, Stitch Adjustments & Open Clarifications

- **Missing Stitch HTML Screens (Designed in Phase 2 using `pixlume_design_system.md` tokens):**
  1. Standalone `/pricing` public page (compose Pricing + FAQ sections from `pixlume_landing_page/code.html` inside the public layout).
  2. `/about` page (Company/Mission/Tech overview).
  3. `/privacy` (Privacy Policy) & `/terms` (Terms and Conditions) legal pages.
  4. `*` (404 Not Found page).
  5. Shared **Upload Dropzone Modal/Panel** for Resizer, Compressor, Filters, Converter, and My Images (currently only `pixlume_ai_background_remover/code.html` renders `#view-upload`).
  6. **Delete Confirmation Modal** (for My Images), **Razorpay Payment Status Modal**, and **Insufficient Credits Modal**.
- **Missing `@components/*.html` Sticker Sheets:** Referenced by `pixlume_design_system.md` lines 252–262; absent from `design-preference/`. Extract base UI primitives directly from the 14 `code.html` files.
- **External Demo Images in Stitch HTML:** Replace `lh3.googleusercontent.com/aida/...` URLs and the 600 KB inline base64 PNG (`pixlume_landing_page/code.html` line 258) with clean local assets in `client/src/assets/` during Phase 2.
- **Stitch Reference Adjustments Applied in Phase 2:**
  - `pixlume_ai_background_remover/code.html` line 373 (`Max size 25 MB`) -> render dynamically from configured client limits (Free-plan defaults `Max size 10 MB · Max 25 MP`, subject to account-tier confirmation).
  - All 9 workspace Stitch HTML topbars -> remove **Notifications bell** and **Global Search** input (`CNF-07`); keep search inside **My Images** only.
  - `pixlume_settings/code.html` -> remove `Change Photo`, Default Output Format, Compression Quality, `Preserve EXIF Metadata`, `Email Credit Alerts`, and `Delete Workspace`; keep `displayName`, read-only `email`, Google avatar display, Logout, and Logout All Devices (`CNF-07`).
  - `pixlume_auth_success/code.html` -> bypassed by immediate post-login redirect (`CNF-12`).
  - `pixlume_landing_page/code.html` lines 550–553 (`Monthly / Yearly` toggle), `pixlume_billing/code.html` line 291 (`500 MB workspace image storage`), and `pixlume_my_images/code.html` line 267 (`18.4 MB / 500 MB used`) -> reflect configurable 30-day one-time Pro (Free `5` credits; Pro `100` credits; test placeholder `19900` paise / `₹199` INR strictly unpublished as a confirmed commercial price until approved) and actual storage usage without fixed `500 MB` quota.
- **Open Architectural Clarifications Flagged Before Implementation:**
  1. **Commercial Pro Plan Price Unpublished (`CNF-06`):** `19900` paise (`₹199` INR) is a **proposed configurable test placeholder only** and **must remain unpublished as a confirmed commercial price** (`PRO_CHECKOUT_ENABLED=false` in production / UI shows pending status) until explicitly approved.
  2. **Cloudinary Account-Tier Confirmation Pending (`CNF-05`):** Initial `10 MB` & `25 MP` defaults reflect **Cloudinary Free-plan limits**, with **actual Cloudinary account-tier confirmation still pending**. Once confirmed, keep `MAX_UPLOAD_*` / `VITE_MAX_UPLOAD_*` aligned, with backend Resource API verification as sole authority (preserving the documented MVP override vs. `PRD.md`'s original `20 MB`).
  3. **ClearBackdrop Output PNG `> 10 MB` Strategy (`RSK-02`):** ClearBackdrop accepts up to **`15 MB`** inputs and returns **binary transparent PNG** outputs. Pixlume optionally pre-downscales inputs (`<= 2500 px` longest side) as an **internal Pixlume optimization** (not a ClearBackdrop provider cap), yet dense PNG outputs can still exceed Cloudinary's `10 MB` Free cap. Phase 3 guarantees zero credit loss via durable `ProcessingOperation` state + `recoveryWorker` + immutable `refund:<opId>` ledger entry (`OUTPUT_EXCEEDS_STORAGE_LIMIT`). Confirm prior to Phase 3 whether to keep reject-and-refund vs. stream temporary client download / add an optional PNG optimizer (`sharp`).
  4. **ClearBackdrop Shared Key Quota Across Environments:** ClearBackdrop's verified Free key limits (`80 images/day`, `40 images/hour`) are **shared across all requests using the same backend `CLEARBACKDROP_API_KEY`** (shared across all users and any environments reusing that key). Recommend isolated API keys per environment or upgraded quota prior to scaling.
  5. **Pro Billing in Production vs. Staging (`RSK-06`):** Because Razorpay Test Mode (`rzp_test_*`) is restricted to **Local Dev & Staging**, Phase 7 Production requires either activated live Razorpay merchant credentials (`rzp_live_*`) + approved commercial price OR disables live Pro purchases (`PRO_CHECKOUT_ENABLED=false`) until KYC & final pricing are approved.
  6. **Pro Expiry Subscription Transition History:** Confirm keeping immutable billing audit history by marking expired Pro doc `status: 'expired'` and inserting a new `active` `free` `Subscription` inside a MongoDB transaction (`plan_downgrade_expiry` ledger type) rather than mutating the Pro record in-place.
  7. **Razorpay Staging Webhook Verification:** Verify Razorpay Test Dashboard Staging webhook subscriptions (`payment.captured`, `order.paid`, `payment.failed`) and confirm `x-razorpay-event-id` durable receipt + `recoveryWorker` replay prior to Phase 4/7 testing.

---

## 3. Architecture, Frozen API Contracts & Technical Planning

### 3.1 Proposed Project Architecture

Pixlume uses a decoupled two-tier SPA + REST API architecture that supports independent Frontend (Phase 2, mock-backed) and Backend (Phase 3) development joined in Phase 4 over frozen contracts:

```mermaid
flowchart LR
    Browser["User Browser (React SPA + Tailwind CSS on Vercel)"] -->|"REST JSON + Bearer JWT + X-CSRF-Token + HttpOnly Cookie"| API["Express.js REST API (Node.js on Render)"]
    Browser -->|"Phase 2 Dev/Mock Only (VITE_USE_MOCK_API banned in Prod)"| Browser
    Browser -->|"Direct Signed Upload (Free-Plan Defaults 10 MB / 25 MP; Tier Pending)"| Cloudinary["Cloudinary (Media Storage, CDN & Transforms)"]
    Browser -->|"Razorpay Checkout Modal (Test Mode in Dev/Staging Only)"| Razorpay["Razorpay Gateway"]

    API -->|"Mongoose ODM / TLS (Transactions)"| Mongo["MongoDB Atlas (Separate Staging & Prod DBs)"]
    API -->|"OAuth Code Exchange & Token Verify"| Google["Google OAuth 2.0"]
    API -->|"Upload Sign, Asset Verify, Materialize, Delete"| Cloudinary
    API -->|"Server-Side AI Proxy (X-API-Key, Internal Optimization Opt.)"| ClearBackdrop["ClearBackdrop API (/api/v1/remove-background)"]
    API -->|"Orders API & HMAC Verify"| Razorpay
    Razorpay -->|"Signed Async Webhooks (Raw Body)"| API
```

**Key Architectural Decisions:**
1. **Contract-First Frontend Independence + Production Mock Guard:** Frozen REST API contracts (Section 3.7) are defined in Phase 1 so React pages in Phase 2 run completely against deterministic mock adapters (`VITE_USE_MOCK_API=true`). Production builds and production runtime **explicitly forbid `VITE_USE_MOCK_API=true`** and fail safely rather than silently rendering mock data.
2. **Non-Blocking Startup & Authoritative Resource Verification:** Express HTTP server (`app.listen()`) binds immediately without awaiting DB boot so `/api/v1/health` reports `503` whenever MongoDB is disconnected, while `initDBConnectionWithRetry()` reconnects asynchronously. Direct Client-to-Cloudinary signed uploads use Free-plan `10 MB` / `25 MP` configurable defaults (**Cloudinary tier confirmation pending**), treating client dimensions as preliminary hints only — `POST /images` validates actual bytes/pixels via Cloudinary Resource API and destroys violating assets.
3. **Server-Side Durable Operation Recovery & Billing Authority:** React never commits database assets, AI cutouts, or plan upgrades on client claims alone. AI removal runs against persisted `ProcessingOperation` state + `recoveryWorker.js`, and Razorpay webhooks persist durable `x-razorpay-event-id` `WebhookEvent` receipts before returning `200 OK`.

### 3.2 Frontend Architecture (`client/` — `[PROPOSED]`)

```text
client/
├── .env.example                      # Tracked in Git (placeholders only; includes VITE_USE_MOCK_API)
├── index.html                        # Google Fonts (Poppins, Source Code Pro, Material Symbols Outlined)
├── package.json                      # Proposed React/Vite/Tailwind/Router/Axios/OAuth dependencies
├── tailwind.config.js                # Exact Stitch Design System tokens
├── postcss.config.js
└── src/
    ├── main.jsx                      # App root mount + GoogleOAuthProvider + AuthProvider
    ├── App.jsx                       # Route tree definition
    ├── index.css                     # Tailwind directives + checkerboard utilities + tabular-nums helpers
    ├── assets/                       # Local extracted landing/demo assets
    ├── config/
    │   └── env.js                    # Validates VITE_* vars, synced preliminary upload limits (10 MB / 25 MP Free defaults), ABORTS if PROD && VITE_USE_MOCK_API === 'true'
    ├── context/
    │   └── AuthContext.jsx           # In-memory accessToken, BroadcastChannel + Web Lock multi-tab sync, silent hydration
    ├── services/
    │   ├── apiClient.js              # Axios (withCredentials: true), X-CSRF-Token, multi-tab refresh lock, fail-closed mock guard in Prod
    │   ├── mocks/                    # Phase 2 stateful deterministic mock adapters (excluded from Production builds)
    │   │   ├── mockStore.js          # Simulated user/credits/images/payments/transactions state
    │   │   ├── mockAuthAdapter.js
    │   │   ├── mockImageAdapter.js   # Simulates preliminary upload limits, preview transforms, ClearBackdrop PNG cutout, My Images
    │   │   └── mockBillingAdapter.js # Dev/Staging test mock (Free 5 / Pro 100 / unpublished test placeholder 19900 paise, 30-day expiry)
    │   ├── authService.js            # /auth/google, /auth/refresh, /auth/logout, /auth/me, /auth/csrf
    │   ├── userService.js            # /users/profile, /dashboard/summary
    │   ├── imageService.js           # /images/upload-signature, Cloudinary upload, /images GET/POST/DELETE/download
    │   ├── transformService.js       # /transforms/resize, /compress, /filters, /convert
    │   ├── aiService.js              # /ai/remove-background
    │   └── billingService.js         # /subscriptions/*, /payments/*, /credits/*
    ├── hooks/
    │   ├── useImageUpload.js         # Preliminary UX validation (MIME, byte check, async natural dim pixel check; NOT authoritative), ObjectURL cleanup, AbortController
    │   ├── useDebouncedValue.js      # 300ms debounce for slider previews
    │   └── useRequireAuth.js
    ├── components/
    │   ├── ui/                       # Button, Badge, Card, Input, Switch, Modal, ConfirmModal, Skeleton, Toast, EmptyState, ErrorAlert
    │   ├── layout/
    │   │   ├── PublicNavbar.jsx
    │   │   ├── PublicFooter.jsx
    │   │   ├── AppShell.jsx          # 260px sidebar + mobile drawer + sticky topbar (credits pill, breadcrumb, avatar menu; NO search/notifications bell)
    │   │   └── ProtectedRoute.jsx    # Preserves ?redirect= and redirects directly post-login
    │   └── editor/
    │       ├── ImageUploader.jsx     # Drag-and-drop + browse + My Images picker
    │       ├── BeforeAfterSlider.jsx # Draggable + keyboard-accessible comparison slider
    │       └── ToolWorkspaceHeader.jsx
    └── pages/
        ├── public/                   # LandingPage, LoginPage, PricingPage, AboutPage, PrivacyPage, TermsPage, NotFoundPage
        └── app/                      # DashboardPage, BackgroundRemoverPage, ResizerPage, CompressorPage,
                                      # FiltersPage, ConverterPage, MyImagesPage, BillingPage, SettingsPage
```

### 3.3 Backend Architecture (`server/` — `[PROPOSED]`)

```text
server/
├── .env.example                      # Tracked in Git (placeholders only; dev/staging/prod variables)
├── package.json                      # Proposed Node/Express/Mongoose/SDK dependencies
└── src/
    ├── server.js                     # Non-blocking boot: validateEnv() -> app.listen() -> initDBWithRetry() + startRecoveryWorker(); SIGINT/SIGTERM graceful shutdown
    ├── app.js                        # trust proxy -> GET /health (DB-independent) -> webhook raw route -> helmet/cors/cookies -> rateLimiters -> csrfMiddleware -> json -> dbReadyMiddleware -> routes -> errorHandler
    ├── config/
    │   ├── env.js                    # Fail-fast Zod validation; forbids rzp_test_* when APP_ENV === 'production'
    │   ├── db.js                     # Non-blocking MongoDB Atlas replica-set initializer, exponential retry/reconnect listeners & bounded /health ping
    │   ├── cloudinary.js             # Configured Cloudinary v2 SDK instance
    │   └── plans.js                  # Configurable Free (5) / Pro (100, unpublished test placeholder 19900 INR paise) & credit costs
    ├── middleware/
    │   ├── dbReadyMiddleware.js      # Fails fast with 503 DB_UNAVAILABLE on DB-backed API routes when MongoDB is disconnected
    │   ├── authMiddleware.js         # Verifies Bearer Access JWT, attaches req.user, checks accountStatus === 'active'
    │   ├── csrfMiddleware.js         # Double-submit X-CSRF-Token + strict Origin validation on cookie-authenticated routes
    │   ├── validateMiddleware.js     # Generic Zod validator for req.body, req.query, req.params
    │   ├── rateLimiters.js           # Configurable 1000/15m global limiter + stricter auth, upload/transform, and AI limiters
    │   └── errorHandler.js           # Maps Zod/Mongoose/AppError to { success: false, error: { code, message } }
    ├── models/                       # 9 collections (8 PRD + 1 proposed ProcessingOperation): User, RefreshToken, Image, Subscription, Payment, UsageCredit, CreditTransaction, WebhookEvent, ProcessingOperation
    ├── workers/
    │   └── recoveryWorker.js         # DB-backed lease sweep recovering interrupted ProcessingOperation states & stalled/pending WebhookEvents
    ├── services/
    │   ├── authService.js            # Google code exchange, token rotation + family reuse revoke, TX signup provisioning
    │   ├── creditService.js          # Unified syncSubscriptionAndCredits (6-step expiry downgrade TX), atomic $gte debit + immutable ledger refund
    │   ├── cloudinaryService.js      # Upload signatures, authoritative Resource API verify (destroys non-compliant uploads), optional internal downscale, transform materialization
    │   ├── clearBackdropService.js   # Proxy to POST https://clearbackdrop.com/api/v1/remove-background (X-API-Key, multipart "image", binary PNG)
    │   ├── transformService.js       # Resize (16-8000, <= 25 MP, "hd", 4 crops), Compress, 8 Filters, Convert
    │   ├── imageService.js           # Ownership-scoped GET /images, GET /images/:id, download URL, delete orchestration
    │   └── razorpayService.js        # One-time Orders API, timingSafeEqual HMAC, x-razorpay-event-id durable receipt, 7-step Pro upgrade TX
    ├── controllers/                  # Thin HTTP handlers (health, auth, user, image, ai, transform, subscription, payment, credit)
    ├── routes/                       # /api/v1/{health,auth,users,dashboard,images,ai,transforms,subscriptions,payments,credits}
    └── validators/                   # Zod schemas per module
```

### 3.4 Database Planning (MongoDB Atlas & Mongoose)

Based on `PRD.md` Section 13 + Approved Decisions + Durable Recovery Architecture, Pixlume uses **9 collections** (**8 PRD core collections** + **1 proposed technical addition**: `processing_operations` / `ProcessingOperation`):

1. **`users` (`User`):** `googleId` (unique), `email` (unique, verified, read-only), `emailVerified`, `displayName`, `avatarUrl` (read-only Google avatar URL), `role`, `accountStatus`, `activeSubscriptionId` (ref `Subscription`), `preferences` (`theme` `'dark'` in MVP; `editorBackdrop` for AI canvas backdrop only — no `defaultExportFormat`, EXIF, or email-alert fields), `lastLoginAt`, timestamps.
2. **`refresh_tokens` (`RefreshToken`):** `userId` (ref `User`), `tokenHash` (unique SHA-256), `familyId`, `expiresAt` (TTL index `expireAfterSeconds: 0`), `revokedAt`, `revokedReason`, `replacedByTokenId`, `userAgent`, `ipAddressHash`, timestamps.
3. **`images` (`Image`):** `ownerId` (ref `User`), `parentImageId` (self-ref `Image`), `assetRole` (`original` | `processed`), `processingType` (`upload` | `background_removal` | `resize` | `compress` | `filter` | `format_convert`), `originalFilename`, `cloudinaryPublicId` (unique, user-folder-scoped), `secureUrl`, `thumbnailUrl`, `format`, `mimeType`, `bytes` (verified via Cloudinary Resource API; `<= MAX_UPLOAD_SIZE_BYTES`), `width`, `height` (`width * height <= MAX_UPLOAD_PIXELS`), `hasTransparency`, `transformationParams`, `aiProviderMeta`, `status` (`ready` | `deleted`), `deletedAt`, timestamps. Compute actual `storageUsedBytes` via aggregation over `status: 'ready'` docs — **no quota field**.
4. **`subscriptions` (`Subscription`):** `userId` (ref `User`), `planCode` (`free` | `pro`), `status` (`active` | `expired`), `currentPeriodStart`, `currentPeriodEnd` (`currentPeriodStart + 30 days` for Pro; `null` for baseline Free), `lastPaymentId` (ref `Payment`), timestamps. Partial unique index `{ userId: 1 }` on `status: 'active'`. *(No `cancelAtPeriodEnd`, `cancelledAt`, or recurring states).*
5. **`payments` (`Payment`):** `userId` (ref `User`), `subscriptionId` (ref `Subscription`), `planCode` (`'pro'`), `grantedPeriodDays` (`30`), `periodStart` / `periodEnd`, `amountPaise` (configured from `PRO_PLAN_PRICE_PAISE`, proposed unpublished test placeholder `19900` INR), `currency` (`INR`), `provider` (`razorpay`), `environmentMode` (`test` | `live`), `razorpayOrderId` (unique), `razorpayPaymentId` (unique sparse), `clientSignatureVerified`, `webhookVerified`, `creditsGranted` (`>= 0`, default `0`), `creditsGrantedAt`, `status` (`created` | `attempted` | `captured` | `failed` | `refunded`), `receiptNumber` (unique), `failureReason`, timestamps.
6. **`usage_credits` (`UsageCredit`):** `userId` (unique ref `User`), `planCode`, `availableCredits` (`>= 0`; defaults Free `5`, Pro `100`), `monthlyAllowance`, `usedCreditsThisPeriod`, `lifetimeCreditsUsed`, `totalUploadsCount`, `totalEditsCount`, `totalBgRemovalsCount`, `periodStart`, `periodEnd`, timestamps. *(No storage quota field).*
7. **`credit_transactions` (`CreditTransaction` — Strictly Immutable Audit Ledger):** Append-only ledger (`userId`, `imageId`, `paymentId`, `operationId` optional ref, `type`: `'signup_grant' | 'monthly_reset' | 'plan_upgrade' | 'plan_downgrade_expiry' | 'debit' | 'refund_on_failure'`, `operation`, `amount`, `balanceAfter`, `idempotencyKey` unique sparse, `description`, `createdAt`). Documents MUST NEVER be mutated or deleted; failures insert compensating `'refund_on_failure'` entries.
8. **`webhook_events` (`WebhookEvent`):** Durable Razorpay event receipt & recovery store (`provider`: `'razorpay'`, `eventId` from `x-razorpay-event-id` — compound unique index `{ provider: 1, eventId: 1 }`, `eventType`, `razorpayOrderId`, `razorpayPaymentId`, `rawBodyHash`, `payloadSnapshot`, `signatureVerified`, `processingStatus`: `'received' | 'processing' | 'processed' | 'failed_retryable' | 'failed_terminal'`, `attemptCount`, `leaseOwner`, `leaseExpiresAt`, `nextAttemptAt`, `errorMessage`, `processedAt`, timestamps). Persisted in `'received'` **before** acknowledging `200 OK`, enabling `recoveryWorker.js` recovery without relying only on Razorpay retries.
9. **`processing_operations` (`ProcessingOperation` — `[PROPOSED TECHNICAL ADDITION]`):** Durable state machine for credit-backed async/external AI operations (`operationId` unique UUID, `userId`, `sourceImageId`, `requestKey` — compound unique index `{ userId: 1, requestKey: 1 }`, `operationType`: `'background_removal'`, `creditCost`, `debitTransactionId`, `refundTransactionId`, `processedPublicId` deterministic path, `resultImageId`, `status`: `'initiated' | 'credit_deducted' | 'provider_called' | 'provider_completed' | 'cloudinary_persisted' | 'completed' | 'refund_pending' | 'refunded' | 'failed_terminal'`, `leaseOwner`, `leaseExpiresAt`, `attemptCount`, `nextAttemptAt`, `failureCode`, `failureMessage`, `completedAt`, timestamps).

**ACID Transactions & Bidirectional Transitions (Executed via `withTransaction()` & Verified with `MongoMemoryReplSet`):**
- **First-Login Signup Provisioning:** Atomically inserts `User`, initial `active` `free` `Subscription`, `UsageCredit` (`5` credits), `User.activeSubscriptionId`, and `'signup_grant'` `CreditTransaction`.
- **Exact 7-Step Successful Pro Upgrade Transaction (`fulfillCapturedPayment`):**
  1. Verify captured Razorpay payment state/signature and claim payment idempotency atomically (`creditsGranted === 0`) inside the session so concurrent verify/webhook/worker runs execute fulfillment at most once.
  2. **Expire the existing active Free `Subscription` FIRST** (`status: 'active' -> 'expired'`, `currentPeriodEnd: now`), preserving the `{ userId: 1 }` partial `active` unique index.
  3. **Create the new active Pro `Subscription`** (`planCode: 'pro'`, `status: 'active'`, `currentPeriodStart: now`, `currentPeriodEnd: now + 30 days`, `lastPaymentId: payment._id`).
  4. **Update `User.activeSubscriptionId`** to the new Pro `Subscription._id`.
  5. **Update `UsageCredit`** to configured Pro allowance (`planCode: 'pro'`, `availableCredits: PRO_PLAN_MONTHLY_CREDITS`, `monthlyAllowance: PRO_PLAN_MONTHLY_CREDITS`, `usedCreditsThisPeriod: 0`, `periodStart`, `periodEnd`).
  6. **Create immutable `CreditTransaction` ledger entry** (`type: 'plan_upgrade'`, `paymentId`, `amount: PRO_PLAN_MONTHLY_CREDITS`, `balanceAfter`, `idempotencyKey: 'upgrade:' + payment._id`).
  7. **Link `Payment.subscriptionId`** to the new Pro `Subscription._id`, set `creditsGranted: PRO_PLAN_MONTHLY_CREDITS`, `creditsGrantedAt: now`, and `status: 'captured'`.
- **Exact 6-Step Expired-Pro-to-Free Downgrade Transaction (`syncSubscriptionAndCredits`):**
  1. Identify active Pro subscription where `currentPeriodEnd < now`.
  2. **Expire the active Pro `Subscription` FIRST** (`status: 'active' -> 'expired'`), preserving the `{ userId: 1 }` partial `active` unique index.
  3. **Create a new active Free `Subscription`** (`planCode: 'free'`, `status: 'active'`, `currentPeriodStart: now`, `currentPeriodEnd: null`, `lastPaymentId: null`).
  4. **Update `User.activeSubscriptionId`** to the new Free `Subscription._id`.
  5. **Reset `UsageCredit`** to configured Free allowance (`planCode: 'free'`, `availableCredits: FREE_PLAN_MONTHLY_CREDITS`, `monthlyAllowance: FREE_PLAN_MONTHLY_CREDITS`, `usedCreditsThisPeriod: 0`, `periodStart: now`, `periodEnd: now + 1 month`).
  6. **Create immutable `CreditTransaction` ledger entry** (`type: 'plan_downgrade_expiry'`, `amount: FREE_PLAN_MONTHLY_CREDITS`, `balanceAfter: FREE_PLAN_MONTHLY_CREDITS`, `idempotencyKey: 'expiry_downgrade:' + expiredProSub._id`).
- Backend automated tests use **`MongoMemoryReplSet`** to verify rollback semantics, single-active-subscription unique index integrity, and **both Free -> Pro upgrade and Expired Pro -> Free downgrade directions**.

### 3.5 Authentication, CSRF Protection & Safe Multi-Tab Token Refresh

- **Login Flow & Direct Redirect:** `@react-oauth/google` (`flow: 'auth-code'`) sends `code` to `POST /api/v1/auth/google`. Backend exchanges code (`GOOGLE_CLIENT_SECRET`), validates `email_verified === true`, transactionally provisions new users, issues Access JWT (`15m`, React memory ONLY) + sets `HttpOnly; Secure; SameSite` rotating Refresh Cookie (`pixlume_refresh_token`, path `/api/v1/auth`) + anti-CSRF token cookie (`pixlume_csrf_token`, non-HttpOnly `SameSite`). Client redirects **immediately to `/dashboard` or `?redirect=`**.
- **CSRF Protection:**
  1. `GET /api/v1/auth/csrf` (or cookie set on login/boot) issues a cryptographically random `pixlume_csrf_token` cookie; Axios automatically echoes it as the `X-CSRF-Token` header on all cookie-relying/mutating endpoints (`/auth/google`, `/auth/refresh`, `/auth/logout`, and `/api/v1/*` state changes).
  2. `csrfMiddleware` validates matching `pixlume_csrf_token` cookie == `X-CSRF-Token` header via `crypto.timingSafeEqual()`, plus strict `Origin`/`Referer` allowlist verification against `FRONTEND_URL`. (`POST /api/v1/payments/webhook` bypasses CSRF because it uses raw-body `X-Razorpay-Signature` HMAC).
- **Safe Multi-Tab Token Refresh Handling:**
  - Because Refresh Tokens rotate one-time per use with `familyId` reuse detection, two browser tabs refreshing concurrently with the old cookie would otherwise trigger a false `401 REFRESH_TOKEN_REUSED` and kill the user's session.
  - **Client Multi-Tab Coordination (`apiClient.js` + `AuthContext.jsx`):**
    1. All refresh attempts acquire a cross-tab exclusive lock using Web Locks API (`navigator.locks.request('pixlume_auth_refresh', ...)`, with a `localStorage` lock-key timestamp fallback for environments lacking `navigator.locks`).
    2. While inside the lock, if a sibling tab already completed a refresh milliseconds earlier (communicated via same-origin **`BroadcastChannel('pixlume_auth')`** keeping the refreshed Access Token strictly in JS memory, NEVER writing JWTs to `localStorage`/`sessionStorage`), the waiting tab receives `{ type: 'TOKEN_REFRESHED', accessToken }` and retries its queued API requests **without firing a redundant stale `/auth/refresh` call**.
    3. Logout (`SINGLE` or `ALL_DEVICES`) broadcasts `{ type: 'LOGGED_OUT' }` over `BroadcastChannel` so all open tabs clear in-memory auth state synchronously.

### 3.6 Image Upload and Processing Flow

| Stage | Client / Cloudinary Responsibility | Pixlume Backend Responsibility | ClearBackdrop API Responsibility |
| :--- | :--- | :--- | :--- |
| **1. Pre-Upload Validation (Preliminary Only)** | Client performs **preliminary UX checks** on MIME (`image/jpeg`, `image/png`, `image/webp`), bytes (`<= MAX_UPLOAD_SIZE_MB`, Free-plan default `10 MB`), and async pixel dims (`<= MAX_UPLOAD_MEGAPIXELS`, `25 MP`) — non-authoritative | `/upload-signature` performs preliminary check on MIME, bytes, and client dims (not trusted as authoritative) and returns active configured limits before issuing signed upload params | N/A |
| **2. Direct Signed Upload & Authoritative Verify** | Direct upload to `pixlume/<env>/users/<userId>/originals/<uuid>` with Axios progress & `AbortController` cancel | **`POST /images` ignores client-supplied dims** and **authoritatively verifies uploaded asset via Cloudinary Resource API** (`cloudinary.api.resource`: `bytes <= MAX_UPLOAD_SIZE_BYTES`, `width * height <= MAX_UPLOAD_PIXELS`, allowed format, user folder prefix). Rejects & **immediately destroys (`cloudinary.uploader.destroy`) invalid assets** BEFORE saving any MongoDB `Image` or allowing processing. `GET /images` & `GET /images/:id` serve owned assets + actual `storageUsedBytes` | N/A |
| **3. Non-AI Transforms** | Renders preview URL (`w_1200,c_limit`), triggers save/download, displays compression savings or transparency warnings | Validates bounds (`width`/`height` `16–8000` & `width * height <= 25M`, `"hd"` preset + `fit/fill/scale/pad`, `1–100` quality, 8 filters, convert formats); materializes to `processed/` on `save` | Not used |
| **4. AI Background Removal (Durable `ProcessingOperation`)** | Displays Before/After slider over Checker/Dark/White backdrop, credit cost badge, quota/`402`/`429` error alerts | Runs `syncSubscriptionAndCredits`, creates/resumes durable `ProcessingOperation` (`{ userId, requestKey }`), reserves credit (`$gte` + immutable `CreditTransaction`), prepares input (optionally `<= 2500 px` via internal Pixlume optimization), verifies `< 15 MB` cap, calls ClearBackdrop, checks PNG `<= MAX_UPLOAD_SIZE_BYTES`, uploads to deterministic `processedPublicId`, transitions `'completed'`, or **durably transitions `'refund_pending' -> 'refunded'` (and `recoveryWorker.js` heals crashes/timeouts)** | Verified: `POST https://clearbackdrop.com/api/v1/remove-background` (`X-API-Key`, `multipart/form-data` `"image"`, `15 MB` input max, `80/day` & `40/hr` free-key quota shared across all requests using the same key), returns binary transparent PNG |
| **5. History & Deletion** | My Images gallery filters/searches/sorts, links `?imageId=` re-edits, shows actual storage usage | Ownership-scoped queries (`ownerId`), `fl_attachment` download URLs, `DELETE /images/:id` destroys Cloudinary asset before soft-deleting MongoDB doc | N/A |

### 3.7 Frozen API Contracts (Pre-Phase-2 Agreement for Mock & Backend Parity)

All responses use standard JSON envelopes (`{ success: true, data, meta?, message? }` and `{ success: false, error: { code, message, details? } }`). Phase 2 mocks implement these exact shapes; Phase 3 implements the real routes:

| Module | Endpoint | Request / Key Validation | Response `data` Shape & Errors |
| :--- | :--- | :--- | :--- |
| **Health** | `GET /api/v1/health` | Public DB-independent health probe (mounted before `dbReadyMiddleware`) | **`200 OK`**: `{ status: "ok", database: "connected", uptimeSeconds }` · **`503 Service Unavailable`**: `{ status: "error", database: "disconnected" }` when MongoDB disconnected or unresponsive |
| **Auth** | `GET /api/v1/auth/csrf` | Issues/refreshes CSRF token cookie | `200`: `{ csrfToken }` |
| **Auth** | `POST /api/v1/auth/google` | `{ code, redirectUri }` + `X-CSRF-Token` | `200`: `{ accessToken, expiresIn: 900, isNewUser, user }` + `HttpOnly` refresh cookie · `401 GOOGLE_AUTH_FAILED`, `403 ACCOUNT_SUSPENDED` |
| **Auth** | `POST /api/v1/auth/refresh` | Empty body + `RefreshCookie` + `X-CSRF-Token` | `200`: `{ accessToken, expiresIn: 900 }` + rotated cookie · `401 REFRESH_TOKEN_MISSING/INVALID/REUSED` |
| **Auth** | `POST /api/v1/auth/logout` | `{ allDevices?: boolean }` + `X-CSRF-Token` | `200`: clears cookie · `401 UNAUTHORIZED` if `allDevices: true` unauthenticated |
| **Auth** | `GET /api/v1/auth/me` | `Auth` Bearer JWT (triggers `syncSubscriptionAndCredits`) | `200`: `{ user, subscription, credits }` |
| **Users / Dash** | `GET /api/v1/users/profile` | `Auth` | `200`: `{ user: { id, email, displayName, avatarUrl, preferences: { theme: 'dark', editorBackdrop } } }` |
| **Users / Dash** | `PATCH /api/v1/users/profile` | `{ displayName?, preferences?: { theme: 'dark', editorBackdrop? } }` (rejects `email`/`role`/`avatarUrl`/unsupported fields) | `200`: updated `user` · `400 VALIDATION_ERROR` |
| **Users / Dash** | `GET /api/v1/dashboard/summary` | `Auth` (triggers `syncSubscriptionAndCredits`) | `200`: `{ user, credits, subscription, stats: { totalUploadsCount, totalEditsCount, totalBgRemovalsCount, storageUsedBytes }, recentImages }` |
| **Images** | `POST /api/v1/images/upload-signature` | `{ filename, mimeType, bytes, width, height }` (**preliminary check only**, not authoritative) | `200`: `{ uploadUrl, cloudName, apiKey, timestamp, signature, folder, publicId, allowedFormats, maxFileSizeBytes, maxPixels }` (returns active backend limits) · `413`/`415` |
| **Images** | `POST /api/v1/images` | `{ cloudinaryPublicId, originalFilename }` (**authoritatively verified via Cloudinary Resource API**; client dims never trusted) | `201`: `{ image }` · `403 INVALID_ASSET_OWNERSHIP`, `409 DUPLICATE_ASSET`, `413 FILE_TOO_LARGE` / `IMAGE_RESOLUTION_EXCEEDED` (triggers immediate `cloudinary.uploader.destroy` + reject before DB save) |
| **Images** | `GET /api/v1/images` | `?page&limit&processingType&assetRole&search&sort` | `200`: `{ images }` + `meta: { page, limit, totalItems, totalPages, storageUsedBytes }` |
| **Images** | `GET /api/v1/images/:imageId` | Valid `ObjectId`, owned, `status: 'ready'` | `200`: `{ image }` · `404 IMAGE_NOT_FOUND` |
| **Images** | `GET /api/v1/images/:imageId/download` | Owned `ObjectId` | `200`: `{ downloadUrl, filename, format, bytes }` |
| **Images** | `DELETE /api/v1/images/:imageId` | Owned `ObjectId` | `200`: `{ deletedId }` · `404 IMAGE_NOT_FOUND`, `502 CLOUDINARY_DELETE_FAILED` |
| **Transforms** | `POST /api/v1/transforms/resize` | `{ imageId, action: 'preview'|'save', preset: 'instagram_square'|'instagram_portrait'|'instagram_story'|'youtube_thumbnail'|'hd'|'custom', width, height, maintainAspectRatio, cropMode: 'fit'|'fill'|'scale'|'pad' }` (`16–8000`, `width*height<=25M`) | `200`/`201`: `{ previewUrl, width, height, processedImage }` |
| **Transforms** | `POST /api/v1/transforms/compress` | `{ imageId, action, preset: 'high_quality'|'balanced'|'max_compression'|'custom', quality: 1..100 }` | `200`/`201`: `{ previewUrl, originalBytes, compressedBytes, reductionPercent, sizeIncreased, processedImage }` |
| **Transforms** | `POST /api/v1/transforms/filters` | `{ imageId, action, filters: { grayscale, sepia, brightness, contrast, saturation, blur, sharpen, vignette } }` | `200`/`201`: `{ previewUrl, appliedFilters, processedImage }` (frontend `"Save & Download"` sends `action: 'save'` then fetches download URL) |
| **Transforms** | `POST /api/v1/transforms/convert` | `{ imageId, action, targetFormat: 'jpg'|'jpeg'|'png'|'webp', backgroundColor?: '#RRGGBB' }` | `200`/`201`: `{ previewUrl, targetFormat, originalBytes, convertedBytes, transparencyLost, processedImage }` |
| **AI** | `POST /api/v1/ai/remove-background` | `{ imageId, idempotencyKey? }` (`syncSubscriptionAndCredits` + durable `ProcessingOperation` before debit) | `201`: `{ originalImage, processedImage, credits, operationId }` · `202` if duplicate in-flight · `402 INSUFFICIENT_CREDITS`, `422 OUTPUT_EXCEEDS_STORAGE_LIMIT` (refunded), `429 AI_PROVIDER_RATE_LIMIT` (refunded), `502`/`504` (refunded) |
| **Billing** | `GET /api/v1/subscriptions/plans` | Public | `200`: `{ plans: [free(5 credits), pro(100 credits, configurable pricePaise — unpublished test placeholder 19900 INR pending commercial approval, 30 days manual)], checkoutEnabled }` |
| **Billing** | `GET /api/v1/subscriptions/current` | `Auth` (runs `syncSubscriptionAndCredits`) | `200`: `{ subscription: { planCode, status, currentPeriodStart, currentPeriodEnd, manualRenewalOnly: true } }` |
| **Billing** | `POST /api/v1/payments/orders` | `{ planCode: 'pro' }` (Staging/Dev Test Mode or approved Prod Live only) | `201`: `{ paymentId, orderId, amountPaise, currency: 'INR', razorpayKeyId, prefill }` (server-configured `PRO_PLAN_PRICE_PAISE`) · `409 ALREADY_SUBSCRIBED`, `503 PAYMENTS_UNAVAILABLE` if disabled in prod |
| **Billing** | `POST /api/v1/payments/verify` | `{ razorpayOrderId, razorpayPaymentId, razorpaySignature }` | `200`: `{ payment, subscription, credits }` (7-step TX) · `400 INVALID_PAYMENT_SIGNATURE` |
| **Billing** | `POST /api/v1/payments/webhook` | Raw `Buffer` + `X-Razorpay-Signature` + **`x-razorpay-event-id`** (durable `WebhookEvent` persisted before `200 OK`) | `200`: `{ received: true, deduplicated?: boolean }` · `400 MISSING_EVENT_ID` / `INVALID_WEBHOOK_SIGNATURE` |
| **Billing** | `GET /api/v1/payments/history` | `?page&limit` | `200`: `{ payments }` + `meta` |
| **Credits** | `GET /api/v1/credits/balance` | `Auth` (runs `syncSubscriptionAndCredits`) | `200`: `{ planCode, availableCredits, monthlyAllowance, usedCreditsThisPeriod, lifetimeCreditsUsed, periodStart, periodEnd }` |
| **Credits** | `GET /api/v1/credits/transactions` | `?page&limit&type` | `200`: `{ transactions }` + `meta` |

### 3.8 Third-Party Integration Requirements

- **Google OAuth 2.0 (`google-auth-library`):** Requires `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and registered authorized JavaScript origins / redirect URIs in Google Cloud Console for Local, Staging Vercel, and Production Vercel URLs.
- **Cloudinary (`cloudinary` v2 SDK):** Configurable defaults **`10 MB`** max upload and **`25 MP`** max pixels represent **Cloudinary Free-plan limits** (explicitly overriding PRD's original `20 MB` for MVP; **actual Cloudinary account-tier confirmation remains pending** — raise consistently in `VITE_MAX_UPLOAD_*` & backend `MAX_UPLOAD_*` only if a higher tier is confirmed). Namespace assets strictly under `pixlume/<env>/users/<userId>/originals` and `processed` (isolating Staging vs Production assets cleanly).
- **ClearBackdrop API (Verified Contract vs. Pixlume Internal Optimization):**
  - **Verified Provider Spec:** `POST https://clearbackdrop.com/api/v1/remove-background` (strictly non-`www`), `X-API-Key` header, `multipart/form-data` `"image"` field, binary transparent PNG output, `15 MB` max input size, and Free key limits of `80 images/day` and `40 images/hour`. ClearBackdrop does **not** enforce a documented `2500 px` cap.
  - **Shared Quota Rule:** The `80/day` and `40/hour` quota applies globally across **all requests using the same backend `CLEARBACKDROP_API_KEY`** (shared across all Pixlume users and any environments configured with that key).
  - **Internal Pixlume Optimization:** Pixlume optionally pre-downscales longest side `<= 2500 px` via Cloudinary (`CLEARBACKDROP_MAX_LONGEST_SIDE`) as an internal architecture choice to control backend latency/memory and keep output PNGs within Cloudinary upload limits, refunding credits durably on `429`/failure/`> 10 MB` PNG outputs.
- **Razorpay (One-Time Orders API; Test Mode Restricted to Staging/Local Dev):**
  - Uses Orders API + Checkout exclusively (30-day Manual Monthly Renewal; zero Razorpay Subscriptions API; `PRO_PLAN_PRICE_PAISE` configurable with `19900` INR paise kept as an **unpublished proposed placeholder until explicit commercial approval**).
  - Server startup guard enforces: when `APP_ENV === 'production'`, `RAZORPAY_KEY_ID` MUST NOT begin with `rzp_test_` (rejects boot or sets `PRO_CHECKOUT_ENABLED=false` cleanly until live keys AND explicitly approved commercial pricing are confirmed). Razorpay Test Mode (`rzp_test_*`) runs strictly in Local Dev & Staging environments.

### 3.9 Startup, Health Check, Durable Operation Recovery & Webhook Guarantees

- **Non-Blocking Backend Startup & Graceful Shutdown (`server.js` + `db.js` + `dbReadyMiddleware.js`):**
  1. **Immediate HTTP Bind:** `server.js` runs `validateEnv()` and immediately calls `app.listen(PORT)` WITHOUT awaiting `mongoose.connect()`.
  2. **Independent MongoDB Connection & Retry Recovery:** `initDBConnectionWithRetry()` connects asynchronously with exponential backoff retries on initial boot failure and handles Mongoose `connected`, `disconnected`, `reconnected`, and `error` events; `recoveryWorker.js` starts only when connected and pauses cleanly on disconnect.
  3. **Health Endpoint Independence (`503` vs `200`):** `GET /api/v1/health` is mounted *before* `dbReadyMiddleware.js`, inspects live `mongoose.connection.readyState === 1` + bounded admin ping (`<= 1500ms`), and immediately responds `200 OK` (`database: "connected"`) or **`503 Service Unavailable`** (`DB_UNAVAILABLE`, `database: "disconnected"`) even while initial connection retries or after DB drop — never blocking on Mongoose command buffering. DB-dependent API routes hit `dbReadyMiddleware.js` and fail fast with `503` while disconnected.
  4. **Graceful Shutdown:** On `SIGINT`/`SIGTERM`, stop accepting new HTTP connections (`server.close()`), drain in-flight requests cleanly up to a shutdown timeout, stop `recoveryWorker.js`, close Mongoose connection cleanly, and exit.
- **Tiered Rate Limiting (`express-rate-limit`):** Configurable global API limit of **`1000` requests per 15 minutes** (`GLOBAL_RATE_LIMIT_MAX=1000`, `GLOBAL_RATE_LIMIT_WINDOW_MS=900000`), paired with stricter route-specific limiters on **Auth** (`/auth/*`), **Uploads/Transforms**, and **AI** (`/ai/remove-background`). `/payments/webhook` relies on HMAC + event deduplication instead of IP rate throttling.
- **Durable Credit Operation Recovery (`ProcessingOperation` + `recoveryWorker.js` + Immutable `CreditTransaction`):**
  - Idempotency keys and in-memory retries alone do NOT survive a Render restart or process crash. Pixlume persists every AI operation in `processing_operations` (`ProcessingOperation`) with an exclusive worker lease (`leaseOwner`, `leaseExpiresAt`) and sweeps stalled records periodically via `recoveryWorker.js`, while `CreditTransaction` (`credit_transactions`) stays strictly **append-only / immutable**:
    1. **Crash after credit deduction (`status: 'credit_deducted'`):** After lease expiry, `recoveryWorker` claims the operation atomically (`leaseExpiresAt < now`), detects provider call never executed, transitions to `'refund_pending'`, creates an immutable `CreditTransaction` (`type: 'refund_on_failure'`, `idempotencyKey: 'refund:<operationId>'`) + increments `UsageCredit.availableCredits`, and marks `'refunded'`.
    2. **Crash while ClearBackdrop is processing (`status: 'provider_called'`):** Once lease expires (`> CLEARBACKDROP_TIMEOUT_MS + grace`), `recoveryWorker` verifies deterministic `processedPublicId` does not exist on Cloudinary and transitions `'refund_pending' -> 'refunded'`, preventing silent credit loss.
    3. **Crash after provider response, before Cloudinary persistence (`status: 'provider_completed'` or `'cloudinary_persisted'`):** If crash occurred *before* Cloudinary completed upload (in-memory PNG lost), `recoveryWorker` safely transitions `'refund_pending' -> 'refunded'`; if crash occurred *after* Cloudinary upload to deterministic `processedPublicId` but before MongoDB `Image` save, `recoveryWorker` detects the asset via `cloudinary.api.resource(processedPublicId)` and completes `Image` persistence (`'completed'`) OR deletes partial asset and refunds safely — leaving zero orphan assets or lost credits.
    4. **Crash during refund (`status: 'refund_pending'`):** `recoveryWorker` re-claims `'refund_pending'` after lease expiry; unique sparse `idempotencyKey: 'refund:<operationId>'` on `CreditTransaction` inside a TX ensures idempotent `$inc` completion without ever double-refunding, then transitions `'refunded'`.
    5. **Duplicate requests & client retries:** Unique compound index `{ userId: 1, requestKey: 1 }` on `ProcessingOperation` returns existing `'completed'` result, `202 Accepted` while in-flight, or settled error — never triggering duplicate ClearBackdrop charges or double debits.
- **Razorpay Webhook Durability (`WebhookEvent` + `recoveryWorker.js`):**
  1. Read **`x-razorpay-event-id`** header and verify **`X-Razorpay-Signature`** over raw `Buffer` `req.rawBody` via `crypto.timingSafeEqual()` BEFORE JSON parsing or CSRF.
  2. Atomically insert/deduplicate `WebhookEvent` (`{ provider: 'razorpay', eventId }`, `processingStatus: 'received'`, `payloadSnapshot`, `signatureVerified: true`) and durably persist it to MongoDB **BEFORE returning `200 OK`**. Already-`'processed'` duplicate `eventId` deliveries return `200 { received: true, deduplicated: true }` immediately without re-executing side effects.
  3. Attempt immediate fulfillment under an exclusive worker lease (`processingStatus: 'processing'`); on transient errors or interrupted mid-flight crashes, transition/leave recoverable status (`'received'` / `'failed_retryable'`) so **`recoveryWorker.js` automatically reconciles pending/interrupted webhook events** from MongoDB rather than relying solely on Razorpay webhook delivery retries.
  4. **Business-level payment fulfillment idempotency:** `fulfillCapturedPayment` runs the 7-step MongoDB transaction guarded by `Payment.creditsGranted === 0` + unique `CreditTransaction.idempotencyKey: 'upgrade:<paymentId>'` so `/verify`, live webhook, replayed webhook, and `recoveryWorker` converge on exact once-only Pro activation.
- **CSRF, CORS, Cookies & Validation:** `helmet()`, strict `FRONTEND_URL` CORS (`credentials: true`), `X-CSRF-Token` + `Origin` validation on cookie endpoints, distinct 256-bit+ JWT secrets (`algorithms: ['HS256']`), Zod strict validation, and sanitized error payloads.

### 3.10 Environment Configuration & Staging vs. Production Separation

- **Git Tracking Rule for `.env.example`:** Root `.gitignore` MUST ignore real secrets while tracking template files:
  ```gitignore
  .env
  .env.*
  !.env.example
  ```
- **Environment Variable Matrix (No real values stored in repo):**

| Scope | Category | Variable Names | Notes & Environment Rules |
| :--- | :--- | :--- | :--- |
| **Frontend (Vercel)** | Public App & Safety Switches | `VITE_API_BASE_URL`, `VITE_APP_NAME`, `VITE_USE_MOCK_API` (`true` Phase 2 dev ONLY; **banned in Production builds/runtime**), `VITE_MAX_UPLOAD_SIZE_MB` (`10` Free-plan default; tier confirmation pending), `VITE_MAX_UPLOAD_MEGAPIXELS` (`25` Free-plan default; tier confirmation pending) | **Public**; preliminary UX bounds matched to backend `MAX_UPLOAD_*`; Prod fails build if mocks enabled |
| **Frontend (Vercel)** | Public Third-Party IDs | `VITE_GOOGLE_CLIENT_ID`, `VITE_RAZORPAY_KEY_ID` | **Public**; `rzp_test_*` allowed in Local/Staging ONLY |
| **Backend (Render)** | Environment & Origins | `NODE_ENV`, `APP_ENV` (`development` \| `staging` \| `production`), `PORT`, `FRONTEND_URL`, `BACKEND_URL`, `COOKIE_SAMESITE`, `PRO_CHECKOUT_ENABLED` | **Staging & Prod use distinct URLs & flags** |
| **Backend (Render)** | Database | `MONGODB_URI` | **Strictly Private**; separate Atlas Staging vs Prod DBs |
| **Backend (Render)** | Google OAuth | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | `CLIENT_SECRET` **Strictly Private** |
| **Backend (Render)** | JWT & CSRF Security | `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `JWT_ACCESS_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN`, `CSRF_COOKIE_SECRET` | **Strictly Private**; distinct Staging vs Prod secrets |
| **Backend (Render)** | Cloudinary | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `CLOUDINARY_BASE_FOLDER` (`pixlume/staging` vs `pixlume/prod`) | `API_SECRET` **Strictly Private**; isolated media folders/envs |
| **Backend (Render)** | ClearBackdrop | `CLEARBACKDROP_API_KEY`, `CLEARBACKDROP_API_URL` (`https://clearbackdrop.com/api/v1/remove-background`), `CLEARBACKDROP_MAX_INPUT_MB` (`15`), `CLEARBACKDROP_MAX_LONGEST_SIDE` (`2500` — optional internal Pixlume optimization), `CLEARBACKDROP_TIMEOUT_MS` | `API_KEY` **Strictly Private**; never `www`; use separate keys per env to avoid quota contention |
| **Backend (Render)** | Razorpay | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | **Test Mode restricted to Staging/Dev** (`APP_ENV=production` rejects `rzp_test_*`) |
| **Backend (Render)** | Limits, Plans, Recovery & Rate Limits | `MAX_UPLOAD_SIZE_MB` (`10` Free-plan default; tier confirmation pending), `MAX_UPLOAD_MEGAPIXELS` (`25` Free-plan default; tier confirmation pending), `FREE_PLAN_MONTHLY_CREDITS` (`5`), `PRO_PLAN_MONTHLY_CREDITS` (`100`), `PRO_PLAN_PRICE_PAISE` (`19900` **unpublished proposed placeholder — commercial approval pending**), `PRO_PLAN_CURRENCY` (`INR`), `CREDIT_COST_BG_REMOVAL` (`1`), `CREDIT_COST_TRANSFORM` (`0`), `RECOVERY_SWEEP_INTERVAL_MS`, `OPERATION_LEASE_TTL_MS`, `GLOBAL_RATE_LIMIT_WINDOW_MS` (`900000`), `GLOBAL_RATE_LIMIT_MAX` (`1000`), `AUTH_RATE_LIMIT_MAX`, `TRANSFORM_RATE_LIMIT_MAX`, `AI_RATE_LIMIT_MAX` | Business, Recovery Worker & Security Config |

---

## 4. Design Implementation Guidelines

> **Approved Visual Direction (`CNF-01`, `CNF-02`, `CNF-03`):** Guidelines follow [pixlume_design_system.md](file:///c:/Users/SARVADNYA/OneDrive/Desktop/SHERYIANS%20-COHORT-2.0/pixLume/design-preference/stitch_pixlume_ai_image_editor/pixlume_design_system.md) and the 14 Stitch HTML screens (**Dark-Only MVP**).

### 4.1 Design Tokens & Color System

- **Brand & Accent:** Neon Lime `#D5FF40` (`primary`), Primary Hover/Container Text `#DCFF66` (`on-primary-container`), Primary Container `#293500` (`primary-container`), On-Primary `#0F0F0F` (`on-primary`).
- **Surface Hierarchy (~75% of viewport):** `surface` (`#0F0F0F`), `surface-container-low` (`#141414`), `surface-container` (`#1A1A1A`), `surface-container-high` (`#202020`), `surface-container-highest` (`#2A2B26`).
- **Typography & Borders (~15% of viewport):** Pure White `#FFFFFF` (`on-surface`), Muted Grey `#C0C2B8` (`on-surface-variant`), Outline `#5E605A`, Subtle Border `#282924` (`outline-variant`).
- **Semantic:** Error `#FF5449` (Container `#410002`, Text `#FFDAD6`), Success `#96B800`.
- **Strict Visual Rules:** Dark-Only MVP (no Light/Dark switcher); never purple/indigo/violet/blue/pink; never `backdrop-blur` or glassmorphism; always `#0F0F0F` text on `#D5FF40` backgrounds.

### 4.2 Typography & Iconography

- **Fonts:** **Poppins** (`400`, `500`, `600`, `700`) for UI & headings; **Source Code Pro** (`500`, `600`) with `tabular-nums` for pixel sizes, byte counters, credits, and error codes.
- **Icons:** **Google Material Symbols Outlined** (`material-symbols-outlined`, loaded in `client/index.html` and used consistently across every route).

### 4.3 Layout, Spacing, Shapes & Motion

- **Spacing Scale:** `4px`, `8px`, `16px`, `24px`, `32px`, `64px`, `96px`.
- **Shapes & Borders:** `rounded` (`8px`), `rounded-md` (`12px`), `rounded-lg` (`16px`), `rounded-xl` (`20px`), `rounded-full`; tonal elevation + `1px` `#282924` borders (`2px` `#D5FF40` active/recommended).
- **Motion & Viewport Fix:** `120ms ease-out` hover/focus; `220ms cubic-bezier(0.2, 0, 0, 1)` drawers/modals; convert Stitch `min-h-[1024px]` utilities to `min-h-screen`.

### 4.4 Responsive Breakpoints & Mandatory States

- **Breakpoints:** Desktop (`>= 1024px` / `1440px` persistent `260px` sidebar + `12-col` editor workspaces), Tablet (`768px` drawer navigation + 2-column grids), Mobile (`360px–390px` single-column stacking, `16px` horizontal margin, `44px+` touch targets).
- **Mandatory UI States Across All Views:**
  1. **Loading:** Dashboard/Gallery/Billing skeleton cards; Axios upload progress bars; staged processing indicators (`pixlume_ai_background_remover/code.html`) & `pixlume_auth_loading/code.html` spinner.
  2. **Empty:** Icon + concise prompt + single Neon Lime CTA (Dropzone `#view-upload`, empty My Images, empty Dashboard Recent Images).
  3. **Success:** Immediate redirect straight to `/dashboard` or `?redirect=` after sign-in (`CNF-12`); clean toast banners for Save & Download, Settings save, Delete, and Pro renewal.
  4. **Error:** `#410002` error banners (`pixlume_auth_error/code.html`) with `#FF5449` border, monospace error codes (`402`, `413`, `429`, `OUTPUT_EXCEEDS_STORAGE_LIMIT`), and retry actions preserving slider/input state.

---

## 5. Phase-by-Phase Execution Plan

### Execution Strategy & Phase Work Matrix

1. **Frontend-First, Backend-Second Independence:** Phase 1 freezes API contracts; Phase 2 delivers the complete React SPA using deterministic mock adapters mirroring those contracts so UI/UX and client tests finish without blocking on backend setup; Phase 3 implements the complete Express + MongoDB + Cloudinary + ClearBackdrop + Razorpay API independently; Phase 4 replaces mocks cleanly and verifies live workflows.
2. **Sequential Gate Discipline:** Each phase must satisfy its **Acceptance Criteria**, **Testing Requirements** (passing without skipped assertions and **without** an artificial 100% code coverage gate), and **Completion Checkpoint** before advancing.

| Phase | Name | Primary Scope | Key Dependencies | Gate Checkpoint |
| :---: | :--- | :--- | :--- | :--- |
| **1** | **Project Setup & Initialization** | Workspace layout, Git/GitHub, `.gitignore` (`!.env.example`), `README.md`, staging/prod env strategy, frozen API contracts | Node.js LTS, Git, MongoDB Atlas & 3rd-party accounts | Structure initialized, `.env.example` trackable, API contracts frozen |
| **2** | **Complete Frontend Development** | Full React + Vite + Tailwind + Stitch UI, mock API adapters (`VITE_USE_MOCK_API=true` dev only; **banned in Prod**), CSRF/multi-tab auth prep, UI tests | Phase 1 frozen API contracts & `design-preference/` | All public & workspace screens functional against mocks; Prod build rejects mocks |
| **3** | **Complete Backend Development** | Non-blocking Express boot (`503` health + graceful shutdown), CSRF + `1000/15m` limiters, **9 Mongoose collections** (8 PRD + proposed `ProcessingOperation`), `recoveryWorker`, OAuth/JWT, Cloudinary `10 MB`/`25 MP` Free defaults (**tier pending**) w/ authoritative Resource API verify, Transforms, ClearBackdrop proxy (`15 MB`, `80/day` & `40/hr` shared key quota), 7-step upgrade & 6-step downgrade TX, durable `x-razorpay-event-id` webhooks | Phase 1 contracts & external credentials | Independent API + `MongoMemoryReplSet` tests pass matching frozen contracts |
| **4** | **Frontend-Backend Integration** | Disable mocks & verify Prod mock fail-safe, connect Auth/CSRF/multi-tab refresh, Dashboard/Settings, real uploads/transforms/AI, My Images, Razorpay Staging Test Checkout + webhooks | Phases 2 & 3 complete | Full E2E user workflows pass against running local/staging backend |
| **5** | **Security Audit & Hardening** | Bundle secret & zero-mock check, CSRF & IDOR audit, multi-tab refresh race check, upload `10 MB`/`25 MP` bypass checks, rate limits (`1000/15m` + AI), Razorpay HMAC & `APP_ENV=production` `rzp_test_*` block | Phase 4 complete | Zero high/critical security vulnerabilities; Prod fails safely without mocks |
| **6** | **Functional, Integration, Responsive & Accessibility Testing** | Consolidated `MongoMemoryReplSet` & E2E regression (no synthetic 100% coverage requirement), viewport QA (`1440`/`768`/`390px`), keyboard & WCAG AA audit | Phase 5 complete | Regression, responsive & accessibility suites pass cleanly |
| **7** | **Staging & Production Deployment** | Isolated Staging (Vercel + Render + Atlas Staging + Razorpay Test Mode) & Production (Vercel + Render + Atlas Prod; no Test Mode), proxy cookies, `200`/`503` health, webhooks | Phase 6 complete | Both Staging & Production deployments verified live with clean DB isolation |
| **8** | **Final Acceptance Verification** | PRD Section 21 5-layer UAT verification on live environments, ClearBackdrop shared `80/day`/`40/hr` guard check, runbooks & release sign-off | Phase 7 complete | Final sign-off checklist 100% approved for release |

---

### Phase 1: Project Setup & Initialization

#### 5.1 Objective
Establish the clean repository structure (`client/` + `server/`), Git/GitHub workflow, `.gitignore` keeping `.env.example` templates trackable, documentation (`README.md`), multi-environment configuration strategy (Local, Staging, Production), and frozen API contracts enabling independent Phase 2 Frontend and Phase 3 Backend execution.
- **Expected Outcome:** Version-controlled skeleton ready for independent frontend and backend engineering, with verified development prerequisites and shared API contracts.
- **PRD Requirements Covered:** Section 7 (Tech Stack), Section 14 (API Spec contract prep), Section 19 (Env Config), Section 20 (Phase 1 setup prep).

#### 5.2 Design & Contract References
- [pixlume_design_system.md](file:///c:/Users/SARVADNYA/OneDrive/Desktop/SHERYIANS%20-COHORT-2.0/pixLume/design-preference/stitch_pixlume_ai_image_editor/pixlume_design_system.md) (Tailwind token preparation).
- Section 3.7 Frozen API Contracts & Section 3.10 Environment Matrix above.

#### 5.3 Ordered Tasks
1. **Prerequisites Verification Checklist:** Document required local/cloud tooling: Node.js LTS + npm, Git + GitHub repository, Google Cloud OAuth 2.0 client IDs, Cloudinary Free/dev/staging/prod folders, ClearBackdrop API key, Razorpay Test Mode keys (Staging/Dev), and separate MongoDB Atlas Staging & Production replica-set clusters.
2. **Git & Repository Configuration:** Initialize root `.gitignore` excluding `node_modules/`, `dist/`, `.env`, `.env.*`, coverage logs, and OS files, while explicitly **preserving `.env.example` files in Git via `!.env.example`**. Establish branching convention (`main` production, `staging` / feature PRs).
3. **Workspace Blueprint Creation:** Define isolated `client/` (React + Vite + Tailwind + Router + Axios) and `server/` (Node + Express + Mongoose) folder skeletons and scripts (`dev`, `build`, `test`) without blurring frontend/backend dependencies.
4. **Environment Configuration Strategy:** Author placeholder-only `.env.example` blueprints for `client/` and `server/` covering Local Development, Staging (`APP_ENV=staging`, `MONGODB_URI` staging, Razorpay `rzp_test_*`), and Production (`APP_ENV=production`, `MONGODB_URI` prod, `PRO_CHECKOUT_ENABLED` / live keys guard, **mock adapters banned**), keeping frontend (`VITE_MAX_UPLOAD_*`) and backend (`MAX_UPLOAD_*`) configurable upload limits identical.
5. **Root Documentation (`README.md`) & Frozen API Contract Hand-Off:** Document local setup commands, port map (`5173` FE / `5000` BE), staging vs. production database separation rules, ClearBackdrop verified `https://clearbackdrop.com/api/v1/remove-background` details, and freeze Section 3.7 API payload shapes for Phase 2 mock creation.

#### 5.4 Affected Files and Folders
- **Existing Files (Do Not Modify):** `PRD.md`, `design-preference/*`, `implementation-plan.md`.
- **Proposed Files to Create:**
  - Root: `.gitignore`, `README.md`
  - `client/`: `package.json`, `vite.config.js`, `tailwind.config.js`, `postcss.config.js`, `.env.example`
  - `server/`: `package.json`, `.env.example`, base `src/` empty module skeleton directories

#### 5.5 Dependencies
- **Previous Phases:** None (Starting phase).
- **External Prerequisites:** Node.js LTS, Git/GitHub repo access, Atlas/OAuth/Cloudinary/ClearBackdrop/Razorpay accounts planned for Phase 3/4.

#### 5.6 Acceptance Criteria
- `.gitignore` blocks `.env`, `.env.local`, `.env.staging`, `.env.production`, and `node_modules/` while allowing `client/.env.example` and `server/.env.example` to be staged/tracked cleanly in Git (`git check-ignore` test).
- `.env.example` files contain zero real secrets or credentials, keep `VITE_MAX_UPLOAD_*` aligned with `MAX_UPLOAD_*`, and document staging vs. production separation (`VITE_USE_MOCK_API` excluded from production configs; Razorpay Test Mode restricted to dev/staging).
- Folder layout cleanly decouples `client/` (JS React + Tailwind) and `server/` (Express + Mongoose) with Section 3.7 API contracts frozen.

#### 5.7 Testing Requirements
- Verify `git status` shows `.env.example` files as trackable and synthetic `.env` / `.env.staging` files ignored.
- Validate `README.md` setup instructions and script names consistently across root, `client/`, and `server/`.

#### 5.8 Risks and Blockers
- **Risk:** Accidentally gitignoring `.env.example` via broad `.env*` wildcard rules. *Mitigation:* Verify `!.env.example` negation rule explicitly in `.gitignore`.
- **Risk:** Frontend/Backend schema drift during parallel or sequential independent phases. *Mitigation:* Freeze Section 3.7 contracts before Phase 2 starts.

#### 5.9 Completion Checkpoint
- Repository initialized, `.gitignore` + `.env.example` verified in Git, `README.md` documented, and API contracts frozen -> Ready for **Phase 2**.

---

### Phase 2: Complete Frontend Development (Mock-Backed)

#### 5.1 Objective
Design and build the **entire Pixlume React.js frontend application independently** before any backend code exists — implementing the exact Stitch Dark-Only Neon Lime design system, all public pages, authentication UI, Workspace Shell, Dashboard, all 5 interactive editor tools, My Images gallery, Billing, and Settings against deterministic mock API adapters matching the frozen Section 3.7 contracts.
- **Expected Outcome:** A fully navigable, responsive, visually complete Pixlume SPA passing client-side UI/validation/state tests across every loading, empty, success, and error scenario using `VITE_USE_MOCK_API=true`.
- **PRD Requirements Covered:** All UI requirements across `FR-AUTH-01`–`07`, `FR-DASH-01`–`06`, `FR-UPL-01`–`06`, `FR-BGR-01`–`08`, `FR-RSZ-01`–`05`, `FR-CMP-01`–`04`, `FR-FLT-01`–`04`, `FR-CNV-01`–`04`, `FR-HIS-01`–`06`, `FR-PAY-01`–`07`, Section 11 (Sitemap), Section 12 (UI/UX, aligned with Approved Decisions `CNF-01`–`CNF-12`).

#### 5.2 Design References
- **All 14 Stitch HTML Files & Design System:**
  - Tokens: [pixlume_design_system.md](file:///c:/Users/SARVADNYA/OneDrive/Desktop/SHERYIANS%20-COHORT-2.0/pixLume/design-preference/stitch_pixlume_ai_image_editor/pixlume_design_system.md)
  - Public & Auth: [pixlume_landing_page/code.html](file:///c:/Users/SARVADNYA/OneDrive/Desktop/SHERYIANS%20-COHORT-2.0/pixLume/design-preference/stitch_pixlume_ai_image_editor/pixlume_landing_page/code.html), [pixlume_authentication/code.html](file:///c:/Users/SARVADNYA/OneDrive/Desktop/SHERYIANS%20-COHORT-2.0/pixLume/design-preference/stitch_pixlume_ai_image_editor/pixlume_authentication/code.html), [pixlume_auth_loading/code.html](file:///c:/Users/SARVADNYA/OneDrive/Desktop/SHERYIANS%20-COHORT-2.0/pixLume/design-preference/stitch_pixlume_ai_image_editor/pixlume_auth_loading/code.html), [pixlume_auth_error/code.html](file:///c:/Users/SARVADNYA/OneDrive/Desktop/SHERYIANS%20-COHORT-2.0/pixLume/design-preference/stitch_pixlume_ai_image_editor/pixlume_auth_error/code.html) *([pixlume_auth_success/code.html](file:///c:/Users/SARVADNYA/OneDrive/Desktop/SHERYIANS%20-COHORT-2.0/pixLume/design-preference/stitch_pixlume_ai_image_editor/pixlume_auth_success/code.html) bypassed per `CNF-12`; [screen.png](file:///c:/Users/SARVADNYA/OneDrive/Desktop/SHERYIANS%20-COHORT-2.0/pixLume/design-preference/stitch_pixlume_ai_image_editor/screenshot_2026_12_12_233903_40c919.png/screen.png) Magic Link excluded per `CNF-04`)*.
  - Workspace & Editors: [pixlume_main_dashboard/code.html](file:///c:/Users/SARVADNYA/OneDrive/Desktop/SHERYIANS%20-COHORT-2.0/pixLume/design-preference/stitch_pixlume_ai_image_editor/pixlume_main_dashboard/code.html), [pixlume_ai_background_remover/code.html](file:///c:/Users/SARVADNYA/OneDrive/Desktop/SHERYIANS%20-COHORT-2.0/pixLume/design-preference/stitch_pixlume_ai_image_editor/pixlume_ai_background_remover/code.html), [pixlume_image_resizer/code.html](file:///c:/Users/SARVADNYA/OneDrive/Desktop/SHERYIANS%20-COHORT-2.0/pixLume/design-preference/stitch_pixlume_ai_image_editor/pixlume_image_resizer/code.html), [pixlume_image_compressor/code.html](file:///c:/Users/SARVADNYA/OneDrive/Desktop/SHERYIANS%20-COHORT-2.0/pixLume/design-preference/stitch_pixlume_ai_image_editor/pixlume_image_compressor/code.html), [pixlume_image_filters/code.html](file:///c:/Users/SARVADNYA/OneDrive/Desktop/SHERYIANS%20-COHORT-2.0/pixLume/design-preference/stitch_pixlume_ai_image_editor/pixlume_image_filters/code.html), [pixlume_format_converter/code.html](file:///c:/Users/SARVADNYA/OneDrive/Desktop/SHERYIANS%20-COHORT-2.0/pixLume/design-preference/stitch_pixlume_ai_image_editor/pixlume_format_converter/code.html), [pixlume_my_images/code.html](file:///c:/Users/SARVADNYA/OneDrive/Desktop/SHERYIANS%20-COHORT-2.0/pixLume/design-preference/stitch_pixlume_ai_image_editor/pixlume_my_images/code.html), [pixlume_billing/code.html](file:///c:/Users/SARVADNYA/OneDrive/Desktop/SHERYIANS%20-COHORT-2.0/pixLume/design-preference/stitch_pixlume_ai_image_editor/pixlume_billing/code.html), [pixlume_settings/code.html](file:///c:/Users/SARVADNYA/OneDrive/Desktop/SHERYIANS%20-COHORT-2.0/pixLume/design-preference/stitch_pixlume_ai_image_editor/pixlume_settings/code.html).
- **Mandatory Stitch Adjustments:**
  - Replace `25 MB` dropzone copy (`pixlume_ai_background_remover` line 373) with dynamic text driven by configured client limits (Free-plan defaults `Max size 10 MB · Max 25 MP`, subject to Cloudinary account-tier confirmation).
  - Remove topbar Notifications bell & topbar Global Search from all workspace pages (`CNF-07`); keep search exclusively on My Images.
  - Prune Settings (`CNF-07`) to ONLY `displayName`, read-only `email`, read-only Google avatar, Logout, and Logout All Devices.
  - Remove `Monthly / Yearly` landing toggle & `500 MB` quota strings (`CNF-06`); render configurable 30-day manual Pro (`100` credits; test placeholder `19900` INR paise = `₹199` kept **unpublished as a confirmed commercial price** until explicitly approved) and Free (`5` credits), plus actual storage usage.
  - Design missing standalone `/pricing`, `/about`, `/privacy`, `/terms`, `404`, and shared Modals using `pixlume_design_system.md` tokens.

#### 5.3 Ordered Tasks
1. **Design System, Typography & UI Primitives:**
   - Configure `tailwind.config.js` with exact Stitch dark palette, radii, spacing, and motion tokens; load `Poppins`, `Source Code Pro`, and `Material Symbols Outlined` in `index.html`; add `.checkerboard-bg` / `.checkerboard-light` & `min-h-screen` layout rules in `index.css`.
   - Build reusable accessible primitives (`Button`, `Badge`, `Card`, `Input`, `Switch`, `Modal`, `ConfirmModal`, `Skeleton`, `Toast`, `EmptyState`, `ErrorAlert`).
2. **Client Infra, Mock API Layer, Production Mock Guard & Multi-Tab Auth Architecture:**
   - Build `src/config/env.js` validating consistent `VITE_MAX_UPLOAD_SIZE_MB` (`10`) & `VITE_MAX_UPLOAD_MEGAPIXELS` (`25`), and **fail-closed production guard**: if `import.meta.env.PROD` (or `VITE_APP_ENV === 'production'`) and `VITE_USE_MOCK_API === 'true'` OR `VITE_API_BASE_URL` is missing, abort with a fatal configuration error state rather than rendering mock data. Also enforce a `vite.config.js` build-time error blocking `vite build` if `VITE_USE_MOCK_API === 'true'` in production mode and excluding `services/mocks/` from production bundles.
   - Build `apiClient.js`: Axios instance (`withCredentials: true`), `X-CSRF-Token` request header reader, and **safe multi-tab token refresh lock** (`navigator.locks.request('pixlume_auth_refresh', ...)` + `BroadcastChannel('pixlume_auth')` in-memory token sync, never writing JWTs to `localStorage`/`sessionStorage`), cleanly delegating to `services/mocks/*` ONLY in non-production mode when `VITE_USE_MOCK_API=true`.
   - Build `services/mocks/{mockStore,mockAuthAdapter,mockImageAdapter,mockBillingAdapter}.js` matching every Section 3.7 frozen contract (including simulated error modes for `402`, `413`, `429`, upload cancel, and Pro 30-day expiry reversion to Free).
3. **Public Marketing Pages & Auth Screens:**
   - Build `PublicNavbar.jsx`, `PublicFooter.jsx`, `LandingPage.jsx` (all 10 Stitch sections, local assets replacing base64/external links, Before/After demo slider, Free `5` vs Pro `100` 30-day manual renewal cards using unpublished placeholder `₹199` in dev/staging preview only, FAQ accordions), `PricingPage.jsx`, `AboutPage.jsx`, `PrivacyPage.jsx`, `TermsPage.jsx`, and `NotFoundPage.jsx`.
   - Build `AuthContext.jsx`, `ProtectedRoute.jsx` (`?redirect=` preservation), and `LoginPage.jsx` (Google OAuth trigger, loading, error states, and **direct redirect to `/dashboard` or `?redirect=`** without intermediate welcome screen pause).
4. **App Shell, Dashboard & Pruned Settings:**
   - Build `AppShell.jsx` (`260px` sidebar, mobile drawer, breadcrumb, credit pill, avatar dropdown with Logout; zero theme toggle, zero notifications bell, zero global topbar search).
   - Build `DashboardPage.jsx` (skeleton state, metric cards, actual `storageUsedBytes` readout without `500 MB` quota, 5 tool launchers, Recent Images grid with empty state).
   - Build `SettingsPage.jsx` containing ONLY: editable `displayName`, read-only `email`, read-only Google `avatarUrl` preview, **Logout**, and **Logout All Devices**.
5. **Upload Validation (`10 MB` & `25 MP` Configurable Limits) & 5 Image Editing Workspaces:**
   - Build `useImageUpload.js` (client MIME check, configured `<= MAX_UPLOAD_SIZE_BYTES` byte check, **async natural pixel resolution check `width * height <= MAX_UPLOAD_PIXELS`**, dynamically syncing with authoritative server limits if returned, `URL.createObjectURL` cleanup, Axios progress simulation, `AbortController` cancel) & `ImageUploader.jsx` (dropzone + existing My Images picker).
   - Build `BeforeAfterSlider.jsx` (pointer, touch & keyboard arrow operable) & `BackgroundRemoverPage.jsx` (Checker/Dark/White backdrops, credit badge, mock cutout preview, simulated `402`/`429`/refund error alerts, PNG download).
   - Build `ResizerPage.jsx` (`16–8000` inputs, live **`width * height <= 25,000,000`** validation, aspect lock, all 6 presets incl. `HD 1920×1080` & `IG Portrait 1080×1350`, `fit/fill/scale/pad` selector), `CompressorPage.jsx` (3 presets + slider + Original/Compressed/`%` savings + size-increase warning), `FiltersPage.jsx` (intensity/toggle + per-filter reset for **all 8 filters**, `Reset All`, `Hold for Original`, **one `"Save & Download"` button**), and `ConverterPage.jsx` (`JPG`/`PNG`/`WebP` cards + alpha flattening warning).
6. **My Images Gallery & Billing Workspace:**
   - Build `MyImagesPage.jsx` (loading skeletons, filter chips incl. `Uploads` & `Filtered`, **My Images search bar**, sort, pagination, actual storage summary, `?imageId=` Edit tool launcher, Download, Delete Confirm Modal).
   - Build `BillingPage.jsx` (plan badge + expiry date, Free `5` / Pro `100` / configurable `₹199` proposed price 30-day manual renewal CTA or clean unavailable state when `checkoutEnabled === false` in Production, simulated checkout flow, Payment History + Credit Activity tables with `tabular-nums`, zero recurring/500 MB copy).

#### 5.4 Affected Files and Folders
- **Existing Files (Do Not Modify):** `PRD.md`, `design-preference/*`, `implementation-plan.md`.
- **Proposed Files to Create:** Full `client/index.html`, `client/tailwind.config.js`, `client/src/**/*` tree (components, pages, contexts, hooks, services, mocks, local landing assets, and frontend test suites).

#### 5.5 Dependencies
- **Previous Phases:** Phase 1 complete (frozen API contracts & Tailwind skeleton).
- **Zero Backend Blockers:** Mock adapters satisfy all data, auth, transform, AI, and billing states offline cleanly.

#### 5.6 Acceptance Criteria
- Every route in PRD Section 11 renders using Dark-Only Neon Lime + Material Symbols Outlined + Poppins/Source Code Pro tokens with zero console errors.
- `vite build` (production mode) aborts immediately if `VITE_USE_MOCK_API=true`, and runtime config fails safely (explicit error screen) rather than silently showing mock data if production env configuration is invalid.
- `AppShell` topbar has no search bar and no notifications bell; `SettingsPage` renders only the 5 approved controls.
- `useImageUpload` enforces preliminary client UX limits matching configured env (`10 MB` & `25 MP` Free-plan defaults; tier confirmation pending) before upload requests, noting backend Resource API check remains authoritative.
- `ResizerPage` validates `16–8000` + `width * height <= 25M`, exposes `"hd"` + 5 other presets + 4 crop modes; `FiltersPage` exposes 8 filter controls, per-filter reset, `Reset All`, and single `"Save & Download"` button.
- Completing mock login redirects immediately to `/dashboard` or `?redirect=` (no `pixlume_auth_success` pause).
- Every view implements loading, empty, success, and error states across `1440px`, `768px`, and `390px` viewports.

#### 5.7 Testing Requirements
- **Frontend Unit & Component Tests (Vitest + React Testing Library — all tests must pass without imposing 100% coverage):**
  - Production mock guard: verify `env.js` throws/blocks if `PROD && VITE_USE_MOCK_API === 'true'` and never silently serves mock responses.
  - `useImageUpload`: MIME, configurable `> 10 MB`, `> 25 MP` (e.g. `6000×5000`), cancel `AbortController`, and `URL.revokeObjectURL` cleanup.
  - Auth & Routing: `ProtectedRoute` `?redirect=` preservation, direct login redirect, `apiClient` multi-tab lock & `BroadcastChannel` refresh coordination.
  - Tools: `ResizerPage` aspect lock + `> 25M` block + `"hd"`/`cropMode`; `CompressorPage` percentage math & `sizeIncreased` alert; `FiltersPage` 8 controls + per-filter reset + `Reset All` + single `"Save & Download"`; `ConverterPage` JPG transparency warning; `BeforeAfterSlider` keyboard arrows.
  - `MyImagesPage` search/filter/re-edit/`ConfirmModal` delete & `SettingsPage` pruned control verification.

#### 5.8 Risks and Blockers
- **Risk:** Frontend mock drift from frozen Section 3.7 contracts. *Mitigation:* Enforce mock responses matching exact field names and envelopes defined in Section 3.7; test switching `VITE_USE_MOCK_API` cleanly.

#### 5.9 Completion Checkpoint
- Complete React SPA passes all Phase 2 UI/mock component tests cleanly, visually matches all adjusted Stitch references at Desktop/Tablet/Mobile widths -> Ready for **Phase 3**.

---

### Phase 3: Complete Backend Development (Independent API & Persistence)

#### 5.1 Objective
Implement the **complete Node.js + Express.js + MongoDB Atlas backend independently** matching all Section 3.7 frozen API contracts, building cleanly from Non-Blocking HTTP Core -> **9 Models** (`8 PRD + 1 proposed ProcessingOperation`) & `creditService` + `recoveryWorker` -> Auth/Users -> Authoritative Uploads & Read APIs -> Transforms -> ClearBackdrop AI Proxy -> Deletion -> Razorpay Orders, 7-step Upgrade TX & Durable Webhooks.
- **Expected Outcome:** A production-structured Express REST API with non-blocking DB-independent `/health` `503` boot behavior, graceful shutdown, durable operation crash recovery, immutable credit ledger, bidirectional Free <-> Pro ACID transactions, CSRF + tiered rate limiters, and a passing `MongoMemoryReplSet` test suite ready for Phase 4 wiring.
- **PRD Requirements Covered:** All backend sections across PRD Sections 13, 14, 15, 16, 17, 18, 20, and 21 (incorporating all Approved Decisions and Section 4 technical corrections).

#### 5.2 API & Contract References
- Frozen REST API Contracts in **Section 3.7**.
- Database Schemas & Transaction Rules in **Section 3.4**.
- Verified ClearBackdrop Contract in **Section 3.8 & Section 10 of Approved Decisions**.

#### 5.3 Ordered Tasks
1. **Non-Blocking Startup, Independent Health `503`, Graceful Shutdown, CSRF & Rate Limiters:**
   - Implement `config/env.js` (Zod fail-fast validation; Free-plan configurable upload defaults `MAX_UPLOAD_SIZE_MB=10`, `MAX_UPLOAD_MEGAPIXELS=25` with actual Cloudinary tier confirmation marked pending; `FREE_PLAN_MONTHLY_CREDITS=5`, `PRO_PLAN_MONTHLY_CREDITS=100`, configurable `PRO_PLAN_PRICE_PAISE=19900` kept as an **unpublished test placeholder until explicit commercial approval**; `GLOBAL_RATE_LIMIT_MAX=1000`; **reject startup if `APP_ENV === 'production'` and `RAZORPAY_KEY_ID` starts with `rzp_test_`**).
   - Implement **non-blocking `server.js` startup & `config/db.js`**: call `app.listen(PORT)` immediately without blocking on initial MongoDB connection; initialize MongoDB asynchronously via `initDBConnectionWithRetry()` (exponential backoff retry + `connected`/`disconnected`/`reconnected` handlers); start `recoveryWorker.js` once DB is connected and pause on disconnect; wire `SIGINT`/`SIGTERM` **graceful shutdown** (`server.close()`, stop worker, close Mongoose cleanly).
   - Mount `GET /api/v1/health` BEFORE `dbReadyMiddleware.js` so `/health` never depends on DB boot readiness or Mongoose buffering and always returns `200 OK` (`database: "connected"`) or **`503 Service Unavailable`** (`DB_UNAVAILABLE`) immediately when disconnected; reject DB-backed API routes fast via `dbReadyMiddleware.js` with `503` during outages.
   - Configure `app.js` pipeline: `trust proxy`, `/api/v1/health`, raw-body parser on `POST /api/v1/payments/webhook` BEFORE `express.json()`, `helmet()`, allowlisted `FRONTEND_URL` CORS (`credentials: true`), `cookie-parser()`, `rateLimiters.js` (`1000 req / 15 min` global + stricter Auth, Upload/Transform, and AI limiters), `csrfMiddleware.js` (`GET /api/v1/auth/csrf`, double-submit `X-CSRF-Token` + `Origin` verify), `dbReadyMiddleware.js`, Zod validator, and sanitized `errorHandler.js`.
2. **Database Models (`9` Collections), Immutable Ledger, `creditService` & `recoveryWorker`:**
   - Implement all **9 Mongoose models** (`8 PRD + 1 proposed technical addition`): `User`, `RefreshToken` (TTL index), `Subscription` (partial unique `active` index), `UsageCredit`, `CreditTransaction` (strictly **append-only immutable ledger** + sparse unique `idempotencyKey`), `Image`, `Payment`, `WebhookEvent` (compound unique `{ provider, eventId }` + `processingStatus` & lease/retry fields), and **`ProcessingOperation`** (`[PROPOSED TECHNICAL ADDITION]` — unique `{ userId, requestKey }`, `operationId`, `status` state machine, deterministic `processedPublicId`, lease & attempt fields).
   - Build `config/plans.js` & **`creditService.js`**:
     - Implement unified **`syncSubscriptionAndCredits(userId, session?)`** running **before reading balances** and **before every credit debit**: runs the **exact 6-step Expired-Pro-to-Free TX** inside `withTransaction()` (`(1)` detect `currentPeriodEnd < now`, `(2)` expire active Pro FIRST preserving partial unique active index, `(3)` create active Free subscription, `(4)` update `User.activeSubscriptionId`, `(5)` reset `UsageCredit` to `FREE_PLAN_MONTHLY_CREDITS`, `(6)` insert immutable `'plan_downgrade_expiry'` ledger entry), and resets elapsed active Free periods cleanly.
     - Implement atomic **`deductCreditsForOperation`** (`{ availableCredits: { $gte: cost } }` + deterministic `deduct:<opId>` immutable ledger insert) and idempotent **`refundCreditsOnFailure`** (`refund:<opId>` ledger guard preventing double-refunds).
   - Build **`workers/recoveryWorker.js`** (DB-backed lease sweep) handling: **(a)** crash after credit deduction (`credit_deducted`), **(b)** crash while ClearBackdrop is running (`provider_called`), **(c)** crash after provider response / before DB `Image` persistence (`provider_completed` / `cloudinary_persisted` — finalizing `Image` if deterministic `processedPublicId` exists cleanly or destroying partial blob + refunding safely), **(d)** crash during refund (`refund_pending`), **(e)** duplicate retries (`{ userId, requestKey }`), and **(f)** stalled/interrupted `WebhookEvent` records (`received`/`failed_retryable`).
3. **Google OAuth, Transactional Provisioning & User/Dashboard APIs:**
   - Implement `authService.js` (`google-auth-library` code exchange + `email_verified === true` check) wrapping new-user provisioning (`User` + active `free` `Subscription` + `5`-credit `UsageCredit` + `User.activeSubscriptionId` + `signup_grant` `CreditTransaction`) in a **MongoDB transaction (`withTransaction`)**.
   - Implement dual-token JWT strategy (`HS256`, distinct 256-bit+ secrets), SHA-256 refresh hashes, rotation + `familyId` reuse revocation, single/all-device logout (`POST /auth/google`, `/auth/refresh`, `/auth/logout`, `/auth/me`), and `authMiddleware.js`.
   - Implement `/users/profile` (`GET`/`PATCH` allowing `displayName` & `editorBackdrop`; rejecting email/role/avatar/unsupported fields) and `/dashboard/summary` (calling `syncSubscriptionAndCredits`, aggregating `storageUsedBytes` over `ready` assets).
4. **Cloudinary Authoritative Upload Verification & Image Read APIs:**
   - Implement `cloudinaryService.js` and `/images/upload-signature` (performing preliminary client metadata checks + returning active configurable caps: Free-plan defaults `10 MB` / `25 MP`, actual tier confirmation pending).
   - Implement **`POST /api/v1/images` with authoritative Resource API verification**: ignore client-supplied `width`/`height`/`bytes`, fetch actual metadata from Cloudinary (`cloudinary.api.resource(publicId)`), validate `bytes <= MAX_UPLOAD_SIZE_BYTES`, `width * height <= MAX_UPLOAD_PIXELS`, allowed image format, and user folder ownership — **reject and immediately destroy (`cloudinary.uploader.destroy`) invalid assets BEFORE saving `Image` in MongoDB or allowing processing**.
   - Build **`GET /api/v1/images`** (paginated, filterable, ReDoS-safe filename search, sortable, `meta.storageUsedBytes` aggregation) and **`GET /api/v1/images/:imageId`** (ownership-scoped detail fetch) immediately alongside uploads.
5. **Cloudinary Transformation APIs & Downloads:**
   - Implement `transformValidators.js`, `transformService.js`, `POST /api/v1/transforms/{resize,compress,filters,convert}` (`preview` vs `save` materialization; Resizer `16–8000` & `width * height <= 25M`, `"hd"`, `fit/fill/scale/pad`; 8 filters; transparency detection; byte-savings readout), and `GET /api/v1/images/:imageId/download`.
6. **ClearBackdrop AI Proxy (with Durable `ProcessingOperation` & `recoveryWorker`):**
   - Implement **optional internal Pixlume optimization** helper on `cloudinaryService.js` (when enabled via `CLEARBACKDROP_MAX_LONGEST_SIDE=2500`, uses `c_limit,w_2500,h_2500` so longest side `<= 2500 px` — explicitly a Pixlume internal optimization, not a ClearBackdrop provider limit), verifying input `<= 15 MB`.
   - Implement `clearBackdropService.js` targeting verified **`POST https://clearbackdrop.com/api/v1/remove-background`** (non-`www`), **`X-API-Key`**, **`multipart/form-data`** field **`"image"`**, returning binary transparent PNG (`80/day` & `40/hour` Free key quota shared across all requests using the same key).
   - Implement `POST /api/v1/ai/remove-background`: verify ownership & unique `{ userId, requestKey }` `ProcessingOperation` -> `syncSubscriptionAndCredits` -> atomic `deductCreditsForOperation` (`status: 'credit_deducted'`) -> `status: 'provider_called'` -> ClearBackdrop call -> `status: 'provider_completed'` -> validate output PNG `<= MAX_UPLOAD_SIZE_BYTES` (`10 MB` Free default) & upload to deterministic `processedPublicId` (`status: 'cloudinary_persisted'`) -> save `Image` (`status: 'completed'`); on `429`/timeout/error/`> 10 MB` PNG, enter `'refund_pending'` and execute idempotent `refundCreditsOnFailure` -> `'refunded'`, backed by `recoveryWorker.js` across process crashes.
7. **Image Deletion, Bidirectional Subscription TX & Durable Razorpay Webhooks:**
   - Implement `DELETE /api/v1/images/:imageId` (destroying Cloudinary asset first, soft-deleting DB doc second).
   - Implement `razorpayService.js` (Orders API only; server-authoritative `PRO_PLAN_PRICE_PAISE` — proposed `19900` INR paise kept **unpublished as a confirmed commercial price** until explicit approval; zero recurring billing; `APP_ENV=production` Test Mode prohibition):
     - Execute **`fulfillCapturedPayment`** inside one MongoDB `withTransaction()` using the **exact 7 steps**: `(1)` verify captured payment & `creditsGranted === 0` idempotency -> `(2)` **expire existing active Free subscription FIRST** (preserving active unique index) -> `(3)` create new active 30-day Pro subscription -> `(4)` update `User.activeSubscriptionId` -> `(5)` update `UsageCredit` to Pro allowance -> `(6)` create immutable `'plan_upgrade'` `CreditTransaction` -> `(7)` link `Payment.subscriptionId` & set `creditsGranted` / `status: 'captured'`.
     - Implement **`POST /api/v1/payments/webhook`**: read **`x-razorpay-event-id`**, verify raw `Buffer` `X-Razorpay-Signature` via `crypto.timingSafeEqual()`, atomically insert/deduplicate `WebhookEvent` with `processingStatus: 'received'` **persisted to MongoDB BEFORE returning `200 OK`**, process captured/failed events idempotently, and let **`recoveryWorker.js` reconcile stalled/interrupted `WebhookEvent` records** without relying solely on Razorpay retries. Expose `/subscriptions/plans`, `/subscriptions/current`, `/payments/{orders,verify,webhook,history}`, and `/credits/{balance,transactions}`.

#### 5.4 Affected Files and Folders
- **Existing Files (Do Not Modify):** `PRD.md`, `design-preference/*`, `implementation-plan.md`, `client/` UI.
- **Proposed Files to Create:** Full `server/src/**/*` (`config/`, `middleware/`, `models/`, `workers/recoveryWorker.js`, `services/`, `controllers/`, `routes/`, `validators/`), plus `server/tests/**/*`.

#### 5.5 Dependencies
- **Previous Phases:** Phase 1 complete (frozen API contracts & `server/` skeleton); Phase 2 frontend already complete independently.
- **External Services & Keys:** MongoDB Atlas Dev/Staging replica set, Google OAuth credentials, Cloudinary account (`10 MB`/`25 MP` Free-plan initial defaults; actual Cloudinary account-tier confirmation pending), ClearBackdrop API key (`80/day`, `40/hour` free quota shared per key), Razorpay Staging Test Mode keys.

#### 5.6 Acceptance Criteria
- Express HTTP server starts non-blockingly (`app.listen()` succeeds immediately even while MongoDB is down), `GET /api/v1/health` returns **`503`** independently when disconnected and `200 OK` upon DB recovery, DB-backed routes fail fast (`503`), and `SIGINT`/`SIGTERM` shut down cleanly.
- Every endpoint matches frozen Section 3.7 request/response/error contracts cleanly.
- **Authoritative Upload Validation:** `POST /images` ignores spoofed client `width`/`height`/`bytes`, verifies via Cloudinary Resource API (`cloudinary.api.resource`), and **rejects + destroys (`cloudinary.uploader.destroy`) invalid assets BEFORE saving `Image` in MongoDB or permitting processing**.
- **Durable Crash Recovery & Immutable Ledger:** Every AI background removal runs against `ProcessingOperation` (`9th` collection), `CreditTransaction` remains strictly append-only/immutable, and `recoveryWorker.js` cleanly resolves crashes after credit deduction, during ClearBackdrop call, after provider response before Cloudinary/DB persistence, during refunds, and on duplicate client retries without credit loss or double-refunds.
- **Bidirectional Subscription Transactions:** Signup provisioning, **7-step Pro upgrade TX**, and **6-step Expired-Pro-to-Free downgrade TX** (`syncSubscriptionAndCredits`) execute atomically via `withTransaction()` while preserving `{ userId: 1 }` partial `active` uniqueness.
- **Razorpay Webhook Durability:** Webhook handler reads `x-razorpay-event-id`, verifies raw-body HMAC, atomically deduplicates & persists `WebhookEvent` (`processingStatus: 'received'`) BEFORE returning `200 OK`, reconciles stalled/interrupted webhooks via `recoveryWorker.js` without relying only on Razorpay retries, and guarantees once-only payment fulfillment (`creditsGranted === 0`).
- CSRF (`X-CSRF-Token` + Origin), `1000/15m` global + strict route limiters, Resizer `16–8000` + `width * height <= 25M`, unpublished `PRO_PLAN_PRICE_PAISE` (`19900` pending commercial approval), and `APP_ENV=production` `rzp_test_*` rejection all operate as specified.

#### 5.7 Testing Requirements
- **Backend Automated Suite (Vitest + Supertest + `MongoMemoryReplSet` — mocked 3rd-party SDKs/HTTP; no artificial 100% coverage rule):**
  - **Non-Blocking Startup & Health:** Start Express against unreachable Mongo URI -> verify HTTP listener responds immediately with `/api/v1/health` **`503`** and DB routes return `503`, reconnect DB -> verify `/health` flips to **`200 OK`**, and verify `SIGTERM` graceful shutdown drains HTTP + worker + DB cleanly.
  - Auth & Security: CORS, CSRF rejection (`403`), `1000/15m` global vs strict route rate limiters, Google login validation, TX signup rollback, refresh token rotation, `familyId` replay revocation, single/all-device logout.
  - **Bidirectional Subscription & `creditService` TXs (`MongoMemoryReplSet`):** Verify BOTH **Free -> Pro 7-step upgrade TX** AND **Expired Pro -> Free 6-step downgrade TX** (preserving `{ userId: 1 }` `active` unique index, `Payment.subscriptionId` link, `User.activeSubscriptionId` switch, and Free monthly rollover), `$gte` concurrency race (`2` parallel calls on `1` credit), and append-only immutability of `CreditTransaction`.
  - **Durable `ProcessingOperation` Recovery Suite:** Simulate crashes across all 5 failure points (`credit_deducted`, `provider_called`, `provider_completed` vs `cloudinary_persisted`, `refund_pending`, and concurrent duplicate `requestKey`) -> run `recoveryWorker` pass -> assert exact single credit outcome, zero orphan assets, and zero duplicate ledger refunds.
  - **Authoritative Upload Verify & Destroy:** Send spoofed client dims (`640x480` on `/upload-signature` or direct oversized Cloudinary mock asset returning `12 MB` / `30 MP` on `cloudinary.api.resource`) to `POST /images` -> assert **`413`** rejection, **`cloudinary.uploader.destroy` called**, and **0 MongoDB `Image` documents persisted**; test `GET /images` ReDoS-safe search/`storageUsedBytes`, `GET /images/:id`, and `DELETE` ownership isolation.
  - Transforms & ClearBackdrop (`width * height > 25M`, `"hd"`, 8 filters, compression, convert, `POST https://clearbackdrop.com/api/v1/remove-background`, `X-API-Key`, `multipart "image"`, binary PNG response, `< 15 MB` cap, optional `<= 2500 px` optimization, `429` refund, `> 10 MB` PNG refund).
  - **Razorpay & Webhook Durability:** Verify `409` active Pro block, server pricing, timing-safe HMAC, **`x-razorpay-event-id` durable `'received'` persistence prior to `200 OK`**, interrupted-webhook recovery via `recoveryWorker` (without webhook redelivery), concurrent verify+webhook race inside `MongoMemoryReplSet` TX, and production `rzp_test_*` boot guard.

#### 5.8 Risks and Blockers
- **Risk (`RSK-01`):** ClearBackdrop Free key (`80/day`, `40/hour`) shared quota hit during automated/manual backend tests. *Mitigation:* Mock ClearBackdrop HTTP in Vitest suite and save real key strictly for controlled smoke tests; always refund user credit on `429`.
- **Risk (`RSK-02`):** ClearBackdrop PNG output `> 10 MB`. *Mitigation:* Check size before Cloudinary upload and refund credit cleanly if `> 10 MB`.

#### 5.9 Completion Checkpoint
- Complete Express REST API passes every `MongoMemoryReplSet` test case matching frozen Section 3.7 contracts -> Ready for **Phase 4**.

---

### Phase 4: Frontend-Backend Integration

#### 5.1 Objective
Connect the completed Phase 2 React SPA to the completed Phase 3 Express REST API by replacing all frontend mock adapters with live HTTP/Axios calls, verifying CSRF cookies, multi-tab token refresh coordination, real Google OAuth, real Cloudinary uploads/transformations, live ClearBackdrop background removal, real My Images persistence, and Razorpay Test Mode Checkout in Local/Staging.
- **Expected Outcome:** Complete end-to-end pixlume SaaS user workflows running seamlessly across real Browser <-> Express API <-> MongoDB Atlas <-> Cloudinary <-> ClearBackdrop <-> Razorpay Test Mode with zero mock data active in the app bundle.
- **PRD Requirements Covered:** End-to-end wiring of Sections 10, 14, 15, 16, 17, 20, and Section 21 (E2E & Third-Party Acceptance Criteria).

#### 5.2 Design & Contract References
- [implementation-plan.md](file:///c:/Users/SARVADNYA/OneDrive/Desktop/SHERYIANS%20-COHORT-2.0/pixLume/implementation-plan.md) Section 3.5 (Auth/CSRF/Multi-Tab), Section 3.6 (Upload/Processing Flow), Section 3.7 (Frozen API Contracts).

#### 5.3 Ordered Tasks
1. **Disable Mocks & Verify Fail-Safe Production Auth:**
   - Configure `VITE_USE_MOCK_API=false` in local/staging/production integration `.env` configs; verify production `vite build` blocks `VITE_USE_MOCK_API=true`, strips `services/mocks/`, and renders an explicit fatal error state rather than mock data if API connectivity is misconfigured.
   - Connect `GET /api/v1/auth/csrf` initialization + `X-CSRF-Token` header on state-changing requests, `@react-oauth/google` real Google auth-code flow -> `POST /api/v1/auth/google`, silent `POST /api/v1/auth/refresh` on page reload, multi-tab `navigator.locks` + `BroadcastChannel` refresh coordination, direct `/dashboard` / `?redirect=` navigation, and single/all-device Logout.
2. **Connect Dashboard, Settings & Pricing:**
   - Wire `DashboardPage` to live `GET /api/v1/dashboard/summary` (real credits, synchronized plan status, real `storageUsedBytes`, real `recentImages`).
   - Wire `SettingsPage` to `GET`/`PATCH /api/v1/users/profile` (`displayName` update syncing topbar/sidebar greetings cleanly, read-only email & Google avatar, Logout & Logout All Devices).
   - Wire `LandingPage` & `PricingPage` plan cards to live `GET /api/v1/subscriptions/plans` (rendering Free `5` credits, and displaying Pro as pending/disabled in production while `PRO_CHECKOUT_ENABLED=false` or showing configurable test value `₹199` exclusively in Dev/Staging until commercial approval).
3. **Connect Cloudinary Direct Uploads & Image Read APIs:**
   - Connect `useImageUpload.js` -> `POST /api/v1/images/upload-signature` (preliminary client UX check matching backend caps) -> real Axios direct multipart upload to Cloudinary (`onUploadProgress` & `AbortController` cancel) -> `POST /api/v1/images` authoritative Resource API verification (handling `413` rejection if actual Cloudinary dimensions/bytes exceed configured caps) -> refresh Dashboard/My Images.
   - Connect `ImageUploader.jsx` picker & `?imageId=` deep-linking across all 5 editors to live `GET /images` and `GET /images/:imageId`.
4. **Connect 4 Image Editing Tools (Live Cloudinary Transforms):**
   - Connect `ResizerPage`, `CompressorPage`, `FiltersPage` (`"Save & Download"` sending `action: 'save'` then triggering `GET /images/:id/download`), and `ConverterPage` to live `/transforms/*` endpoints.
5. **Connect AI Background Remover (Live ClearBackdrop Proxy):**
   - Connect `BackgroundRemoverPage` to `POST /api/v1/ai/remove-background`; verify live binary transparent PNG retrieval (and optional Pixlume `<= 2500 px` downscale optimization), transparent PNG upload to Cloudinary, `BeforeAfterSlider` cutout inspection, live credit balance update in `AuthContext`/topbar, PNG download, and clear UX feedback on `402`, `429` shared-quota refund, or `> 10 MB` output refund.
6. **Connect My Images Gallery & Live Deletion:**
   - Wire `MyImagesPage` live `GET /api/v1/images` (filter chips, in-page search, sort, pagination, `meta.storageUsedBytes`), `Edit` launcher (`?imageId=`), `GET /images/:id/download`, and `DELETE /images/:id` confirming simultaneous Cloudinary destroy + MongoDB soft-delete.
7. **Connect Billing & Razorpay Test Mode Checkout (Dev/Staging Only):**
   - Load `https://checkout.razorpay.com/v1/checkout.js`, wire `Upgrade to Pro` / `Renew Pro (30 Days)` -> `POST /payments/orders` -> Razorpay Test Checkout modal -> `POST /payments/verify` -> webhook reconciliation verification -> live Credit Activity & Payment History tables.

#### 5.4 Affected Files and Folders
- **Existing Files (Do Not Modify):** `PRD.md`, `design-preference/*`.
- **Proposed Files to Update:** `client/.env.example`, `client/src/services/*.js`, `client/src/context/AuthContext.jsx`, `client/src/pages/app/*.jsx`, `server/.env.example` (aligned origins).

#### 5.5 Dependencies
- **Previous Phases:** Phases 2 and 3 complete.
- **External Credentials:** Active local/staging Google OAuth, Cloudinary, ClearBackdrop (`80/day` & `40/hour` free quota shared per API key), MongoDB Atlas Staging, and Razorpay Test Mode credentials.

#### 5.6 Acceptance Criteria
- Real Google OAuth login succeeds, sets `HttpOnly` refresh + CSRF cookies, redirects directly to `/dashboard` or `?redirect=`, and survives page reload silently across two simultaneous browser tabs without tripping `REFRESH_TOKEN_REUSED`.
- Attempting a production Vite build with `VITE_USE_MOCK_API=true` fails the build cleanly, and live integrated frontend contains zero active mock fallbacks.
- Real file uploads run preliminary client checks (`10 MB` & `25 MP` Free defaults) and pass authoritative backend `POST /images` Cloudinary Resource API verification, appear in `/images` & `/dashboard`, and reject/destroy oversized uploads cleanly.
- All 4 Cloudinary transforms and ClearBackdrop AI removal save persisted assets (`parentImageId` linked, `ProcessingOperation` completed) in MongoDB & Cloudinary and download valid files.
- Razorpay Test Mode payment in Local/Staging completes the 7-step Pro upgrade TX (`100` credits, 30 days, configurable unpublished placeholder `PRO_PLAN_PRICE_PAISE`) strictly once across `/verify`, durable `x-razorpay-event-id` webhook receipt, and `recoveryWorker`, syncing Payment History and Credit Activity (and reversible via expiry downgrade TX).

#### 5.7 Testing Requirements
- **Integrated Full-Stack Smoke Tests:** Real browser checks across every workflow: Login -> Reload across 2 open tabs -> Upload (`< 10 MB` & rejection test `> 10 MB` / `> 25 MP`) -> BG Removal -> Resize (`hd`, custom `<= 25M`) -> Compress -> Filters (`"Save & Download"`) -> Convert -> My Images search/re-edit/delete -> Settings update & Logout All Devices -> Razorpay Test Checkout (in Dev/Staging).
- Monitor ClearBackdrop Free key budget (`80/day`, `40/hour`) carefully during live integration runs.

#### 5.8 Risks and Blockers
- **Risk (`RSK-03`):** `POST /api/v1/payments/webhook` unreachable on `localhost` during local Razorpay testing. *Mitigation:* Use Staging Render HTTPS URL (Phase 7) or temporary dev tunnel strictly for webhook callback verification, while verifying HMAC logic deterministically in Phase 3 Supertest runs.

#### 5.9 Completion Checkpoint
- Zero mock API dependency active, all live integrations wired and passing E2E workflow verification -> Ready for **Phase 5**.

---

### Phase 5: Security Audit & Hardening

#### 5.1 Objective
Execute a systematic security audit and penetration hardening pass across the integrated application — verifying CSRF enforcement, multi-tab refresh safety under concurrency, strict ownership isolation (IDOR prevention), file/pixel validation bypasses, rate limits, secret isolation, payment HMAC security, and Razorpay Test Mode Production restrictions.
- **Expected Outcome:** All PRD Section 18 security controls and Section 4 technical safeguards verified against adversarial inputs with zero high/critical vulnerabilities.
- **PRD Requirements Covered:** Section 18 (All 15 security rules), Section 21 (Security Validation column).

#### 5.2 Design & Contract References
- Section 3.5 (Auth/CSRF/Multi-Tab), Section 3.8 (Integration Constraints), Section 3.9 (Security, Rate Limiting & Recovery Guarantees).

#### 5.3 Ordered Tasks
1. **Frontend Bundle, Mock Exclusion & Secret Leak Audit:** Run production `vite build` on `client/` verifying: (a) `vite build` **aborts cleanly** when `VITE_USE_MOCK_API=true`, (b) `dist/` contains **zero mock adapters/mock fixtures** and zero backend secrets (`CLOUDINARY_API_SECRET`, `CLEARBACKDROP_API_KEY`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `JWT_*`, `MONGODB_URI`, `GOOGLE_CLIENT_SECRET`), (c) production runtime fails safely (error UI) instead of displaying mock data if `VITE_API_BASE_URL` fails or is missing, and (d) zero JWT persistence in `localStorage`/`sessionStorage`.
2. **Auth, CSRF & Multi-Tab Concurrency Audit:** Verify `algorithms: ['HS256']`, tampered CSRF token / cross-origin POST rejection (`403`), replay detection revoking whole `familyId` on old cookie reuse, and concurrent 2-tab reload/401 burst passing cleanly via Web Lock + `BroadcastChannel` without false family revocation.
3. **Upload & Authoritative Asset Verification Audit:** Test bypassed client requests attempting `> 10 MB`, `> 25 MP` spoofed payloads (`width`/`height` lied in `/upload-signature` vs oversized file uploaded directly to Cloudinary), non-image MIME (`svg`/`html`/`pdf`), verifying `POST /images` ignores client hints, checks Cloudinary Resource API, and destroys violating assets cleanly; verify cross-user `cloudinaryPublicId`, Resizer `8000×8000` (`64 MP > 25 MP`), ReDoS regex payloads on `GET /images?search=`, and unowned `imageId` access (`404`/`403`).
4. **Rate Limiting, Non-Blocking Health & Recovery Resilience Audit:** Verify global limiter permits configurable **`1000 req / 15 min`** burst while Auth, Transform, and AI routes enforce stricter throttling; test `GET /api/v1/health` returning **`503`** both when MongoDB is unreachable at startup and after mid-run disconnect; verify `helmet()` headers and zero stack traces in `NODE_ENV=production`.
5. **Payment, Webhook Durability & Production Test-Mode Guard Audit:** Verify client price-tampering rejection, `crypto.timingSafeEqual()` verification on `/payments/verify` & raw-body `/payments/webhook`, **`x-razorpay-event-id`** atomic dedup + durable `'received'` persistence prior to `200`, `recoveryWorker` replay on interrupted events, and confirm `APP_ENV=production` refuses boot or keeps Pro checkout disabled (`PRO_CHECKOUT_ENABLED=false`) until live keys AND approved commercial pricing are configured.

#### 5.4 Affected Files and Folders
- **Existing Files (Do Not Modify):** `PRD.md`, `design-preference/*`.
- **Proposed Files to Create/Update:** Dedicated security audit tests (`server/tests/security/*.test.js`), hardening patches in `server/src/middleware/` and `client/src/services/apiClient.js`.

#### 5.5 Dependencies
- **Previous Phases:** Phase 4 complete.

#### 5.6 Acceptance Criteria
- Production build grep confirms zero leaked backend secrets, zero mock adapters/data, `vite build` rejects `VITE_USE_MOCK_API=true`, and zero `localStorage` tokens.
- Adversarial tests fail closed (`400`/`401`/`403`/`404`/`413`/`429`) across CSRF, IDOR, token replay, ReDoS, MIME/pixel spoofing, and tampered Razorpay signatures.
- Multi-tab refresh stress test completes without triggering `REFRESH_TOKEN_REUSED`.
- `APP_ENV=production` blocks Razorpay Test Mode keys; `GET /health` returns `503` when DB disconnects.

#### 5.7 Testing Requirements
- Run automated security regression suite in `server/tests/security/` and manual browser DevTools network/storage inspection. (All security tests pass without imposing a 100% line-coverage threshold).

#### 5.8 Risks and Blockers
- **Risk:** Express middleware ordering flaw causing `express.json()` to consume webhook raw body or CSRF check to block Razorpay webhooks. *Mitigation:* Audit exact middleware mount order in `server/src/app.js`.

#### 5.9 Completion Checkpoint
- Security audit passes with zero critical/high findings -> Ready for **Phase 6**.

---

### Phase 6: Functional, Integration, Responsive & Accessibility Testing

#### 5.1 Objective
Run comprehensive consolidated functional, integration (`MongoMemoryReplSet`), responsive viewport (`1440px`, `768px`, `360px–390px`), and WCAG 2.1 Level AA accessibility QA across the full integrated application.
- **Expected Outcome:** All automated test suites pass reliably without skipped/relaxed assertions, responsive layouts adapt cleanly without horizontal overflow, and keyboard/screen-reader accessibility works across every core tool and modal.
- **PRD Requirements Covered:** Section 9 (All `NFR-*`), Section 21 (UI, Backend, End-to-End Acceptance Criteria).

#### 5.2 Design References
- Visual & contrast parity across all 14 Stitch `code.html` files and [pixlume_design_system.md](file:///c:/Users/SARVADNYA/OneDrive/Desktop/SHERYIANS%20-COHORT-2.0/pixLume/design-preference/stitch_pixlume_ai_image_editor/pixlume_design_system.md).

#### 5.3 Ordered Tasks
1. **Consolidated Automated Test Run (No 100% Coverage Gate):**
   - Execute full backend `vitest` + `supertest` + `MongoMemoryReplSet` suite (non-blocking `server.js` `503` startup + graceful shutdown, Auth, bidirectional 7-step Pro upgrade + 6-step Pro-expiry-to-Free TX & monthly reset, `ProcessingOperation` + `recoveryWorker` 5-scenario crash recovery & immutable `CreditTransaction`, authoritative Cloudinary Resource API `10 MB`/`25 MP` verify/destroy, `GET/DELETE /images`, 4 Transforms, ClearBackdrop `15 MB`/shared-key `429`/`> 10 MB` refunds + optional `<= 2500 px` Pixlume optimization, durable `x-razorpay-event-id` webhook recovery + Razorpay TX fulfillment).
   - Execute full frontend `vitest` + `@testing-library/react` suite. All defined suites must pass cleanly with zero skipped assertions (without blocking on an arbitrary 100% coverage target).
2. **Cross-Viewport Responsive QA (`1440px`, `768px`, `390px`, `360px`):**
   - Verify landing page hero/grids/sliders, mobile navigation drawer open/close/focus-trap, `12-col` editor canvas-control stacking on tablet/mobile, `My Images` `3->2->1` column responsive grid, billing `tabular-nums` tables horizontal scroll safety, and `44px+` touch targets.
3. **Accessibility (WCAG 2.1 Level AA) & Visual Parity Audit:**
   - Verify keyboard-only operation (`Tab`, `Enter`, `Space`, `Escape`, Arrow keys on `BeforeAfterSlider`, Upload Dropzone, FAQ `<details>`, ConfirmModal, tool tabs).
   - Verify visible `#D5FF40` `:focus-visible` outlines, contrast ratios (`>= 4.5:1`), ARIA labels on icon buttons (`Material Symbols Outlined`), zero purple/blue/pink color drift, zero backdrop-blur, and all loading/empty/success/error states.

#### 5.4 Affected Files and Folders
- **Existing Files (Do Not Modify):** `PRD.md`, `design-preference/*`.
- **Proposed Files to Create/Update:** Consolidated integration/accessibility fixes across `client/src/` & `server/tests/`.

#### 5.5 Dependencies
- **Previous Phases:** Phases 4 and 5 complete.

#### 5.6 Acceptance Criteria
- Every backend (`MongoMemoryReplSet`) and frontend test suite runs green with zero skipped or weakened assertions.
- Zero horizontal scrollbars or clipped controls across `1440px`, `768px`, `390px`, and `360px` viewports.
- Full keyboard navigation + screen-reader landmarks/labels pass across Landing, Login, Dashboard, all 5 Editors, My Images, Billing, and Settings.

#### 5.7 Testing Requirements
- Full E2E UI regression pass + automated test command execution across `client/` and `server/`, verifying zero uncaught console errors or broken images/SVGs.

#### 5.8 Risks and Blockers
- **Risk:** Touch drag interference on `BeforeAfterSlider` or memory pressure decoding large `25 MP` files on low-RAM mobile browsers. *Mitigation:* Add explicit `touch-action: none` on slider track and verify immediate `ImageBitmap` / `URL.revokeObjectURL` cleanup.

#### 5.9 Completion Checkpoint
- Functional, integration, responsive, and accessibility suites pass cleanly -> Ready for **Phase 7**.

---

### Phase 7: Staging & Production Deployment (Vercel + Render + MongoDB Atlas)

#### 5.1 Objective
Deploy Pixlume cleanly across **separate Staging and Production environments** on Vercel (Frontend) + Render (Backend) + MongoDB Atlas (isolated Staging vs. Production databases), ensuring **Razorpay Test Mode stays restricted to Staging**, configuring HTTPS cross-domain proxy/cookies, verifying `/api/v1/health` (`200` / `503`), and configuring live webhooks.
- **Expected Outcome:** Both Staging (full Razorpay Test Mode QA) and Production (isolated database, isolated Cloudinary namespace, production-hardened payment mode) run live over HTTPS with persistent Safari/Chrome cookies and verified health checks.
- **PRD Requirements Covered:** Section 7 (Deployment Targets), Section 16.2 (Cross-Domain Cookies), Section 19, Section 20 (Phase 10 deploy equivalents), Section 22 (`RSK-04`, `RSK-05`).

#### 5.2 Design & Architecture References
- Section 3.5 (Vercel `/api/*` rewrite / custom subdomain cookie alignment), Section 3.10 (Staging vs. Production env matrix).

#### 5.3 Ordered Tasks
1. **Provision Isolated Staging & Production Infrastructure:**
   - **MongoDB Atlas:** Provision separate Staging (`pixlume_staging`) and Production (`pixlume_prod`) replica-set databases with distinct least-privilege credentials and Atlas network rules.
   - **Cloudinary & Google OAuth:** Configure isolated Cloudinary folder prefixes (`pixlume/staging` vs. `pixlume/prod`) or distinct accounts, confirm the actual Cloudinary account tier (updating configurable limits only if moving off Free defaults), and register Staging Preview URL + Production Vercel URL inside Google Cloud Console OAuth origins/redirect URIs.
2. **Deploy & Verify Staging Environment (Razorpay Test Mode Enabled):**
   - Deploy Render Staging API (`APP_ENV=staging`, `MONGODB_URI=<staging>`, `RAZORPAY_KEY_ID=rzp_test_*`, `PRO_CHECKOUT_ENABLED=true`, `PRO_PLAN_PRICE_PAISE=19900` Staging test placeholder, `GLOBAL_RATE_LIMIT_MAX=1000`, `CLEARBACKDROP_API_URL=https://clearbackdrop.com/api/v1/remove-background`, dedicated Staging `CLEARBACKDROP_API_KEY` or monitored quota sharing).
   - Deploy Vercel Staging SPA (`VITE_USE_MOCK_API=false`, `VITE_MAX_UPLOAD_SIZE_MB=10`, `VITE_MAX_UPLOAD_MEGAPIXELS=25`, `vercel.json` SPA rewrites + `/api/*` first-party cookie proxy rewrite to Render Staging URL).
   - Register Staging Render `/api/v1/payments/webhook` inside Razorpay Test Dashboard (`payment.captured`, `order.paid`, `payment.failed`) and run Staging end-to-end Razorpay Test Card checkout, `x-razorpay-event-id` durable `'received'` receipt check, `recoveryWorker` reconciliation smoke check, and webhook `200 OK` test.
3. **Deploy Production Environment (Mocks Banned & Razorpay Test Mode Restricted Out):**
   - Deploy Render Production API (`APP_ENV=production`, `MONGODB_URI=<prod>`, `CLOUDINARY_BASE_FOLDER=pixlume/prod`, distinct Production JWT/CSRF secrets, dedicated Production `CLEARBACKDROP_API_KEY` if available so Staging tests do not consume Production's `80/day` / `40/hour` quota). **Enforce the Test Mode & Commercial Pricing gates:** keep `PRO_CHECKOUT_ENABLED=false` (proposed `₹199` unpublished commercially) OR boot ONLY with live Razorpay keys (`rzp_live_*`) after **explicit commercial Pro pricing approval** (startup guard rejects `rzp_test_*` in Production).
   - Deploy Vercel Production SPA (`VITE_USE_MOCK_API` unset/`false` — build guard blocks `true`; `vercel.json` SPA + `/api/*` proxy rewrite; upload limits synchronized with backend; zero `rzp_test_*` keys).
4. **Live Non-Blocking Health (`200` / `503`), Graceful Shutdown & Cookie Smoke Verification:**
   - Verify Render Express binds immediately and `/api/v1/health` returns `200 OK` on both Staging & Production, confirming **`503`** telemetry when MongoDB is unavailable at boot or drops mid-run, and graceful `SIGTERM` drain on redeploy.
   - Verify Production API misconfiguration fails safely with explicit error UI (never falling back to mocks).
   - Test Chrome and Safari (ITP strict mode) across page reload and two open tabs verifying `HttpOnly` refresh + CSRF cookies persist seamlessly.

#### 5.4 Affected Files and Folders
- **Existing Files (Do Not Modify):** `PRD.md`, `design-preference/*`.
- **Proposed Files to Create:** `client/vercel.json` (SPA fallback + `/api/*` rewrite proxy), optional `render.yaml`.

#### 5.5 Dependencies
- **Previous Phases:** Phase 6 complete.
- **External Credentials:** Active Vercel, Render, MongoDB Atlas (Staging + Prod), Google Cloud, Cloudinary, ClearBackdrop (isolated keys recommended per env due to `80/day`, `40/hour` per-key limit), and Razorpay accounts.

#### 5.6 Acceptance Criteria
- Staging and Production use completely separate MongoDB Atlas databases, JWT/CSRF secrets, and Cloudinary folders.
- `VITE_USE_MOCK_API` cannot be enabled in Production builds or runtime; Production fails safely rather than silently showing mock data.
- Razorpay Test Mode (`rzp_test_*`) functions cleanly in Staging and is strictly blocked from executing purchases in Production.
- Vercel `/api/*` proxy (or custom domain) enables reliable `HttpOnly` + CSRF cookies across page reloads in Chrome & Safari.
- Render boots non-blockingly, `/api/v1/health` passes `200 OK` (`database: "connected"`), emits `503` if MongoDB is disconnected, and drains cleanly on `SIGTERM`.
- Staging Razorpay webhook logs persist durable `x-razorpay-event-id` receipts before returning `200 OK`, trigger `recoveryWorker` reconciliation if interrupted, and update Staging DB at most once.

#### 5.7 Testing Requirements
- Execute Staging full E2E suite (Auth, `10 MB`/`25 MP` upload, ClearBackdrop cutout + download, 4 Transforms, My Images search/delete, Razorpay Test Mode checkout + webhook) and Production non-billing smoke checks (Auth, Upload, Transforms, Health, Settings, Logout).

#### 5.8 Risks and Blockers
- **Risk (`RSK-04`):** Render free tier cold-start latency causing OAuth or webhook timeouts. *Mitigation:* Use always-on Render tier for Production and document Staging wake-up latency explicitly.
- **Risk (`RSK-05`):** Cross-domain `SameSite=None` cookie rejection on Safari. *Mitigation:* Route `/api/*` through Vercel Rewrites or aligned custom subdomains (`app.` / `api.`).

#### 5.9 Completion Checkpoint
- Both Staging and Production environments running cleanly, isolated, and verified -> Ready for **Phase 8**.

---

### Phase 8: Final Acceptance Verification & Release Sign-Off

#### 5.1 Objective
Perform formal end-to-end acceptance sign-off against PRD Section 21 (all 5 verification layers: UI, Backend, Third-Party, End-to-End, and Security) plus operational readiness checks across deployed Staging and Production environments before handoff.
- **Expected Outcome:** Complete signed-off Pixlume MVP release candidate with verified monitoring, ClearBackdrop shared-quota safeguards, rollback runbook, and zero unresolved P0/P1 defects.
- **PRD Requirements Covered:** Section 21 (Complete Functional Acceptance Checklist), Section 22 (Risk Controls), Section 24 (MVP Scope Boundary Verification).

#### 5.2 Design & PRD References
- [PRD.md](file:///c:/Users/SARVADNYA/OneDrive/Desktop/SHERYIANS%20-COHORT-2.0/pixLume/PRD.md) Section 21 (Acceptance Criteria) & Section 24 (MVP Out-of-Scope Boundaries).
- Approved Decisions (`CNF-01`–`CNF-12`) in this document.

#### 5.3 Ordered Tasks
1. **5-Layer Functional Verification Walkthrough:** Verify every requirement across UI, Backend, Third-Party (Google, Cloudinary, ClearBackdrop, Staging Razorpay), E2E, and Security matches Approved Decisions (authoritative `POST /images` Resource API enforcement of Free-plan `10 MB` & `25 MP` defaults with **actual Cloudinary tier confirmation pending**; Resizer `16–8000`/`<= 25M`/`hd`/`fit-fill-scale-pad`; 8 Filters + `"Save & Download"`; Settings pruned; No topbar search/notifications; Direct `/dashboard` redirect; Manual 30-day Pro + Free `5` / Pro `100` with **`₹199` remaining unpublished as a confirmed commercial price** until approved; non-blocking `503` health + durable `ProcessingOperation` & `WebhookEvent` recovery).
2. **Operational Guardrails & Quota Monitoring Check:** Confirm ClearBackdrop `80/day`, `40/hour` per-key quota shared across requests using the same key triggers clean `429` logging + guaranteed user credit refund; verify Render health check alerts on `503` and Production mock fail-safe behavior.
3. **Final MVP Scope Boundary Check:** Confirm zero out-of-scope PRD Section 24 items (no recurring subscriptions API, no AI image gen/upscaling, no dark/light theme switcher, no admin panel, no silent mock data fallback) leaked into Production.
4. **Release Documentation & Sign-Off:** Finalize deployment runbooks, rollback procedures, and mark MVP launch checklist complete.

#### 5.4 Affected Files and Folders
- **Existing Files (Do Not Modify):** `PRD.md`, `design-preference/*`.
- **Proposed Files to Update:** Final release notes inside `README.md`.

#### 5.5 Dependencies
- **Previous Phases:** Phase 7 complete.

#### 5.6 Acceptance Criteria
- Every item in the Section 6 Requirements Traceability Matrix is verified end-to-end on deployed infrastructure with zero open P0/P1 bugs.
- Staging Razorpay Test Mode, Production Test-Mode block, Production mock-enable failure safeguard, non-blocking startup (`503` health / graceful shutdown), durable `ProcessingOperation` + `WebhookEvent` recovery, and bidirectional Free <-> Pro ACID transactions verified; final Pro commercial price approval gate verified before publishing pricing or enabling Production Pro billing.
- ClearBackdrop verified `15 MB` cap, shared-key `429` refund, `> 10 MB` PNG output credit protection, and optional Pixlume `<= 2500 px` downscale optimization paths confirmed verified.

#### 5.7 Testing Requirements
- Final smoke sign-off run across Staging (complete billing + tools flow) and Production (complete non-billing/production billing flow + `/health` monitoring probe) without needing further code patches.

#### 5.8 Risks and Blockers
- **Risk:** Exceeding shared ClearBackdrop Free quota immediately post-launch (`80/day` / `40/hour`). *Mitigation:* Alert threshold + graceful `429` UI message + credit refund already active; upgrade ClearBackdrop tier when traffic grows.

#### 5.9 Completion Checkpoint
- Release Sign-Off approved -> **Pixlume MVP Live & Ready for Users**.

---

## 6. Requirements Traceability Matrix

| PRD Requirement | Feature Description (with Approved Overrides) | Frontend Phase | Backend Phase | Integration Phase | Audit / Test / Deploy Phases | Design Reference | Status |
| :--- | :--- | :---: | :---: | :---: | :---: | :--- | :--- |
| `PRD Sec. 7 & 19` | Workspace Setup, Git/GitHub, `.env.example` Trackable, Env Matrix & Frozen API Contracts | Phase 1 | Phase 1 | Phase 1 | Phase 7 (Staging/Prod) | N/A | Mapped |
| `PRD Sec. 12.1` | Dark-Only Neon Lime Tokens, `Poppins`/`Source Code Pro`, `Material Symbols Outlined` | Phase 2 | N/A | Phase 4 | Phases 5, 6, 8 | `pixlume_design_system.md` | Mapped (`CNF-01`–`03` resolved; PRD 12.1 conflict noted) |
| `PRD Sec. 11 & 12.3` | Landing Page (10 Sections) & Public Pages (`/pricing`, `/about`, `/privacy`, `/terms`, `404`) | Phase 2 | Phase 3 (`/subscriptions/plans`) | Phase 4 | Phases 6, 7, 8 | `pixlume_landing_page/code.html` (Missing standalone `/pricing`, `/about`, `/privacy`, `/terms`, `404` designed with tokens) | Mapped (Missing standalone refs built using Landing tokens) |
| `FR-AUTH-01`–`06` | Google OAuth Only, Direct Redirect (`/dashboard` or `?redirect=`), Dual-Token JWT, Multi-Tab Safe Rotation, CSRF, `creditService` | Phase 2 (Mocks + Web Locks/`BroadcastChannel`) | Phase 3 (TX signup + `creditService` + CSRF) | Phase 4 | Phases 5, 6, 7, 8 | `pixlume_authentication`, `_loading`, `_error` (`_auth_success` bypassed; `screen.png` Magic Link excluded) | Mapped (`CNF-04`, `CNF-12` resolved) |
| `FR-AUTH-07` | Settings (`displayName`, read-only email & Google avatar, Logout & Logout All Devices) | Phase 2 | Phase 3 | Phase 4 | Phases 5, 6, 8 | `pixlume_settings/code.html` (pruned controls) | Mapped (`CNF-03`, `CNF-07` resolved) |
| `FR-DASH-01`–`06` | Dashboard Welcome, Synced Credits/Plan, Stats, Actual Storage Usage, Quick Tools, Recent Images | Phase 2 | Phase 3 (`syncSubscriptionAndCredits`) | Phase 4 | Phases 6, 7, 8 | `pixlume_main_dashboard/code.html` (no topbar search/bell) | Mapped (`CNF-06`, `CNF-07` resolved) |
| `FR-UPL-01`–`06` | Drag-Drop/Picker Upload, Preliminary Client UX + Authoritative `POST /images` Cloudinary Resource API Verify/Destroy (**`10 MB` & `25 MP`** Free defaults; overrides PRD `20 MB`; **Cloudinary tier pending**), Signed Upload, `GET /images` & `GET /images/:id` | Phase 2 | Phase 3 | Phase 4 | Phases 5, 6, 7, 8 | `#view-upload` in `pixlume_ai_background_remover/code.html` | Mapped (`CNF-05` partially resolved: Free limits applied, actual Cloudinary tier confirmation pending; `PRD.md` unmodified) |
| `FR-BGR-01`–`08` | ClearBackdrop Proxy (`POST https://clearbackdrop.com/api/v1/remove-background`, `X-API-Key`, `multipart "image"`, binary PNG, `15 MB` cap, `80/day` & `40/hr` shared-per-key quota, optional `<= 2500 px` Pixlume optimization), Durable `ProcessingOperation` + `recoveryWorker` (`429`/Crash/`> 10 MB`), Split Slider | Phase 2 | Phase 3 | Phase 4 | Phases 5, 6, 7, 8 | `pixlume_ai_background_remover/code.html` | Mapped (`RSK-02` `> 10 MB` PNG credit protection; `<= 2500 px` noted as Pixlume optimization only) |
| `FR-RSZ-01`–`05` | Image Resizer (`16–8000` & `width×height<=25M`, Aspect Lock, Presets incl. `"hd"`, `fit`/`fill`/`scale`/`pad`) | Phase 2 | Phase 3 | Phase 4 | Phases 6, 8 | `pixlume_image_resizer/code.html` | Mapped (`CNF-08` resolved) |
| `FR-CMP-01`–`04` | Image Compressor (3 Presets, Quality Slider, Original/Compressed/`%` Saved) | Phase 2 | Phase 3 | Phase 4 | Phases 6, 8 | `pixlume_image_compressor/code.html` | Mapped |
| `FR-FLT-01`–`04` | 8 Image Filters (Intensity/Toggle, Per-Filter Reset, `Reset All`, Single `"Save & Download"` CTA) | Phase 2 | Phase 3 | Phase 4 | Phases 6, 8 | `pixlume_image_filters/code.html` | Mapped (`CNF-09` resolved) |
| `FR-CNV-01`–`04` | Format Converter (`JPG/JPEG`, `PNG`, `WebP`, Transparency Warning, Size Estimate) | Phase 2 | Phase 3 | Phase 4 | Phases 6, 8 | `pixlume_format_converter/code.html` | Mapped |
| `FR-HIS-01`–`06` | My Images Gallery, Search (My Images only), Filter/Sort, Actual Storage Used, Download, Re-Edit (`?imageId=`), `DELETE /images/:id` | Phase 2 | Phase 3 | Phase 4 | Phases 5, 6, 8 | `pixlume_my_images/code.html` (omit `/ 500 MB`) | Mapped (`CNF-06`, `CNF-10` resolved) |
| `FR-PAY-01`–`07` | Free (`5`) / Pro (`100`, configurable `PRO_PLAN_PRICE_PAISE` — **`19900` INR unpublished until commercial approval**), 30-Day Manual Razorpay Orders (Dev/Staging Test Mode only), 7-step Upgrade TX, 6-step Expiry-to-Free TX, Durable `x-razorpay-event-id` Webhooks + `recoveryWorker`, History | Phase 2 | Phase 3 | Phase 4 | Phases 5, 6, 7, 8 | `pixlume_billing/code.html`, `pixlume_landing_page/code.html` (omit `Yearly` & `500 MB`) | **Pending Commercial Approval** (`₹199` / `19900` paise unpublished test placeholder; `CNF-06`, `CNF-11` & Staging restriction mapped) |
| `PRD Sec. 13` | **9 MongoDB Atlas Collections** (`8 PRD + 1 proposed ProcessingOperation`), Immutable `CreditTransaction`, `recoveryWorker` & Bidirectional ACID Transactions (`withTransaction` / `MongoMemoryReplSet`) | N/A | Phase 3 | Phase 4 | Phases 5, 6, 7 | N/A | Mapped (Proposed addition `ProcessingOperation` documented) |
| `PRD Sec. 14.1` | Non-Blocking Startup (`app.listen()` -> async `initDBWithRetry()`), Independent `GET /api/v1/health` (`200 OK` / **`503`** DB unavailable) & Graceful Shutdown (`SIGINT`/`SIGTERM`) | N/A | Phase 3 | Phase 4 | Phases 5, 6, 7, 8 | N/A | Mapped |
| `PRD Sec. 9 & 18` | Security Hardening (CSRF, Multi-Tab Refresh, `1000/15m` Global + Strict Limiters), Responsive & Accessibility QA | Phase 2 | Phase 3 | Phase 4 | Phases 5, 6, 8 | All Stitch HTML files + `pixlume_design_system.md` | Mapped |

---

*End of Implementation Plan (`implementation-plan.md`). Awaiting your review and approval before beginning Phase 1.*
