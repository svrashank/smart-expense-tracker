import { describe, expect, it } from "vitest";
import type { Category } from "../api/types";
import { CATEGORY_PALETTE, COLORS, OTHER_COLOR } from "../theme";
import { categoryColors } from "./categories";

const expense = (id: number): Category => ({ id, name: `E${id}`, type: "expense", necessity: null });
const income = (id: number): Category => ({ id, name: `I${id}`, type: "income", necessity: null });

describe("categoryColors", () => {
  it("assigns palette slots in id order, whatever order the list arrives in", () => {
    // GET /categories sorts by name, so the input order changes when a category is
    // renamed. The colour must not.
    const a = categoryColors([expense(3), expense(1), expense(2)]);
    const b = categoryColors([expense(1), expense(2), expense(3)]);
    expect(a).toEqual(b);
    expect(a.get(1)).toBe(CATEGORY_PALETTE[0]);
    expect(a.get(3)).toBe(CATEGORY_PALETTE[2]);
  });

  it("gives every income category the colour of money coming in", () => {
    const colors = categoryColors([income(9), income(10), expense(1)]);
    expect(colors.get(9)).toBe(COLORS.positive);
    expect(colors.get(10)).toBe(COLORS.positive);
    expect(colors.get(1)).toBe(CATEGORY_PALETTE[0]);
  });

  it("folds categories past the last slot into the neutral, never a new hue", () => {
    const many = Array.from({ length: CATEGORY_PALETTE.length + 2 }, (_, i) => expense(i + 1));
    const colors = categoryColors(many);
    expect(colors.get(CATEGORY_PALETTE.length + 1)).toBe(OTHER_COLOR);
    expect(colors.get(CATEGORY_PALETTE.length + 2)).toBe(OTHER_COLOR);
  });

  it("keeps a category's colour when another one is deleted after it", () => {
    const before = categoryColors([expense(1), expense(2), expense(3)]);
    const after = categoryColors([expense(1), expense(2)]);
    expect(after.get(2)).toBe(before.get(2));
  });
});
