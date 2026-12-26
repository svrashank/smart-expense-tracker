# Backend tasks: the exact rules

**This isn't your to-do list.** Yours is `LEARNING_PLAN.md`. This is the spec that Claude builds from and that both of us look things up in: every endpoint, its rules, and what its tests must prove. The frontend is built against the same rules, so a change here changes both sides.

- **Shapes:** `docs/SCREENS.md` and `frontend/smart-expense-tracker/src/api/types.ts`.
- **Hints** are in here, but nobody shows them to you unless you ask. Say "hint" during a lesson.
- **Running the tests:** `.env` points at the Docker host `db`, so plain `pytest` can't reach the database. From `docker/`: `docker compose run --rm --no-deps backend sh -c "pip install -q -r requirements-dev.txt; pytest -q"`.
- **Task IDs** (B-20, D-8) stay inside `docs/`. They never go in branch names, commits or pull requests.

## Who builds what

"Alone" means a checkpoint: no hints and no AI.

| Task | What it is | You | Claude | Milestone |
|---|---|---|---|---|
| B-20 | Categories | Signup in one transaction (lesson 1), safe create (lesson 2) | The rest | 1 |
| B-22 | Ownership | The test that tries every route as the wrong user (lesson 3) | Adds each new route to it | 1 |
| B-23 | Accounts | The balances query (lesson 4) | The rest | 1 |
| B-21 | Transactions | The index (lesson 5), cursor pagination (lesson 6) | The rest | 1 |
| B-33 | Budgets | **All of it, alone** (checkpoint 1) | | 1 |
| B-17 | Sessions you can cancel | All of it (lesson 8) | | 2 |
| B-16 | Cookie settings, CSRF | The attack and the `Origin` check (lesson 9) | Settings per environment | 2 |
| B-19 | Change password | **All of it, alone** (checkpoint 2) | | 2 |
| B-41 | Upload | All of it (lesson 14) | Attack files to test with | 3 |
| B-42 | Statement parsers | The interface, CSV, your own bank (lesson 15) | Column mapping, more banks | 3 |
| B-47 | Background worker | All of it (lesson 16) | Its container | 3 |
| B-43 | Duplicates, merchants, transfers | Duplicate protection (lesson 17) | Merchant names, transfers | 3 |
| B-45 | Review, commit, undo | **Commit and undo, alone** (checkpoint 3) | The review endpoints | 3 |
| B-40, B-44, B-46 | Import tables, categorising, clean-up | | All of it | 3 |
| B-30, B-31, B-32 | Dashboard | The queries (lesson 18) | The endpoints | 4 |
| B-37 | Cached summary | All of it (lesson 19) | | 4 |
| B-34 | Goals | Contributions (lesson 20) | The rest | 4 |
| B-36, B-60, B-61, B-62, B-64, B-65, B-66 | Health check, insight cards, recurring payments, consistency tests | | All of it | 4 |
| B-73 | Assistant | All of it (lesson 23) | The chat screen | 5 |
| B-35, B-50 to B-53, B-63, B-67 to B-72 | Investments, advice, year in review | | All of it | After v1 |

Lessons 7, 10–13, 21 and 22 aren't tied to one feature, so they have no task here.

## Claude's list of small jobs

Found along the way. None of these is yours.

- [ ] **Emails keep their capital letters.** Sign up as `Asha@…` and you can't log in as `asha@…`, because login needs an exact match. Store them in lowercase and make the unique index ignore case
- [ ] Tests for deactivating and reactivating an account (put off in December)
- [ ] `.env` still has three `COOKIE_…` lines from the paused cookie work. `Settings` refuses keys it doesn't know, so the backend can't start outside Docker. Claude will ask before touching that file
- [ ] One Python version everywhere: the local venv is 3.10, the image is 3.11
- [ ] Test tools aren't in the dev image, so each test run installs them again
- [ ] A real README. It's empty today
- [ ] `passlib` is no longer maintained. FastAPI's own docs have moved to `pwdlib`. Switch before the app goes live

---

## Phase 0: Cleanup & foundations

### [x] B-01 Central configuration
**Why:** `load_dotenv()` + `os.getenv()` are scattered across `main.py`, `core/database.py`, and `core/security.py`. A missing env var only shows up at runtime (e.g. `int(None)` on login). `alembic.ini` hard-codes its own DB URL with credentials.
**Acceptance criteria**
- `app/core/config.py` defines one typed `Settings` object (pydantic-settings), instantiated once
- No `os.getenv` / `load_dotenv` anywhere else in `app/`
- The app refuses to start if a required setting (DB URL, JWT secret) is missing
- `EXPIRES_DELTA` is an `int`, and the CORS origins come from settings
- Alembic's `env.py` gets the DB URL from `Settings`, and `alembic.ini` has no credentials
**Hints:** Look up `BaseSettings`, `SettingsConfigDict(env_file=...)`, and `functools.lru_cache` for a `get_settings()` dependency. Alembic's sync engine needs a sync driver URL, so think about how to derive it, or look at Alembic's async `env.py` template.

### [x] B-02 Dependencies
**Why:** `requirements.txt` lists `psycopg2-binary` twice, has two JWT libraries (`python-jose` and `pyjwt`), lacks `alembic`, and pins nothing, so builds aren't reproducible.
**Acceptance criteria**
- One JWT library (the code uses `pyjwt`)
- `alembic` and `pydantic-settings` listed
- Versions pinned
- Dev-only tools (pytest, httpx, ruff) in a separate `requirements-dev.txt`, not installed in the prod image
**Hints:** `pip freeze` lists everything, including transitive deps. Decide whether you want that, or only top-level pins (look up `pip-tools`).

### [x] B-03 Database module
**Why:** `core/database.py` defines a second `Base = declarative_base()` that no model uses. `models/base.py` is the real one, and having two invites mistakes. `echo=True` logs every SQL statement, including in prod.
**Acceptance criteria**
- A single declarative base
- SQL echo controlled by a setting
- `get_db` correctly typed as an async generator
**Hints:** What's the correct return annotation for a function that `yield`s inside `async def`?

### [x] B-04 Layering & project structure
**Done:** the final layout and its 5 rules are in `docs/ARCHITECTURE.md`. Every later task follows that file. Restructuring is finished.
(Earlier versions of this task put `get_current_user` in services. It's now an API dependency in `api/deps.py`, and "token → user" is the service function.)

### [x] B-05 Close the security holes 🔴
**Why:**
- `GET /auth/user?email=` returns any user's data to anyone, no login required
- `DELETE /auth/delete_user` lets **anyone delete any account** by sending its email
- `get_token_from_cookie` prints the raw JWT to stdout, so tokens end up in logs
**Acceptance criteria**
- No endpoint returns or modifies a user other than the authenticated one
- Deleting an account requires being logged in as that account (consider requiring the password too)
- No tokens, passwords, or hashes are logged anywhere
**Hints:** In Frappe, permission checks happen for you on `frappe.get_doc`. Here nothing is protected unless a route depends on `get_current_user`. Ask of every route: "who is allowed to call this, and where is that enforced?"

### [x] B-06 Known bugs
**Acceptance criteria:** each item fixed, with a test where practical (after B-10).
- `crud/delete.py`: `user_exists(...)` isn't awaited, so the "not found" branch can never run (a coroutine is always truthy)
- `core/security.py` `authenticate_user`: `UserGet(username=...)`, but the schema field is `name`, so the value is silently dropped
- `crud/read.py` maps `name=user.fullname` while `authenticate_user` uses `user.name`. Pick one meaning
- Login cookie `max_age` is hard-coded to 3600 and ignores `EXPIRES_DELTA`
- `routes/users.py` login: overwriting `response.body` / headers by hand after building a `JSONResponse` is unnecessary
- `/current_user` declares a `db` dependency it never uses, and `oauth2_scheme` is defined but unused
**Hints:** Why doesn't Pydantic complain about `username=`? Look at `model_config` → `extra`.

### [x] B-07 Model review + migration
**Why:** the models were drafted before features were decided. Fixing them before real data exists is cheap.
**Acceptance criteria**
- Money columns use `Numeric`, not `Float` (D-2)
- Timestamps are timezone-aware, and defaults come from the DB (`server_default`) or a non-deprecated call (`datetime.utcnow` is deprecated and naive)
- `email` length fits real addresses (`String(30)` is too short; the RFC max is 254)
- `nullable=` is passed to `mapped_column`, not to `SQLAlchemyEnum` (see `Transaction.mode_of_purchase`, `Category.necessity_index`)
- No redundant `unique=True` on primary keys
- Deleting a Category must **not** delete the user's transactions (the current `cascade="all, delete-orphan"` does)
- Category ownership matches D-1
- `Budget` has a unique constraint on (user, category, month, year)
- `Goal` can track the amount saved so far
- `Transaction` has a description/merchant field (the UI shows "Swiggy", "Uber")
- `lazy="selectin"` is used only where you deliberately want it (`Transaction.user` currently loads the user for every transaction)
- `User.budget` renamed to `budgets`
- Every FK to `users.id` (transactions, goals, budgets, saving_suggestions) has `ondelete="CASCADE"`, with `passive_deletes=True` on the relationships, so deleting a user with data works (today it gives a 500)
- A new Alembic migration, **read and edited by hand** before applying, with a working `downgrade()`
**Hints:** Autogenerate doesn't detect everything (e.g. enum value changes, some type changes). Compare the generated file against your model diff line by line.
**Done (2026-11-21):** migration `4c59898ca86b`. Choices: deleting a category that still has transactions is blocked (FK has no ondelete); categories are unique per (user, name); budgets cascade with their category. Autogenerate missed the `server_default` changes and left FKs unnamed; both were fixed by hand. Lesson: pytest builds tables with `create_all`, so it never tests the migration itself.

### [x] B-08 Consistent error handling
**Why:** `create_user` returns `{"code", "message"}`, while everything else returns a plain string `detail`. The frontend can't handle errors uniformly.
**Acceptance criteria**
- One documented error response shape for all handled errors
- Domain exceptions (e.g. `UserAlreadyExists`, `InvalidCredentials`) mapped to HTTP responses in one place (an exception handler)
- A decision on D-7 (whether crud/services may raise `HTTPException`), applied consistently
**Hints:** `app.exception_handler(...)`. The Frappe equivalent is `frappe.throw` plus its exception classes, except here you build the mapping yourself.

### [x] B-09 Routing structure & logging
**Acceptance criteria**
- Separate routers for `auth` (signup, login, logout) and `users` (me)
- All API routes under `/api/v1`
- `print()` replaced with `logging` (`main.py` origins, security cookie print)
- A `/health` endpoint (useful for Docker/deploy later)
**Note:** this changes URLs the frontend calls. Tell Claude the new paths, and Claude will update the frontend.

### [x] B-10 Test harness
**Acceptance criteria**
- `pytest` + `httpx.AsyncClient` (ASGI transport), async tests
- An isolated test database (a separate DB or a transaction rolled back per test). Tests never touch dev data
- Fixtures for a client, a DB session, and a logged-in user
- Tests: signup (success, duplicate), login (success, wrong password, unknown user), get me (with and without a cookie)
- One command runs them: `pytest` from `backend/`
**Hints:** `app.dependency_overrides[get_db]` is the key to swapping the DB in tests.
**Done (2026-11-21):** 9 tests pass. Run inside the backend container: `docker compose exec backend pytest`. Dev deps are not in the image yet (`pip install -r requirements-dev.txt` first); fix in the infra phase.

### [x] B-11 Lint & format
**Acceptance criteria**
- `ruff` configured (`pyproject.toml`), `ruff check` and `ruff format --check` are clean
- Optional: a pre-commit hook
**Done (2026-11-21):** ruff config in `backend/pyproject.toml`. `target-version = "py310"` because the local venv is 3.10 while Docker runs 3.11; switch to py311 once the venv is rebuilt. Pre-commit hook skipped: CI (Phase 5) will enforce the same checks.

---

## Phase 1: Auth hardening

B-17, B-16 and B-19 are lessons 8 and 9 and checkpoint 2. All three must be done before the app goes live in milestone 2.

Full write-ups for B-15…B-19 added by Claude on 2026-11-29.

- [x] **B-12** `GET/PATCH/DELETE /api/v1/users/me`, with separate `UserUpdate` / `UserOut` schemas (`DELETE` requires the password) + `POST /users/me/password`. **Gap found 2026-11-29:** `POST /users/me/password` was never built, and delete is `POST /users/me/delete`, not `DELETE`. Both moved to B-19 and B-18
- [x] **B-13** `POST /api/v1/auth/logout` clears the cookie
- [x] **B-14** Password policy (length, etc.) validated in the schema

### [x] B-15 Login rate limiting (Redis) ✅ done 2026-12-15 (commit `c04eccf` on `login-rate-limit`, not merged)
**Decided (2026-11-29):** counters in Redis (`INCR` + `EXPIRE`), a 15-minute window that throttles but never locks forever, and the response contract below.

**Progress:**
- ✅ Step 1, where the counters live: Redis. Built on `login-rate-limit` (commit `1f0ccfb`): a `redis:7-alpine` service with healthchecks (the backend waits for db and redis to be healthy), `REDIS_URL` in `Settings`, one shared client in `core/redis.py`, pinged at startup and closed at shutdown in the `main.py` lifespan, `RedisDep` in `api/deps.py`, CORS `expose_headers=["Retry-After"]`, and `redis==5.3.1` (5.3.0 pins PyJWT 2.9 and clashed with our 2.10.1)
- ✅ Step 2, the 429 contract (below). The frontend countdown is built on `dark-mode-and-tests` and is waiting for a real 429 to test against
- ✅ Step 3, the counter logic in `services/auth.login`: check/increment/reset with hashed email keys written (uncommitted, 2026-12-15). Dummy-hash timing and fail-open (RedisError caught in each helper, 0.5 s socket timeouts) done 2026-12-15, fail-open written by Claude at Vrashank's request
- ✅ Step 4, `TooManyAttempts` → 429 + `Retry-After` in `api/errors.py` (uncommitted)
- ✅ Step 5, tests: written by Claude at Vrashank's request (2026-12-15) in `tests/api/v1/test_login_rate_limit.py`, 11 tests, with a per-test `fake_redis` fixture in `conftest.py` (`fakeredis==2.41.0` in requirements-dev). Full suite green on 2026-12-15 (23 passed)

**Contract:** `429`, header `Retry-After: <seconds>` (exposed through CORS `expose_headers`), body `{"code": "TOO_MANY_ATTEMPTS", "detail": "Too many login attempts. Please try again later."}`. The message is the same whichever counter tripped and whether or not the email exists.

**Acceptance criteria**
- Two counters of **failed** logins per 15-minute window: per email (limit 5) and per client IP (limit 20). Put the limits and the window length in `Settings`, not inline
- The email is normalised (trimmed, lowercased) before it's used as a key. Store a hash of it in the key (`login:fail:email:<sha256>`), not the address itself: Redis isn't where personal data should sit in plain text
- The check runs in `services/auth.login` **before** the password check, so a blocked request never costs a bcrypt run. The service raises a `TooManyAttempts` domain error that carries the seconds left, and `api/errors.py` turns it into the 429 and sets `Retry-After`
- `Retry-After` is the remaining TTL of the counter that blocked (the larger one if both did)
- On a failure, both counters go up. `INCR` and `EXPIRE` go in one pipeline, so a key can never be left without an expiry
- A successful login clears the **email** counter only. Clearing the IP counter would let an attacker reset it by logging into their own account between guesses
- **Same timing whether or not the email exists:** today `authenticate()` skips bcrypt for an unknown email, so an unknown email answers faster and the response time reveals which emails have accounts. Verify against a fixed dummy hash in that case
- **If Redis is down,** logins still work (fail open) and a warning is logged. Note this choice in a comment
- The route passes the client IP to the service as a plain string (`request.client.host`), so the service stays HTTP-free (rule 2)
- Tests: 5 failures → the 6th attempt gets a 429 with `Retry-After` · a blocked email is blocked even with the right password · success resets the email counter · the IP limit trips across different emails · after the window (shorten it in the test) login works again

**Hints:** for tests, override `get_redis` with a fake client (look up `fakeredis`, which has an async version) so they don't need a real server. Behind a reverse proxy (Phase 5), `request.client.host` is the proxy's address: look up uvicorn `--proxy-headers` and `--forwarded-allow-ips`, and why you must never trust `X-Forwarded-For` from anyone except your own proxy.

### [ ] B-16 Cookie settings per environment + CSRF stance (lesson 9)
**Acceptance criteria**
- `Settings` gains `ENVIRONMENT` (`local` / `production`) and the cookie flags (`COOKIE_SECURE`, `COOKIE_SAMESITE`, `COOKIE_DOMAIN`), with safe defaults (secure on, `lax`, no domain). `api/cookies.py` reads them instead of its constants
- The app **refuses to start** when `ENVIRONMENT=production` and `COOKIE_SECURE` is false (a pydantic `model_validator` on `Settings`). A misconfigured deploy should crash loudly, not leak cookies over plain HTTP
- **Expiry matches:** the JWT `exp` and the cookie's `max_age` both come from `EXPIRES_DELTA`. Add a test that decodes the token set at login and compares its `exp` with the cookie
- **CSRF stance, written down** in a short "Security" section in `ARCHITECTURE.md`: SameSite=Lax cookie + frontend and API on the same site (Phase 5) + no state change on `GET` + a CORS allowlist. Then add the defence-in-depth check production frameworks use: for `POST` / `PUT` / `PATCH` / `DELETE`, if an `Origin` header is present and isn't in the allowlist → 403 `BAD_ORIGIN`
- Tests: a `POST` with a foreign `Origin` → 403 · with the frontend's origin → normal · with no `Origin` (curl, tests) → normal

**Hints (only when asked):** browsers treat `http://localhost` as a secure context, so `Secure` cookies already work in local dev. That's why login works today with `COOKIE_SECURE = True`. Why does SameSite=Lax alone stop a cross-site form `POST` from carrying the cookie, and what's left for the `Origin` check to catch? (Think about sibling subdomains.)

### [ ] B-17 Sessions you can cancel (lesson 8)
**D-5, default: option A.** Both are used in production. This is why A fits us better:

| | A. One access cookie + revocation (our choice) | B. Short access token + refresh token |
|---|---|---|
| How | Keep one httponly JWT cookie (e.g. 7 days). Add `users.token_version`, put it in the JWT, and compare it on every request | Access JWT lasts ~15 min; a refresh token (30 days, random, **stored hashed** in a table) mints new ones at `POST /auth/refresh`, and is rotated each time |
| Log out everywhere / after a password change | Bump `token_version`: every old cookie dies at once | Delete the user's refresh tokens. Access tokens live until they expire (≤ 15 min) |
| Stolen token | Valid until revoked or expired | Refresh-token reuse detection: a rotated token used twice → revoke the whole family |
| Cost | One integer column, one comparison | A table, rotation, reuse detection, a refresh route |
| Frontend | No change | An axios interceptor: on 401, call refresh once, then retry the request (Claude builds it) |

Recommendation: **A**. Refresh tokens mainly help when the access token sits in JavaScript where XSS can read it. Ours is httponly, so what we actually need is revocation, and A gives that for one column. B is worth learning, but it's the bigger build.

**Acceptance criteria (option A)**
- `users.token_version` (int, default 0) + migration. The JWT carries it (a `ver` claim). `get_user_from_token` rejects a token whose `ver` doesn't match
- `POST /auth/logout-all` (logged in) bumps the version and clears the cookie
- Tests: an old token stops working after the version bumps · logout-all → 401 on the next request with the old cookie

### [x] B-18 Deactivate vs delete account ✅ code done 2026-12-21 (commit `2ebf0e1` on `deactivate-account`); tests deferred, to write with Phase 2 tests
**Decided (2026-12-15):** keep `POST /users/me/delete` (no `DELETE` with a body), and reactivation is option 1: logging in with the right password reactivates the account.
**Endpoints**
- `POST /users/me/deactivate` body `{password}` → 204, clears the cookie
- `DELETE /users/me` body `{password}` → 204, clears the cookie. This replaces today's `POST /users/me/delete`, and the frontend switches in the same release (Claude). One caveat: HTTP gives a body on `DELETE` no defined meaning, and some proxies drop it. FastAPI and axios handle it, and in Phase 5 the proxy is ours, so it works here. If you'd rather not depend on that, keeping `POST /users/me/delete` is also a fine answer. Pick one

**Acceptance criteria**
- Deactivate sets `is_active = False` and keeps all data. A wrong password → 403 `INCORRECT_PASSWORD`
- **An inactive user can't use the app:** `get_user_from_token` returns nothing for them, so existing cookies stop working at once. Today neither it nor `authenticate()` checks `is_active`
- **Reactivation:** decide before you build it. Option 1 (common, e.g. Facebook): logging in with the right password reactivates the account. Option 2: a 403 `ACCOUNT_DEACTIVATED` asking them to confirm. Only reveal "deactivated" **after** the password is verified, so the answer can't be used to probe which emails exist
- Delete removes the user and every row they own through DB-level `ondelete="CASCADE"` (B-07)
- Tests: a deactivated user's cookie → 401 · data is still there after deactivating · after delete, every table has zero rows for that user · wrong password → 403 for both

### [ ] B-19 Change password (checkpoint 2)
**Endpoint:** `POST /users/me/password` body `{current_password, new_password}` → 204. The frontend already calls it (on mock data today).

**Acceptance criteria**
- Wrong `current_password` → 403 `INCORRECT_PASSWORD`. `new_password` goes through the same `PasswordField` policy as signup (B-14). A new password equal to the current one → 422
- **Other sessions end:** bump `token_version` (D-5 option A) and set a fresh cookie on this response, so this browser stays logged in while every other device is logged out
- Counts toward the B-15 failure limits, so it can't be used to guess the current password without limit
- Tests: change → old password fails at login, new one works · another client's old cookie → 401 · this response's new cookie → 200 on `/users/me`

### Phase 1 exit: security checklist (review together)
Go through these together before ticking Phase 1:
- [ ] No route returns another user's data (B-22 tests exist for every route so far)
- [ ] Passwords: bcrypt, 12-char minimum, 72-byte maximum, never logged, never returned in a response
- [ ] Login: rate limited (B-15), same answer and similar timing for a wrong password vs an unknown email
- [ ] Cookie: httponly, Secure, SameSite=Lax, and the expiry matches the JWT (B-16)
- [ ] Sessions can be revoked: logout-all and password change (B-17, B-19)
- [ ] CSRF stance written down + `Origin` check (B-16)
- [ ] CORS is an explicit allowlist, never `*` together with credentials
- [ ] Errors never leak stack traces or SQL (try a few malformed requests)
- [ ] `JWT_SECRET_KEY` is long and random, lives only in `.env`, and `.env` is in `.gitignore`
- [ ] Dependencies are pinned, and `pip-audit` reports nothing unpatched

## Phase 2: Core domain

Contracts drafted by Claude on 2026-11-29. Shapes are in `types.ts` (`Category`, `Account`, `Transaction`, `TransactionPage`), and the frontend already calls them through mocks in `src/api/index.ts`. Push back on anything before you start a task. Changing a line here is cheap, but changing it after the frontend is wired is not.

**Order:** B-20, B-22 for categories, B-23, then B-21. Accounts come before transactions because `transactions.account_id` needs the `accounts` table to exist. B-22 grows with every new route.

**Applies to all four tasks**
- **The API field is `id`.** The models use `category_id` / `transaction_id` as primary keys, but responses send `id` (like `UserOut`). You can either rename the columns to `id` in the migration (recommended: then a foreign key reads `categories.id`, the same as `users.id`) or map them in the `Out` schema. Pick one and use it everywhere. **Decided (2026-12-23): rename to `id`.** Done for every table: `categories` (migration `3f4399a52f4e`), `transactions`, `budgets`, `goals` (`7a1c2e9d4b10`).
- **Money goes out as a JSON number** (`1250.5`), not the string Pydantic v2 makes from a `Decimal` by default. Coming in, it's validated as a `Decimal` with at most 2 decimal places and a value that fits `Numeric(12,2)`.
- **Another user's row is a 404,** for every `{id}` route. It's never a 403, because a 403 would confirm the row exists.
- **Foreign ids in a request body** (`category_id`, `account_id`) must belong to the current user. A missing id and someone else's id get the **same 422** (`INVALID_CATEGORY` / `INVALID_ACCOUNT`), so nobody can probe which ids exist. This is the classic IDOR (insecure direct object reference) hole: the route checks who owns the transaction but forgets to check who owns the category it points at.
- **PATCH is partial.** Use an `XUpdate` schema with every field optional, and apply it with `model_dump(exclude_unset=True)`. Sending `"note": null` explicitly clears the note. Leaving `note` out leaves it unchanged. (Today the frontend sends every field on edit, which works with both.)
- **New error codes** go in `core/exceptions.py` and are mapped in `api/errors.py`: `NOT_FOUND` 404, `CATEGORY_EXISTS` 409, `CATEGORY_IN_USE` 409, `ACCOUNT_EXISTS` 409, `INVALID_CATEGORY` 422, `INVALID_ACCOUNT` 422. Each `detail` is a sentence the user can act on, because the UI shows it as-is.
- **Strings are trimmed** before validation and uniqueness checks. An all-spaces name is empty.

### [ ] B-20 Categories CRUD + seeded defaults (D-1: per-user) ← in progress
**Progress (25 Dec):** the tables, migrations, schemas, queries and the list of 12 defaults are written and committed. Lesson 1 connects them to signup. The backend's 23 tests pass with these changes.

**Endpoints**
- `GET /categories` → `Category[]`, ordered by type, then name
- `POST /categories` body `{name, type, necessity}` → 201 `Category`
- `PATCH /categories/{id}` body: any of those fields → `Category`
- `DELETE /categories/{id}` → 204

`Category` is `{id, name, type: "income" | "expense", necessity: "high" | "medium" | "low" | null}`. The model's `transaction_type` / `necessity_index` columns go out as `type` / `necessity`. There's no `is_system` field any more: under D-1 every category belongs to its user, and defaults are editable copies.

**Acceptance criteria**
- **Defaults are seeded at signup, in the same DB transaction as the new user:** if either insert fails, neither is kept. The list (name · type · necessity) is Food & Dining · expense · medium, Groceries · expense · high, Transport · expense · medium, Shopping · expense · low, Bills & Utilities · expense · high, Rent · expense · high, Entertainment · expense · low, Health & Fitness · expense · high, Fees & Charges · expense · medium, Salary · income, Freelance · income, Interest · income. Keep it in one data structure, not in 12 insert calls, and insert in this order: the frontend gives expense categories their colours in id order
- `name` is 1–30 characters after trimming. It's unique per user, **ignoring case**, so "Food" and "food" clash → 409 `CATEGORY_EXISTS` ("You already have a category called "Food".")
- `necessity` is only allowed on expense categories. Sending it on an income category → 422
- Deleting a category that still has transactions → 409 `CATEGORY_IN_USE` ("12 transactions use this category. Move them to another category first."). Your FK without `ondelete` already enforces this at the DB level, so the service check is there to give the friendly message
- Changing `type` on a category that has transactions → 409 `CATEGORY_IN_USE`. Under D-8 option B (see B-21) that change would quietly turn every one of those expenses into income
- Tests: the 12 defaults exist after signup · duplicate name in a different case → 409 · delete in use → 409 · user B can't read, edit or delete user A's category (404)

**Hints (only when asked):** the existing `UniqueConstraint("user_id", "name")` is case-sensitive. What does a unique index on `lower(name)` give you that a service-side check can't? (Two requests at the same moment.) Look up SQLAlchemy `Index(..., func.lower(...), unique=True)`.

### [ ] B-23 Accounts CRUD with computed balance (D-3)
**Endpoints**
- `GET /accounts` → `Account[]`, oldest first
- `POST /accounts` body `{name, type, institution, last4, opening_balance}` → 201 `Account`
- `PATCH /accounts/{id}` body: any of those fields → `Account`
- `DELETE /accounts/{id}` → 204

`Account` is `{id, name, type: "bank" | "cash" | "wallet" | "credit_card", institution, last4, opening_balance, balance}`.

**Acceptance criteria**
- New `Account` model + migration: user-scoped (`ondelete="CASCADE"`), `opening_balance Numeric(12,2)` default 0
- `transactions.account_id`: nullable FK with `ondelete="SET NULL"` and an index. Deleting an account keeps its transactions with `account_id = null`
- `balance` is **computed in the query, never stored**: `opening_balance + income − expenses` over that account's transactions. All accounts come from **one** query (LEFT JOIN + GROUP BY), not one query per account
- `name` is 1–50 characters, unique per user ignoring case → 409 `ACCOUNT_EXISTS`. `institution` is ≤ 50 characters or null. `last4` is exactly 4 digits or null
- `opening_balance` may be negative. On a credit card, negative means money already owed (`SCREENS.md` assumption #9)
- Tests: balance matches a hand-computed fixture · deleting an account leaves its transactions with `account_id = null` · user B gets a 404 on user A's account

**Hints (only when asked):** an account with no transactions must still show up with `balance = opening_balance`. Which join type keeps it, and what does `SUM` return over zero rows? (Look up `coalesce`.)

### [ ] B-21 Transactions CRUD
**D-8, default: option B, the type comes from the category.** The two options side by side:

| | A. Store it and validate it | B. Derive it from the category (our choice) |
|---|---|---|
| Model | New `transactions.type` column + migration | No change: your model already has no `type` column |
| Input | The client sends `type`, and a mismatch with the category → 422 | The client doesn't send it. If it's sent, it's ignored |
| Output | Read from the column | Read from `category.transaction_type`. `Transaction.category` is already `lazy="selectin"`, so it costs nothing |
| Can drift? | Yes: the same fact lives in two places, so you need validation to keep them in step | No: there's one source of truth |
| Totals by type | `SUM ... WHERE type = 'expense'` with no join | You need a join to `categories`. Spend-by-category needs that join anyway |

B is the usual way to handle this: don't store a fact you can derive, unless you have measured a reason to (and at this size you won't). Its one consequence is that a category's `type` can't change while it has transactions (B-20). The frontend works with either choice today: Pydantic ignores fields it doesn't know about, so `type` in the request is harmless under B.

**Endpoints**
- `GET /transactions?search=&type=&category_id=&account_id=&date_from=&date_to=&import_id=&page=&page_size=` → `TransactionPage` = `{items, total, page, page_size, totals: {income, expense}}`
- `POST /transactions` body `{amount, description, category_id, account_id, date, mode_of_purchase, note}` (+ `type` under option A) → 201 `Transaction`
- `PATCH /transactions/{id}` body: any of those fields → `Transaction`
- `DELETE /transactions/{id}` → 204

`Transaction` is `{id, type, amount, description, category_id, account_id, date, mode_of_purchase, note, import_id}`. `import_id` is always `null` until B-40 adds the column, but send the field from day one so the shape doesn't change later.

**Acceptance criteria**
- **Pagination:** `page` ≥ 1 (default 1) and `page_size` 1–100 (default 20). Anything outside that → 422. A page past the end is an empty `items` list, not an error
- **Lesson 6 replaces page numbers with a cursor:** `?limit=20&cursor=…` → `{items, next_cursor, total, totals}`. `next_cursor` is `null` on the last page, and a cursor that can't be read → 422. `total` and `totals` stay as they are. The Transactions screen switches to a "Show older" button in the same release
- **Order:** `date` newest first, then `id` newest first. The `id` tie-break matters: without it, two rows with the same timestamp can swap between pages, so one shows up twice and another never shows
- **`total` and `totals`** cover **every row matching the filters**, not only the current page. The Transactions page's summary strip shows them. Use one aggregate query (`SUM(...) FILTER (WHERE ...)` or `CASE`), not a Python loop over all rows
- **`search`:** a case-insensitive substring match over `description` and `note`. Escape `%` and `_` in the user's text before building the `ILIKE` pattern, so that searching "100%" doesn't match everything
- **Dates:** `date` is stored as `timestamptz`. Input must carry a timezone (`2026-10-10T09:15:00+05:30` or `...Z`), and a naive timestamp → 422. `date_from` / `date_to` are `YYYY-MM-DD`, **inclusive**, and mean calendar days in **Asia/Kolkata**: `date_to=2026-10-31` includes 23:59 IST on the 31st. Put the timezone name in `Settings`, not inline
- **Validation:** `amount` > 0 (the direction is in `type`). `description` 1–100 characters after trimming. `note` ≤ 1000 characters or null. `mode_of_purchase` only on expenses
- `category_id` and `account_id` must be the current user's (the IDOR rule above)
- Tests: filters combine correctly (type + category + date range) · the `date_to` boundary at 23:59 IST · totals ignore pagination · `page_size=101` → 422 · searching `"%"` matches only rows that contain `%`

**Hints (only when asked):** build the query once with all the filters, then reuse it twice: `.order_by().limit().offset()` for the page, and `func.count()` / `func.sum()` over the same filters for the totals. In crud that's one function that returns the filtered `select`, plus two that use it. How do you turn "Oct 31 in IST" into a `timestamptz` bound? (Hint: compare against midnight IST at the start of **Nov 1**, using `<`.)

### [ ] B-22 Ownership tests (lesson 3)
- For every route in B-20, B-21 and B-23: user B gets a 404 reading, editing or deleting user A's row, and a 422 when pointing their own transaction at A's category or account
- One parametrised test can cover many routes. A list of `(method, path)` pairs is enough

## Phase 3: Dashboard & planning

Contracts written by Claude on 2026-11-29. Shapes are in `types.ts` (`DashboardSummary`, `CashFlowPoint`, `CategorySpend`, `Budget`, `Goal`, `Holding`), and the frontend already calls them through mocks in `src/api/index.ts`, which compute them the same way.

**Suggested order:** B-30 → B-31 → B-32 → B-33 → B-34 → B-35 → B-36. The Phase 2 rules apply throughout: `id` in responses, money as JSON numbers, 404 for someone else's row, 422 for someone else's id in a body, partial PATCH.

**"This month" means a calendar month in Asia/Kolkata**, the same zone as the B-21 date filters. Write **one** helper that turns `(year, month)` into a `[start, end)` pair of `timestamptz` bounds, and use it everywhere in this phase. If every task computes month bounds its own way, they'll disagree at 11:30 pm on the 31st.

### [ ] B-30 Dashboard summary
**Endpoint:** `GET /dashboard/summary` → `DashboardSummary` = `{balance, income, expenses, balance_change_pct, income_change_pct, expenses_change_pct}`. No query parameters: it's always the current month.

**Acceptance criteria**
- `balance` = the sum of every account's balance, using the **same query** as `GET /accounts` (B-23), not a second copy of it
- `income` / `expenses` = this month's totals by type
- Each `*_change_pct` compares with last month: `(now − before) / |before| × 100`, rounded to 1 decimal. It's `null` when `before` is 0, because "up ∞%" isn't a number anyone can use. The balance a month ago is `balance − (this month's income − this month's expenses)`
- Tests with a fixture spanning two months: hand-computed totals, the `null` case, and a transaction at 23:59 IST on the last day counted in the right month

**Hints (only when asked):** this is the first of several aggregates (B-31, B-32, B-65). Put "income and expenses between two instants" in crud as one reusable function, and you won't need to write it again.

### [ ] B-31 Cash flow
**Endpoint:** `GET /dashboard/cash-flow?months=7` → `CashFlowPoint[]` = `[{month: "YYYY-MM", income, expenses}]`, oldest first, ending with the current month.

**Acceptance criteria**
- `months` is 1–24, default 7. Anything outside that → 422
- **Every month is present,** including months with no transactions (as zeros). A gap would make the chart's x-axis lie about time
- One grouped query (`GROUP BY` month), not one query per month
- Tests: a month with no data comes back as zeros · the order is oldest first · `months=25` → 422

**Hints (only when asked):** group by `date_trunc('month', date AT TIME ZONE 'Asia/Kolkata')`. Why does the `AT TIME ZONE` matter for a row at 00:30 IST on the 1st? Fill the empty months in Python, or look up Postgres `generate_series`.

### [ ] B-32 Spend by category
**Endpoint:** `GET /dashboard/spend-by-category?month=&year=` → `CategorySpend[]` = `[{category_id, amount}]`, expenses only, largest first. Categories with no spending are left out.

**Acceptance criteria**
- `month` 1–12 and `year` are both required (422 otherwise)
- One `GROUP BY category_id` query over that month's expenses
- Tests: income is never included · the order is largest first · another user's spending never shows up

### [ ] B-33 Budgets + spent vs limit (checkpoint 1)
**Endpoints**
- `GET /budgets?month=&year=` → `Budget[]` = `[{id, category_id, month, year, amount, spent}]`
- `POST /budgets` body `{category_id, month, year, amount}` → 201 `Budget`
- `PATCH /budgets/{id}` body `{amount}` → `Budget` (only the amount can change; to move a budget, delete it and create another)
- `DELETE /budgets/{id}` → 204

**Acceptance criteria**
- `spent` is **computed in the query** (that month's expenses in that category), never stored. The whole list comes from one query with a LEFT JOIN, not one query per budget
- `amount` > 0. `month` 1–12. `category_id` must be the user's **expense** category: an income category → 422 `INVALID_CATEGORY`
- A second budget for the same category and month → 409 `BUDGET_EXISTS` ("This category already has a budget for that month."). Your unique constraint backs this up, so also catch `IntegrityError` for two requests at the same moment
- Tests: `spent` matches a fixture · duplicate → 409 · income category → 422 · deleting the category deletes its budgets (B-07 cascade)

### [ ] B-34 Goals + contributions
**Endpoints**
- `GET /goals` → `Goal[]` = `[{id, name, description, target_amount, saved_amount, target_date, created_at}]`, nearest target date first
- `POST /goals` body `{name, description, target_amount, target_date}` → 201 `Goal` (`saved_amount` starts at 0)
- `PATCH /goals/{id}` body: any of those fields → `Goal`. `saved_amount` is **not** editable here
- `POST /goals/{id}/contributions` body `{amount}` → `Goal` with the new `saved_amount`. Negative means a withdrawal
- `DELETE /goals/{id}` → 204

**Acceptance criteria**
- A `goal_contributions` table (`goal_id` FK with `ondelete="CASCADE"`, `amount`, `created_at`), so there's a history (`SCREENS.md` assumption #8). The contribution row and the `saved_amount` update happen in **one** DB transaction
- **No lost updates:** two contributions arriving at the same moment must both count. Lock the goal row while you update it
- A withdrawal that would take `saved_amount` below 0 → 422 ("You can't withdraw more than you've saved."). An amount of 0 → 422
- `name` 1–50 characters (the model has no length yet, so add it in the migration). `description` ≤ 500 characters or null. `target_amount` > 0. A new goal's `target_date` must be in the future
- Tests: contributions add up · over-withdrawal → 422 · two concurrent contributions both count (two sessions, `asyncio.gather`)

**Hints (only when asked):** look up `SELECT ... FOR UPDATE` (`with_for_update()` in SQLAlchemy). What exactly goes wrong if two requests both read `saved_amount = 100`, both add 50, and both write?

### [ ] B-35 Holdings CRUD (manual)
**Endpoints**
- `GET /holdings` → `Holding[]`
- `POST /holdings` body `HoldingIn` → 201 `Holding` with `source = "manual"` and `xirr = null`
- `PATCH /holdings/{id}` body: any `HoldingIn` field → `Holding`. `updated_at` changes
- `DELETE /holdings/{id}` → 204

**Acceptance criteria**
- New `Holding` model + migration with **all** the D-13 fields from day one: `name`, `symbol`, `isin`, `asset_type`, `asset_class`, `sub_category`, `platform`, `plan`, `units`, `avg_buy_price`, `current_price`, `source`, `updated_at`. Then B-50 only adds tables and never alters this one
- **Precision that fits the data:** mutual fund units have up to 3–4 decimals, and NAVs have 4. Use something like `Numeric(18, 4)` for units and prices, and `Numeric(12, 2)` only for rupee totals
- `units` > 0, prices ≥ 0. `plan` only for `mutual_fund` (otherwise null). `isin`, when given, matches the ISIN format (12 characters: `IN`, 9 letters/digits, 1 check digit) and is stored uppercase
- `asset_class` is required, because the allocation views (B-52) group by it. Suggest a default from `asset_type` in the service (stock → equity, gold → gold), but let the client override it: an equity mutual fund and a liquid fund are both `mutual_fund`
- Tests: validation for each rule above · `plan` on a stock → 422 · user B can't see A's holdings

### [ ] B-37 Cached dashboard summary (lesson 19)
**Acceptance criteria**
- One Redis key per user and month, expiring after 5 minutes as a safety net
- Every write that changes the totals clears it: adding, editing or deleting a transaction, committing or undoing an import, changing an account's opening balance
- It's cleared **after** the commit. Clear it before, and another request can put the old number straight back
- If Redis is down, compute the answer and log a warning, the same choice as the login limiter
- Tests: the second read runs no SQL · add an expense → the new total straight away · user B's change leaves A's cache alone

### [ ] B-36 Phase 3 consistency test
- One fixture user with two months of data. The dashboard summary, cash flow, spend by category and budgets `spent` must all report the **same** month totals. This is what catches two queries quietly disagreeing about month bounds

---

## Phase 2b: Statement import (after B-21 and B-23)

Feature design: `FEATURES.md` Track A. Endpoints and shapes: `SCREENS.md` → "Statement import" + `types.ts`. The frontend is already built against these on mock data.

**Where the code goes (inside the fixed layout):** parsers are pure functions with no DB access, one module per source, so they're easy to test with real files. They go in `services/importers/` (`base.py` with the shared row shape, `generic.py`, `hdfc.py`, …, `merchant.py`, `categorise.py`). This adds a sub-package inside `services/` and doesn't change the structure.

### [ ] B-40 Import models + migration
**Acceptance criteria**
- Tables for import batches, staging rows, category rules and the user's saved templates. All user-scoped with `ondelete="CASCADE"`
- `transactions.import_id` (nullable FK, `ondelete="SET NULL"`) and a column that makes duplicate detection a fast indexed lookup (e.g. a reference/fingerprint)
- A hand-checked migration with a working `downgrade()`
**Hints (only when asked):** what should happen to a transaction if its batch row is deleted? What's the cheapest query that answers "have I seen this UPI ref on this account before"?

### [ ] B-41 Upload endpoint (untrusted files) 🔴
**Acceptance criteria**
- `POST /imports` takes multipart (`source_id`, `account_id`, `password`, `file`). The file is never written to disk and never logged. The password is never stored or logged
- Rejects over 10 MB (413) and wrong types (415) **before** parsing. Over 5,000 rows → 422
- Error bodies use the existing `{code, detail}` shape: `WRONG_PASSWORD`, `UNREADABLE_FILE`, `WRONG_TEMPLATE`
- Tests: too big, wrong type, wrong password, another user's `account_id` → 404
**Hints (only when asked):** look up `UploadFile` and `python-multipart`. Why isn't the file extension enough to trust? What does an `.xlsx` (a zip) let an attacker do (zip bombs)? `openpyxl` read-only mode.

### [ ] B-42 Parsers: generic + 2 banks
**Acceptance criteria**
- Generic CSV/XLS(X) with a `ColumnMapping`: header-row detection (banks put account info above the table), debit/credit or single signed amount, the listed date formats. `save_as` stores a personal template
- Two bank templates built from **your own real exports** (numbers changed), each with a test that parses the fixture and checks the row count and totals
- Reconciliation: `opening + credits − debits == closing` sets `reconciled`
**Hints (only when asked):** SBI's ".xls" is really tab-separated text. Store money as `Decimal` from the first moment; never `float("1,24,500.00")`.

### [ ] B-43 Merchant extraction, duplicates, transfers (D-9)
**Acceptance criteria**
- Narration families parsed: UPI, NEFT/IMPS/RTGS, ATM, POS, ACH/NACH, card autopay. Cleaned `description` + `merchant_key` + `reference`
- Duplicates: same account, amount, ±1 day and same reference (or same normalised narration). Re-uploading an overlapping statement creates nothing new
- Transfers (card bill payment, self transfer, SIP/NACH to brokers/AMCs) flagged and `include=false`
- Table-driven tests: one line per real narration → expected merchant/flags
**Hints (only when asked):** `pytest.mark.parametrize` was made for this. Regexes per family beat one giant regex.

### [ ] B-44 Categorisation stage 1 + rules (D-11)
**Acceptance criteria**
- Order: user rules → the user's own history for that merchant → keyword list → none. Each result carries `category_source` and a `reason` sentence
- Rules CRUD, `GET /rules/match?text=`, `apply_to_existing` returns how many transactions changed
- The keyword list lives in one data file you can extend without code changes
**Hints (only when asked):** this is plain Python with no ML. Keep it a pure function `categorise(row, rules, history) -> Suggestion`, so tests need no DB.

### [ ] B-45 Review, commit, undo
**Acceptance criteria**
- `GET /imports/{id}`, `GET /imports/{id}/rows`, bulk `PATCH /imports/{id}/rows`, `POST /imports/{id}/commit`, `DELETE /imports/{id}`, `GET /imports`
- Commit is one DB transaction (rule 4: only the service commits), inserts in bulk, sets `import_id`, and returns 409 when run twice or while included rows lack a category
- Undo deletes exactly that batch's transactions
- Tests: commit twice → 409 · undo leaves other data alone · user B can't see user A's batch (404)
**Hints (only when asked):** what happens if the server crashes halfway through a commit? Why does one transaction make that safe?

### [ ] B-47 Background worker (lesson 16)
**Why:** reading a long statement takes longer than a web request should, and a crash halfway must not lose it.

**Contract:** `POST /imports` answers 202 with the batch in `status: "processing"`. The screen asks `GET /imports/{id}` once a second until it's `ready` or `failed` (with an `error` sentence).

**Acceptance criteria**
- A `jobs` table: `kind`, `payload`, `status` (`queued`, `running`, `done`, `failed`), `attempts`, `run_at`, `locked_until`, `last_error`, with an index for "next job that's due"
- Workers claim a job with `SELECT … FOR UPDATE SKIP LOCKED` in a short transaction, so two of them never hold the same one
- If a worker dies, its job is free again once `locked_until` has passed
- A job that fails is retried up to 5 times, waiting longer each time with a bit of randomness. Then it's marked `failed` and kept, so somebody can look at it
- **The file waits in Redis** under a random key that expires after 15 minutes, with saving to disk turned off (D-16). It never goes into the `jobs` table, where backups would copy it. A PDF password is used in the request to unlock the file and is never stored
- On shutdown, a worker finishes its current job first
- Tests: 2 workers and 100 jobs, each done once · a worker killed mid-job → the other finishes it · a job that always fails stops after 5 tries

### [ ] B-46 Housekeeping
**Acceptance criteria**
- Staging rows are deleted after commit, and uncommitted batches after 7 days (D-12)
- Uploads are rate-limited per user
**How:** no scheduler needed yet. A clean-up on each new upload is enough for v1.

---

## Phase 3b: Investments (with Phase 3)

Feature design: `FEATURES.md` Track B. Endpoints: `SCREENS.md` → "Investment statement import" and "Insights and portfolio".

Full write-ups for B-50…B-53 added by Claude on 2026-11-29. B-35 already created the holdings table with every D-13 field, so B-50 only adds new tables.

### [ ] B-50 Holding history + allocation target (D-13)
**Acceptance criteria**
- `holding_transactions`: `holding_id` (FK, `ondelete="CASCADE"`), `date`, `kind` (`buy` / `sell` / `dividend_reinvest` / `switch_in` / `switch_out`), `units`, `price`, `amount`. This is what XIRR (B-52) runs on. A unique constraint on (`holding_id`, `date`, `kind`, `units`, `amount`) means importing the same CAS twice can't double the history
- `allocation_targets`: one row per user (`user_id` is the primary key) with a percentage per asset class. Until the user saves one, the API returns the default 60 equity / 30 debt / 10 gold (`SCREENS.md`), **without** inserting a row
- A hand-checked migration with a working `downgrade()`

**Hints (only when asked):** a row per user with one column per asset class, or one row per (user, asset class)? Which one makes "the values sum to 100" easier to enforce, and which one survives a new asset class being added?

### [ ] B-51 CAS import
**Endpoints** (shapes `HoldingImport`, `HoldingImportRow`, `HoldingImportCommitResult` in `types.ts`):
- `POST /holdings/imports` (multipart: `source_id`, `file`, `password`) → `HoldingImport` with `status: "ready"`
- `GET /holdings/imports` (newest first) · `GET /holdings/imports/{id}`
- `PATCH /holdings/imports/{id}/rows/{row_id}` body `{include}` → `HoldingImportRow`
- `POST /holdings/imports/{id}/commit` → `HoldingImportCommitResult` · `DELETE /holdings/imports/{id}` → 204 (only before commit)

**Acceptance criteria**
- **Same untrusted-file rules as B-41:** size and type checked before parsing, parsed in memory, never written to disk, never logged. The CAS password (usually PAN-based) is used once and never stored or logged. Reuse B-41's upload checks rather than copying them
- Parse with `casparser`. Each scheme becomes a row with its ISIN, units, NAV, value and transactions
- **Matching:** by ISIN first, then by exact name. Each row gets `new` / `update` (units or price changed) / `unchanged`. Holdings imported earlier but absent from this statement get a `missing` row with `include = false` by default, so nothing is removed unless the user says so
- **Commit is one DB transaction:** create, update or remove holdings, and insert their `holding_transactions` (the B-50 unique constraint makes a re-import a no-op). Imported holdings get `source = "import"`. Committing twice → 409
- Tests with **your own CAS, numbers changed:** the row count, the total value, and that re-importing the same file creates nothing new

**Hints (only when asked):** `casparser` can return the ISIN and AMFI code for each scheme. Which one is the stable key across fund renames?

### [ ] B-52 XIRR + allocation target
**Endpoints:** `xirr` is filled in on `GET /holdings`, and `GET` / `PUT /portfolio/target` → `AllocationTarget`.

**Acceptance criteria**
- **XIRR per holding:** money in (buys) is negative, money out (sells) is positive, and today's value is a final positive flow dated today. Solve with Newton's method (write it yourself, about 20 lines), and fall back to bisection when Newton doesn't converge
- `xirr` is `null` (never an error) when there's no history (manual holdings), fewer than 2 flows, or no sign change
- A portfolio XIRR over every holding with history, for the Investments summary
- `PUT /portfolio/target`: whole numbers 0–100 per asset class that sum to exactly 100, otherwise 422 with a message saying what they sum to
- Tests: known XIRR examples (compute a few by hand or in a spreadsheet's `XIRR`, to 0.01%) · no history → null · target that sums to 99 → 422

**Hints (only when asked):** Newton needs the derivative of the NPV function. Write it out on paper first. What starting guess would you pick, and why do some cash flows have no answer at all?

### [ ] B-53 Daily AMFI NAV refresh (D-14, D-15), after v1
**Where it runs:** the worker from B-47 also runs scheduled jobs. A unique key on (job name, date) means it runs once a day however many workers there are. The other options were a scheduler inside the web process, which runs once per web worker and can be skipped by a deploy, or a separate cron container, which is simple but is one more thing to run. A ready-made library is fine later. Not `arq`: its maintainers only fix bugs now.

**Acceptance criteria**
- Download the **whole** public `NAVAll.txt` once (so nobody outside learns which funds anyone holds) with a timeout and one retry. Parse it and update `current_price` on every holding whose ISIN matches, for all users, in one transaction
- The holding records the price date, not just `updated_at`, so the UI can say "NAV as of 28 Nov"
- **Safe to run twice:** a second run the same day changes nothing. A failed download leaves the prices as they were and logs the error
- The job's code lives in `services/` (it's business logic). The entry point that the scheduler calls is a thin script
- Tests use a saved snippet of `NAVAll.txt` (a few lines, semicolon-separated), never the network

**Hints (only when asked):** the file has two ISIN columns per scheme (growth, and payout/reinvestment). Which one matches what's in a CAS?

## Phase 4: Insights & advice

Rules, formulas and thresholds: `FEATURES.md` Tracks C and D. Endpoints: `SCREENS.md` → "Insights and portfolio" and "Advice endpoints".

**Suggested order:** B-65 → B-66 → B-60 → B-61 → B-62 → B-67 → B-68 → B-64 → B-63 → B-70 → B-71 → B-69. The snapshot (B-65) comes first because every other task reads it.

**Where the code goes (inside the fixed layout):** `services/advice/` with `snapshot.py` (builds the snapshot from crud queries), `rules/` (one small module per rule family, each a pure function), `registry.py` (the list of rules) and `waterfall.py`. Rules never touch the DB: they get a snapshot and a profile, and return findings. 

### [ ] B-65 Financial snapshot service ⭐
**Acceptance criteria**
- One service function builds a `FinancialSnapshot` (shape in `types.ts`) for a user and month from crud aggregate queries, and `GET /advice/snapshot` exposes it
- Salary detection: recurring income from the same payer on a similar date is "salary". Otherwise the 3-month average
- `months_of_data` is honest, and the fields that need 3 months come back as `null` when there isn't enough data
- The dashboard summary (B-30) and the snapshot share the same queries (no copy-pasted SQL)
- Tests on a fixture user with hand-computed expected numbers
**Hints (only when asked):** this is the "single source of truth" pattern. Ask of every number: "is there exactly one place that computes this?"

### [ ] B-66 Financial profile
**Acceptance criteria**
- `GET/PUT /users/me/financial-profile`, every field optional, validated (birth year in a sane range, dependents ≥ 0, target months 1–24)
- `emergency_months_target` defaults from `employment` until the user sets it
**Hints (only when asked):** one-to-one with `users`. A separate table, or columns on `users`? Think about which one keeps `UserOut` clean.

### [ ] B-67 Next best move
**Acceptance criteria**
- `GET /advice/next-move` runs the waterfall in `FEATURES.md` Track D #1 over the snapshot, and the amounts never add up to more than the surplus
- Each move has a `reason`. `assumptions` lists the defaults used. `profile_complete` is false when the profile is empty
- A surplus ≤ 0 returns a single `spend_less` move pointing at the category furthest above its usual level
- Table-driven tests: card dues present, emergency fund full, no goals, negative surplus
**Hints (only when asked):** write the waterfall as a loop over ordered steps, each taking "money left" and returning "(move, money left)". Then a new step is one function, not a new `if` branch.

### [ ] B-68 Month-end forecast + upcoming bills
**Acceptance criteria**
- `GET /advice/forecast` (current or future month only, past → 422): spent so far + bills still due (from B-62) + median daily variable spend × days left. The range is the 25th–75th percentile of past stretches of the same number of days (single days are mostly ₹0, so their percentiles are useless), widened if needed to contain the projection
- `daily` series and per-category projection vs budget; `upcoming` = next 14 days
- Tests with a frozen "today"
**Hints (only when asked):** how do you make "today" testable? (Look up passing a clock in, or `freezegun`.)

### [ ] B-69 What-if
**Acceptance criteria**
- `POST /advice/what-if` applies the changes to the snapshot and projects month by month over the horizon. It saves nothing
- Return assumptions per asset class come from config and are listed in `assumptions`
- Follows the model in `FEATURES.md` Track D #4 (SIPs → goals → money beyond the safety net invested at the target mix). With no changes, scenario equals baseline
- Under 100 ms for a 30-year horizon (the UI calls it while sliders move)
**Hints (only when asked):** the request is a discriminated union (`kind`). Look up Pydantic's `Field(discriminator="kind")`.

### [ ] B-70 Budget suggestions
**Acceptance criteria:** `GET /budgets/suggestions` per the rules in Track D #5, each with a `reason`; categories with a typical month under ₹250 are left out (no one needs a budget for SMS charges).

### [ ] B-71 Unusual charge alerts
**Acceptance criteria:** `GET /alerts`, `POST` / `DELETE /alerts/{id}/dismiss` (DELETE restores, for Undo), the four detectors in Track D #6 over the last 45 days, stable alert ids (so a dismissal sticks), an `action` link built from the normal transaction filters, and tests for each detector.

### [ ] B-60 Health checklist
**Endpoint:** `GET /insights?month=&year=` → `InsightsReport` = `{month, year, checks, insights, generated_at}`. This task fills `checks`. B-61 fills `insights`.

**Acceptance criteria**
- The six checks in `FEATURES.md` Track C, in this order and with these keys: `savings_rate`, `emergency_fund`, `needs_wants_savings`, `credit_cards`, `investing_rate`, `goal_pace`. Use the formulas and good / fair / poor bands from that table, and put the thresholds in one constants module so tuning one never means hunting through rules
- Each check is a **pure function** `(snapshot, profile) -> HealthCheck`, listed in the registry. No DB access inside a rule
- **Not enough data is a status, not an error:** `status: "unknown"` and `value: null` with a `summary` that says what's missing ("Needs 3 months of data. You have 1.")
- `why` and `how` are fixed sentences per check. `summary` uses the user's numbers. `needs_wants_savings` fills `breakdown` with needs / wants / savings against 50 / 30 / 20
- Tests: table-driven over fixture snapshots (no DB). One row per band edge, e.g. savings rate 19.9% → fair, 20% → good

### [ ] B-61 Insight cards + dismiss
**Endpoints:** `insights` in `GET /insights`, plus `POST` / `DELETE /insights/{id}/dismiss` → 204 (`DELETE` restores, which powers the Undo toast).

**Acceptance criteria**
- The rules from Track C, with the same rule ids the frontend mock uses: `category_spike`, `lifestyle_creep`, `card_interest`, `subscriptions`, `bank_fees`, `small_leaks`, `idle_cash`, `regular_plans`, `concentration`, `allocation_drift`, and a positive card (`best_month` / `savings_streak`). Each is a pure function over the snapshot that returns zero or more `Insight`s
- **Stable ids** built from rule + subject + period, e.g. `category_spike:3:2026-11`. Next month's spike is a new card, but this month's stays dismissed across reloads
- Dismissals are stored in an `insight_dismissals` table (`user_id`, `insight_id`, `dismissed_at`, unique on the pair). **Replace `SavingSuggestion`**: drop its table in the same migration, since nothing uses it. Dismissing twice, or restoring something that isn't dismissed, is still 204 (idempotent)
- Dismissed cards are left out of `GET /insights`. Sorted by severity (critical → warning → info → positive)
- Every card with a subject has an `action` link built from the normal filters, e.g. `/transactions?category_id=3&date_from=…`
- Tests: one per rule with a fixture that triggers it and one that doesn't · dismiss → gone · restore → back · user B can't dismiss A's card (it simply has no effect on A)

### [ ] B-62 Recurring payments
**Endpoint:** `GET /recurring` → `RecurringPayment[]`, by `next_date`.

**Acceptance criteria**
- Detection as a pure function over the last 13 months of expenses, grouped by merchant (B-43's `merchant_key` once it exists, the normalised `description` until then). It counts as recurring when there are at least 3 charges within ±15% of the latest amount, and the **median** gap falls in a cadence window: weekly 5–9 days, monthly 25–35, quarterly 80–100, yearly 350–380. At least 75% of the gaps must fall in that window too (one late payment shouldn't hide a subscription). It's dropped if the last charge is older than 1.5 cadences, because the user has probably cancelled. The frontend mock (`detectRecurring` in `src/api/mock-insights.ts`) is the reference model
- `next_date` = last date + cadence. `annual_cost` = latest amount × charges per year. `previous_amount` is set when the latest charge differs from the one before (Spotify ₹119 → ₹139)
- B-68 (bills due) reads from this same function. Don't write a second detector
- Tests: table-driven with dated charge lists → expected cadence or none, including near misses (2 charges, irregular gaps, a 40% jump)

### [ ] B-63 Year in review
**Endpoint:** `GET /insights/year?year=` → `YearReview` = `{year, income, expenses, savings_rate, months, by_category, top_merchants, biggest_expense, best_month, no_spend_days, subscriptions_total}`.

**Acceptance criteria**
- `months` always has 12 points, Jan…Dec, with zeros for empty months (the B-31 query with a different range, not a new one)
- `top_merchants`: the 5 largest by total spend, with counts. `biggest_expense`: the single largest expense transaction. `best_month`: the highest savings rate among months with income. `no_spend_days`: days in the year (up to today for the current year) with no expenses. `subscriptions_total`: from B-62
- A year with no data → 200 with zeros and nulls, not a 404
- Tests: one fixture year with hand-computed values for every field

### [ ] B-64 Consistency test (Phase 4)
- For one fixture user and month: the dashboard summary (B-30), budgets `spent` (B-33), the snapshot (B-65) and the savings-rate check (B-60) report the **same** income, expenses and savings rate. If they disagree, one of them has its own copy of a query

## Phase 6: Assistant (after deployment)

- [ ] **B-72** Tax-free gains harvesting: FIFO over CAS lots (B-50), long-term equity gains vs the yearly exemption (kept in config with a "last checked" date). Contract agreed with Claude when this starts
- [ ] **B-73** Ask Centsible: a local model through Ollama with tool calling. The tools are our own service functions (snapshot, what-if, transaction search). The model never sees raw data it didn't ask for through a tool, and nothing leaves the server. Contract and model choice agreed with Claude when this starts

