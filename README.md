# Nexford Technologies — Sales CRM

A clean, Supabase-ready Sales CRM built for **Nexford Technologies** with **React 19 + TypeScript + Vite** on the frontend and **Express 5 + Zod + SQLite (`node:sqlite`)** on the backend.

Starts **completely fresh** with zero sample leads, zero sample quotations, and no hardcoded accounts—on first launch you create your workspace name and owner login directly in the UI.

## Features
- **Fresh first-time setup** — Create your workspace name, short mark, and owner account on first visit.
- **Session authentication & Team RBAC** — `scrypt`-hashed passwords, SHA-256 hashed session tokens in DB, `HttpOnly; SameSite=Lax` cookies, `owner` / `admin` / `member` roles.
- **Sales Pipeline & Leads** — Drag-and-drop 6-stage Kanban board (`New` → `Won`), `Lost` stage with reasons & reopen, assignee ownership, search (`Ctrl+K`), filters, sorting, and formula-safe CSV export.
- **Call Notes & Activity Timeline** — Typed notes (`Note`, `Call`, `WhatsApp`, `Meeting`) plus automatic audit entries on stage moves, quotations, follow-ups, and payments.
- **Follow-ups & Reminders** — Overdue/Today/Tomorrow/Upcoming/Completed grouping, quick presets, outcome logging, and live bell notifications.
- **Quotations Builder** — Itemized line items, discounts, GST calculation (verified server-side), status syncing (`Accepted` → auto `Won` + project creation), WhatsApp share, copy text, and clean print/PDF view.
- **Clients & Payment Ledger** — Project status, progress slider, kickoff/due dates, and payment receipt ledger that auto-calculates total collected and balance due.
- **Reports & Analytics** — Conversion funnel, 6-month revenue vs target chart, lead source conversion table, service category revenue, and team leaderboard.
- **Settings & Data** — Workspace branding, monthly target, default GST & terms, team management, password changes, JSON backup/restore, and CSV export.

## Quick Start

### Development
```bash
npm install
npm run dev
```
- Frontend: http://localhost:5173 (proxies `/api` to `:4000`)
- Backend API: http://localhost:4000

### Production (single server)
```bash
npm run build
npm start
```
Serves both the compiled React app (`dist/`) and `/api/*` at http://localhost:4000.

## Connecting Supabase (Connected)
The app is connected directly to **Supabase Auth + Postgres** via `@supabase/supabase-js` using the modern publishable API key (`VITE_SUPABASE_URL` + `VITE_SUPABASE_PUBLISHABLE_KEY` in `.env.local`).

- Schema & strict active-member RLS: [supabase/schema.sql](supabase/schema.sql) (already applied as migration `initial_crm_schema`).
- First account created via **Create account** becomes active `owner`; additional signups stay pending until approved in **Settings → Team**.
- Run `npm run dev:client` (or `npm run build` and deploy `dist/` to Vercel/Netlify/Cloudflare Pages) — no Node server is required when running on Supabase!

*(The local Express/SQLite server in `server/` remains available if you ever want an offline local-only option via `npm run dev` or `npm start`.)*

## PWA Support (Installable App)
- Web App Manifest: [public/manifest.webmanifest](public/manifest.webmanifest) with `192×192`, `512×512`, maskable adaptive icons, `180×180` Apple touch icon, and app shortcuts (`Leads`, `Follow-ups`, `Quotations`).
- Service Worker: [public/sw.js](public/sw.js) registers automatically in production builds (`npm run build`), caches the app shell & static assets for fast loading and offline fallback, and **never caches auth or database API requests**.
- In-app install button (Sidebar, mobile header, Settings), iOS Safari instructions, offline status banner, and one-click **Update now** prompt when a new build is deployed.
- To test the service worker locally after building: `npx vite preview` (or serve `dist/` over HTTPS in production, ensuring `/sw.js` is served with `Cache-Control: no-cache`).

## Scripts
- `npm run dev` — Run Express API + Vite dev server together
- `npm run build` — Build frontend bundle into `dist/`
- `npm start` — Run production Express server serving API + `dist/`
- `npm run typecheck` — Strict TypeScript check (`tsc --noEmit`)
- `npm run test:api` — Run fresh-start API & SQLite integration test suite
