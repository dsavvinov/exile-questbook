import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

/** Absolute path of the repository's `testData/` directory. */
export const testDataRoot: string = fileURLToPath(new URL("../../../testData/", import.meta.url));

/** Absolute path of a file inside `testData/`. */
export function testDataPath(relativePath: string): string {
  return join(testDataRoot, relativePath);
}

/** Reads a `testData/` file as UTF-8, preserving its bytes exactly (line endings, BOM). */
export function loadTestData(relativePath: string): string {
  return readFileSync(testDataPath(relativePath), "utf8");
}

/** Reads and parses a JSON file from `testData/`. The type parameter is trusted, not checked. */
export function loadTestJson<T>(relativePath: string): T {
  return JSON.parse(loadTestData(relativePath)) as T;
}
