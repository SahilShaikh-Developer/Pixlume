<div align="center">

# Pixlume

### Your Images. Reimagined with AI.

A full-stack image editing SaaS: AI background removal, resizing, compression, filters and format conversion, with a personal cloud library and a credit-based plan system.

[![Live Demo](https://img.shields.io/badge/Live%20Demo-pixlume--studio.vercel.app-8b5cf6?style=for-the-badge&logo=vercel)](https://pixlume-studio.vercel.app)
[![GitHub](https://img.shields.io/badge/GitHub-Pixlume-181717?style=for-the-badge&logo=github)](https://github.com/SahilShaikh-Developer/Pixlume)

![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![Vite](https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3-06B6D4?logo=tailwindcss&logoColor=white)
![Express](https://img.shields.io/badge/Express-4-000000?logo=express&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose_9-47A248?logo=mongodb&logoColor=white)
![Cloudinary](https://img.shields.io/badge/Cloudinary-Media-3448C5?logo=cloudinary&logoColor=white)

[Features](#-key-features) · [Architecture](#-architecture) · [Local Setup](#-local-setup) · [API](#-api-overview) · [Testing](#-testing) · [Security](#-security)

</div>

<!-- Screenshots: add real captures to docs/screenshots/ and embed them here. -->

---

## 🧭 Overview

Simple image jobs, such as cutting out a background, hitting an exact social media size or shrinking a file, often mean jumping between several single-purpose sites. Pixlume puts them in one workspace: upload once, edit with any tool, and every saved result lands in your own library.

It is built for creators, students and small teams who need quick edits in the browser without desktop software.

On the engineering side, the interesting parts are the ones around the editing:

- **Credits that survive failures.** AI jobs are tracked as a persisted state machine. A failed or interrupted job is refunded, and a background worker settles anything left half-done.
- **Server-verified uploads.** Files go straight from the browser to Cloudinary, then the API re-checks real size, dimensions, format and folder ownership before saving.
- **Careful sessions.** Google sign-in, in-memory access tokens, rotating refresh tokens with reuse detection, and refresh coordination across browser tabs.

---

## ✨ Key Features

### Image tools

| Tool | What it does | Credits |
|---|---|---|
| **AI Background Remover** | Produces a transparent PNG cutout via ClearBackdrop, with a before/after slider | 1 |
| **Resizer** | Instagram, YouTube and HD presets or custom size (16 to 8000 px, max 25 MP), with fit, fill, scale and pad modes | Free |
| **Compressor** | Three quality presets or a custom 1 to 100 value, with size savings shown | Free |
| **Filters** | Grayscale, sepia, brightness, contrast, saturation, blur, sharpen and vignette | Free |
| **Format Converter** | Converts between JPG, PNG and WebP, with a background colour fill when transparency would be lost | Free |

Credit costs are the defaults and can be changed through environment variables. Resize, compress, filters and convert support preview before save.

### Accounts and library

- **Google sign-in**, with logout on this device or all devices.
- **Uploads** of JPG, PNG and WebP (default limit 10 MB and 25 MP), with drag and drop, progress and cancel.
- **My Images**: search by filename, filter by edit type, sort, download and delete.
- **Dashboard**: credit balance, plan, usage counts, storage used and recent images.
- **Settings**: display name and editor backdrop preference.

### Plans and billing

- Free and Pro plans, a credit ledger and payment history.
- Razorpay order, signature verification and webhook handling.

> [!IMPORTANT]
> **Live customer payments are not enabled.** The Razorpay integration is restricted to testing, and public Pro pricing is pending.

---

## 🧰 Tech Stack

| Category | Technology | Purpose |
|---|---|---|
| Frontend | React 18, Vite 6, React Router 7 | Single-page app and routing |
| Styling | Tailwind CSS 3, Material Symbols | UI and icons |
| HTTP client | Axios | API calls, token refresh, CSRF header |
| Backend | Node.js (ES modules), Express 4 | REST API |
| Validation | Zod | Request and environment validation |
| Database | MongoDB Atlas, Mongoose 9 | Data and multi-document transactions |
| Authentication | Google OAuth 2.0, `google-auth-library`, `jsonwebtoken` | Sign-in and sessions |
| Image processing | Cloudinary, ClearBackdrop API | Storage, transformations, background removal |
| Payments | Razorpay (test only) | One-time orders for a 30-day pass |
| Security | Helmet, CORS, `express-rate-limit`, `cookie-parser` | HTTP hardening |
| Testing | Vitest, Testing Library, Supertest, `mongodb-memory-server` | Client and server tests |
| Deployment | Vercel, Render | Frontend and API hosting |

---

## 🧩 Architecture

```mermaid
flowchart LR
    U["Browser<br/>React SPA"]
    V["Vercel<br/>static app + /api rewrite"]
    API["Render<br/>Express API"]
    DB[("MongoDB Atlas")]
    C["Cloudinary"]
    AI["ClearBackdrop"]
    G["Google OAuth"]
    R["Razorpay"]

    U --> V --> API
    API --> DB
    API --> C
    API --> AI
    API --> G
    API <--> R
    U -- "signed direct upload" --> C
    U -- "sign-in popup" --> G
    U -- "test checkout" --> R
```

- In deployment the browser calls `/api/*` on the Vercel domain, which rewrites to the API. Cookies stay first-party.
- Secrets for Cloudinary, ClearBackdrop, Google and Razorpay live only on the server.
- The API starts listening before MongoDB connects and retries with backoff. Database routes return `503` until it is ready.

### Data model

| Collection | Holds |
|---|---|
| `User` | Google identity, profile and preferences |
| `RefreshToken` | Hashed refresh tokens grouped into rotation families |
| `Image` | Originals and processed results, linked by `parentImageId` |
| `ProcessingOperation` | State of each AI background removal job |
| `UsageCredit` | Current balance and usage counters, one per user |
| `CreditTransaction` | Append-only credit ledger |
| `Subscription` | Free or Pro period, at most one active per user |
| `Payment` | Razorpay orders and their fulfilment |
| `WebhookEvent` | Verified webhook deliveries, deduplicated by event ID |

---

## 🔄 How It Works

### Upload

```mermaid
sequenceDiagram
    participant B as Browser
    participant A as API
    participant C as Cloudinary
    participant D as MongoDB

    B->>A: Request upload signature
    A-->>B: Signed parameters for the user's folder
    B->>C: Upload file directly
    B->>A: Register public ID
    A->>C: Fetch real format, bytes and dimensions
    alt Valid
        A->>D: Save image record
        A-->>B: Image details
    else Over limit or unsupported
        A->>C: Destroy asset
        A-->>B: Error
    end
```

### AI background removal

```mermaid
sequenceDiagram
    participant B as Browser
    participant A as API
    participant D as MongoDB
    participant AI as ClearBackdrop
    participant C as Cloudinary

    B->>A: Remove background
    A->>D: Create operation and deduct 1 credit
    A->>AI: Send prepared image
    alt Success
        AI-->>A: Transparent PNG
        A->>C: Store result
        A->>D: Save image and complete operation
        A-->>B: Processed image and remaining credits
    else Failure, timeout, rate limit or oversized output
        A->>D: Refund credit
        A-->>B: Error
    end
```

Requests carry an idempotency key, so a retried request is not charged twice. If the server dies mid-job, the recovery worker either completes the operation or refunds it.

> ClearBackdrop's free key allows 40 requests per hour and 80 per day, shared by all users of one deployment. Heavier use needs a higher quota.

### Editing tools

Resize, compress, filters and convert run as Cloudinary transformations. **Preview** returns a transformation URL. **Save** creates a new asset and image record, leaving the original untouched.

---

## 🚀 Local Setup

### Prerequisites

- **Node.js 22.12+** and npm. The packages declare Node 20+, but the Vitest version used for tests needs 22.12+.
- **MongoDB replica set.** An Atlas cluster works. A standalone `mongod` does not, because the app uses transactions.
- Accounts for **Google Cloud** (OAuth client), **Cloudinary** and **ClearBackdrop**.
- **Razorpay test keys**, only if you want to try checkout.

For Google OAuth, add `http://localhost:5173` as an authorized JavaScript origin.

### 1. Clone

```bash
git clone https://github.com/SahilShaikh-Developer/Pixlume.git
cd Pixlume
```

### 2. Backend (terminal 1)

```bash
cd server
npm install
cp .env.example .env    # then fill in your values
npm run dev
```

Generate each of the three JWT and CSRF secrets separately:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### 3. Frontend (terminal 2, from the repository root)

```bash
cd client
npm install
cp .env.example .env    # set VITE_GOOGLE_CLIENT_ID
npm run dev
```

### Local URLs

| Service | URL |
|---|---|
| App | `http://localhost:5173` |
| API | `http://localhost:5000/api/v1` |
| Health check | `http://localhost:5000/api/v1/health` |

> [!TIP]
> To explore the UI without a backend or any accounts, set `VITE_USE_MOCK_API=true` in `client/.env` and run only the frontend. Mock mode is blocked in staging and production builds.

### Scripts

| Command | `client/` | `server/` |
|---|---|---|
| `npm run dev` | Vite dev server | API with file watching |
| `npm start` | | Run the API |
| `npm run build` | Production bundle | Syntax check of entry files |
| `npm run preview` | Serve the build on port 4173 | |
| `npm test` | Run tests once | Run tests once |
| `npm run test:watch` | Watch mode | Watch mode |

---

## 🔑 Environment Variables

Copy each `.env.example` to `.env`. The API validates its configuration at startup and exits on invalid values.

### Backend (`server/.env`)

| Variable | Description | Required |
|---|---|---|
| **Database** | | |
| `MONGODB_URI` | MongoDB replica set connection string | Yes |
| **Authentication** | | |
| `GOOGLE_CLIENT_ID` | Google OAuth client ID | Yes |
| `GOOGLE_CLIENT_SECRET` | Google OAuth client secret | Yes |
| `GOOGLE_REDIRECT_URI` | Defaults to `postmessage` for the popup flow | No |
| `JWT_ACCESS_SECRET` | Access token secret, 32+ characters | Yes |
| `JWT_REFRESH_SECRET` | Refresh token secret, 32+ characters, different from the access secret | Yes |
| `JWT_ACCESS_EXPIRES_IN` | Default `15m` | No |
| `JWT_REFRESH_EXPIRES_IN` | Default `7d` | No |
| `CSRF_COOKIE_SECRET` | Signs CSRF tokens, 32+ characters | Yes |
| **URLs and application** | | |
| `FRONTEND_URL` | Allowed origin(s), comma-separated, no wildcard | Yes |
| `BACKEND_URL` | Public API URL | No |
| `PORT` | Default `5000` | No |
| `NODE_ENV` | `development`, `test` or `production` | No |
| `APP_ENV` | `development`, `staging` or `production` | No |
| `COOKIE_SAMESITE` | `lax` (default), `strict` or `none` | No |
| **Cloudinary** | | |
| `CLOUDINARY_CLOUD_NAME` | Cloud name | Yes |
| `CLOUDINARY_API_KEY` | API key | Yes |
| `CLOUDINARY_API_SECRET` | API secret | Yes |
| `CLOUDINARY_BASE_FOLDER` | Root folder, use a different one per environment | No |
| **ClearBackdrop** | | |
| `CLEARBACKDROP_API_KEY` | API key | Yes |

<details>
<summary><b>Razorpay, plans, limits and tuning</b></summary>

| Variable | Description | Required |
|---|---|---|
| `RAZORPAY_KEY_ID` | Test key ID for local and staging | When checkout is enabled |
| `RAZORPAY_KEY_SECRET` | Key secret | When checkout is enabled |
| `RAZORPAY_WEBHOOK_SECRET` | Webhook signing secret | When checkout is enabled |
| `PRO_CHECKOUT_ENABLED` | Turns Pro checkout on. Default `false` | No |
| `COMMERCIAL_PRICING_APPROVED` | Gates public Pro pricing and production checkout. Default `false` | No |
| `FREE_PLAN_MONTHLY_CREDITS` | Default `5` | No |
| `PRO_PLAN_MONTHLY_CREDITS` | Default `100` | No |
| `PRO_PLAN_PRICE_PAISE` | Order amount in paise | No |
| `PRO_PLAN_CURRENCY` | Default `INR` | No |
| `CREDIT_COST_BG_REMOVAL` | Default `1` | No |
| `CREDIT_COST_TRANSFORM` | Default `0` | No |
| `MAX_UPLOAD_SIZE_MB` | Default `10` | No |
| `MAX_UPLOAD_MEGAPIXELS` | Default `25` | No |
| `CLEARBACKDROP_API_URL` | Provider endpoint, without `www` | No |
| `CLEARBACKDROP_MAX_INPUT_MB` | Default `15` | No |
| `CLEARBACKDROP_MAX_LONGEST_SIDE` | Downscale before AI processing, `0` disables | No |
| `CLEARBACKDROP_TIMEOUT_MS` | Default `60000` | No |
| `RECOVERY_SWEEP_INTERVAL_MS` | Recovery worker interval | No |
| `OPERATION_LEASE_TTL_MS` | Job lease, must exceed the AI timeout | No |
| `GLOBAL_RATE_LIMIT_WINDOW_MS`, `GLOBAL_RATE_LIMIT_MAX` | Global rate limit | No |
| `AUTH_RATE_LIMIT_MAX`, `TRANSFORM_RATE_LIMIT_MAX`, `AI_RATE_LIMIT_MAX` | Per-area rate limits | No |

Additional operator-only billing flags are described in `server/.env.example`. Leave them disabled.

</details>

### Frontend (`client/.env`)

Everything prefixed `VITE_` is embedded in the public bundle. Never put secrets here.

| Variable | Description | Required |
|---|---|---|
| `VITE_API_BASE_URL` | API base URL. Use `/api/v1` behind the Vercel rewrite | Staging and production |
| `VITE_GOOGLE_CLIENT_ID` | Public Google client ID | For real sign-in |
| `VITE_APP_ENV` | `development`, `staging` or `production` | No |
| `VITE_APP_NAME` | Display name | No |
| `VITE_USE_MOCK_API` | Local mock backend | No |
| `VITE_MAX_UPLOAD_SIZE_MB` | Client-side hint, match the backend | No |
| `VITE_MAX_UPLOAD_MEGAPIXELS` | Client-side hint, match the backend | No |

**Razorpay needs no frontend variable.** The backend controls the checkout configuration: `GET /subscriptions/current` says whether checkout is available to the signed-in account, and `POST /payments/orders` returns the public key ID used to open it. The production test-mode allowlist is enforced server-side, both when an order is created and when the payment is verified.

`client/.env.example` still lists `VITE_RAZORPAY_KEY_ID`, but checkout does not use it. Leave it unset in production, where a test key in this variable fails the environment check.

---

## 🔌 API Overview

Base path: `/api/v1`. Responses use `{ success, data, meta?, message? }` or `{ success: false, error: { code, message, details? } }`.

All `POST`, `PATCH` and `DELETE` requests need an `X-CSRF-Token` header matching the CSRF cookie. The Razorpay webhook is the exception.

**Auth column:** `Public`, `Bearer` (access token) or `Cookie` (refresh cookie).

<details open>
<summary><b>Health, auth and account</b></summary>

| Method | Endpoint | Purpose | Auth |
|---|---|---|---|
| GET | `/health` | API and database status | Public |
| GET | `/auth/csrf` | Issue CSRF token | Public |
| POST | `/auth/google` | Sign in with a Google auth code | Public |
| POST | `/auth/refresh` | Rotate refresh token, get access token | Cookie |
| POST | `/auth/logout` | End this session, or all with `allDevices` | Cookie (Bearer for all devices) |
| GET | `/auth/me` | Current user, subscription and credits | Bearer |
| GET, PATCH | `/users/profile` | Read or update profile | Bearer |
| GET | `/dashboard/summary` | Dashboard data | Bearer |

</details>

<details>
<summary><b>Images and editing</b></summary>

| Method | Endpoint | Purpose | Auth |
|---|---|---|---|
| POST | `/images/upload-signature` | Signed Cloudinary upload parameters | Bearer |
| POST | `/images` | Verify and register an upload | Bearer |
| GET | `/images` | List, search, filter and sort | Bearer |
| GET | `/images/:imageId` | Image metadata | Bearer |
| GET | `/images/:imageId/download` | Attachment download URL | Bearer |
| DELETE | `/images/:imageId` | Delete image | Bearer |
| POST | `/transforms/resize` | Preview or save a resize | Bearer |
| POST | `/transforms/compress` | Preview or save compression | Bearer |
| POST | `/transforms/filters` | Preview or save filters | Bearer |
| POST | `/transforms/convert` | Preview or save a conversion | Bearer |
| POST | `/ai/remove-background` | Remove background | Bearer |

</details>

<details>
<summary><b>Plans, payments and credits</b></summary>

| Method | Endpoint | Purpose | Auth |
|---|---|---|---|
| GET | `/subscriptions/plans` | Plan catalogue and checkout availability | Public |
| GET | `/subscriptions/current` | Active plan | Bearer |
| POST | `/payments/orders` | Create a Razorpay order | Bearer |
| POST | `/payments/verify` | Verify checkout signature | Bearer |
| POST | `/payments/webhook` | Razorpay events | Webhook signature |
| GET | `/payments/history` | Payment history | Bearer |
| GET | `/credits/balance` | Credit balance | Bearer |
| GET | `/credits/transactions` | Credit ledger | Bearer |

</details>

---

## 🪙 Credits and Plans

| | Free | Pro |
|---|---|---|
| AI background removal credits | 5 every 30 days | 100 per 30-day pass |
| Other editing tools | No credit cost | No credit cost |
| Renewal | Automatic credit reset | Manual, no auto-charge |
| Price | ₹0 | Pending |

- Unused credits do not carry over.
- When a Pro pass expires, the account returns to Free.
- Resets and expiry are applied when the account is next accessed, not by a scheduled job.
- Every grant, debit and refund adds a ledger entry. Entries are never edited.

```mermaid
flowchart LR
    A["Create order"] --> B["Razorpay test checkout"]
    B --> C["Verify signature"]
    B --> W["Signed webhook"]
    C --> F["Activate 30-day Pro<br/>in one transaction"]
    W --> F
```

Checkout verification and the webhook can both arrive. Fulfilment is idempotent, so credits are granted once.

---

## 📁 Project Structure

```text
Pixlume/
├── client/
│   ├── src/
│   │   ├── components/      # editor, layout and UI components
│   │   ├── config/          # constants and env validation
│   │   ├── context/         # auth and toast providers
│   │   ├── hooks/           # upload and workspace logic
│   │   ├── pages/           # public and app (protected) pages
│   │   ├── services/        # API client, token refresh, dev mocks
│   │   ├── tests/
│   │   ├── utils/
│   │   ├── App.jsx          # routes
│   │   └── main.jsx
│   ├── .env.example
│   ├── vercel.ts            # API proxy and SPA fallback
│   └── vite.config.js
├── server/
│   ├── src/
│   │   ├── config/          # env, database, Cloudinary, plans
│   │   ├── controllers/
│   │   ├── middleware/      # auth, CSRF, rate limits, errors
│   │   ├── models/
│   │   ├── routes/
│   │   ├── scripts/         # maintenance CLI
│   │   ├── services/        # business logic and providers
│   │   ├── validators/      # Zod schemas
│   │   ├── workers/         # recovery worker
│   │   ├── app.js
│   │   └── server.js
│   ├── tests/
│   └── .env.example
├── design-preference/       # design system and UI references
├── PRD.md                   # product requirements
└── implementation-plan.md   # architecture and build plan
```

---

## 🧪 Testing

| Suite | Files | Tests | Covers |
|---|---|---|---|
| Client | 10 | 71 | Auth flow and token refresh, routes, upload hook, editor tools, workspace pages, accessibility, environment guards, Vercel config, billing UI |
| Server | 8 | 34 | Auth, images and transforms, AI and billing, credits and recovery, startup and env validation, security, test-mode billing and cleanup |

```bash
cd client && npm test
```

```bash
cd server && npm test
```

Server tests start an in-memory MongoDB replica set. The first run downloads a MongoDB binary, so it needs internet access.

---

## 🌐 Deployment

### Frontend on Vercel

1. Set the root directory to `client`.
2. Set `API_ORIGIN` to the API's HTTPS origin, with no path or trailing slash. The build fails without it.
3. Set `VITE_APP_ENV=production`, `VITE_API_BASE_URL=/api/v1` and `VITE_GOOGLE_CLIENT_ID`.

### API on Render

The production service deploys the `main` branch and runs from the **repository root**. It is configured in the Render Dashboard (there is no `render.yaml`).

| Setting | Value |
|---|---|
| Branch | `main` |
| Root directory | Repository root |
| Runtime | Node.js with npm 11 or newer (Node 24, for example) |
| Build command | `npm ci --prefix server` |
| Start command | `node server/src/server.js` |
| Health check path | `/api/v1/health` |
| Database | MongoDB Atlas |
| Environment variables | Set in the Render Dashboard |

> [!NOTE]
> The build command needs npm 11+. npm 10, which ships with Node 22, rejects the current `server/package-lock.json` as out of sync. Pin the version with Render's `NODE_VERSION` variable.

Starting Node directly, not through `npm start`, lets `SIGTERM` reach the process for a clean shutdown.

Set the backend variables with `APP_ENV=production`, `NODE_ENV=production` and `FRONTEND_URL` as your frontend origin. Add that origin to the Google OAuth client too.

Use separate databases, secrets and Cloudinary folders for staging and production.

---

## 🔒 Security

- **Sessions:** short-lived access token held in memory. Refresh token in an `HttpOnly` cookie scoped to the auth routes, stored hashed, rotated on use, with the whole family revoked on reuse.
- **CSRF:** signed double-submit token plus `Origin`/`Referer` checks.
- **HTTP:** Helmet headers, CORS allowlist, request size limits and tiered rate limiting.
- **Input:** Zod validation, filename sanitising and escaped search patterns.
- **Access control:** image queries are scoped to the signed-in owner.
- **Payments:** timing-safe HMAC verification for checkout and raw-body webhooks, with event deduplication.
- **Configuration:** startup fails on weak or unsafe settings, such as wildcard origins or unapproved test keys in production.
- **Errors:** unexpected failures return a generic message.

Image delivery uses Cloudinary URLs with random IDs that are not access-controlled, so anyone with a link can view that image.

> [!WARNING]
> Never commit `.env` files or expose API credentials. If a secret leaks, rotate it.

---

## 🧭 Roadmap

Potential enhancements, not yet implemented:

- Live payments with confirmed Pro pricing
- Private or signed image delivery
- Batch processing for multiple images
- CI workflow to run both test suites on pull requests
- Screenshots and a short demo in this README

---

## 🤝 Contributing

1. Fork the repository.
2. Create a branch: `git checkout -b feat/your-change` (or `fix/...`).
3. Run `npm test` in the workspace you changed.
4. Open a pull request describing what changed and why.

---

## 👤 Author

Built by [SahilShaikh-Developer](https://github.com/SahilShaikh-Developer).
