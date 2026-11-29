// Insights, recurring payments, year in review and allocation targets (B-60 … B-64).
// Endpoints and shapes: docs/SCREENS.md and ./types.ts. Today these are backed by
// the rules in ./mock-insights.ts, computed from the same store as ./index.ts. To
// wire an endpoint, replace the body and keep the signature.
import * as engine from "./mock-insights";
import * as advice from "./mock-advice";
import { ApiError } from "./errors";
import type { AllocationTarget, AssetClass, InsightsReport, RecurringPayment, YearReview } from "./types";

const LATENCY_MS = 250;

function respond<T>(value: T): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(structuredClone(value)), LATENCY_MS));
}

function fail(message: string, status = 400): Promise<never> {
  return new Promise((_, reject) => setTimeout(() => reject(new ApiError(message, status)), LATENCY_MS));
}

// GET /api/v1/insights?month=&year=
// Health checklist plus insight cards for one month. Dismissed cards are left out.
export async function getInsights(month: number, year: number): Promise<InsightsReport> {
  if (!Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(year)) return fail("Pick a valid month.", 422);
  const snap = advice.snapshot(month, year);
  return respond(engine.insightsReport(month, year, { liquid: snap.liquid_balance, essential: snap.essential_monthly }));
}

// POST /api/v1/insights/{id}/dismiss → 204
export async function dismissInsight(id: string): Promise<void> {
  engine.dismissed.add(id);
  return respond(undefined);
}

// DELETE /api/v1/insights/{id}/dismiss → 204 (powers the Undo toast)
export async function restoreInsight(id: string): Promise<void> {
  engine.dismissed.delete(id);
  return respond(undefined);
}

// GET /api/v1/recurring
// Same merchant, similar amount (±15%), regular gaps, at least 3 times. Largest first.
export const listRecurring = (): Promise<RecurringPayment[]> => respond(engine.recurringPayments());

// GET /api/v1/insights/year?year=
export async function getYearReview(year: number): Promise<YearReview> {
  if (!Number.isInteger(year) || year < 2000 || year > 2100) return fail("Pick a valid year.", 422);
  return respond(engine.yearReview(year));
}

// GET /api/v1/portfolio/target (defaults to 60 equity / 30 debt / 10 gold)
export const getAllocationTarget = (): Promise<AllocationTarget> => respond(engine.portfolio.target);

// PUT /api/v1/portfolio/target → 422 unless the values sum to 100
export async function setAllocationTarget(target: AllocationTarget): Promise<AllocationTarget> {
  const classes = Object.keys(engine.portfolio.target) as AssetClass[];
  const values = classes.map((c) => target[c] ?? 0);
  if (values.some((v) => !Number.isFinite(v) || v < 0 || v > 100)) return fail("Each target must be between 0 and 100%.", 422);
  const total = values.reduce((a, b) => a + b, 0);
  if (Math.abs(total - 100) > 0.01) return fail(`Your targets add up to ${Math.round(total * 10) / 10}%. They need to add up to 100%.`, 422);
  engine.portfolio.target = Object.fromEntries(classes.map((c, i) => [c, values[i]])) as AllocationTarget;
  return respond(engine.portfolio.target);
}
