import { describe, expect, it } from "vitest";
import { DURATION, EASE, rollAt, transition } from "./motion";

describe("rollAt", () => {
  const frames = Array.from({ length: 40 }, (_, i) => i * 16 - 32); // the first two are before the start

  it.each([
    ["down", 569_398, 568_147.5],
    ["up", 0, 1_20_000],
    ["below zero", 500, -500],
  ])("rolls %s without ever going the other way", (_, from, to) => {
    const values = frames.map((ms) => rollAt(from, to, ms));
    expect(values[0]).toBe(from);
    expect(values.at(-1)).toBe(to);
    const sign = Math.sign(to - from);
    for (let i = 1; i < values.length; i++) expect((values[i] - values[i - 1]) * sign, `frame ${i}`).toBeGreaterThanOrEqual(0);
  });

  it("ends exactly on the target, whatever the decimals", () => {
    expect(rollAt(0.1, 0.3, DURATION.settle)).toBe(0.3);
    expect(rollAt(0.1, 0.3, 10_000)).toBe(0.3);
  });
});

it("transition() writes each property out at one speed and the one curve", () => {
  expect(transition("opacity, transform", DURATION.move)).toBe(`opacity 220ms ${EASE}, transform 220ms ${EASE}`);
  expect(transition("color")).toBe(`color ${DURATION.quick}ms ${EASE}`);
});
