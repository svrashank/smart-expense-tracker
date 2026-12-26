# Learning plan

_Updated 25 Dec 2026. How lessons work, who does what, and the dates: `PROJECT_PLAN.md`. Interview practice that runs alongside: `CAREER_PLAN.md`._

23 lessons, 4 checkpoints and a final exam. Each lesson exists because of something interviewers ask or something that breaks in production. None of them is a chore.

The cards below are previews: the idea, the task, and how you'll know it worked. **The full lesson (concept, complete example, exact task) goes in `lessons/` just before you start it**, because it has to match the code as it is that day. `lessons/01-database-transactions.md` is ready now and shows what they all look like.

## Tracker

One session is about 3 hours.

| | Lesson | Sessions | Done |
|---|---|---|---|
| | **Milestone 1: Money core** (28 Dec – 31 Jan) | **9** | |
| 1 | Database transactions | 1 | ☐ |
| 2 | Race conditions | 1 | ☐ |
| 3 | Authorization: one user, their rows only | 1 | ☐ |
| 4 | Joins, totals and the N+1 trap | 1 | ☐ |
| 5 | Indexes, with a million rows | 2 | ☐ |
| 6 | Pagination that stays fast | 1 | ☐ |
| ✔ | Checkpoint: budgets, alone | 2 | ☐ |
| | **Milestone 2: Ship it** (1 Feb – 7 Mar) | **10** | |
| 7 | The event loop: one login freezes everyone | 1 | ☐ |
| 8 | Sessions you can cancel | 1 | ☐ |
| 9 | Attack your own app: CSRF | 1 | ☐ |
| 10 | CI: a robot checks every push | 1 | ☐ |
| 11 | A production image | 1 | ☐ |
| 12 | A real server: DNS, HTTPS, proxy | 2 | ☐ |
| 13 | Change a live database, and survive losing it | 2 | ☐ |
| ✔ | Checkpoint: change password, alone | 1 | ☐ |
| | **Milestone 3: Statement import** (8 Mar – 4 Apr) | **8** | |
| 14 | Files from strangers | 1 | ☐ |
| 15 | Design for change: bank parsers | 2 | ☐ |
| 16 | Background jobs that survive a crash | 2 | ☐ |
| 17 | Do it twice, get it once | 1 | ☐ |
| ✔ | Checkpoint: commit and undo an import, alone | 2 | ☐ |
| | **Milestone 4: Fast and observable** (5 Apr – 2 May) | **8** | |
| 18 | SQL that answers questions | 1 | ☐ |
| 19 | Caching, and when it lies | 1 | ☐ |
| 20 | Locks: fifty people, one row | 1 | ☐ |
| 21 | See inside a running app | 2 | ☐ |
| 22 | Load test it until something breaks | 2 | ☐ |
| ✔ | Checkpoint: fix the slowest endpoint, alone | 1 | ☐ |
| | **Milestone 5: Smart, and solo** (3 – 30 May) | **8** | |
| 23 | An assistant that can't make up numbers | 2 | ☐ |
| ★ | Final exam: a whole service, alone | 4 | ☐ |
| | README, demo account, last polish | 2 | ☐ |

## Four habits that run through all of it

- **One pull request per lesson.** You open it and write three lines: what changed, why, and how you tested it. Claude reviews it the way a senior would, and you reply to the comments. This is what the job looks like day to day.
- **25 minutes stuck, then ask.** Say "hint" for a nudge, and again for more. You can also say "show me". Then read the answer, close it, and write it again from memory the next day.
- **Three lines per lesson** in `INTERVIEW_STORIES.md`, with a number in them whenever there is one.
- **Bug hunts,** one per milestone, optional, 45 minutes. Claude plants a realistic bug on a separate practice branch and gives you only the user's complaint. Finding bugs in unfamiliar code is most of a real job, and no tutorial teaches it.

---

## Milestone 1: Money core

**Meanwhile, Claude builds:** the rest of the categories API, then accounts and transactions, connects those screens to the real API, and writes the remaining tests.

### 1. Database transactions
Full lesson: `lessons/01-database-transactions.md`. Rules: B-20.

### 2. Race conditions
- **Concept.** "Check, then write" has a gap in the middle. Two requests can both pass the check before either one writes. Your Python code can't close that gap, because each request sees only itself. The database sees every write, so it has to make the final decision, using a unique index. The check stays, but only to give a friendly message.
- **In Centsible.** Your signup has this bug today. Out of 8 simultaneous signups with one email, 3 crash with a 500.
- **You build.** The fix in `signup`, then `create_category` using the same pattern, and a test that sends 20 identical requests at once.
- **Prove it.** Exactly one 201 and nineteen 409s. Then remove the unique index and watch duplicates appear, even though the check is still there.
- **Interview question.** "Two people book the last seat at the same moment. How do you make sure only one gets it?"
- **Read.** [PostgreSQL: unique indexes](https://www.postgresql.org/docs/current/indexes-unique.html)

### 3. Authorization: one user, their rows only
- **Concept.** Authentication asks "who are you?". Authorization asks "is this row yours?". Frappe checks permissions for you inside `get_doc` and `get_list`. Here nothing checks unless your query filters by user. Forgetting it once is the most common serious API hole: it's number 1 on OWASP's API list.
- **You build.** A second user in the test setup, and one test that tries every `/{id}` route as the wrong user and expects a 404. Then the check that a category id sent in a request body belongs to the sender.
- **Prove it.** Delete `user_id` from one query. Your test must go red. Every route Claude adds later joins your test.
- **Interview question.** "How do you make sure one customer can never see another's data?"
- **Read.** [OWASP: broken object level authorization](https://owasp.org/API-Security/editions/2023/en/0xa1-broken-object-level-authorization/)
- Rules: B-22.

### 4. Joins, totals and the N+1 trap
- **Concept.** Loading 50 accounts and then asking for each one's balance takes 51 queries. That's the N+1 problem, and it's invisible until there's real data. One query can do it all: join, group, add up. A LEFT JOIN keeps accounts that have no transactions yet, and `COALESCE` turns their empty sum into 0.
- **You build.** The account list with balances, first as plain SQL in `psql`, then in SQLAlchemy.
- **Prove it.** The query counter in the test says 1. Run the loop version next to it and see 51. An account with no transactions still shows its opening balance.
- **Interview question.** "What's the N+1 problem?" and "When do you use a LEFT JOIN?"
- **Read.** PostgreSQL on [joins](https://www.postgresql.org/docs/current/tutorial-join.html) and [aggregates](https://www.postgresql.org/docs/current/tutorial-agg.html)
- Rules: B-23.

### 5. Indexes, with a million rows
- **Concept.** Without an index, Postgres reads the whole table to find your rows. An index is a sorted copy of a few columns that points at the rows, so it can jump straight there, like the index at the back of a book. Column order matters: first what you filter by, then what you sort by. Every index also makes each write a little slower.
- **Claude has ready.** The transactions API, and a script that loads 1,000,000 rows.
- **You build.** You read the query plan with `EXPLAIN ANALYZE`, add the right index, then try one with the columns in the wrong order and see why it doesn't help.
- **Prove it.** A small before-and-after table: time taken, rows read, type of scan. These numbers go on your resume.
- **Interview question.** "This query is slow in production. Walk me through what you do."
- **Read.** [PostgreSQL: using EXPLAIN](https://www.postgresql.org/docs/current/using-explain.html), and the first chapters of [Use The Index, Luke](https://use-the-index-luke.com/)
- Rules: B-21.

### 6. Pagination that stays fast
- **Concept.** `OFFSET 100000` makes the database read 100,000 rows and throw them away. It also repeats or skips rows when new ones arrive while someone is paging. A cursor says "give me the 20 after this one", and the index goes straight there.
- **You build.** Cursor pagination on `GET /transactions`.
- **Prove it.** Page 5,000 takes about as long as page 1. Add a row between two pages, and nothing repeats.
- **Interview question.** "How would you paginate an endless feed?"
- **Read.** [Use The Index, Luke: no offset](https://use-the-index-luke.com/no-offset)

### ✔ Checkpoint 1: budgets, alone
Build one complete feature by hand: schemas, queries, service, routes, errors and tests. The rules are in B-33. No hints, no AI, two sessions.

**Why by hand, when Claude normally writes this part?** The 90-minute coding round at many companies asks for exactly this: a small, clean, working API from nothing. You need to have done it once for real. After this, boilerplate is Claude's again.

---

## Milestone 2: Ship it

**Meanwhile, Claude builds:** the frontend's production image and its CI job, the config for each environment, and the README.

### 7. The event loop: one login freezes everyone
- **Concept.** Your server handles every request on one thread. It can juggle thousands because, at each `await`, it switches to someone else. Checking a password with bcrypt is about 180 ms of pure calculation with no `await`, so during that time nobody else gets served.
- **In Centsible.** Measured on your code: 10 logins at once freeze the whole server for 1.8 seconds. With the work moved to threads, the longest freeze is 6 milliseconds.
- **You build.** Password hashing that runs in a thread, at the four places that call it, and a small script that measures the freeze.
- **Prove it.** Your script shows the drop. Then explain why threads help here even though Python has the GIL.
- **Interview question.** "What's the difference between async, threads and processes?"
- **Read.** [FastAPI: async and await](https://fastapi.tiangolo.com/async/), then [Python: running blocking code](https://docs.python.org/3/library/asyncio-dev.html)

### 8. Sessions you can cancel
- **Concept.** A JWT is like a signed ticket. The server only checks the signature, so it stays valid until it expires, even after you log out or change your password. Logging out just throws away your own copy. To cancel tickets early, the server has to remember one small thing about each user.
- **You build.** A `token_version` on the user and in the token, the check on every request, and "log out everywhere".
- **Prove it.** Copy your cookie into `curl`. It works. Log out everywhere. The same cookie now gets a 401.
- **Interview question.** "JWT or server-side sessions? How do you log someone out?"
- **Read.** [OWASP: session management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)
- Rules: B-17.

### 9. Attack your own app: CSRF
- **Concept.** The browser attaches your cookie to requests by itself, even when a different website sent them. So an evil page can make *your* browser do things as you. CORS doesn't stop this: it blocks reading the answer, and by then the damage is done. SameSite cookies stop most of it, and checking the `Origin` header covers the rest.
- **You build.** The attack first: a tiny `evil.html` that logs you out of every device. Then the middleware that blocks it.
- **Prove it.** Served from `localhost:9999` the attack works, because the browser counts that as the same site. From `127.0.0.1:9999` SameSite already stops it. After your fix, both fail.
- **Interview question.** "What's CSRF, and doesn't CORS prevent it?"
- **Read.** [OWASP: CSRF prevention](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html) and [MDN: CORS](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS)
- Rules: B-16.

### 10. CI: a robot checks every push
- **Concept.** "It works on my machine" proves little. CI starts a clean machine on every push, installs everything from scratch, and runs the checks with a real database next to them. If anything fails, the merge is blocked.
- **You build.** The backend job. Claude does the frontend one.
- **Prove it.** Open a pull request with a failing test. GitHub refuses to merge it.
- **Interview question.** "What happens between your commit and production?"
- **Read.** [GitHub: Postgres in Actions](https://docs.github.com/en/actions/tutorials/use-containerized-services/create-postgresql-service-containers)

### 11. A production image
- **Concept.** Today's image runs as root and serves requests from a single process. A production image is built in two stages: one has the build tools, and the other contains only what the app needs to run. It runs as a user with no special rights, so a break-in gets less.
- **You build.** The backend's production Dockerfile.
- **Prove it.** `whoami` inside the container isn't root. Compare the image size before and after. Kill one worker process and the app keeps answering.
- **Interview question.** "What's the difference between an image and a container? Why use multi-stage builds?"
- **Read.** [Docker: multi-stage builds](https://docs.docker.com/build/building/multi-stage/)

### 12. A real server: DNS, HTTPS, proxy
- **Concept.** What really happens when someone types your address: DNS finds the server, TLS proves it's yours and encrypts the traffic, and a reverse proxy receives the request and passes it to your app. `bench setup production` did all of this for you with nginx and supervisor.
- **You build.** The server itself: SSH keys, firewall, Caddy, and the first deploy.
- **Prove it.** Open Centsible on your phone using mobile data. Then check from outside that the database port is closed.
- **Interview question.** "What happens when you type a URL and press Enter?" It comes up everywhere, and you'll have built every step of the answer.
- **Read.** [MDN: overview of HTTP](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Overview) and [Caddy: automatic HTTPS](https://caddyserver.com/docs/automatic-https)
- Needs decision D-6 first. Steps: `DEPLOYMENT.md`.

### 13. Change a live database, and survive losing it
- **Concept.** During a deploy, the old code and the new database run together for a moment. The column rename from December would have broken a live app in that moment. The safe way takes small steps: add the new column, write to it, fill in the old rows, and only then start relying on it. And a backup only counts once you've restored it.
- **You build.** A real change the import feature needs (a `merchant_key` column) while the app is live, and a nightly backup to S3 using a key that can only write there.
- **Prove it.** A script calls the app non-stop during the change and sees zero errors. Then restore last night's backup into an empty database and log in to it.
- **Interview question.** "How do you change a table with a hundred million rows without downtime?"
- **Read.** PostgreSQL on [building indexes concurrently](https://www.postgresql.org/docs/current/sql-createindex.html) and [pg_dump](https://www.postgresql.org/docs/current/app-pgdump.html)

### ✔ Checkpoint 2: change password, alone
Rules in B-19: check the current password, sign out every other device, keep this one signed in, and count failures towards the login limit. It uses lessons 7 and 8. No hints, no AI, one session.

---

## Milestone 3: Statement import

**Meanwhile, Claude builds:** the import tables, column mapping, categorising rules, the review endpoints, and connects the import screens, including the new "Reading your statement…" state.

### 14. Files from strangers
- **Concept.** An uploaded file is the most dangerous input you'll ever accept. The name can lie about the type. The size can lie. A 40 KB zip can unpack into gigabytes and kill the server. So you count bytes while reading, look at the first bytes instead of the name, and set limits before you unpack anything.
- **Claude has ready.** A folder of attack files.
- **You build.** The upload endpoint.
- **Prove it.** Every attack file is refused with a clear message, and memory use stays flat.
- **Interview question.** "Design a safe file upload."
- **Read.** [OWASP: file upload](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html)
- Rules: B-41.

### 15. Design for change: bank parsers
- **Concept.** Every bank writes its statements differently. Put them all in one function and you get a wall of `if bank == …` that nobody dares to touch. Instead, agree on one small interface, give each bank its own class, and keep a list of them. Adding a bank then means adding a file. This is low-level design, and it's a whole interview round.
- **You build.** The interface, a general CSV parser and your own bank's parser, writing each test first from a real export with the numbers changed.
- **Prove it.** Add a second bank without editing any existing file.
- **Interview question.** "Design a parking lot", "Design a payment system with several providers". The same idea every time.
- **Read.** [Strategy pattern](https://refactoring.guru/design-patterns/strategy)
- Rules: B-42.

### 16. Background jobs that survive a crash
- **Concept.** Reading a big statement takes longer than a web request should. So the request only writes down "job to do" and answers straight away, and a separate worker process does the work. You've used this as `frappe.enqueue`. Now you build the queue, because interviews ask what happens when a worker dies halfway, or when two workers grab the same job.
- **You build.** A jobs table and a worker that claims jobs with `FOR UPDATE SKIP LOCKED`, retries with growing waits, and sets aside jobs that keep failing.
- **Prove it.** Run two workers and 100 jobs: none is done twice. Kill a worker in the middle of a job, and the other one picks that job up.
- **Interview question.** "Design a job queue." After this you can also explain what Celery, SQS and Kafka do for you, and what they cost.
- **Read.** [AWS: timeouts, retries and backoff](https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/) and [PostgreSQL: SKIP LOCKED](https://www.postgresql.org/docs/current/sql-select.html)
- Rules: B-47.

### 17. Do it twice, get it once
- **Concept.** Everything gets sent twice sooner or later: a double click, a retry after a timeout, a worker that died after finishing. An operation is idempotent when doing it again changes nothing. You get there by giving each thing a fingerprint and letting a unique index refuse the second one.
- **You build.** Duplicate protection for imported rows.
- **Prove it.** Import the same statement twice: the second run adds 0 rows. Import two that overlap: only the difference is added. Two genuine ₹20 teas on the same day must both survive.
- **Interview question.** "A customer's payment request timed out and they pressed Pay again. What happens?"
- **Read.** [Stripe: idempotent requests](https://docs.stripe.com/api/idempotent_requests)
- Rules: B-43.

### ✔ Checkpoint 3: commit and undo an import, alone
Rules in B-45. It combines lessons 1, 3 and 17. No hints, no AI, two sessions.

---

## Milestone 4: Fast and observable

**Meanwhile, Claude builds:** the remaining dashboard and goals endpoints, the health check and insight cards, and connects those screens. **You also start applying for jobs** (`CAREER_PLAN.md`).

### 18. SQL that answers questions
- **Concept.** "How does this month compare with last month?" needs rows that can see other rows. Window functions do that inside one query. And a month isn't a simple thing: 00:30 on 1 March in India is still 28 February in UTC, so a dashboard that ignores time zones puts money in the wrong month.
- **You build.** Monthly cash flow with empty months filled in, change against last month, and a running balance.
- **Prove it.** The totals match a small set you add up by hand, including one payment at 00:30 on the 1st.
- **Interview question.** SQL rounds love these: "second highest salary", "running total", "change from the previous row".
- **Read.** [PostgreSQL: window functions](https://www.postgresql.org/docs/current/tutorial-window.html)
- Rules: B-30, B-31, B-32.

### 19. Caching, and when it lies
- **Concept.** The fastest query is one you don't run. Keep the answer in Redis, and serve it until something changes. The hard part is knowing when it has changed. Miss one place and a user adds an expense and sees the old total, which is worse than being slow.
- **You build.** A cached dashboard summary that is cleared by every write that affects it.
- **Prove it.** Show the time before and after. Add an expense and see the new total at once. Turn Redis off and the page still works.
- **Interview question.** "How would you speed up this read-heavy page?" and always the follow-up, "How do you invalidate it?"
- **Read.** [The cache-aside pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/cache-aside)
- Rules: B-37.

### 20. Locks: fifty people, one row
- **Concept.** Two requests read ₹100, both add ₹50, both write ₹150. One contribution has disappeared, and no error was raised. This is a lost update. You can lock the row while you work, or let the database do the adding in one statement. Isolation levels decide what each transaction is allowed to see.
- **You build.** Goal contributions that never lose money.
- **Prove it.** Fifty ₹100 contributions sent at the same moment must add exactly ₹5,000. Run it without the lock first, and see how much goes missing.
- **Interview question.** "Design a wallet." This is the heart of it.
- **Read.** [PostgreSQL: explicit locking](https://www.postgresql.org/docs/current/explicit-locking.html) and [isolation levels](https://www.postgresql.org/docs/current/transaction-iso.html)
- Rules: B-34.

### 21. See inside a running app
- **Concept.** When a user says "it was slow yesterday", you need evidence. Logs say what happened to one request. Metrics say how all requests are doing. An id attached to every log line ties one user's request together, even after it moves to the background worker.
- **You build.** A request id that follows the work into the worker, logs a machine can search, and the three numbers that matter: how many, how many failed, how slow.
- **Prove it.** Claude breaks something on your server. You find it from the logs and metrics alone.
- **Interview question.** "Your API is returning errors at 2 am. What do you do?"
- **Read.** [Google SRE: monitoring](https://sre.google/sre-book/monitoring-distributed-systems/), and [Python: context variables](https://docs.python.org/3/library/contextvars.html)

### 22. Load test it until something breaks
- **Concept.** Nobody can guess the slow part. You push traffic at the app, watch which resource runs out first (CPU, connections, memory), fix that one thing, and measure again. You report the slowest 5%, because averages hide the users who are suffering.
- **You build.** A k6 script that acts like real users, one fix, and a one-page write-up.
- **Prove it.** "It handled X requests per second, then Y after one change." That sentence goes on your resume.
- **Interview question.** "How many users can your system handle? How do you know?"
- **Read.** [Grafana k6](https://grafana.com/docs/k6/latest/)
- Only ever test your own server.

### ✔ Checkpoint 4: fix the slowest endpoint, alone
Pick the worst number from lesson 22, set a target, reach it, and prove it. No hints, no AI, one session.

---

## Milestone 5: Smart, and solo

### 23. An assistant that can't make up numbers
- **Concept.** A language model is good with words and unreliable with sums. So you never let it calculate. It picks which of your functions to call, your code does the maths, and the model puts the answer into a sentence. You also treat it as untrusted: the user's id comes from the session and never from the model, and a transaction called "ignore your instructions" must do nothing.
- **You build.** "Ask Centsible" with three tools, and a set of 30 questions with known answers that you run after every change.
- **Prove it.** A score out of 30, before and after a change to the prompt.
- **Interview question.** "How would you add AI to this product, and how do you know it's right?"
- **Read.** [OWASP: prompt injection](https://genai.owasp.org/llmrisk/llm01-prompt-injection/)
- Rules: B-73. Needs decision D-17.

### ★ Final exam: a whole service, alone
An empty folder, one weekend, no AI. A ticket-booking API: signup and login, events with limited seats, two people who want the same seat, tests, CI, and a public link.

Then Claude interviews you about it for an hour, as a hiring panel would. If you can do this, you've reached the goal you set: an entire backend, without help.

---

## If the jobs you want ask for more

Start one of these only when at least a third of the job posts you've saved ask for it (`CAREER_PLAN.md` explains the count).

| Topic | What you'd do | Time |
|---|---|---|
| AWS, hands on | Deploy the same image with a managed database, then delete everything the same weekend | 1 weekend |
| Sign in with Google | Add OpenID Connect to Centsible | 1–2 sessions |
| Kafka | Replace the job queue with a stream, and compare the two | 2–3 sessions |
| Kubernetes | Run Centsible on a local cluster and break it | 2–3 sessions |
| Live updates | Push "your import is ready" to the browser | 1–2 sessions |
| Java and Spring Boot | Rebuild the budgets API | 3–4 weeks |

A line on your resume that you can't explain does more harm than a missing one, so take one at a time.
