import { formatINRCompact } from "../../lib/format";
import type { MonthForecast } from "../../api/types";

// A likely range, compact on both ends: "₹58K–₹66K" (DESIGN.md §4.10 "Words").
export const formatRange = (low: number, high: number) => `${formatINRCompact(low)}–${formatINRCompact(high)}`;

// The forecast API answers 422 for a past month, so callers check before asking.
export function isPastMonth(month: number, year: number, today = new Date()) {
  return year * 12 + month < today.getFullYear() * 12 + today.getMonth() + 1;
}

export function isFutureMonth(month: number, year: number, today = new Date()) {
  return year * 12 + month > today.getFullYear() * 12 + today.getMonth() + 1;
}

// Budgets only cover some categories, so compare a budget with the projected spend of
// the categories that have one, never with all spending. `covered` is true when every
// category with projected spend has a budget, so the total can be drawn against it.
export function budgetComparison(f: MonthForecast) {
  if (f.budget_total === null) return null;
  let projected = 0;
  let unbudgeted = 0;
  for (const c of f.by_category) {
    if (c.budget !== null) projected += c.projected;
    else unbudgeted += c.projected;
  }
  return { budget: f.budget_total, projected, covered: unbudgeted < 1 };
}
