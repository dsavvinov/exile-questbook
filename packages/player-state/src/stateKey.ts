/** Values player state can hold. Each key fixes which one. */
export type StateValue = number | boolean;

export class InvalidStateKeyError extends Error {
  constructor(readonly problem: string) {
    super(`Invalid state key: ${problem}`);
    this.name = "InvalidStateKeyError";
  }
}

/**
 * Identifies one piece of player state and the type of its value. Keys are values: two keys
 * for the same thing are equal (same `id`), wherever they were created.
 */
export abstract class StateKey<T extends StateValue> {
  // Type-level only: ties the key to its value type and makes keys nominal.
  declare private readonly valueType: T;

  /** Canonical string form: equal keys have equal ids. */
  protected constructor(readonly id: string) {}

  equals(other: StateKey<StateValue>): boolean {
    return this.id === other.id;
  }

  /** An assignment of `value` to this key; `undefined` removes the state. */
  to(value: T | undefined): StateAssignment<T> {
    return new StateAssignment(this, value);
  }

  /** JSON form, as used in preset files. */
  abstract toJson(): StateKeyJson;
}

/** A key whose value is a number. */
export abstract class NumberStateKey extends StateKey<number> {}

/** A key whose value is a boolean. */
export abstract class FlagStateKey extends StateKey<boolean> {}

/** How many items of a base type the player's stash tabs hold. Part of PlayerStashesState. */
export class StashItemCount extends NumberStateKey {
  constructor(readonly baseType: string) {
    super(`stashItemCount:${requireName(baseType, "base type")}`);
  }

  toJson(): StateKeyJson {
    return { stashItemCount: this.baseType };
  }
}

/** A yes/no fact defined by the player or a preset author, e.g. "uberLabDone". */
export class CustomFlag extends FlagStateKey {
  constructor(readonly name: string) {
    super(`customFlag:${requireName(name, "name")}`);
  }

  toJson(): StateKeyJson {
    return { customFlag: this.name };
  }
}

/** A number defined by the player or a preset author. */
export class CustomCounter extends NumberStateKey {
  constructor(readonly name: string) {
    super(`customCounter:${requireName(name, "name")}`);
  }

  toJson(): StateKeyJson {
    return { customCounter: this.name };
  }
}

/** Setting one key to a value (or removing it, with `undefined`). */
export class StateAssignment<T extends StateValue> {
  constructor(
    readonly key: StateKey<T>,
    readonly value: T | undefined,
  ) {}

  /** JSON form, as read by stateAssignmentsFromJson. */
  toJson(): { state: StateKeyJson; value: T | null } {
    return { state: this.key.toJson(), value: this.value ?? null };
  }
}

export type StateKeyJson =
  | { readonly stashItemCount: string }
  | { readonly customFlag: string }
  | { readonly customCounter: string };

/** Reads a key from its JSON form, e.g. `{ "stashItemCount": "Offering to the Goddess" }`. */
export function stateKeyFromJson(data: unknown): StateKey<StateValue> {
  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    throw new InvalidStateKeyError('expected an object like { "customFlag": "name" }');
  }
  const entries = Object.entries(data);
  const [entry] = entries;
  if (entries.length !== 1 || !entry) {
    throw new InvalidStateKeyError("expected exactly one field");
  }
  const [kind, name] = entry;
  if (typeof name !== "string") throw new InvalidStateKeyError(`"${kind}" must be a string`);
  switch (kind) {
    case "stashItemCount":
      return new StashItemCount(name);
    case "customFlag":
      return new CustomFlag(name);
    case "customCounter":
      return new CustomCounter(name);
    default:
      throw new InvalidStateKeyError(`unknown key kind "${kind}"`);
  }
}

function requireName(name: string, what: string): string {
  if (name.trim() === "") throw new InvalidStateKeyError(`${what} must not be empty`);
  return name;
}
