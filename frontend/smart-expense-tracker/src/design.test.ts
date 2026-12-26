/// <reference types="vite/client" />
import { describe, expect, it } from "vitest";
import { DURATION, EASE, GRACE, LANDED } from "./lib/motion";
import { ICON_SCALE, TYPE_SCALE } from "./theme";

// Keeps the app looking like one app as it grows. These read the source itself, and a
// failure names the file and line that broke a rule. The reasons are in docs/DESIGN.md.

const sources = import.meta.glob<string>(["./**/*.{ts,tsx}", "!./**/*.test.ts", "!./api/**"], { query: "?raw", import: "default", eager: true });
const css = Object.values(import.meta.glob<string>("./index.css", { query: "?raw", import: "default", eager: true }))[0];

// Every line of code that matches, as "file:line  code". Comments don't count.
function find(pattern: RegExp, except: string[] = []) {
  return Object.entries(sources)
    .filter(([file]) => !except.includes(file))
    .flatMap(([file, text]) =>
      text.split("\n").flatMap((line, i) => (pattern.test(line.replace(/(^|\s)\/\/.*/, "")) ? [`${file}:${i + 1}  ${line.trim()}`] : []))
    );
}

// Every font size in the source, and whether it's set on an icon or on text.
function fontSizes() {
  return Object.entries(sources).flatMap(([file, text]) =>
    [...text.matchAll(/fontSize(?:=\{|:)\s*(\{[^}]*\}|[^,}\n]+)/g)].flatMap((match) => {
      const before = text.slice(0, match.index);
      const tag = before.slice(before.lastIndexOf("<")); // the element it's written on, unless that one is closed already
      const icon = /^<\w*Icon\b(?!.*\/>)/s.test(tag) || /svg": \{ $/.test(before);
      // "size < 36 ? 12 : 14" chooses between 12 and 14; the 36 isn't a font size.
      const sizes = match[1].replace(/[<>/]=?\s*\d+/g, "").match(/\d+(\.\d+)?/g) ?? [];
      return sizes.map((size) => ({ size: Number(size), icon, at: `${file}:${before.split("\n").length}  ${match[0]}` }));
    })
  );
}

it("reads the source", () => {
  expect(Object.keys(sources).length).toBeGreaterThan(80);
  expect(css).toContain("@keyframes cs-fade");
});

describe("type", () => {
  it("text uses the seven sizes", () => {
    const text = fontSizes().filter((f) => !f.icon);
    expect(text.length).toBeGreaterThan(200);
    expect(text.filter((f) => !(TYPE_SCALE as readonly number[]).includes(f.size)).map((f) => f.at)).toEqual([]);
  });

  it("icons use the five sizes", () => {
    const icons = fontSizes().filter((f) => f.icon);
    expect(icons.length).toBeGreaterThan(20);
    expect(icons.filter((f) => !(ICON_SCALE as readonly number[]).includes(f.size)).map((f) => f.at)).toEqual([]);
  });

  it("doesn't bring back MUI's own text sizes", () => {
    expect(find(/variant="(h[1-6]|subtitle[12]|body[12]|caption|overline)"/)).toEqual([]);
  });

  it("never shouts in capitals", () => {
    expect(find(/uppercase/)).toEqual([]);
  });

  it("links don't end in an arrow", () => {
    expect(find(/\w\s*→\s*(["'`<]|$)/)).toEqual([]);
  });
});

describe("colour", () => {
  it("comes from the tokens in theme.ts", () => {
    expect(find(/["'`\s]#[0-9a-f]{3,8}["'`\s;]|\b(rgba?|hsla?)\(/i, ["./theme.ts"])).toEqual([]);
  });
});

describe("motion", () => {
  it("uses the durations in lib/motion.ts, not its own", () => {
    expect(find(/(transition|animation|delay|duration)\w*["']?\s*[:=(].*\b\d*\.?\d+m?s\b/i).filter((at) => !at.includes('"0ms"'))).toEqual([]);
  });

  it("names what it moves (never `transition: all`)", () => {
    expect(find(/transition.*["'`(]all\b/)).toEqual([]);
  });

  it("has all its keyframes in index.css, and nothing loops", () => {
    expect(find(/keyframes|\binfinite\b/)).toEqual([]);
    expect(css).not.toMatch(/\binfinite\b/);
  });

  it("never grows or zooms things in", () => {
    expect(find(/\b(Zoom|Grow)\b/)).toEqual([]);
  });

  it("index.css has the same speeds and curve as lib/motion.ts", () => {
    const speeds = new Set([...css.matchAll(/(\d+)ms/g)].map((m) => Number(m[1])));
    const allowed = [DURATION.quick, DURATION.move, GRACE, LANDED, 1]; // 1ms: "no transition", for reduced motion
    expect([...speeds].filter((ms) => !allowed.includes(ms))).toEqual([]);
    expect(new Set(css.match(/cubic-bezier\([^)]*\)/g))).toEqual(new Set([EASE]));
  });
});
