# Pixlume — Product Requirements Document (PRD)

---

## 1. Document Metadata

| Field | Value |
| :--- | :--- |
| **Product Name** | Pixlume |
| **Product Category** | AI-Powered Image Editor SaaS |
| **Document Version** | 1.0.0 (MVP Baseline) |
| **Status** | Ready for Implementation Planning |
| **Last Updated** | 2026-12-12 |
| **Target Release** | MVP v1.0 |
| **Primary Stack** | React.js, Tailwind CSS, Node.js, Express.js, MongoDB Atlas, Cloudinary, ClearBackdrop API, Razorpay |
| **Deployment Targets** | Vercel (Frontend), Render (Backend), MongoDB Atlas (Database), Cloudinary (Media Storage & Transforms) |
| **Document Audience** | Product Management, Frontend Engineers, Backend Engineers, QA Engineers, AI Coding Agents |

### Conventions Used in This Document

- **`[CONFIRMED]`**: Requirements explicitly defined by project scope and product specification.
- **`[ASSUMPTION]`**: Engineering or UX defaults selected for MVP readiness that can be adjusted before implementation.
- **`[CONFIGURABLE]`**: Commercial pricing, credit allowances, rate limits, and size caps parameterized via configuration rather than hardcoded.
- **`[REQUIRES VERIFICATION]`**: External third-party capabilities, endpoints, limits, or schemas (especially ClearBackdrop API specifics) that MUST be verified against official vendor documentation prior to integration.

---

## 2. Executive Summary

**Pixlume** is a web-based AI-powered image editing SaaS platform built to give creators, designers, students, e-commerce sellers, and small businesses fast, browser-accessible image processing without heavyweight desktop software. Users authenticate securely via Google OAuth, upload images up to an initially configurable limit of 20 MB to Cloudinary, and perform AI-powered background removal alongside core image manipulations—resizing, compression, filters, and format conversion.

The platform follows a decoupled client-server architecture: a React.js and Tailwind CSS single-page application deployed on Vercel communicates over HTTPS REST APIs with a Node.js/Express.js backend deployed on Render. MongoDB Atlas (via Mongoose) stores user profiles, image metadata, subscriptions, payment records, and credit ledgers. Cloudinary handles durable image storage, CDN delivery, and non-AI image transformations. AI background removal is orchestrated server-side via the ClearBackdrop API, and monetization is powered by Razorpay (initially in Test Mode) with server-side payment signature verification and idempotent webhook reconciliation.

This PRD defines the functional scope, UX standards, database schemas, REST API contracts, security controls, architecture, 10-phase roadmap, acceptance criteria, and risk mitigations required to build and launch the Pixlume MVP.

---

## 3. Product Vision

> **Vision Statement:**
> Pixlume is a modern web-based AI image editing platform that enables users to upload, edit, optimize, and download images using AI-powered background removal and powerful image transformation tools.

Pixlume aims to bridge the gap between overly simplistic single-purpose web utilities (which scatter tools across ad-heavy pages with no asset history) and complex desktop design suites (which require installation, steep learning curves, and high subscription costs). By uniting AI background removal and everyday optimization utilities inside a cohesive, credit-tracked workspace with persistent image history, Pixlume empowers users to take an asset from raw upload to channel-ready output in seconds.

---

## 4. Problem Statement

Modern digital creators, e-commerce merchants, and small teams frequently prepare visual assets across disparate platforms—removing product backgrounds, resizing graphics for social channels, compressing files for web performance, applying quick color adjustments, and converting formats. Today, they face four recurring friction points:

1. **Fragmented Tooling:** Users juggle multiple disconnected websites (one for background removal, another for compression, another for resizing or WebP conversion), creating repetitive upload/download cycles and inconsistent results.
2. **Heavyweight Software Overhead:** Desktop tools (e.g., Photoshop) are costly, resource-intensive, and over-engineered for everyday tasks like creating a YouTube thumbnail or compressing product photos.
3. **Lack of Asset Continuity:** Free one-off web utilities rarely maintain organized user history, forcing users to re-upload and re-edit source images repeatedly.
4. **Opaque Limits and Poor UX:** Many online image utilities rely on intrusive ads, unverified file handling, hidden paywalls after editing, or lack transparent file-size reduction metrics.

Pixlume solves these problems with a unified, responsive SaaS workspace featuring secure Google sign-in, instant cloud-backed previews, persistent image history, transparent credit tracking, and straightforward Free and Pro tiers.

---

## 5. Goals and Objectives

### 5.1 Business & Product Goals

| Goal ID | Objective | Measurable Indicator `[ASSUMPTION / TARGET]` |
| :--- | :--- | :--- |
| **G-1** | Deliver a frictionless onboarding experience from landing page to first edit | Google OAuth signup to first uploaded image completed in under 60 seconds |
| **G-2** | Provide reliable, high-utility core editing workflows in one workspace | Support 5 core workflows: AI Background Removal, Resize, Compress, Filters, Format Conversion |
| **G-3** | Establish a sustainable freemium monetization funnel | Configurable Free plan credit allowance with seamless Razorpay Pro plan upgrade flow |
| **G-4** | Ensure asset persistence and ownership | 100% of user uploads and saved edits linked to authenticated user records and retrievable in My Images |

### 5.2 Technical & Engineering Objectives

| Goal ID | Objective | Measurable Indicator |
| :--- | :--- | :--- |
| **T-1** | Zero private credential exposure on the client | All secrets (`CLOUDINARY_API_SECRET`, `CLEARBACKDROP_API_KEY`, `RAZORPAY_KEY_SECRET`, JWT secrets) remain strictly backend-only |
| **T-2** | Resilient payment and credit accounting | 100% idempotent payment/webhook processing; atomic credit debits with automatic rollback on failed AI processing |
| **T-3** | Offload heavy media storage and transforms from app servers | Direct-to-Cloudinary signed uploads and Cloudinary transformation delivery to avoid Render memory/timeout bottlenecks |
| **T-4** | Production-grade security posture | Strict ownership checks on every image endpoint, Zod/Joi input validation, rate limiting, and HttpOnly refresh cookies |

---

## 6. Target Audience

| Persona Segment | Primary Use Cases | Key Pain Points Addressed |
| :--- | :--- | :--- |
| **Content Creators** | YouTube thumbnails, profile cutouts, stylized social graphics | Fast background cutouts and instant `1280x720` / social presets without desktop apps |
| **Freelance Designers** | Quick client asset formatting, WebP optimization, background isolation | Clean before/after inspection, transparent PNG export, organized project history |
| **Students** | Presentation visuals, project portfolio assets, compressed assignment uploads | Accessible Free tier, intuitive UI, zero installation across laptops/Chromebooks |
| **Social Media Managers** | Multi-platform sizing (Instagram Post, Instagram Story), cohesive filter presets | Rapid dimension presets and repeatable download history |
| **E-Commerce Sellers** | Clean product cutouts on transparent backgrounds, fast-loading storefront images | ClearBackdrop cutout preview on checkerboard/solid backdrops, file size reduction metrics |
| **Small Business Owners** | Marketing flyers, website hero optimization, logo/product format conversion | All-in-one dashboard with predictable Pro upgrade and clear billing receipts |
| **General Users** | Occasional photo resizing, PNG-to-JPG conversion, compression for email/forms | Simple drag-and-drop UX with clear error states and instant downloads |

---

## 7. Technology Stack

### 7.1 Confirmed Core Stack `[CONFIRMED]`

| Layer | Technology | Role in Pixlume |
| :--- | :--- | :--- |
| **Frontend Framework** | **React.js** | Component-based Single Page Application (SPA) UI, editor workspaces, state management |
| **Styling** | **Tailwind CSS** | Utility-first design system, responsive layouts, consistent tokens, light/dark surfaces |
| **Routing** | **React Router** | Public marketing routes, protected app routes, auth redirect preservation |
| **HTTP Client** | **Axios** | API communication, request/response JWT interceptors, upload progress tracking, cancellation |
| **Backend Runtime** | **Node.js** | Server runtime for REST API, signature generation, third-party orchestration |
| **Backend Framework** | **Express.js** | REST API routing, middleware pipeline, CORS, rate limiting, error handling |
| **Database** | **MongoDB Atlas** | Managed cloud NoSQL document store for users, images, credits, subscriptions, payments |
| **ODM** | **Mongoose** | Schema definitions, strict field validation, indexing, document lifecycle hooks |
| **Authentication** | **Google OAuth + JWT** | Identity verification via Google OAuth; stateless Access JWT + rotating Refresh JWT cookies |
| **Media Storage & CDN** | **Cloudinary** | Signed direct uploads, durable storage, thumbnail generation, CDN delivery |
| **AI Background Removal** | **ClearBackdrop API** | External AI service invoked server-side for transparent background segmentation |
| **Image Manipulation** | **Cloudinary Transformations** | Server-validated resizing, quality compression, visual filters, and format conversion |
| **Payment Gateway** | **Razorpay** | Checkout integration (Test Mode initially), order verification, webhook event delivery |
| **Deployment** | **Vercel + Render** | Vercel hosts the React SPA; Render hosts the Express REST API |

### 7.2 Supporting Ecosystem Packages `[ASSUMPTION]`

No external databases, caches, or alternate frameworks outside the specified stack are introduced in the MVP. Standard lightweight Node/React ecosystem libraries are permitted strictly to implement the core stack safely:

| Package Category | Purpose | Rationale Within Confirmed Stack |
| :--- | :--- | :--- |
| **Backend Validation** (`zod` or `joi`) | Strict schema validation for API inputs | Express does not include built-in schema validation; required for security & API contracts |
| **Express Security Middleware** (`helmet`, `cors`, `cookie-parser`, `express-rate-limit`) | Security headers, origin control, cookie parsing, throttling | Standard Express middleware implementing Section 18 security controls |
| **Official Provider SDKs** (`google-auth-library`, `jsonwebtoken`, `cloudinary`, `razorpay`) | Cryptographic verification & official API wrappers | Prevents hand-rolled auth/crypto bugs and ensures compatibility with Google/Cloudinary/Razorpay |
| **React Icon & Build Tooling** (`lucide-react`, Vite or CRA build pipeline) | Crisp UI icons and modern React bundling | Standard React tooling; note Vite uses `VITE_*` env prefix (documented in Section 19) |

---

## 8. Functional Requirements

Requirements use unique IDs (`FR-<MODULE>-<NN>`) for traceability across APIs, roadmap, and acceptance criteria.

### 8.1 Authentication (`FR-AUTH`)

- **FR-AUTH-01 (Google OAuth Sign-In & Registration):** Users shall sign in or automatically register using Google OAuth 2.0. First-time users shall have a `User`, initial `Subscription` (`free`), and `UsageCredit` wallet provisioned atomically.
- **FR-AUTH-02 (Google Token/Code Verification):** The backend shall verify Google authorization codes/ID tokens directly with Google servers and require `email_verified === true` before issuing Pixlume tokens.
- **FR-AUTH-03 (Dual-Token JWT Session Strategy):** Upon authentication, the backend shall issue a short-lived JWT Access Token (default `[CONFIGURABLE]`: 15 minutes) in the JSON response and a long-lived JWT Refresh Token (default `[CONFIGURABLE]`: 7 days) inside an `HttpOnly`, `Secure` cookie.
- **FR-AUTH-04 (Silent Token Refresh & Rotation):** When an Access Token expires, Axios shall transparently invoke the refresh endpoint using the `HttpOnly` cookie, rotate the Refresh Token (invalidating the prior token hash), and retry the original request without interrupting user work.
- **FR-AUTH-05 (Protected Route Enforcement):** Unauthenticated visitors accessing protected routes (`/dashboard`, `/tools/*`, `/images`, `/billing`, `/settings`) shall be redirected to `/login` with the original path preserved for post-login redirect.
- **FR-AUTH-06 (Logout & Session Revocation):** Logging out shall revoke the active refresh token record in MongoDB, clear the `HttpOnly` refresh cookie, clear in-memory access state, and redirect to `/login` or `/`. Users shall also be able to revoke all active sessions from Profile/Settings.
- **FR-AUTH-07 (Profile Management):** Authenticated users shall view their Google-linked email, avatar, account creation date, and update editable profile fields (e.g., `displayName`, UI theme preference).

### 8.2 User Dashboard (`FR-DASH`)

- **FR-DASH-01 (Welcome Header):** Display personalized greeting with user name, avatar, and quick primary CTA ("Upload & Edit Image").
- **FR-DASH-02 (Credits & Quota Card):** Display remaining editing credits, total period allowance, credit reset/cycle date, and clear visual warning when credits are low or exhausted.
- **FR-DASH-03 (Subscription Summary Card):** Display active plan tier (`Free` or `Pro`), subscription status (`active`, `expired`, etc.), renewal/expiry date, and Upgrade/Manage Billing link.
- **FR-DASH-04 (Quick Tool Launchers):** Provide direct launch cards for all 5 editing tools: AI Background Remover, Image Resizer, Image Compressor, Image Filters, and Format Converter.
- **FR-DASH-05 (Recent Edited Images):** Display the user's most recent uploaded/processed images (e.g., latest 6–8 items) with thumbnails, processing type badge, creation date, quick download, and click-through to open in an editor or My Images.
- **FR-DASH-06 (Usage Statistics):** Display aggregated metrics scoped to the authenticated user: total images uploaded, total edits completed, AI background removals executed, and storage/monthly usage summary.

### 8.3 Image Upload (`FR-UPL`)

- **FR-UPL-01 (Dual Input Selection):** Support both drag-and-drop onto a target dropzone and standard file browser selection (`<input type="file">`) with full keyboard accessibility.
- **FR-UPL-02 (Client-Side Pre-Validation):** Immediately validate file format (`JPG`, `JPEG`, `PNG`, `WebP` via MIME type and extension) and file size against the configurable maximum (`MAX_UPLOAD_SIZE_MB`, initially `20 MB`) before initiating network upload.
- **FR-UPL-03 (Instant Preview & File Metadata):** Render an immediate local image preview (`URL.createObjectURL` revoked properly on cleanup) showing filename, file size, format, and natural pixel dimensions.
- **FR-UPL-04 (Signed Cloudinary Upload & Progress):** Request a short-lived signed upload payload from the backend, upload directly to Cloudinary using Axios with real-time progress (0–100%) and request cancellation support (`AbortController`).
- **FR-UPL-05 (Server-Side Upload Registration & Verification):** Register the completed Cloudinary asset with the backend, which verifies the asset's existence, ownership folder scope, actual file size (`<= 20 MB`), and actual format via Cloudinary before persisting the `Image` record in MongoDB.
- **FR-UPL-06 (Error Recovery):** Display actionable errors for unsupported file types, oversized files, canceled uploads, expired upload signatures, or network drops, allowing one-click retry.

### 8.4 AI Background Remover (`FR-BGR`)

- **FR-BGR-01 (Image Source Selection):** Users may upload a new image directly inside the Background Remover workspace or select an existing uploaded image from their My Images gallery.
- **FR-BGR-02 (Original Image Preview & Credit Indicator):** Display the original image preview, dimensions, and the credit cost required (`[CONFIGURABLE]`, default `1` credit) prior to triggering removal.
- **FR-BGR-03 (Server-Proxied ClearBackdrop Execution):** Clicking **Remove Background** triggers a backend API request that validates ownership, checks/reserves credits atomically, invokes the ClearBackdrop API server-side, and uploads the resulting transparent PNG to Cloudinary.
  > **[REQUIRES VERIFICATION]:** Exact ClearBackdrop API base URL, authentication header format, request format (multipart file upload vs. remote image URL), timeout behavior, maximum supported resolution/file size, response payload format (binary stream vs. base64 vs. temporary URL), rate limits, and commercial pricing must be verified against official ClearBackdrop API documentation before Phase 6 implementation.
- **FR-BGR-04 (Processing State Indicator):** Display clear staged feedback during processing (e.g., *Preparing image -> Removing background with AI -> Saving transparent result*) and prevent duplicate submissions while a job is in flight.
- **FR-BGR-05 (Before-and-After Comparison):** Provide an interactive before/after comparison view (draggable split slider and quick toggle) so users can inspect cutout accuracy against the original image.
- **FR-BGR-06 (Transparent Background Preview):** Display the processed result over a crisp transparency checkerboard canvas, with optional preview backdrop swatches (checkerboard, white, dark slate) for visual edge inspection without altering the downloadable transparent asset.
- **FR-BGR-07 (Auto-Save to History & Download):** Upon successful completion, automatically persist the processed transparent PNG as a new `Image` document (`processingType: "background_removal"`) linked to `parentImageId`, and enable instant download.
- **FR-BGR-08 (Failure Refund Guarantee):** If ClearBackdrop returns an error, times out, or fails to produce a valid image, the reserved credit MUST be automatically restored and a clear retryable error displayed.

### 8.5 Image Resizer (`FR-RSZ`)

- **FR-RSZ-01 (Custom Dimensions):** Allow numeric input for target `width` and `height` in pixels within safe configurable bounds (e.g., `16 px` to `8000 px`).
- **FR-RSZ-02 (Aspect Ratio Lock):** Provide an **Maintain Aspect Ratio** toggle (enabled by default). When locked, editing width recalculates height proportionally (and vice versa).
- **FR-RSZ-03 (Dimension Presets):** Provide one-click presets:
  - **Instagram Post (Square):** `1080 × 1080`
  - **Instagram Post (Portrait):** `1080 × 1350` `[ASSUMPTION]`
  - **Instagram Story:** `1080 × 1920`
  - **YouTube Thumbnail:** `1280 × 720`
  - **Custom Dimensions:** User-defined width and height
- **FR-RSZ-04 (Fit/Crop Strategy):** Support Cloudinary crop/fit modes (`fit` / `limit`, `fill` / smart center crop, `scale` stretch when aspect lock is off, or `pad` with background fill).
- **FR-RSZ-05 (Live Preview, Save, Download):** Render a backend-validated Cloudinary transformation preview showing target dimensions, allow saving the materialized result to Image History (`processingType: "resize"`), and allow direct file download.

### 8.6 Image Compressor (`FR-CMP`)

- **FR-CMP-01 (Compression Presets & Custom Quality):** Provide three clear quality presets plus optional fine-grained quality slider (`1–100`, `[CONFIGURABLE]`):
  - **High Quality** (e.g., Cloudinary quality `85` `[CONFIGURABLE]`)
  - **Balanced** (e.g., Cloudinary quality `65` `[CONFIGURABLE]`)
  - **Maximum Compression** (e.g., Cloudinary quality `40` `[CONFIGURABLE]`)
- **FR-CMP-02 (Accurate File Size Analytics):** Display:
  - **Original file size** (e.g., `2.40 MB` / exact bytes)
  - **Compressed file size** (measured from the actual Cloudinary-compressed output)
  - **Percentage of size reduction** (e.g., `68.4% smaller`)
- **FR-CMP-03 (No-Gain Edge Case Handling):** If compression settings result in equal or larger byte size (common with already heavily compressed PNG/JPEG inputs), notify the user clearly and suggest an alternative format (e.g., WebP) or lower quality preset.
- **FR-CMP-04 (Preview, Save, Download):** Display side-by-side visual quality preview, allow saving to Image History (`processingType: "compress"`), and allow downloading the compressed file.

### 8.7 Image Filters (`FR-FLT`)

- **FR-FLT-01 (Supported Filter Controls):** Support real-time parameter adjustment mapped to Cloudinary transformation effects:
  - **Grayscale** (Toggle / Intensity)
  - **Sepia** (Intensity `0–100`)
  - **Brightness** (Adjustment e.g. `-99` to `+100`)
  - **Contrast** (Adjustment e.g. `-100` to `+100`)
  - **Saturation** (Adjustment e.g. `-100` to `+100`)
  - **Blur** (Strength e.g. `0` to `2000`, Cloudinary `e_blur`)
  - **Sharpen** (Strength e.g. `0` to `2000`, Cloudinary `e_sharpen`)
  - **Vignette** (Strength e.g. `0` to `100`, Cloudinary `e_vignette`)
- **FR-FLT-02 (Debounced Live Preview):** Debounce slider changes (e.g., 250–350 ms) before requesting/rendering the updated Cloudinary preview URL to avoid excessive API/CDN calls.
- **FR-FLT-03 (Reset Functionality):** Provide per-filter reset controls and a single **Reset All Filters** button restoring the unedited baseline image.
- **FR-FLT-04 (Save & Download):** Allow saving the filtered image to Image History (`processingType: "filter"`, recording exact filter parameters) and downloading the rendered result.

### 8.8 Image Format Converter (`FR-CNV`)

- **FR-CNV-01 (Supported Target Formats):** Allow converting any uploaded image into **JPG/JPEG**, **PNG**, or **WebP** via Cloudinary format transformation (`f_jpg`, `f_png`, `f_webp`).
- **FR-CNV-02 (Transparency Warning):** When converting an image with transparency (PNG/WebP with alpha channel) to JPG/JPEG (which does not support alpha transparency), inform the user that transparent areas will flatten onto a solid background (default white `#FFFFFF`, configurable).
- **FR-CNV-03 (Format Preview & Output Stats):** Preview the converted image and display target format, pixel dimensions, and resulting file size before/upon saving.
- **FR-CNV-04 (Save & Download):** Allow saving the converted image to Image History (`processingType: "format_convert"`) and downloading with the correct file extension and MIME type.

### 8.9 Image History and Gallery (`FR-HIS`)

- **FR-HIS-01 (Unified Asset Library):** Display all user-owned uploaded originals and saved processed images in a responsive grid/list view.
- **FR-HIS-02 (Card Metadata & Thumbnails):** Each card shall render a Cloudinary-optimized thumbnail, filename/title, processing type badge (`Upload`, `BG Removed`, `Resized`, `Compressed`, `Filtered`, `Converted`), dimensions, file size, and creation timestamp.
- **FR-HIS-03 (Filtering, Sorting & Search):** Support filtering by processing type or asset role (`original` vs `processed`), searching by original filename, sorting by newest/oldest or file size, and pagination.
- **FR-HIS-04 (Quick Re-Edit & Download):** Users shall download any asset directly or launch any asset into Background Remover, Resizer, Compressor, Filters, or Format Converter.
- **FR-HIS-05 (Permanent Delete with Confirmation):** Deleting an image requires explicit user confirmation, removes/soft-deletes the MongoDB document, and triggers asynchronous or synchronous deletion of the associated asset in Cloudinary (`public_id`) while ensuring shared originals remain unaffected if only a derived edit is deleted.
- **FR-HIS-06 (Strict User Isolation):** Users shall exclusively view, transform, download, and delete images where `ownerId` matches their authenticated user ID.

### 8.10 Pricing and Payments (`FR-PAY`)

- **FR-PAY-01 (Configurable Plan Catalog):** Support two core plans with all prices, credit allowances, and feature limits loaded from server configuration (no hardcoded finalized commercial pricing):
  - **Free Plan:** Default tier assigned at signup with configurable monthly credits (`FREE_PLAN_MONTHLY_CREDITS`), configurable upload limits, and access to core editing tools.
  - **Pro Plan:** Paid tier with expanded configurable monthly credits (`PRO_PLAN_MONTHLY_CREDITS`), higher priority/limits, and full tool access.
- **FR-PAY-02 (Public & In-App Pricing Comparison):** Display clear plan comparisons on `/pricing` (public) and upgrade modals/cards inside `/billing`.
- **FR-PAY-03 (Razorpay Checkout Order Creation):** Selecting **Upgrade to Pro** triggers a backend endpoint that validates eligibility and creates a Razorpay Order (`amount` in smallest currency subunit, `currency`, unique `receipt`), returning `orderId`, `amount`, `currency`, and public `RAZORPAY_KEY_ID` to launch Razorpay Checkout (Test Mode initially).
- **FR-PAY-04 (Server-Side Payment Signature Verification):** Upon Razorpay Checkout success callback, the frontend sends `razorpay_order_id`, `razorpay_payment_id`, and `razorpay_signature` to the backend for cryptographic HMAC-SHA256 verification.
- **FR-PAY-05 (Webhook Verification & Reconciliation):** The backend shall expose a dedicated webhook endpoint that verifies `X-Razorpay-Signature` against the raw unparsed request body using `RAZORPAY_WEBHOOK_SECRET`, handles events (`payment.captured`, `order.paid`, `payment.failed`), and reconciles subscription/credits even if the user closes their browser before client callback verification completes.
- **FR-PAY-06 (Idempotent Credit & Subscription Activation):** Simultaneous or repeated verification + webhook deliveries for the same `razorpayOrderId` / `razorpayPaymentId` shall NEVER grant duplicate credits or extend subscription periods twice.
- **FR-PAY-07 (Payment History & Billing Page):** Display current subscription status, period dates, credit balance/transaction log, and historical payment receipts (date, plan, amount, status, Razorpay reference ID).

---

## 9. Non-Functional Requirements

| Category | ID | Requirement | Target / Implementation Standard |
| :--- | :--- | :--- | :--- |
| **Performance** | **NFR-PERF-01** | Frontend page load speed | Public landing page LCP `<= 2.5s` on 4G `[ASSUMPTION]` via code splitting and optimized assets |
| | **NFR-PERF-02** | API responsiveness | Non-AI backend metadata/auth endpoints respond in `< 300ms` p95 (warm Render instance) `[ASSUMPTION]` |
| | **NFR-PERF-03** | Gallery thumbnail optimization | Gallery requests Cloudinary-resized thumbnails (`w_400,c_limit,q_auto,f_auto`) rather than full 20 MB originals |
| | **NFR-PERF-04** | Transformation debouncing | Filter/resize slider updates debounced (`250–350ms`) to prevent redundant transformation requests |
| **Reliability** | **NFR-REL-01** | Atomic credit integrity | AI processing failures never cause uncompensated credit loss; credits are refunded automatically on ClearBackdrop/Cloudinary errors |
| | **NFR-REL-02** | Payment reconciliation | Payment state converges cleanly via both synchronous client verification and asynchronous Razorpay webhooks |
| | **NFR-REL-03** | Graceful third-party failure | Clear fallback messages and retry options when ClearBackdrop, Cloudinary, or Razorpay experience downtime |
| **Scalability** | **NFR-SCL-01** | Stateless backend architecture | Express holds no local session state or uploaded files on disk, supporting horizontal/vertical Render scaling |
| | **NFR-SCL-02** | Offloaded binary streaming | Direct client-to-Cloudinary upload prevents 20 MB binary files from exhausting Render RAM or request workers |
| | **NFR-SCL-03** | Database query performance | Compound MongoDB indexes on `(ownerId, createdAt)` and `(userId, status)` ensure fast pagination as image history grows |
| **Security** | **NFR-SEC-01** | Transport & storage security | HTTPS enforced across Vercel, Render, MongoDB Atlas, Cloudinary, ClearBackdrop, and Razorpay |
| | **NFR-SEC-02** | Zero credential leakage | Zero private API keys/secrets exposed in React client code, responses, logs, or error payloads (see Section 18) |
| **Maintainability** | **NFR-MAT-01** | Modular architecture | Clear separation of Routes -> Controllers -> Services -> Repositories/Models + external provider adapters |
| | **NFR-MAT-02** | Observability | Structured JSON request logging with correlation IDs, latency, status codes, and sanitized error logs (no PII/secrets) |
| **Responsiveness** | **NFR-RSP-01** | Multi-breakpoint support | Fully functional layouts across mobile (`>= 360px`), tablet (`>= 768px`), and desktop (`>= 1280px`) viewports |
| | **NFR-RSP-02** | Touch-friendly editor controls | Before/after split slider, drag-and-drop fallback, and filter sliders support touch pointer events |
| **Accessibility** | **NFR-ACC-01** | WCAG 2.1 Level AA compliance | Minimum `4.5:1` text contrast, visible keyboard focus rings, semantic landmarks, and descriptive `aria-label` attributes |
| | **NFR-ACC-02** | Screen reader & keyboard UX | Upload dropzone, modals, preset pills, and split comparison slider operable via keyboard (`Tab`, `Enter`, `Space`, Arrow keys) |
| **Error Handling** | **NFR-ERR-01** | Consistent error contract | Every API error returns `{ success: false, error: { code, message, details? } }` with actionable user-facing messaging |

---

## 10. User Workflows

### 10.1 Onboarding & Google OAuth Login Flow

1. Visitor lands on `/` (`Landing Page`) and clicks **Get Started** or **Sign In** -> navigates to `/login`.
2. User clicks **Continue with Google**.
3. React initiates Google OAuth 2.0 flow and receives an authorization code.
4. Frontend sends the code to `POST /api/v1/auth/google` (with `withCredentials: true`).
5. Backend exchanges the code with Google OAuth servers, verifies ID token signature, audience, issuer, and `email_verified`.
6. Backend checks MongoDB `users` by `googleId` (or verified `email`):
   - **New user:** Creates `User`, `Subscription` (`free`), `UsageCredit` wallet (`FREE_PLAN_MONTHLY_CREDITS`), and initial `CreditTransaction` grant.
   - **Existing user:** Updates `lastLoginAt` and synced Google avatar/name if needed.
7. Backend generates a JWT Access Token and a JWT Refresh Token, hashes and stores the Refresh Token in `refresh_tokens`, sets `HttpOnly; Secure; SameSite` cookie, and returns `{ accessToken, user }`.
8. Frontend stores `accessToken` in memory and redirects to `/dashboard` (or preserved `?redirect=` target).

### 10.2 Image Upload Workflow

1. Authenticated user enters any editor tool or clicks **Upload Image** on Dashboard/My Images.
2. User drops or selects a file (`.jpg`, `.jpeg`, `.png`, `.webp`).
3. Frontend checks file extension, MIME type, and `file.size <= MAX_UPLOAD_SIZE_BYTES` (`20 MB`).
   - *Failure path:* Immediately shows inline validation error (e.g., *"File exceeds 20 MB limit"* or *"Unsupported format. Use JPG, PNG, or WebP"*) without network calls.
4. Frontend generates local preview URL (`URL.createObjectURL`) and requests `POST /api/v1/images/upload-signature`.
5. Backend validates JWT, verifies user status, generates a time-limited Cloudinary upload signature scoped to `pixlume/users/<userId>/originals`, and returns upload parameters.
6. Frontend uploads file directly to Cloudinary via Axios, displaying real-time progress bar (`0% -> 100%`) and a **Cancel** button.
7. Cloudinary returns asset metadata (`public_id`, `secure_url`, `width`, `height`, `format`, `bytes`).
8. Frontend calls `POST /api/v1/images` to register the asset.
9. Backend verifies the asset directly with Cloudinary Admin/Resource API (`bytes <= 20 MB`, valid format, valid folder prefix), saves the `Image` document (`assetRole: "original"`, `processingType: "upload"`), and returns the saved `Image` record.

### 10.3 AI Background Removal Workflow

1. User navigates to `/tools/background-remover` and either uploads an image (Workflow 10.2) or selects an existing image from My Images.
2. Workspace displays the original image, image dimensions, and required credit cost (e.g., `1 credit`) alongside current balance.
3. User clicks **Remove Background**.
4. Frontend sends `POST /api/v1/ai/remove-background` with `{ imageId }` (and optional idempotency request key).
5. Backend:
   - Verifies `imageId` belongs to `req.user.id`.
   - Atomically checks & deducts `CREDIT_COST_BG_REMOVAL` from `usage_credits` (`$gte` guard prevents negative balance).
   - *Insufficient credits path:* Returns `402 Payment Required` (`INSUFFICIENT_CREDITS`); frontend prompts upgrade modal linking to `/billing`.
   - Fetches original image or passes reference to ClearBackdrop API (`[REQUIRES VERIFICATION]`) with `CLEARBACKDROP_API_KEY`.
   - *Third-party failure path:* Automatically rolls back/refunds credit via compensating `CreditTransaction` (`refund_on_failure`) and returns `502` with retry guidance.
   - Uploads transparent PNG output to Cloudinary under `pixlume/users/<userId>/processed`.
   - Creates a new `Image` document (`assetRole: "processed"`, `processingType: "background_removal"`, `parentImageId`, `hasTransparency: true`).
   - Records finalized `CreditTransaction`.
6. Frontend receives `{ processedImage, remainingCredits }`, updates credit counter in navbar/state, and transitions to the **Before / After Comparison** view with checkerboard transparency toggle and **Download PNG** button.

### 10.4 Image Transformation Workflows (Resize, Compress, Filters, Format Convert)

1. User opens `/tools/resizer`, `/tools/compressor`, `/tools/filters`, or `/tools/converter` and chooses/uploads an image.
2. User adjusts tool controls:
   - **Resizer:** Chooses preset (IG Post, IG Story, YT Thumbnail) or custom W/H, toggles aspect lock, selects crop/fit mode.
   - **Compressor:** Chooses High Quality, Balanced, or Maximum Compression preset (or quality slider).
   - **Filters:** Adjusts sliders (Grayscale, Sepia, Brightness, Contrast, Saturation, Blur, Sharpen, Vignette) or clicks **Reset**.
   - **Converter:** Selects target format (`jpg`, `png`, `webp`).
3. Frontend calls the corresponding tool endpoint (`POST /api/v1/transforms/resize`, `/compress`, `/filters`, or `/convert`) with `"action": "preview"` (debounced) to obtain a backend-validated, bounded Cloudinary preview URL (and for Compression/Conversion, measured transformed byte size vs. original size to render exact `% reduction`).
4. Once satisfied, user clicks **Save & Download** (or **Save to History**):
   - Frontend calls the same endpoint with `"action": "save"`. Backend validates ownership & parameters, materializes the transformed asset in Cloudinary (`pixlume/users/<userId>/processed`), computes exact final `bytes`, `width`, `height`, `format`, creates the processed `Image` document in MongoDB, and returns the saved `Image` record + signed download URL.

### 10.5 Image History & Deletion Workflow

1. User navigates to `/images` (`My Images`).
2. Frontend fetches paginated `GET /api/v1/images` with optional filters (`processingType`, `assetRole`, `search`, `sort`).
3. User clicks **Download** -> downloads via signed/attachment URL; or clicks **Edit** -> routes to chosen tool with `?imageId=<id>`.
4. User clicks **Delete** -> confirmation modal opens -> on confirm, `DELETE /api/v1/images/:imageId` verifies ownership, deletes the Cloudinary asset by `cloudinaryPublicId`, and marks/removes the MongoDB document. Gallery updates immediately.

### 10.6 Razorpay Upgrade & Webhook Reconciliation Workflow

1. Free-plan user visits `/pricing` or `/billing` and clicks **Upgrade to Pro**.
2. Frontend calls `POST /api/v1/payments/orders` with `{ planCode: "pro" }`.
3. Backend validates plan config, creates a Razorpay Order (`status: "created"`), stores a `Payment` record in MongoDB, and returns `{ orderId, amountPaise, currency, razorpayKeyId, prefill }`.
4. Frontend opens the Razorpay Checkout modal (Test Mode).
5. User completes payment simulation in Razorpay modal.
6. **Synchronous Verification Path:** Razorpay callback returns `{ razorpay_order_id, razorpay_payment_id, razorpay_signature }`. Frontend posts this to `POST /api/v1/payments/verify`. Backend validates HMAC-SHA256 signature using `RAZORPAY_KEY_SECRET`, runs idempotent DB update marking `Payment` as `captured`, activates/extends `Subscription` (`pro`), and credits `PRO_PLAN_MONTHLY_CREDITS` to `UsageCredit`.
7. **Asynchronous Webhook Path:** Razorpay sends `payment.captured` / `order.paid` to `POST /api/v1/payments/webhook`. Backend verifies `X-Razorpay-Signature` against raw body using `RAZORPAY_WEBHOOK_SECRET`, logs event in `webhook_events`, and either completes activation (if user closed tab before step 6) or cleanly no-ops as already fulfilled (idempotency).

---

## 11. Application Sitemap

### 11.1 Public Routes (Unauthenticated Accessible)

| Route | Page Name | Purpose & Navigation Behavior |
| :--- | :--- | :--- |
| `/` | **Landing Page** | Marketing entry point showcasing value prop, interactive preview, tools, pricing, FAQ. Navbar shows **Dashboard** if logged in, or **Sign In / Get Started** if logged out. |
| `/login` | **Login / Authentication** | Google OAuth sign-in / sign-up screen. Authenticated users visiting `/login` automatically redirect to `/dashboard`. |
| `/pricing` | **Pricing** | Public comparison of Free vs. Pro plans, credit mechanics, and FAQ. Clicking upgrade routes logged-out users to `/login?redirect=/billing` and logged-in users to `/billing`. |
| `/about` | **About** | Product mission, target workflows, technology overview, and contact/support details. |
| `/privacy` | **Privacy Policy** | Data retention, Cloudinary image storage handling, ClearBackdrop processing disclosure, Google OAuth scope disclosure, and deletion rights. |
| `/terms` | **Terms and Conditions** | Acceptable use policy, uploaded content ownership, credit & Razorpay billing terms, service disclaimers. |

### 11.2 Protected Routes (Requires Valid Session)

| Route | Page Name | Purpose & Navigation Behavior |
| :--- | :--- | :--- |
| `/dashboard` | **Dashboard** | Overview hub: welcome banner, remaining credits, active plan card, quick tool grid, usage stats, and recent images. |
| `/tools/background-remover` | **Background Remover** | Dedicated AI cutout workspace (`?imageId=` optional query param to preload existing image). |
| `/tools/resizer` | **Image Resizer** | Dedicated dimension & social preset resizer (`?imageId=` optional). |
| `/tools/compressor` | **Image Compressor** | Quality compression workspace with size comparison analytics (`?imageId=` optional). |
| `/tools/filters` | **Image Filters** | Non-destructive visual adjustment controls with preview & reset (`?imageId=` optional). |
| `/tools/converter` | **Format Converter** | JPG/PNG/WebP conversion workspace with transparency handling (`?imageId=` optional). |
| `/images` | **My Images** | Full image history gallery with filters, search, pagination, download, re-edit, and delete actions. |
| `/billing` | **Billing** | Active subscription details, upgrade checkout trigger, credit balance/ledger, and payment history table. |
| `/settings` | **Profile / Settings** | Editable display profile, linked Google identity, theme preferences, and session/logout controls. |
| `*` | **Not Found (404)** | Clean error page with links back to `/` or `/dashboard`. |

### 11.3 Navigation Architecture

- **Public Layout:** Top sticky glassmorphic navbar (`Logo`, `Features`, `Tools`, `Pricing`, `About`, `Sign In`, `Get Started` CTA) + structured footer.
- **App Workspace Layout:** Collapsible left sidebar (Dashboard, 5 Editing Tools, My Images, Billing, Settings) + compact top utility bar (Breadcrumb/Page Title, Live Credit Pill with quick top-up/upgrade link, Theme toggle, User Avatar dropdown with Logout). On mobile (`< 768px`), sidebar collapses into a slide-over drawer.

---

## 12. UI/UX Requirements

### 12.1 Design Principles & Aesthetic Direction

Pixlume targets a clean, tactile, modern AI SaaS studio aesthetic—balancing trust-inspiring minimal surfaces with focused high-contrast editing canvases.

- **Visual Hierarchy:** Crisp 1px subtle borders, softly elevated rounded cards (`rounded-xl` / `12px–16px`), generous whitespace (`8px` spatial grid), and restrained micro-animations (`150–250ms ease-out`).
- **Color Identity:**
  - **Primary Brand — Deep Indigo:** `#1E1B4B` / `#312E81` (authority, headers, high-contrast dark accents)
  - **Primary Action — Electric Violet:** `#7C3AED` (hover `#6D28D9`) (primary CTAs, active nav highlights, AI action triggers)
  - **Secondary Accent — Soft Blue:** `#38BDF8` / `#60A5FA` (gradients, focus rings, informational badges, sliders)
  - **Light Neutral Surfaces:** `#F8FAFC` (app canvas), `#FFFFFF` (cards/panels), `#E2E8F0` (subtle borders), `#0F172A` (primary text), `#475569` (secondary text)
  - **Dark Surfaces (Studio Canvas & Dark Mode):** `#0B0F19` (deep background), `#111827` (elevated surface), `#1F2937` (borders/controls), `#F9FAFB` (primary text)
  - **Semantic Status:** Emerald `#10B981` (success/savings), Amber `#F59E0B` (low credits/warnings), Rose `#EF4444` (errors/destructive actions)
- **Typography `[ASSUMPTION]`:**
  - UI & Headings: `Plus Jakarta Sans` or `Inter` (clean geometric legibility, strong weight contrast for hero headlines).
  - Technical Readouts (dimensions, file sizes, percentages, timestamps): Tabular monospace (`JetBrains Mono` or `tabular-nums`) so numbers never jitter when sliders move.

### 12.2 Required UI States (Mandatory Across All Views)

Every data-driven component and editor tool MUST explicitly implement four distinct states:
1. **Loading State:** Skeleton placeholders for dashboard cards/gallery grids; progress bar with percentage during uploads; disabled buttons with spinner/stage text during ClearBackdrop/Cloudinary processing.
2. **Success State:** Toast notifications or inline confirmation banners upon save, copy, delete, or Razorpay upgrade completion.
3. **Empty State:** Welcoming illustrations/icons and single-click primary CTAs (e.g., *"No images yet — Upload your first image to get started"* in My Images or *"No recent edits"* on Dashboard).
4. **Error State:** Non-destructive inline alerts explaining what failed and offering an immediate **Retry** or **Upgrade** CTA while preserving user input/parameters.

### 12.3 Landing Page Specification

The `/` Landing Page MUST include the following sections in sequence:

1. **Navbar:** Pixlume brand mark, anchor links (`Features`, `How It Works`, `Tools`, `Pricing`, `FAQ`), `Sign In` link, and `Get Started Free` primary CTA.
2. **Hero Section:**
   - Suggested Hero Headline: **"Your Images. Reimagined with AI."**
   - Concise subheadline articulating instant AI background removal + Cloudinary resize, compression, filters, and format conversion in one workspace.
3. **Main CTA:** Primary button (**Start Editing Free** -> `/login`) and secondary button (**View Pricing** -> `/pricing`), paired with key trust micro-copy (e.g., *Google sign-in • Free monthly credits • No software install*).
4. **Editor Preview:** Interactive or visually rich showcase mockup depicting the Pixlume studio UI (e.g., draggable before/after transparent cutout preview over checkerboard grid).
5. **Feature Showcase:** Highlight cards detailing AI precision cutouts, lossless/smart compression metrics, social dimension presets, and cloud history.
6. **How It Works:** Clean 3-step horizontal flow: `1. Upload Image` -> `2. Choose AI or Transform Tool` -> `3. Preview & Download`.
7. **Tools Overview:** 5-card grid highlighting AI Background Remover, Image Resizer, Image Compressor, Image Filters, and Format Converter with direct launch paths.
8. **Pricing:** Side-by-side Free vs. Pro plan comparison mirroring `/pricing` configurable allowances.
9. **FAQ:** Expandable accordion covering supported formats (`JPG/PNG/WebP`), `20 MB` upload cap, credit usage, data privacy, and Test/Pro billing.
10. **Footer:** Brand summary, Product links, Legal links (`/privacy`, `/terms`, `/about`), and copyright notice.

---

## 13. Database Schema (MongoDB Atlas & Mongoose)

All collections use Mongoose `timestamps: true` (`createdAt`, `updatedAt` in UTC `Date` format) and MongoDB `ObjectId` primary keys (`_id`).

### 13.1 `users` Collection (`User` Model)

Stores core user identity, Google OAuth linkage, and active plan pointer.

| Field Name | Data Type | Req | Validation Rules & Constraints | Relationships / Notes |
| :--- | :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Yes | Auto-generated primary key | Referenced as `userId` / `ownerId` across collections |
| `googleId` | `String` | Yes | `trim: true`, non-empty, immutable after link | Unique identifier from Google OAuth `sub` claim |
| `email` | `String` | Yes | `lowercase: true`, `trim: true`, valid email regex | Unique user email verified by Google |
| `emailVerified` | `Boolean` | Yes | Must be `true` for OAuth login | Synced from Google token payload |
| `displayName` | `String` | Yes | `trim: true`, `minlength: 1`, `maxlength: 80` | Editable in Profile/Settings |
| `avatarUrl` | `String` | No | Valid HTTPS URL string or `null` | Seeded from Google profile photo |
| `role` | `String` | Yes | Enum: `['user']`, default `'user'` | Reserved for RBAC clarity |
| `accountStatus` | `String` | Yes | Enum: `['active', 'suspended', 'deleted']`, default `'active'` | Blocks disabled accounts in auth middleware |
| `activeSubscriptionId` | `ObjectId` | No | Ref: `'Subscription'`, default `null` | Quick pointer to current subscription |
| `preferences` | `Object` | Yes | `{ theme: Enum ['light','dark','system'], editorBackdrop: Enum ['checkerboard','light','dark'] }` | UI preferences synced per user |
| `lastLoginAt` | `Date` | No | Valid Date | Updated on each OAuth login |
| `createdAt` / `updatedAt` | `Date` | Yes | Managed by Mongoose `timestamps: true` | Audit timestamps |

- **Indexes:**
  - `{ googleId: 1 }` (`unique: true`)
  - `{ email: 1 }` (`unique: true`)
  - `{ accountStatus: 1 }`

---

### 13.2 `refresh_tokens` Collection (`RefreshToken` Model)

Supports secure rotating Refresh Tokens, reuse detection, and multi-device logout.

| Field Name | Data Type | Req | Validation Rules & Constraints | Relationships / Notes |
| :--- | :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Yes | Auto-generated | — |
| `userId` | `ObjectId` | Yes | Ref: `'User'`, indexed | Owner of session |
| `tokenHash` | `String` | Yes | SHA-256 hex digest (64 chars) | Never store raw refresh JWT in DB |
| `familyId` | `String` | Yes | UUID v4 string | Groups rotated chain to revoke all on replay detection |
| `expiresAt` | `Date` | Yes | Future Date matching cookie `maxAge` | MongoDB TTL expiry target |
| `revokedAt` | `Date` | No | Date or `null` | Set on logout, rotation, or reuse breach |
| `revokedReason` | `String` | No | Enum: `['rotated', 'logout', 'logout_all', 'reuse_detected', 'admin']` | Audit trail |
| `replacedByTokenId` | `ObjectId` | No | Ref: `'RefreshToken'`, default `null` | Links chain forward |
| `userAgent` | `String` | No | `maxlength: 512` | Truncated browser metadata |
| `ipAddressHash` | `String` | No | SHA-256 hash | Privacy-preserving anomaly audit |
| `createdAt` / `updatedAt` | `Date` | Yes | Mongoose timestamps | — |

- **Indexes:**
  - `{ tokenHash: 1 }` (`unique: true`)
  - `{ userId: 1, revokedAt: 1 }`
  - `{ familyId: 1 }`
  - `{ expiresAt: 1 }` (`expireAfterSeconds: 0` — automatic TTL cleanup)

---

### 13.3 `images` Collection (`Image` Model)

Stores all user-uploaded originals and saved processed images with complete transformation lineage.

| Field Name | Data Type | Req | Validation Rules & Constraints | Relationships / Notes |
| :--- | :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Yes | Auto-generated | — |
| `ownerId` | `ObjectId` | Yes | Ref: `'User'` | Strict ownership boundary |
| `parentImageId` | `ObjectId` | No | Ref: `'Image'`, default `null` | Null for uploads; references source `Image._id` for processed outputs |
| `assetRole` | `String` | Yes | Enum: `['original', 'processed']` | Distinguishes raw uploads from tool outputs |
| `processingType` | `String` | Yes | Enum: `['upload', 'background_removal', 'resize', 'compress', 'filter', 'format_convert']` | Displayed in My Images & Dashboard |
| `originalFilename` | `String` | Yes | `trim: true`, `minlength: 1`, `maxlength: 255` | Sanitized original filename |
| `cloudinaryPublicId` | `String` | Yes | `trim: true`, must start with `pixlume/users/<ownerId>/` | Unique Cloudinary identifier used for deletion/signing |
| `secureUrl` | `String` | Yes | Valid HTTPS Cloudinary URL | Canonical asset URL |
| `thumbnailUrl` | `String` | Yes | Valid HTTPS Cloudinary URL | Pre-sized gallery thumbnail URL |
| `format` | `String` | Yes | Enum: `['jpg', 'jpeg', 'png', 'webp']`, lowercase | Actual verified image format |
| `mimeType` | `String` | Yes | Enum: `['image/jpeg', 'image/png', 'image/webp']` | Verified MIME type |
| `bytes` | `Number` | Yes | Integer `>= 1`, `<= MAX_UPLOAD_SIZE_BYTES` for uploads | Exact byte size for compression delta & storage stats |
| `width` | `Number` | Yes | Integer `>= 1` | Natural width in pixels |
| `height` | `Number` | Yes | Integer `>= 1` | Natural height in pixels |
| `hasTransparency` | `Boolean` | Yes | Default `false` | `true` for ClearBackdrop outputs or transparent PNG/WebP |
| `transformationParams` | `Mixed / Subdoc` | No | Validated structured object matching `processingType` | Stores e.g. `{ preset, width, height, cropMode }`, `{ qualityPreset, quality, originalBytes, reductionPercent }`, `{ grayscale, sepia, brightness, contrast, saturation, blur, sharpen, vignette }`, or `{ targetFormat }` |
| `aiProviderMeta` | `Object` | No | `{ provider: 'clearbackdrop', externalJobId?, latencyMs? }` | Populated for background removal only |
| `status` | `String` | Yes | Enum: `['ready', 'deleted']`, default `'ready'` | Only persisted verified assets enter `'ready'` state |
| `deletedAt` | `Date` | No | Date or `null` | Populated upon deletion |
| `createdAt` / `updatedAt` | `Date` | Yes | Mongoose timestamps | Powers My Images sorting & Dashboard recent list |

- **Indexes:**
  - `{ ownerId: 1, status: 1, createdAt: -1 }` (Primary My Images & Dashboard query)
  - `{ ownerId: 1, processingType: 1, status: 1, createdAt: -1 }` (Filtered gallery query)
  - `{ cloudinaryPublicId: 1 }` (`unique: true`)
  - `{ parentImageId: 1 }`

---

### 13.4 `subscriptions` Collection (`Subscription` Model)

Tracks each user's active or historical plan state.

| Field Name | Data Type | Req | Validation Rules & Constraints | Relationships / Notes |
| :--- | :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Yes | Auto-generated | — |
| `userId` | `ObjectId` | Yes | Ref: `'User'` | Owner of subscription |
| `planCode` | `String` | Yes | Enum: `['free', 'pro']`, default `'free'` | Maps to configurable plan definition |
| `status` | `String` | Yes | Enum: `['active', 'expired', 'cancelled', 'past_due']`, default `'active'` | Controls Pro entitlement |
| `currentPeriodStart` | `Date` | Yes | Valid Date | Start of active billing/quota cycle |
| `currentPeriodEnd` | `Date` | No | Valid Date (`null` for perpetual free cycle or rolling monthly reset) | End of Pro paid cycle |
| `cancelAtPeriodEnd` | `Boolean` | Yes | Default `false` | If user cancels Pro, retains benefits until `currentPeriodEnd` |
| `lastPaymentId` | `ObjectId` | No | Ref: `'Payment'`, default `null` | Latest successful payment activating/renewing Pro |
| `cancelledAt` | `Date` | No | Date or `null` | Timestamp when user requested cancellation |
| `createdAt` / `updatedAt` | `Date` | Yes | Mongoose timestamps | — |

- **Indexes:**
  - `{ userId: 1, status: 1 }` (Fast lookup; partial unique index ensuring at most one `'active'` subscription per `userId`: `{ userId: 1 }` with `partialFilterExpression: { status: 'active' }`)
  - `{ currentPeriodEnd: 1, status: 1 }` (Period expiration check)

---

### 13.5 `payments` Collection (`Payment` Model)

Stores all Razorpay checkout orders, verification states, and payment history records.

| Field Name | Data Type | Req | Validation Rules & Constraints | Relationships / Notes |
| :--- | :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Yes | Auto-generated | — |
| `userId` | `ObjectId` | Yes | Ref: `'User'` | Payer |
| `subscriptionId` | `ObjectId` | No | Ref: `'Subscription'`, default `null` | Target subscription updated upon capture |
| `planCode` | `String` | Yes | Enum: `['pro']` | Plan purchased |
| `amountPaise` | `Number` | Yes | Integer `> 0` | Stored in minor currency units (e.g., paise) to avoid floating-point errors |
| `currency` | `String` | Yes | Uppercase 3-letter ISO 4217 code (default `'INR'`, configurable via `PRO_PLAN_CURRENCY`) | Matches Razorpay order currency |
| `provider` | `String` | Yes | Enum: `['razorpay']`, default `'razorpay'` | Payment gateway |
| `environmentMode` | `String` | Yes | Enum: `['test', 'live']`, default `'test'` | Prevents Test Mode receipts mixing with Live records |
| `razorpayOrderId` | `String` | Yes | `trim: true`, non-empty | Created via Razorpay Orders API |
| `razorpayPaymentId` | `String` | No | `trim: true`, default `null` | Populated on verify/webhook capture |
| `clientSignatureVerified` | `Boolean` | Yes | Default `false` | Set `true` after `/payments/verify` HMAC validation |
| `webhookVerified` | `Boolean` | Yes | Default `false` | Set `true` after Razorpay webhook HMAC validation |
| `creditsGranted` | `Number` | Yes | Integer `>= 0`, default `0` | Prevents double-crediting across verify & webhook |
| `creditsGrantedAt` | `Date` | No | Date or `null` | Idempotency timestamp |
| `status` | `String` | Yes | Enum: `['created', 'attempted', 'captured', 'failed', 'refunded']`, default `'created'` | Lifecycle state |
| `receiptNumber` | `String` | Yes | Unique internal receipt code | Passed to Razorpay order `receipt` |
| `failureReason` | `String` | No | `maxlength: 500`, default `null` | Sanitized gateway failure reason |
| `createdAt` / `updatedAt` | `Date` | Yes | Mongoose timestamps | Displayed in Payment History |

- **Indexes:**
  - `{ razorpayOrderId: 1 }` (`unique: true`)
  - `{ razorpayPaymentId: 1 }` (`unique: true, sparse: true`)
  - `{ receiptNumber: 1 }` (`unique: true`)
  - `{ userId: 1, createdAt: -1 }` (Billing Payment History lookup)

---

### 13.6 `usage_credits` Collection (`UsageCredit` Model)

Maintains each user's current real-time credit balance and period usage counters for atomic concurrency-safe debits.

| Field Name | Data Type | Req | Validation Rules & Constraints | Relationships / Notes |
| :--- | :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Yes | Auto-generated | — |
| `userId` | `ObjectId` | Yes | Ref: `'User'` | 1:1 wallet per user |
| `planCode` | `String` | Yes | Enum: `['free', 'pro']` | Reflects active quota source |
| `availableCredits` | `Number` | Yes | Integer `>= 0` | Enforced via atomic `$inc` + `{ availableCredits: { $gte: cost } }` filter |
| `monthlyAllowance` | `Number` | Yes | Integer `>= 0` | Configurable plan baseline |
| `usedCreditsThisPeriod` | `Number` | Yes | Integer `>= 0`, default `0` | Resets at period rollover |
| `lifetimeCreditsUsed` | `Number` | Yes | Integer `>= 0`, default `0` | Cumulative usage stat |
| `totalUploadsCount` | `Number` | Yes | Integer `>= 0`, default `0` | Cached dashboard counter |
| `totalEditsCount` | `Number` | Yes | Integer `>= 0`, default `0` | Cached dashboard counter |
| `totalBgRemovalsCount` | `Number` | Yes | Integer `>= 0`, default `0` | Cached dashboard counter |
| `periodStart` | `Date` | Yes | Valid Date | Current quota window start |
| `periodEnd` | `Date` | Yes | Valid Date | Next quota reset date |
| `createdAt` / `updatedAt` | `Date` | Yes | Mongoose timestamps | — |

- **Indexes:**
  - `{ userId: 1 }` (`unique: true`)
  - `{ periodEnd: 1 }`

---

### 13.7 `credit_transactions` Collection (`CreditTransaction` Model)

Immutable append-only audit ledger recording every credit grant, debit, and failure refund.

| Field Name | Data Type | Req | Validation Rules & Constraints | Relationships / Notes |
| :--- | :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Yes | Auto-generated | — |
| `userId` | `ObjectId` | Yes | Ref: `'User'` | Wallet owner |
| `imageId` | `ObjectId` | No | Ref: `'Image'`, default `null` | Linked processed image (if applicable) |
| `paymentId` | `ObjectId` | No | Ref: `'Payment'`, default `null` | Linked Razorpay payment (for plan grants) |
| `type` | `String` | Yes | Enum: `['signup_grant', 'monthly_reset', 'plan_upgrade', 'debit', 'refund_on_failure']` | Transaction classification |
| `operation` | `String` | Yes | Enum: `['background_removal', 'resize', 'compress', 'filter', 'format_convert', 'plan_allocation', 'system']` | Feature attribution |
| `amount` | `Number` | Yes | Non-zero integer (`+` credit, `-` debit) | Delta applied to `availableCredits` |
| `balanceAfter` | `Number` | Yes | Integer `>= 0` | Resulting balance after atomic update |
| `idempotencyKey` | `String` | No | `trim: true` | Prevents duplicate debit/grant on retries |
| `description` | `String` | Yes | `maxlength: 255` | Human-readable ledger entry for Billing UI |
| `createdAt` | `Date` | Yes | Mongoose timestamp (immutable; no updates) | — |

- **Indexes:**
  - `{ userId: 1, createdAt: -1 }`
  - `{ idempotencyKey: 1 }` (`unique: true, sparse: true`)

---

### 13.8 `webhook_events` Collection (`WebhookEvent` Model)

Guarantees idempotent, auditable Razorpay webhook ingestion.

| Field Name | Data Type | Req | Validation Rules & Constraints | Relationships / Notes |
| :--- | :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Yes | Auto-generated | — |
| `provider` | `String` | Yes | Enum: `['razorpay']`, default `'razorpay'` | — |
| `eventId` | `String` | Yes | Razorpay `x-razorpay-event-id` header or deterministic fallback hash | Prevents duplicate event replay |
| `eventType` | `String` | Yes | e.g., `'payment.captured'`, `'order.paid'`, `'payment.failed'` | — |
| `razorpayOrderId` | `String` | No | `trim: true` | Correlated order |
| `razorpayPaymentId` | `String` | No | `trim: true` | Correlated payment |
| `signatureVerified` | `Boolean` | Yes | Must be `true` before processing | Audit flag |
| `processingStatus` | `String` | Yes | Enum: `['received', 'processed', 'ignored', 'failed']` | Tracks handling state |
| `errorMessage` | `String` | No | `maxlength: 500` | Captured if reconciliation threw an error |
| `processedAt` | `Date` | No | Date or `null` | — |
| `createdAt` / `updatedAt` | `Date` | Yes | Mongoose timestamps | — |

- **Indexes:**
  - `{ provider: 1, eventId: 1 }` (`unique: true`)
  - `{ razorpayOrderId: 1 }`

---

## 14. Backend API Specification

All Pixlume backend endpoints are prefixed with `/api/v1`. Every response uses a consistent JSON envelope:

- **Success Envelope:** `{ "success": true, "message": "...", "data": { ... }, "meta": { ... } }`
- **Error Envelope:** `{ "success": false, "error": { "code": "ERROR_CODE", "message": "Human-readable description", "details": [...] } }`
- **Authentication Modes:**
  - `Public`: No JWT required.
  - `Auth`: Valid `Authorization: Bearer <accessToken>` required.
  - `RefreshCookie`: Valid `HttpOnly` cookie `pixlume_refresh_token` required.
  - `WebhookSig`: Valid `X-Razorpay-Signature` HMAC header required.

> **Note:** Only Pixlume's own backend REST endpoints are specified below. External third-party APIs (especially ClearBackdrop) are intentionally omitted from endpoint fabrication and marked for verification in Section 17.

---

### 14.1 Health Check

| Method | Endpoint | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/health` | `Public` | Verifies Express server and MongoDB Atlas connectivity for Render health checks |

- **Success Response (`200 OK`):** `{ "success": true, "data": { "status": "ok", "database": "connected", "uptimeSeconds": 1240 } }`
- **Errors:** `503 Service Unavailable` (`DB_UNAVAILABLE`) if MongoDB connection is down.

---

### 14.2 Authentication Module

#### 1. `POST /api/v1/auth/google`
- **Purpose:** Authenticates or registers a user via Google OAuth authorization code and initializes session tokens.
- **Auth:** `Public`
- **Request Body:** `{ "code": "<google_oauth_auth_code>", "redirectUri": "<optional_matching_redirect_uri>" }`
- **Validation:** `code` required non-empty string; `redirectUri` (if supplied) must match allowed frontend origin.
- **Success Response (`200 OK`):** Sets `HttpOnly; Secure; SameSite` cookie `pixlume_refresh_token`. Returns:
  ```json
  {
    "success": true,
    "message": "Authentication successful",
    "data": {
      "accessToken": "<jwt>",
      "expiresIn": 900,
      "isNewUser": false,
      "user": { "id": "...", "email": "...", "displayName": "...", "avatarUrl": "...", "planCode": "free" }
    }
  }
  ```
- **Errors:** `400 VALIDATION_ERROR`, `401 GOOGLE_AUTH_FAILED` (invalid/expired code or unverified email), `403 ACCOUNT_SUSPENDED`, `429 RATE_LIMIT_EXCEEDED`, `502 OAUTH_PROVIDER_ERROR`.

#### 2. `POST /api/v1/auth/refresh`
- **Purpose:** Exchanges a valid `HttpOnly` refresh cookie for a new Access Token and rotated Refresh Token.
- **Auth:** `RefreshCookie` + CORS Origin validation.
- **Request Body:** Empty (`cookie` automatically sent with `withCredentials: true`).
- **Validation:** Cookie present, valid JWT signature (`JWT_REFRESH_SECRET`), token hash exists in `refresh_tokens`, not expired, not revoked. If `revokedAt !== null` (token reuse detected), revokes entire `familyId` immediately.
- **Success Response (`200 OK`):** Sets rotated `pixlume_refresh_token` cookie. Returns `{ "success": true, "data": { "accessToken": "<new_jwt>", "expiresIn": 900 } }`.
- **Errors:** `401 REFRESH_TOKEN_MISSING`, `401 REFRESH_TOKEN_INVALID`, `401 REFRESH_TOKEN_REUSED` (clears cookie), `403 ACCOUNT_SUSPENDED`.

#### 3. `POST /api/v1/auth/logout`
- **Purpose:** Logs out the current session by revoking its DB refresh token and clearing the refresh cookie.
- **Auth:** `RefreshCookie` (optional if expired; always clears cookie gracefully) / `Public` with cookie.
- **Request Body:** `{ "allDevices": false }` (optional; `allDevices: true` requires `Auth` Bearer token and revokes all user sessions).
- **Success Response (`200 OK`):** Clears `pixlume_refresh_token` cookie. Returns `{ "success": true, "message": "Logged out successfully" }`.
- **Errors:** `401 UNAUTHORIZED` (only if `allDevices: true` without valid Access Token).

#### 4. `GET /api/v1/auth/me`
- **Purpose:** Returns the authenticated user's session identity, active subscription summary, and credit balance.
- **Auth:** `Auth`
- **Success Response (`200 OK`):** `{ "success": true, "data": { "user": { ... }, "subscription": { ... }, "credits": { ... } } }`
- **Errors:** `401 UNAUTHORIZED`, `403 ACCOUNT_SUSPENDED`.

---

### 14.3 User Management & Dashboard Module

#### 1. `GET /api/v1/users/profile`
- **Purpose:** Retrieves full editable user profile and preferences.
- **Auth:** `Auth`
- **Success Response (`200 OK`):** User document projection (excluding internal/sensitive fields).
- **Errors:** `401 UNAUTHORIZED`, `404 USER_NOT_FOUND`.

#### 2. `PATCH /api/v1/users/profile`
- **Purpose:** Updates user display name and UI preferences (`theme`, `editorBackdrop`).
- **Auth:** `Auth`
- **Request Body:** `{ "displayName": "Alex Rivera", "preferences": { "theme": "dark", "editorBackdrop": "checkerboard" } }`
- **Validation:** `displayName` 1–80 chars sanitized string; `theme` in `['light','dark','system']`; `editorBackdrop` in `['checkerboard','light','dark']`. Rejects attempts to mutate `email`, `googleId`, `role`, or `planCode`.
- **Success Response (`200 OK`):** Updated user profile object.
- **Errors:** `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`.

#### 3. `GET /api/v1/dashboard/summary`
- **Purpose:** Aggregated single-call payload powering `/dashboard`.
- **Auth:** `Auth`
- **Success Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "user": { "displayName": "...", "avatarUrl": "..." },
      "credits": { "availableCredits": 12, "monthlyAllowance": 15, "usedCreditsThisPeriod": 3, "periodEnd": "..." },
      "subscription": { "planCode": "free", "status": "active", "currentPeriodEnd": null },
      "stats": { "totalUploadsCount": 14, "totalEditsCount": 22, "totalBgRemovalsCount": 3 },
      "recentImages": [ { "id": "...", "thumbnailUrl": "...", "processingType": "background_removal", "createdAt": "..." } ]
    }
  }
  ```
- **Errors:** `401 UNAUTHORIZED`.

---

### 14.4 Image Upload & Management Module

#### 1. `POST /api/v1/images/upload-signature`
- **Purpose:** Generates a short-lived signed Cloudinary upload credential scoped strictly to the authenticated user's folder.
- **Auth:** `Auth`
- **Request Body:** `{ "filename": "product.png", "mimeType": "image/png", "bytes": 2450120 }`
- **Validation:**
  - `mimeType` MUST be in `['image/jpeg', 'image/png', 'image/webp']`.
  - `bytes` MUST be integer `> 0` and `<= MAX_UPLOAD_SIZE_BYTES` (`20 * 1024 * 1024` default, configurable).
  - `filename` sanitized and non-empty (`<= 255` chars).
- **Success Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "uploadUrl": "<cloudinary_signed_upload_url>",
      "cloudName": "<cloudName>",
      "apiKey": "<cloudinaryApiKey>",
      "timestamp": 1797050000,
      "signature": "<hmac_sha1_signature>",
      "folder": "pixlume/users/<userId>/originals",
      "publicId": "<generated_uuid>",
      "allowedFormats": ["jpg", "jpeg", "png", "webp"],
      "maxFileSizeBytes": 20971520
    }
  }
  ```
- **Errors:** `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `413 FILE_TOO_LARGE`, `415 UNSUPPORTED_MEDIA_TYPE`, `429 RATE_LIMIT_EXCEEDED`.

#### 2. `POST /api/v1/images`
- **Purpose:** Verifies a completed Cloudinary upload against Cloudinary's API and persists the original `Image` record in MongoDB.
- **Auth:** `Auth`
- **Request Body:** `{ "cloudinaryPublicId": "pixlume/users/<userId>/originals/<uuid>", "originalFilename": "product.png" }`
- **Validation:**
  - `cloudinaryPublicId` MUST match prefix `pixlume/users/<req.user.id>/originals/` (prevents registering another user's Cloudinary asset).
  - Backend queries Cloudinary Admin/Resource API (`cloudinary.api.resource(publicId)`) and confirms: resource exists, `format` in `['jpg','jpeg','png','webp']`, `bytes <= MAX_UPLOAD_SIZE_BYTES`, `width > 0`, `height > 0`.
  - Prevents duplicate registration of the same `cloudinaryPublicId`.
- **Success Response (`201 Created`):** `{ "success": true, "data": { "image": { ... } } }`
- **Errors:** `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `403 INVALID_ASSET_OWNERSHIP`, `404 CLOUDINARY_ASSET_NOT_FOUND`, `409 DUPLICATE_ASSET`, `413 FILE_TOO_LARGE`, `415 UNSUPPORTED_MEDIA_TYPE`, `502 CLOUDINARY_ERROR`.

#### 3. `GET /api/v1/images` *(Image History)*
- **Purpose:** Retrieves paginated, filterable image history belonging strictly to the authenticated user.
- **Auth:** `Auth`
- **Query Params:** `?page=1&limit=12&processingType=all|upload|background_removal|resize|compress|filter|format_convert&assetRole=all|original|processed&search=<str>&sort=newest|oldest|largest`
- **Validation:** `page >= 1`, `1 <= limit <= 50`, enum checks on filters.
- **Success Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": { "images": [ ... ] },
    "meta": { "page": 1, "limit": 12, "totalItems": 34, "totalPages": 3 }
  }
  ```
- **Errors:** `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`.

#### 4. `GET /api/v1/images/:imageId`
- **Purpose:** Retrieves single image detail plus optional derived lineage (`parentImageId` / child edits) for opening in an editor.
- **Auth:** `Auth`
- **Validation:** Valid MongoDB `ObjectId`; `ownerId === req.user.id`; `status === 'ready'`.
- **Success Response (`200 OK`):** `{ "success": true, "data": { "image": { ... } } }`
- **Errors:** `400 INVALID_ID`, `401 UNAUTHORIZED`, `404 IMAGE_NOT_FOUND`. *(Note: return 404 or 403 consistently when non-owner requests an ID to prevent resource enumeration).*

#### 5. `GET /api/v1/images/:imageId/download`
- **Purpose:** Generates a safe attachment-disposition download URL (or streams headers) for a user-owned image.
- **Auth:** `Auth`
- **Validation:** Ownership check (`ownerId === req.user.id`), valid `ObjectId`.
- **Success Response (`200 OK`):** `{ "success": true, "data": { "downloadUrl": "<cloudinary_attachment_url>", "filename": "pixlume-bg-removed-product.png", "format": "png", "bytes": 412030 } }`
- **Errors:** `400 INVALID_ID`, `401 UNAUTHORIZED`, `404 IMAGE_NOT_FOUND`.

#### 6. `DELETE /api/v1/images/:imageId`
- **Purpose:** Soft-deletes a user-owned image in MongoDB (`status: 'deleted'`, `deletedAt`) and removes the underlying asset from Cloudinary.
- **Auth:** `Auth`
- **Validation:** Ownership check (`ownerId === req.user.id`), valid `ObjectId`, `status === 'ready'`. Backend invokes Cloudinary deletion (`destroy` by `cloudinaryPublicId`) first; if Cloudinary returns `'ok'` or `'not found'`, marks MongoDB record `'deleted'`.
- **Success Response (`200 OK`):** `{ "success": true, "message": "Image deleted successfully", "data": { "deletedId": "..." } }`
- **Errors:** `400 INVALID_ID`, `401 UNAUTHORIZED`, `404 IMAGE_NOT_FOUND`, `502 CLOUDINARY_DELETE_FAILED`.

---

### 14.5 Background Removal Module

#### 1. `POST /api/v1/ai/remove-background`
- **Purpose:** Atomically deducts credit, invokes ClearBackdrop API server-side on a user-owned source image, uploads the resulting transparent PNG to Cloudinary, and persists the processed `Image` document.
- **Auth:** `Auth`
- **Request Body:** `{ "imageId": "<sourceImageObjectId>" }`
- **Validation:**
  - `imageId` valid `ObjectId`; image exists, `status === 'ready'`, `ownerId === req.user.id`.
  - User `availableCredits >= CREDIT_COST_BG_REMOVAL`.
- **Success Response (`201 Created`):**
  ```json
  {
    "success": true,
    "message": "Background removed successfully",
    "data": {
      "originalImage": { "id": "...", "secureUrl": "...", "width": 1200, "height": 900, "bytes": 540120 },
      "processedImage": { "id": "...", "secureUrl": "...", "thumbnailUrl": "...", "format": "png", "hasTransparency": true, "bytes": 389200 },
      "credits": { "deducted": 1, "remaining": 11 }
    }
  }
  ```
- **Errors:**
  - `400 INVALID_ID`
  - `401 UNAUTHORIZED`
  - `402 INSUFFICIENT_CREDITS` (no credits deducted)
  - `404 IMAGE_NOT_FOUND`
  - `429 RATE_LIMIT_EXCEEDED`
  - `502 AI_PROVIDER_ERROR` (credit automatically refunded!)
  - `504 AI_PROVIDER_TIMEOUT` (credit automatically refunded!)

---

### 14.6 Image Transformations Module

All transformation endpoints share two operational behaviors:
1. Validate user ownership of `imageId` and strict numeric/enum ranges for all transformation parameters.
2. When `"action": "preview"`, generate a validated, non-persisted Cloudinary transformation preview URL (plus exact measured `previewBytes` when `includeSizeStats: true` for compression/conversion). When `"action": "save"`, materialize the transformed output into `pixlume/users/<userId>/processed`, save the `Image` document, increment usage stats (and deduct configured transform credit if `> 0`), and return the persisted record.

#### 1. `POST /api/v1/transforms/resize`
- **Purpose:** Applies custom or preset resizing (`instagram_square`, `instagram_portrait`, `instagram_story`, `youtube_thumbnail`, `custom`) via Cloudinary.
- **Auth:** `Auth`
- **Request Body:**
  ```json
  {
    "imageId": "<objectId>",
    "action": "preview",
    "preset": "youtube_thumbnail",
    "width": 1280,
    "height": 720,
    "maintainAspectRatio": true,
    "cropMode": "fill"
  }
  ```
- **Validation:** `width` & `height` integers `16 <= val <= 8000`; `preset` in `['instagram_square','instagram_portrait','instagram_story','youtube_thumbnail','custom']`; `cropMode` in `['fit','fill','scale','pad']` (`scale` permitted only when `maintainAspectRatio === false`).
- **Success Response (`200 OK` preview / `201 Created` save):** `{ "success": true, "data": { "previewUrl": "...", "width": 1280, "height": 720, "processedImage": null | { ... } } }`
- **Errors:** `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `402 INSUFFICIENT_CREDITS` (if configured > 0), `404 IMAGE_NOT_FOUND`, `502 CLOUDINARY_ERROR`.

#### 2. `POST /api/v1/transforms/compress`
- **Purpose:** Applies Cloudinary compression (`high_quality`, `balanced`, `max_compression`, or `custom` quality `1–100`) and reports original vs. compressed size metrics.
- **Auth:** `Auth`
- **Request Body:** `{ "imageId": "<objectId>", "action": "preview", "preset": "balanced", "quality": 65 }`
- **Validation:** `preset` in `['high_quality','balanced','max_compression','custom']`; `quality` integer `1 <= q <= 100`.
- **Success Response (`200 OK` preview / `201 Created` save):**
  ```json
  {
    "success": true,
    "data": {
      "previewUrl": "...",
      "originalBytes": 2450120,
      "compressedBytes": 612530,
      "reductionPercent": 75.0,
      "sizeIncreased": false,
      "processedImage": null | { ... }
    }
  }
  ```
- **Errors:** `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `404 IMAGE_NOT_FOUND`, `502 CLOUDINARY_ERROR`.

#### 3. `POST /api/v1/transforms/filters`
- **Purpose:** Applies one or more Cloudinary visual filters (`grayscale`, `sepia`, `brightness`, `contrast`, `saturation`, `blur`, `sharpen`, `vignette`).
- **Auth:** `Auth`
- **Request Body:**
  ```json
  {
    "imageId": "<objectId>",
    "action": "preview",
    "filters": {
      "grayscale": false,
      "sepia": 30,
      "brightness": 10,
      "contrast": 15,
      "saturation": 20,
      "blur": 0,
      "sharpen": 50,
      "vignette": 25
    }
  }
  ```
- **Validation:** Strict numeric bounds per filter (`sepia` 0–100, `brightness` -99 to 100, `contrast` -100 to 100, `saturation` -100 to 100, `blur` 0–2000, `sharpen` 0–2000, `vignette` 0–100, `grayscale` boolean). At least one filter active when saving.
- **Success Response (`200 OK` / `201 Created`):** `{ "success": true, "data": { "previewUrl": "...", "appliedFilters": { ... }, "processedImage": null | { ... } } }`
- **Errors:** `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `404 IMAGE_NOT_FOUND`, `502 CLOUDINARY_ERROR`.

#### 4. `POST /api/v1/transforms/convert`
- **Purpose:** Converts an image to `jpg`, `png`, or `webp` using Cloudinary transformations.
- **Auth:** `Auth`
- **Request Body:** `{ "imageId": "<objectId>", "action": "preview", "targetFormat": "webp", "backgroundColor": "#FFFFFF" }`
- **Validation:** `targetFormat` in `['jpg','jpeg','png','webp']`; optional `backgroundColor` valid hex `#RRGGBB` used only if flattening transparency into `jpg`.
- **Success Response (`200 OK` / `201 Created`):** `{ "success": true, "data": { "previewUrl": "...", "targetFormat": "webp", "originalBytes": 1200400, "convertedBytes": 340200, "transparencyLost": false, "processedImage": null | { ... } } }`
- **Errors:** `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `404 IMAGE_NOT_FOUND`, `502 CLOUDINARY_ERROR`.

---

### 14.7 Subscriptions, Payments & Credits Module

#### 1. `GET /api/v1/subscriptions/plans`
- **Purpose:** Returns configurable public plan definitions (`Free`, `Pro`), credit allowances, feature flags, and active pricing.
- **Auth:** `Public`
- **Success Response (`200 OK`):** `{ "success": true, "data": { "plans": [ { "code": "free", ... }, { "code": "pro", "pricePaise": ..., "currency": "INR", "monthlyCredits": ... } ] } }`

#### 2. `GET /api/v1/subscriptions/current`
- **Purpose:** Returns the authenticated user's active subscription details.
- **Auth:** `Auth`
- **Success Response (`200 OK`):** `{ "success": true, "data": { "subscription": { "planCode": "...", "status": "...", "currentPeriodStart": "...", "currentPeriodEnd": "...", "cancelAtPeriodEnd": false } } }`

#### 3. `POST /api/v1/subscriptions/cancel`
- **Purpose:** Sets `cancelAtPeriodEnd: true` on an active Pro subscription so user keeps Pro benefits until period end without further renewal.
- **Auth:** `Auth`
- **Success Response (`200 OK`):** Updated subscription record.
- **Errors:** `400 ALREADY_FREE_OR_CANCELLED`, `401 UNAUTHORIZED`.

#### 4. `POST /api/v1/payments/orders`
- **Purpose:** Creates a Razorpay Checkout order server-side using authoritative backend plan pricing (never client-supplied price).
- **Auth:** `Auth`
- **Request Body:** `{ "planCode": "pro" }`
- **Validation:** `planCode === 'pro'`; blocks duplicate checkout if user already has an active unexpired Pro subscription (unless configurable renewal window applies).
- **Success Response (`201 Created`):**
  ```json
  {
    "success": true,
    "data": {
      "paymentId": "<internalPaymentObjectId>",
      "orderId": "order_RzpTest12345",
      "amountPaise": "<CONFIGURABLE_PRO_PRICE_PAISE>",
      "currency": "INR",
      "razorpayKeyId": "<public_test_key_id>",
      "prefill": { "name": "...", "email": "..." }
    }
  }
  ```
- **Errors:** `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `409 ALREADY_SUBSCRIBED`, `429 RATE_LIMIT_EXCEEDED`, `502 RAZORPAY_ORDER_FAILED`.

#### 5. `POST /api/v1/payments/verify`
- **Purpose:** Cryptographically verifies Razorpay Checkout payment signature and idempotently activates Pro subscription + grants Pro credits.
- **Auth:** `Auth`
- **Request Body:** `{ "razorpayOrderId": "...", "razorpayPaymentId": "...", "razorpaySignature": "..." }`
- **Validation:** Order belongs to `req.user.id`; HMAC-SHA256 signature matches `RAZORPAY_KEY_SECRET`.
- **Success Response (`200 OK`):** `{ "success": true, "message": "Payment verified and Pro plan activated", "data": { "payment": { ... }, "subscription": { ... }, "credits": { ... } } }`
- **Errors:** `400 INVALID_PAYMENT_SIGNATURE`, `401 UNAUTHORIZED`, `404 PAYMENT_ORDER_NOT_FOUND`.

#### 6. `POST /api/v1/payments/webhook`
- **Purpose:** Receives asynchronous Razorpay webhooks (`payment.captured`, `order.paid`, `payment.failed`) to ensure eventual consistency even if client verification failed/disconnected.
- **Auth:** `WebhookSig` (raw unparsed JSON body verified via `X-Razorpay-Signature` and `RAZORPAY_WEBHOOK_SECRET`).
- **Validation:** Timing-safe HMAC verification + `webhook_events` `eventId` deduplication.
- **Success Response (`200 OK`):** `{ "received": true }` (Always acknowledge verified idempotent/handled events with `200` to stop Razorpay retries).
- **Errors:** `400 INVALID_WEBHOOK_SIGNATURE`, `500 WEBHOOK_PROCESSING_FAILED` (triggers Razorpay retry).

#### 7. `GET /api/v1/payments/history`
- **Purpose:** Lists paginated payment history for the authenticated user (`userId === req.user.id`).
- **Auth:** `Auth`
- **Query Params:** `?page=1&limit=10`
- **Validation:** `page >= 1`, `1 <= limit <= 50`.
- **Success Response (`200 OK`):** `{ "success": true, "data": { "payments": [ { "id": "...", "planCode": "pro", "amountPaise": ..., "currency": "INR", "status": "captured", "razorpayOrderId": "...", "razorpayPaymentId": "...", "receiptNumber": "...", "createdAt": "..." } ] }, "meta": { "page": 1, "limit": 10, "totalItems": 1, "totalPages": 1 } }`
- **Errors:** `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`.

#### 8. `GET /api/v1/credits/balance`
- **Purpose:** Returns the authenticated user's current `UsageCredit` wallet summary and evaluates on-demand period rollover/expiration if `periodEnd` has elapsed.
- **Auth:** `Auth`
- **Success Response (`200 OK`):** `{ "success": true, "data": { "planCode": "free", "availableCredits": 12, "monthlyAllowance": 15, "usedCreditsThisPeriod": 3, "lifetimeCreditsUsed": 18, "periodStart": "...", "periodEnd": "..." } }`
- **Errors:** `401 UNAUTHORIZED`, `404 CREDIT_WALLET_NOT_FOUND`.

#### 9. `GET /api/v1/credits/transactions`
- **Purpose:** Lists paginated immutable `credit_transactions` audit entries scoped to the authenticated user.
- **Auth:** `Auth`
- **Query Params:** `?page=1&limit=20&type=all|signup_grant|monthly_reset|plan_upgrade|debit|refund_on_failure`
- **Validation:** `page >= 1`, `1 <= limit <= 50`, valid `type` enum.
- **Success Response (`200 OK`):** `{ "success": true, "data": { "transactions": [ { "id": "...", "type": "debit", "operation": "background_removal", "amount": -1, "balanceAfter": 11, "description": "...", "imageId": "...", "createdAt": "..." } ] }, "meta": { "page": 1, "limit": 20, "totalItems": 5, "totalPages": 1 } }`
- **Errors:** `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`.

---

## 15. System Architecture

### 15.1 High-Level Component Responsibilities

- **React SPA (Vercel):**
  - Renders public marketing views and authenticated editor workspaces.
  - Manages in-memory Access Token, Axios interceptor retry logic, local image preview (`ObjectURL`), upload progress UI, interactive editor controls (split slider, presets, filter sliders), and Razorpay Checkout modal invocation.
  - Holds zero private API secrets.
- **Express REST API (Render):**
  - Enforces CORS, Helmet security headers, rate limits, request schema validation, and JWT authentication.
  - Exchanges Google OAuth codes, rotates refresh tokens, and enforces user ownership on all resources.
  - Generates short-lived Cloudinary signed upload signatures and verifies completed uploads.
  - Acts as the sole server-side proxy to **ClearBackdrop API** with atomic credit debit/refund guarantees.
  - Constructs, bounds-checks, and materializes **Cloudinary Transformations**.
  - Orchestrates **Razorpay** order creation, HMAC verification, and raw-body webhook ingestion.
- **MongoDB Atlas (Mongoose):**
  - System of record for Users, Refresh Tokens, Images, Subscriptions, Payments, Usage Credits, Credit Transactions, and Webhook Events.
- **Cloudinary:**
  - Object storage for original and processed assets, automatic thumbnail generation, transformation engine (resize, compress, filters, convert), and global CDN delivery.
- **ClearBackdrop API:**
  - External AI service invoked exclusively from Express backend for background segmentation.
- **Razorpay:**
  - External payment gateway handling Checkout UI and webhook notifications.

### 15.2 Communication, Data & Transformation Mechanics

- **React-to-Express Communication:**
  - All API requests pass through a centralized Axios client (`withCredentials: true`, configured `VITE_API_BASE_URL`, request timeout handling).
  - A request interceptor injects the in-memory `Authorization: Bearer <accessToken>` header on authenticated calls.
  - A response interceptor catches `401` (`TOKEN_EXPIRED`) responses, queues concurrent requests behind a single-flight `POST /api/v1/auth/refresh` call to avoid parallel refresh race conditions, updates the in-memory Access Token, and retries pending requests once before falling back to logout on refresh failure.
- **MongoDB Data Flow (Mongoose):**
  - Express controllers validate payloads via Zod/Joi before invoking service layers, which interact with MongoDB Atlas exclusively through Mongoose models with strict schema validation and compound indexes.
  - Credit deductions (`availableCredits >= cost`) and payment fulfillments (`creditsGranted === 0`) execute as atomic conditional MongoDB updates (`findOneAndUpdate`) paired with immutable `CreditTransaction` audit entries.
  - Subscription expiration/period resets are evaluated safely on-demand during authenticated balance/subscription checks without requiring external background worker infrastructure in MVP.
- **Cloudinary Transformation Flow:**
  - Interactive previews (`action: "preview"`) validate ownership and parameter ranges server-side and return bounded Cloudinary transformation URLs (`w_1200,c_limit`) so slider adjustments never pollute storage or DB history; for compression and format conversion previews, the backend inspects the transformed asset's byte length (`Content-Length`) to calculate accurate size savings.
  - Committing an edit (`action: "save"`) materializes the transformed asset into `pixlume/users/<userId>/processed` via Cloudinary, captures verified `bytes`, `width`, `height`, and `format`, and writes a linked `Image` document (`parentImageId` -> source image).

### 15.3 System Architecture Diagram

```mermaid
flowchart LR
    User["End User Browser"] -->|"HTTPS SPA"| FE["React SPA + Tailwind (Vercel)"]
    FE -->|"REST JSON + Bearer JWT + HttpOnly Cookie"| BE["Node.js / Express API (Render)"]
    FE -->|"Direct Signed Multipart Upload (<= 20 MB)"| CLD["Cloudinary (Storage, CDN & Transforms)"]
    FE -->|"Razorpay Checkout Modal (Test Mode)"| RZP["Razorpay Gateway"]

    BE -->|"Mongoose ODM / TLS"| DB[("MongoDB Atlas")]
    BE -->|"Code Exchange & Token Verify"| GOOG["Google OAuth 2.0"]
    BE -->|"Upload Signatures, Asset Verify, Transforms, Delete"| CLD
    BE -->|"Server-Side AI Proxy (API Key Protected)"| CB["ClearBackdrop API"]
    BE -->|"Order API & Signature Verify"| RZP
    RZP -->|"Signed Async Webhooks (payment.captured)"| BE
```

### 15.4 Core Sequence Flows

#### A. Google OAuth Login & Silent Token Refresh

```mermaid
sequenceDiagram
    participant U as User Browser
    participant FE as React SPA (Vercel)
    participant BE as Express API (Render)
    participant G as Google OAuth
    participant DB as MongoDB Atlas

    U->>FE: Click Continue with Google
    FE->>G: OAuth Authorization Request
    G-->>FE: Authorization Code
    FE->>BE: POST /api/v1/auth/google { code }
    BE->>G: Exchange code with CLIENT_SECRET & verify ID token
    G-->>BE: Verified Profile (googleId, email, name, avatar)
    BE->>DB: Upsert User + Init Free Subscription & Credits (if new)
    BE->>DB: Store hashed RefreshToken (familyId)
    BE-->>FE: 200 { accessToken, user } + Set-Cookie (HttpOnly Refresh JWT)
    Note over FE,BE: Later when Access Token expires (401)
    FE->>BE: POST /api/v1/auth/refresh (HttpOnly Cookie)
    BE->>DB: Verify hash, mark old rotated, insert new RefreshToken
    BE-->>FE: 200 { accessToken } + Rotated Set-Cookie
```

#### B. Signed Cloudinary Upload & AI Background Removal

```mermaid
sequenceDiagram
    participant FE as React SPA
    participant BE as Express API
    participant CLD as Cloudinary
    participant CB as ClearBackdrop API
    participant DB as MongoDB Atlas

    FE->>BE: POST /api/v1/images/upload-signature
    BE-->>FE: { signature, timestamp, folder, publicId, apiKey }
    FE->>CLD: Direct Upload (file + signature) with progress bar
    CLD-->>FE: { public_id, secure_url, bytes, width, height, format }
    FE->>BE: POST /api/v1/images { cloudinaryPublicId, originalFilename }
    BE->>CLD: Verify asset exists, size <= 20 MB, valid format
    BE->>DB: Save Image (assetRole: original)
    BE-->>FE: 201 { image }

    FE->>BE: POST /api/v1/ai/remove-background { imageId }
    BE->>DB: Atomic $inc (-1 credit) where availableCredits >= 1
    BE->>CB: Server-side BG removal call [REQUIRES VERIFICATION]
    alt ClearBackdrop Succeeds
        CB-->>BE: Transparent PNG result
        BE->>CLD: Upload processed PNG to pixlume/users/<uid>/processed
        BE->>DB: Save processed Image + CreditTransaction
        BE-->>FE: 201 { originalImage, processedImage, remainingCredits }
    else ClearBackdrop Fails / Times Out
        CB-->>BE: Error / Timeout
        BE->>DB: Atomic $inc (+1 credit refund) + CreditTransaction (refund_on_failure)
        BE-->>FE: 502 { error: AI_PROVIDER_ERROR }
    end
```

#### C. Razorpay Checkout & Webhook Idempotency

```mermaid
sequenceDiagram
    participant FE as React SPA
    participant RZP as Razorpay Checkout
    participant BE as Express API
    participant DB as MongoDB Atlas

    FE->>BE: POST /api/v1/payments/orders { planCode: "pro" }
    BE->>RZP: Create Order (server-authoritative amountPaise)
    RZP-->>BE: { orderId }
    BE->>DB: Insert Payment (status: created)
    BE-->>FE: { orderId, amountPaise, currency, razorpayKeyId }
    FE->>RZP: Open Checkout Modal -> User Completes Test Payment
    RZP-->>FE: { razorpay_order_id, razorpay_payment_id, razorpay_signature }

    par Client Callback Verification
        FE->>BE: POST /api/v1/payments/verify
        BE->>BE: Verify HMAC-SHA256 with RAZORPAY_KEY_SECRET
        BE->>DB: Idempotent Fulfill (set captured, activate Pro, grant credits if creditsGranted == 0)
        BE-->>FE: 200 { subscription, credits }
    and Async Razorpay Webhook
        RZP->>BE: POST /api/v1/payments/webhook (raw body + X-Razorpay-Signature)
        BE->>BE: Verify HMAC-SHA256 with RAZORPAY_WEBHOOK_SECRET
        BE->>DB: Deduplicate eventId in webhook_events
        BE->>DB: Idempotent Fulfill (no-op if already fulfilled by /verify)
        BE-->>RZP: 200 { received: true }
    end
```

---

## 16. Authentication and Authorization

### 16.1 Identity & Token Lifecycle

1. **Google OAuth Only (MVP):** Passwordless authentication reduces credential stuffing and password-reset attack surface.
2. **Access Token (Stateless JWT):**
   - Signed with `JWT_ACCESS_SECRET` (`HS256`).
   - Claims: `sub` (`userId`), `role`, `plan`, `iss: "pixlume-api"`, `aud: "pixlume-web"`, `exp` (`15m` configurable).
   - Stored exclusively in React memory (Auth Context) — NEVER in `localStorage` or `sessionStorage` to protect against XSS persistence.
3. **Refresh Token (Stateful Rotating Cookie):**
   - Signed with distinct `JWT_REFRESH_SECRET` (`HS256`), containing `sub`, `jti` (unique token ID), `familyId`, `exp` (`7d` configurable).
   - Delivered in `HttpOnly; Secure; SameSite` cookie (`pixlume_refresh_token`), scoped to `/api/v1/auth`.
   - **Rotation & Reuse Detection:** Every `/auth/refresh` call verifies the hashed token in `refresh_tokens`, marks it `revokedReason: 'rotated'`, and issues a fresh cookie. If a previously rotated token is presented again (indicating theft/replay), the backend revokes the entire `familyId` immediately and returns `401 REFRESH_TOKEN_REUSED`.

### 16.2 Cross-Domain Cookie Considerations (Vercel + Render)

Because Vercel (`*.vercel.app`) and Render (`*.onrender.com`) live on different top-level domains by default:
- **Standard Cross-Site Setup:** Requires `SameSite=None; Secure=true; HttpOnly=true`, Express `app.set('trust proxy', 1)`, and CORS `credentials: true` with exact `FRONTEND_URL`.
- **Production Custom-Domain Recommendation `[ASSUMPTION]`:** Modern browsers (Safari ITP, strict Chrome/Firefox privacy modes) may block third-party `SameSite=None` cookies across unrelated domains. In production, deploying under aligned subdomains (e.g., `app.pixlume.com` on Vercel and `api.pixlume.com` on Render) OR proxying `/api/*` via Vercel Rewrites enables first-party `SameSite=Lax` cookies, eliminating cross-domain cookie rejection.

### 16.3 Authorization & Resource Ownership Matrix

| Resource / Action | Public | Authenticated Owner | Authenticated Non-Owner |
| :--- | :---: | :---: | :---: |
| Public Pages & `/subscriptions/plans` | Allow | Allow | Allow |
| Profile & Dashboard (`GET/PATCH`) | Deny (`401`) | Allow | N/A (scoped to `req.user.id`) |
| Upload Signature & Image Registration | Deny (`401`) | Allow | Denied (`403` folder mismatch) |
| View / Download / Delete Image | Deny (`401`) | Allow | Deny (`404` / `403` ownership check) |
| AI BG Removal & Image Transforms | Deny (`401`) | Allow (if credits suffice) | Deny (`404` / `403` ownership check) |
| Razorpay Orders, Verify, Billing History | Deny (`401`) | Allow | Deny (`404` / `403` order ownership) |
| Razorpay Webhook Endpoint | N/A | N/A | Allowed **only** with valid `X-Razorpay-Signature` |

---

## 17. Third-Party Integrations

### 17.1 Google OAuth 2.0

- **Purpose:** User authentication and verified email identity.
- **Integration Boundary:** Official `google-auth-library` on backend verifies authorization code / ID token, `aud === GOOGLE_CLIENT_ID`, `iss` in Google issuers, and `email_verified === true`.
- **Data Stored:** `googleId` (`sub`), `email`, `displayName`, `avatarUrl`. No Gmail, Drive, or Contacts scopes are requested (strictly minimal `openid email profile` scopes).

### 17.2 Cloudinary

- **Purpose:** Durable media storage, CDN delivery, signed direct uploads, and non-AI image manipulation.
- **Folder Namespace:**
  - Originals: `pixlume/users/<userId>/originals/<uuid>`
  - Processed outputs: `pixlume/users/<userId>/processed/<uuid>`
- **Transformations Mapping:**
  - **Resizer:** `w_<w>,h_<h>,c_<fit|fill|scale|pad>` (+ `g_auto` / `g_center` for smart fills)
  - **Compressor:** `q_<val>` (or `q_auto:good|eco|low` mapped to configurable presets)
  - **Filters:** `e_grayscale`, `e_sepia:<n>`, `e_brightness:<n>`, `e_contrast:<n>`, `e_saturation:<n>`, `e_blur:<n>`, `e_sharpen:<n>`, `e_vignette:<n>`
  - **Format Converter:** `f_<jpg|png|webp>` (+ `b_rgb:<hex>` when flattening transparent source to JPG)
  - **Thumbnails:** `w_400,c_limit,q_auto,f_auto`
- **Security:** `CLOUDINARY_API_SECRET` remains strictly server-side. Assets are verified server-side after upload and deleted server-side by `public_id`.

### 17.3 ClearBackdrop API `[REQUIRES VERIFICATION]`

- **Purpose:** AI-powered foreground segmentation and transparent background extraction.
- **Confirmed Architectural Approach:**
  - Invoked strictly from the Pixlume Express backend (`CLEARBACKDROP_API_KEY` never exposed to frontend).
  - Protected by pre-call atomic credit reservation and post-failure automatic credit rollback.
  - Output image is stored in Cloudinary so Pixlume retains independent, durable history and transparent previewing.
- **Items Explicitly Unconfirmed — `[REQUIRES VERIFICATION AGAINST OFFICIAL CLEARBACKDROP API DOCS]`:**
  1. Exact base URL, endpoint path(s), and HTTP method(s).
  2. Authentication mechanism (e.g., Bearer token vs. `X-API-Key` header vs. query parameter).
  3. Accepted input payload format (multipart binary image buffer vs. remote image URL vs. base64) and supported input MIME types.
  4. Synchronous vs. asynchronous job polling/webhook behavior and typical processing latency.
  5. Response payload structure (raw PNG binary stream vs. JSON containing base64 or temporary download URL) and output resolution caps.
  6. Maximum allowed input file size (verify whether ClearBackdrop supports `20 MB` inputs or imposes a lower threshold, requiring Pixlume pre-validation/downscaling warning).
  7. Rate limits (requests per minute/second), concurrency limits, and per-call pricing structure.

### 17.4 Razorpay (Test Mode Initially)

- **Purpose:** Pro plan checkout, order management, payment verification, and webhook reconciliation.
- **Integration Mode:** Initialized in **Test Mode** (`rzp_test_*` keys) during development/MVP verification; ready for Live Mode swap via environment variables once merchant KYC and webhooks are verified.
- **Currency & Units:** Amounts stored and transmitted as integers in minor currency subunits (e.g., paise for `INR`).
- **Verification Requirements:**
  - Client checkout callback verified with `HMAC-SHA256(orderId + "|" + paymentId, RAZORPAY_KEY_SECRET)`.
  - Webhook route mounted with `express.raw({ type: 'application/json' })` BEFORE `express.json()` so raw payload byte integrity is preserved for `HMAC-SHA256(rawBody, RAZORPAY_WEBHOOK_SECRET)`.
  - `[REQUIRES VERIFICATION]`: Confirm exact Razorpay Dashboard webhook event subscriptions (`payment.captured`, `order.paid`, `payment.failed`) and Test Mode retry intervals before Phase 8 QA.

---

## 18. Security Requirements

1. **Google OAuth Token Verification:** Backend MUST validate OAuth tokens cryptographically via Google public keys/token endpoint, enforce exact `aud` matching `GOOGLE_CLIENT_ID`, and reject accounts where `email_verified` is false.
2. **JWT Security:** Use separate, high-entropy 256-bit+ secrets (`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`). Explicitly specify `algorithms: ['HS256']` during `jwt.verify()` to prevent `alg: none` or key-confusion attacks.
3. **Refresh Token Hardening & Reuse Detection:** Store only SHA-256 hashes of refresh tokens in MongoDB. Rotate on every refresh; if a revoked token is replayed, immediately revoke all tokens in that `familyId`.
4. **HttpOnly & Secure Cookies:** Refresh token cookies MUST set `httpOnly: true`, `secure: true` (in production HTTPS), `sameSite` appropriately (`'none'` cross-site or `'lax'` same-site proxy), and `path: '/api/v1/auth'`.
5. **API Rate Limiting:** Enforce tiered `express-rate-limit` policies (configurable):
   - Global API limit (e.g., `100 req / 15 min` per IP)
   - Auth endpoints (`/auth/google`, `/auth/refresh`): stricter limit (e.g., `20 req / 15 min` per IP)
   - Upload signature & Transformations: user-scoped limits (e.g., `30 req / min`)
   - AI Background Removal: strict user-scoped limit (e.g., `10 req / min`) to protect ClearBackdrop quota
   - Webhook endpoint: exempt from user IP throttling or allowlisted cleanly while strictly enforcing HMAC validation
6. **CORS Configuration:** Restrict `Access-Control-Allow-Origin` strictly to configured `FRONTEND_URL` (supporting comma-separated allowlist for preview/prod if explicit), with `credentials: true` and explicit allowed methods/headers. Never use `*` alongside `credentials: true`.
7. **Request Validation:** Validate all `req.body`, `req.query`, and `req.params` with strict schemas (e.g., Zod), stripping unknown properties, validating `ObjectId` formats, and clamping transformation bounds (`width`, `height`, `quality`, filter values) to prevent Cloudinary abuse/DoS.
8. **File Type & File Size Validation:** Enforce `JPG`, `JPEG`, `PNG`, `WebP` and `<= 20 MB` (configurable) at three checkpoints: (1) React client pre-check, (2) `/upload-signature` policy + signed Cloudinary parameters, (3) `/images` post-upload Cloudinary verification.
9. **Cloudinary Signed Uploads:** Never embed `CLOUDINARY_API_SECRET` or unsigned upload presets that bypass folder/size/format restrictions in frontend code. Scope every signature to `pixlume/users/<userId>/originals`.
10. **Secure Environment Variables:** Validate required environment variables at server boot (fail fast if private secrets are missing). Never prefix any backend secret with `VITE_` or `REACT_APP_`.
11. **User Resource Ownership Checks:** Every single-resource query/mutation on `Image`, `Payment`, and `Subscription` MUST include `{ _id: resourceId, ownerId: req.user.id }` (or `userId: req.user.id`) inside the Mongoose query filter itself.
12. **Razorpay Signature & Webhook Verification:** Perform all HMAC-SHA256 digests using `crypto.timingSafeEqual()` to prevent timing attacks. Never trust payment success from client navigation or unverified query strings alone.
13. **Idempotent Payment Processing:** Use atomic conditional database transitions (`findOneAndUpdate` guarding `creditsGranted === 0` and `status !== 'captured'`) plus `webhook_events` unique `eventId` checks so concurrent `/verify` + webhook calls never double-credit users.
14. **Sanitized API Error Handling:** Centralized Express error handler MUST omit stack traces, MongoDB connection strings, Cloudinary internal paths, and third-party API keys in production responses.
15. **Security Headers & Input Sanitization:** Apply `helmet()`, limit JSON body sizes (e.g., `100kb` for standard JSON routes), and sanitize filenames before passing to `Content-Disposition` headers.

---

## 19. Environment Configuration

All values below represent configuration keys and safe placeholder formats. **Never commit `.env` files or real credentials to version control.**

### 19.1 Frontend Environment Variables (Vercel — Public Client Bundle)

> **CRITICAL:** Variables prefixed with `VITE_` (or `REACT_APP_`) are embedded into static JavaScript shipped to the browser. **ONLY public identifiers belong here.**

| Variable Name | Visibility | Req | Example Placeholder | Description |
| :--- | :--- | :--- | :--- | :--- |
| `VITE_API_BASE_URL` | **Public** | Yes | `https://api.pixlume.example.com/api/v1` | Backend Express REST API base URL |
| `VITE_GOOGLE_CLIENT_ID` | **Public** | Yes | `<google-oauth-client-id>.apps.googleusercontent.com` | Public Google OAuth Client ID used to initialize Google sign-in |
| `VITE_RAZORPAY_KEY_ID` | **Public** | Yes | `rzp_test_xxxxxxxxxxxxxx` | Public Razorpay Key ID (Test Mode initially) for Checkout SDK |
| `VITE_MAX_UPLOAD_SIZE_MB` | **Public** | Yes | `20` | Client-side pre-validation display cap matching backend `MAX_UPLOAD_SIZE_MB` |
| `VITE_APP_NAME` | **Public** | No | `Pixlume` | Display branding name |

### 19.2 Backend Environment Variables (Render — Strictly Private Server Scope)

| Variable Name | Visibility | Req | Example Placeholder | Description & Security Notes |
| :--- | :--- | :--- | :--- | :--- |
| `NODE_ENV` | Server Config | Yes | `production` | Controls cookie `Secure` flag, CORS strictness, and sanitized errors |
| `PORT` | Server Config | Yes | `5000` | Express listening port (injected automatically by Render) |
| `FRONTEND_URL` | Server Config | Yes | `https://pixlume.example.com` | Exact allowed CORS origin(s) and OAuth redirect base |
| `BACKEND_URL` | Server Config | Yes | `https://api.pixlume.example.com` | Public backend origin for OAuth/webhook reference |
| `MONGODB_URI` | **Private** | Yes | `mongodb+srv://<user>:<password>@<cluster>.mongodb.net/pixlume` | MongoDB Atlas connection string |
| `GOOGLE_CLIENT_ID` | Config | Yes | `<google-oauth-client-id>.apps.googleusercontent.com` | Must match `VITE_GOOGLE_CLIENT_ID` |
| `GOOGLE_CLIENT_SECRET` | **Private** | Yes | `<google-oauth-client-secret>` | Server-only secret for OAuth authorization code exchange |
| `GOOGLE_REDIRECT_URI` | Config | Yes | `https://pixlume.example.com` | Registered OAuth callback / postmessage origin |
| `JWT_ACCESS_SECRET` | **Private** | Yes | `<64-char-random-hex-secret>` | Signs short-lived Access JWTs |
| `JWT_REFRESH_SECRET` | **Private** | Yes | `<different-64-char-random-hex-secret>` | Signs rotating Refresh JWTs |
| `JWT_ACCESS_EXPIRES_IN` | Config | Yes | `15m` | Configurable Access Token TTL |
| `JWT_REFRESH_EXPIRES_IN` | Config | Yes | `7d` | Configurable Refresh Token TTL |
| `COOKIE_SAMESITE` | Config | No | `none` | `'none'` for cross-domain Vercel/Render; `'lax'` for same-domain proxy |
| `CLOUDINARY_CLOUD_NAME` | Public ID | Yes | `<your-cloudinary-cloud-name>` | Target Cloudinary cloud identifier |
| `CLOUDINARY_API_KEY` | Config / Shared | Yes | `<cloudinary-api-key>` | Sent in signed upload form params alongside short-lived signature |
| `CLOUDINARY_API_SECRET` | **Private** | Yes | `<cloudinary-api-secret>` | **Strictly private**; signs upload payloads & Admin API calls |
| `CLEARBACKDROP_API_KEY` | **Private** | Yes | `<clearbackdrop-api-key>` | **Strictly private** server-side AI API key |
| `CLEARBACKDROP_API_BASE_URL` | Config | Yes | `<verify-from-clearbackdrop-docs>` | `[REQUIRES VERIFICATION]` Official ClearBackdrop endpoint base |
| `CLEARBACKDROP_TIMEOUT_MS` | Config | No | `30000` | Server-side request timeout before abort & credit refund |
| `RAZORPAY_KEY_ID` | Config | Yes | `rzp_test_xxxxxxxxxxxxxx` | Matches `VITE_RAZORPAY_KEY_ID`; switches to `rzp_live_*` at launch |
| `RAZORPAY_KEY_SECRET` | **Private** | Yes | `<razorpay-key-secret>` | **Strictly private**; creates Orders and verifies payment HMAC |
| `RAZORPAY_WEBHOOK_SECRET` | **Private** | Yes | `<razorpay-webhook-secret>` | **Strictly private**; verifies `X-Razorpay-Signature` webhook payloads |
| `MAX_UPLOAD_SIZE_MB` | Config | Yes | `20` | Authoritative server upload limit (`[CONFIGURABLE]`) |
| `FREE_PLAN_MONTHLY_CREDITS` | Config | Yes | `<configurable_int>` | Initial & monthly Free credit grant (`[CONFIGURABLE]`) |
| `PRO_PLAN_MONTHLY_CREDITS` | Config | Yes | `<configurable_int>` | Monthly Pro credit grant (`[CONFIGURABLE]`) |
| `PRO_PLAN_PRICE_PAISE` | Config | Yes | `<configurable_int>` | Pro plan price in minor currency units (`[CONFIGURABLE]`) |
| `PRO_PLAN_CURRENCY` | Config | Yes | `INR` | Pro plan currency code (`[CONFIGURABLE]`) |
| `CREDIT_COST_BG_REMOVAL` | Config | Yes | `1` | Credits deducted per AI background removal (`[CONFIGURABLE]`) |
| `CREDIT_COST_TRANSFORM` | Config | No | `0` | Credits deducted per saved standard Cloudinary transform (`[CONFIGURABLE]`, default `0`) |

---

## 20. Development Roadmap

### Phase 1: Project Foundation
- **Objectives:** Initialize client/server architecture, environment validation, database connection, and shared conventions.
- **Features:** Monorepo/dual-folder workspace (`client/`, `server/`), Tailwind design tokens, Express app skeleton, `/api/v1/health`.
- **Technical Tasks:** Configure ESLint/Prettier, Tailwind theme tokens (Indigo/Violet/Soft Blue), Axios client base config, Express middleware (`helmet`, `cors`, `cookie-parser`, centralized error handler), Mongoose Atlas connection with fail-fast env validator.
- **Dependencies:** MongoDB Atlas cluster provisioned, environment templates created.
- **Deliverables:** Running React shell + Express server passing health check against MongoDB Atlas.
- **Completion Criteria:** `GET /api/v1/health` returns `200 OK` with `database: "connected"`; frontend renders base layout with zero console errors; `.env.example` files committed without real secrets.

### Phase 2: Authentication
- **Objectives:** Implement secure Google OAuth login, dual-token JWT session lifecycle, and protected routes.
- **Features:** `/login` page, Google OAuth flow, silent refresh interceptor, logout, `User` and `RefreshToken` persistence, initial Free plan + credit provisioning.
- **Technical Tasks:** Implement `POST /auth/google`, `/auth/refresh` (with rotation + reuse detection), `/auth/logout`, `/auth/me`; build React `AuthContext` + Axios 401 single-flight refresh lock + `ProtectedRoute` wrapper.
- **Dependencies:** Phase 1, Google Cloud Console OAuth credentials (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`).
- **Deliverables:** Working end-to-end Google sign-in, session persistence across page reloads, and clean logout.
- **Completion Criteria:** Refresh token stored strictly as `HttpOnly` cookie and hashed in DB; replay of a rotated refresh token invalidates the token family; unauthenticated access to `/dashboard` redirects to `/login`.

### Phase 3: Dashboard, Public Marketing Pages & UI Shell
- **Objectives:** Build the premium SaaS UI shell, public pages, User Dashboard, and Profile/Settings.
- **Features:** Public Landing Page (all 10 required sections), Pricing, About, Privacy, Terms, Protected Dashboard, Profile/Settings.
- **Technical Tasks:** Implement responsive sidebar/topbar workspace layout, `GET /dashboard/summary`, `GET/PATCH /users/profile`, credit/subscription summary cards, empty/loading/error states, theme toggle.
- **Dependencies:** Phase 2.
- **Deliverables:** Complete navigable sitemap across all public and protected routes (with empty/skeleton states before media features land).
- **Completion Criteria:** Every route renders cleanly at `360px`, `768px`, and `1280px+`; profile edits persist to MongoDB; credit/plan cards reflect database state.

### Phase 4: Cloudinary Image Upload
- **Objectives:** Enable validated drag-and-drop image uploads directly to Cloudinary with server-side verification.
- **Features:** Reusable `ImageUploader` component (drag-drop, file picker, preview, progress bar, cancel, validation), signed upload endpoint, asset verification/registration.
- **Technical Tasks:** Implement `POST /images/upload-signature`, `POST /images` (with Cloudinary Admin/Resource API check), `Image` Mongoose schema, Axios upload progress + `AbortController`.
- **Dependencies:** Phase 2, Cloudinary account credentials.
- **Deliverables:** Users can upload `JPG`, `JPEG`, `PNG`, `WebP` files up to `20 MB` and persist verified records in `images`.
- **Completion Criteria:** Files > 20 MB or invalid formats rejected both client-side and server-side; `CLOUDINARY_API_SECRET` never exposed; uploaded image verified in Cloudinary under user-scoped folder and saved in MongoDB.

### Phase 5: Image Editing Tools (Cloudinary Transformations)
- **Objectives:** Build all four non-AI Cloudinary manipulation workspaces with live previews, saves, and downloads.
- **Features:** Image Resizer (including IG Post, IG Story, YT Thumbnail, custom presets), Image Compressor (with original vs. compressed size & `%` reduction), Image Filters (all 8 filters + reset), Format Converter (JPG, PNG, WebP).
- **Technical Tasks:** Build `POST /transforms/resize`, `/compress`, `/filters`, `/convert` with strict Zod validation; build transformation service constructing safe Cloudinary URLs & materializing saved outputs; build responsive tool UIs and `/images/:id/download`.
- **Dependencies:** Phase 4.
- **Deliverables:** All 4 transformation tools functional end-to-end with preview, save to history, and download.
- **Completion Criteria:** Compressor reports accurate byte savings; Resizer maintains aspect ratio when locked; Filters reset cleanly; Format Converter warns on JPG transparency loss; saved items appear as `processed` `Image` records.

### Phase 6: AI Background Removal
- **Objectives:** Integrate ClearBackdrop API server-side with atomic credit accounting and interactive before/after comparison.
- **Features:** Background Remover workspace, original preview, AI processing indicator, split slider comparison, checkerboard/backdrop toggles, transparent PNG download & history save.
- **Technical Tasks:** Verify ClearBackdrop official API documentation (`[REQUIRES VERIFICATION]`), build isolated `clearBackdropService` adapter with timeout/error normalization, implement `POST /ai/remove-background` with atomic credit debit & failure refund, build interactive comparison UI.
- **Dependencies:** Phase 4, verified ClearBackdrop API docs & `CLEARBACKDROP_API_KEY`.
- **Deliverables:** End-to-end AI background removal producing transparent PNGs saved to Cloudinary & MongoDB.
- **Completion Criteria:** Successful call deducts credit, logs `CreditTransaction`, and saves transparent PNG; simulated/real ClearBackdrop errors trigger automatic credit refund; `0` credits returns `402 INSUFFICIENT_CREDITS` without invoking ClearBackdrop.

### Phase 7: Image History (My Images)
- **Objectives:** Complete the My Images asset library and cross-tool launch workflows.
- **Features:** Paginated gallery, processing type & role filters, filename search, sort controls, Cloudinary thumbnails, download, re-edit launch (`?imageId=`), delete with confirmation.
- **Technical Tasks:** Implement `GET /images`, `GET /images/:id`, `DELETE /images/:id` (removing MongoDB visibility + Cloudinary asset deletion), and wire `?imageId=` preloading across all 5 editor tools.
- **Dependencies:** Phases 4, 5, and 6.
- **Deliverables:** Complete asset lifecycle management in `/images` and real `recentImages` on `/dashboard`.
- **Completion Criteria:** Deleting an image removes it from UI and deletes its `cloudinaryPublicId` in Cloudinary; cross-user image access/delete attempts return `404`/`403`.

### Phase 8: Razorpay Payments & Billing
- **Objectives:** Implement Pro plan monetization with Razorpay Checkout (Test Mode), verification, webhooks, and billing history.
- **Features:** Configurable plan catalog, `/pricing` & `/billing` upgrade flows, Razorpay Checkout modal, `/verify` signature validation, `/webhook` reconciliation, payment & credit transaction history.
- **Technical Tasks:** Implement `GET /subscriptions/*`, `POST /payments/orders`, `/payments/verify`, raw-body `POST /payments/webhook`, `WebhookEvent` deduplication, idempotent Pro activation + credit grant, billing UI tables.
- **Dependencies:** Phase 3, Razorpay Test Mode credentials & configured webhook secret.
- **Deliverables:** End-to-end Test Mode Pro upgrade with automated subscription & credit activation.
- **Completion Criteria:** Tampered signatures rejected with `400`; simultaneous `/verify` and `payment.captured` webhook grant Pro credits strictly once; closing browser before `/verify` still activates Pro via webhook.

### Phase 9: Testing and Security Hardening
- **Objectives:** Verify functional reliability, security invariants, edge cases, and responsiveness across the entire app.
- **Features:** Automated API integration/unit tests, E2E verification, security checklist audit, accessibility & mobile testing.
- **Technical Tasks:** Write tests for auth rotation/reuse detection, ownership isolation, upload validation, atomic credit debit/refund, Razorpay HMAC & webhook idempotency; verify rate limiters, CORS, Helmet headers, and WCAG contrast/keyboard nav.
- **Dependencies:** Phases 1–8.
- **Deliverables:** Passing test suite, security audit sign-off, resolved bugs.
- **Completion Criteria:** Zero critical/high security defects; all Acceptance Criteria in Section 21 pass across UI, Backend, Third-Party, E2E, and Security checks.

### Phase 10: Deployment & Launch Readiness
- **Objectives:** Deploy frontend to Vercel, backend to Render, configure production DNS/CORS/webhooks, and validate live smoke tests.
- **Features:** Production environment setup, Vercel build, Render web service, MongoDB Atlas IP/network access, Razorpay webhook URL registration.
- **Technical Tasks:** Configure production env vars on Vercel & Render, verify `trust proxy` and cross-domain cookie behavior (or proxy/custom domain), run full production smoke test (OAuth, upload, 4 transforms, ClearBackdrop, Razorpay Test payment, delete).
- **Dependencies:** Phase 9.
- **Deliverables:** Live deployed Pixlume MVP URLs and verified operational runbook.
- **Completion Criteria:** Zero mixed-content or CORS errors; Razorpay webhook responds `200 OK` from live Render URL; monitoring/health check green.

---

## 21. Acceptance Criteria

A feature is **NOT complete** when its UI alone exists. Every core feature MUST satisfy all five verification layers below.

### 21.1 Authentication (`FR-AUTH`)
- **UI:** `/login` renders Google Sign-In with loading/error states; `/settings` supports profile edit & logout; protected pages redirect logged-out users back to intended URL after login.
- **Backend:** `/auth/google`, `/auth/refresh`, `/auth/logout`, `/auth/me`, and `/users/profile` persist `User` and hashed `RefreshToken` records cleanly.
- **Third-Party:** Real Google OAuth flow succeeds; unverified email accounts are rejected.
- **End-to-End:** Refreshing the browser preserves session via silent `/auth/refresh`; expired Access Token automatically triggers refresh and retries pending Axios request; Logout invalidates DB token and clears cookie.
- **Security:** Refresh token is `HttpOnly`, `Secure` (prod), `SameSite`, never readable via `document.cookie`; replaying a rotated refresh token revokes the entire token family.

### 21.2 User Dashboard (`FR-DASH`)
- **UI:** Displays greeting, credit balance, subscription badge, 5 tool cards, usage stats, and recent images with loading skeletons and empty states.
- **Backend:** `GET /dashboard/summary` returns real aggregated database counts, active subscription state, credit balance, and user-scoped recent images.
- **Third-Party:** Recent thumbnails load via optimized Cloudinary URLs.
- **End-to-End:** Uploading, removing a background, or upgrading to Pro immediately updates Dashboard numbers on navigation/refresh.
- **Security:** Endpoint strictly scopes all counts and recent images to `req.user.id`.

### 21.3 Image Upload (`FR-UPL`)
- **UI:** Drag-and-drop + browse picker show local preview, progress bar (0–100%), cancel button, and clear validation errors.
- **Backend:** `/images/upload-signature` validates type/size; `POST /images` verifies asset before saving to MongoDB.
- **Third-Party:** Direct upload to Cloudinary succeeds under `pixlume/users/<userId>/originals` with signed parameters.
- **End-to-End:** Valid `JPG`, `JPEG`, `PNG`, `WebP` (`<= 20 MB`) completes upload and appears in My Images; files `> 20 MB` or `.gif`/`.svg`/`.exe` fail cleanly.
- **Security:** Forged `POST /images` requests referencing another user's `cloudinaryPublicId` or oversized files are rejected with `403`/`413`; `CLOUDINARY_API_SECRET` never appears in client network logs or bundle.

### 21.4 AI Background Remover (`FR-BGR`)
- **UI:** Supports upload or gallery selection, displays credit cost, staged loading spinner, interactive before/after split slider, checkerboard/backdrop toggle, and Download PNG button.
- **Backend:** `POST /ai/remove-background` verifies image ownership, atomically debits credits, stores result as `Image`, and logs `CreditTransaction`.
- **Third-Party:** `[REQUIRES VERIFICATION]` Verified ClearBackdrop API integration extracts transparent foreground; resulting PNG uploaded cleanly to Cloudinary.
- **End-to-End:** User submits image -> transparent PNG is previewable over checkerboard -> saved to My Images -> downloaded as valid PNG with alpha transparency.
- **Security & Reliability:** Zero credits triggers `402` without calling ClearBackdrop; failed/timed-out ClearBackdrop call refunds credit automatically; `CLEARBACKDROP_API_KEY` stays strictly server-side.

### 21.5 Image Resizer (`FR-RSZ`)
- **UI:** Inputs for width/height, aspect-ratio lock toggle, fit/crop selector, preset chips (IG Square, IG Portrait, IG Story, YT Thumbnail, Custom), preview, Save & Download.
- **Backend:** `POST /transforms/resize` validates bounds (`16–8000 px`), computes preview, and persists materialized asset on save.
- **Third-Party:** Cloudinary generates accurately resized asset matching target pixel dimensions.
- **End-to-End:** Selecting `YouTube Thumbnail` locks/sets `1280×720`, updates preview, saves to My Images, and downloads a `1280×720` file.
- **Security:** Out-of-bounds dimensions (e.g. `100000×100000`) or unowned `imageId` return `400`/`404`.

### 21.6 Image Compressor (`FR-CMP`)
- **UI:** Preset cards (`High Quality`, `Balanced`, `Maximum Compression`), optional slider, side-by-side preview, Original Size, Compressed Size, and `%` reduction readout (plus warning if size did not decrease).
- **Backend:** `POST /transforms/compress` returns actual measured compressed byte size, percentage reduction, and saves compressed output on commit.
- **Third-Party:** Cloudinary produces compressed output reflecting selected quality preset.
- **End-to-End:** Compressing an image displays accurate byte reduction, saves compressed asset to My Images, and downloads smaller file.
- **Security:** Quality outside `1–100` rejected; ownership enforced.

### 21.7 Image Filters (`FR-FLT`)
- **UI:** Interactive controls for Grayscale, Sepia, Brightness, Contrast, Saturation, Blur, Sharpen, Vignette, individual resets, and Reset All.
- **Backend:** `POST /transforms/filters` validates numeric bounds for all 8 parameters and saves materialized filtered asset with filter metadata.
- **Third-Party:** Cloudinary renders accurate visual transformations matching selected filter values.
- **End-to-End:** Adjusting filters updates preview -> Reset restores original -> re-adjusting & saving adds filtered image to My Images and downloads filtered output.
- **Security:** Filter parameter tampering outside defined ranges rejected with `400`.

### 21.8 Image Format Converter (`FR-CNV`)
- **UI:** Format selector (`JPG/JPEG`, `PNG`, `WebP`), transparency loss warning for PNG/WebP -> JPG, preview, Save & Download.
- **Backend:** `POST /transforms/convert` validates format enum, handles background flattening color if JPG, and saves converted record.
- **Third-Party:** Cloudinary delivers output encoded in selected target format.
- **End-to-End:** Converting PNG to WebP updates My Images with `format: "webp"` and downloads valid `.webp` file; converting transparent PNG to JPG warns user and produces non-transparent `.jpg`.
- **Security:** Arbitrary format strings (e.g., `svg`, `pdf`) rejected with `400`.

### 21.9 Image History & Gallery (`FR-HIS`)
- **UI:** Responsive grid with Cloudinary thumbnails, processing type badges, timestamps, filter/search/sort controls, pagination, re-edit action, download, and delete confirmation modal.
- **Backend:** `GET /images` supports pagination/filters/search; `DELETE /images/:id` updates DB and deletes Cloudinary asset.
- **Third-Party:** Cloudinary `destroy` API removes deleted asset by `public_id`.
- **End-to-End:** All 5 processing types display accurately in history; deleted images vanish from Dashboard & Gallery and are removed from Cloudinary.
- **Security:** User A cannot view, download, transform, or delete User B's images (`404`/`403`).

### 21.10 Pricing & Payments (`FR-PAY`)
- **UI:** Public `/pricing` and protected `/billing` display configurable Free vs. Pro comparison, Razorpay Checkout launch, active plan card, and Payment History table.
- **Backend:** `/payments/orders` computes authoritative price server-side; `/payments/verify` verifies signature; `/payments/webhook` validates raw-body HMAC; credits & subscription update idempotently.
- **Third-Party:** Razorpay Test Mode Checkout completes payment and fires webhook (`payment.captured` / `order.paid`) to backend.
- **End-to-End:** Free user upgrades in Test Mode -> Pro status activates, Pro credits are granted once, receipt appears in Payment History; closing browser mid-callback still activates via webhook.
- **Security:** Forged Razorpay signatures and invalid webhook signatures return `400`; client-supplied price tampering is impossible; concurrent verify + webhook calls never double-grant credits.

---

## 22. Risks and Dependencies

To prevent hidden implementation surprises, risks are categorized across confirmed constraints, architectural assumptions, and external dependencies requiring verification.

### 22.1 Confirmed vs. Assumed vs. Unverified Classification

| Item | Status | Notes |
| :--- | :--- | :--- |
| Stack: React, Tailwind, Router, Axios, Express, MongoDB, Cloudinary, Razorpay | **Confirmed** | Explicitly mandated by product specification |
| Initial upload limit (`20 MB`), formats (`JPG/JPEG/PNG/WebP`) | **Confirmed** | Configurable via `MAX_UPLOAD_SIZE_MB` |
| Plan pricing & credit numbers | **Configurable** | Must NOT be hardcoded commercially; driven via config |
| ClearBackdrop API endpoints, auth, payload/size limits, pricing, SLA | **Requires Verification** | Must verify against official ClearBackdrop docs before Phase 6 |
| Razorpay exact Test Mode webhook retry timings & event payloads | **Requires Verification** | Verify in Razorpay Test Dashboard during Phase 8 |
| Render Starter/Free cold starts & cross-domain cookie behavior | **Architectural Risk** | Addressed via proxy/custom domain & timeout design |

### 22.2 Detailed Risk Register

| Risk ID | Risk / Dependency | Impact | Likelihood | Mitigation Strategy |
| :--- | :--- | :--- | :--- | :--- |
| **RSK-01** | **ClearBackdrop API Undocumented Specs & Limits** (e.g., max upload < 20 MB, slow sync latency, strict rate limits, downtime) | High | High | Inspect official ClearBackdrop docs before Phase 6; isolate calls behind a clean adapter module; enforce server timeout + automatic credit refund on failure; downscale/warn if ClearBackdrop has a stricter resolution/size cap than 20 MB `[REQUIRES VERIFICATION]`. |
| **RSK-02** | **Cloudinary Transformation & Storage Costs** (rapid slider previews or orphaned un-registered uploads inflating quota) | Medium | Medium | Debounce frontend preview calls (300ms); cap preview resolution (`w_1200,c_limit`) while reserving full-res materialization for explicit Save/Download; schedule/track orphaned upload cleanup if `POST /images` never arrives `[ASSUMPTION]`. |
| **RSK-03** | **Razorpay Payment Verification Race Condition** (client `/verify` and async webhook arrive simultaneously) | High | High | Guard credit/subscription fulfillment with atomic conditional MongoDB updates (`creditsGranted === 0`) and unique `webhook_events.eventId` deduplication. |
| **RSK-04** | **Render Deployment Limitations** (cold starts on lower tiers timing out webhooks/OAuth; ephemeral local disk; memory caps on 20 MB files) | Medium | High | Use direct client-to-Cloudinary uploads (zero 20 MB file buffering on Render); keep no local file state; configure Uptime ping/always-on tier before public launch so Razorpay webhooks don't hit cold-start timeouts. |
| **RSK-05** | **Cross-Domain Cookie Blocking (Vercel <-> Render)** (Safari ITP / strict browsers blocking `SameSite=None` third-party refresh cookies) | High | Medium | Align custom subdomains (`app.<domain>` + `api.<domain>`) OR configure Vercel rewrite proxy for `/api/*` in production so refresh cookies operate first-party (`SameSite=Lax`). |
| **RSK-06** | **20 MB Mobile Browser Preview Memory Pressure** | Medium | Medium | Revoke `URL.createObjectURL` immediately after unmount/replacement; avoid loading multiple unoptimized 20 MB originals simultaneously in gallery (always use `w_400` Cloudinary thumbnails). |
| **RSK-07** | **ClearBackdrop / Cloudinary / Razorpay Outage** | High | Low–Med | Implement explicit timeouts, clean `502`/`503` user-friendly messages, circuit/retry guidance, and zero-credit-loss guarantees. |

---

## 23. Future Enhancements (Post-MVP)

The following capabilities are deliberately **excluded from MVP v1.0** and reserved for future product releases once core stability, retention, and billing metrics are validated:

1. **AI Image Generation:** Text-to-image prompt studio with aspect-ratio controls.
2. **AI Image Upscaling:** Super-resolution enhancement (2x/4x) for low-resolution images.
3. **AI Object Removal (Inpainting):** Brush-based selective removal of unwanted objects/people.
4. **AI Image Enhancement:** One-click auto-exposure, color grading, face/portrait retouching, and denoising.
5. **AI Background Replacement:** Swap removed backgrounds with solid colors, gradients, stock scenes, or AI-generated environments.
6. **Batch Image Processing:** Bulk upload and simultaneous resize/compress/convert/background removal with ZIP export.
7. **Advanced Canvas Editing Tools:** Multi-layer compositions, custom text typography overlays, stickers, crop rotation/flipping, and manual eraser/restore brush refinements for AI cutouts.
8. **Team Collaboration:** Shared team workspaces, pooled organization credits, role-based access, and brand asset kits.
9. **Internal Admin Dashboard:** Administrative console for user management, credit adjustments, abuse monitoring, ClearBackdrop cost analytics, and plan configuration UI.

---

## 24. MVP Scope and Out-of-Scope Features

| Category | Included in MVP (v1.0) | Explicitly Out of Scope (Post-MVP) |
| :--- | :--- | :--- |
| **Authentication** | Google OAuth 2.0, rotating HttpOnly Refresh JWT + Memory Access JWT, Profile view/edit, Logout | Email/password signup, Magic links, GitHub/Apple OAuth, 2FA/MFA |
| **Upload & Storage** | Signed direct-to-Cloudinary upload, `JPG/JPEG/PNG/WebP`, configurable `20 MB` cap, progress bar | Drag-and-drop folders, ZIP uploads, RAW/SVG/TIFF/GIF/HEIC editing, video support |
| **AI Editing** | ClearBackdrop AI Background Removal, split slider comparison, checkerboard preview, transparent PNG download | AI Generation, Upscaling, Object Removal, Auto-Enhance, Background Replacement, manual mask brush |
| **Image Manipulation** | Cloudinary Resize (incl. IG/YT presets), Compress (3 presets + `%` saved), 8 Filters + Reset, Convert (JPG/PNG/WebP) | Multi-layer canvas, freehand crop/rotate/flip, text overlays, watermarks, batch queue |
| **Asset History** | User-scoped My Images gallery, search, filter by processing type, thumbnails, download, delete | Shared public links, folders/albums, version tree branching UI, team shared libraries |
| **Billing & Plans** | Free & Pro plans (configurable pricing/credits), Razorpay Test Checkout, signature + webhook verification, payment/credit history | Razorpay Live auto-recurring mandates (unless verified), multi-currency localization, promo/coupon engine, invoicing PDF generator |
| **Administration** | Server env/config-driven plans, MongoDB Atlas inspection, structured logs | Dedicated Admin UI dashboard, analytics BI portal |

---

*End of Product Requirements Document (`PRD.md`).*
