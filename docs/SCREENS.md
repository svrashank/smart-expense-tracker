# Screens & API Contract

_Last updated: 2026-11-29 · Owner: Claude (frontend/PM)_ · Feature plan: `FEATURES.md` · Page designs: `DESIGN.md`

Every screen below is built and running on **mock data**. Pages never call the network directly. They go through `frontend/smart-expense-tracker/src/api/index.ts`, where each function has a comment naming the endpoint it stands in for. The request and response shapes are in `src/api/types.ts`. **Treat that file as the contract** and mirror it in your Pydantic schemas.

When an endpoint ships, tell Claude. The function body gets swapped for the real call, and no page changes.

## Screen inventory

| Route | Screen | What it shows / does | Endpoints it needs | Task |
|---|---|---|---|---|
| `/login`, `/signup` | Auth | Log in, create account | `POST /auth/login`, `POST /auth/signup` | ✅ live |
| `/home` | Overview | Balance + month income/spend with % change, 7-month cash flow, spend by category, recent transactions, top holdings, quick "Add transaction" | `GET /dashboard/summary`, `/dashboard/cash-flow?months=7`, `/dashboard/spend-by-category?month=&year=`, `GET /transactions?page_size=6` | B-30…32 |
| `/transactions` | Transactions | Search, filter (type, category, account, period), totals for the filtered set, day-grouped list, pagination, add/edit/delete | `GET/POST /transactions`, `PATCH/DELETE /transactions/{id}` | B-21 |
| `/budgets` | Budgets | Month switcher, "left to spend" + per-day pace, per-category meter (on track / near limit / over), unbudgeted spend, copy last month | `GET /budgets?month=&year=`, `POST`, `PATCH/DELETE /budgets/{id}`, spend-by-category | B-33 |
| `/goals` | Goals | Saved vs target, ₹/month needed to hit the date, add/withdraw money, completed goals | `GET/POST /goals`, `PATCH/DELETE /goals/{id}`, `POST /goals/{id}/contributions` | B-34 |
| `/investments` | Investments | Value, invested, returns, XIRR. **Overview:** allocation by asset class vs target, equity by market cap, funds by category, by platform, checks (regular plans, concentration, drift). **Holdings:** grouped by asset class. Manual add/edit, import button | `GET/POST /holdings`, `PATCH/DELETE /holdings/{id}`, `GET/PUT /portfolio/target` | B-35, B-50, B-52 (D-4) |
| `/accounts` | Accounts | Net worth (accounts + investments − card dues), accounts grouped by type, link to each account's transactions | `GET/POST /accounts`, `PATCH/DELETE /accounts/{id}` | B-23 (D-3) |
| `/insights` | Insights | Tabs **This month · Next move · What if · Year in review**. **Next move:** the surplus waterfall. **What if:** scenario sliders vs today's path. **This month:** health checklist (savings rate, emergency fund, 50/30/20, cards, investing, goals) with why/how, insight cards (dismissable), recurring payments. **Year in review:** totals, month bars, categories, top merchants | `GET /insights?month=&year=`, `POST/DELETE /insights/{id}/dismiss`, `GET /recurring`, `GET /insights/year?year=`, `GET /advice/next-move`, `POST /advice/what-if` | B-60…64, B-67, B-69 |
| `/import` | Import | **New import:** pick a source (bank, card, UPI app, investment statement, any CSV) → upload. **History:** past imports, undo. **Rules:** auto-categorisation rules, test a narration | `GET /imports/sources`, `POST /imports`, `GET /imports`, `DELETE /imports/{id}`, rules CRUD, `GET /rules/match`, `POST /holdings/imports`, `GET /holdings/imports` | B-40…46, B-51 |
| `/import/:id` | Review import | Map columns (generic CSV), then review rows: categories with reasons, duplicates, transfers, bulk edit, reconciliation, commit, done + undo | `GET /imports/{id}`, `GET /imports/{id}/rows`, `PATCH /imports/{id}/rows`, `POST /imports/{id}/mapping`, `POST /imports/{id}/commit` | B-41…45 |
| `/import/holdings/:id` | Review investment import | New / updated / unchanged / missing holdings from a CAS or broker file, apply | `GET /holdings/imports/{id}`, `PATCH /holdings/imports/{id}/rows/{row_id}`, `POST /holdings/imports/{id}/commit` | B-51 |
| `/settings` | Settings | **Profile** (name, full name), **Security** (change password, log out, delete account with password), **Categories** (add/edit/delete, necessity level) | `GET/PATCH/DELETE /users/me`, `POST /users/me/password`, `POST /auth/logout`, categories CRUD | B-12…14, B-18 (delete), B-19 (change password, not built yet), B-20 |

All paths go under `/api/v1` once B-09 lands.

## Contract rules

- **Field names are snake_case**, the same as your Pydantic models. No aliasing is needed.
- **Money** is a JSON number in rupees (`1250.5`). Watch out: Pydantic v2 serialises `Decimal` as a *string* by default. Either declare response fields as `float`, or add a serializer for `Decimal`. Decide this along with D-2.
- **Dates:** `date` fields are `"YYYY-MM-DD"`. Timestamps are ISO 8601 with a timezone (`2026-10-10T09:15:00+05:30`). Filters like `date_from`/`date_to` are inclusive and in the user's local date.
- **Lists of transactions** come back paginated with totals for the *whole* filtered set (the summary strip needs them): `{ items, total, page, page_size, totals: { income, expense } }`.
- **Computed fields come from the backend:** `Account.balance`, `Budget.spent`. Don't store them. Compute them in the query.
- **Errors:** every handled error is `{ "code": "UPPER_SNAKE", "detail": "Sentence." }` (B-08), and the UI shows `detail` as-is. Write `detail` messages as a sentence a user can act on: "This category already has a budget for that month."
- **Ownership:** every list is "mine only", and every `{id}` route returns 404 for someone else's row (B-22). A `category_id` / `account_id` in a request body that isn't yours gets a 422, the same as one that doesn't exist.
- **Pagination:** `page_size` is capped at 100. Screens that need more rows use `listAllTransactions()`, which walks the pages.
- **Phase 2 contracts in detail** (limits, ordering, error codes, date boundaries): `BACKEND_TASKS.md` B-20, B-21, B-23.

## Behaviour the UI assumes (agree or push back)

| # | Assumption | Why |
|---|---|---|
| 1 | `Transaction` has `description` (payee), `note`, `account_id` (nullable) and `mode_of_purchase` | The list shows "Swiggy · Food · HDFC Savings · note" |
| 2 | `Transaction.type` is either stored and checked against the category, or derived from it (D-8, options in `BACKEND_TASKS.md` B-21; B recommended). The frontend works with both | Avoids an "income" row in an expense category |
| 3 | Deleting a category that has transactions → **409** with a helpful message | B-07 says deleting a category must not delete transactions |
| 4 | Deleting an account keeps its transactions and sets their `account_id` to null | Same reason |
| 5 | ~~`Category.is_system`~~ Dropped: under D-1 every category is the user's own, and the defaults are editable copies seeded at signup | D-1 decided |
| 6 | `Category.necessity` is `high`/`medium`/`low`, labelled Essential/Regular/Optional | Feeds Phase 4 suggestions |
| 7 | One budget per (category, month, year), so a duplicate → **409** | B-07's unique constraint |
| 8 | Goals track `saved_amount`, changed only via `POST /goals/{id}/contributions {amount}` (negative = withdraw; can't go below 0) | Keeps a history you can show later |
| 9 | Credit card balances are negative when money is owed. `opening_balance` is set when the account is added | Net worth = accounts + investments + (negative) card balances |
| 10 | Holdings store `units`, `avg_buy_price`, `current_price` (manual), `updated_at`. FDs use `units = 1` | No market-data API in v1 |


## Import, investments-import and insights endpoints

Shapes are in `src/api/types.ts`. The frontend functions (same names, today on mock data) are in `src/api/imports.ts` and `src/api/insights.ts`, re-exported from `src/api/index.ts`.

### Statement import (`src/api/imports.ts`)

| Function | Endpoint | Notes |
|---|---|---|
| `listImportSources()` | `GET /imports/sources` → `ImportSource[]` | System templates + the user's saved ones |
| `uploadStatement({ source_id, account_id, file, password? })` | `POST /imports` (multipart: `source_id`, `account_id`, `password`, `file`) → `ImportBatch` | Parses, then runs dedupe, transfer detection and categorisation. `status` is `ready`, or `needs_mapping` for generic files. Errors: 413 file over 10 MB · 415 unsupported type · 422 `WRONG_PASSWORD` / `UNREADABLE_FILE` / `WRONG_TEMPLATE` ("This doesn't look like an HDFC statement. Check you picked the right bank.") · 422 over 5,000 rows |
| `getImport(id)` | `GET /imports/{id}` → `ImportBatch` | |
| `listImportRows(id)` | `GET /imports/{id}/rows` → `ImportRow[]` | All rows at once (≤ 5,000); the UI pages through them |
| `updateImportRows(id, update)` | `PATCH /imports/{id}/rows` body `ImportRowsUpdate` → `{ rows: ImportRow[], counts: ImportCounts }` | Same change applied to every listed row. Setting `category_id` sets `category_source = "manual"` |
| `submitColumnMapping(id, mapping)` | `POST /imports/{id}/mapping` body `ColumnMapping` → `ImportBatch` | Generic files only. Re-parses with the mapping; `save_as` stores a personal template |
| `commitImport(id)` | `POST /imports/{id}/commit` → `ImportCommitResult` | 409 if any included row has no category, or already committed. Every created transaction gets `import_id` |
| `undoImport(id)` | `DELETE /imports/{id}` → 204 | Before commit: discards the batch. After: deletes exactly its transactions; status → `undone` |
| `listImports()` | `GET /imports` → `ImportBatch[]` | Newest first, without `raw_preview` |
| `listRules()` | `GET /rules` → `CategoryRule[]` | |
| `createRule(input, { applyToExisting })` | `POST /rules?apply_to_existing=true` body `CategoryRuleIn` → `{ rule, updated }` | `updated` = existing transactions re-categorised. 409 on a duplicate pattern |
| `updateRule(id, input)` / `deleteRule(id)` | `PATCH` / `DELETE /rules/{id}` | |
| `matchRule(text)` | `GET /rules/match?text=` → `RuleMatch` | Powers "Test a narration" |

### Investment statement import (`src/api/imports.ts`)

| Function | Endpoint | Notes |
|---|---|---|
| `uploadHoldingsStatement({ source_id, file, password? })` | `POST /holdings/imports` (multipart) → `HoldingImport` | CAS (CAMS/KFintech, NSDL/CDSL) or broker CSV. Rows are matched to existing holdings by ISIN, then by name |
| `getHoldingImport(id)` | `GET /holdings/imports/{id}` → `HoldingImport` | |
| `updateHoldingImportRow(id, rowId, include)` | `PATCH /holdings/imports/{id}/rows/{row_id}` body `{ include }` → `HoldingImportRow` | |
| `commitHoldingImport(id)` | `POST /holdings/imports/{id}/commit` → `HoldingImportCommitResult` | Creates / updates / removes holdings; imported ones get `source = "import"` |
| `listHoldingImports()` | `GET /holdings/imports` → `HoldingImport[]` | For the History tab |
| `discardHoldingImport(id)` | `DELETE /holdings/imports/{id}` → 204 | Discards an uncommitted investment import |

### Insights and portfolio (`src/api/insights.ts`)

| Function | Endpoint | Notes |
|---|---|---|
| `getInsights(month, year)` | `GET /insights?month=&year=` → `InsightsReport` | Computed from the same queries as the dashboard, so numbers agree. Dismissed insights are left out |
| `dismissInsight(id)` / `restoreInsight(id)` | `POST` / `DELETE /insights/{id}/dismiss` → 204 | Restore powers the Undo toast |
| `listRecurring()` | `GET /recurring` → `RecurringPayment[]` | Same merchant, similar amount (±15%), regular gaps, at least 3 times |
| `getYearReview(year)` | `GET /insights/year?year=` → `YearReview` | |
| `getAllocationTarget()` / `setAllocationTarget(target)` | `GET` / `PUT /portfolio/target` → `AllocationTarget` | 422 unless the values sum to 100. Default 60 equity / 30 debt / 10 gold |

### Rules these add

- **Uploads are untrusted input.** Check size and type before parsing, parse in memory, never store the file, never log its contents. Passwords are used once and never stored or logged.
- **Imports are user-scoped like everything else.** Another user's import id returns 404.
- **Transfers and duplicates are skipped, never silently dropped.** They're rows with `include = false` and a flag the user can override.


## Advice endpoints (Track D in `FEATURES.md`)

Frontend functions in `src/api/advice.ts` (re-exported from `src/api/index.ts`). Shapes in `types.ts` → "Advice engine". Where each one shows up: the Overview gets the next-move panel, the forecast and alerts; Budgets gets the forecast and "Suggest budgets"; Settings gets a "Financial profile" tab; Goals gets "Simulate" (opens What if).

| Function | Endpoint | Notes |
|---|---|---|
| `getFinancialProfile()` / `updateFinancialProfile(input)` | `GET` / `PUT /users/me/financial-profile` → `FinancialProfile` | Every field optional. `emergency_months_target` defaults from `employment` |
| `getSnapshot(month, year)` | `GET /advice/snapshot?month=&year=` → `FinancialSnapshot` | The numbers every rule uses. Shown as "how we got this" |
| `getNextMove(month, year)` | `GET /advice/next-move?month=&year=` → `NextBestMove` | Waterfall in `FEATURES.md` Track D #1 |
| `getForecast(month, year)` | `GET /advice/forecast?month=&year=` → `MonthForecast` | Only for the current or a future month; past months → 422 |
| `runWhatIf(request)` | `POST /advice/what-if` body `WhatIfRequest` → `WhatIfResult` | Pure calculation, nothing saved. The UI calls it debounced while sliders move, so keep it fast (< 100 ms) |
| `listBudgetSuggestions(month, year)` | `GET /budgets/suggestions?month=&year=` → `BudgetSuggestion[]` | Accepting uses the normal budget create/update calls |
| `listAlerts()` / `dismissAlert(id)` / `restoreAlert(id)` | `GET /alerts` → `TransactionAlert[]` · `POST` / `DELETE /alerts/{id}/dismiss` → 204 | Dismissed alerts are left out. Restore powers the Undo toast. `action.to` links to the flagged rows through the normal transaction filters (there's no fetch-by-id) |

Later, once their tasks start: `GET /advice/tax-harvest` (B-72) and `POST /ask` (B-73). Their contracts get agreed then.

## Proposed contract additions (agree before the matching backend task)

The frontend works around these today. They're all additive and optional, so agree them when you build the task.

| Shape | Add | Why | Task |
|---|---|---|---|
| `ImportRow` | `flag_reason: string \| null` | Explains a duplicate/transfer flag separately from the category `reason` | B-43 |
| `ImportRow` | `duplicate_match: { description, date, amount } \| null` | The duplicate tooltip can show the matching transaction without the review page paging through the account's transactions | B-43 |
| `ImportCommitResult` | `rules_created: number` | The Done screen shows it even after a reload | B-45 |
| `Holding` | `import_source_id: string \| null`, `statement_date: string \| null` | Badges like "CAS · 31 Oct" instead of "Imported · 27 Nov" | B-50 |
| `RecurringPayment` | `is_subscription: boolean`, `price_changed_on: string \| null` | Separate subscriptions from rent/bills; date the price rise | B-62 |
| `YearReview` | `worst_month`, `no_spend_period: { from, to }` | The page computes these itself today | B-63 |
| `HealthCheck` | `action: { label, to } \| null` | A link to the data behind each check (insights already have one) | B-60 |

