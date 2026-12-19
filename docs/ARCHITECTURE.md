# SYNAPSE — Architecture

**SYNAPSE** is an AI-powered business intelligence, predictive analytics and
decision-support platform. Users upload CSV/Excel business datasets; the system
cleans and maps the data, calculates KPIs and charts, answers natural-language
questions through an AI analyst grounded in backend-calculated metrics, and
produces forecasts, anomaly alerts, recommendations and exportable reports.

Stack decision (approved 2026-12-12): **React + Vite frontend, NestJS backend,
Supabase PostgreSQL database** — chosen to match the Air University course labs
(NestJS, DTO validation, guards/pipes, TypeORM/PostgreSQL). No MongoDB/Mongoose,
no Express application code.

## System overview

```text
Browser (React + Vite + Bootstrap + Recharts)
        |  HTTPS / JSON, JWT Bearer token
        v
NestJS API  (/api/*)
  auth · users · workspaces · datasets · analytics · ai
  forecasting · anomalies · recommendations · reports
  notifications · activity-logs
        |                         |
        v                         v
Supabase PostgreSQL        Supabase Storage (private bucket,
(TypeORM entities)          uploaded CSV/Excel files)
        |
        v
AI provider API (backend only; key in backend .env)
  AI receives results from approved backend analytics
  functions — it never queries the database directly
  and never invents official metrics.
```

## Folder structure

```text
synapse/
  frontend/
    src/
      components/   reusable UI (Brand, ProtectedRoute, charts, cards…)
      pages/        Landing, Login, Register, Dashboard, Datasets, AI Analyst…
      layouts/      dashboard shell / sidebar layout (next phase)
      context/      AuthContext (session), later workspace/dataset context
      services/     axios API layer (api.js, authService.js, …)
      hooks/        custom hooks
      utils/        formatting helpers
      styles/       design system (index.css)
  backend/
    src/
      auth/         register/login/me, JWT guard, DTOs        [built]
      users/        User entity + service                     [built]
      common/       global exception filter                   [built]
      config/       env configuration
      database/     TypeORM / migration setup
      workspaces/   workspace CRUD + membership               [built]
      datasets/     upload, parsing, mapping, cleaning        [built]
      analytics/    KPI engine, aggregations, trends          [built]
      insights/     AI analyst, forecasting, anomalies,
                    recommendations, reports (one module,
                    pure engines + entities + controllers)  [built]
      notifications/ in-app notifications                     [planned]
      activity-logs/ audit trail                              [planned]
  sample-data/      sample-sales.csv + generator + notes      [built]
  docs/             this file
  .github/workflows/ CI (build frontend + backend)
```

## Database design (Supabase PostgreSQL via TypeORM)

All tables use UUID primary keys and `created_at` / `updated_at` timestamps.
Ownership rule: a user can only access rows belonging to workspaces they are a
member of; every service enforces this check (plus Supabase RLS/storage policies
as defence in depth where applicable).

| Table | Purpose | Key columns / relationships |
| --- | --- | --- |
| `users` **[built]** | Accounts | `id`, `name`, `email` (unique), `password_hash` (bcrypt, `select:false`), `role` (admin/analyst/viewer) |
| `workspaces` **[built]** | Business workspaces | `id`, `name`, `owner_id → users.id`, `description` |
| `workspace_members` **[built]** | Membership + roles | `workspace_id → workspaces.id`, `user_id → users.id`, `role`; unique (workspace, user) |
| `datasets` **[built]** | Uploaded files | `id`, `workspace_id`, `uploaded_by → users.id`, `name`, `file_name`, `storage_path`, `status` (processing/ready/failed), `column_mapping` (JSONB), `row_count`, `quality_summary` (JSONB) |
| `data_records` **[built]** | Cleaned rows | `id`, `dataset_id → datasets.id`, `row_index`, normalized fields (`order_date`, `product`, `category`, `quantity`, `unit_price`, `revenue`, `cost`, `profit`, `customer_id`, `region`, `payment_status`), `raw_data` (JSONB original row); indexes on `dataset_id`, `order_date`, `product`, `category` |
| `analytics_results` | Cached KPI computations | `id`, `dataset_id`, `metric_type`, `filters` (JSONB), `result` (JSONB), `computed_at` |
| `ai_conversations` **[built]** | AI analyst chats | `id`, `workspace_id`, `dataset_id`, `user_id`, `title` |
| `ai_messages` **[built]** | Chat messages | `id`, `conversation_id → ai_conversations.id`, `role` (user/assistant), `content`, `source_metrics` (JSONB references to backend results) |
| `forecasts` **[built]** | Forecast runs | `id`, `dataset_id`, `metric`, `method`, `horizon`, `historical` (JSONB), `predicted` (JSONB), `confidence` (JSONB), `model_info` (JSONB) |
| `anomalies` **[built]** | Detected anomalies | `id`, `dataset_id`, `metric`, `period`, `observed_value`, `expected_range` (JSONB), `severity`, `method`, `explanation` |
| `recommendations` **[built]** | Generated suggestions | `id`, `dataset_id`, `title`, `description`, `priority`, `supporting_metrics` (JSONB), `suggested_action`, `status` |
| `reports` **[built]** | Generated reports | `id`, `workspace_id`, `dataset_id`, `type`, `title`, `format` (csv/pdf), `storage_path`, `generated_by` |
| `notifications` | In-app notifications | `id`, `user_id`, `type`, `title`, `message`, `is_read` |
| `activity_logs` | Audit trail | `id`, `workspace_id`, `user_id`, `action`, `entity_type`, `entity_id`, `metadata` (JSONB) |

Notes:

- Large datasets are stored as individual `data_records` rows (paginated),
  never as one giant document/JSON blob.
- `DATABASE_SYNCHRONIZE=false` by default; schema changes go through TypeORM
  migrations. It may be set to `true` once for first local setup.
- Secrets (`DATABASE_URL`, `JWT_SECRET`, AI key) live only in `backend/.env`.

## API endpoint plan

Base path `/api`. Auth: `Authorization: Bearer <JWT>` on protected routes.
Consistent error shape: `{ statusCode, message, path, timestamp }`.

```text
GET    /api/health                              [built]
POST   /api/auth/register                       [built]
POST   /api/auth/login                          [built]
GET    /api/auth/me                             [built]
POST   /api/auth/logout                         [planned — client discards token]

POST   /api/workspaces                          [built]
GET    /api/workspaces
GET    /api/workspaces/:id
PATCH  /api/workspaces/:id
DELETE /api/workspaces/:id

POST   /api/datasets/upload                     [built]
GET    /api/datasets
GET    /api/datasets/:id
GET    /api/datasets/:id/preview
DELETE /api/datasets/:id

GET    /api/analytics/overview                  [built]
GET    /api/analytics/revenue
GET    /api/analytics/products
GET    /api/analytics/customers
GET    /api/analytics/trends

POST   /api/ai/ask                              [built]
GET    /api/ai/history
GET    /api/ai/conversations/:id

POST   /api/forecast/generate                   [built]
GET    /api/forecast/:datasetId

GET    /api/anomalies                           [built]
GET    /api/anomalies/:id

GET    /api/recommendations                     [built]
POST   /api/recommendations/generate

POST   /api/reports/generate                    [built]
GET    /api/reports
GET    /api/reports/:id
GET    /api/reports/export/csv?datasetId=&kind=records|products|categories|revenue
```

## AI analyst design (guardrails)

1. The user asks a natural-language question about a selected dataset.
2. The backend identifies intent and calls **approved analytics functions**
   (overview, product performance, trend comparison, forecast, …) with
   validated parameters. No arbitrary SQL, no unrestricted DB access.
3. Calculated results + the question go to the AI provider with a structured
   prompt; the AI explains and recommends based only on those results.
4. Responses are validated, stored in `ai_messages` with `source_metrics`,
   and shown with loading/error states. Rate limits and token caps apply.
5. If no AI key is configured (or Gemini fails), the analyst answers with a
   deterministic template built from the same computed evidence and labels it
   as generated without AI. Intent classification is keyword/pattern based
   (`backend/src/insights/ai-analyst.ts`); Gemini is called over REST with
   `GEMINI_API_KEY` (backend only) and `GEMINI_MODEL` (default
   `gemini-2.5-flash`). Structured chart suggestions travel with the answer
   and are rendered with Recharts.

## 3-day roadmap (from 2026-12-12; submission ≈ 2026-12-15)

- **Day 1 — Foundation + data:** repo/monorepo, design system, landing page,
  auth (register/login/me, JWT guard), Supabase connection, workspace basics,
  dataset upload (CSV/Excel), parsing, preview, column mapping, cleaning
  summary. *(This delivery: foundation + auth + landing/dashboard shell.)*
- **Day 2 — Intelligence:** analytics engine + executive dashboard (KPIs,
  Recharts), AI data analyst over approved functions, forecasting
  (moving average / exponential smoothing), anomaly detection (z-score/IQR),
  recommendation engine.
- **Day 3 — Finish:** reports + CSV/PDF export, notifications/activity history,
  profile/settings, testing (Postman + manual flows), design polish, sample
  dataset demo, README, deployment (frontend + backend + Supabase), final check.

## Course lab coverage

| Lab | Topic | Where it appears in SYNAPSE |
| --- | --- | --- |
| 01 | HTML5, CSS3, Bootstrap grid/components, Git/GitHub | Semantic pages, Bootstrap layout/components, Git repo + commits |
| 02 | Advanced CSS, Flexbox, positioning, pseudo-elements, filters, Bootstrap flex utilities | Custom design system (`frontend/src/styles/index.css`), glass cards, gradients, responsive sidebar |
| 03 | JS fundamentals, variables, hoisting, objects, conditions, operators | Frontend JavaScript throughout |
| 04 | Loops, arrays/methods, functions, ES6 classes/arrow/destructuring/ternary | Data transformations, chart data shaping, component logic |
| 05 | Spread/rest, modules, callbacks, promises, async/await | ES modules, axios service layer, async auth/upload flows |
| 06 | DOM selection/manipulation, events, form validation, dynamic updates | React forms with validation, controlled inputs, dynamic dashboard states |
| 07 | Node modules, file read/write, REST APIs, Postman | NestJS API, file upload/processing phase, Postman testing guide in README |
| 08 | NestJS DI (services/providers), DTOs + ValidationPipe | Auth/users modules, `RegisterDto`/`LoginDto`, global `ValidationPipe` |
| 09 | Security, input validation, authentication/authorization, middleware, guards, pipes | bcrypt hashing, JWT `JwtAuthGuard`, role field, validation pipe, ownership checks |
| 10 | PostgreSQL, TypeORM entities/relations/repositories, NestJS + PostgreSQL | Supabase PostgreSQL via TypeORM, `User` entity (more entities per phase) |
| 11 | React setup, JSX, functional components, props, styling | Vite + React app, component structure |
| 12 | Component state, reusable components, external API in React | `useState` forms, reusable Brand/cards, axios calls to backend |
| 13 | Hooks (useState/useEffect/useMemo/useRef), custom hooks, Context API | `AuthContext`, `useAuth`, effect-based session restore + health check |
| 14 | Redux, forms/controlled components, React Router | React Router routes; controlled auth forms. Redux Toolkit store (`frontend/src/store`) holds UI state — accent theme, density, sidebar, toasts — persisted to localStorage; Context covers auth + selected dataset |
| 15 | Routes/links, frontend↔backend REST, Agile, CI/CD GitHub Actions | Full REST integration, sprint-style phases, `.github/workflows/ci.yml` |

## Current status

Built: monorepo, design system, landing page, register/login, NestJS auth
(JWT + bcrypt + DTO validation), workspaces with default-workspace creation,
dataset upload (CSV/XLSX parsing, auto column mapping with override,
data-quality summary, preview/list/delete), analytics engine (overview,
revenue, products, categories, customers, trends), executive dashboard,
AI Data Analyst (deterministic intent routing to approved analytics
functions, Gemini explanation of computed evidence with honest no-key
template fallback, persisted conversations/messages, chart suggestions),
forecasting (trend + exponential smoothing + moving-average blend,
confidence range, backtest MAPE, insufficient-data warning), anomaly
detection (z-score + IQR; regenerating replaces the previous run),
rule-based evidence-backed recommendations, and reports (six report types,
history, CSV exports, printable Print/Save-as-PDF view). Sidebar routes:
Dashboard, Data Management, AI Analyst, Forecasting, Anomalies,
Recommendations, Reports — all real protected pages, no fake buttons.

Verification: backend and frontend production builds pass; the no-database
smoke test (`backend: npm run test:smoke`) covers parsing/mapping/quality/
analytics plus forecasting (future months + confidence range), anomaly
detection (2026-11-18 spike and 2026-10-09 refund cluster), recommendations
(evidence metrics on every card), AI intent classification and the no-key
fallback answer citing computed revenue.

Not yet verified live: end-to-end against Mahnoor's Supabase project and her
Gemini key (credentials stay in her own `backend/.env`, by design). On first
run with the new tables, set `DATABASE_SYNCHRONIZE=true` for one backend
start, then back to `false`.

Remaining: deployment (frontend + backend), private Supabase Storage for
original uploaded files, notifications/activity log, profile/settings,
final design polish. Note: the GitHub repo `mahnooorarain/synapse` exists
(public); Muse's GitHub integration currently gets 403 on git tree
creation, so pushing is blocked by an external permission issue, not by the
code — delivery is via zip/local copy until that is resolved.
