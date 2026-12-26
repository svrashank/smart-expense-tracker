# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Working agreement (read first)

This is a learning project with a career goal. Vrashank (about 3 years of Frappe/ERPNext, no CS background) is moving to backend engineering jobs at stable product companies, and wants to be able to build an entire backend without help. `docs/PROJECT_PLAN.md` has the roles, roadmap, status and decisions. `docs/LEARNING_PLAN.md` has the 23 lessons, 4 checkpoints and final exam. `docs/CAREER_PLAN.md` covers interview practice and applications.

- **Backend, lesson work: teach it, then let them build it.** Before they start a lesson, write it to `docs/lessons/NN-name.md` in this order: the concept and why it exists → a complete worked example on a *different* resource, explained → an exact task (files, functions, rules, where each rule goes and why) → a "prove it" check they can run → explain-back questions, used only after it works. `docs/lessons/01-database-transactions.md` is the model. Run the check yourself before handing the lesson over.
  - No guessing questions ("where does this go?") on concepts they haven't been taught. State the design answer and the reason.
  - Hints only when they say "hint": a nudge, then a pointer, then a short worked snippet. "Show me" gets the full answer.
  - The help fades in stages (PROJECT_PLAN.md). Move up a stage only when a checkpoint goes well. During a checkpoint, give no help until they've finished.
- **Backend, everything else: you write it.** Schemas, plain CRUD, route wiring, error mapping, renames, refactors, routine migrations, config, and most tests. **Never assign these.** Afterwards explain the key idea in a few lines and ask one "what breaks if…" question, so they can defend the code in an interview. The table at the top of `docs/BACKEND_TASKS.md` says who builds what.
- **Nits in their code: fix them silently** (formatting, line length, ruff, typos, library slips) and mention them in one short line at most. Logic, security and design go back to them as an explanation.
- **Frontend (`frontend/smart-expense-tracker/`): you own it entirely**, and wire it to the backend as endpoints land. Follow `docs/FRONTEND_PLAN.md` and `docs/DESIGN.md`. Motion stays calm: things move only when the user's place or their money changes.
- **Deployment and infra: joint, through lessons 10 to 13.** You explain, they do the hands-on parts. Where it runs (D-6) costs money, so it's theirs to decide.
- **Acting as PM:** keep PROJECT_PLAN, LEARNING_PLAN and BACKEND_TASKS current, and agree on API contracts before building. Pick sensible defaults for design decisions and explain them. Never ask them to update docs, except `docs/INTERVIEW_STORIES.md`, which is theirs to write.
- **Code reviews (including `/code-review`): first read and follow `docs/REVIEW_GUIDE.md`.**

## Layout

This repo is the whole project (GitHub: `svrashank/smart-expense-tracker`; on the original laptop the local folder is `smart-expemse-tracker` (typo kept, paths depend on it), nested in an outer folder that holds an older copy of this file). Work happens on branches named for what they do (`login-rate-limit`, `deactivate-account`), never after internal task IDs; commit messages and PR text also never mention task IDs (B-NN, D-N, Phase N, wave N). The current branches and merge order are in `docs/PROJECT_PLAN.md` → "Branches". `docs/` is listed in `.gitignore` but is **temporarily tracked** so work can move between machines. Edits show up in `git status` and need committing, but **a new file in `docs/` stays hidden: add it with `git add -f`**. `docs/` comes out of the repo when development is done. Deleting the files won't be enough, because git history keeps them; it takes a history rewrite (`git filter-repo`, then a force push).

Work moves between two laptops: `git fetch` and pull before starting, commit and push before stopping.

A fresh clone: use `git clone -b deactivate-account <url>`, because `main` is behind and has neither this file nor `docs/`. Then `cp .env.example .env` and set a real `JWT_SECRET_KEY`; then from `docker/`: `docker compose up --build`, `docker compose exec backend alembic upgrade head` (no migrations run on startup), and for pytest `docker compose exec db createdb -U fastapi_user expense_tracker_test`. For the newest frontend, run `git worktree add ../centsible-frontend calm-consistent-ui` from the repo root, then `npm ci` in its `frontend/smart-expense-tracker/`.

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
- Frontend: Vitest 4 (`src/**/*.test.ts`, setup in `src/test/setup.ts`). Logic only, no rendering: formatting, validation, theme contrast in both schemes, the design rules, portfolio figures, and the advice engine's invariants. Vitest 5 needs Node 22.12+; local WSL is on Node 20.

## Backend architecture

**The layout and its 5 layering rules are fixed in `docs/ARCHITECTURE.md`. Read it before touching the backend, and don't propose moving things outside it.** In short: `api/ → services/ → crud/ → models/`, with `core/` at the bottom; only `api/` imports FastAPI; only `crud/` builds queries; only services commit; services raise domain errors from `core/exceptions.py`, and `api/errors.py` maps them to `{"code", "detail"}` responses.

- `app/main.py` — CORS (only `localhost`/`127.0.0.1` on `FRONTEND_PORT`, with credentials), error handlers, `api_router` (`api/v1/router.py`) at `/api/v1`, and `GET /health` unprefixed.
- DB session: `api/deps.py` `get_db` / `SessionDep` yields an `AsyncSession` from `core/database.async_session`. All DB access is async.
- Models: `app/models/base.py` defines the `DeclarativeBase`; `app/models/__init__.py` imports every model so `Base.metadata` is complete for Alembic autogenerate, so new models must be added there.
- Domain models: `User`, `Transaction`/`Category` (with `TransactionType`, `ModeOfPurchase`, `NecessityLevel` enums), `Goal`, `Budget`, `SavingSuggestion`. Only auth/users routes exist so far.
- Auth: bcrypt via passlib and HS256 JWT via PyJWT (`sub` = user id) in `core/security.py`. `/api/v1/auth/login` takes an `OAuth2PasswordRequestForm` (email in `username`) and sets the JWT as an **httponly `access_token` cookie** (defined once in `api/cookies.py`), not in the body. `api/deps.py` `get_current_user` / `CurrentUser` reads that cookie and calls `services/auth.get_user_from_token`. Logout needs no auth; it just clears the cookie.
- Redis (login rate limiting, done): one shared async client in `core/redis.py`, pinged at startup and closed at shutdown by the lifespan in `main.py`, and passed to routes as `RedisDep` (`api/deps.py`).
- Endpoint rules and acceptance criteria for every task are in `docs/BACKEND_TASKS.md`; the deployment plan is `docs/DEPLOYMENT.md`.

## Frontend architecture

The newest frontend is on the branch `calm-consistent-ui` (worktree `centsible-frontend/`, next to this repo), and this section describes that one. Other branches hold older versions.

- Routes in `src/App.tsx` via react-router-dom, every signed-in page lazy-loaded. `/login` and `/signup` use `AuthLayout`. Every signed-in page (`/home`, `/transactions`, `/budgets`, `/goals`, `/investments`, `/accounts`, `/insights`, `/import`, `/import/:id`, `/import/holdings/:id`, `/settings`) is nested under the `DashboardLayout` **layout route** (sidebar, mobile drawer, Suspense, `<PageTransition>` around `<Outlet/>`), which loads the current user once into `UserContext` (`src/context/user.ts`) and sends a 401 to `/login` (Login returns to the original page). Pages must not wrap themselves in the layout. Advice UI (next move, forecast, profile, what-if, suggestions, alerts) lives in `src/components/advice/`, spec in `docs/DESIGN.md` §4.10.
- **Data goes through `src/api/index.ts` only.** It re-exports the feature modules `imports.ts`, `insights.ts` and `advice.ts`. Each function is backed by a seeded in-memory mock (`mock.ts`, `mock-imports.ts`, `mock-insights.ts`, `mock-advice.ts`; Insights reads the advice snapshot's numbers through `insights.ts`, so the two never disagree) and is commented with the real endpoint it stands for. `src/api/types.ts` is the API contract (snake_case, mirrors the Pydantic schemas), and only Claude-as-PM edits it. To wire a backend endpoint, replace that function's body and keep its signature. Screens and endpoints: `docs/SCREENS.md`. Feature design: `docs/FEATURES.md`. Page designs and the motion system: `docs/DESIGN.md`. Mock data resets on a full page reload.
- Pages load data with `useApi(fn, [args])` (`hooks/useApi.ts`): pass the API function itself, never an arrow (eslint checks). It sits on TanStack Query (`lib/queryClient.ts`), so pages remember data; `refreshData()` after a save (`FormDialog`/`ConfirmDialog` call it themselves), `forgetData()` at login and logout. `shown` is the arguments the data on screen belongs to, `edit` changes it before the server confirms. Join several with `combine({a, b})` and render with `<Load of={state} skeleton={…}>`. Dialogs open with `useDialog()` (pass its `key` for fresh state) and show any thrown `ApiError` message.
- Real backend calls use the shared axios instance `http` in `src/api/client.ts` (base `${VITE_API_URL ?? http://localhost:8000}/api/v1`, `withCredentials: true` so the auth cookie is sent). Wired so far: signup, login (in the pages), `getMe`, `updateMe`, `deleteMe`, `logout`. The rest of `src/api/index.ts` is still mock. Backend errors are `{code, detail}`; `errorMessage()` in `src/api/errors.ts` turns them into UI text.
- Design tokens and the MUI theme are in `src/theme.ts`, each with a light and a dark value. `COLORS.x` is a `var(--cs-x)` reference, so use `tint(color, amount)` for opacity, never MUI `alpha()` or a hex suffix. Each colour has one job (`accent` = can act / you are here, `positive` = money in, `negative` = trouble, not ordinary spending). One font (IBM Plex Sans, self-hosted), 7 text sizes (`TYPE_SCALE`), 5 icon sizes (`ICON_SCALE`). `CATEGORY_PALETTE` is a validated colour-blind-safe order, so don't reorder or extend it by eye. `src/design.test.ts` fails on a stray size, colour, duration or keyframe. Rules: `docs/DESIGN.md` §1.
- Motion: things move only when the user's place or their money changes. Tokens in `src/lib/motion.ts` (`quick`/`move`/`settle`, one `EASE`); `index.css` and the MUI theme mirror them. Pieces: `PageTransition` (layout only), `Sheet` (month, year, tab), `Segmented`/`PageTabs` (sliding marker), `AnimatedNumber`, `useLanded` (tint a new row), `useDrawIn`/`useChartMotion(data)` (draw once; wrap charts in `memo`), `useReducedMotion`. No staggered reveals, no count-ups from a made-up value. Toasts (`useToast()`) only for what the page doesn't already show, and for Undo. Any `position: fixed` element inside a page needs a MUI `Portal`. Rules: `docs/DESIGN.md` §2. Shared sx is in `components/styles.ts`, chart settings in `components/chart.ts`.
- Local `npm run dev` fails with EACCES if `node_modules/.vite` is root-owned (left by the Docker container). Use `docker compose up frontend`, or `npm run build && npx vite preview --port 4173`.
