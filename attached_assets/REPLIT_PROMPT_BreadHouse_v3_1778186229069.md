=======================================================================
REPLIT AGENT — CONTEXT ENGINEERING PROMPT
PROJECT: Bread House · Plataforma de Encuestas e Incidencias con IA
VERSION: 3.0 (Replit-native) | Built by Expertia AI
=======================================================================

## INSTRUCTIONS FOR REPLIT AGENT

Read this entire prompt before writing a single line of code.
This is the complete specification. Build exactly what is described.
Do not add features not mentioned. Do not simplify features that are specified.
When done, the app must be running and accessible via the Replit public URL.

---

## 1. WHAT TO BUILD

A full-stack web application for Bread House restaurant chain (Costa Rica).
Three views, one codebase, one Neon PostgreSQL database.

VIEW 1 → /encuesta     Customer survey form (mobile, QR-accessible)
VIEW 2 → /staff        Real-time incident dashboard for restaurant staff
VIEW 3 → /admin        Analytics dashboard for restaurant management/owners

Stack:
- Frontend: React 19 + Vite + Tailwind CSS
- Backend: Node.js + Express + TypeScript
- Database: Neon PostgreSQL via Drizzle ORM
- AI: Anthropic API (claude-sonnet-4-5 for solutions, claude-haiku-3-5 for tagging)
- Deployment: Replit (this environment)

---

## 2. REPLIT PROJECT SETUP

### .replit file:
```toml
run = "npm run dev"
entrypoint = "backend/src/index.ts"

[nix]
channel = "stable-24_05"

[deployment]
run = ["sh", "-c", "npm run build && npm run start"]
deploymentTarget = "cloudrun"

[[ports]]
localPort = 3000
externalPort = 80
```

### package.json scripts:
```json
{
  "scripts": {
    "dev": "concurrently \"npm run dev:backend\" \"npm run dev:frontend\"",
    "dev:backend": "tsx watch backend/src/index.ts",
    "dev:frontend": "vite frontend --port 5173",
    "build": "tsc && vite build frontend",
    "start": "node dist/backend/src/index.js",
    "db:push": "drizzle-kit push",
    "db:studio": "drizzle-kit studio"
  }
}
```

### Replit Secrets (set these in the Replit Secrets tab before running):
```
DATABASE_URL         → Neon pooled connection string
DIRECT_URL           → Neon direct connection string (for migrations)
ANTHROPIC_API_KEY    → sk-ant-...
ADMIN_PASSWORD       → breadhouse2026
SESSION_SECRET       → any long random string
PORT                 → 3000
```

To connect Neon DB: In Replit sidebar → Database → Connect external → paste Neon URL.
Alternatively set DATABASE_URL and DIRECT_URL manually in Secrets tab.

---

## 3. DATABASE SCHEMA

Use Drizzle ORM. Run `npm run db:push` to apply schema to Neon.
Do NOT use drizzle-kit migrate — use db:push for Replit compatibility.

```typescript
// backend/src/schema/index.ts

import { pgTable, serial, varchar, integer, decimal,
         boolean, text, timestamp, date, uniqueIndex } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

// ── LAYER 1: Raw survey input ─────────────────────────────────────

export const submissions = pgTable('submissions', {
  id:             serial('id').primaryKey(),
  branch:         varchar('branch', { length: 100 }).notNull(),
  tableNumber:    varchar('table_number', { length: 20 }),
  frequency:      varchar('frequency', { length: 50 }).notNull(),
  scoreProduct:   integer('score_product').notNull(),
  scoreService:   integer('score_service').notNull(),
  waitAcceptable: boolean('wait_acceptable').notNull(),
  suggestion:     text('suggestion').notNull(),
  isIncident:     boolean('is_incident').notNull().default(false),
  sessionOrder:   integer('session_order').notNull().default(0),
  submittedAt:    timestamp('submitted_at', { withTimezone: true })
                  .notNull().defaultNow(),
});

// ── LAYER 2: AI solutions + staff actions ─────────────────────────

export const aiSolutions = pgTable('ai_solutions', {
  id:                 serial('id').primaryKey(),
  submissionId:       integer('submission_id').notNull()
                      .references(() => submissions.id, { onDelete: 'cascade' }),
  solutionText:       text('solution_text').notNull(),
  modelUsed:          varchar('model_used', { length: 50 })
                      .notNull().default('claude-sonnet-4-5'),
  promptTokens:       integer('prompt_tokens'),
  completionTokens:   integer('completion_tokens'),
  generatedAt:        timestamp('generated_at', { withTimezone: true })
                      .notNull().defaultNow(),
});

export const resolutions = pgTable('resolutions', {
  id:             serial('id').primaryKey(),
  submissionId:   integer('submission_id').notNull()
                  .references(() => submissions.id, { onDelete: 'cascade' }),
  resolvedBy:     varchar('resolved_by', { length: 100 }),
  resolutionNote: text('resolution_note'),
  resolvedAt:     timestamp('resolved_at', { withTimezone: true })
                  .notNull().defaultNow(),
});

export const aiFeedback = pgTable('ai_feedback', {
  id:            serial('id').primaryKey(),
  aiSolutionId:  integer('ai_solution_id').notNull()
                 .references(() => aiSolutions.id, { onDelete: 'cascade' }),
  submissionId:  integer('submission_id').notNull()
                 .references(() => submissions.id, { onDelete: 'cascade' }),
  rating:        varchar('rating', { length: 20 }).notNull(),
                 // 'USEFUL' | 'GENERIC' | 'NOT_USEFUL' | 'PARTIALLY_USEFUL'
  staffComment:  text('staff_comment'),
  resolvedBy:    varchar('resolved_by', { length: 100 }),
  ratedAt:       timestamp('rated_at', { withTimezone: true })
                 .notNull().defaultNow(),
});

// ── LAYER 3: Analytics ────────────────────────────────────────────

export const analyticsDaily = pgTable('analytics_daily', {
  id:                  serial('id').primaryKey(),
  branch:              varchar('branch', { length: 100 }).notNull(),
  date:                date('date').notNull(),
  totalSubmissions:    integer('total_submissions').notNull().default(0),
  totalIncidents:      integer('total_incidents').notNull().default(0),
  totalResolved:       integer('total_resolved').notNull().default(0),
  avgProductScore:     decimal('avg_product_score', { precision: 3, scale: 1 }),
  avgServiceScore:     decimal('avg_service_score', { precision: 3, scale: 1 }),
  avgResolutionMins:   integer('avg_resolution_mins'),
  aiUsefulCount:       integer('ai_useful_count').notNull().default(0),
  aiGenericCount:      integer('ai_generic_count').notNull().default(0),
  aiNotUsefulCount:    integer('ai_not_useful_count').notNull().default(0),
  topIssueCategory:    varchar('top_issue_category', { length: 100 }),
},
(t) => ({ uniq: uniqueIndex('analytics_daily_branch_date').on(t.branch, t.date) })
);

export const issueTags = pgTable('issue_tags', {
  id:           serial('id').primaryKey(),
  submissionId: integer('submission_id').notNull()
                .references(() => submissions.id, { onDelete: 'cascade' }),
  tag:          varchar('tag', { length: 100 }).notNull(),
  autoTagged:   boolean('auto_tagged').notNull().default(true),
  createdAt:    timestamp('created_at', { withTimezone: true })
                .notNull().defaultNow(),
});
```

---

## 4. EXACT SURVEY QUESTIONS

Reproduce these exactly — same text, same order, same options.

Header:
"Queremos conocer tu opinión sobre nuestro servicio..."
"Te agradecemos de antemano tu opinión para permitirnos mejorar la experiencia
de nuestros clientes al visitarnos. Muchas Gracias!!!"

Q1 — "Restaurante al que nos suele visitar" [required · single select]
Options: Cartago | Escazú | Pinares de Curridabat | San Pedro | Tres Ríos

Q2 — "¿Con qué frecuencia nos visitas?" [required · single select]
Options: Varias veces por semana | 1 vez por semana | 1 vez cada quince días |
         1 vez al mes | Rara vez | Es mi primera vez

Q3 — "En una escala del 1 al 10, ¿Qué tan satisfecho quedó usted con la calidad
      de los productos solicitados?" [required · 10 large tappable number buttons]

Q4 — "En una escala del 1 al 10, ¿Qué tan satisfecho quedó usted con la calidez
      y cordialidad del trato recibido por parte de nuestros colaboradores?"
      [required · 10 large tappable number buttons]

Q5 — "¿El tiempo de espera de los productos solicitados lo considera aceptable?"
      [required · two large buttons: Sí / No]

Q6 — "¿Alguna sugerencia adicional que realizarías para mejorar tu experiencia
      a la hora de venir a comer a Bread House?" [required · open textarea]

Auto-captured from URL params (never shown to customer):
- branch → from ?branch=escazu
- table_number → from ?table=7
- submitted_at → server timestamp
- session_order → COUNT of submissions for same branch on same calendar day + 1

---

## 5. INCIDENT CLASSIFICATION LOGIC

```typescript
// backend/src/lib/classify.ts

export function isIncident(data: {
  scoreProduct: number;
  scoreService: number;
  waitAcceptable: boolean;
  suggestion: string;
}): boolean {
  const lowScore = data.scoreProduct <= 6 || data.scoreService <= 6;
  const waitIssue = data.waitAcceptable === false;
  const complaintKeywords = /mal|fría|frio|frío|tarde|error|incorrecto|problema|
    queja|horrible|pésimo|pesimo|sucio|grosero|lento|equivocado|crudo|duro/i;
  const hasComplaint = data.suggestion.length > 8 &&
    complaintKeywords.test(data.suggestion);

  return lowScore || waitIssue || hasComplaint;
}
```

Severity color (for admin dashboard):
- avg(scoreProduct, scoreService) 1.0–4.9 → RED    (#E5534B) + pulse animation
- avg 5.0–6.4                             → YELLOW (#F0C040)
- avg 6.5–7.9                             → AMBER  (#C8773A)
- avg 8.0–10                              → GREEN  (#4CAF7D)
- waitAcceptable = false                  → always add red "⏱ ESPERA" badge

---

## 6. PRIORITY SYSTEM

Sort all active incidents on staff dashboard by sessionOrder ASC.
sessionOrder = the order in which customers arrived at that branch that day.
Lower number = arrived earlier = higher priority.

Display as: "#1 PRIORIDAD", "#2 PRIORIDAD", etc.

When incident is resolved → remove from active queue immediately.
Move to collapsed "Resueltas hoy" section at bottom.

---

## 7. AI SOLUTION GENERATION (Anthropic API — runs at runtime, not build time)

```typescript
// backend/src/lib/ai-solutions.ts

import Anthropic from '@anthropic-ai/sdk';

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const SYSTEM_PROMPT = `Eres el asistente de resolución de incidencias de Bread House,
una cadena de restaurantes en Costa Rica. Tu rol es ayudar al personal de piso
y administradores — NO al cliente directamente.

Cuando recibes una queja, responde con exactamente tres secciones:

ACCIÓN INMEDIATA
Qué debe hacer el personal en los próximos 2 minutos. Máximo 2 oraciones.
Sé muy específico al problema reportado.

OPCIONES DE SOLUCIÓN
2 o 3 opciones concretas numeradas. Ejemplo:
1. Reemplazar el platillo sin costo.
2. Ofrecer postre de cortesía.
3. Aplicar descuento del 15% en la cuenta.

FRASE SUGERIDA
Una sola oración en español que el mesero puede decir al acercarse a la mesa.
Debe sonar humana y cálida, no robótica.

Reglas: sin asteriscos, sin markdown, texto limpio, español latinoamericano.
Bread House es una cadena en Costa Rica con sucursales en Cartago, Escazú,
Pinares de Curridabat, San Pedro y Tres Ríos. Sirven pizzas, hamburguesas
y platillos típicos costarricenses.`;

export async function generateSolution(submission: {
  branch: string;
  tableNumber: string | null;
  scoreProduct: number;
  scoreService: number;
  waitAcceptable: boolean;
  suggestion: string;
  minutesPending: number;
}) {
  const userMessage = `Sucursal: ${submission.branch}
Mesa: ${submission.tableNumber ?? 'No especificada'}
Calificación de productos: ${submission.scoreProduct}/10
Calificación de atención: ${submission.scoreService}/10
¿Tiempo de espera aceptable?: ${submission.waitAcceptable ? 'Sí' : 'No'}
Minutos sin resolución: ${submission.minutesPending}
Comentario del cliente: "${submission.suggestion}"

Genera la recomendación de resolución para el personal.`;

  const response = await client.messages.create({
    model: 'claude-sonnet-4-5',
    max_tokens: 400,
    system: SYSTEM_PROMPT,
    messages: [{ role: 'user', content: userMessage }],
  });

  const text = response.content[0].type === 'text' ? response.content[0].text : '';

  return {
    solutionText: text,
    modelUsed: 'claude-sonnet-4-5',
    promptTokens: response.usage.input_tokens,
    completionTokens: response.usage.output_tokens,
  };
}

// Auto-tagging: cheaper + faster call using Haiku
export async function generateTags(suggestion: string): Promise<string[]> {
  const validTags = ['comida_fria','orden_incorrecta','tiempo_espera',
    'trato_personal','limpieza','precio','ruido','porcion_pequena','otro'];

  const response = await client.messages.create({
    model: 'claude-haiku-3-5',
    max_tokens: 100,
    messages: [{
      role: 'user',
      content: `Given this restaurant complaint: "${suggestion}"
Return ONLY a JSON array of applicable tags from: ${JSON.stringify(validTags)}
Example: ["comida_fria","tiempo_espera"]
JSON only, no other text.`
    }],
  });

  const text = response.content[0].type === 'text' ? response.content[0].text.trim() : '[]';
  try {
    const tags = JSON.parse(text);
    return Array.isArray(tags) ? tags.filter(t => validTags.includes(t)) : ['otro'];
  } catch {
    return ['otro'];
  }
}
```

---

## 8. API ROUTES

```typescript
// All routes prefixed with /api

POST   /api/submissions
// Body: { branch, tableNumber, frequency, scoreProduct, scoreService,
//         waitAcceptable, suggestion }
// Action: validate → compute sessionOrder → save to submissions →
//         classify → if incident: generate AI solution + tags async →
//         return { id, isIncident }

GET    /api/incidents
// Query: ?branch=escazu (optional)
// Returns: active incidents (unresolved) sorted by sessionOrder ASC
// Each incident includes: submission data + aiSolution (if ready) + tags

GET    /api/incidents/:id
// Returns: full incident detail + aiSolution + tags + resolution (if exists)

POST   /api/resolutions
// Body: { submissionId, resolvedBy, resolutionNote }
// Action: save resolution → update analyticsDaily

POST   /api/ai-feedback
// Body: { aiSolutionId, submissionId, rating, staffComment, resolvedBy }
// rating: 'USEFUL' | 'GENERIC' | 'NOT_USEFUL' | 'PARTIALLY_USEFUL'
// Action: save feedback → update analyticsDaily ai counts

GET    /api/analytics/daily
// Query: ?branch=escazu&from=2026-05-01&to=2026-05-07
// Returns: array of analyticsDaily rows

GET    /api/analytics/issues
// Query: ?branch=all&days=30
// Returns: issue tags ranked by frequency

GET    /api/analytics/ai-performance
// Query: ?branch=all&days=30
// Returns: aggregated ai_feedback ratings

GET    /api/analytics/export
// Query: ?branch=escazu&from=2026-05-01&to=2026-05-07
// Returns: CSV download of all submissions + resolutions in range

GET    /api/admin/qr/:branch/:table
// Returns: PNG image of QR code encoding:
// https://[REPLIT_URL]/encuesta?branch={branch}&table={table}

GET    /api/health
// Returns: { status: 'ok', timestamp }
```

---

## 9. THREE VIEWS — UI SPECIFICATIONS

### VIEW 1: /encuesta (Customer Form)
Design: Warm, minimal, mobile-first. Light background.
Font: Lora (serif headings) + DM Sans (body) via Google Fonts
Colors: #FBF7F2 background, #C8773A amber accents, #1A1410 text

- Read ?branch and ?table from URL. Show badge: "Mesa 7 · Escazú"
- One question per screen. Progress bar: "2 de 6"
- Q3 + Q4: render as 10 large square number buttons in a 5x2 grid
- Q5: two large buttons "Sí ✓" and "No ✗"
- All fields required. Next button disabled until answered.
- Submit screen: spinner → thank you
  - No incident: "¡Gracias por tu opinión! Nos ayuda a mejorar."
  - Incident detected: "¡Gracias! Nuestro equipo estará con ustedes en breve
    para asegurarse de que todo esté perfecto." (never say "complaint")

### VIEW 2: /staff (Staff Dashboard)
Design: Dark, operational, tablet-optimized (1024px landscape).
Font: DM Mono (codes/labels) + DM Sans (body)
Colors: #0E0B08 bg, #C8773A amber, #E5534B red, #4CAF7D green, #F0C040 yellow

Password gate: on first load, ask for ADMIN_PASSWORD. Save in sessionStorage.

Layout:
- LEFT SIDEBAR (280px fixed):
  - "BREAD HOUSE STAFF" header
  - Branch filter dropdown (All | Cartago | Escazú | Pinares | San Pedro | Tres Ríos)
  - Stats strip: [Pendientes] [Resueltas hoy] [Score promedio]
  - Incident list (scrollable)
- RIGHT PANEL (flex):
  - Selected incident detail
  - Or empty state: "Selecciona una incidencia"

Incident card (in sidebar list):
- Priority badge: #1, #2, #3...
- Table + branch
- Time since submission (live-updating every 30s)
- Score badges: "Producto: 3/10" "Servicio: 5/10" in severity colors
- "⏱ ESPERA" red badge if waitAcceptable = false
- Issue tags as small chips
- Truncated suggestion (80 chars)
- Status dot: red pulse (pending) / green (resolved)

Detail panel (right):
- Full scores, all tags, full suggestion text
- AI Solution card (amber border):
  - Label: "🤖 Recomendación del sistema"
  - Loading skeleton while generating
  - Full solution text in 3 sections (ACCIÓN INMEDIATA / OPCIONES / FRASE SUGERIDA)
- Resolution form (only if pending):
  - Textarea: "¿Cómo se resolvió?"
  - Select: "Resuelto por" (Mesero / Supervisor / Gerente / Cocina)
  - Button: "Marcar como resuelto ✓"
- After resolve: show AI feedback rating buttons:
  - ✅ ÚTIL | ⚠️ GENÉRICA | ❌ NO ÚTIL | 🔶 PARCIAL
  - Optional comment field
  - "Guardar evaluación" button

Polling: TanStack Query refetch every 15 seconds on /api/incidents.
New incidents slide in from top with animation.

### VIEW 3: /admin (Management Analytics)
Design: Clean data dashboard, dark theme.
Font: Inter
Use recharts for all charts.

Password gate: same ADMIN_PASSWORD as /staff.

Sections:
1. TODAY'S SUMMARY (4 stat cards):
   Total encuestas | Incidencias | Resueltas | Score promedio
   Branch selector at top affects all cards.

2. INCIDENT TREND (LineChart):
   Incidents per day, last 30 days. Filter by branch.

3. TOP ISSUES (HorizontalBarChart):
   Issue tags ranked by frequency. Last 30 days.
   Show: "comida_fria (12) · tiempo_espera (8) · orden_incorrecta (5)"

4. AI PERFORMANCE (PieChart + summary):
   Distribution: ÚTIL / GENÉRICA / NO ÚTIL / PARCIAL
   Warning banner if NOT_USEFUL > 20%: "La IA requiere ajustes"

5. EXPORT:
   Date range picker (from/to)
   Branch selector
   "Descargar CSV" button → calls /api/analytics/export

### BONUS VIEW: /admin/qr (QR Generator)
Simple page:
- Select branch + enter table number
- Shows QR code preview
- Download PNG button
- Print layout: shows table number large + QR below

---

## 10. FILE STRUCTURE

```
breadhouse-encuestas/
├── .replit
├── CLAUDE.md
├── package.json
├── tsconfig.json
├── drizzle.config.ts
├── .env.example
├── README.md
│
├── backend/
│   ├── src/
│   │   ├── index.ts               ← Express app, middleware, route mounting
│   │   ├── routes/
│   │   │   ├── submissions.ts
│   │   │   ├── incidents.ts
│   │   │   ├── resolutions.ts
│   │   │   ├── analytics.ts
│   │   │   └── admin.ts
│   │   ├── lib/
│   │   │   ├── db.ts              ← Drizzle + Neon client
│   │   │   ├── classify.ts        ← Incident classification
│   │   │   ├── ai-solutions.ts    ← Anthropic SDK calls
│   │   │   ├── analytics.ts       ← Aggregation helpers
│   │   │   └── validators.ts      ← Zod schemas
│   │   └── schema/
│   │       └── index.ts           ← All 6 Drizzle table definitions
│   └── drizzle.config.ts
│
├── frontend/
│   ├── index.html
│   ├── vite.config.ts
│   └── src/
│       ├── main.tsx
│       ├── App.tsx                ← Wouter router
│       ├── pages/
│       │   ├── CustomerForm.tsx
│       │   ├── StaffDashboard.tsx
│       │   ├── AdminAnalytics.tsx
│       │   ├── QRGenerator.tsx
│       │   └── Login.tsx
│       ├── components/
│       │   ├── IncidentCard.tsx
│       │   ├── DetailPanel.tsx
│       │   ├── AISolutionCard.tsx
│       │   ├── AIFeedbackButtons.tsx
│       │   ├── StatsStrip.tsx
│       │   ├── IssueTagChips.tsx
│       │   └── charts/
│       │       ├── IncidentTrend.tsx
│       │       ├── TopIssues.tsx
│       │       └── AIPerformance.tsx
│       └── lib/
│           ├── api.ts             ← TanStack Query hooks
│           └── utils.ts
│
└── shared/
    └── types.ts                   ← Submission, Incident, Resolution, AISolution types
```

---

## 11. SEED DATA

After `npm run db:push`, seed the database with this data for demo purposes:

8 submissions across 3 branches, spread over the last 3 hours:

1. Escazú · Mesa 3 · sessionOrder 1 · scoreProduct 2 · scoreService 3
   waitAcceptable: false · suggestion: "La pizza llegó completamente fría y el queso estaba
   endurecido. Llevamos 40 minutos esperando y nadie nos ha dicho nada."
   isIncident: true · tags: [comida_fria, tiempo_espera]
   → AI solution pre-generated · NOT resolved (highest priority)

2. Escazú · Mesa 7 · sessionOrder 2 · scoreProduct 5 · scoreService 4
   waitAcceptable: false · suggestion: "El mesero fue poco amable cuando le pedimos la cuenta."
   isIncident: true · tags: [trato_personal]
   → AI solution pre-generated · NOT resolved

3. Cartago · Mesa 1 · sessionOrder 1 · scoreProduct 9 · scoreService 10
   waitAcceptable: true · suggestion: "Excelente servicio, volveremos pronto!"
   isIncident: false

4. Cartago · Mesa 4 · sessionOrder 2 · scoreProduct 3 · scoreService 6
   waitAcceptable: true · suggestion: "La hamburguesa llegó cruda por dentro."
   isIncident: true · tags: [comida_fria, orden_incorrecta]
   → AI solution pre-generated · RESOLVED (resolvedBy: Gerente,
     note: "Se reemplazó la hamburguesa sin costo y se ofreció postre de cortesía.")
   → AI feedback: USEFUL

5. San Pedro · Mesa 2 · sessionOrder 1 · scoreProduct 7 · scoreService 8
   waitAcceptable: true · suggestion: "Todo bien, solo que el local estaba un poco ruidoso."
   isIncident: false

6. Escazú · Mesa 12 · sessionOrder 3 · scoreProduct 8 · scoreService 9
   waitAcceptable: true · suggestion: "Muy buena experiencia, el gallo pinto estuvo delicioso."
   isIncident: false

7. Cartago · Mesa 6 · sessionOrder 3 · scoreProduct 4 · scoreService 7
   waitAcceptable: false · suggestion: "Pedí sin cebolla y llegó con cebolla. Ya es la segunda
   vez que pasa esto."
   isIncident: true · tags: [orden_incorrecta]
   → AI solution pre-generated · NOT resolved

8. San Pedro · Mesa 5 · sessionOrder 2 · scoreProduct 6 · scoreService 5
   waitAcceptable: false · suggestion: "El tiempo de espera fue excesivo para solo dos platos."
   isIncident: true · tags: [tiempo_espera]
   → AI solution pre-generated · RESOLVED (resolvedBy: Mesero,
     note: "Se disculpó con el cliente y se aplicó 10% de descuento.")
   → AI feedback: GENERIC

---

## 12. CLAUDE.md (generate this file in repo root)

Include:
1. What this project is — Bread House feedback + incident platform
2. Three-view architecture (customer / staff / management)
3. Three-layer data pipeline (submissions → incidents+resolutions → analytics)
4. Incident classification thresholds
5. Priority system: sessionOrder = arrival time = priority rank
6. Color coding rules for severity
7. How AI solutions work at RUNTIME (Anthropic API key in Replit Secrets,
   NOT a Replit Agent feature — runs 24/7 after deploy)
8. AI feedback loop — purpose and how to use ratings to improve prompt
9. All 6 DB tables and what each stores
10. How to run db:push to apply schema changes
11. How to add a new branch (update Q1 options in CustomerForm.tsx + add to
    branch filter in StaffDashboard.tsx)
12. How to change survey questions (CustomerForm.tsx + Zod validator + schema)
13. QR URL format: /encuesta?branch=escazu&table=7
14. Replit Secrets — which key does what
15. How to access the three views after deploy

---

## 13. SUCCESS CRITERIA

The build is complete when ALL of these are true:

✓ /encuesta loads on mobile, shows 6 exact questions, submits successfully
✓ Submission saves to Neon DB (submissions table) within 2 seconds
✓ Incident classified correctly (low scores / waitAcceptable=false / keywords)
✓ AI solution generates and saves within 5 seconds of incident submission
✓ /staff loads, shows password gate, then incident queue after login
✓ Incidents sorted by sessionOrder ASC (arrival order = priority)
✓ New incidents appear on /staff within 15 seconds (polling)
✓ Color coding matches severity thresholds
✓ Staff can resolve incident + rate AI solution in one flow
✓ AI feedback saves to DB
✓ /admin shows daily stats, trend chart, top issues, AI performance pie chart
✓ CSV export downloads correctly
✓ /admin/qr generates working QR codes
✓ App runs on Replit public URL with no errors in console
✓ ANTHROPIC_API_KEY in Replit Secrets — AI works in production after deploy

=======================================================================
END OF PROMPT v3.0 — REPLIT NATIVE
Platform: Bread House Costa Rica
Built by: Expertia AI · expertia.ai
CTO: Josué | CMO/CFO: Lucier
=======================================================================
