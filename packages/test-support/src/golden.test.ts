import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, expect, test } from "vitest";
import { createExpectGolden, type ExpectGolden } from "./golden.ts";

let root: string;
let expectGolden: ExpectGolden;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "golden-"));
  expectGolden = createExpectGolden(root);
});

test("missing golden is created and the check fails", () => {
  expect(() => expectGolden("hello\r\n", "a/b.txt")).toThrow(/did not exist/);
  expect(readFileSync(join(root, "a/b.txt"), "utf8")).toBe("hello\r\n");
});

test("identical golden passes", () => {
  writeFileSync(join(root, "same.txt"), "x\r\ny");
  expect(() => expectGolden("x\r\ny", "same.txt")).not.toThrow();
});

test("different golden is overwritten and the check fails", () => {
  writeFileSync(join(root, "diff.txt"), "line1\nold\n");
  expect(() => expectGolden("line1\nnew\n", "diff.txt")).toThrow(/line 2/);
  expect(readFileSync(join(root, "diff.txt"), "utf8")).toBe("line1\nnew\n");
});

test("line-ending-only difference is detected", () => {
  writeFileSync(join(root, "eol.txt"), "a\nb");
  expect(() => expectGolden("a\r\nb", "eol.txt")).toThrow(/differed/);
});
