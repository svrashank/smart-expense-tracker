import { describe, expect, it } from "vitest";
import { roundTicks } from "./chart";
import { formatINRCompact } from "../lib/format";

// "₹1.5L" back to 150000.
const UNITS: Record<string, number> = { "": 1, K: 1e3, L: 1e5, Cr: 1e7 };
function amount(label: string) {
  const [, digits, unit] = label.match(/^₹([\d.,]+)(K|L|Cr)?$/)!;
  return Number(digits.replaceAll(",", "")) * UNITS[unit ?? ""];
}

describe("roundTicks", () => {
  it.each([
    [134_000, [0, 50_000, 100_000, 150_000]],
    [70_780, [0, 20_000, 40_000, 60_000, 80_000]],
    [100_000, [0, 25_000, 50_000, 75_000, 100_000]],
    [0, [0]],
  ])("₹%i", (max, ticks) => expect(roundTicks(max)).toEqual(ticks));

  it("labels are exact and the top line clears the data, from ₹1,000 to ₹50 crore", () => {
    for (let max = 1000; max < 5e8; max = Math.ceil(max * 1.07)) {
      const ticks = roundTicks(max);
      expect(ticks.length, `${max}`).toBeLessThanOrEqual(5);
      expect(ticks[ticks.length - 1]).toBeGreaterThanOrEqual(max);
      for (const tick of ticks) expect(amount(formatINRCompact(tick)), `${tick} is labelled ${formatINRCompact(tick)}`).toBeCloseTo(tick, 6);
    }
  });
});
