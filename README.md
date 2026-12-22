# SYNAPSE — AI-Powered Business Intelligence Platform

SYNAPSE transforms raw business datasets (CSV/Excel) into interactive KPI
dashboards, predictive forecasts, anomaly alerts, AI-generated recommendations
and exportable reports. An AI Data Analyst answers natural-language questions
using real metrics calculated by the backend — the AI never invents numbers.

**Stack:** React + Vite + Bootstrap 5 + Recharts + Redux Toolkit (frontend) ·
NestJS + TypeORM (backend) · Supabase PostgreSQL (database) ·
JWT authentication with bcrypt password hashing.

> Full design, database schema, API plan, roadmap and course-lab coverage:
> see [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Current status (core platform complete)

✅ Monorepo layout, professional graphite/teal business design system, landing page
✅ Register / login pages with real validation, loading and error states
✅ NestJS auth API: `POST /api/auth/register`, `POST /api/auth/login`,
   `GET /api/auth/me`, `GET /api/health`
✅ Protected dashboard with real KPI cards, revenue/category charts and top
   products, calculated from the selected uploaded dataset (honest empty
   state when no dataset exists — no fake KPI numbers)
✅ Workspaces API with a default workspace created automatically
✅ Dataset upload (CSV/XLSX, 10 MB): parsing, auto column mapping with
   manual override, data-quality summary (missing / duplicates / invalid),
   preview, list, select and delete
✅ Analytics API: overview, revenue series, products, categories, customers
   and moving-average trends, all ownership-checked with date filters
✅ Sample sales dataset (`sample-data/sample-sales.csv`, 259 rows)
✅ GitHub Actions CI workflow (builds frontend + backend)

✅ AI Data Analyst: natural-language questions classified deterministically
   to approved backend analytics functions; Gemini (backend-only key) explains
   only the computed evidence, with an honest template fallback when no key is
   configured or the API is unavailable. Chat history + chart suggestions.
✅ Forecasting: monthly revenue forecast (linear trend + exponential
   smoothing + moving average blend), confidence range, backtest MAPE,
   insufficient-data warning below 4 months.
✅ Anomaly detection: z-score + IQR over daily/monthly revenue, quantity,
   refunds and product-day sales, with severity and explanations.
✅ Recommendations: rule-based, evidence-backed actions (concentration,
   margin, retention, growth, anomalies, refunds, forecast, data quality).
✅ Reports & exports: executive/sales/revenue/products/forecast/AI-insights
   reports with history, CSV downloads (records/products/categories/revenue),
   and a printable report view (Print / Save as PDF).

✅ Premium interactive UI: dark slate-navy + cyan/aqua + subtle gold design system
   (template-inspired patterns — Mosaic-style dashboard, Lumen-style landing —
   implemented from scratch in Bootstrap/CSS, no template code) with 5 ocean accent themes
   (Settings, persisted via Redux Toolkit), collapsible sidebar, Ctrl+K
   command palette, live API health indicator, toast notifications,
   animated KPI counters/sparklines, date-range presets, chart/metric
   toggles, chat-style AI analyst with evidence panel, forecast what-if
   scenario slider, severity/priority filters + search, data-quality
   rings, skeleton loading, error/retry and empty states, designed 404.
   Every control is wired to real data or real UI state — no fake buttons.

✅ Five data-import methods: file upload, paste data (Excel/Sheets TSV/CSV),
   public Google Sheets link import (server-side, SSRF-guarded), one-click
   sample dataset, and manual sale entry (create or append), all through the
   same mapping/quality ingestion pipeline.
✅ Product features: dashboard live auto-refresh (30s polling, pauses when
   tab hidden), smart alert rules (revenue-drop % and anomaly severity,
   evaluated on real analytics), saved dashboard views, Excel (.xlsx)
   export alongside CSV/PDF, and rule-based RFM customer segmentation
   (Champions/Loyal/At-risk/New/Regular) from real customer data.

✅ Roles & activity: Admin / Analyst / Viewer with backend permission guards
   (role re-read from the database on every guarded request), role selection
   at registration, Admin user-management page, and an activity log
   (login, dataset import/delete, report generate/export, role changes).
   AI answers stream word by word over SSE with the same grounded evidence.
   Bootstrap: the first account ever created becomes Admin; if no Admin
   exists yet, a signed-in user can claim Admin once from Settings.
   Viewers are read-only (no create/edit/delete/generate/export/AI ask) but
   see every read page; a new Viewer is seeded once with a clearly labelled
   read-only sample dataset so no page is empty.
✅ Sign-in: email/password plus Continue with Google / GitHub (real OAuth
   authorization-code flow, same JWT; setup in docs/OAUTH-SETUP.md — buttons
   stay honestly disabled until client id/secret are in backend/.env).
   Amounts display in Rs by default; Rs/$/€/£ symbol can be switched in
   Settings or on the dashboard (symbol only, no conversion).

✅ WhatsApp sharing: smart alerts, anomalies, recommendations, AI insights
   and report summaries can be shared to WhatsApp via wa.me deep links with
   a prefilled message (set your number with country code in Settings).
   This opens WhatsApp and the user presses send — automatic sending would
   require the WhatsApp Business API, which is not connected.

🔜 Remaining: deployment (needs hosting accounts), scheduled email reports, voice
analyst, comments, private Supabase Storage for original
uploaded files, REST API/database connectors, PowerPoint export.

## Prerequisites

- Node.js 20+ and npm
- A Supabase account/project (free tier is fine) — for the PostgreSQL database
- Git

## 1. Set up Supabase (database)

1. Create a project at [supabase.com](https://supabase.com).
2. In your project: **Project Settings → Database → Connection string**,
   copy the **URI** (it looks like
   `postgresql://postgres:[YOUR-PASSWORD]@db.xxxx.supabase.co:5432/postgres`).
3. Keep that URI secret — it goes only in `backend/.env` (next step).

## 2. Configure environment variables

Backend — copy the example and fill in your own values:

```bash
cp backend/.env.example backend/.env
```

| Variable | Meaning |
| --- | --- |
| `DATABASE_URL` | Your Supabase PostgreSQL connection URI (secret) |
| `DATABASE_SYNCHRONIZE` | `true` only for first local setup so TypeORM creates the tables (`users`, `workspaces`, `workspace_members`, `datasets`, `data_records`, `ai_conversations`, `ai_messages`, `forecasts`, `anomalies`, `recommendations`, `reports`); set back to `false` afterwards. **If you already ran an earlier phase, set it to `true` for one start again so the new insight tables are created, then back to `false`.** |
| `DATABASE_SSL` | `true` for Supabase |
| `JWT_SECRET` | A long random string you generate locally (secret) |
| `JWT_EXPIRES_IN` | Token lifetime, e.g. `7d` |
| `FRONTEND_URL` | `http://localhost:5173` for local development |
| `GEMINI_API_KEY` | Google Gemini key for the AI Data Analyst; backend only, never in the frontend. Without it, answers use a clearly-labelled template built from the same computed evidence |
| `GEMINI_MODEL` | Optional Gemini model override (default `gemini-2.5-flash`) |
| `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` | Optional, for the later private-Storage phase; service-role key is a server secret |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Optional Google OAuth (see docs/OAUTH-SETUP.md); backend only |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | Optional GitHub OAuth (see docs/OAUTH-SETUP.md); backend only |
| `OAUTH_REDIRECT_BASE` | OAuth callback base, e.g. `http://localhost:3000/api/auth/oauth` |

Frontend — only needed if the backend runs somewhere other than
`http://localhost:3000`:

```bash
cp frontend/.env.example frontend/.env.local
# VITE_API_URL=http://localhost:3000/api
```

**Never commit `.env` files or share secrets in chat/screenshots.**
`.gitignore` already excludes them.

## 3. Install and run

Backend (terminal 1):

```bash
cd backend
npm install
npm run start:dev
# API: http://localhost:3000/api   Health: http://localhost:3000/api/health
```

Frontend (terminal 2):

```bash
cd frontend
npm install
npm run dev
# App: http://localhost:5173
```

Then open the app, create an account on **Register**, and you will land on the
protected dashboard. First run tip: set `DATABASE_SYNCHRONIZE=true` in
`backend/.env` before the first backend start so the `users` table is created,
then set it back to `false`.

Production builds:

```bash
cd backend && npm run build && npm run start:prod
cd frontend && npm run build && npm run preview
```

## 4. Test the auth API (curl / Postman)

```bash
# Health check
curl http://localhost:3000/api/health

# Register
curl -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"name":"Mahnoor","email":"mahnoor@example.com","password":"strong-password"}'

# Login (returns { accessToken, user })
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"mahnoor@example.com","password":"strong-password"}'

# Current user (replace <TOKEN> with the accessToken from login/register)
curl http://localhost:3000/api/auth/me \
  -H "Authorization: Bearer <TOKEN>"
```

In Postman: create the same requests, put the token under
**Authorization → Bearer Token** for `/api/auth/me`, and check that invalid
input returns `400` with validation messages, wrong passwords return `401`,
and duplicate emails return `409`.


## 5. Test dataset upload and analytics

With both servers running and an account registered:

1. Open **Data Management** in the app, upload
   `sample-data/sample-sales.csv`, and check the quality summary
   (259 rows, 3 missing values, 2 duplicate rows, 1 invalid row).
2. Open **Dashboard** — KPI cards, revenue trend, category chart and top
   products are calculated from that uploaded dataset. Try the date-range
   filter (for example 2026-10-01 to 2026-12-31).

Or with curl (replace `<TOKEN>` and `<DATASET_ID>`):

```bash
curl -X POST http://localhost:3000/api/datasets/upload \
  -H "Authorization: Bearer <TOKEN>" \
  -F "file=@sample-data/sample-sales.csv"

curl "http://localhost:3000/api/analytics/overview?datasetId=<DATASET_ID>" \
  -H "Authorization: Bearer <TOKEN>"
```

Other endpoints: `POST/GET /api/workspaces`, `GET /api/datasets`,
`GET /api/datasets/:id`, `GET /api/datasets/:id/preview`,
`DELETE /api/datasets/:id`, and `GET /api/analytics/revenue|products|categories|customers|trends`
(each takes `datasetId` plus optional `startDate`/`endDate`).
Uploaded files are parsed in memory and not kept on disk; storing originals
in private Supabase Storage is a later phase.

Backend smoke test (no database needed — parsing, mapping, quality summary
and analytics against the sample CSV):

```bash
cd backend && npm run test:smoke
```

## Project structure

```text
synapse/
  frontend/     React + Vite app (pages, components, context, services, styles)
  backend/      NestJS API (auth, users, workspaces, datasets, analytics, insights, common)
  sample-data/  sample-sales.csv + generator + data-quality notes
  docs/         ARCHITECTURE.md — design, schema, API plan, roadmap, lab coverage
  .github/      CI workflow
```

## Security notes

- Passwords are hashed with bcrypt; only hashes are stored, and the hash
  column is excluded from normal queries.
- The frontend stores the JWT in `localStorage`. That is acceptable for this
  student project, but a production app should prefer httpOnly cookies with
  CSRF protection.
- All secrets stay in `backend/.env`. The Gemini key must never be placed in
  frontend code or `VITE_*` variables.
- The AI analyst only receives results from approved backend analytics
  functions — no direct database access, no arbitrary SQL, and it is
  instructed to cite only the computed evidence numbers.

## Sample data

`sample-data/sample-sales.csv` contains six months of sample sales data with a
growth trend plus a few intentional anomalies, duplicates and missing values
for cleaning/anomaly demos. See `sample-data/README.md`.


## 6. Test the insight modules

Upload `sample-data/sample-sales.csv` first (step 5), keep it selected, then:

- **AI Data Analyst** (`/ai`): ask "What is my total revenue and profit?",
  "Which product generated the highest revenue?", "What are the expected
  sales next month?", "Are there any unusual sales patterns or refunds?".
  Each answer shows whether Gemini explained the backend evidence or the
  no-AI template fallback was used. Conversations are saved in chat history.
- **Forecasting** (`/forecast`): choose a horizon (e.g. 3 months) and
  generate. Expect Jan–Mar 2027 estimates with a confidence band, model info
  and a backtest MAPE. The Nov 2026 spike makes the range wide — that is
  honest uncertainty, not a bug.
- **Anomalies** (`/anomalies`): expect the 2026-11-18 revenue/quantity spike
  and the 2026-10-09 refund cluster near the top. Filter by severity/metric
  and click an anomaly for its explanation.
- **Recommendations** (`/recommendations`): generate and check the evidence
  chips on each card (e.g. Standing Desk revenue concentration, refunds,
  repeat-customer rate).
- **Reports** (`/reports`): generate an executive report, open it from
  history, use **Print / Save as PDF**, and download each CSV export kind.

API equivalents (Bearer token required; replace `<DATASET_ID>`):

```bash
curl -X POST http://localhost:3000/api/ai/ask -H "Authorization: Bearer <TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{"datasetId":"<DATASET_ID>","question":"Which product generated the highest revenue?"}'
curl -X POST http://localhost:3000/api/forecast/generate -H "Authorization: Bearer <TOKEN>" \
  -H "Content-Type: application/json" -d '{"datasetId":"<DATASET_ID>","horizonMonths":3}'
curl "http://localhost:3000/api/anomalies?datasetId=<DATASET_ID>" -H "Authorization: Bearer <TOKEN>"
curl -X POST http://localhost:3000/api/recommendations/generate -H "Authorization: Bearer <TOKEN>" \
  -H "Content-Type: application/json" -d '{"datasetId":"<DATASET_ID>"}'
curl -X POST http://localhost:3000/api/reports/generate -H "Authorization: Bearer <TOKEN>" \
  -H "Content-Type: application/json" -d '{"datasetId":"<DATASET_ID>","type":"executive"}'
curl "http://localhost:3000/api/reports/export/csv?datasetId=<DATASET_ID>&kind=products" \
  -H "Authorization: Bearer <TOKEN>" -o products.csv
```

The backend smoke test also covers forecasting, anomaly detection,
recommendations and the AI no-key fallback against the sample CSV:
`cd backend && npm run test:smoke`.
