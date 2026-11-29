// API contract shared with the backend. Field names are snake_case so they match
// the Pydantic schemas 1:1. Amounts are JSON numbers in rupees. Dates are ISO 8601
// strings: `date` fields are "YYYY-MM-DD", timestamps carry a timezone offset.
// See docs/SCREENS.md for which screen uses which endpoint.

export type TransactionType = "income" | "expense";
export type NecessityLevel = "high" | "medium" | "low";
export type ModeOfPurchase = "online" | "offline";
export type AccountType = "bank" | "cash" | "wallet" | "credit_card";
export type AssetType = "stock" | "mutual_fund" | "etf" | "gold" | "fixed_deposit" | "crypto" | "other";
// What a holding behaves like, as opposed to what was bought (AssetType). An equity
// mutual fund is "equity", a liquid fund or EPF/PPF is "debt". See docs/FEATURES.md.
export type AssetClass = "equity" | "debt" | "hybrid" | "gold" | "real_estate" | "cash" | "crypto" | "other";
export type FundPlan = "direct" | "regular";

export interface User {
  id: number;
  email: string;
  name: string | null;
  fullname: string | null;
  created_at: string;
  updated_at: string;
}

export type UserUpdate = Pick<User, "name" | "fullname">;

// Every category belongs to its user (D-1). The defaults are copied in at signup
// and can be renamed or deleted like any other. Contract: BACKEND_TASKS.md B-20.
export interface Category {
  id: number;
  name: string; // 1-30 chars, unique per user ignoring case
  type: TransactionType;
  necessity: NecessityLevel | null; // expense categories only
}

export type CategoryIn = Omit<Category, "id">;

export interface Account {
  id: number;
  name: string;
  type: AccountType;
  institution: string | null;
  last4: string | null;
  // Balance when the account was added to Centsible. Negative on a credit card
  // means money already owed.
  opening_balance: number;
  // Computed by the backend: opening_balance + income - expenses on this account.
  balance: number;
}

export interface AccountIn {
  name: string;
  type: AccountType;
  institution: string | null;
  last4: string | null;
  opening_balance: number;
}

export interface Transaction {
  id: number;
  type: TransactionType;
  amount: number; // always positive; `type` carries the direction
  description: string; // merchant or payer, e.g. "Swiggy"
  category_id: number;
  account_id: number | null;
  date: string; // timestamp
  mode_of_purchase: ModeOfPurchase | null;
  note: string | null;
  // Set when the row came from a statement import; undoing that import deletes it.
  import_id: number | null;
}

export type TransactionIn = Omit<Transaction, "id" | "import_id">;

export interface TransactionFilters {
  search?: string;
  type?: TransactionType;
  category_id?: number;
  account_id?: number;
  date_from?: string; // inclusive, YYYY-MM-DD
  date_to?: string; // inclusive, YYYY-MM-DD
  import_id?: number;
  page: number; // 1-based
  page_size: number;
}

export interface TransactionPage {
  items: Transaction[];
  total: number;
  page: number;
  page_size: number;
  // Totals across every row matching the filters, not just this page.
  totals: { income: number; expense: number };
}

export interface Budget {
  id: number;
  category_id: number;
  month: number; // 1-12
  year: number;
  amount: number;
  spent: number; // computed by the backend from that month's expenses
}

export type BudgetIn = Omit<Budget, "id" | "spent">;

export interface Goal {
  id: number;
  name: string;
  description: string | null;
  target_amount: number;
  saved_amount: number;
  target_date: string; // YYYY-MM-DD
  created_at: string;
}

export type GoalIn = Omit<Goal, "id" | "saved_amount" | "created_at">;

export interface Holding {
  id: number;
  name: string;
  symbol: string | null;
  isin: string | null; // from CAS / broker imports; the key for price lookups
  asset_type: AssetType;
  asset_class: AssetClass;
  sub_category: string | null; // SEBI scheme category ("Flexi Cap") or market cap ("Large Cap")
  platform: string | null; // "Zerodha", "Groww", ...
  plan: FundPlan | null; // mutual funds only
  units: number;
  avg_buy_price: number;
  current_price: number; // manual, or refreshed from public price files (D-14)
  source: "manual" | "import";
  // Annualised return in %, computed by the backend from the holding's transactions
  // (CAS imports have them). null for manual holdings without a history.
  xirr: number | null;
  updated_at: string;
}

export type HoldingIn = Omit<Holding, "id" | "updated_at" | "source" | "xirr">;

// Target % per asset class; the values sum to 100. GET/PUT /portfolio/target
export type AllocationTarget = Record<AssetClass, number>;

export interface DashboardSummary {
  balance: number;
  income: number; // current month
  expenses: number; // current month
  // % change vs the previous month; null when there's nothing to compare against
  balance_change_pct: number | null;
  income_change_pct: number | null;
  expenses_change_pct: number | null;
}

export interface CashFlowPoint {
  month: string; // "YYYY-MM"
  income: number;
  expenses: number;
}

export interface CategorySpend {
  category_id: number;
  amount: number;
}

// ---------------- Statement import (B-40 … B-46) ----------------

export type ImportSourceKind = "bank" | "credit_card" | "upi" | "investment" | "generic";
export type ImportFileFormat = "csv" | "xls" | "xlsx" | "pdf" | "html" | "txt";

// A statement format we know how to read. Stored on the backend (one template per
// bank/app), plus any personal templates the user saved from a column mapping.
export interface ImportSource {
  id: string; // "hdfc_bank", "gpay", "cams_cas", "generic_csv", "user_12"
  name: string; // "HDFC Bank"
  kind: ImportSourceKind;
  formats: ImportFileFormat[];
  password_hint: string | null; // set when the file is usually a protected PDF
  how_to: string[]; // steps to download this file from the bank/app
  owner: "system" | "user";
}

export type ImportStatus = "needs_mapping" | "ready" | "committed" | "undone";

export interface ImportCounts {
  total: number;
  included: number; // rows that will become transactions
  duplicates: number;
  transfers: number;
  uncategorized: number; // included rows still without a category
}

export interface ImportBatch {
  id: number;
  source_id: string;
  account_id: number | null;
  file_name: string;
  status: ImportStatus;
  period_start: string | null; // YYYY-MM-DD, first row's date
  period_end: string | null;
  // From the statement itself when it has balances; null otherwise.
  opening_balance: number | null;
  closing_balance: number | null;
  // opening + credits - debits == closing. null when the file has no balances.
  reconciled: boolean | null;
  counts: ImportCounts;
  imported_count: number; // transactions created on commit
  created_at: string;
  committed_at: string | null;
  // Only while status == "needs_mapping": the first ~25 raw lines of the file,
  // so the user can pick the header row and map the columns.
  raw_preview: string[][] | null;
}

export type ImportRowFlag = "duplicate" | "transfer";
export type CategorySource = "rule" | "history" | "keyword" | "model" | "manual" | "none";

export interface ImportRow {
  id: number;
  row_number: number; // line in the file
  date: string; // YYYY-MM-DD
  time: string | null; // "HH:MM" when the source has it (UPI apps do, banks rarely)
  raw_description: string; // the narration exactly as the bank wrote it
  description: string; // cleaned merchant name, editable: "Swiggy"
  merchant_key: string; // normalised merchant used to group similar rows: "swiggy"
  reference: string | null; // UPI / NEFT reference number when present
  amount: number; // always positive
  type: TransactionType; // debit → expense, credit → income
  balance: number | null; // running balance from the statement
  category_id: number | null;
  category_source: CategorySource;
  confidence: number | null; // 0..1, only for "keyword"/"model" guesses
  reason: string | null; // "Matched your rule: contains SWIGGY"
  mode_of_purchase: ModeOfPurchase | null;
  flags: ImportRowFlag[];
  duplicate_of: number | null; // id of the existing transaction it matches
  include: boolean; // false = skipped
}

// PATCH /imports/{id}/rows: the same change applied to every listed row.
export interface ImportRowsUpdate {
  row_ids: number[];
  description?: string;
  category_id?: number;
  include?: boolean;
}

export type DateFormat = "DD/MM/YYYY" | "DD-MM-YYYY" | "DD/MM/YY" | "DD-MMM-YYYY" | "YYYY-MM-DD" | "MM/DD/YYYY";
export type ColumnRole = "date" | "description" | "amount" | "debit" | "credit" | "balance" | "reference" | "ignore";

// POST /imports/{id}/mapping: how to read a generic CSV/Excel file.
export interface ColumnMapping {
  header_row: number; // 0-based index into raw_preview
  columns: ColumnRole[]; // one role per column, by position
  date_format: DateFormat;
  // Only used with a single "amount" column.
  amount_sign: "negative_is_expense" | "negative_is_income";
  save_as: string | null; // also save as a personal template with this name
}

export interface ImportCommitResult {
  imported: number;
  skipped: number;
}

// Categorisation rules: checked on every import before any guessing.
export interface CategoryRule {
  id: number;
  pattern: string; // case-insensitive "contains" match on the raw narration
  category_id: number;
  rename_to: string | null; // optional clean description for matched rows
  match_count: number; // transactions this rule has categorised
  created_at: string;
}

export type CategoryRuleIn = Pick<CategoryRule, "pattern" | "category_id" | "rename_to">;

// GET /rules/match?text=: what an import would do with this narration.
export interface RuleMatch {
  rule: CategoryRule | null;
  category_id: number | null;
  category_source: CategorySource;
  description: string; // cleaned merchant name
}

// ---------------- Investment statement import (B-51) ----------------

export type HoldingImportMatch = "new" | "update" | "unchanged" | "missing";

export interface HoldingImportRow {
  id: number;
  name: string;
  symbol: string | null;
  isin: string | null;
  asset_type: AssetType;
  asset_class: AssetClass;
  sub_category: string | null;
  platform: string | null;
  plan: FundPlan | null;
  units: number;
  avg_buy_price: number;
  current_price: number;
  // new: not in Centsible yet · update: units/price changed · unchanged ·
  // missing: in Centsible (from an earlier import) but not in this statement.
  match: HoldingImportMatch;
  holding_id: number | null; // the existing holding for update/unchanged/missing
  previous_units: number | null; // for "update"
  include: boolean; // apply this change (for "missing": remove the holding)
}

export interface HoldingImport {
  id: number;
  source_id: string;
  file_name: string;
  statement_date: string | null; // YYYY-MM-DD "as of" date printed on the statement
  status: "ready" | "committed";
  rows: HoldingImportRow[];
  created_at: string;
  committed_at: string | null;
}

export interface HoldingImportCommitResult {
  created: number;
  updated: number;
  removed: number;
}

// ---------------- Insights (B-60 … B-64) ----------------

export type InsightSeverity = "positive" | "info" | "warning" | "critical";
export type InsightArea = "spending" | "saving" | "safety" | "debt" | "investing" | "subscriptions" | "fees";
export type MetricUnit = "pct" | "inr" | "months" | "count";

export interface Insight {
  id: string; // stable per rule + subject + period, e.g. "category_spike:1:2026-11"
  rule: string; // "category_spike"
  area: InsightArea;
  severity: InsightSeverity;
  title: string; // "Food & Dining is up 48%"
  body: string; // one or two sentences with the numbers
  metric: { value: number; unit: MetricUnit; target: number | null } | null;
  action: { label: string; to: string } | null; // in-app link, e.g. "/transactions?category_id=1"
}

export type HealthStatus = "good" | "fair" | "poor" | "unknown";
export type HealthCheckKey = "savings_rate" | "emergency_fund" | "needs_wants_savings" | "credit_cards" | "investing_rate" | "goal_pace";

export interface HealthCheck {
  key: HealthCheckKey;
  label: string; // "Savings rate"
  status: HealthStatus;
  value: number | null; // null when there isn't enough data
  unit: MetricUnit;
  target: number | null;
  summary: string; // "You kept 31% of what you earned."
  why: string; // the first principle, 1-2 sentences
  how: string; // the formula in plain words
  // Parts of the value, e.g. needs/wants/savings % for the 50/30/20 check.
  breakdown: { label: string; value: number; target: number | null }[] | null;
}

// GET /insights?month=&year=
export interface InsightsReport {
  month: number;
  year: number;
  checks: HealthCheck[];
  insights: Insight[]; // dismissed ones are left out
  generated_at: string;
}

export type Cadence = "weekly" | "monthly" | "quarterly" | "yearly";

// GET /recurring: detected from repeating merchant + similar amount + regular gaps.
export interface RecurringPayment {
  merchant_key: string;
  description: string;
  category_id: number | null;
  cadence: Cadence;
  amount: number; // latest charge
  previous_amount: number | null; // set when the price changed
  last_date: string; // YYYY-MM-DD
  next_date: string; // YYYY-MM-DD, expected
  annual_cost: number;
  occurrences: number;
}

// GET /insights/year?year=
export interface YearReview {
  year: number;
  income: number;
  expenses: number;
  savings_rate: number | null; // %
  months: CashFlowPoint[]; // 12 points, Jan..Dec
  by_category: CategorySpend[]; // expenses, largest first
  top_merchants: { description: string; amount: number; count: number }[];
  biggest_expense: Transaction | null;
  best_month: { month: string; savings_rate: number } | null; // "YYYY-MM"
  no_spend_days: number;
  subscriptions_total: number;
}

// ---------------- Advice engine (B-65 … B-73) ----------------
// How it works: docs/FEATURES.md "Track D: Smart advice". One backend service builds a
// FinancialSnapshot; small rule functions read it. The frontend never computes advice.

export type EmploymentType = "salaried" | "self_employed" | "business" | "student" | "retired" | "other";
export type RiskComfort = "low" | "medium" | "high";
export type TaxRegime = "new" | "old";

// Things the data can't tell us. GET/PUT /users/me/financial-profile
export interface FinancialProfile {
  birth_year: number | null;
  dependents: number; // people who rely on this income
  employment: EmploymentType | null;
  risk_comfort: RiskComfort | null;
  tax_regime: TaxRegime | null;
  // Months of essential spending to keep as an emergency fund. The backend defaults
  // it from `employment` (6 salaried, 9 self-employed/business) until the user sets it.
  emergency_months_target: number;
  // Expected monthly take-home; null = detect it from salary transactions.
  monthly_income_override: number | null;
  updated_at: string | null; // null until the user has saved it once
}

export type FinancialProfileIn = Omit<FinancialProfile, "updated_at">;

// The numbers every piece of advice is built from. GET /advice/snapshot?month=&year=
export interface FinancialSnapshot {
  month: number;
  year: number;
  income_monthly: number; // 3-month average take-home
  income_basis: "salary_detected" | "average" | "profile";
  expenses_monthly: number; // 3-month average
  essential_monthly: number; // 3-month average of "Essential" categories
  surplus_monthly: number; // income_monthly - expenses_monthly
  savings_rate: number | null; // %
  liquid_balance: number; // bank + cash + wallets + liquid/overnight funds
  card_dues: number; // amount owed on credit cards, positive
  investments_value: number;
  investments_by_class: Record<AssetClass, number>;
  emergency_months: number | null; // liquid_balance / essential_monthly
  recurring_monthly: number; // detected subscriptions and bills
  goals_monthly_needed: number; // sum over active goals of ₹/month needed to hit the date
  months_of_data: number; // advice is limited when this is < 3
}

export type MoveKind = "keep_buffer" | "pay_card_dues" | "emergency_fund" | "short_term_goal" | "long_term_invest" | "spend_less";

// One step of the monthly "where should my surplus go" waterfall.
export interface MoneyMove {
  step: number; // 1 = do this first
  kind: MoveKind;
  title: string; // "Clear your ICICI card bill"
  amount: number; // ₹ suggested this month
  destination: string; // "Savings account or a liquid fund"
  reason: string; // why this comes before the next step
  progress: { current: number; target: number } | null; // ₹, e.g. emergency fund so far vs target
  action: { label: string; to: string } | null;
}

// GET /advice/next-move?month=&year=
export interface NextBestMove {
  month: number;
  year: number;
  surplus: number; // money available to allocate this month
  surplus_basis: string; // "Average of Sep–Nov: ₹1,22,000 in, ₹88,000 out"
  moves: MoneyMove[]; // ordered; amounts add up to at most `surplus`
  profile_complete: boolean; // false → targets use defaults; nudge the user to fill the profile
  assumptions: string[];
}

export interface UpcomingBill {
  merchant_key: string;
  description: string;
  category_id: number | null;
  amount: number;
  due_date: string; // YYYY-MM-DD, expected
  account_id: number | null;
}

// GET /advice/forecast?month=&year=
export interface MonthForecast {
  month: number;
  year: number;
  as_of: string; // YYYY-MM-DD
  spent_so_far: number;
  projected_spend: number; // by month end
  projected_low: number; // likely range
  projected_high: number;
  budget_total: number | null; // sum of this month's budgets, if any
  income_so_far: number;
  projected_income: number;
  // Cumulative spend per day for the chart: `actual` up to today, `projected` after.
  daily: { date: string; actual: number | null; projected: number | null }[];
  by_category: { category_id: number; spent: number; projected: number; budget: number | null }[];
  upcoming: UpcomingBill[]; // next 14 days
  method: string; // "Bills still due + your usual daily spending for the days left"
}

export type WhatIfChange =
  | { kind: "cut_category"; category_id: number; pct: number } // spend pct% less in this category
  | { kind: "change_income"; pct: number } // e.g. 10 for a raise, -100 for a job loss
  | { kind: "add_sip"; amount: number } // extra ₹ invested every month
  | { kind: "sip_step_up"; pct: number } // raise all SIPs by pct% every year
  | { kind: "one_off_purchase"; amount: number; month: string }; // "YYYY-MM"

// POST /advice/what-if
export interface WhatIfRequest {
  changes: WhatIfChange[];
  horizon_months: number; // 12 … 360
}

export interface WhatIfResult {
  horizon_months: number;
  baseline: { surplus_monthly: number; savings_rate: number | null };
  scenario: { surplus_monthly: number; savings_rate: number | null };
  goals: { goal_id: number; name: string; baseline_date: string | null; scenario_date: string | null }[]; // projected completion, YYYY-MM-DD; null = not within the horizon
  emergency_months: { baseline: number | null; scenario: number | null }; // at the horizon
  invested_at_horizon: { baseline: number; scenario: number };
  // Month-by-month invested value for the chart, "YYYY-MM".
  series: { month: string; baseline: number; scenario: number }[];
  assumptions: string[]; // "Equity grows 10% a year", ...
}

// GET /budgets/suggestions?month=&year=
export interface BudgetSuggestion {
  category_id: number;
  suggested: number;
  median_3m: number; // typical monthly spend over the last 3 full months
  last_month: number;
  current_budget: number | null; // this month's budget, if one exists
  reason: string; // "Your typical month, rounded up"
}

export type AlertKind = "possible_double_charge" | "unusual_amount" | "large_new_merchant" | "fee_charged";

// GET /alerts, POST /alerts/{id}/dismiss
export interface TransactionAlert {
  id: string; // stable, e.g. "double:1234:1235"
  kind: AlertKind;
  transaction_ids: number[];
  title: string; // "Possible double charge at Swiggy"
  body: string; // "Two charges of ₹486 four minutes apart on 12 Nov."
  // Link to the flagged rows, e.g. "/transactions?search=Swiggy&date_from=2026-11-12&date_to=2026-11-12"
  action: { label: string; to: string } | null;
  created_at: string;
}
