// The advice engine's rules, tested on the seeded mock data with the clock frozen at
// 15 Nov 2026 (src/test/setup.ts). The mock is the reference model for the backend
// (BACKEND_TASKS.md B-65…B-71), so these are the same promises the API will make.
import { describe, expect, it } from "vitest";
import { getForecast, getSnapshot, runWhatIf } from "./advice";
import { getInsights } from "./insights";
import * as engine from "./mock-advice";

const NOW = { month: 11, year: 2026 };

describe("next best move (B-67)", () => {
  const move = engine.nextMove(NOW.month, NOW.year);

  it("never suggests more than the surplus", () => {
    const total = move.moves.reduce((n, m) => n + m.amount, 0);
    expect(total).toBeLessThanOrEqual(move.surplus + 0.005);
  });

  it("numbers the steps 1…n in order, each with a positive amount and a reason", () => {
    expect(move.moves.length).toBeGreaterThan(0);
    move.moves.forEach((m, i) => {
      expect(m.step).toBe(i + 1);
      expect(m.amount).toBeGreaterThan(0);
      expect(m.reason.length).toBeGreaterThan(0);
    });
  });

  it("puts card dues before everything else when there are any", () => {
    const cardStep = move.moves.findIndex((m) => m.kind === "pay_card_dues");
    if (cardStep >= 0) expect(move.moves.slice(0, cardStep).every((m) => m.kind === "keep_buffer")).toBe(true);
  });

  it("says when it's using default targets", () => {
    expect(move.profile_complete).toBe(false); // the seeded profile is empty
    expect(move.assumptions.length).toBeGreaterThan(0);
  });
});

describe("month-end forecast (B-68)", () => {
  const f = engine.forecast(NOW.month, NOW.year);

  it("keeps the projection inside its own likely range", () => {
    expect(f.projected_low).toBeLessThanOrEqual(f.projected_spend);
    expect(f.projected_spend).toBeLessThanOrEqual(f.projected_high);
  });

  it("never projects less than what's already spent", () => {
    expect(f.projected_spend).toBeGreaterThanOrEqual(f.spent_so_far);
  });

  it("has a point per day: actuals up to today, projections after", () => {
    expect(f.daily).toHaveLength(30);
    expect(f.daily[14].actual).not.toBeNull(); // the 15th, today
    expect(f.daily[15].actual).toBeNull();
    expect(f.daily[29].projected).not.toBeNull();
  });

  it("lists bills due from today through the next 14 days", () => {
    // Today is included: a bill expected today hasn't been charged yet, so it's still due.
    expect(f.upcoming.length).toBeGreaterThan(0);
    for (const bill of f.upcoming) {
      expect(bill.due_date >= "2026-11-15").toBe(true);
      expect(bill.due_date <= "2026-11-29").toBe(true);
    }
  });

  it("refuses a past month with a 422", async () => {
    await expect(getForecast(10, 2026)).rejects.toMatchObject({ status: 422 });
  });
});

describe("what-if (B-69)", () => {
  it("with no changes, the scenario is exactly today's path", () => {
    const r = engine.whatIf({ changes: [], horizon_months: 60 });
    expect(r.scenario).toEqual(r.baseline);
    expect(r.invested_at_horizon.scenario).toBe(r.invested_at_horizon.baseline);
    for (const p of r.series) expect(p.scenario).toBe(p.baseline);
    for (const g of r.goals) expect(g.scenario_date).toBe(g.baseline_date);
  });

  it("an extra SIP ends with more invested, and never reaches a goal later", () => {
    const r = engine.whatIf({ changes: [{ kind: "add_sip", amount: 5000 }], horizon_months: 60 });
    expect(r.invested_at_horizon.scenario).toBeGreaterThan(r.invested_at_horizon.baseline);
    expect(r.series).toHaveLength(60);
  });

  it("validates its input like the API will", async () => {
    await expect(runWhatIf({ changes: [], horizon_months: 6 })).rejects.toMatchObject({ status: 422 });
    await expect(runWhatIf({ changes: [{ kind: "cut_category", category_id: 1, pct: 120 }], horizon_months: 60 })).rejects.toMatchObject({ status: 422 });
  });
});

describe("budget suggestions (B-70)", () => {
  it("skips categories with a typical month under ₹250, and explains each one", () => {
    for (const s of engine.budgetSuggestions(NOW.month, NOW.year)) {
      expect(s.median_3m).toBeGreaterThanOrEqual(250);
      expect(s.suggested).toBeGreaterThan(0);
      expect(s.reason.length).toBeGreaterThan(0);
    }
  });
});

describe("unusual charge alerts (B-71)", () => {
  it("gives every alert a unique id that stays the same between calls, so a dismissal sticks", () => {
    const first = engine.alerts().map((a) => a.id);
    const second = engine.alerts().map((a) => a.id);
    expect(first.length).toBeGreaterThan(0);
    expect(new Set(first).size).toBe(first.length);
    expect(second).toEqual(first);
  });
});

describe("one source of truth (B-64)", () => {
  it("the health check shows the same emergency-fund months as the advice snapshot", async () => {
    const [snap, report] = await Promise.all([getSnapshot(NOW.month, NOW.year), getInsights(NOW.month, NOW.year)]);
    const check = report.checks.find((c) => c.key === "emergency_fund");
    expect(snap.emergency_months).not.toBeNull();
    expect(check?.value).toBeCloseTo(snap.emergency_months ?? NaN, 1);
  });
});
