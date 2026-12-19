# Centsible — Project Plan

_Last updated: 2026-11-30 · Owner: Vrashank (backend), Claude (frontend, PM, backend coach)_

## Vision

Centsible is a personal finance tracker: log income and expenses, see where the money goes, set budgets and savings goals, and get simple suggestions for saving more. Its two signature features: **import a year of transactions from the statements Indian banks, UPI apps and CAS already provide** (no bank logins, nothing leaves our server), and **plain-language advice**: a health check against personal-finance rules of thumb, "where should this month's surplus go", a month-end forecast, what-if scenarios, and later a local assistant you can ask questions. Full feature plan: `docs/FEATURES.md`. Page designs and motion: `docs/DESIGN.md`. The product is the vehicle. The real goal is learning to build and ship a **production-grade** full-stack app: clean backend design, real security, tests, CI, and a live deployment.

## Roles

| Area | Who | How |
|---|---|---|
| Backend (FastAPI, SQLAlchemy, Alembic) | Vrashank writes it | Claude coaches and reviews (`docs/REVIEW_GUIDE.md`) |
| Frontend (React, Vite, MUI) | Claude writes it | Vrashank reviews the UX and API contract |
| Deployment / infra | Together | Claude proposes and explains, Vrashank decides and runs it |

**API contract rule:** before each backend feature, agree on the endpoint shapes (path, request, response, errors) in the task. The frontend is built against that contract, so neither side blocks the other.

## Where we are (Nov 2026)

- ✅ Docker Compose dev stack (backend, Postgres, Vite)
- ✅ Async SQLAlchemy + Alembic (3 migrations)
- ✅ Signup, login (JWT in an httponly cookie), current user
- ✅ Models drafted: User, Category, Transaction, Budget, Goal, SavingSuggestion
- ✅ Frontend: login/signup + every core screen (Overview, Transactions, Budgets, Goals, Investments, Accounts, Settings) on a **mock API layer** (`src/api/`). Screen list and endpoint contract: `docs/SCREENS.md`
- ✅ Phase 0 cleanup (config, layering, error format, tests, ruff)
- ✅ Frontend wave 1 (2026-11-29): Import (sources, upload, review, column mapping, history, rules), investment-statement import, Insights (health check, insight cards, recurring payments, year in review), Investments revamp (asset classes vs target, XIRR, grouped holdings), Overview additions, a motion/polish pass on every page, lazy routes, and a redirect to login when the session expires. All on the mock API: contract in `src/api/types.ts` + `SCREENS.md`
- ✅ Frontend wave 2 (2026-11-29): advice features 1–6 on the mock API. Next move (Overview + Insights tab), month-end forecast (Overview + Budgets), financial profile (Settings), what-if (Insights tab + Simulate on Goals), budget suggestions (Budgets), unusual-charge alerts (Overview + Transactions). Every view shows its math and says when it's using defaults. Spec: `DESIGN.md` §4.10
- ✅ Phase 2 API contracts written (2026-11-29): B-20 categories, B-23 accounts, B-21 transactions, B-22 ownership tests, with D-8 options. Mocks enforce the same rules
- ✅ Dark mode (2026-11-29): System / Light / Dark, both palettes validated, checked on every page, dialog, menu and toast
- ✅ Frontend unit tests (2026-11-29): Vitest, 85 tests, `npm test`
- ✅ B-15 login rate limiting (done 2026-12-15): Redis counters per email and IP, 429 + Retry-After, dummy-hash timing, fail-open, 11 tests. On `login-rate-limit`, not merged
- ✅ Deployment proposal (2026-11-29): `DEPLOYMENT.md`, with D-6 and the new D-15 open
- ✅ Branches pushed (2026-11-30). None merged into `main` yet, see "Branches" below
- ✅ Backend task write-ups (2026-11-29): every task through Phase 4 now has endpoints, acceptance criteria and hints (B-15…B-19, B-30…B-36, B-50…B-53, B-60…B-64). B-72/B-73 wait until Phase 6. Found: `POST /users/me/password` was never built (now B-19)
- ❌ No domain endpoints yet (transactions, budgets, goals, imports, insights …), no CI, no prod deployment

## Phases

### Phase 0: Backend cleanup & foundations ✅ (done 2026-11-21)
**Goal:** a codebase you'd be happy to build on. Tasks B-01 to B-11 in `BACKEND_TASKS.md`.
- Central typed config, clean dependencies, no circular imports
- Close the security holes, fix known bugs
- Consistent error format and router structure (`/api/v1`)
- Model review + migration (money types, timezones, constraints)
- pytest harness with auth tests, ruff

**Exit criteria:** `ruff check` is clean · `pytest` is green with auth tests · no unauthenticated access to user data · all settings come from one config object.

Frontend (Claude): a central API client (axios instance, base URL from env, `withCredentials`) and an auth guard for protected routes (it belongs in `DashboardLayout`, which already loads the current user once).

### Phase 1: Auth & user management hardening ← **current**
**Goal:** auth you'd trust in production.
- `/users/me` GET / PATCH / DELETE, logout
- Account options for users: **deactivate** (soft, data kept) or **delete** (hard, all data removed) (B-18)
- Password rules, login rate limiting
- Cookie settings per environment, a CSRF stance for cookie auth
- Token expiry is consistent between the JWT and the cookie

**Exit criteria:** the auth flows are covered by tests · a security checklist has been reviewed together.

Frontend: profile/settings page, logout, session-expiry handling.

### Phase 2: Core domain (categories & transactions)
**Goal:** the app is actually usable for logging money.
- Categories: per-user, with a default list seeded at signup (D-1)
- Transactions CRUD with filtering (date range, type, category), pagination, sorting
- Every query is scoped to the current user (ownership)

**Exit criteria:** a user can create, list, edit, and delete their own transactions and never see anyone else's (tested).

Frontend: Transactions page (list, filters, add/edit dialog), category picker.

### Phase 2b: Statement import ⭐
**Goal:** a year of real data in a minute. This is what makes the app worth using.
- Upload endpoint for untrusted files (size/type limits, in-memory parsing, password PDFs)
- Generic CSV/Excel with a column mapping, then 2 bank templates built from real exports
- Merchant extraction, duplicate and transfer detection, balance reconciliation
- Categorisation stage 1: rules → history → keywords, each with a reason
- Review, commit, undo; rules CRUD
- Tasks B-40…B-46 (`BACKEND_TASKS.md`), design in `FEATURES.md` Track A

**Exit criteria:** importing the same statement twice creates no duplicates · undo removes exactly one batch · every template has a test built from a real (anonymised) export · uploads are never stored or logged.

### Phase 3: Dashboard & planning
**Goal:** replace every piece of mock data in `Home.tsx`.
- Aggregate endpoints: summary (balance, income, expenses, % change vs previous period), monthly cash flow, spend by category, recent transactions
- Budgets: per category per month, spent vs limit
- Goals: target, saved amount, progress
- Investments: holding fields (asset class, category, platform, plan), CAS import, XIRR, target allocation, AMFI NAV refresh (B-50…B-53)

**Exit criteria:** the dashboard is fully live · aggregates are tested with fixture data · a real CAS imports correctly.

Frontend: wire the dashboard, Budgets page, Goals page.

### Phase 4: Insights & advice
**Goal:** the "smart" in smart expense tracker. Design: `FEATURES.md` Tracks C and D.
- Foundation: one `FinancialSnapshot` service that every piece of advice reads (B-65), plus a financial profile (B-66)
- Health checklist and insight cards, dismissable (B-60, B-61); recurring payments (B-62); year in review (B-63)
- Next best move: where this month's surplus should go (B-67); month-end forecast and upcoming bills (B-68)
- What-if scenarios (B-69), budget suggestions (B-70), unusual charge alerts (B-71)
- Later: categorisation stage 2 (a local scikit-learn classifier)

**Exit criteria:** advice comes from real data, agrees with the dashboard on the same fixture, states its assumptions, and every finding links to the data behind it.

### Phase 5: Production readiness & deployment (joint)
**Goal:** live on the internet, safely. **Step-by-step proposal: `docs/DEPLOYMENT.md`** (CI first, then production images, Caddy + HTTPS, migrations, secrets, backups, logs).
- Prod Dockerfiles: multi-stage, non-root, gunicorn/uvicorn workers for the backend, the frontend built to static files and served by nginx/Caddy
- Reverse proxy + HTTPS, frontend and API on the same site (simplifies cookies/CORS)
- Migrations run on deploy, health check endpoint, structured logging
- Secrets kept outside the repo, DB backups
- CI: lint + tests on every push, deploy on merge to `main`

**Exit criteria:** a public URL over HTTPS · CI is green · a restore from backup has been tested once.

Phase 5 groundwork (CI, prod Dockerfile) can start as early as the end of Phase 1. Deploying early and often makes for better learning than one big deploy at the end.

### Phase 6: Assistant (after deployment)
**Goal:** advice that needs more data or a local model.
- Tax-free gains harvesting from CAS lots (B-72)
- Ask Centsible: a local LLM (Ollama) with tool calling over our own functions, so the code does the math and nothing leaves the server (B-73)

### Backlog (not yet decided)
Recurring bills calendar · Split transactions · Tags · Data export & delete-all · Refund matching · Tax (80C) view · ~~Dark mode~~ (done 2026-11-29) · Multi-currency · Notifications/email · Email verification & password reset. Ranked in `FEATURES.md` "More ideas".

## Open decisions (owner: Vrashank)

| ID | Decision | Needed by |
|---|---|---|
| D-1 | ~~Categories: global system list, per-user, or both?~~ **Decided (2026-11-21):** per-user only. Every category has a `user_id`; a default list is copied into the account at signup, and users can rename/delete them | B-07 / Phase 2 |
| D-2 | ~~Money: `Numeric(12,2)` single currency (INR) or store a currency per row?~~ **Decided (2026-11-21):** `Numeric(12,2)`, INR only, no currency column. Multi-currency stays in the backlog | B-07 |
| D-3 | ~~Account concept~~ **Decided (2026-11-29):** yes. Transactions belong to an account (cash, bank, wallet, card), and every imported statement belongs to one | Phase 2 |
| D-4 | ~~Investments in v1~~ **Decided (2026-11-29):** yes, with CAS import (`FEATURES.md` Track B) | Phase 3 |
| D-5 | Auth: a single access-token cookie, or access + refresh tokens? Options table in `BACKEND_TASKS.md` B-17. Claude recommends **one cookie + `token_version` revocation** | Phase 1 |
| D-6 | Deploy target: a VPS (more learning) or a PaaS like Render/Fly (less ops)? Comparison in `DEPLOYMENT.md`. Claude recommends **a VPS** | Phase 5 |
| D-15 | Where scheduled jobs run (cron container / in-process scheduler / task queue). Options table in `BACKEND_TASKS.md` B-53. Claude recommends a cron container for v1 | B-53 |
| D-7 | ~~Where HTTP errors are raised~~ **Decided:** services raise domain errors (`core/exceptions.py`), and `api/errors.py` maps them to HTTP. See `ARCHITECTURE.md` | B-08 ✅ |
| D-8 | Transaction `type`: stored and validated against the category, or derived from the category and dropped from the input? Options table in `BACKEND_TASKS.md` B-21. Claude recommends **derive** (your model already has no `type` column) | B-21 |
| D-9 | ~~Transfers and refunds~~ **Decided (2026-11-29):** v1 detects transfers (card bill payments, self transfers, SIP debits) and skips them at import, so no model change. A `transfer` type may come in v2 | B-43 |
| D-10 | ~~Where files are parsed~~ **Decided (2026-11-29):** on the backend | B-41 |
| D-11 | ~~Categorisation engine~~ **Decided (2026-11-29):** v1 = rules → history → keywords. Local classifier later | B-44 |
| D-12 | ~~Keep uploaded files?~~ **Decided (2026-11-29):** no. Parse in memory, keep only rows; staging rows purged after commit or 7 days | B-41 |
| D-13 | ~~Holding fields~~ **Decided (2026-11-29):** add asset class, sub-category, platform, ISIN, plan, source, plus holding transactions for XIRR | B-50 |
| D-14 | ~~Live prices~~ **Decided (2026-11-29):** AMFI NAV file daily first, NSE bhavcopy later, manual as fallback | B-53 |

The reasoning behind D-9…D-14 is in `FEATURES.md` → "Decisions".

## Branches

All on GitHub (`svrashank/smart-expense-tracker`; the repo was renamed, but the local folder keeps the "expemse" typo). Nothing below is merged into `main` yet.

| Branch | Based on | Holds |
|---|---|---|
| `main` | | Phase 0 + B-12, B-14 |
| `import-and-insights` | `main` | Import, insights, investments revamp, motion |
| `smart-advice` | `import-and-insights` | Advice features 1–6 |
| `dark-mode-and-tests` | `smart-advice` | B-15 login countdown, advice follow-ups, Phase 2/3 contract alignment, dark mode, Vitest |
| `login-rate-limit` | `main` | B-15 complete: Redis infra + login rate limiting, tests |
| `deactivate-account` | `login-rate-limit` | B-18 (in progress) |

The frontend branches are stacked, so merge them in order: `import-and-insights` → `smart-advice` → `dark-mode-and-tests`. `login-rate-limit` is independent of them; merge it before `deactivate-account`. **Naming (2026-12-15):** branches are named for what they do, and task IDs never appear in branch names, commit messages or PR text (history was rewritten on 2026-12-15 to remove them).

## Status

| Phase | Status |
|---|---|
| 0 Cleanup & foundations | ✅ Done (2026-11-21) |
| 1 Auth hardening | 🟡 In progress (started 2026-11-22). B-15 done (2026-12-15, not merged); B-18 next; B-16, B-17, B-19 written up |
| 2 Core domain | ⚪ Not started (contracts written, frontend ✅ on mock) |
| 2b Statement import | ⚪ Not started (frontend ✅ on mock) |
| 3 Dashboard & planning | ⚪ Not started (contracts written, frontend ✅ on mock) |
| 4 Insights & advice | ⚪ Not started (tasks written; insights + advice frontend ✅ on mock) |
| 5 Production & deployment | ⚪ Not started (proposal in `DEPLOYMENT.md`; D-6 open) |
| 6 Assistant | ⚪ Not started |
