import { expectGolden, loadTestData, testDataPath } from "@questbook/test-support";
import { readdirSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { dumpParseResult } from "./dump.ts";
import { parseFilter } from "./parser.ts";
import { renderFilter } from "./render.ts";

const dir = "filter-insight/parser";
const snippets = readdirSync(testDataPath(dir)).filter((f) => f.endsWith(".filter"));

describe.each(snippets)("%s", (file) => {
  const text = loadTestData(`${dir}/${file}`);
  const result = parseFilter(text);

  test("parse result matches golden", () => {
    expectGolden(dumpParseResult(result), `${dir}/${file.replace(/\.filter$/, ".parsed.txt")}`);
  });

  test("renders back byte-for-byte", () => {
    expect(renderFilter(result.document)).toBe(text);
  });
});
