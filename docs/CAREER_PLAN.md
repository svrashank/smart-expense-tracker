# Career plan

_Written 25 Dec 2026. Runs alongside `LEARNING_PLAN.md` from week 1. How sure we are of each claim is at the bottom._

## The target

**Role:** backend engineer, 2–5 years of experience. Job posts call it Backend Engineer, Software Engineer II or SDE-2.

**Your edge is money.** Three years of ERPNext means you've worked with ledgers, invoices, tax and reconciliation. Most backend candidates haven't. Companies that move money need people who understand it, so they go first on your list.

| Kind of company | Why it fits "stable, pays well, good perks" | Watch out for |
|---|---|---|
| **Tech centres of global banks, card networks and retailers** | A large parent company, formal benefits, predictable hours. Money experience counts | Many teams use Java. Hiring is slow |
| **Large product companies** | The best pay and the strongest engineers | The hardest coding rounds. Big companies have layoffs too |
| **Established fintech and SaaS companies** | Closest match to your background, and often Python-friendly | Ask whether they're profitable |
| **Early start-ups** | Quick to hire, and you learn a lot | Not stable. Good for interview practice, or if you change your mind |

**This week, about an hour:** save 20 job posts you'd actually accept, and paste them to Claude. Claude counts which skills they ask for, and that count decides which extras you learn. It also settles the Java question with evidence.

## What the interviews test

| Round | What happens | Where you practise |
|---|---|---|
| **Coding (DSA)** | One or two algorithm problems in 45–60 minutes. Usually comes first and removes the most people | 5 hours a week, below |
| **Machine coding** | About 90 minutes to write a small working program: clean, split into parts, easy to extend | Solo builds, checkpoint 1, lesson 15 |
| **System design** | "Design a payment system". You ask questions, draw, and discuss trade-offs | From milestone 3, below |
| **Backend depth** | Databases, caching, concurrency and security, usually starting from your own project | The lessons. This is where Centsible pays off |
| **Hiring manager** | Hard problems, disagreements, why you're moving | `INTERVIEW_STORIES.md` |

Expect four to six rounds. **AI is still not allowed in most of them.** Some companies now run a round where it is, and they mark you down if the AI does the thinking. That's why checkpoints, DSA and solo builds are all done without it.

## A normal week (about 14 hours)

| Block | Time | What |
|---|---|---|
| 2 project sessions | 2 × 3 h | The next lesson |
| 5 DSA sessions | 5 × 1 h | Weekday mornings if you can. It suffers most when you're tired |
| 1 long block | 2.5 h | Even weeks: a solo build. Odd weeks: fundamentals, then system design from March |

**Minimum week:** one project session and three DSA sessions. Protect the DSA habit first, because it's the slowest thing to rebuild.

## DSA: patterns, not puzzles

Most questions are variations on about 15 patterns. Use the [NeetCode](https://neetcode.io/practice) list, because it's grouped by pattern. In each group, do the problems that are also in the Blind 75 first, then the rest if there's time. Aim for 4 or 5 new problems a week. Use Python.

**The rules**
1. Try for 25 minutes. If you're stuck, read the solution. That's allowed.
2. Then close it and write it yourself.
3. Do it again the next day, and once more a week later. If the third time is easy, it's yours.
4. Say out loud what you're doing and what it costs (time and memory). Interviewers mark this.
5. No AI, no autocomplete.

| Weeks | Dates | Pattern |
|---|---|---|
| 1–2 | 28 Dec – 10 Jan | Counting the cost (Big-O), arrays, dictionaries and sets |
| 3–4 | 11 – 24 Jan | Two pointers, sliding window |
| 5 | 25 – 31 Jan | Stack |
| 6–7 | 1 – 14 Feb | Binary search |
| 8–9 | 15 – 28 Feb | Linked list |
| 10–12 | 1 – 21 Mar | Recursion and trees |
| 13 | 22 – 28 Mar | Heap: the top 10 of anything |
| 14–15 | 29 Mar – 11 Apr | Backtracking |
| 16–17 | 12 – 25 Apr | Graphs |
| 18–20 | 26 Apr – 16 May | Dynamic programming, greedy, intervals |
| 21–22 | 17 – 30 May | Redo everything you failed. Two timed mock interviews a week |

By the time you start applying in April you'll have done about 70 problems, covering the most common patterns.

## Solo builds: 90 minutes, no AI

These are practice for the machine-coding round, and the quickest way to notice what you can't do alone yet. Plain Python, no database, a few tests. Set a timer. Claude reviews it afterwards as an interviewer would.

| Week | Build | What it trains |
|---|---|---|
| 2 | A key-value store where keys expire | Dictionaries, time, clean functions |
| 4 | Splitwise: shared expenses, who owes whom | Modelling money |
| 6 | A rate limiter, three ways | You've built one for real. Compare them |
| 8 | A parking lot | The classic. Classes and responsibilities |
| 10 | A URL shortener API | FastAPI from an empty file |
| 12 | A job scheduler | Heap, time |
| 14 | A notification service with email, SMS and retries | Strategy pattern |
| 16 | Ticket booking: two people, one seat | Concurrency |
| 18 | A wallet with a ledger | Your strongest story |
| 20, 22 | Repeat your two weakest | |

**How it's marked:** does it run, are the names clear, is each part small, can you add a feature without rewriting, does it handle bad input, are there three useful tests.

## Fundamentals: closing the degree gap

You don't need a whole degree. You need the parts that get asked, and most of them come up in a lesson. Use the odd-week block to read around that lesson.

| Topic | Comes up in | You should be able to answer |
|---|---|---|
| Databases | Lessons 1, 2, 5, 18, 20 | What's ACID? How does a B-tree index work? What do isolation levels change? |
| Operating systems | Lessons 7, 11, 16 | Process or thread? What's a deadlock? What does async really do? |
| Networks | Lessons 9, 12 | What happens when I open a URL? TCP or UDP? What does TLS protect? |
| Security | Lessons 3, 8, 9, 14 | How are passwords stored? What are CSRF, XSS and SQL injection? |
| Distributed systems | Lessons 16, 17, 19 | What if a message arrives twice? What if the cache is wrong? |
| Python itself | All of them | The GIL, generators, decorators, context managers, mutable default arguments |

One book, a chapter every odd week from March: [Designing Data-Intensive Applications](https://dataintensive.net/). It's the standard text, and by then you'll have met half of it in practice.

## System design, from milestone 3

One problem every odd week, 45 minutes on paper, then compare with a good answer. Use the same six steps every time: ask what it must do, estimate the size, list the API, draw the data, draw the boxes, then find what breaks first.

1. Rate limiter. You've built it.
2. Statement import, as file → queue → worker. You're building it that month.
3. URL shortener
4. Notification service
5. Payments and ledger. Your specialty: know this one deeply.
6. News feed
7. Chat

You'll be able to answer the first two and the fifth from experience, which sounds very different from having read about them.

## Turn Frappe into words they know

Recruiters outside the ERPNext world don't know these names, so your experience is invisible to them until you translate it.

| You'd say | They'd say |
|---|---|
| DocType | Data model with migrations |
| `hooks.py` events | Event-driven logic, domain events |
| `frappe.enqueue` | Background jobs on Redis queues |
| Scheduler events | Scheduled jobs (cron) |
| `frappe.cache` | Redis caching |
| Role permissions, user permissions | Role-based and row-level access control |
| One site, one database | Multi-tenant architecture |
| `@frappe.whitelist` | API endpoints |
| `frappe.publish_realtime` | WebSocket updates |
| `bench setup production` | Deploying with nginx, a process manager and Gunicorn |
| Print formats, reports | Reporting on SQL, document generation |
| Customising ERPNext for a client | Collecting requirements and shipping to production users |

**Dig out your best material.** Answer these in rough notes. Claude turns them into resume lines.
- What's the biggest amount of data or number of users you've worked with?
- What was slow, and how much faster did you make it?
- What broke in production, and how did you find the cause?
- Which integration (payments, bank, tax, e-commerce) did you build?
- What did a customer or teammate thank you for?
- Do you have pull requests merged into Frappe or ERPNext? Those count for a lot: strangers reviewed and accepted your code.

## Proof

| | When |
|---|---|
| Live link with a demo account that has sample data in it | End of milestone 2 |
| A README with one screenshot, a diagram, and the three hardest decisions | End of milestone 2 |
| **Write-up 1:** "One login froze my whole API for 1.8 seconds" (lesson 7) | February |
| **Write-up 2:** "The same bank statement twice, and zero duplicates" (lesson 17) | March |
| **Write-up 3:** "What a load test found" (lesson 22) | April |

One page each. A clear write-up with a real number beats five more features.

**Be straight about AI.** Something like: _"I used an AI assistant for the frontend and the repetitive backend code. I designed and wrote the authentication, rate limiting, import pipeline and concurrency handling, and I can walk you through any of it."_ It's true, and interviewers will test exactly that by asking why.

**Resume lines** follow one shape: what you did, the result as a number, how. Use only numbers you've measured yourself.
- _Cut transaction list queries from X ms to Y ms on a million rows by adding a composite index and cursor pagination._
- _Built login rate limiting with Redis that covers accounts and IP addresses and keeps working when Redis is down._

## Applying

**Start on 5 April, or earlier** if checkpoint 2 went well and you've done about 70 DSA problems. Don't wait to feel ready, because interviews are also practice.

1. **First two weeks:** five companies you wouldn't mind being rejected by. You're there to learn how it feels.
2. **After that:** 5 to 8 careful applications a week. Ask for a referral on each one, because a cold application is the weakest way in.
3. **After every interview,** write down the questions the same day. Claude helps you with the ones you missed.
4. **Keep the ones you want most until you've had three or four real interviews.**

**A referral message that works** is short and easy to act on: _"Hi, I'm a backend engineer with 3 years in financial software. I'm applying for the Backend Engineer role (link). Here's something I built: (live link). Would you be open to referring me? Happy to send a short summary you can paste."_

**Check your notice period now.** Two or three months is common in India, and companies ask about it in the first call. Knowing the answer changes when you should start.

## Is it a good, stable company?

**Before you interview**
- Is it profitable? Listed companies publish it. For private ones, look for filings and news.
- Any layoffs in the last two years? How were people treated?
- On LinkedIn, how long do engineers stay? Under 18 months is a warning.
- What do reviews complain about again and again? One bad review means little. Ten identical ones mean a lot.

**Ask them**
- "What does the team own, and what will I be doing in the first three months?"
- "How does code get to production, and how often?" (You'll know a good answer after milestone 2.)
- "What happened the last time production went down?" Listen for blame.
- "How often are people on call, and how is it compensated?"

**Compare offers on the whole package:** fixed pay (not the headline total), how much is variable and how often it was really paid, shares and what happens to them if you leave, health insurance and whether it covers your parents, leave, office days, notice period. Decide on fixed pay plus things you'd actually use.

**Walk away from:** unpaid "trial projects", pressure to sign today, refusing to put the offer in writing, or bonds that make you pay to leave.

## Scorecard

Update it on the last day of each month. 🟢 could teach it · 🟡 could do it with notes · 🔴 not yet.

| Skill | Proof | Now |
|---|---|---|
| Auth and rate limiting | Built, 11 tests | 🟡 |
| Transactions and concurrency | Lessons 1, 2, 20 | 🔴 |
| SQL and indexes | Lessons 4, 5, 18 | 🔴 |
| API security | Lessons 3, 8, 9, 14 | 🔴 |
| Deployment and CI | Live link | 🔴 |
| Queues and idempotency | Lessons 16, 17 | 🔴 |
| Caching | Lesson 19 | 🔴 |
| Monitoring and load testing | Lessons 21, 22 | 🔴 |
| DSA | Problems done: 0 | 🔴 |
| Machine coding | Solo builds: 0 of 11 | 🔴 |
| System design | Problems done: 0 of 7 | 🔴 |
| Explaining my work | Stories written: 0 | 🔴 |

## How sure we are

| Claim | Where it comes from | Confidence |
|---|---|---|
| Machine coding is about 90 minutes and marked on working, modular code | A prep site's [marking guide](https://workattech.github.io/machine-coding-feedback), plus a candidate's [2026 report](https://leetcode.com/discuss/post/8584830/slice-sde-2-india-october-2026-rejected-ca82c/) (seen only as a search summary) | Good |
| Four to six rounds, with DSA, design and a hiring manager | [Prep](https://www.assistedvoice.com/sde-2-interviews) and candidate posts, seen as search summaries | Fair. It varies by company, so ask the recruiter |
| Most interviews still don't allow AI | [Interview Cake](https://www.interviewcake.com/ai-assisted-coding-interview) and a [company list from November](https://dev.to/extrabrain/which-companies-allow-ai-in-coding-interviews-a-sourced-list-november-2026-432l). Both sell interview products | Fair, and changing quickly |
| Python, PostgreSQL, Docker and AWS come up most in the posts | A small set of job posts, seen as search summaries | Fair. Your own 20 posts replace this |
| Java has more openings in India than Python | [Recruiter blogs](https://resources.instahyre.com/blog/backend-developer-salary-in-india/) | Fair |
| The kinds of company, and how to judge them | Claude's general knowledge | Check each company yourself |

There are no salary figures here on purpose: the ones we found were unreliable. Look up the exact company and level on Levels.fyi, AmbitionBox or Glassdoor before you give a number.
