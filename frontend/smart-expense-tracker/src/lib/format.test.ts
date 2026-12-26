import { describe, expect, it } from "vitest";
import { formatINR, formatINRCompact, formatPct, formatRupees, monthsBetween, parseDateKey, toDateKey } from "./format";

describe("formatINR", () => {
  it("groups digits the Indian way (lakh, crore)", () => {
    expect(formatINR(124500)).toBe("₹1,24,500");
    expect(formatINR(12345678)).toBe("₹1,23,45,678");
  });

  it("shows whole rupees or exactly two decimals, never one", () => {
    expect(formatINR(1250.5)).toBe("₹1,250.50");
    expect(formatINR(1250.05)).toBe("₹1,250.05");
    expect(formatINR(1250)).toBe("₹1,250");
    expect(formatINR(99.999)).toBe("₹100");
  });

  it("uses a real minus sign (U+2212), not a hyphen, for negatives", () => {
    expect(formatINR(-480)).toBe("−₹480");
  });

  it("adds + / − only when asked, and nothing for zero", () => {
    expect(formatINR(2149, { sign: true })).toBe("+₹2,149");
    expect(formatINR(-2149, { sign: true })).toBe("−₹2,149");
    expect(formatINR(0, { sign: true })).toBe("₹0");
    expect(formatINR(-0.001, { sign: true })).toBe("₹0");
  });

  it("formatRupees rounds to whole rupees for headline numbers", () => {
    expect(formatRupees(41935.6)).toBe("₹41,936");
  });
});

describe("formatINRCompact", () => {
  it("uses lakh and crore abbreviations for axis ticks", () => {
    expect(formatINRCompact(150000)).toBe("₹1.5L");
    expect(formatINRCompact(45000)).toBe("₹45K");
    expect(formatINRCompact(23000000)).toBe("₹2.3Cr");
  });
});

describe("formatPct", () => {
  it("shows one decimal, with a sign only when asked", () => {
    expect(formatPct(13.44)).toBe("13.4%");
    expect(formatPct(13.44, { sign: true })).toBe("+13.4%");
    expect(formatPct(-8)).toBe("−8.0%");
  });
});

describe("date keys", () => {
  it("parses YYYY-MM-DD as a local date, not UTC midnight", () => {
    // new Date("2026-11-01") would be 05:30 IST; a local parse is midnight.
    const d = parseDateKey("2026-11-01");
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()]).toEqual([2026, 10, 1, 0]);
  });

  it("round-trips through toDateKey", () => {
    for (const key of ["2026-01-31", "2026-02-28", "2028-02-29", "2026-12-01"]) {
      expect(toDateKey(parseDateKey(key))).toBe(key);
    }
  });

  it("runs in India time (vitest.config.ts pins TZ), whatever the machine's zone", () => {
    expect(new Date().getTimezoneOffset()).toBe(-330);
  });

  it("uses the local calendar day, not the UTC one, just after midnight", () => {
    // 00:30 IST on 1 Nov is still 31 Oct in UTC. The app must say 1 Nov.
    expect(toDateKey(new Date("2026-11-01T00:30:00+05:30"))).toBe("2026-11-01");
  });

  it("counts whole calendar months between dates", () => {
    expect(monthsBetween(parseDateKey("2026-11-30"), parseDateKey("2027-01-01"))).toBe(2);
    expect(monthsBetween(parseDateKey("2026-11-01"), parseDateKey("2026-11-30"))).toBe(0);
  });
});
