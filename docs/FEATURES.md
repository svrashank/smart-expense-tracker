# Feature plan: import, portfolio, insights, advice

_Last updated: 2026-11-29 · Owner: Claude (PM/frontend) · Backend tasks: `BACKEND_TASKS.md` B-40 onwards · Page designs: `DESIGN.md` · Endpoints: `SCREENS.md`_

## The idea

Typing in every transaction is the reason people quit expense trackers. Centsible gets a year of real data in about a minute. You download the statement your bank already gives you, drop it in, check the guesses, and import. Investments work the same way through the statements India already provides. Once the data is there, Centsible checks it against a few personal-finance rules of thumb and tells you, in plain sentences, what looks healthy and what doesn't.

## Principles

1. **Private by design.** No bank logins, no screen scraping, no third-party finance APIs, no cloud AI. Files are parsed in memory on our own server and thrown away. Only the parsed rows are kept.
2. **The user stays in control.** Every automatic guess (category, duplicate, transfer) is shown with its reason and can be changed before anything is saved. Every import can be undone.
3. **Explainable advice.** Every insight shows the rule and the numbers behind it. No black-box scores.
4. **Same numbers everywhere.** An insight, the dashboard and the Budgets page must agree. They all come from the same queries.

---

## Track A: Statement import (bank, credit card, UPI apps)

### Sources for v1

| Source | Kind | File the user downloads | Notes |
|---|---|---|---|
| HDFC Bank | bank | XLS or "Delimited" text from NetBanking | Has a running balance → reconciliation check |
| State Bank of India | bank | XLS (really tab-separated text) or PDF | ~20 lines of account info above the table |
| ICICI Bank | bank | XLS or PDF | |
| Axis Bank | bank | CSV or XLS | |
| Kotak Mahindra Bank | bank | CSV or PDF | |
| HDFC / ICICI / SBI credit cards | credit_card | PDF (password protected) | v1.1: PDF tables are harder, do bank CSV/XLS first |
| Google Pay | upi | Google Takeout → Google Pay → activity file (HTML) | Has times and clean merchant names |
| PhonePe | upi | In-app "Download statement" → PDF | v1.1 |
| Paytm | upi | Passbook statement → XLSX | |
| **Any CSV / Excel** | generic | Whatever the bank gives | User maps the columns once and can save the mapping as a personal template. This covers every bank we don't list |

Column headers change from time to time. Each template must be checked against a real, current export before it ships (export your own statement and use it as the test fixture, with the numbers changed).

### Flow

1. **Pick the source.** A grid of banks, cards, UPI apps and investment statements. Each one shows "how to download this file" steps.
2. **Upload.** Drag the file in. Pick which account it belongs to (or create one). Enter the PDF password if needed. The password is used once and never stored.
3. **Review.** A table of every parsed row: date, cleaned merchant name, the raw bank narration, suggested category with its reason, and amount. Rows that look like duplicates or transfers are skipped by default. The user fixes categories (with "apply to the 8 other Swiggy rows" and "always do this" shortcuts), then imports.
4. **Done.** A summary, a link to the new transactions, and **Undo import**.

### How a bank row becomes a transaction

```
file ─▶ parse with template ─▶ normalise ─▶ extract merchant ─▶ duplicate check ─▶ transfer check ─▶ categorise ─▶ review ─▶ commit
```

- **Normalise:** one date format, `amount` always positive, `type` from debit/credit, the running balance kept if present.
- **Extract merchant:** bank narrations are noisy. `UPI-SWIGGY-SWIGGY8@YBL-YESB0YBLUPI-412345678901-PAYMENT` → merchant `Swiggy`, UPI ref `412345678901`. Each narration family (UPI, NEFT, IMPS, ATM, POS, ACH/NACH, card autopay) gets one small parser. This step matters more than any ML.
- **Duplicate check:** the same amount on the same account within ±1 day with the same UPI/NEFT reference, or the same normalised narration. Re-uploading an overlapping statement must be safe.
- **Transfer check:** money moving between your own accounts is not spending. Card bill payments (`CC AUTOPAY`, `BILLPAY ... CC`), self transfers and SIP debits to brokers/AMCs (`NACH ... ZERODHA`, `ICCL`, `BSE STAR MF`) are flagged and skipped by default (see D-9).
- **Reconciliation:** when the statement has balances, check `opening + credits − debits = closing`. Show "Balances match the statement ✓". A mismatch means a parsing bug, so say so loudly.

### Categorisation (the "NLP" part), in three stages

Ship stage 1. Add stage 2 once there's real labelled data. Stage 3 is optional.

| Stage | How | Why |
|---|---|---|
| 1. Rules + history + keywords | (a) The user's own rules: "narration contains SWIGGY → Food". (b) History: this merchant was categorised before → reuse it. (c) A built-in keyword list of common Indian merchants (Swiggy, Zomato, BigBasket, Uber, Ola, IRCTC, BESCOM, Jio, Airtel, Netflix …) | Fast, explainable, and right for most rows. This is what production apps actually do first |
| 2. Local classifier | scikit-learn: TF-IDF on the cleaned narration + amount bucket → logistic regression, trained on *this user's* confirmed transactions | Learns personal patterns. Runs on our server, a few ms per row |
| 3. Local LLM (optional) | A small model through Ollama for rows nothing else could categorise | Only if stages 1–2 leave too many "Needs a category" rows. Must stay on our machine |

Every suggestion carries a `category_source` (`rule`, `history`, `keyword`, `model`) and a `reason` sentence. The review screen shows them. When the user corrects a category, offer "Always categorise SWIGGY as Food & Dining", which creates a rule.

### Rules

A Rules tab lists every rule: pattern, category, optional rename ("UPI-SWIGGY…" shows as "Swiggy"), and how many transactions it has matched. Rules can be created from the review screen or by hand, and can be applied to past transactions. A "Test a narration" box shows which rule would match.

### UPI apps vs bank statements

A Google Pay payment also appears in the bank statement. Importing both would double count. So the bank statement is the source of truth. UPI app rows that match a bank row by UPI reference (or amount + date) are flagged as duplicates. Later (v2), a matched UPI row could *enrich* the bank row with its cleaner merchant name and time.

### Undo

Every transaction remembers its `import_id`. Undo deletes exactly that batch's transactions. The Transactions page can filter by import.

---

## Track B: Investments

### Your question: can an API be used?

Not in a way that fits this project:

- Each app (Zerodha, Groww, Kuvera, Coin, INDmoney …) has its own API, if any. Most are for trading, not for reading another person's portfolio, and they need per-app logins.
- India's official route is the **Account Aggregator** framework (RBI). To receive data you must register as a Financial Information User with a regulator, and the data flows through a third-party aggregator. That's out of reach for a personal project and breaks "nothing leaves our server".

### What to use instead: CAS statements (they already cover every app)

| Statement | Covers | How the user gets it | Password |
|---|---|---|---|
| **CAMS + KFintech CAS** | Every mutual fund folio, from every app, because it's keyed on PAN. The "detailed" version includes every transaction | Request on the CAMS or KFintech website, emailed as a PDF in minutes | The one the user sets when requesting |
| **NSDL / CDSL e-CAS** | Every demat holding (stocks, ETFs, bonds, SGBs) across all brokers, plus MFs held in demat | Emailed monthly by the depository | Usually the PAN in capitals |
| Broker holdings export | One broker's holdings | Zerodha Console / Groww / Upstox → Holdings → Download (CSV/XLSX) | none |

On the backend, the open-source Python library **`casparser`** already parses CAMS/KFintech CAS PDFs (check its docs for NSDL/CDSL support). Re-importing a newer CAS updates units and prices; holdings missing from the new statement are offered for removal.

### Categorising the portfolio

Each holding gets:

- **Instrument** (`asset_type`): stock, mutual fund, ETF, gold, FD, crypto, other. *What you bought.*
- **Asset class** (`asset_class`): equity, debt, hybrid, gold, real estate, cash, crypto, other. *What it behaves like.* An equity mutual fund is equity, a liquid fund is debt, EPF/PPF is debt.
- **Sub-category** (`sub_category`): for mutual funds, the SEBI scheme category (Large Cap, Flexi Cap, ELSS, Index, Liquid, Gilt …). For stocks, the AMFI market-cap bucket (Large/Mid/Small). AMFI publishes that list every six months.
- **Platform** (`platform`): Zerodha, Groww, Kuvera … (from the CAS broker/ARN or the import source).
- **Plan** (`plan`): direct or regular, for mutual funds. Regular plans pay a distributor commission, typically 0.5–1% a year more.

### Prices without leaking data

Instead of asking a price API about *your* holdings, download the **whole** public price file once a day and look prices up locally:

- **AMFI `NAVAll.txt`**: every mutual fund's NAV, keyed by ISIN. Free, one file.
- **NSE bhavcopy**: end-of-day prices for every listed stock/ETF.

Nobody outside learns what you hold. Manual prices stay as the fallback (FDs, real estate, unlisted things).

### Portfolio views (Investments page)

- Value, invested, returns and **XIRR** (the honest return when money went in at different times. CAS transactions make it computable).
- Allocation by asset class **vs your target** (e.g. 60/30/10), with drift called out: "Equity is 8 points above your target."
- Equity split by market cap, mutual funds by SEBI category, everything by platform.
- Holdings grouped by asset class with subtotals.
- Checks: regular plans and their yearly cost, single-stock concentration (one stock > 10% of equity), too many overlapping funds.

---

## Track C: Insights (feedback from first principles)

Rule-based first, computed on our server. Each rule has a first principle, a formula and thresholds. They're shown as a **health checklist** (always there) plus **insight cards** (only when something is worth saying).

### Health checklist

| Check | First principle | Formula | Good / fair / poor |
|---|---|---|---|
| Savings rate | Spend less than you earn | (income − expenses) ÷ income, this month and 3-month average | ≥ 20% / 10–20% / < 10% |
| Emergency fund | Survive a job loss without debt | liquid money (bank + cash + liquid/overnight funds) ÷ average monthly *essential* spend | ≥ 6 mo / 3–6 / < 3 |
| Needs / wants / savings | 50/30/20 as a sanity check | split expenses by necessity: Essential = needs, Regular + Optional = wants, the rest is saved | within 10 points of 50/30/20 |
| Credit cards | Never pay card interest | finance charges or late fees found in the last 3 months; card dues vs bank balance | none / — / any |
| Investing rate | Money must work, not sit | SIPs + investment transfers ÷ income | ≥ 15% / 5–15% / < 5% |
| Goal pace | Goals need a monthly number | for each goal, ₹/month needed vs average monthly savings | on pace / within 20% / behind |

### Insight cards (examples)

| Rule | Example card |
|---|---|
| Category spike | "Food & Dining is ₹3,200 (48%) above your 3-month average." → link to those transactions |
| Lifestyle creep | "Over 6 months your spending grew 18% while income grew 4%." |
| Subscriptions | "You pay for 7 subscriptions: ₹24,300 a year. Spotify went up from ₹119 to ₹139." |
| Bank fees | "You paid ₹1,180 in bank charges this year (SMS alerts, debit card fee)." |
| Card interest | "₹2,140 in finance charges on your ICICI card in October. Paying the full bill avoids this." |
| Idle cash | "₹3.1L sits in savings beyond 6 months of expenses. A liquid fund would earn more." |
| Regular plans | "2 of your funds are regular plans. Switching to direct could save about ₹4,800 a year." |
| Concentration | "Reliance is 19% of your equity. Most guides suggest keeping one stock under 10%." |
| Allocation drift | "Equity is 71% against your 60% target." |
| Small leaks | "38 food deliveries this month, ₹11,400 in total." |
| Positive | "Your best savings month this year: 41%." Good news is feedback too |

Cards can be dismissed. They link straight to the filtered transactions or the right page.

### Year in review

After importing a full year: income vs spend by month, total per category, top merchants, biggest expense, best and worst savings month, subscription total. A calm, factual "your year in money" page.

### Beyond the checklist

Personal advice (what to do with this month's money, forecasts, what-ifs, and a local assistant) is Track D.

---

## Track D: Smart advice

The "smart" in smart expense tracker: advice based on what you earn, spend and own. It has to be correct, explainable and private, so it's built from plain rules over computed numbers, not from a black box.

### How it works

```
transactions, accounts,      ┌──────────────┐     ┌───────────┐     ┌──────────┐     ┌──────────┐
holdings, goals, budgets ──▶ │  1. Snapshot │ ──▶ │ 2. Rules  │ ──▶ │ 3. Rank  │ ──▶ │ 4. Words │ ──▶ UI
financial profile ─────────▶ │   (numbers)  │     │ (findings)│     │ (top N)  │     │(sentences)│
                             └──────────────┘     └───────────┘     └──────────┘     └──────────┘
```

1. **Snapshot (data → numbers).** One service builds a `FinancialSnapshot` per user and month: income (salary detected, 3-month average), spending split into essential and the rest, surplus, savings rate, liquid money, card dues, investments by asset class, emergency-fund months, recurring bills, what goals need per month. Every page and every rule reads this. That's how the dashboard and the advice never disagree.
2. **Rules (numbers → findings).** Each piece of advice is a small pure function, `rule(snapshot, profile) -> finding | None`, in a registry (like `doc_events` in Frappe's `hooks.py`: a list of functions that each get a turn). Thresholds live in config. Each rule carries its "why" and "how". Testing one is just "this snapshot in, this finding out".
3. **Rank (findings → what to show).** Sort by impact in ₹ a year, then severity. Respect dismissals. The dashboard shows the top 3.
4. **Words (findings → sentences).** Templates fill in the numbers. Later and optionally, a local LLM rewrites the monthly summary more naturally. It only ever sees the computed numbers, never raw transactions, and it never decides the advice.

### Financial profile

Some advice depends on things the data can't tell us. A short form in Settings (5–6 questions, all optional): birth year, dependents, employment (salaried / self-employed / business / …), risk comfort, tax regime, and the emergency-fund target in months (defaults: 6 salaried, 9 self-employed or business). Until it's filled in, advice uses defaults and says so.

### Guardrails

- **Behaviour, costs and asset classes, never products.** "Put new money into debt to rebalance" is fine. "Buy fund X" is regulated investment advice in India (SEBI registration), so the app never says it.
- **Show the math.** Every number links to the data and states its assumptions (e.g. "equity grows 10% a year").
- **Not enough data → say so.** With less than 3 months of data, checks show "Import more data to see this" instead of guessing.
- **Rules of thumb, not tax or legal advice.** Tax limits change every budget, so they live in config with the date they were last checked.

### The features

| # | Feature | What the user sees | How it's computed | Where |
|---|---|---|---|---|
| 1 | **Next best move** | "This month you have ₹18,000 to put to work. 1. Clear the ICICI card bill (₹4,200). 2. Top up the emergency fund (₹8,000). 3. Goa trip (₹3,000). 4. Invest the rest in debt, your underweight class (₹2,800)." | A waterfall over the surplus, from first principles: keep a buffer of one month's essentials in the bank → pay card dues in full (card interest of ~36–42% a year beats any return) → emergency fund up to target (at most 60% of the surplus per month, so investing doesn't stop) → goals due within 3 years, into safe options → the rest is long-term money, aimed at the most underweight asset class (rebalancing with new money instead of selling). If the surplus is ≤ 0, the move is "spend less", pointing at the category furthest above its usual level | Overview (top panel), Insights → Next move |
| 2 | **Month-end forecast** | "At this pace you'll spend ₹62,000 this month (₹58–66k), ₹4,000 over budget." A chart of actual vs projected spend, and bills due in the next 14 days | Bills still due this month (from recurring detection) + your usual daily variable spend (median of the last 3 months) × days left. The range is the 25th–75th percentile of past stretches as long as the days left | Overview, Budgets |
| 3 | **Financial profile** | The form above, plus a nudge wherever advice is using defaults | Stored per user | Settings → Financial profile |
| 4 | **What-if** | Sliders and toggles: cut a category by x%, a raise or job loss, an extra SIP, a yearly SIP step-up, a one-off purchase. See goal dates, emergency-fund months and invested value change, side by side with today's path | A month-by-month projection of the snapshot over the horizon, with stated return assumptions per asset class. Each month: income − spending goes to the bank; SIPs are paid (they pause if the bank runs dry); what's left goes to goals in date order; new money beyond the safety net (the emergency target, or today's balance if higher) is invested at the target mix, the same as the last step of #1 | Insights → What if, and "Simulate" on Goals |
| 5 | **Budget suggestions** | "Suggest budgets" fills in each category from your typical month, which you accept or edit | Median of the last 3 full months, rounded up to ₹500; essentials get a 5% buffer; when the savings rate is under 20%, optional categories are suggested 10% below their median. Categories under ₹250 in a typical month are skipped | Budgets |
| 6 | **Unusual charge alerts** | "Possible double charge at Swiggy: two charges of ₹486, four minutes apart." | Same merchant, amount and account within 10 minutes (same day for statements without times); an amount over 3× that merchant's median and over ₹1,000; a first-time merchant over ₹10,000; fees found by narration. Over the last 45 days, each linking to its rows | Overview, a marker on the transaction |
| 7 | **Tax-free gains harvesting** | "You can book about ₹96,000 of long-term equity gains tax-free this financial year." | Long-term gains on listed equity and equity funds are tax-free up to a yearly limit (₹1.25 lakh at the time of writing; keep it in config). FIFO over the lots from CAS transactions finds gains held over 12 months; selling and re-buying resets the cost. Needs lot-level data (B-50) | Investments → Checks |
| 8 | **Ask Centsible** | "Can I afford an ₹80,000 bike in March?" → a short answer with the numbers and links | A small open model run locally with Ollama, with **tool calling**: the model turns the question into calls to our own functions (snapshot, what-if, transaction search). The code does the math; the model only phrases it. Nothing leaves the server, and the same guardrails apply | A panel on Insights, later everywhere |

Build order: 1–3 together (they share the snapshot), then 4, then 5–6 (small), then 7 (needs CAS lots), then 8 (needs a local model and the rest as tools).

## Track E: Polish and motion

The product should feel calm and quick. One motion system for every page (tokens, page transitions, staggered reveals, count-up numbers, animated meters and charts, list add/remove, skeleton loaders, toasts). It respects "reduce motion". The spec is in `DESIGN.md`.

---

## More ideas (backlog, most useful first)

1. **Recurring bills calendar**: detected recurring payments become "upcoming this week" on the dashboard.
2. **Split transactions**: one Amazon order across Groceries and Shopping.
3. **Tags**: "Goa trip" across categories, optionally linked to a goal.
4. **Data export and delete**: download everything as CSV/JSON, and delete all imported data. It fits the privacy promise.
5. **Refund matching**: a credit from a merchant you paid recently reduces that category's spend instead of counting as income.
6. **Tax view** (old regime only): 80C progress from ELSS/PPF/EPF/insurance.
7. ~~**Dark mode.**~~ Done 2026-11-29 (frontend only): System / Light / Dark in Settings. See `DESIGN.md` §1.

---

## Decisions (owner: Vrashank)

All of these were accepted as recommended on 2026-11-29.

| ID | Decision | Recommendation (✅ = decided) | Needed by |
|---|---|---|---|
| D-3 ✅ | Accounts exist? | **Yes.** A statement always belongs to an account, so import needs it | B-23 / B-40 |
| D-4 ✅ | Investments in v1? | **Yes**, with CAS import | B-35 |
| D-9 ✅ | How to represent transfers (card bill payments, self transfers, SIP debits) and refunds | v1: detect and **skip** them at import, so no model change. v2: add a `transfer` transaction type that reports ignore | B-43 |
| D-10 ✅ | Where files are parsed | **Backend.** Needs Python libs (`openpyxl`, `pdfplumber`, `casparser`), keeps templates server-side, and teaches safe handling of untrusted uploads | B-41 |
| D-11 ✅ | Categorisation engine for v1 | **Stage 1** (rules + history + keywords). Stage 2 once there are a few hundred confirmed rows | B-44 |
| D-12 ✅ | Keep uploaded files? | **No.** Parse in memory, keep only rows. Staging rows are deleted after commit or after 7 days | B-41 |
| D-13 ✅ | Holding fields | Add `asset_class`, `sub_category`, `platform`, `isin`, `plan`, `source`, plus holding transactions for XIRR | B-50 |
| D-14 ✅ | Live prices | AMFI NAV file daily first (easy, one file), NSE bhavcopy later. Manual stays as fallback | B-53 |

## Build order

The frontend is built ahead on the mock API (see `SCREENS.md`), so the screens exist before the backend does. You build the backend, with Claude coaching. Order, after Phase 2 transactions/accounts:

1. **Import v1** (B-40…B-46): generic CSV + 2 banks + rules + undo. *This makes the app usable.*
2. **Advice foundation** (B-65 snapshot, B-66 profile), then **insights v1** (B-60…B-62) on top of it.
3. **Next best move + forecast** (B-67, B-68).
4. **Investments import** (B-50…B-53): holdings fields, CAS import, AMFI prices, target allocation.
5. What-if, budget suggestions, alerts (B-69…B-71), year in review (B-63).
6. Remaining banks, Google Pay, card PDFs, the classifier (stage 2).
7. Tax-free gains harvesting (B-72), then Ask Centsible (B-73).
