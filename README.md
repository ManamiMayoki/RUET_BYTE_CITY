# Byte City: Night Watch — Real-Time Fraud Rule Engine

Full-stack solution for the **RUET CSE Fest 2K27 · BYTECITY AI Hackathon (Mission 01: Night Watch)** challenge.

Night Watch is a real-time banking fraud decision engine and interactive operations workspace that parses natural-English fraud rules into executable ASTs, restores out-of-order event streams, enforces real-time ledger & hold mechanics across concurrent sessions, and provides full CRUD management through a bilingual (**English / বাংলা**) web interface.

### Live Deployment
- **Frontend (Vercel):** https://ruet-byte-city.vercel.app
- **Backend REST API (Render):** https://ruet-byte-city.onrender.com/api
- **Backend Engine Endpoints (`/health`, `/decide`):** https://ruet-byte-city.onrender.com/health · https://ruet-byte-city.onrender.com/decide

---

## Key Capabilities

### Competition Engine (`GET /health`, `POST /decide`)
- **Deterministic Natural-English Rule Compiler (`server/src/services/ruleCompiler.js`):** Compiles spoken-English rules following `Night_Watch_Rule_Language.pdf` (§1.7 & §2) in `< 2 ms` with zero external API latency, supporting `all`/`any`/`not` nesting, priority + Unicode code-point tie-breaking, strict JSON type annotations, Unicode NFC case-insensitive `contains_any`, and `__unknown__:*` handling for undefined facts/windows.
- **Facts & Feature Engine (`server/src/services/featureEngine.js`):** Computes all **8 built-in facts** (`account.balance`, `txn.hour`, `txn.geo_is_home`, `txn.amount_pct_of_monthly_avg`, `counterparty.is_new`, `counterparty.first_seen_days`, `counterparty.confirmed_fraud`, `counterparty.mins_since_beneficiary_add`) and **49 keyword-table features** (`f.*`) using exact inclusive `[t - W, t]` Dhaka-time windows, `BigInt` safe >32-bit math, and strict `facts` output filtering.
- **Stateful Per-Session Pipeline (`server/src/services/nightWatchEngine.js`):**
  - Isolated state per `session_id` with sequential `seq` ordering and out-of-order buffering.
  - Configurable `gap_timeout_ms` skip handling (`409 STALE_SEQ` on late arrivals of dropped slots).
  - Canonical payload comparison for idempotent duplicate replay and `409 PAYLOAD_MISMATCH`.
  - Exact 7-step decision pipeline: Money-in (`SALARY_CREDIT`, `REMITTANCE_IN`) → Frozen account check (`ACCOUNT_FROZEN`) → Balance check (`INSUFFICIENT_FUNDS`) → Rule evaluation → Dhaka-hour `hold_capacity_per_hour` (`HOLD_CAPACITY_EXCEEDED`) → Permanent `FREEZE` → Ledger update (`INTERNAL` transfer credit, `ANALYST_VERDICT` release/capture, `confirmed_fraud` propagation).
  - Strict validation (`400`: `MALFORMED_JSON`, `MISSING_FIELD`, `INVALID_FIELD`, `UNKNOWN_TYPE`, `UNKNOWN_SESSION`, `UNKNOWN_ACCOUNT`) and compilation error handling (`422 COMPILATION_FAILED`).

### Full-Stack Workspace (`client/` + `/api/*`)
- **Strict MVC Backend (`server/src/`):** Modular `models/`, `controllers/`, `routes/`, `middleware/`, `services/`, `utils/`, and `config/` backed by atomic JSON persistence (`JsonDatabase`).
- **Bilingual Dashboard (`client/`):** React + Vite interface with live **EN / বাংলা** switching, GSAP transitions, an interactive **How to Use** guide, and four dedicated workspaces:
  1. **Night 0 & Scenarios:** One-click replay & field-by-field verifier for `problem_set/Night_Watch_Night_0.json` (`P-03`) plus custom scenario CRUD.
  2. **Live Nights & Ledger:** Create/edit/delete sessions, push live `RULES_UPDATE`, monitor account balances/freezes, resolve open holds (`LEGIT` / `FRAUD`), and dispatch preset or custom events.
  3. **Ruleset Studio:** Full CRUD for natural-English rulesets, live **Compile Preview** AST inspector, and §2 Keyword Table reference.
  4. **Raw `/decide` Sandbox:** Direct payload tester for `POST /decide` (including `400`, `409`, and `422` cases).

---

## Repository Structure

```text
.
├── .github/workflows/          # CI/CD pipelines (development.yml, release.yml, production.yml)
├── client/                     # React + Vite frontend (Vercel-ready + Nginx Dockerfile)
│   ├── src/
│   │   ├── components/         # UI badges & sidebar navigation
│   │   ├── hooks/              # Live polling & API state hook
│   │   ├── i18n/               # English & Bangla (বাংলা) translations
│   │   ├── pages/              # Scenarios, Sessions, Rulesets, API Sandbox
│   │   ├── services/           # REST client with VITE_API_URL & local/Docker auto-detection
│   │   └── styles/             # Application stylesheet
│   ├── Dockerfile
│   └── vercel.json
├── postman/                    # Postman collection, environments & Newman CI runner
│   ├── Night_Watch.postman_collection.json
│   ├── Night_Watch_CI.postman_environment.json
│   ├── Night_Watch_Local.postman_environment.json
│   ├── Night_Watch_Production.postman_environment.json
│   └── run-newman.js
├── problem_set/                # Official problem specs and Night 0 fixture
│   ├── Night_Watch_Night_0.json
│   ├── Night_Watch_Problem_Statement.pdf
│   └── Night_Watch_Rule_Language.pdf
├── server/                     # Node.js / Express MVC backend (Render-ready + Dockerfile)
│   ├── src/
│   │   ├── config/             # Env config, atomic JsonDatabase, Night 0 & starter seeds
│   │   ├── controllers/        # /decide, rulesets, sessions, scenarios handlers
│   │   ├── middleware/         # Request logging & error handling (400 MALFORMED_JSON, etc.)
│   │   ├── models/             # EventValidator, RulesetModel, SessionModel, ScenarioModel
│   │   ├── routes/             # Modular Express routers
│   │   ├── services/           # RuleCompiler, FeatureEngine, RuleEvaluator, NightWatchEngine, ScenarioRunner
│   │   └── utils/              # Dhaka time parser & canonical JSON utilities
│   ├── tests/                  # Unit & HTTP integration test suites
│   ├── Dockerfile
│   └── eslint.config.js
├── docker-compose.yml
└── render.yaml
```

---

## Quick Start

### Prerequisites
- **Node.js 20+** and **npm**
- **Docker & Docker Compose** (optional, for containerized run)

### 1. Run Locally (Development)

**Terminal 1 — Backend (`http://localhost:5000`):**
```bash
cd server
npm ci
npm start
```

**Terminal 2 — Frontend (`http://localhost:5173`):**
```bash
cd client
npm ci
npm run dev
```

Vite proxies `/api`, `/health`, and `/decide` directly to `http://localhost:5000` during local development.

### 2. Run with Docker Compose

```bash
docker compose up --build
```
- Frontend: `http://localhost:3000`
- Backend API: `http://localhost:5000`

---

## API Overview

### Competition Endpoints
| Method | Path | Purpose |
|---|---|---|
| `GET` | `/health` | Returns `{"status":"ok"}` (`200 OK`) |
| `POST` | `/decide` | Processes one Night Watch event synchronously (`200`, `400`, `409`, `422`) |

### Workspace & CRUD Endpoints (`/api`)
- **Night 0 & Scenarios:** `GET /api/night0`, `POST /api/night0/run`, `GET/POST /api/scenarios`, `GET/PUT/PATCH/DELETE /api/scenarios/:id`, `POST /api/scenarios/:id/run`
- **Sessions:** `GET/POST /api/sessions`, `GET/PUT/PATCH/DELETE /api/sessions/:id`, `POST /api/sessions/:id/events`
- **Rulesets & Compiler:** `GET/POST /api/rulesets`, `GET/PUT/PATCH/DELETE /api/rulesets/:id`, `POST /api/rulesets/compile`, `GET /api/keywords`
- **Diagnostics:** `GET /api/health`

---

## Testing & Verification

### Unit & Integration Suite (Backend)
```bash
cd server
npm run lint
npm test
```
Covers rule compilation (`ruleCompiler.test.js`), engine pipeline / concurrency / out-of-order / validation (`engine.test.js`), built-in facts & feature edge cases (`features.test.js`), and REST CRUD endpoints (`crudApi.test.js`).

### Postman & Newman Suite (Problem Set Night 0 + Full API)
```bash
cd server
npm run test:postman
```
`postman/run-newman.js` performs two automated stages:
1. Directly replays `problem_set/Night_Watch_Night_0.json` (`P-03`) over HTTP `POST /decide` including the concurrent `[4, 3]` out-of-order wave (`7/7` deliveries).
2. Runs `postman/Night_Watch.postman_collection.json` via **Newman** (**50 requests, 54 assertions**) covering Night 0, the 7-step bank mechanics pipeline, `gap_timeout_ms` / `STALE_SEQ`, idempotency / `PAYLOAD_MISMATCH`, all `400` validation codes, `422 COMPILATION_FAILED`, and full REST CRUD.

To test against a deployed environment in Postman Desktop, import `postman/Night_Watch.postman_collection.json` alongside `postman/Night_Watch_Local.postman_environment.json` or `postman/Night_Watch_Production.postman_environment.json`.

---

## Branching, CI/CD & Deployment

| Branch | Role | Automated GitHub Workflow |
|---|---|---|
| `development` | Active development & feature work | ESLint, Node unit/integration tests, Newman + Night 0 suite, Vite build |
| `release` | Pre-production staging verification | Full test & Newman suite, live `/health` + `/api/night0/run` staging smoke check, Vite build |
| `production` | Live deployment branch | Full backend & Newman verification, Vite build, `docker compose build`, optional Render/Vercel deploy hooks |

### Deploying to Render (Backend) & Vercel (Frontend)
- **Render:** Live at `https://ruet-byte-city.onrender.com` (REST CRUD at `https://ruet-byte-city.onrender.com/api`). Configured via `render.yaml` (`rootDir: server`, `buildCommand: npm ci --omit=dev`, `startCommand: node src/server.js`, `healthCheckPath: /health`) linked to the `production` branch.
- **Vercel:** Live at `https://ruet-byte-city.vercel.app`. Connect the repository with **Root Directory** set to `client` (configured via `client/vercel.json`) tracking the `production` branch, and set environment variable:
  ```env
  VITE_API_URL=https://ruet-byte-city.onrender.com
  ```
- **GitHub Actions Optional Secrets & Variables:**
  - `POSTMAN_ENV_JSON` (Secret) or commit `postman/custom.postman_environment.json` to run Newman with your custom Postman environment.
  - `API_BASE_URL` (Variable) for post-deploy live verification on `production`.
  - `RENDER_DEPLOY_HOOK_URL`, `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` (Secrets) if triggering deploys directly from `production.yml`.
