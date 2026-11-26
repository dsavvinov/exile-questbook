import { loadTestData } from "@questbook/test-support";
import { describe, expect, test } from "vitest";
import { parseFilter } from "./parser.ts";
import { renderFilter } from "./render.ts";

const filters = [
  "0-soft",
  "1-regular",
  "2-semi-strict",
  "3-strict",
  "4-very-strict",
  "5-uber-strict",
  "6-uber-plus-strict",
];

describe.each(filters)("NeverSink 8.21.1 %s", (name) => {
  const text = loadTestData(`filters/neversink-8.21.1/${name}.filter`);
  const { document, diagnostics } = parseFilter(text);

  test("parses without diagnostics", () => {
    expect(diagnostics).toEqual([]);
  });

  test("renders back byte-for-byte", () => {
    expect(renderFilter(document) === text).toBe(true); // avoid a 540KB diff on failure
  });

  test("finds every block", () => {
    const headerLines = text.match(/^(Show|Hide|Minimal)\b/gm) ?? [];
    const blocks = document.items.filter((item) => item.kind === "block");
    expect(blocks.length).toBe(headerLines.length);
  });
});
