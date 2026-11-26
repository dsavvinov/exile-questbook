import { loadTestJson } from "@questbook/test-support";
import { describe, expect, test } from "vitest";
import { loadBundledPresets, presetFromJson } from "./loader.ts";
import { InvalidPresetError } from "./preset.ts";

describe("bundled presets", () => {
  const presets = loadBundledPresets();

  test("all load and validate", () => {
    expect(presets.map((p) => p.id)).toEqual([
      "hide-offerings-when-stocked",
      "highlight-offerings",
    ]);
  });

  test("ids are unique", () => {
    const ids = presets.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

interface InvalidDefinition {
  readonly case: string;
  readonly preset: unknown;
  readonly blocks: string;
  readonly reason: string;
}

describe("invalid preset definitions", () => {
  const rows = loadTestJson<InvalidDefinition[]>("presets/invalid-definitions.json");

  test.each(rows.map((row) => [row.case, row] as const))("%s", (_, row) => {
    expect(() => presetFromJson(row.preset, row.blocks)).toThrow(InvalidPresetError);
    expect(() => presetFromJson(row.preset, row.blocks)).toThrow(row.reason);
  });
});
