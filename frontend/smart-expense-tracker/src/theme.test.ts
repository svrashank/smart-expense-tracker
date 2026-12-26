import { describe, expect, it } from "vitest";
import { CATEGORY_PALETTE, COLORS, OTHER_COLOR, SCHEMES, colorSchemeStyles, tint } from "./theme";

// WCAG 2 contrast ratio between two #RRGGBB colours.
function contrast(a: string, b: string) {
  const luminance = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe.each(["light", "dark"] as const)("%s scheme contrast", (name) => {
  const { tokens: t, categories, other } = SCHEMES[name];

  // Text: 4.5:1 (WCAG AA for body text). Every pair the UI actually uses.
  it.each([
    ["ink on surface", t.ink, t.surface],
    ["ink on page", t.ink, t.bg],
    ["muted on surface", t.muted, t.surface],
    ["muted on page", t.muted, t.bg],
    ["accent text on surface", t.accent, t.surface],
    ["accent text on its soft fill", t.accent, t.accentSoft],
    ["positive text on surface", t.positive, t.surface],
    ["positive text on its soft fill", t.positive, t.positiveSoft],
    ["negative text on surface", t.negative, t.surface],
    ["negative text on its soft fill", t.negative, t.negativeSoft],
    ["warning text on surface", t.warning, t.surface],
    ["warning text on its soft fill", t.warning, t.warningSoft],
    ["button and toast text on ink", t.bg, t.ink],
    ["text on a row that just landed (accent soft)", t.ink, t.accentSoft],
    ["small text on a row that just landed", t.muted, t.accentSoft],
  ])("%s ≥ 4.5:1", (_, fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });

  // Chart marks: 3:1 against the card they sit on (WCAG non-text contrast).
  it("every category colour ≥ 3:1 on the card surface", () => {
    for (const c of categories) expect(contrast(c, t.surface), c).toBeGreaterThanOrEqual(3);
  });

  it("income and spending bars ≥ 3:1 on the card surface", () => {
    expect(contrast(t.positive, t.surface)).toBeGreaterThanOrEqual(3);
    expect(contrast(t.ink, t.surface)).toBeGreaterThanOrEqual(3);
  });

  it("has a value for 'Other' and one per palette slot", () => {
    expect(other).toMatch(/^#[0-9A-F]{6}$/i);
    expect(categories).toHaveLength(CATEGORY_PALETTE.length);
  });
});

describe("tokens", () => {
  it("are CSS variables, so a scheme switch needs no re-render", () => {
    for (const value of [...Object.values(COLORS), ...CATEGORY_PALETTE, OTHER_COLOR]) {
      expect(value).toMatch(/^var\(--cs-[a-z0-9-]+\)$/);
    }
  });

  it("declares every variable in both schemes", () => {
    const used = [...Object.values(COLORS), ...CATEGORY_PALETTE, OTHER_COLOR].map((v) => v.slice(4, -1));
    const blocks = Object.values(colorSchemeStyles) as Record<string, string>[];
    expect(blocks).toHaveLength(2);
    for (const block of blocks) {
      for (const name of used) expect(block[name], name).toMatch(/^#[0-9A-F]{6}$/i);
    }
  });

  it("tint() makes a colour-mix that works on a variable", () => {
    expect(tint(COLORS.accent, 0.5)).toBe("color-mix(in srgb, var(--cs-accent) 50%, transparent)");
    expect(tint(COLORS.shadow, 0.125)).toBe("color-mix(in srgb, var(--cs-shadow) 13%, transparent)");
  });
});
