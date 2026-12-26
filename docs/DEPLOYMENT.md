# Deployment plan (milestone 2)

_Updated 25 Dec 2026. The hands-on parts are lessons 10 to 13 in `LEARNING_PLAN.md`. Each full lesson is written just before you start it, and this page is the overview it's written from._

| Step | Lesson | Vrashank | Claude |
|---|---|---|---|
| 1. CI | 10 | Backend job, branch protection | Frontend job |
| 2. Production images | 11 | Backend | Frontend |
| 3. One site, HTTPS | 12 | Server, firewall, Caddy, first deploy | Explains each part first |
| 4. Safe migrations | 13 | A change on the live database | |
| 5. Secrets and config | 12 | Creates the real secrets | The settings that read them |
| 6. Backups and a restore | 13 | All of it | |
| 7. Logs and alarms | 21 | All of it | An uptime check from day one |

**You decide one thing:** where it runs (D-6, below). It costs money, so Claude won't choose for you.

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

Each step can ship on its own.

### Step 1: CI on every push (lesson 10)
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

### Step 2: production images (lesson 11)
- **Backend, multi-stage build:** a builder stage installs the dependencies, and a slim runtime stage copies only what's needed. It runs as a **non-root user** with no compilers or dev packages, and has a `HEALTHCHECK` on `/health`.
- **Workers:** several worker processes instead of one, sized to the CPU (`uvicorn --workers N`, or gunicorn with uvicorn workers). This is also why login counters had to live in Redis (B-15): each worker has its own memory.
- **Frontend:** stage 1 runs `npm ci && npm run build`. Stage 2 is just the `dist/` folder served by the reverse proxy (step 3). No Node in production.
- Keep the dev Dockerfiles for local work, and add `Dockerfile.prod` (or a `target:`) next to them.

### Step 3: one site behind a reverse proxy, with HTTPS (lesson 12)
Put a reverse proxy in front of everything. **Caddy** is the simplest choice: it gets and renews Let's Encrypt certificates on its own. nginx + certbot is the classic alternative, with more moving parts.

```
https://centsible.example  ─▶ Caddy ─┬─ /api/*  → backend:8000
                                     └─ /*      → the frontend's static files
```
- **Same origin:** the browser sees one site, so CORS isn't needed in production, and the auth cookie is first-party. This completes the CSRF stance in B-16
- Uvicorn needs `--proxy-headers --forwarded-allow-ips=<the proxy>` so `request.client.host` is the user's real IP, not Caddy's. B-15's per-IP limit depends on this
- Postgres and Redis get **no public ports**. Only Caddy's 80/443 face the internet

### Step 4: migrations on deploy (lesson 13)
A one-off `migrate` step runs `alembic upgrade head` before the new app version starts, and the deploy stops if it fails. Write migrations so the **old** code still works with the **new** schema (add a column first, start using it in the next release, drop old ones later). Then a deploy never has a moment where code and database disagree.

### Step 5: secrets and config (lesson 12)
- A production env file lives only on the server, readable by the deploy user only (`chmod 600`), or in the platform's secret store on a PaaS
- `ENVIRONMENT=production`. The B-16 validator then refuses to start with insecure cookie settings
- A fresh `JWT_SECRET_KEY` for production (`openssl rand -hex 32`). Never reuse the dev one
- Move `POSTGRES_PASSWORD` out of `docker-compose.yml` and into the env file

### Step 6: backups, and one real restore (lesson 13)
- A nightly `pg_dump`, compressed, kept for 14 days, and copied **off the server** to S3. The server's key can only add files to that one bucket: it can't read, delete or list them. If someone breaks into the server, your old backups survive. Giving a key only the rights it needs is called least privilege, and it's a common AWS interview question
- **Restore it once** into a scratch database and log in to the restored copy. The Phase 5 exit criteria require this, because a backup nobody has restored is only a hope

### Step 7: logs and a health alarm (lesson 21)
- JSON logs with a request id on each line, so one user's request can be followed through the logs. Never log passwords, tokens or uploaded files (this matters for B-41)
- A free uptime checker pings `/health` every few minutes and emails you when it fails

## D-6: where it runs (your decision, before lesson 12)

**Recommendation: a small server at a fixed monthly price (a VPS), plus AWS for the backups.**

| | A. Small VPS with Docker Compose and Caddy | B. A platform like Render or Fly.io | C. Everything on AWS |
|---|---|---|---|
| What you learn | Linux, SSH, firewalls, HTTPS, backups: every layer | Mostly the platform's settings | The most-requested cloud, but a lot at once |
| Cost | One predictable bill | Free tiers sleep, so a recruiter waits for your demo to wake up | Easy to get a surprise bill |
| Your work | Updates, backups, disk space | Very little | Plenty |
| Runs all year? | Yes | Yes, on a paid plan | **Not on the free plan** |

**The AWS trap.** The free plan for new accounts ends after 6 months, or sooner if the credits run out. AWS then suspends the account and you lose access to everything in it, unless you upgrade to a paid plan ([AWS's own FAQ](https://aws.amazon.com/free/faqs/), read on 25 Dec). A demo link that dies in the middle of your job search is worse than no link.

**So how do you learn AWS?** Three small steps: S3 and access rights in lesson 13, then one optional weekend where you put the same image on AWS with a managed database, write down what you did, and delete it all.

**What to look for in a VPS:** 2 CPUs, 4 GB of memory, a location near your users, and hourly or monthly billing with no contract. Compare two or three providers' current prices before you pick. You'll also need a domain name.

**Before the app goes on it:** SSH keys only (passwords off), a separate deploy user that isn't root, a firewall that allows only ports 22, 80 and 443, and automatic security updates.

## Done when
- [ ] A public HTTPS link
- [ ] CI is green on `main`, and a red check blocks merging
- [ ] A backup has been restored once, for real
- [ ] The security checklist at the end of Phase 1 in `BACKEND_TASKS.md` is ticked
- [ ] Screens without a real backend are hidden on the public site
