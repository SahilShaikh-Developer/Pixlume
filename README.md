# Pixlume — AI-Powered Image Editor SaaS

> **Repository Status:** **Phase 1 (Project Setup & Initialization)** complete. Application source code, UI components, API routes, and Mongoose models are intentionally omitted until Phase 2 (Frontend) and Phase 3 (Backend) begin.

---

## 1. Architecture Overview & Workspace Separation

Pixlume uses a strictly decoupled two-tier workspace layout sharing frozen REST API contracts before independent implementation:

```text
pixLume/
├── .gitignore                 # Ignores secrets/build artifacts while keeping .env.example trackable
├── README.md                  # Root setup, scripts, environment isolation, and frozen contract guide
├── PRD.md                     # Product Requirements Document (unmodified baseline)
├── implementation-plan.md     # Approved architecture & 8-phase execution blueprint
├── design-preference/         # Stitch HTML references & Pixlume Design System tokens
├── client/                    # Independent Frontend Workspace (React JS + Vite + Tailwind CSS)
│   ├── .env.example
│   ├── package.json
│   ├── vite.config.js
│   ├── tailwind.config.js
│   ├── postcss.config.js
│   └── src/                   # Phase 2 frontend skeleton directories
└── server/                    # Independent Backend Workspace (Node.js + Express.js + Mongoose)
    ├── .env.example
    ├── package.json
    ├── src/                   # Phase 3 backend skeleton directories
    └── tests/                 # Backend Vitest + Supertest + MongoMemoryReplSet test directory
```

### Confirmed Technology Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | React.js (JavaScript), Vite, Tailwind CSS, React Router, Axios, Material Symbols Outlined |
| **Backend** | Node.js (LTS `>=20`), Express.js (REST API) |
| **Database** | MongoDB Atlas (Replica Set) + Mongoose ODM (`9` collections: `8` PRD + `ProcessingOperation`) |
| **Auth & Security** | Google OAuth 2.0 + JWT (`15m` access / rotating `HttpOnly` refresh), `X-CSRF-Token`, multi-tab Web Locks + `BroadcastChannel`, tiered rate limiting (`1000/15m` global) |
| **Media & Processing** | Cloudinary (Signed Direct Uploads, Authoritative Resource API verification, Transformations) |
| **AI Background Removal** | ClearBackdrop API (server-side proxy only) |
| **Payments** | Razorpay One-Time Orders API + Checkout (30-day manual Pro renewal; Test Mode restricted to Dev/Staging) |
| **Hosting** | Vercel (Frontend) + Render (Backend) |

---

## 2. Prerequisites Checklist

Before starting Phase 2 (Frontend) or Phase 3 (Backend) execution, ensure access to:

1. **Local Tooling:** Node.js LTS (`>=20.x`), `npm` (`>=10.x`), and Git (`>=2.x`).
2. **Database:** MongoDB Atlas **separate** `pixlume_staging` and `pixlume_prod` replica-set clusters (backend tests use `MongoMemoryReplSet`).
3. **Google Cloud Console:** OAuth 2.0 Client ID + Client Secret with Local (`http://localhost:5173`), Staging Vercel, and Production Vercel origins/redirects registered.
4. **Cloudinary Account:** Cloud Name, API Key, API Secret, with isolated `pixlume/staging` and `pixlume/prod` base folders. Initial `10 MB` / `25 MP` upload defaults reflect Cloudinary Free-plan limits (actual account-tier confirmation pending).
5. **ClearBackdrop Account:** Server-side `X-API-Key` (`80 images/day` and `40 images/hour` free quota shared across all requests using the same key; isolated keys per environment recommended).
6. **Razorpay Account:** Test Mode keys (`rzp_test_*`) and Staging webhook secret for Dev/Staging QA; live merchant KYC + approved commercial Pro pricing required before enabling Production Pro billing.

---

## 3. Port Map & Development Scripts

| Workspace | Local Port | Install Command | Available `package.json` Scripts |
| :--- | :---: | :--- | :--- |
| **`client/`** | `5173` | `npm --prefix client install` | `dev`, `build`, `preview`, `test`, `test:watch` |
| **`server/`** | `5000` | `npm --prefix server install` | `dev`, `start`, `build`, `test`, `test:watch` |

```powershell
# Phase 2+ Frontend commands (from repo root)
npm --prefix client run dev
npm --prefix client run build
npm --prefix client run test

# Phase 3+ Backend commands (from repo root)
npm --prefix server run dev
npm --prefix server run start
npm --prefix server run build
npm --prefix server run test
```

> **Render Deployment Start Command (PID 1 / Graceful `SIGTERM`):** Configure Render's Start Command directly as `node server/src/server.js` (when Root Directory is repo root) or `node src/server.js` (when Root Directory is `server`). Avoid wrapping startup with `npm start` or `npm --prefix server run start` on Linux containers, because `/bin/sh` + `npm` (`run-script`) can fail to propagate `SIGTERM` cleanly or sever stdio pipes before async shutdown logs flush.

> **Note:** Phase 1 prepares `package.json` manifests and workspace scripts only; dependencies are installed when entering implementation phases.

---

## 4. Git Workflow & `.env.example` Tracking

- **Branching Convention:**
  - `main` — Production release branch.
  - `staging` — Staging verification branch (Vercel Staging + Render Staging + Razorpay Test Mode).
  - `feat/*` / `fix/*` — Short-lived development branches merged via pull requests.
- **Secret Protection:** Root `.gitignore` ignores all `.env` and `.env.*` secret files globally and inside `client/` and `server/`, while explicitly negating `!.env.example`, `!client/.env.example`, and `!server/.env.example` so environment templates remain tracked in Git.
- Never commit actual credentials, tokens, or `.env` files. Copy templates locally:
  - `client/.env.example` -> `client/.env`
  - `server/.env.example` -> `server/.env`

---

## 5. Environment Isolation, Configuration Rules & Guardrails

1. **Staging vs. Production Isolation:** Staging and Production MUST use completely separate `MONGODB_URI` databases (`pixlume_staging` vs `pixlume_prod`), distinct `JWT_*` / `CSRF_COOKIE_SECRET` secrets, isolated `CLOUDINARY_BASE_FOLDER` namespaces (`pixlume/staging` vs `pixlume/prod`), and isolated `CLEARBACKDROP_API_KEY` keys where available.
2. **Production Mock Fail-Safe:** `VITE_USE_MOCK_API=true` is permitted ONLY for Phase 2 / local UI development. Production builds and production runtime (`vite.config.js` + `env.js`) explicitly block `VITE_USE_MOCK_API=true` and fail safely rather than rendering mock data.
3. **Upload Limits (MVP Override vs. PRD `20 MB`):** Client (`VITE_MAX_UPLOAD_SIZE_MB=10`, `VITE_MAX_UPLOAD_MEGAPIXELS=25`) and backend (`MAX_UPLOAD_SIZE_MB=10`, `MAX_UPLOAD_MEGAPIXELS=25`) reflect Cloudinary Free-plan limits (actual Cloudinary account-tier confirmation pending). Client checks are **preliminary UX hints only**; `POST /api/v1/images` authoritatively verifies actual dimensions and byte size via Cloudinary Resource API and destroys non-compliant assets (`cloudinary.uploader.destroy`).
4. **Razorpay Test Mode & Unpublished Pricing:** `rzp_test_*` keys are restricted strictly to Local Development and Staging (`APP_ENV !== 'production'`). Startup validation blocks `rzp_test_*` in Production. `PRO_PLAN_PRICE_PAISE=19900` (`₹199` INR) is an unpublished proposed test placeholder; keep `PRO_CHECKOUT_ENABLED=false` in Production until commercial pricing approval and live Razorpay credentials are confirmed.
5. **Non-Blocking Startup & Recovery Guarantees:** Express binds HTTP immediately (`app.listen()`) before MongoDB finishes connecting so `GET /api/v1/health` returns `503` whenever the DB is unreachable (and drains cleanly on `SIGINT`/`SIGTERM`). AI background removal and Razorpay webhooks use persisted `ProcessingOperation` / `WebhookEvent` state + `recoveryWorker.js` and an append-only immutable `CreditTransaction` audit ledger.

---

## 6. ClearBackdrop Verified API Summary

- **Verified Endpoint:** `POST https://clearbackdrop.com/api/v1/remove-background` (strictly non-`www`; server-side proxy only)
- **Authentication:** `X-API-Key` HTTP header
- **Request Format:** `multipart/form-data` with binary field name `"image"` (`<= 15 MB` provider maximum)
- **Response Format:** Binary transparent PNG output directly
- **Shared Quota:** Free key limit of `80 images/day` and `40 images/hour`, shared across all requests using the same backend `CLEARBACKDROP_API_KEY`
- **Internal Optimization:** `CLEARBACKDROP_MAX_LONGEST_SIDE=2500` is an optional Pixlume internal Cloudinary pre-downscale choice (not a ClearBackdrop provider limit) to control server memory/latency and keep output PNGs within Cloudinary's upload cap. On `429`, failure, or PNG output exceeding `MAX_UPLOAD_SIZE_MB`, credits are durably refunded without loss.

---

## 7. Frozen Section 3.7 REST API Contracts (Phase 2 Mock & Phase 3 Backend Agreement)

All JSON responses follow standard envelopes: `{ success: true, data, meta?, message? }` and `{ success: false, error: { code, message, details? } }`. Full request schemas and status codes are frozen in [implementation-plan.md Section 3.7](file:///c:/Users/SARVADNYA/OneDrive/Desktop/SHERYIANS%20-COHORT-2.0/pixLume/implementation-plan.md#L320-L354).

| Module | Method & Endpoint | Auth / Guard | Purpose |
| :--- | :--- | :--- | :--- |
| **Health** | `GET /api/v1/health` | Public (DB-independent) | Returns `200 OK` when MongoDB connected; `503` when disconnected |
| **Auth** | `GET /api/v1/auth/csrf` | Public | Issues/refreshes double-submit `pixlume_csrf_token` cookie |
| **Auth** | `POST /api/v1/auth/google` | CSRF + Origin | Exchanges Google auth code; transactional signup provisioning + tokens |
| **Auth** | `POST /api/v1/auth/refresh` | Refresh Cookie + CSRF | Rotates refresh token safely; returns fresh in-memory access JWT |
| **Auth** | `POST /api/v1/auth/logout` | CSRF (`Auth` if `allDevices`) | Revokes current session or entire token family |
| **Auth** | `GET /api/v1/auth/me` | Bearer JWT | Runs `syncSubscriptionAndCredits`; returns `{ user, subscription, credits }` |
| **Users / Dash** | `GET`, `PATCH /api/v1/users/profile` | Bearer JWT | Reads/updates `displayName` and `preferences.editorBackdrop` only |
| **Users / Dash** | `GET /api/v1/dashboard/summary` | Bearer JWT | Synced credits/plan, usage counts, actual `storageUsedBytes`, recent images |
| **Images** | `POST /api/v1/images/upload-signature` | Bearer JWT | Preliminary bounds check + returns signed Cloudinary upload parameters |
| **Images** | `POST /api/v1/images` | Bearer JWT | Authoritative Cloudinary Resource API verify (`destroys` invalid uploads) + saves `Image` |
| **Images** | `GET /api/v1/images` | Bearer JWT | Ownership-scoped paginated, filtered, sorted gallery + `meta.storageUsedBytes` |
| **Images** | `GET /api/v1/images/:imageId` | Bearer JWT | Ownership-scoped image metadata lookup |
| **Images** | `GET /api/v1/images/:imageId/download` | Bearer JWT | Generates signed `fl_attachment` download URL |
| **Images** | `DELETE /api/v1/images/:imageId` | Bearer JWT | Destroys Cloudinary asset first, then soft-deletes MongoDB doc |
| **Transforms** | `POST /api/v1/transforms/resize` | Bearer JWT | Resize (`16–8000`, `width*height<=25M`, `"hd"` preset + 4 crop modes) |
| **Transforms** | `POST /api/v1/transforms/compress` | Bearer JWT | Preset/custom quality compression + savings metrics |
| **Transforms** | `POST /api/v1/transforms/filters` | Bearer JWT | 8 filters + preview/save (`"Save & Download"`) |
| **Transforms** | `POST /api/v1/transforms/convert` | Bearer JWT | Convert (`jpg`/`jpeg`/`png`/`webp`) + JPG transparency detection |
| **AI** | `POST /api/v1/ai/remove-background` | Bearer JWT | Durable `ProcessingOperation` + ClearBackdrop proxy + guaranteed refund on error/`429`/`>10MB` |
| **Billing** | `GET /api/v1/subscriptions/plans` | Public | Returns configured Free/Pro plans & `checkoutEnabled` status |
| **Billing** | `GET /api/v1/subscriptions/current` | Bearer JWT | Runs `syncSubscriptionAndCredits`; returns active plan & manual expiry date |
| **Billing** | `POST /api/v1/payments/orders` | Bearer JWT | Creates server-priced Razorpay Order (restricted per environment guard) |
| **Billing** | `POST /api/v1/payments/verify` | Bearer JWT | Verifies Razorpay signature + executes 7-step Pro upgrade TX |
| **Billing** | `POST /api/v1/payments/webhook` | Raw HMAC + `x-razorpay-event-id` | Persists durable `WebhookEvent` before `200`; idempotent recovery worker fallback |
| **Billing** | `GET /api/v1/payments/history` | Bearer JWT | Paginated user payment history |
| **Credits** | `GET /api/v1/credits/balance` | Bearer JWT | Runs `syncSubscriptionAndCredits`; returns synchronized credit allowance & counters |
| **Credits** | `GET /api/v1/credits/transactions` | Bearer JWT | Paginated immutable credit transaction audit ledger |
