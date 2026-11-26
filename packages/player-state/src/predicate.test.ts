import { loadTestJson, testDataPath } from "@questbook/test-support";
import { readdirSync } from "node:fs";
import { describe, expect, test } from "vitest";
import type { StateReader } from "./playerState.ts";
import { InvalidPredicateError, predicateFromJson } from "./predicate.ts";
import { stateAssignmentsFromJson } from "./snapshot.ts";
import type { StateKey, StateValue } from "./stateKey.ts";

interface EvaluationRow {
  readonly note?: string;
  /** Name of a snapshot in testData/player-state/states, or an inline snapshot. */
  readonly state: string | unknown[];
  readonly predicate: unknown;
  readonly expected: boolean;
}

interface InvalidRow {
  readonly predicate: unknown;
  readonly path: string;
}

function snapshot(state: EvaluationRow["state"]): StateReader {
  const json =
    typeof state === "string" ? loadTestJson(`player-state/states/${state}.json`) : state;
  const values = new Map(stateAssignmentsFromJson(json).map((a) => [a.key.id, a.value]));
  return { get: <T extends StateValue>(key: StateKey<T>) => values.get(key.id) as T | undefined };
}

const tables = readdirSync(testDataPath("player-state/predicates")).filter((f) =>
  f.endsWith(".json"),
);

describe.each(tables)("%s", (table) => {
  const rows = loadTestJson<EvaluationRow[]>(`player-state/predicates/${table}`);
  const named = rows.map((row) => {
    const state = typeof row.state === "string" ? row.state : "inline state";
    return [`${row.note ?? JSON.stringify(row.predicate)} @ ${state}`, row] as const;
  });

  test.each(named)("%s", (_name, row) => {
    const predicate = predicateFromJson(row.predicate);
    expect(predicate.evaluate(snapshot(row.state))).toBe(row.expected);
  });

  test.each(named)("JSON round trip: %s", (_name, row) => {
    expect(predicateFromJson(row.predicate).toJson()).toEqual(row.predicate);
  });
});

describe("invalid predicates", () => {
  const rows = loadTestJson<InvalidRow[]>("player-state/invalid-predicates.json");
  test.each(rows.map((row) => [JSON.stringify(row.predicate), row] as const))("%s", (_, row) => {
    let error: unknown;
    try {
      predicateFromJson(row.predicate);
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(InvalidPredicateError);
    expect((error as InvalidPredicateError).path).toBe(row.path);
  });
});
