# Bread House

Full-stack restaurant feedback and incident management platform for a Costa Rican restaurant chain.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 8080, proxied at `/api`)
- `pnpm --filter @workspace/breadhouse run dev` — run the frontend (proxied at `/`)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- `VERCEL_TOKEN=... artifacts/api-server/deploy-vercel.sh --prod` — publish the API to Vercel (`breadhouse-api`) as a prebuilt function
- Required env: `DATABASE_URL`, `SESSION_SECRET`, `AI_INTEGRATIONS_ANTHROPIC_BASE_URL`, `AI_INTEGRATIONS_ANTHROPIC_API_KEY`

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- Frontend: React + Vite + TailwindCSS + Wouter + TanStack Query + Recharts
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- AI: Anthropic Claude via Replit AI Integrations proxy (`claude-sonnet-4-6` for solutions, `claude-haiku-4-5` for tagging)
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `lib/api-spec/openapi.yaml` — API contract (source of truth)
- `lib/db/src/schema/` — Drizzle DB schema (6 tables: submissions, ai_solutions, resolutions, ai_feedback, analytics_daily, issue_tags)
- `lib/api-client-react/src/generated/` — generated React Query hooks and Zod schemas
- `artifacts/api-server/src/routes/` — Express route handlers
- `artifacts/api-server/src/lib/ai-solutions.ts` — AI solution + tag generation via Anthropic
- `artifacts/breadhouse/src/pages/` — frontend pages (CustomerForm, StaffDashboard, AdminAnalytics, QRGenerator)
- `artifacts/breadhouse/src/lib/severity.ts` — severity color helpers

## Architecture decisions

- AI solution generation is **background/async** — submission returns immediately with `{id, isIncident}`, AI runs in the background and is polled by the staff dashboard every 5s
- The staff dashboard polls incidents every 15s and individual incident detail every 5s for live AI solution updates
- Incident detection threshold: avg(scoreProduct, scoreService) ≤ 6.5 OR waitAcceptable=false
- Password for `/staff` and `/admin` is `breadhouse2026` (stored in sessionStorage key `staff_auth`)
- Analytics are pre-aggregated in `analytics_daily` table; export endpoint streams CSV directly
- AI uses Replit AI Integrations proxy (not direct Anthropic key) — billed to Replit credits

## Product

Three views accessible from `/`:
- **`/encuesta`** — Mobile-first customer survey form (6 steps: branch, frequency, product score, service score, wait time, comment). Detects incidents and notifies staff in real time.
- **`/staff`** — Password-gated incident dashboard. Left sidebar lists active incidents sorted by priority. Right panel shows AI resolution suggestions, resolution form, and AI feedback rating.
- **`/admin`** — Password-gated analytics. Trend charts, top issues bar chart, AI performance pie chart, CSV export, and `/admin/qr` for QR code generation.

## WhatsApp notifications (Evolution API)

Every submission classified as an incident sends a WhatsApp message to the admins (`artifacts/api-server/src/lib/whatsapp.ts`, client in `src/lib/evolution.ts`). It is skipped (with a warning in the logs) when not configured.

- **Sender number:** linked by QR at `/api/whatsapp` (password-protected page, `src/routes/whatsapp.ts`), which also shows the connection state and sends a test message.
- **Evolution API server:** runs on Railway (project `breadhouse-whatsapp`: services `evolution-api` v2.3.8 + `postgres`, both with volumes; public domain `evolution-api-production-870dbe22.up.railway.app`). Setup reference in `deploy/evolution-api/`. It cannot run on Vercel.

Env vars on the API:

- `EVOLUTION_API_URL` — public URL of the Evolution API server
- `EVOLUTION_API_KEY` — the server's global `AUTHENTICATION_API_KEY` (secret)
- `EVOLUTION_INSTANCE` — instance name (default `breadhouse`); created automatically from the QR page
- `WHATSAPP_ADMIN_NUMBERS` — comma-separated numbers with country code that get every incident (e.g. `50688887777,50677776666`)
- `WHATSAPP_ADMIN_NUMBERS_BY_BRANCH` — optional JSON with extra numbers per branch (e.g. `{"Cartago":"50611112222"}`)
- `WHATSAPP_PANEL_PASSWORD` — password for the `/api/whatsapp` page (secret)
- `STAFF_PANEL_URL` — optional link added to the message (e.g. `https://breadhouse-plataforma.vercel.app/staff`)

On Vercel, `waitUntil` keeps the function alive until the messages are sent.

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- Run `pnpm --filter @workspace/api-spec run codegen` after ANY change to `openapi.yaml`. The script also patches `lib/api-zod/src/index.ts` post-codegen (orval overwrites it with broken exports).
- Do not add `temperature`, `top_p`, or `top_k` to `claude-opus-4-7` API calls — they return 400 errors.
- `AI_INTEGRATIONS_ANTHROPIC_API_KEY` is a dummy string set by Replit; `AI_INTEGRATIONS_ANTHROPIC_BASE_URL` is the real proxy URL. Both are auto-set via `setupReplitAIIntegrations`.
- The Recharts `BarChart` with `layout="vertical"` needs `left` margin to show Y-axis labels.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
