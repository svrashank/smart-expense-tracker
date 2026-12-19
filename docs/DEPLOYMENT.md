# Deployment plan (Phase 5): proposal

_Drafted by Claude on 2026-11-29. Deployment is joint work: this proposes and explains. Vrashank makes the decisions and picks which hands-on parts to do._

## Where we are

Today's Docker setup is for development only:

| Piece | Now | Why it can't go to production as is |
|---|---|---|
| Backend image | `python:3.11-slim`, runs as **root**, one uvicorn process | A bug that lets someone run code gets root in the container. One process uses one CPU core |
| Frontend image | Runs the **Vite dev server** (`npm run dev`) | Slow, unminified, and has a dev-only file server. Production serves the built static files |
| Secrets | `.env` (never committed, good). But `docker-compose.yml` has `POSTGRES_PASSWORD: fastapi_pass` **in git** | Fine for local dev. In production every secret must come from outside the repo |
| Migrations | Run by hand (`alembic upgrade head`) | A deploy that forgets them crashes on the first query |
| HTTPS, proxy | None. Frontend :5173 and API :8000 on different origins | Cookies need `Secure` (HTTPS), and same-site hosting is part of our CSRF stance (B-16) |
| CI | None | Nothing stops a broken commit from reaching `main` |
| Backups | None | One bad migration or disk failure and the data is gone |
| Python version | Local venv 3.10, image 3.11 | Tests on 3.10 can pass while the 3.11 image fails, or the other way round. Use one version everywhere |

## The plan, smallest useful step first

Each step can ship on its own. Steps 1 and 2 can start now (end of Phase 1), as `PROJECT_PLAN.md` suggests.

### Step 1: CI on every push (GitHub Actions)
One workflow, `.github/workflows/ci.yml`, with two jobs that run in parallel:

- **backend:** Python 3.11. `pip install -r requirements-dev.txt`, `ruff check`, `ruff format --check`, `pytest`. Postgres and Redis run as **service containers**, so the tests hit a real database, as they do locally.
- **frontend:** Node 22. `npm ci`, `npm run lint`, `npm run build` (that runs `tsc -b`), `npm test`.

Then turn on **branch protection** for `main`: CI must pass before a merge.

A sketch of the backend job, to show its shape (not a drop-in file):
```yaml
backend:
  runs-on: ubuntu-latest
  services:
    db:
      image: postgres:15
      env: { POSTGRES_USER: test, POSTGRES_PASSWORD: test, POSTGRES_DB: expense_tracker_test }
      ports: ["5432:5432"]
      options: --health-cmd pg_isready --health-interval 5s --health-retries 10
  env:
    # Settings reads real env vars when there's no .env file. In CI the database
    # is on localhost, not on the compose host "db".
    TEST_DATABASE_URL: postgresql+asyncpg://test:test@localhost:5432/expense_tracker_test
    # ...plus every other required Settings field, with throwaway values
  defaults: { run: { working-directory: backend } }
  steps:
    - uses: actions/checkout@v4
    - uses: actions/setup-python@v5
      with: { python-version: "3.11", cache: pip }
    - run: pip install -r requirements-dev.txt
    - run: ruff check . && ruff format --check .
    - run: pytest -q
```
**Things to learn here:** service containers, caching dependencies, why CI uses `npm ci` and not `npm install`, and why the CI secrets are throwaway values, never the real ones.

### Step 2: production images
- **Backend, multi-stage build:** a builder stage installs the dependencies, and a slim runtime stage copies only what's needed. It runs as a **non-root user** with no compilers or dev packages, and has a `HEALTHCHECK` on `/health`.
- **Workers:** several worker processes instead of one, sized to the CPU (`uvicorn --workers N`, or gunicorn with uvicorn workers). This is also why login counters had to live in Redis (B-15): each worker has its own memory.
- **Frontend:** stage 1 runs `npm ci && npm run build`. Stage 2 is just the `dist/` folder served by the reverse proxy (step 3). No Node in production.
- Keep the dev Dockerfiles for local work, and add `Dockerfile.prod` (or a `target:`) next to them.

### Step 3: one site behind a reverse proxy, with HTTPS
Put a reverse proxy in front of everything. **Caddy** is the simplest choice: it gets and renews Let's Encrypt certificates on its own. nginx + certbot is the classic alternative, with more moving parts.

```
https://centsible.example  ─▶ Caddy ─┬─ /api/*  → backend:8000
                                     └─ /*      → the frontend's static files
```
- **Same origin:** the browser sees one site, so CORS isn't needed in production, and the auth cookie is first-party. This completes the CSRF stance in B-16
- Uvicorn needs `--proxy-headers --forwarded-allow-ips=<the proxy>` so `request.client.host` is the user's real IP, not Caddy's. B-15's per-IP limit depends on this
- Postgres and Redis get **no public ports**. Only Caddy's 80/443 face the internet

### Step 4: migrations on deploy
A one-off `migrate` step runs `alembic upgrade head` before the new app version starts, and the deploy stops if it fails. Write migrations so the **old** code still works with the **new** schema (add a column first, start using it in the next release, drop old ones later). Then a deploy never has a moment where code and database disagree.

### Step 5: secrets and config
- A production env file lives only on the server, readable by the deploy user only (`chmod 600`), or in the platform's secret store on a PaaS
- `ENVIRONMENT=production`. The B-16 validator then refuses to start with insecure cookie settings
- A fresh `JWT_SECRET_KEY` for production (`openssl rand -hex 32`). Never reuse the dev one
- Move `POSTGRES_PASSWORD` out of `docker-compose.yml` and into the env file

### Step 6: backups, and one real restore
- A nightly `pg_dump`, compressed, kept for 14 days, and copied **off the server** (object storage, or at least another machine)
- **Restore it once** into a scratch database and log in to the restored copy. The Phase 5 exit criteria require this, because a backup nobody has restored is only a hope

### Step 7: logs and a health alarm
- JSON logs with a request id on each line, so one user's request can be followed through the logs. Never log passwords, tokens or uploaded files (this matters for B-41)
- A free uptime checker pings `/health` every few minutes and emails you when it fails

## D-6: where it runs (your decision)

| | A. A small VPS (Hetzner, DigitalOcean, …) with Docker Compose + Caddy | B. A PaaS (Render, Fly.io, Railway, …) |
|---|---|---|
| What you learn | Linux, SSH, firewalls, Docker in production, TLS, backups: the whole stack | Deploy config and managed services. The platform hides the rest |
| Ops work | Yours: OS updates, firewall, backups, disk space | Mostly the platform's |
| Postgres / Redis | Containers you run and back up yourself | Managed add-ons, usually with backups built in |
| Daily job (D-15) | The cron container from B-53 just works | A "cron job" feature, configured per platform |
| Cost | One small server a month, predictable | Free tiers sleep or expire (check each one's current terms). Paid tiers per service add up |
| Moving later | Your compose file runs anywhere | Some config is platform-specific |

**Recommendation: A, a VPS.** The goal of this project is to learn production deployment, and a VPS teaches every layer that a PaaS hides. You already have a compose file, and Caddy makes HTTPS a few lines. Check current prices before choosing a provider. Any small Linux VM (2 vCPU, 2–4 GB RAM) is enough.

**If you pick A, server hardening comes first, before any app runs:** SSH keys only (password login off), a non-root deploy user, a firewall allowing only 22/80/443, and automatic security updates.

## Exit criteria (from PROJECT_PLAN.md)
- [ ] A public HTTPS URL
- [ ] CI green on `main`, with branch protection on
- [ ] A backup restored once, for real

## Suggested order and who does what
1. **CI** (now, ~1 session). Vrashank writes the backend job, Claude the frontend job, then review each other's
2. **Decide D-6**
3. Production images (Vrashank: backend, Claude: frontend)
4. Server or platform setup + Caddy (Vrashank, Claude explains)
5. Migrations on deploy, secrets (together)
6. Backups + restore test (Vrashank)
7. Logs + uptime check (together)
