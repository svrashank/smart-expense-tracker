// Advice engine: financial profile, snapshot, next best move, forecast, what-if,
// budget suggestions and alerts (B-65 … B-71). Endpoints: docs/SCREENS.md → "Advice
// endpoints". Shapes: ./types.ts → "Advice engine". Today these are backed by the
// rules in ./mock-advice.ts, computed from the same store as ./index.ts. To wire an
// endpoint, replace the body and keep the signature.
import * as engine from "./mock-advice";
import { ApiError } from "./errors";
import type {
  BudgetSuggestion,
  FinancialProfile,
  FinancialProfileIn,
  FinancialSnapshot,
  MonthForecast,
  NextBestMove,
  TransactionAlert,
  WhatIfRequest,
  WhatIfResult,
} from "./types";

const LATENCY_MS = 250;
const WHAT_IF_LATENCY_MS = 120; // sliders call it debounced; the real one must answer in < 100 ms

function respond<T>(value: T, latency = LATENCY_MS): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(structuredClone(value)), latency));
}

function fail(message: string, status = 400): Promise<never> {
  return new Promise((_, reject) => setTimeout(() => reject(new ApiError(message, status)), LATENCY_MS));
}

const validMonth = (month: number, year: number) =>
  Number.isInteger(month) && month >= 1 && month <= 12 && Number.isInteger(year) && year >= 2000 && year <= 2100;

// ---------------- Financial profile (B-66) ----------------

// GET /api/v1/users/me/financial-profile
export const getFinancialProfile = (): Promise<FinancialProfile> => respond(engine.getProfile());

// PUT /api/v1/users/me/financial-profile → 422 on an out-of-range field
export async function updateFinancialProfile(input: FinancialProfileIn): Promise<FinancialProfile> {
  const thisYear = new Date().getFullYear();
  const { birth_year, dependents, emergency_months_target, monthly_income_override } = input;
  if (birth_year !== null && (!Number.isInteger(birth_year) || birth_year < 1930 || birth_year > thisYear - 16))
    return fail(`Enter a birth year between 1930 and ${thisYear - 16}.`, 422);
  if (!Number.isInteger(dependents) || dependents < 0 || dependents > 20) return fail("People who rely on you must be between 0 and 20.", 422);
  if (!Number.isInteger(emergency_months_target) || emergency_months_target < 1 || emergency_months_target > 24)
    return fail("The emergency fund target must be between 1 and 24 months.", 422);
  if (monthly_income_override !== null && (!Number.isFinite(monthly_income_override) || monthly_income_override < 0))
    return fail("Monthly take-home can't be negative.", 422);
  return respond(engine.saveProfile(input));
}

// ---------------- Snapshot and next best move (B-65, B-67) ----------------

// GET /api/v1/advice/snapshot?month=&year=
export async function getSnapshot(month: number, year: number): Promise<FinancialSnapshot> {
  if (!validMonth(month, year)) return fail("Pick a valid month.", 422);
  return respond(engine.snapshot(month, year));
}

// GET /api/v1/advice/next-move?month=&year=
// The surplus waterfall in docs/FEATURES.md Track D #1. `moves` is empty with < 3 months of data.
export async function getNextMove(month: number, year: number): Promise<NextBestMove> {
  if (!validMonth(month, year)) return fail("Pick a valid month.", 422);
  return respond(engine.nextMove(month, year));
}

// ---------------- Forecast (B-68) ----------------

// GET /api/v1/advice/forecast?month=&year= → 422 for a past month
export async function getForecast(month: number, year: number): Promise<MonthForecast> {
  if (!validMonth(month, year)) return fail("Pick a valid month.", 422);
  const now = new Date();
  if (year * 12 + month < now.getFullYear() * 12 + now.getMonth() + 1) return fail("A forecast is only available for this month or later.", 422);
  return respond(engine.forecast(month, year));
}

// ---------------- What-if (B-69) ----------------

// POST /api/v1/advice/what-if. Pure calculation, nothing is saved.
export async function runWhatIf(request: WhatIfRequest): Promise<WhatIfResult> {
  const { horizon_months, changes } = request;
  if (!Number.isInteger(horizon_months) || horizon_months < 12 || horizon_months > 360) return fail("Look ahead between 1 and 30 years.", 422);
  for (const c of changes) {
    if (c.kind === "cut_category" && (c.pct < 0 || c.pct > 100)) return fail("A cut must be between 0 and 100%.", 422);
    if (c.kind === "change_income" && (c.pct < -100 || c.pct > 200)) return fail("An income change must be between −100% and +200%.", 422);
    if ((c.kind === "add_sip" || c.kind === "one_off_purchase") && (!Number.isFinite(c.amount) || c.amount < 0)) return fail("Amounts can't be negative.", 422);
    if (c.kind === "sip_step_up" && (c.pct < 0 || c.pct > 50)) return fail("A yearly step-up must be between 0 and 50%.", 422);
    if (c.kind === "one_off_purchase" && !/^\d{4}-(0[1-9]|1[0-2])$/.test(c.month)) return fail("Pick a month for the purchase.", 422);
  }
  return respond(engine.whatIf(request), WHAT_IF_LATENCY_MS);
}

// ---------------- Budget suggestions (B-70) ----------------

// GET /api/v1/budgets/suggestions?month=&year=
// Accepting a suggestion uses the normal createBudget / updateBudget calls.
export async function listBudgetSuggestions(month: number, year: number): Promise<BudgetSuggestion[]> {
  if (!validMonth(month, year)) return fail("Pick a valid month.", 422);
  return respond(engine.budgetSuggestions(month, year));
}

// ---------------- Alerts (B-71) ----------------

// GET /api/v1/alerts. Dismissed alerts are left out. Newest first.
export const listAlerts = (): Promise<TransactionAlert[]> => respond(engine.alerts());

// POST /api/v1/alerts/{id}/dismiss → 204
export async function dismissAlert(id: string): Promise<void> {
  engine.dismissedAlerts.add(id);
  return respond(undefined);
}

// DELETE /api/v1/alerts/{id}/dismiss → 204 (powers the Undo toast)
export async function restoreAlert(id: string): Promise<void> {
  engine.dismissedAlerts.delete(id);
  return respond(undefined);
}
