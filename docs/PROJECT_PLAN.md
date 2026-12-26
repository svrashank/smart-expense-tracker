# Centsible: project plan

_Updated 25 Dec 2026._

## What this project is for

1. **A better job.** Move from Frappe/ERPNext work to a backend engineering role at a stable company that pays well. To get there you need to be able to build, secure, test, deploy and explain a backend without help.
2. **A finished app.** Centsible live on the internet with real data in it: track money, import bank statements, set budgets and goals, and get plain-language advice.

When the two compete for time, the job wins. That's why some features are marked "after v1" below.

## Which doc to open

| You want to… | Open |
|---|---|
| Know what to do next | `LEARNING_PLAN.md` |
| Do the current lesson | `lessons/` |
| Plan practice, interviews and applications | `CAREER_PLAN.md` |
| Write down what you built, for interviews | `INTERVIEW_STORIES.md` |
| See what's changing in the frontend, or add your pointers | `FRONTEND_PLAN.md` |
| Look up an endpoint's exact rules | `BACKEND_TASKS.md` |
| Deploy | `DEPLOYMENT.md` |

`ARCHITECTURE.md`, `DESIGN.md`, `FEATURES.md`, `SCREENS.md` and `REVIEW_GUIDE.md` are reference docs. Claude keeps all of these current; you never have to.

## How we work

### Every lesson has the same four parts

1. **Concept.** What it is, which problem it solves, and what goes wrong without it. Then a complete example on a different feature, explained line by line.
2. **Your task.** The files, functions and rules, spelled out, including where each rule goes and why. There's nothing to guess.
3. **Prove it.** A check you run yourself. Usually you break the code on purpose and watch the right thing happen.
4. **Explain it back.** Two or three questions, only after it works. Then three lines in `INTERVIEW_STORIES.md`.

### Hints only when you ask

Say **"hint"**. The first is a nudge, the second points at the exact function or doc page, the third is a short worked snippet. If you've been stuck for 25 minutes, ask. Being stuck longer than that teaches very little.

### What you'll never be assigned

Renames, moving code between files, tidying refactors, routine migrations, Pydantic schemas, plain CRUD, route wiring, config, formatting, and updating these docs. Claude does them and mentions it in one line.

### What you do with the code Claude writes

Spend ten minutes per feature reading it, then answer one "what breaks if…" question. Interviewers can ask about anything in your repo, so nothing should be in there that you can't explain.

### The help fades as you get better

| Stage | What a lesson gives you | What you do |
|---|---|---|
| A (now) | Concept, full example, exact task | Write the code |
| B | Concept, full example, and what must be true at the end | Choose the functions and files, then write the code |
| C | Concept and the goal | Write a half-page plan first, then build. Claude reviews both |
| D | One line | Everything. Claude reviews only the result |

You move up a stage when a checkpoint goes well, not because of a date.

### Checkpoints

Each milestone ends with one feature you build **alone, without hints or AI**. It shows honestly what has stuck. If it goes badly, we go over that concept again before moving on.

## Who does what

| Area | Vrashank | Claude |
|---|---|---|
| Backend | The 23 lessons and 4 checkpoints in `LEARNING_PLAN.md` | Everything else, built around your lessons so you're never waiting |
| Frontend | Pointers on look and feel | All of it (`FRONTEND_PLAN.md`) |
| Deployment | The server, CI and backups (lessons 10–13) | Frontend image, config, explaining the options |
| Tests | The ones that prove your lesson works | The rest |
| Docs and planning | `INTERVIEW_STORIES.md` | Every other doc |

## Roadmap

| | Milestone | Dates | What works at the end |
|---|---|---|---|
| 1 | **Money core** | 28 Dec – 31 Jan | You can log real money: categories, accounts, transactions, budgets. Proven safe between users and fast with a million rows |
| 2 | **Ship it** | 1 Feb – 7 Mar | Centsible is live on its own domain with HTTPS, CI and tested backups. This link goes on your resume |
| 3 | **Statement import** | 8 Mar – 4 Apr | Upload a bank statement and a background worker turns it into transactions, with no duplicates |
| 4 | **Fast and observable** | 5 Apr – 2 May | Live dashboard and goals, caching, logs and metrics, and a load test with real numbers. **Start applying for jobs** |
| 5 | **Smart, and solo** | 3 May – 30 May | An assistant that answers questions about your money, then a whole service built alone in one weekend |

**The dates assume about 14 hours a week:** two 3-hour project sessions, five 1-hour DSA sessions, and one longer block for solo practice or system design. That's a step up from November and December, when there were commits on 8 separate days in 6 weeks. If you have fewer hours, the dates move and the order stays the same. We check them at the end of every milestone.

**The minimum week,** for when work gets busy: one project session and three DSA sessions, about 6 hours. A small week is much better than a skipped one.

## What changed on 25 Dec, and why

| Before | Now | Why |
|---|---|---|
| 39 open backend tasks, all yours | 23 lessons and 4 checkpoints. Claude builds the rest | Most of the tasks repeated a pattern you already knew |
| Tasks opened with acceptance criteria and hint questions | Concept, then example, then exact task. Hints on request | You can't guess your way to a concept nobody has taught you |
| Deployment came last | Milestone 2 | A live link helps your job search early, and every later lesson runs on a real server |
| No background jobs, load testing or monitoring | Lessons 16, 21 and 22 | Backend interviews ask about them, and Frappe hid them from you |
| Design questions handed to you as homework | Claude picks a sensible default and explains it. You can overrule it | Decisions are easier to learn from once you've seen a good one made |
| No plan for interviews | `CAREER_PLAN.md`, running alongside from week 1 | Interviews also test DSA and design, which the app alone won't teach |

## Scope

**v1, live by the end of milestone 4:** accounts, categories, transactions, budgets, goals, dashboard, CSV and bank-statement import, and Insights with the health check, insight cards and recurring payments.

**After v1.** Claude can build these whenever there's room, and you review them: manual investments, CAS import, returns (XIRR) and target mix, daily fund prices, next best move, month-end forecast, what-if, budget suggestions, unusual-charge alerts, year in review. Their screens already exist on sample data. The public site hides each one until its backend works.

**Ideas, not planned:** split transactions, tags, data export, refund matching, a tax view, multiple currencies, email notifications, password reset by email. Ranked in `FEATURES.md`.

## Status

| | |
|---|---|
| ✅ Done | Project foundations, signup and login, login rate limiting with Redis, deactivate account, all frontend screens on sample data |
| 🟡 Now | **Lesson 1.** Its groundwork (category tables, schemas, queries) is committed |
| ⏭ Next | Lessons 2 and 3. Claude finishes the categories API around them, then builds accounts and transactions |
| ⚠️ Not merged | Everything since November is on branches (below). `main` is behind |
| ✅ Pushed 26 Dec | The frontend redesign, on `calm-consistent-ui`. Where it stands: `FRONTEND_PLAN.md` |

Old phase numbers still appear in `BACKEND_TASKS.md`. Phases 0 and 1 are the foundations and auth. Phase 2 is milestone 1, 2b is milestone 3, 3 and 4 are milestone 4 and after, 5 is milestone 2, and 6 is milestone 5.

## Decisions

**Open.** Claude goes with the default unless you say otherwise. Only D-6 really needs you, because it costs money.

| | Question | Default | Needed by |
|---|---|---|---|
| D-6 | Where does it run? | A small fixed-price server (VPS) for the live app, plus AWS S3 for backups. Reasons and one AWS trap are in `DEPLOYMENT.md` | Lesson 12 |
| D-5 | How do sessions end early? | Keep one cookie and add a `token_version` that can cancel old ones | Lesson 8 |
| D-8 | Is a transaction's type stored, or read from its category? | Read from the category, so the two can never disagree | Transactions API |
| D-15 | What runs scheduled jobs? | The background worker from lesson 16 | After v1 |
| D-16 | Where does an uploaded statement wait for the worker? | In Redis with a 15-minute expiry and saving to disk turned off, so it still never touches a disk (D-12) | Lesson 16 |
| D-17 | Which model powers the assistant? | Decide then. A local model needs more memory than a small server has | Lesson 23 |

**Settled**

| | Decision | Date |
|---|---|---|
| D-1 | Categories belong to one user. A default list is copied in at signup | 21 Nov |
| D-2 | Money is `Numeric(12,2)`, rupees only | 21 Nov |
| D-3 | Every transaction and statement belongs to an account (cash, bank, wallet, card) | 29 Nov |
| D-4 | Investments are part of the app. On 25 Dec they moved to after v1 | 29 Nov |
| D-7 | Services raise domain errors, and `api/errors.py` turns them into HTTP responses | 21 Nov |
| D-9 | Transfers are spotted and skipped at import. No transfer type in v1 | 29 Nov |
| D-10 | Files are parsed on the backend | 29 Nov |
| D-11 | Categorising uses rules, then history, then keywords | 29 Nov |
| D-12 | Uploaded files are never kept | 29 Nov |
| D-13 | Holdings store asset class, platform, ISIN, plan and source | 29 Nov |
| D-14 | Fund prices come from AMFI's daily file | 29 Nov |

Reasons for D-9 to D-14 are in `FEATURES.md` under "Decisions".

## Branches

On GitHub at `svrashank/smart-expense-tracker`. Branches are named for what they do, and task IDs never appear in branch names, commits or PRs.

| Branch | Built on | Holds |
|---|---|---|
| `main` | | Foundations only |
| `login-rate-limit` | `main` | Login rate limiting |
| `deactivate-account` | `login-rate-limit` | Deactivate and reactivate. Also the category groundwork. **Your working copy is here** |
| `import-and-insights` | `main` | Import, Insights and Investments screens |
| `smart-advice` | `import-and-insights` | Advice screens |
| `dark-mode-and-tests` | `smart-advice` | Dark mode, frontend tests |
| `calm-consistent-ui` | `dark-mode-and-tests` | The frontend redesign: one motion system, one typeface, remembered data (`FRONTEND_PLAN.md`). **The newest frontend.** Checked out in the folder `centsible-frontend` next to this repo |

⚠️ **The two halves live on different branches.** If you run the app from your working copy, you see the old November frontend with no import, insights, dark mode or motion. On 25 Dec all of these branches except `calm-consistent-ui` were merged in a throwaway copy with no conflicts, and the frontend built cleanly.

**Merge order:** `login-rate-limit`, `deactivate-account`, `import-and-insights`, `smart-advice`, `dark-mode-and-tests`, `calm-consistent-ui`. After that there's one line of work: short branches off `main`, merged within a few days.
