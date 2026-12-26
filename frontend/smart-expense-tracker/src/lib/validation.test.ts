import { describe, expect, it } from "vitest";
import { ApiError } from "../api/errors";
import { parseAmount, required } from "./validation";

describe("parseAmount", () => {
  it("accepts commas the way people type Indian amounts", () => {
    expect(parseAmount("1,24,500")).toBe(124500);
    expect(parseAmount("1250.50")).toBe(1250.5);
  });

  it("rejects zero, negatives, blanks and text with a message the form can show", () => {
    for (const raw of ["0", "-5", "", "  ", "abc", "12abc"]) {
      expect(() => parseAmount(raw)).toThrow(ApiError);
    }
    expect(() => parseAmount("0", "the amount owed")).toThrow("Enter the amount owed greater than zero.");
  });

  it("allows zero (but not negatives) when asked, e.g. an opening balance", () => {
    expect(parseAmount("0", "a balance", { allowZero: true })).toBe(0);
    expect(() => parseAmount("-1", "a balance", { allowZero: true })).toThrow("Enter a balance.");
  });

  it("rejects more than 2 decimal places, since the backend stores paise", () => {
    expect(() => parseAmount("10.005")).toThrow("Amounts can have at most 2 decimal places.");
  });

  it("accepts every amount in paise, including ones floating point can't hold exactly", () => {
    for (let paise = 1; paise <= 2000; paise++) {
      const text = (paise / 100).toFixed(2);
      expect(parseAmount(text)).toBe(Number(text));
    }
  });

  it("throws a 422 so the dialog treats it like a server validation error", () => {
    try {
      parseAmount("");
      expect.unreachable();
    } catch (e) {
      expect((e as ApiError).status).toBe(422);
    }
  });
});

describe("required", () => {
  it("returns the trimmed value", () => {
    expect(required("  HDFC Savings ", "Name it.")).toBe("HDFC Savings");
  });

  it("treats whitespace-only as empty", () => {
    expect(() => required("   ", "Give the account a name.")).toThrow("Give the account a name.");
  });
});
