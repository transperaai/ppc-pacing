// The design system's reference lists (Design kit page, docs) match the CSS.
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ALL_TOKEN_NAMES } from "@/styles/tokens";

const css = readFileSync(path.resolve(__dirname, "../../src/styles/tokens.css"), "utf8");
const defined = new Set([...css.matchAll(/--([a-z0-9-]+):/g)].map((m) => m[1]));

describe("design tokens", () => {
  it("every documented token is defined in tokens.css", () => {
    expect(ALL_TOKEN_NAMES.filter((n) => !defined.has(n))).toEqual([]);
  });
  it("every colour has a light and a dark value", () => {
    const colourLines = css.split("\n").filter((l) => /^\s+--[a-z-]+: (#|light-dark)/.test(l));
    expect(colourLines.filter((l) => !l.includes("light-dark("))).toEqual([]);
  });
  it("components use tokens, not raw colours", () => {
    const dir = path.resolve(__dirname, "../../src/components/ui");
    const files = ["button", "forms", "display", "overlay", "table", "page-header", "trend-chart"].map((f) => readFileSync(path.join(dir, `${f}.module.css`), "utf8"));
    // White is allowed for the switch thumb only.
    expect(files.join("\n").match(/#[0-9a-fA-F]{3,6}\b/g)?.filter((h) => h.toLowerCase() !== "#fff") ?? []).toEqual([]);
  });
});
