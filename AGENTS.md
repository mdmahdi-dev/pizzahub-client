<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## PizzaHub project notes

- Stack: Next.js 16 App Router, React 19, TypeScript, and Tailwind CSS v4 on the client; Express 5, MongoDB, and Better Auth (JWT) on the server.
- The backend base URL comes from `NEXT_PUBLIC_API_URL`. Never hardcode it, and never read or expose `.env` / `.env.local` secrets.
- Authenticated API requests follow the existing pattern: call `authClient.token()` from `@/lib/auth-client` and send `Authorization: Bearer <token>`.
- Vendor routes:
  - `/dashboard/vendor` — vendor dashboard and the existing add-pizza form.
  - `/dashboard/vendor/menu` — the vendor's own menu items from `GET /api/vendor/menu`.
- Menu item approval statuses are `pending`, `approved`, and `rejected`. New items are created as `pending` with `isActive: true`; only approved, active items appear on the public `/menu` page.
- Keep the existing dark PizzaHub palette (`#15110e`, `#1e1915`, `#211a15`, orange-500 accents) and Tailwind conventions. Do not introduce a second design system.
- Do not add mock menu data. Use the real API responses and keep loading, empty, and error states visible.
- Shared price formatting lives in `@/lib/format`.

