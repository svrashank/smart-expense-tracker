import { describe, expect, it } from "vitest";
import type { Holding } from "../../api/types";
import { sumFigures, weightedXirr, withFigures } from "./figures";

const holding = (over: Partial<Holding>): Holding => ({
  id: 1,
  name: "Fund",
  symbol: null,
  isin: null,
  asset_type: "mutual_fund",
  asset_class: "equity",
  sub_category: null,
  platform: null,
  plan: "direct",
  units: 100,
  avg_buy_price: 10,
  current_price: 12,
  source: "manual",
  xirr: null,
  updated_at: "2026-11-15T12:00:00+05:30",
  ...over,
});

describe("withFigures / sumFigures", () => {
  it("computes invested, value and gain from units and prices", () => {
    const row = withFigures(holding({ units: 100, avg_buy_price: 10, current_price: 12 }));
    expect(row).toMatchObject({ invested: 1000, value: 1200, gain: 200, gainPct: 20 });
  });

  it("doesn't divide by zero for a holding with no cost (e.g. a gift)", () => {
    expect(withFigures(holding({ avg_buy_price: 0 })).gainPct).toBe(0);
  });

  it("totals the portfolio from the parts, not by averaging percentages", () => {
    const rows = [withFigures(holding({ units: 100, avg_buy_price: 10, current_price: 20 })), withFigures(holding({ units: 900, avg_buy_price: 10, current_price: 10 }))];
    // +100% on ₹1,000 and 0% on ₹9,000 is +10% overall, not the +50% average.
    expect(sumFigures(rows)).toMatchObject({ invested: 10000, value: 11000, gainPct: 10 });
  });
});

describe("weightedXirr", () => {
  it("weights each holding's XIRR by its current value", () => {
    const rows = [withFigures(holding({ units: 300, current_price: 10, xirr: 10 })), withFigures(holding({ units: 100, current_price: 10, xirr: 20 }))];
    expect(weightedXirr(rows).xirr).toBeCloseTo(12.5);
  });

  it("leaves out holdings without a history and says how many it covers", () => {
    const rows = [withFigures(holding({ xirr: 14 })), withFigures(holding({ xirr: null }))];
    const result = weightedXirr(rows);
    expect(result.xirr).toBeCloseTo(14);
    expect(result.count).toBe(1);
  });

  it("is null when no holding has an XIRR", () => {
    expect(weightedXirr([withFigures(holding({ xirr: null }))]).xirr).toBeNull();
    expect(weightedXirr([]).xirr).toBeNull();
  });
});
