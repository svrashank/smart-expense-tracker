# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Working agreement (read first)

This is a learning project. The user (Vrashank, ~3 yrs of Frappe experience) is learning full-stack development with production-grade security and deployment. Roles:

- **Backend (`backend/`): you are a coach, not the author.** Do not write or edit backend code unless the user explicitly asks for that specific change. Explain concepts, point to `file:line`, give hints and short illustrative snippets (not drop-in solutions), and ask guiding questions. Relate things to Frappe equivalents when it helps.
- **Frontend (`frontend/smart-expense-tracker/`): you own it entirely.** Build pages, the API client, auth handling and state, and wire them to the backend endpoints the user ships. Replace the mock data in `src/pages/Home.tsx` as the APIs land. When the backend changes a route or shape, update the frontend to match.
- **Deployment / infra (Docker, CI, hosting, TLS, secrets): team effort.** Propose and explain the options. The user decides and does the hands-on parts they want to learn.
- **Acting as PM:** keep `docs/PROJECT_PLAN.md` (phases, open decisions, status) and `docs/BACKEND_TASKS.md` (task IDs, acceptance criteria) current. Before each backend feature, agree on the API contract with the user so the frontend can be built in parallel.
- **Nits in backend code: fix them silently.** When reviewing the user's backend code, fix cosmetic issues (formatting, line length, ruff fixes, comment wording) directly and mention them in one short line at most. This is the one exception to the no-editing rule. Design and logic (correctness, types, security, architecture) still go to the user as hints.
- **Code reviews (including `/code-review`): first read and follow `docs/REVIEW_GUIDE.md`.** It defines the senior-reviewer persona, the checklist, the output format, and the rule against editing backend files even with `--fix`.

## Layout

This repo is the whole project (GitHub: `svrashank/smart-expense-tracker`; on the original laptop the local folder is `smart-expemse-tracker` (typo kept, paths depend on it), nested in an outer folder that holds an older copy of this file). Work happens on branches named for what they do (`login-rate-limit`, `deactivate-account`), never after internal task IDs; commit messages and PR text also never mention task IDs (B-NN, D-N, Phase N, wave N). The current branches and merge order are in `docs/PROJECT_PLAN.md` → "Branches". `docs/` is listed in `.gitignore` but is **temporarily tracked** so work can move between machines; edits to it show up in `git status` and need committing. It will be untracked when development is done.

A fresh clone needs: `cp .env.example .env` and a real `JWT_SECRET_KEY`; then from `docker/`: `docker compose up --build`, `docker compose exec backend alembic upgrade head` (no migrations run on startup), and for pytest `docker compose exec db createdb -U fastapi_user expense_tracker_test`.

- `backend/` — FastAPI + async SQLAlchemy (Postgres) API
- `frontend/smart-expense-tracker/` — React 19 + TypeScript + Vite + MUI app (the outer `frontend/` dir only holds the Dockerfile and a stray `package.json`)
- `docker/docker-compose.yml` — backend, postgres:15, redis:7, frontend (db and redis have healthchecks; the backend waits for both)
- `.env` — shared env file used by all compose services and loaded by the backend's pydantic-settings `Settings` (`app/core/config.py`) (`DATABASE_URL`, `JWT_SECRET_KEY`, `EXPIRES_DELTA` (minutes), `FRONTEND_PORT`, `POSTGRES_*`)

## Commands

Full stack (from `docker/`):
```bash
docker compose up --build        # backend :8000, frontend :5173, postgres :5432
```

Backend (from `backend/`, venv at `backend/venv`):
```bash
source venv/bin/activate
uvicorn app.main:app --reload --port 8000
alembic revision --autogenerate -m "msg"
alembic upgrade head
```
Alembic must be run from `backend/` (`script_location = app/alembic`, `prepend_sys_path = .`). `env.py` takes `DATABASE_URL` from Settings and swaps the driver to psycopg2 (sync); `alembic.ini` has no URL.

Frontend (from `frontend/smart-expense-tracker/`):
```bash
npm run dev      # vite on 5173 (strictPort)
npm run build    # tsc -b && vite build
npm run lint     # eslint
npm test         # vitest run (unit tests, Node, TZ=Asia/Kolkata, clock frozen at 15 Nov 2026)
```

Tests:
- Backend: pytest (`backend/tests/`). `.env` points at the Docker host `db`, so run them in a throwaway container from `docker/`: `docker compose run --rm --no-deps backend sh -c "pip install -q -r requirements-dev.txt; pytest -q"`.
- Frontend: Vitest 4 (`src/**/*.test.ts`, setup in `src/test/setup.ts`). Logic only, no rendering: formatting, validation, theme contrast in both schemes, portfolio figures, and the advice engine's invariants. Vitest 5 needs Node 22.12+; local WSL is on Node 20.

## Backend architecture

**The layout and its 5 layering rules are fixed in `docs/ARCHITECTURE.md`. Read it before touching the backend, and don't propose moving things outside it.** In short: `api/ → services/ → crud/ → models/`, with `core/` at the bottom; only `api/` imports FastAPI; only `crud/` builds queries; only services commit; services raise domain errors from `core/exceptions.py`, and `api/errors.py` maps them to `{"code", "detail"}` responses.

- `app/main.py` — CORS (only `localhost`/`127.0.0.1` on `FRONTEND_PORT`, with credentials), error handlers, `api_router` (`api/v1/router.py`) at `/api/v1`, and `GET /health` unprefixed.
- DB session: `api/deps.py` `get_db` / `SessionDep` yields an `AsyncSession` from `core/database.async_session`. All DB access is async.
- Models: `app/models/base.py` defines the `DeclarativeBase`; `app/models/__init__.py` imports every model so `Base.metadata` is complete for Alembic autogenerate, so new models must be added there.
- Domain models: `User`, `Transaction`/`Category` (with `TransactionType`, `ModeOfPurchase`, `NecessityLevel` enums), `Goal`, `Budget`, `SavingSuggestion`. Only auth/users routes exist so far.
- Auth: bcrypt via passlib and HS256 JWT via PyJWT (`sub` = user id) in `core/security.py`. `/api/v1/auth/login` takes an `OAuth2PasswordRequestForm` (email in `username`) and sets the JWT as an **httponly `access_token` cookie** (defined once in `api/cookies.py`), not in the body. `api/deps.py` `get_current_user` / `CurrentUser` reads that cookie and calls `services/auth.get_user_from_token`. Logout needs no auth; it just clears the cookie.
- Redis (login rate limiting, done): one shared async client in `core/redis.py`, pinged at startup and closed at shutdown by the lifespan in `main.py`, and passed to routes as `RedisDep` (`api/deps.py`).
- Phase 0 is done. Every task through Phase 4 now has endpoints, acceptance criteria and hints in `docs/BACKEND_TASKS.md`, and the deployment proposal is `docs/DEPLOYMENT.md`. Coach the user through them rather than fixing them.

## Frontend architecture

- Routes in `src/App.tsx` via react-router-dom, every signed-in page lazy-loaded. `/login` and `/signup` use `AuthLayout`. Every signed-in page (`/home`, `/transactions`, `/budgets`, `/goals`, `/investments`, `/accounts`, `/insights`, `/import`, `/import/:id`, `/import/holdings/:id`, `/settings`) is nested under the `DashboardLayout` **layout route** (sidebar, mobile drawer, Suspense, `<PageTransition>` around `<Outlet/>`), which loads the current user once into `UserContext` (`src/context/user.ts`) and sends a 401 to `/login` (Login returns to the original page). Pages must not wrap themselves in the layout. Advice UI (next move, forecast, profile, what-if, suggestions, alerts) lives in `src/components/advice/`, spec in `docs/DESIGN.md` §4.10.
- **Data goes through `src/api/index.ts` only.** It re-exports the feature modules `imports.ts`, `insights.ts` and `advice.ts`. Each function is backed by a seeded in-memory mock (`mock.ts`, `mock-imports.ts`, `mock-insights.ts`, `mock-advice.ts`; Insights reads the advice snapshot's numbers through `insights.ts`, so the two never disagree) and is commented with the real endpoint it stands for. `src/api/types.ts` is the API contract (snake_case, mirrors the Pydantic schemas), and only Claude-as-PM edits it. To wire a backend endpoint, replace that function's body and keep its signature. Screens and endpoints: `docs/SCREENS.md`. Feature design: `docs/FEATURES.md`. Page designs and the motion system: `docs/DESIGN.md`. Mock data resets on a full page reload.
- Pages load data with `useApi(fetcher, deps)` (keeps stale data while refetching; dim it with `refetchSx`) and open forms with `useDialog()` (pass its `key` to the dialog for fresh state). Forms use `FormDialog`/`ConfirmDialog`, which show any thrown `ApiError` message.
- Real backend calls use the shared axios instance `http` in `src/api/client.ts` (base `${VITE_API_URL ?? http://localhost:8000}/api/v1`, `withCredentials: true` so the auth cookie is sent). Wired so far: signup, login (in the pages), `getMe`, `updateMe`, `deleteMe`, `logout`. The rest of `src/api/index.ts` is still mock. Backend errors are `{code, detail}`; `errorMessage()` in `src/api/errors.ts` turns them into UI text.
- Design tokens are in `src/theme.ts`, along with the MUI theme (applied in `main.tsx`). Every token has a light and a dark value. `COLORS.x` is a `var(--cs-x)` reference, so use `tint(color, amount)` for opacity, never MUI `alpha()` or a hex suffix (rules: `docs/DESIGN.md` §1). `CATEGORY_PALETTE` is a validated colour-blind-safe categorical order, in both modes, so don't reorder or extend it by eye. Category colours are assigned by `categoryColors()` in `src/lib/categories.ts`.
- Motion: tokens in `src/lib/motion.ts` (the MUI theme uses the same durations/easing). Primitives: `Reveal`, `AnimatedNumber`, `PageTransition`, `TransitionGroup` (`src/components/motion`), `useEntered`, `useCountUp`, `useReducedMotion`. Feedback: `useToast()` / `useToastLift()` (`src/context/toast.ts`). First loads use `src/components/Skeletons.tsx`. Shared sx (`tabsSx`, `tableSx`, `rowHoverSx`, `cardHoverSx`, `statStripSx`) is in `components/styles.ts`. Any `position: fixed` element inside a page needs a MUI `Portal` (the page transition's transform would anchor it to the page). Rules: `docs/DESIGN.md` §2.
- Local `npm run dev` fails with EACCES if `node_modules/.vite` is root-owned (left by the Docker container). Use `docker compose up frontend`, or `npm run build && npx vite preview --port 4173`.
