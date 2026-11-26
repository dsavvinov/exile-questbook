import { expect, test } from "vitest";
import { loadTestData } from "./testData.ts";

test("NeverSink filters load with CRLF line endings intact", () => {
  const filter = loadTestData("filters/neversink-8.21.1/1-regular.filter");
  expect(filter).toContain("NeverSink's Indepth Loot Filter");
  expect(filter).toContain("\r\n");
});
