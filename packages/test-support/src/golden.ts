import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { testDataRoot } from "./testData.ts";

export type ExpectGolden = (actual: string, relativePath: string) => void;

/**
 * Golden-file check, repo-wide rule: the actual output is ALWAYS written to the golden file,
 * and the check fails if the file was missing or its content differed. Review happens via VCS.
 */
export function createExpectGolden(rootDir: string): ExpectGolden {
  return (actual, relativePath) => {
    const path = join(rootDir, relativePath);
    const previous = existsSync(path) ? readFileSync(path, "utf8") : undefined;
    if (previous === actual) return;

    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, actual, "utf8");

    if (previous === undefined) {
      throw new Error(
        `Golden file ${relativePath} did not exist; it has been created. Review and commit it.`,
      );
    }
    throw new Error(
      `Golden file ${relativePath} differed from the actual output and has been overwritten. ` +
        `Review the change with git diff.\n${describeFirstDifference(previous, actual)}`,
    );
  };
}

/** Compares against and updates golden files under `testData/`. */
export const expectGolden: ExpectGolden = createExpectGolden(testDataRoot);

function describeFirstDifference(expected: string, actual: string): string {
  const expectedLines = expected.split("\n");
  const actualLines = actual.split("\n");
  const length = Math.max(expectedLines.length, actualLines.length);
  for (let i = 0; i < length; i++) {
    if (expectedLines[i] !== actualLines[i]) {
      return [
        `First difference at line ${i + 1}:`,
        `  golden: ${JSON.stringify(expectedLines[i] ?? "<end of file>")}`,
        `  actual: ${JSON.stringify(actualLines[i] ?? "<end of file>")}`,
      ].join("\n");
    }
  }
  return "Contents differ.";
}
