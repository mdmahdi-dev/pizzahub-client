# PizzaHub Frontend

PizzaHub is a pizza ordering and delivery platform. This repository contains the customer, vendor, and admin web client built with **Next.js 16 App Router**, **React 19**, **TypeScript**, **Tailwind CSS v4**, **Better Auth**, and **Resend**.

The frontend talks to a companion Express 5 + MongoDB backend (`../pizzahub-server`) for menu data, orders, vendor management, Stripe subscriptions, and admin operations. Better Auth runs inside this Next.js application and issues the JWTs that the backend verifies.

> **Security:** Never commit `.env` or `.env.local` files, API keys, passwords, JWT tokens, or Stripe secrets. Only variables prefixed with `NEXT_PUBLIC_` are exposed to the browser.

## Table of Contents

1. [Project Overview](#project-overview)
2. [Technology Stack](#technology-stack)
3. [Installation and Local Development](#installation-and-local-development)
4. [Environment Variables](#environment-variables)
5. [Authentication with Better Auth](#authentication-with-better-auth)
6. [Security Headers](#security-headers)
7. [Password Recovery with Resend](#password-recovery-with-resend)
8. [Role-Based Dashboards](#role-based-dashboards)
9. [Menu Browsing, Searching, Filtering and Sorting](#menu-browsing-searching-filtering-and-sorting)
10. [Customer Order Workflow](#customer-order-workflow)
11. [Vendor Menu and Order Management](#vendor-menu-and-order-management)
12. [Free and Premium Subscription Features](#free-and-premium-subscription-features)
13. [Admin Functionality](#admin-functionality)
14. [Stripe Integration Overview](#stripe-integration-overview)
15. [Application Routes](#application-routes)
16. [Backend API Connection and JWT Flow](#backend-api-connection-and-jwt-flow)
17. [Animation and Motion](#animation-and-motion)
18. [Build, Lint and Testing](#build-lint-and-testing)
19. [Deploying to Vercel](#deploying-to-vercel)
20. [Project Folder Structure](#project-folder-structure)

## Project Overview

The frontend is a fully client-rendered application experience on top of Next.js App Router route handlers. Public pages handle marketing, menu discovery, and ordering entry points. Authenticated dashboard areas are separated by role: customer, vendor, and admin.

### Key Features

- **Public landing page** with hero, category shortcuts, and up to six featured menu items from the live API.
- **Public menu browsing** with search, category, location, and price sorting.
- **Menu item detail and ordering page** with role-aware ordering controls.
- **Email/password authentication** using Better Auth with registration and sign-in on one page.
- **Google OAuth sign-in** using Better Auth's Google social provider, with JWT verification through the backend and role-based redirects.
- **Forgot password and reset password flow** using Better Auth and Resend email delivery.
- **JWT-authenticated API requests** using `authClient.token()` and `Authorization: Bearer <token>`.
- **Customer dashboard** with order history, order detail, and pending-order cancellation.
- **Vendor dashboard** for adding pizzas, managing the vendor's menu, and handling incoming orders.
- **Free and Premium vendor plans** with server-enforced active menu item limits.
- **Stripe-hosted Premium checkout** and webhook-confirmed subscription status.
- **Admin dashboard** for analytics overview, menu approval, user search/detail/blocking, and subscription transaction reporting.
- **Dark PizzaHub UI** with orange accents, responsive layouts, loading skeletons, empty states, and accessible form controls.

### Architecture at a Glance

| Layer | Responsibility |
| --- | --- |
| Next.js frontend | Pages, client-side role guards, API calls, Better Auth route handler |
| Better Auth | Email/password and Google OAuth accounts, sessions, password reset tokens, JWT issuance |
| MongoDB (`pizzahub`) | Better Auth collections plus shared application collections |
| Express API (`../pizzahub-server`) | Menu, orders, vendor operations, admin operations, Stripe subscriptions |
| Resend | Password reset email delivery |
| Stripe | Hosted subscription Checkout and signature-verified webhooks |

## Technology Stack

| Area | Technology | Details |
| --- | --- | --- |
| Framework | Next.js `16.5.1` | App Router, Turbopack, React Compiler enabled in `next.config.ts` |
| UI | React `19.3.1`, React DOM `19.3.1` | Client components for interactive pages |
| Language | TypeScript `^5` | Strict mode enabled in `tsconfig.json` |
| Styling | Tailwind CSS `4.3.3` | `@tailwindcss/turbopack` `4.3.3`, dark palette with `orange-500` accents |
| Authentication | Better Auth `^1.7.30` | Email/password, JWT plugin, Next.js handler |
| Auth database adapter | `@better-auth/mongo-adapter` `^1.7.30` | Uses the official MongoDB driver |
| Database driver | `mongodb` `^7.10.0` | Used in the Next.js server runtime for Better Auth |
| Email | `resend` `^6.48.0` | Password reset emails |
| HTTP | Native `fetch` | Client-side requests to the Express API and Better Auth |
| Animation | Motion `15.0.3` (`motion/react`) | Shared variants, scroll reveals, presence transitions, and hover feedback |
| Linting | ESLint `^10` | `eslint-config-next` `16.5.1` |
| Testing | Vitest `^4.1.12`, React Testing Library `^16.3.3`, jsdom `^27.4.0` | Component and route-guard tests with mocked Better Auth, Next.js navigation, and `fetch` |
| Companion backend | Express 5, MongoDB, `jose`, Stripe SDK, Multer, ImgBB | Separate repository at `../pizzahub-server` |

## Installation and Local Development

### Prerequisites

- Node.js `20` or newer (Next.js 16 requires Node.js 20.9+).
- npm.
- A MongoDB deployment (local MongoDB or MongoDB Atlas).
- The companion PizzaHub backend running (for local development, set `NEXT_PUBLIC_API_URL` to your backend URL, such as `http://localhost:5000`).
- A Resend account and verified sender/domain if password reset emails are needed locally.
- Stripe configuration on the backend if testing vendor Premium checkout.

### Steps

1. Install frontend dependencies:

   ```bash
   npm install
   ```

2. Create a local `.env.local` file in this directory and fill in your own values using the [Environment Variables](#environment-variables) reference, including the required `NEXT_PUBLIC_API_URL` (for example `NEXT_PUBLIC_API_URL=http://localhost:5000`). `.env*` files are git-ignored and must stay out of version control.

3. Start the companion backend in a separate terminal:

   ```bash
   cd ../pizzahub-server
   npm install
   npm run dev
   ```

   The backend runs on `http://localhost:5000` by default. The frontend does not assume this URL; set `NEXT_PUBLIC_API_URL` explicitly in `.env.local`.

4. Start the frontend development server:

   ```bash
   npm run dev
   ```

5. Open [http://localhost:3000](http://localhost:3000).

`NEXT_PUBLIC_API_URL` is required. The frontend does not fall back to `localhost`; if the variable is missing or invalid, the centralized API configuration helper throws a clear error instead of silently calling a default backend URL.

## Environment Variables

Use descriptive placeholders below; never copy real secrets into documentation or Git.

### Frontend Variables (this repository)

| Variable | Scope | Required | Purpose | Safe placeholder |
| --- | --- | --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | Browser (inlined at build time) | Yes | Absolute base URL of the Express backend API; read through `src/lib/api-config.ts`, validated, and normalized without trailing slashes | `http://localhost:5000` or `https://api.example.com` |
| `BETTER_AUTH_URL` | Server-side | Yes | Public origin of this Next.js app; used as Better Auth `baseURL`, redirect/origin checks, JWT issuer/audience, and the JWKS URL used by the backend | `http://localhost:3000` or `https://app.example.com` |
| `BETTER_AUTH_SECRET` | Server-side | Yes | High-entropy secret used by Better Auth | `<long-random-secret>` |
| `MONGODB_URI` | Server-side | Yes | MongoDB connection string used by Better Auth | `mongodb+srv://<user>:<password>@<cluster>/...` |
| `DB_NAME` | Server-side | No | MongoDB database name; defaults to `pizzahub` | `pizzahub` |
| `GOOGLE_CLIENT_ID` | Server-side | Yes for Google sign-in | Google OAuth 2.0 Web application client ID | `<google-client-id>.apps.googleusercontent.com` |
| `GOOGLE_CLIENT_SECRET` | Server-side | Yes for Google sign-in | Google OAuth 2.0 Web application client secret | `<google-client-secret>` |
| `RESEND_API_KEY` | Server-side | Yes for reset emails | Resend API key used by the password reset callback | `<resend-api-key>` |
| `RESEND_FROM_EMAIL` | Server-side | No | Verified sender address for reset emails; code falls back to `PizzaHub <onboarding@resend.dev>` if unset | `PizzaHub <noreply@example.com>` |
| `USE_CUSTOM_DNS` | Server-side (Node runtime) | No | When `"true"`, `src/instrumentation.ts` sets DNS servers to `1.1.1.1` and `8.8.8.8` for the Node.js runtime | `true` |

Notes:

- `NEXT_PUBLIC_API_URL` is visible in the browser and is resolved at build time. Never put secrets in a `NEXT_PUBLIC_` variable.
- `NEXT_PUBLIC_API_URL` is required in every environment, including local development and production builds. `src/lib/api-config.ts` validates that it is an absolute `http`/`https` URL, removes trailing slashes, and throws a descriptive error when it is missing or invalid. All frontend requests to the Express API use this shared helper.
- `BETTER_AUTH_URL` should match the origin users open in the browser (for example `http://localhost:3000` locally). It must also be the same value used by the backend so JWTs pass issuer/audience verification.
- Google OAuth is enabled only when both `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set. If either is missing, email/password authentication continues to work and the Google provider is not registered.
- If `RESEND_API_KEY` is missing, password reset requests still return a generic response, but the reset email is skipped and an error is logged server-side.

### Companion Backend Variables (`../pizzahub-server`)

These are configured on the backend hosting platform, not in this repository.

| Variable | Required | Purpose | Safe placeholder |
| --- | --- | --- | --- |
| `PORT` | No | Backend listening port; defaults to `5000` | `5000` |
| `MONGODB_URI` | Yes | Backend MongoDB connection string | `mongodb+srv://<user>:<password>@<cluster>/...` |
| `DB_NAME` | No | Database name; defaults to `pizzahub` | `pizzahub` |
| `BETTER_AUTH_URL` | Yes | Frontend/Better Auth origin; backend fetches `${BETTER_AUTH_URL}/api/auth/jwks` and verifies JWT issuer/audience against it | `https://app.example.com` |
| `CLIENT_URL` | Yes for Stripe checkout | Frontend origin used to build default Stripe return URLs (`/vendor/subscription?checkout=success` or `?checkout=cancelled`) | `https://app.example.com` |
| `CLIENT_ALLOWED_ORIGINS` | No | Comma-separated extra browser origins allowed by CORS and Stripe redirect validation | `https://app.example.com,https://www.example.com` |
| `IMGBB_API_KEY` | Yes for menu images | Image upload key used when vendors add/edit pizza images | `<imgbb-api-key>` |
| `STRIPE_SECRET_KEY` | Yes for billing | Stripe server-side secret key | `<stripe-secret-key>` |
| `STRIPE_PRICE_ID` | Yes for billing | Stripe recurring price ID for the Premium plan | `<stripe-price-id>` |
| `STRIPE_WEBHOOK_SECRET` | Yes for billing | Signing secret for `/api/webhooks/stripe` | `<stripe-webhook-secret>` |
| `STRIPE_SUCCESS_URL` | No | Optional full success redirect URL override; must use an allowed client origin | `https://app.example.com/vendor/subscription?checkout=success&session_id={CHECKOUT_SESSION_ID}` |
| `STRIPE_CANCEL_URL` | No | Optional full cancel redirect URL override; must use an allowed client origin | `https://app.example.com/vendor/subscription?checkout=cancelled` |
| `USE_CUSTOM_DNS` | No | Enables custom DNS in backend promotion scripts | `true` |

## Authentication with Better Auth

Better Auth is configured in `src/lib/auth.ts`, mounted at `/api/auth/[...all]` by `src/app/api/auth/[...all]/route.ts`, and consumed in the browser through `src/lib/auth-client.ts`.

### MongoDB Collections

| Better Auth model | Collection | Notes |
| --- | --- | --- |
| User | `users` | Extended with PizzaHub profile fields |
| Session | `sessions` | Active login sessions |
| Account | `accounts` | Credential/account records |
| Verification | `verifications` | Verification and password reset tokens |

Additional user fields configured in Better Auth:

| Field | Type | Default | Input from client |
| --- | --- | --- | --- |
| `role` | string | `customer` | No (`input: false`) |
| `isBlocked` | boolean | `false` | No (`input: false`) |
| `businessName` | string | — | No (`input: false`) |
| `subscriptionPlan` | string | `free` | No (`input: false`) |
| `subscriptionExpiresAt` | date | — | No (`input: false`) |

The JWT plugin is enabled with a payload containing the user's id, email, role, and blocked flag (`id`, `email`, `role`, `isBlocked`).

### Email and Password

`/login` provides both sign-in and registration modes:

- **Register mode** collects full name, email, and password, then calls `authClient.signUp.email()`.
- **Sign-in mode** collects email and password, then calls `authClient.signIn.email()`.
- Passwords use a minimum length of `8` and a show/hide visibility toggle.
- A **"Forgot password?"** link is displayed under the password field only in login mode.

After a successful login or registration, the page:

1. Calls `authClient.token()` to obtain a JWT.
2. Sends `GET /api/auth/me` to the backend with `Authorization: Bearer <token>`.
3. Waits for Better Auth's client session store (`authClient.useSession()`) to confirm the authenticated session for the verified account, refetching once if needed, before any protected navigation.
4. Uses the verified backend user role to navigate to the role's dashboard.
5. Preserves the existing backend verification and error handling for blocked or invalid accounts.

### Google Sign-In Status

| Method | Status | Details |
| --- | --- | --- |
| Email/password | **Implemented** | Better Auth `emailAndPassword.enabled: true` with registration, login, password visibility toggle, and password reset |
| Google OAuth | **Implemented** | Better Auth `socialProviders.google` using `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`; **Continue with Google** button on `/login` calling `authClient.signIn.social()` |

Google sign-in behavior:

- The provider is configured in `src/lib/auth.ts` from the `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` environment variables only.
- New Google users are created in the MongoDB `users` collection with the default `customer` role. Role and other privileged fields remain `input: false`, so public users cannot choose their own role.
- Google account linking is configured with `accountLinking: { enabled: true, disableImplicitLinking: true }`. Implicit linking is disabled, so an OAuth sign-in is never automatically linked to an existing user document by matching email; linking is only possible through an explicit authenticated linking flow. Already-linked Customer, Vendor, and Admin accounts continue to sign in with Google and keep their existing role, while new Google-only users are registered normally as `customer` accounts.
- After Google returns to `/login?oauth=google`, the page retrieves the Better Auth JWT with `authClient.token()`, verifies it through the Express `GET /api/auth/me` endpoint, waits for the client session store to confirm the session, and redirects using the verified backend role.
- Loading states are shown while connecting to Google and verifying the session. Cancelled or failed OAuth attempts are redirected to an error callback URL and shown as an inline alert on `/login`.
- Existing email/password registration, login, password visibility, and password recovery flows are unchanged.

#### Required Google Cloud Console Configuration

Create an **OAuth 2.0 Client ID** of type **Web application** in the Google Cloud Console and configure:

| Setting | Local value | Production value |
| --- | --- | --- |
| Authorized JavaScript origins | `http://localhost:3000` | `https://<your-frontend-domain>` |
| Authorized redirect URIs | `http://localhost:3000/api/auth/callback/google` | `https://<your-frontend-domain>/api/auth/callback/google` |

The redirect URI is `${BETTER_AUTH_URL}/api/auth/callback/google`. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` from that OAuth client in `.env.local` locally and in the Vercel project environment variables for deployments. Ensure `BETTER_AUTH_URL` matches the exact origin registered in Google Cloud Console.

### Session and Role Redirects

The helper `getDashboardPath()` in `src/lib/dashboard-route.ts` maps roles to dashboard destinations:

| Role | Redirect destination |
| --- | --- |
| `customer` | `/dashboard` |
| `vendor` | `/dashboard/vendor` |
| `admin` | `/dashboard/admin` |
| Any other/missing role | `/dashboard` |

`AccountNavLink` (`src/components/AccountNavLink.tsx`) checks `authClient.useSession()` and renders either **Sign in** (`/login`) or **Dashboard** for the signed-in user's role. Protected dashboard pages also guard access on the client: unauthenticated users are sent to `/login`, and users with the wrong role are sent to `/dashboard`. The backend independently enforces roles and account block status on every protected API request.

## Security Headers

HTTP response headers are configured globally in `next.config.ts` (all paths):

| Header | Value | Purpose |
| --- | --- | --- |
| `X-Content-Type-Options` | `nosniff` | Prevents MIME-type sniffing |
| `X-Frame-Options` | `DENY` | Blocks framing of the application |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | Limits referrer details sent cross-origin |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=(), payment=(), usb=(), magnetometer=(), gyroscope=(), accelerometer=(), browsing-topics=()` | Disables unused browser capabilities |
| `Content-Security-Policy` | See below | Restricts script, style, image, connection, frame, and object sources |
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains` | Production only (`NODE_ENV=production`); enforces HTTPS |

The Content Security Policy permits the sources required by the current application:

- `default-src 'self'`, `base-uri 'self'`, `form-action 'self'`, `object-src 'none'`, `frame-src 'none'`, and `frame-ancestors 'none'`.
- `script-src 'self' 'unsafe-inline'` in production (with `'unsafe-eval'` added in development for React debugging) because Next.js injects inline bootstrap scripts and the app currently uses static rendering without per-request nonces.
- `style-src 'self' 'unsafe-inline'` for Next.js/Tailwind styles and the homepage's inline pizza illustration styles.
- `img-src 'self' data: blob: https:` for menu images hosted on ImgBB and other HTTPS image URLs.
- `connect-src 'self'` plus the configured `NEXT_PUBLIC_API_URL` origin so the frontend can call the Express backend directly; development adds `ws:`/`wss:` for Next.js hot reload.
- Google OAuth and Stripe Checkout are top-level browser navigations/redirects, so they are not blocked by CSP fetch or frame rules.

CSP limitation: a strict nonce-based CSP without `'unsafe-inline'` for scripts requires dynamic rendering through a Next.js proxy/request nonce, which would disable the current static prerendering and require reworking inline styles. The current policy is the Next.js-documented static-compatible baseline and should be tightened with nonces if the app later moves to dynamic rendering.

## Password Recovery with Resend

Password recovery consists of `/forgot-password` and `/reset-password`, backed by Better Auth and Resend.

### Requesting a Reset Link

On `/forgot-password`:

1. The user enters their email address.
2. The page calls `authClient.requestPasswordReset()` with `redirectTo` built from the current origin plus `/reset-password`.
3. Better Auth:
   - Returns the same generic success response whether or not the email exists.
   - Creates a reset token valid for **one hour** (`resetPasswordTokenExpiresIn: 3600`).
   - Calls `sendResetPassword` only when the account exists.
4. `sendResetPassword` in `src/lib/auth.ts` uses the Resend SDK to send both HTML and plain-text versions of the reset email.
5. Email delivery is scheduled with Next.js `after()` so it runs after the authentication response, without blocking the request.
6. Email errors are logged server-side without logging reset tokens or passwords.

The UI shows a generic success message that never reveals whether an email belongs to an existing account. If `RESEND_API_KEY` is missing, the email is skipped and an error is logged; the UI still shows the generic response.

### Resetting the Password

The reset email links through Better Auth's `/api/auth/reset-password/:token` callback, which validates the token and redirects to the application's `/reset-password` page with a `token` query parameter. Invalid or expired tokens arrive with an `error` query parameter instead.

On `/reset-password`:

- The page reads `token` and `error` from the URL using `useSearchParams` inside a `Suspense` boundary.
- Missing, invalid, or expired tokens show a clear error state with a link to request a new reset link and a link back to login.
- The reset form has **New password** and **Confirm password** fields, each with its own show/hide visibility button.
- Client-side validation enforces a minimum length of `8` and requires both passwords to match.
- Submitting calls `authClient.resetPassword({ newPassword, token })`.
- Invalid/expired token responses are mapped to a friendly message asking for a new link.
- On success, the form is replaced by a success message and a **Back to login** link.
- `revokeSessionsOnPasswordReset: true` invalidates existing sessions after a successful reset.

## Role-Based Dashboards

| Role | Landing route | Role-specific pages | Capabilities |
| --- | --- | --- | --- |
| Customer | `/dashboard` | `/dashboard/orders`, `/dashboard/orders/[id]` | Browse menu, place orders, view order history and details, cancel pending orders |
| Vendor | `/dashboard/vendor` | `/dashboard/vendor/menu`, `/dashboard/vendor/orders`, `/dashboard/vendor/subscription` | Add and manage pizzas, accept/reject orders, manage Premium subscription |
| Admin | `/dashboard/admin` | `/dashboard/admin/menu`, `/dashboard/admin/users`, `/dashboard/admin/transactions` | View platform analytics, approve/reject menu items, search and block users, view transactions |

All dashboard pages include a sign-out action that calls `authClient.signOut()` and redirects to `/login`. Every protected page re-checks the authenticated session role client-side, and every protected API route requires a valid JWT with the required role.

## Menu Browsing, Searching, Filtering and Sorting

### Landing Page (`/`)

- Fetches `GET /api/menu` and `GET /api/categories` from the backend.
- Displays up to six items in the featured menu section.
- Displays category shortcuts derived from approved, active menu items.
- Shows loading skeletons, an empty/coming-soon state, and an error message if the backend is unavailable.
- Navigation uses `AccountNavLink` to show **Sign in** or **Dashboard**.

### Menu Page (`/menu`)

Menu cards show the item image (or a pizza fallback), category badge, name, description, location, price formatted in BDT (`৳`, via `src/lib/format.ts`), and a link to the item detail page.

Filters are submitted with **Apply filters** and reset with **Clear filters**:

| Control | Query parameter | Behavior |
| --- | --- | --- |
| Search pizza | `search` | Case-insensitive match on item name (server-side regex) |
| Category | `category` | Exact category match; options come from `GET /api/categories` |
| Location | `location` | Case-insensitive match on location (server-side regex) |
| Sort by price | `sort` | `newest` (default, newest `createdAt` first), `price-asc` (low to high), or `price-desc` (high to low) |

The public API returns only items with `status: "approved"` and `isActive: true`. The page shows a result count, loading skeletons, an error state with **Try again**, and an empty state with **Clear all filters**.

### Menu Item Detail (`/menu/[id]`)

- Fetches `GET /api/menu/:id`.
- Displays image, category, name, vendor name, description, location, and formatted price.
- Shows an unavailable state for invalid or non-public items.
- Renders the ordering form only for signed-in customers; guests see a sign-in prompt, and non-customer roles see an explanation that only customer accounts can place orders.

## Customer Order Workflow

### Placing an Order

On `/menu/[id]`, a signed-in customer completes the delivery details form:

| Field | Validation |
| --- | --- |
| Delivery address | Required, 5–300 characters |
| Delivery date | Required, valid date, cannot be in the past (`YYYY-MM-DD`) |
| Quantity | Whole number from `1` to `99` |
| Message | Optional, maximum `500` characters |

The page shows an estimated total based on item price and quantity, and notes that the final total is confirmed by the server. Submitting:

1. Retrieves a JWT with `authClient.token()`.
2. Sends `POST /api/orders` with `menuItemId`, `deliveryAddress`, `deliveryDate`, `quantity`, and `message`.
3. Shows a success confirmation with links to the new order detail page and **My orders**, or a visible error message on failure.

### Order Statuses

| Status | Set by | Meaning |
| --- | --- | --- |
| `pending` | Customer placement | Awaiting vendor response; customer can cancel |
| `accepted` | Vendor acceptance | Vendor confirmed the order |
| `rejected` | Vendor rejection | Vendor declined, optionally with a rejection reason |
| `cancelled` | Customer cancellation | Customer cancelled while the order was still pending |

### Order History and Details

- **`/dashboard/orders`** lists the customer's own orders from `GET /api/orders` with status badge, item image/name, vendor, quantity, total, delivery date, and placed date. It includes loading, error/retry, and empty states.
- **`/dashboard/orders/[id]`** loads `GET /api/orders/:id` with customer, item, pricing, delivery, message, status, and timestamp details. Rejected orders display the rejection reason.
- A **Cancel order** button is shown only while the order status is `pending`; it calls `PATCH /api/orders/:id/cancel`.

## Vendor Menu and Order Management

### Adding a New Pizza (`/dashboard/vendor`)

The vendor dashboard displays the signed-in vendor's profile, current plan information, account role, and an **Add a new pizza** form:

| Field | Rules |
| --- | --- |
| Pizza name | Required, maximum 100 characters |
| Description | Required, maximum 1000 characters |
| Category | `Classic`, `Cheese`, `BBQ`, `Vegetarian`, `Chicken`, `Seafood`, or `Spicy` |
| Price (BDT) | Required number greater than zero (step `0.01`) |
| Restaurant location | Required, maximum 100 characters |
| Pizza image | Required JPG, PNG, or WebP; maximum 5 MB |

Submitting sends multipart `FormData` to `POST /api/vendor/menu` with a Bearer JWT. The backend uploads the image to ImgBB, creates the item with status `pending` and `isActive: true`, and returns the created id. New items stay pending until an administrator approves them. The backend also enforces the vendor's active-item limit when creating items.

### Managing the Vendor Menu (`/dashboard/vendor/menu`)

- Loads only the authenticated vendor's own items from `GET /api/vendor/menu`.
- Shows pending/approved/rejected status badges and active/inactive badges.
- Shows active item usage against the vendor's plan limit, including a free-plan alert when all active slots are in use.
- Supports **Edit** for approved or rejected items in a modal dialog with validation. Editing details or replacing the image sends the item back to `pending` admin approval.
- Supports **Delete** with a confirmation dialog (`DELETE /api/vendor/menu/:id`).
- Supports **Activate/Deactivate** via `PATCH /api/vendor/menu/:id/status`. Deactivated items remain stored but are hidden from the public menu. The backend rejects activation above the plan's active-item limit.

### Handling Incoming Orders (`/dashboard/vendor/orders`)

- Loads the vendor's own orders from `GET /api/vendor/orders?status=<filter>`.
- Provides status filters: **All**, **Pending**, **Accepted**, **Rejected**, and **Cancelled**.
- Each order card shows the status, order reference, item, customer name, customer email (`mailto:` link), quantity, unit price, total, delivery date, delivery address, optional customer message, and any rejection reason.
- Only `pending` orders show **Accept order** and **Reject order** actions.
  - Accept calls `PATCH /api/vendor/orders/:id/accept`.
  - Reject opens a confirmation dialog with an optional rejection reason (maximum 500 characters) and calls `PATCH /api/vendor/orders/:id/reject`.
- The list refreshes after each action so the status and active filter remain accurate.

## Free and Premium Subscription Features

Vendor subscription state is owned by the backend and enforced on every menu-limit check. The frontend reads the effective entitlement from `GET /api/vendor/subscription` through `src/lib/vendor-subscription.ts`.

| Plan | How it is determined | Active menu item limit | Notes |
| --- | --- | --- | --- |
| Free | Default when not eligible for Premium | Up to **3** active menu items | Inactive items stay saved but hidden from the public menu |
| Premium | `subscriptionPlan: "premium"`, subscription status `active` or `trialing`, and a future `subscriptionExpiresAt` | Unlimited active menu items | `cancelAtPeriodEnd` is informational; access remains until expiry |

Plan UI locations:

- **Vendor dashboard (`/dashboard/vendor`)** shows the current plan name, subscription status, active-item limit, renewal/end date for Premium, and an **Upgrade to Premium** link for Free vendors.
- **Vendor menu (`/dashboard/vendor/menu`)** shows active slot usage, a Free plan progress meter, and a Free plan limit warning when all slots are used.
- **Subscription page (`/dashboard/vendor/subscription`)** shows effective plan, status, active item limit, expiry/renewal, cancellation scheduling, last payment date, last updated date, and a **Refresh status** button.

The subscription page also:

- Handles unauthorized/expired sessions and backwards-compatible loading errors.
- Disables **Upgrade to Premium** when `billingConfigured` is `false` and explains that billing is not configured.
- Handles Stripe checkout responses including `409` (already active), `503` (billing not configured), `401` (sign in again), and `403` (not authorized).
- Shows notices after returning from Stripe:
  - `?checkout=success`: checkout completed, Premium activates only after Stripe confirms through a verified webhook; includes **Refresh status**.
  - `?checkout=cancelled` (or `canceled`): checkout was left, plan unchanged, no charge.
- Displays a Premium-active confirmation panel when Premium is confirmed.

## Admin Functionality

### Analytics Overview (`/dashboard/admin`)

- Loads platform-wide aggregates from `GET /api/admin/analytics` with a Bearer JWT from `authClient.token()`.
- KPI cards show total users, customers, vendors, total menu items, total orders, and paid subscription transactions. Counts only — no user names, emails, vendor details, or Stripe identifiers.
- **Monthly subscription revenue** chart renders the current UTC month plus the previous five months. Missing months are shown as zero.
- A **currency selector** lists only currencies present in the analytics response. Each currency is formatted independently from Stripe smallest-unit amounts (2-decimal, 0-decimal, and 3-decimal currencies are handled), so amounts in different currencies are never combined into one total.
- **Orders by status** and **menu items by approval status** charts use accessible inline SVG bars with text labels, percentages in tooltips, and screen-reader summaries.
- Includes loading skeletons, error/retry, empty chart states, and `401`/`403` authorization handling.
- The admin landing route is `/dashboard/admin`; the shared admin header links to Overview, Menu approvals, Users, and Transactions on every admin page.

### Menu Approvals (`/dashboard/admin/menu`)

- Status filters: **Pending** (default), **Approved**, **Rejected**, and **All**.
- Loads submissions from `GET /api/admin/menu?status=<filter>`.
- Cards show the item image/fallback, status badge, name, description, vendor, category, location, and price.
- Pending items expose **Approve** and **Reject** actions calling:
  - `PATCH /api/admin/menu/:id/approve`
  - `PATCH /api/admin/menu/:id/reject`
- The backend records `reviewedBy` and `reviewedAt`; only approved and active items appear on the public menu.
- Includes loading, empty, error/retry, and success/action-error feedback.

### User Management (`/dashboard/admin/users`)

- Loads paginated users from `GET /api/admin/users` with query parameters `page`, `limit` (20 per page), `search`, and `role`.
- **Search** by name or email with a short debounce and explicit search submission.
- **Role filter**: All, Customer, Vendor, Admin.
- Responsive list: table on desktop, cards on smaller screens.
- **User details dialog** fetches `GET /api/admin/users/:id` and shows safe fields only: role, active/blocked status, email, business name, subscription plan, subscription expiry, join date, blocked date (when blocked), and user id.
- **Block / Unblock** actions open a confirmation dialog and call:
  - `PATCH /api/admin/users/:id/block`
  - `PATCH /api/admin/users/:id/unblock`
- The UI prevents blocking your own account. The backend prevents blocking the last active administrator and requires database-backed admin verification for every admin request.
- Blocked accounts are rejected by protected backend routes with `403`.
- Role editing is **not** available in the frontend. Roles are assigned outside the UI; the backend provides `promote-admin.js` and `promote-vendor.js` scripts for existing accounts.

### Transaction Reporting (`/dashboard/admin/transactions`)

- Loads paginated transactions from `GET /api/admin/transactions` with `page`, `limit` (20 per page), and optional `status`.
- Status filters: **All**, **Paid**, **Pending**, **Failed**, **Refunded**, **Cancelled**, and **Unpaid**.
- Desktop table and mobile cards show vendor name/email, description, plan, amount, status badge, payment date, and invoice id.
- Amount formatting handles zero-decimal currencies and displays currency-aware values.
- Includes loading, empty, error/retry, authorization error, and pagination states.

## Stripe Integration Overview

The frontend does **not** import the Stripe SDK and never handles card data. Billing is server-driven through the companion backend's Stripe integration.

### Checkout Flow

1. A signed-in vendor on `/dashboard/vendor/subscription` clicks **Upgrade to Premium**.
2. The frontend retrieves a JWT via `authClient.token()` and calls `POST /api/vendor/subscription/checkout` with `Authorization: Bearer <token>`.
3. The backend:
   - Verifies the vendor role and account status.
   - Rejects checkout with `409` if a live subscription already exists.
   - Responds with `503` when Stripe configuration is unavailable.
   - Ensures a Stripe customer for the vendor.
   - Creates a Stripe Checkout Session in `subscription` mode using the server-configured `STRIPE_PRICE_ID`, attaching `vendorId` metadata and success/cancel URLs.
   - Returns only a safe `sessionId` and hosted checkout `url`.
4. The frontend validates that the returned URL parses correctly and uses `https:` before navigating to it with `window.location.assign()`.
5. Stripe hosts Checkout. On return:
   - Success: `/vendor/subscription?checkout=success&session_id=...`
   - Cancel: `/vendor/subscription?checkout=cancelled`
   - Next.js redirects `/vendor/subscription` to `/dashboard/vendor/subscription`, preserving the query string.
6. Premium access is **not** granted by the browser return. The backend activates it only after a signature-verified Stripe webhook updates the vendor's subscription fields.

### Webhook Processing

The backend mounts `/api/webhooks/stripe` with raw body parsing before JSON parsing and verifies the Stripe signature using `STRIPE_WEBHOOK_SECRET`. Handled event types include:

- `checkout.session.completed`
- `customer.subscription.created`
- `customer.subscription.updated`
- `customer.subscription.deleted`
- `invoice.paid`
- `invoice.payment_failed`

Subscription updates are applied from Stripe objects only, and paid invoice transactions are recorded idempotently in the backend `transactions` collection for the admin transactions page. The browser never receives Stripe secret keys, webhook secrets, or price configuration.

There is currently no in-app Stripe billing portal or cancel-subscription button. Plan changes/cancellations made in Stripe are reflected in this UI after the next webhook update.

## ## Application Routes

### Public and Auth Routes

| Route | Access | Description |
| --- | --- | --- |
| `/` | Public | Landing page with featured menu, categories, and account link |
| `/menu` | Public | Menu browsing with search, category, location, and price sorting |
| `/menu/[id]` | Public (ordering requires customer login) | Menu item detail and customer order form |
| `/login` | Public | Combined login and registration page |
| `/forgot-password` | Public | Request a password reset email |
| `/reset-password` | Public (token required) | Set a new password using the reset token |
| `/api/auth/[...all]` | Public Better Auth route handler | Better Auth API endpoints (session, sign-in, sign-up, token, reset) |
| `/vendor/subscription` | Redirect | Next.js redirect to `/dashboard/vendor/subscription` (preserves query parameters) |

### Protected Dashboard Routes

| Route | Allowed role | Description |
| --- | --- | --- |
| `/dashboard` | Any authenticated user | Account summary; customers also get order/menu shortcuts |
| `/dashboard/orders` | Customer | Customer order history |
| `/dashboard/orders/[id]` | Customer | Customer order details and pending-order cancellation |
| `/dashboard/customer/profile` | Customer | Manage customer profile settings |
| `/dashboard/vendor` | Vendor | Vendor overview, plan card, and add-pizza form |
| `/dashboard/vendor/menu` | Vendor | Vendor's own menu items with edit, delete, and activate/deactivate |
| `/dashboard/vendor/orders` | Vendor | Incoming vendor orders with filters and accept/reject actions |
| `/dashboard/vendor/subscription` | Vendor | Subscription status and Stripe Premium upgrade |
| `/dashboard/vendor/profile` | Vendor | Manage vendor profile settings |
| `/dashboard/admin` | Admin | Analytics overview with KPIs and charts |
| `/dashboard/admin/menu` | Admin | Menu submission approval/rejection |
| `/dashboard/admin/users` | Admin | User search, role filter, details, block/unblock |
| `/dashboard/admin/transactions` | Admin | Vendor subscription transaction reporting |
| `/dashboard/admin/profile` | Admin | Manage admin profile settings |

Role-specific pages redirect unauthenticated users to `/login` and authenticated users with a different role to `/dashboard`.

## Backend API Connection and JWT Flow

The frontend connects to the Express API using the centralized `src/lib/api-config.ts` helper, which reads the required `NEXT_PUBLIC_API_URL`, validates it as an absolute `http`/`https` URL, and strips trailing slashes. There is no localhost fallback; a missing or invalid variable fails clearly. Responses use a consistent JSON shape such as `{ success, message?, data?, results?, pagination? }`, and pages display loading, error, and empty states rather than mock data.

### JWT Flow

1. The user signs in or registers through `/login` using Better Auth.
2. Better Auth sets the browser session and issues a JWT through the enabled JWT plugin. The frontend retrieves it with `authClient.token()`.
3. Protected frontend requests send the token in the `Authorization: Bearer <token>` header.
4. The Express backend verifies the JWT using `jose` against the Better Auth JWKS endpoint at `${BETTER_AUTH_URL}/api/auth/jwks`, checking the issuer and audience against `BETTER_AUTH_URL`.
5. The backend validates required claims (`sub`, `email`, `role`) and allowed roles (`customer`, `vendor`, `admin`).
6. The backend loads the user from the MongoDB `users` collection by email on every protected request, rejects missing accounts with `401`, rejects blocked accounts with `403`, and enforces role authorization and ownership checks (for example, vendors can only access their own menu/orders, customers their own orders).
7. Admin routes additionally verify the current database account is still an unblocked admin.
8. The frontend handles non-OK responses by showing API error messages and, where applicable, offering retry or sign-in links.

### Endpoints Used by the Frontend

| Method | Endpoint | Authentication | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/categories` | Public | Categories from approved, active menu items |
| `GET` | `/api/menu` | Public | Menu list; supports `search`, `category`, `location`, `sort` |
| `GET` | `/api/menu/:id` | Public | Single approved, active menu item |
| `GET` | `/api/auth/me` | Bearer JWT | Backend verification of the authenticated user and role |
| `POST` | `/api/orders` | Customer JWT | Place an order |
| `GET` | `/api/orders` | Customer JWT | Customer's own order history |
| `GET` | `/api/orders/:id` | Customer JWT | Customer's own order details |
| `PATCH` | `/api/orders/:id/cancel` | Customer JWT | Cancel an own pending order |
| `GET` | `/api/vendor/menu` | Vendor JWT | Vendor's own menu items |
| `POST` | `/api/vendor/menu` | Vendor JWT | Create menu item (multipart with `image`) |
| `PUT` | `/api/vendor/menu/:id` | Vendor JWT | Update own menu item (multipart, optional `image`) |
| `DELETE` | `/api/vendor/menu/:id` | Vendor JWT | Delete own menu item |
| `PATCH` | `/api/vendor/menu/:id/status` | Vendor JWT | Activate/deactivate own menu item |
| `GET` | `/api/vendor/orders` | Vendor JWT | Vendor's inbound orders; supports `status` filter |
| `PATCH` | `/api/vendor/orders/:id/accept` | Vendor JWT | Accept an own pending order |
| `PATCH` | `/api/vendor/orders/:id/reject` | Vendor JWT | Reject an own pending order with optional `rejectionReason` |
| `GET` | `/api/vendor/subscription` | Vendor JWT | Effective plan and subscription snapshot |
| `POST` | `/api/vendor/subscription/checkout` | Vendor JWT | Create Stripe Checkout Session and return hosted URL |
| `GET` | `/api/admin/analytics` | Admin JWT | Aggregate platform counts and six-month subscription revenue |
| `GET` | `/api/admin/menu` | Admin JWT | Menu submissions; supports `status` filter |
| `PATCH` | `/api/admin/menu/:id/approve` | Admin JWT | Approve a menu item |
| `PATCH` | `/api/admin/menu/:id/reject` | Admin JWT | Reject a menu item |
| `GET` | `/api/admin/users` | Admin JWT | Paginated users; supports `page`, `limit`, `search`, `role` |
| `GET` | `/api/admin/users/:id` | Admin JWT | Safe details for one user |
| `PATCH` | `/api/admin/users/:id/block` | Admin JWT | Block a user account |
| `PATCH` | `/api/admin/users/:id/unblock` | Admin JWT | Unblock a user account |
| `GET` | `/api/admin/transactions` | Admin JWT | Paginated transactions; supports `page`, `limit`, `status` |

The backend also exposes `GET /api/vendor/orders/:id` and `GET /api/health`; the health endpoint is useful for local checks. Stripe calls `POST /api/webhooks/stripe` directly on the backend (server-to-server, not from this frontend).

## Animation and Motion

The frontend uses the **Motion** library (`motion` `15.0.3`, imported from `motion/react`) as its single animation system. No second animation library is installed, and animations are purely presentational: they do not change API calls, authentication, orders, subscriptions, or database behavior.

### Structure

- **`src/components/MotionProvider.tsx`** wraps the app in `<MotionConfig reducedMotion="user">` inside `src/app/layout.tsx`, so every Motion animation honors the operating system's `prefers-reduced-motion` preference. Motion disables transform and layout animations for those users while keeping subtle opacity fades.
- **`src/lib/motion.ts`** holds the shared easing (`EASE_OUT`), viewport config (`viewportOnce`), and variants (`fadeUpVariants`, `fadeInVariants`, `staggerContainerVariants`, `scaleInVariants`). Pages reuse these instead of redefining timings.
- **`src/components/Reveal.tsx`** is a small `whileInView` fade-up wrapper for section headings and content blocks.
- `AnimatePresence` is used for state swaps (loading/error/empty/content), filter-keyed grids, and modal dialogs. Modal backdrop and panel transitions keep existing `role="dialog"`, `aria-modal`, labelling, Escape handling, and click-outside behavior intact.

### Animated Areas

- **Homepage (`/`)**: header/nav entrance, staggered hero content with illustration entrance, intro strip fade, category and featured card stagger/reveal with hover lift, loading/empty/error presence transitions, "why us" and "how it works" reveals, and final CTA hover/tap feedback.
- **Menu (`/menu`)**: heading stagger, filter panel reveal, button feedback, result count transition, `AnimatePresence` loading/error/empty/card states, and a filter-keyed staggered card grid.
- **Admin (`/dashboard/admin` and sub-pages)**: header and heading motion, KPI card stagger/hover, analytics panel reveal, SVG bar animations for revenue/status charts (re-keyed when the currency changes), filter reveals, card entrances/hovers, and detail/feedback transitions.
- **Customer (`/dashboard`, `/dashboard/orders`, `/dashboard/orders/[id]`)**: loading fade, header/heading stagger, account and order card entrances/hovers, and order detail loading/error/content transitions.
- **Vendor (`/dashboard/vendor`, `/dashboard/vendor/menu`, `/dashboard/vendor/orders`, `/dashboard/vendor/subscription`)**: guard/loading fades, header and page-heading motion, plan/form/aside reveals, card stagger/hover, status feedback, and animated edit/delete/reject modal dialogs.

Animations use short durations and the shared ease-out curve, avoid bounce/spin effects, and preserve the existing dark palette, orange accents, layout, accessibility, and keyboard interactions. Existing hover utility transforms were replaced with Motion `whileHover` on animated cards to avoid conflicting transforms.

## Build, Lint and Testing

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start Next.js development server on port 3000 |
| `npm run build` | Create an optimized production build and run TypeScript checking |
| `npm start` | Serve the production build |
| `npm run lint` | Run ESLint with the Next.js configuration |
| `npm test` | Run the Vitest test suite once in jsdom |
| `npm run test:watch` | Run Vitest in watch mode while developing |

### Frontend Testing Setup

- **Vitest** is configured in `vitest.config.mts` with the `jsdom` environment, the `@` alias to `src`, and `src/test/setup.ts` as the setup file. TypeScript/TSX files are transformed using the project's `jsx: react-jsx` setting.
- **`src/test/setup.ts`** registers `@testing-library/jest-dom` matchers, cleans up the DOM after each test, and stubs browser APIs that jsdom does not implement (`matchMedia`, `IntersectionObserver`, and `ResizeObserver`).
- **Tests** live in co-located `__tests__` folders under `src/` and use React Testing Library and `@testing-library/user-event`. They cover:
  - Authentication: login and registration rendering, email/password validation, show/hide password, Forgot Password link, mode switching, loading/error states, Google OAuth interaction and callback errors, and `getDashboardPath()` role routing.
  - Password recovery: forgot-password validation, trimmed email submission, redirect URL, loading/success/error states; reset-password missing/invalid token states, password validation, visibility toggles, loading/success states, and error mapping.
  - Dashboards: session loading, unauthenticated redirects, customer dashboard rendering and sign-out, admin and sub-page role guards, admin analytics KPI/chart rendering, loading/error/retry/authorization/empty states, and independent currency revenue selection.
  - Accessibility: accessible labels, roles, pressed/invalid/described-by attributes, alerts, status regions, and link destinations for tested auth screens.
- **Isolation and deterministic data:** Vitest sets `NEXT_PUBLIC_API_URL` to the placeholder `http://api.pizzahub.test` for tests. Tests mock `@/lib/auth-client`, mock or stub Next.js navigation, and stub `fetch`; they never contact MongoDB, Better Auth, Google, Stripe, Resend, or the companion backend. Fixtures are deterministic, and admin revenue tests freeze `Date` to a fixed month.
- **Quality:** test files avoid `any` and trivial snapshots, assert user-visible behavior and accessible semantics rather than internal implementation details, and do not change application business logic to make tests pass.
- Because `tsconfig.json` includes all TypeScript files, `npm run build` type-checks the test files and `vitest.config.mts`; `npm run lint` lints them as well.

Testing notes:

- The companion backend includes Node.js test files run with its built-in test runner:

  ```bash
  cd ../pizzahub-server
  npm test
  ```

- Automated frontend tests focus on authentication, password recovery, dashboard access guards, and admin analytics. Vendor/customer order workflows, admin menu/user/transaction actions, public menu browsing, real email delivery, and Stripe checkout/webhooks remain manual or end-to-end verification gaps.
- Manual verification should cover: registration/login/logout, Google sign-in and role redirect, forgot/reset password email delivery, public menu filters, customer order placement and cancellation, vendor menu CRUD and order actions, admin analytics/approval/user/transaction pages, and Stripe checkout/webhook upgrades where configured.

## Deploying to Vercel

The frontend is a standard Next.js app and can be deployed to Vercel. The Express backend must be deployed separately (for example on Render) and reachable over HTTPS.

1. Push this repository to GitHub/GitLab/Bitbucket. Confirm `.env*` files are ignored and not committed.
2. In Vercel, import the repository with the project root set to this frontend directory.
3. Use the detected **Next.js** preset:
   - Install command: `npm install`
   - Build command: `npm run build`
   - Output: Next.js default
4. Add environment variables in **Project Settings → Environment Variables** for Production and Preview as needed:
   - `NEXT_PUBLIC_API_URL` (required public backend HTTPS URL; trailing slashes are normalized)
   - `BETTER_AUTH_URL` (the deployed frontend origin, for example `https://app.example.com`)
   - `BETTER_AUTH_SECRET`
   - `MONGODB_URI`
   - `DB_NAME` (optional, default `pizzahub`)
   - `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` (for Google sign-in; register the Vercel callback URL in Google Cloud Console)
   - `RESEND_API_KEY`
   - `RESEND_FROM_EMAIL` (verified sender in Resend)
   - `USE_CUSTOM_DNS` (optional)
5. Ensure MongoDB accepts connections from Vercel's serverless runtime (for MongoDB Atlas, configure network access appropriately).
6. Deploy, then update `BETTER_AUTH_URL` to the final Vercel/production URL and redeploy if it changed. `BETTER_AUTH_URL` must match the browser origin and the value used by the backend for JWKS/issuer verification.
7. Configure the companion backend environment:
   - `BETTER_AUTH_URL` = the deployed frontend origin.
   - `CLIENT_URL` = the deployed frontend origin (used for Stripe return URLs).
   - `CLIENT_ALLOWED_ORIGINS` = any additional production/preview origins that need CORS or Stripe redirect access.
   - Backend `MONGODB_URI`, `DB_NAME`, `IMGBB_API_KEY`, and Stripe variables.
8. In Stripe, configure the webhook endpoint as `https://<backend-host>/api/webhooks/stripe` and subscribe to the subscription and invoice events listed in the Stripe section.
9. In Resend, verify the sending domain/address used by `RESEND_FROM_EMAIL`.
10. Verify the deployed login, password reset email, menu, dashboards, and Stripe checkout/return flow.

Reminder: only `NEXT_PUBLIC_API_URL` is intended for the browser bundle. Keep all other variables server-side and never commit environment files.

## Live Demo & Repositories

- **Live Website:** https://pizzahub-client-eight.vercel.app/
- **Client Repository:** https://github.com/mdmahdi-dev/pizzahub-client
- **Server Repository:** https://github.com/mdmahdi-dev/pizzahub-server

## Project Folder Structure

```text
pizzahub-client/
├── public/                              # Static SVG assets
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   └── auth/
│   │   │       └── [...all]/
│   │   │           └── route.ts         # Better Auth Next.js route handler
│   │   ├── dashboard/
│   │   │   ├── page.tsx                 # Account dashboard
│   │   │   ├── orders/
│   │   │   │   ├── page.tsx             # Customer order history
│   │   │   │   └── [id]/
│   │   │   │       └── page.tsx         # Customer order details/cancel
│   │   │   ├── vendor/
│   │   │   │   ├── page.tsx             # Vendor dashboard + add pizza
│   │   │   │   ├── menu/
│   │   │   │   │   └── page.tsx         # Vendor menu management
│   │   │   │   ├── orders/
│   │   │   │   │   └── page.tsx         # Vendor order management
│   │   │   │   └── subscription/
│   │   │   │       └── page.tsx         # Subscription status + Stripe upgrade
│   │   │   └── admin/
│   │   │       ├── page.tsx             # Analytics overview (KPIs + charts)
│   │   │       ├── menu/
│   │   │       │   └── page.tsx         # Menu approval queue
│   │   │       ├── users/
│   │   │       │   └── page.tsx         # User management
│   │   │       └── transactions/
│   │   │           └── page.tsx         # Transaction reporting
│   │   ├── forgot-password/
│   │   │   └── page.tsx                 # Request password reset email
│   │   ├── login/
│   │   │   └── page.tsx                 # Login and registration
│   │   ├── menu/
│   │   │   ├── page.tsx                 # Public menu browsing/filters
│   │   │   └── [id]/
│   │   │       └── page.tsx             # Menu item detail + order form
│   │   ├── reset-password/
│   │   │   └── page.tsx                 # Set new password with token
│   │   ├── favicon.ico
│   │   ├── globals.css                  # Tailwind import and base styles
│   │   ├── layout.tsx                   # Root layout and fonts
│   │   └── page.tsx                     # Public landing page
│   ├── components/
│   │   ├── AccountNavLink.tsx           # Session-aware Sign in / Dashboard link
│   │   ├── MotionProvider.tsx           # Global Motion config honoring reduced motion
│   │   └── Reveal.tsx                   # Shared scroll-reveal wrapper
│   ├── instrumentation.ts               # Optional custom DNS for Node runtime
│   ├── test/
│   │   └── setup.ts                     # Vitest jest-dom setup and browser API stubs
│   └── lib/
│       ├── api-config.ts                # Centralized NEXT_PUBLIC_API_URL configuration
│       ├── auth.ts                      # Better Auth server configuration
│       ├── auth-client.ts               # Better Auth React client
│       ├── dashboard-route.ts           # Role-to-dashboard path mapping
│       ├── format.ts                    # Shared BDT price formatting
│       ├── motion.ts                    # Shared Motion easing, viewport, and variants
│       └── vendor-subscription.ts       # Vendor subscription API + formatters
├── AGENTS.md                            # Project/agent notes
├── eslint.config.mjs                    # ESLint configuration
├── next.config.ts                       # Next config, security headers, Turbopack CSS, redirects
├── package.json
├── package-lock.json
├── tsconfig.json
├── vitest.config.mts                    # Vitest jsdom test configuration and path alias
└── README.md
```

Automated tests are co-located in `__tests__` directories under `src/app/` and `src/lib/`.

The companion Express API lives outside this repository at `../pizzahub-server`.
