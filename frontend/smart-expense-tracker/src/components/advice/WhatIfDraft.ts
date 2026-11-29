// What the "Change something" controls hold, and how it turns into a WhatIfRequest.
// Unticked changes and changes with unfinished inputs are not sent (DESIGN.md §4.10
// feature 4). Validation messages match runWhatIf in src/api/advice.ts.
import type { WhatIfChange } from "../../api/types";
import { formatINR, monthsBetween, parseDateKey } from "../../lib/format";

export interface CutDraft {
  key: number; // stable React key for the row
  categoryId: number | "";
  pct: number; // 5 … 50
}

export interface WhatIfDraft {
  cut: boolean;
  cuts: CutDraft[];
  income: boolean;
  incomePct: number; // −100 … 50
  sip: boolean;
  sipAmount: string;
  stepUp: boolean;
  stepUpPct: number; // 0 … 20
  purchase: boolean;
  purchaseAmount: string;
  purchaseMonth: string; // "YYYY-MM"
}

export const MAX_CUTS = 3;
export const SIP_CHIPS = [2000, 5000, 10000];
export const HORIZONS = [12, 36, 60, 120, 240, 360];
export const DEFAULT_HORIZON = 60;

let cutKey = 0;
export const newCut = (categoryId: number | "" = ""): CutDraft => ({ key: ++cutKey, categoryId, pct: 20 });

// "YYYY-MM" for the month after `today`: the earliest a one-off purchase can be.
export function nextMonthKey(today = new Date()) {
  const d = new Date(today.getFullYear(), today.getMonth() + 1, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function emptyDraft(): WhatIfDraft {
  return {
    cut: false,
    cuts: [newCut()],
    income: false,
    incomePct: 10,
    sip: false,
    sipAmount: "5000",
    stepUp: false,
    stepUpPct: 10,
    purchase: false,
    purchaseAmount: "",
    purchaseMonth: nextMonthKey(),
  };
}

export const anyTicked = (d: WhatIfDraft) => d.cut || d.income || d.sip || d.stepUp || d.purchase;

export const untickAll = (d: WhatIfDraft): WhatIfDraft => ({ ...d, cut: false, income: false, sip: false, stepUp: false, purchase: false });

// Empty → null with no error (the change just isn't sent yet).
function parseMoney(raw: string): { value: number | null; error?: string } {
  const clean = raw.replace(/,/g, "").trim();
  if (!clean) return { value: null };
  const value = Number(clean);
  if (!Number.isFinite(value)) return { value: null, error: "Enter an amount in rupees." };
  if (value < 0) return { value: null, error: "Amounts can't be negative." };
  return { value };
}

export interface DraftErrors {
  sipAmount?: string;
  purchaseAmount?: string;
  purchaseMonth?: string;
}

export function draftErrors(d: WhatIfDraft): DraftErrors {
  const errors: DraftErrors = {};
  if (d.sip) errors.sipAmount = parseMoney(d.sipAmount).error;
  if (d.purchase) {
    errors.purchaseAmount = parseMoney(d.purchaseAmount).error;
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(d.purchaseMonth)) errors.purchaseMonth = "Pick a month for the purchase.";
    else if (d.purchaseMonth < nextMonthKey()) errors.purchaseMonth = "Pick next month or later.";
  }
  return errors;
}

export function buildChanges(d: WhatIfDraft): WhatIfChange[] {
  const errors = draftErrors(d);
  const changes: WhatIfChange[] = [];
  if (d.cut) {
    for (const c of d.cuts) if (c.categoryId !== "") changes.push({ kind: "cut_category", category_id: c.categoryId, pct: c.pct });
  }
  if (d.income) changes.push({ kind: "change_income", pct: d.incomePct });
  if (d.sip && !errors.sipAmount) {
    const amount = parseMoney(d.sipAmount).value;
    if (amount) changes.push({ kind: "add_sip", amount });
  }
  if (d.stepUp && d.stepUpPct > 0) changes.push({ kind: "sip_step_up", pct: d.stepUpPct });
  if (d.purchase && !errors.purchaseAmount && !errors.purchaseMonth) {
    const amount = parseMoney(d.purchaseAmount).value;
    if (amount) changes.push({ kind: "one_off_purchase", amount, month: d.purchaseMonth });
  }
  return changes;
}

// The first horizon that reaches the goal's target date (capped at 30 years).
export function horizonForGoal(targetDate: string, today = new Date()) {
  const needed = monthsBetween(today, parseDateKey(targetDate)) + 1;
  return HORIZONS.find((h) => h >= needed) ?? HORIZONS[HORIZONS.length - 1];
}

export function horizonLabel(months: number, short = false) {
  const years = Math.round(months / 12);
  if (short) return `${years} yr${years === 1 ? "" : "s"}`;
  return `${years} year${years === 1 ? "" : "s"}`;
}

// "+10% · ₹12,200 more a month", for the income slider.
export function incomeLabel(pct: number, incomeMonthly: number | null) {
  if (pct === 0) return "No change";
  const rupees = incomeMonthly === null ? null : Math.round((Math.abs(pct) / 100) * incomeMonthly);
  const head = pct === -100 ? "Job loss" : `${pct > 0 ? "+" : "−"}${Math.abs(pct)}%`;
  if (rupees === null) return head;
  return `${head} · ${formatINR(rupees)} ${pct > 0 ? "more" : "less"} a month`;
}

// "YYYY-MM" → "Mar 2027"
export const formatMonthYear = (key: string) =>
  parseDateKey(`${key.slice(0, 7)}-01`).toLocaleDateString("en-IN", { month: "short", year: "numeric" });
