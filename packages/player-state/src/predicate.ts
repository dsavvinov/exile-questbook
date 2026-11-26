import type { StateReader } from "./playerState.ts";
import {
  FlagStateKey,
  InvalidStateKeyError,
  NumberStateKey,
  stateKeyFromJson,
  type StateKey,
  type StateValue,
} from "./stateKey.ts";

/**
 * A condition on player state. Presets store predicates as JSON (see `predicateFromJson`);
 * in code they are these classes.
 *
 * A condition on a state that has no value is false; use `Exists` to test for a value.
 */
export abstract class PlayerPredicate {
  abstract evaluate(state: StateReader): boolean;
  abstract toJson(): unknown;
}

export const comparisonOperators = ["==", "!=", "<", "<=", ">", ">="] as const;
export type ComparisonOperator = (typeof comparisonOperators)[number];

/** Compares a number state with a constant, e.g. offerings in stash >= 3. */
export class Comparison extends PlayerPredicate {
  constructor(
    readonly key: StateKey<number>,
    readonly operator: ComparisonOperator,
    readonly value: number,
  ) {
    super();
  }

  evaluate(state: StateReader): boolean {
    const actual = state.get(this.key);
    if (actual === undefined) return false;
    switch (this.operator) {
      case "==":
        return actual === this.value;
      case "!=":
        return actual !== this.value;
      case "<":
        return actual < this.value;
      case "<=":
        return actual <= this.value;
      case ">":
        return actual > this.value;
      case ">=":
        return actual >= this.value;
    }
  }

  toJson(): unknown {
    return { op: this.operator, state: this.key.toJson(), value: this.value };
  }
}

/** A flag state has the given value. */
export class FlagIs extends PlayerPredicate {
  constructor(
    readonly key: StateKey<boolean>,
    readonly value: boolean,
  ) {
    super();
  }

  evaluate(state: StateReader): boolean {
    const actual = state.get(this.key);
    return actual !== undefined && actual === this.value;
  }

  toJson(): unknown {
    return { op: "is", state: this.key.toJson(), value: this.value };
  }
}

/** The state has a value. */
export class Exists extends PlayerPredicate {
  constructor(readonly key: StateKey<StateValue>) {
    super();
  }

  evaluate(state: StateReader): boolean {
    return state.get(this.key) !== undefined;
  }

  toJson(): unknown {
    return { op: "exists", state: this.key.toJson() };
  }
}

export class And extends PlayerPredicate {
  readonly predicates: readonly PlayerPredicate[];

  constructor(...predicates: PlayerPredicate[]) {
    super();
    if (predicates.length === 0) throw new Error("And needs at least one predicate");
    this.predicates = predicates;
  }

  evaluate(state: StateReader): boolean {
    return this.predicates.every((p) => p.evaluate(state));
  }

  toJson(): unknown {
    return { op: "and", args: this.predicates.map((p) => p.toJson()) };
  }
}

export class Or extends PlayerPredicate {
  readonly predicates: readonly PlayerPredicate[];

  constructor(...predicates: PlayerPredicate[]) {
    super();
    if (predicates.length === 0) throw new Error("Or needs at least one predicate");
    this.predicates = predicates;
  }

  evaluate(state: StateReader): boolean {
    return this.predicates.some((p) => p.evaluate(state));
  }

  toJson(): unknown {
    return { op: "or", args: this.predicates.map((p) => p.toJson()) };
  }
}

export class Not extends PlayerPredicate {
  constructor(readonly predicate: PlayerPredicate) {
    super();
  }

  evaluate(state: StateReader): boolean {
    return !this.predicate.evaluate(state);
  }

  toJson(): unknown {
    return { op: "not", arg: this.predicate.toJson() };
  }
}

export class InvalidPredicateError extends Error {
  constructor(
    /** Where in the predicate JSON the problem is, e.g. `args[1].op`; empty for the root. */
    readonly path: string,
    readonly problem: string,
  ) {
    super(`Invalid predicate${path ? ` at ${path}` : ""}: ${problem}`);
    this.name = "InvalidPredicateError";
  }
}

/**
 * Reads a predicate from its JSON form:
 *   { "op": ">=", "state": { "stashItemCount": "Offering to the Goddess" }, "value": 3 }
 *   { "op": "is", "state": { "customFlag": "uberLabDone" }, "value": true }
 *   { "op": "exists", "state": <key> }
 *   { "op": "and" | "or", "args": [<predicate>, ...] }
 *   { "op": "not", "arg": <predicate> }
 */
export function predicateFromJson(data: unknown): PlayerPredicate {
  return read(data, "");
}

function read(data: unknown, path: string): PlayerPredicate {
  const at = (field: string) => (path ? `${path}.${field}` : field);
  const fail = (field: string, problem: string): never => {
    throw new InvalidPredicateError(field, problem);
  };
  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    return fail(path, "expected an object");
  }
  const fields = data as Record<string, unknown>;
  const allowOnly = (...names: string[]) => {
    const extra = Object.keys(fields).find((k) => k !== "op" && !names.includes(k));
    if (extra !== undefined) fail(at(extra), "unexpected field");
  };
  const key = (): StateKey<StateValue> => {
    try {
      return stateKeyFromJson(fields.state);
    } catch (error) {
      if (error instanceof InvalidStateKeyError) return fail(at("state"), error.problem);
      throw error;
    }
  };

  const { op } = fields;
  if ((comparisonOperators as readonly unknown[]).includes(op)) {
    allowOnly("state", "value");
    const state = key();
    if (!(state instanceof NumberStateKey)) return fail(at("state"), "expected a number state");
    if (typeof fields.value !== "number") return fail(at("value"), "expected a number");
    return new Comparison(state, op as ComparisonOperator, fields.value);
  }
  switch (op) {
    case "is": {
      allowOnly("state", "value");
      const state = key();
      if (!(state instanceof FlagStateKey)) return fail(at("state"), "expected a flag state");
      if (typeof fields.value !== "boolean") return fail(at("value"), "expected true or false");
      return new FlagIs(state, fields.value);
    }
    case "exists":
      allowOnly("state");
      return new Exists(key());
    case "and":
    case "or": {
      allowOnly("args");
      const { args } = fields;
      if (!Array.isArray(args) || args.length === 0) {
        return fail(at("args"), "expected a non-empty array");
      }
      const predicates = args.map((a, i) => read(a, `${at("args")}[${i}]`));
      return op === "and" ? new And(...predicates) : new Or(...predicates);
    }
    case "not":
      allowOnly("arg");
      return new Not(read(fields.arg, at("arg")));
    default:
      return fail(at("op"), `unknown operator ${JSON.stringify(op)}`);
  }
}
