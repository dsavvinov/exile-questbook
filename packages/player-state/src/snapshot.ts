import {
  FlagStateKey,
  InvalidStateKeyError,
  NumberStateKey,
  stateKeyFromJson,
  type StateAssignment,
  type StateValue,
} from "./stateKey.ts";

/**
 * Reads state assignments from JSON:
 *   [{ "state": { "stashItemCount": "Offering to the Goddess" }, "value": 3 }, ...]
 */
export function stateAssignmentsFromJson(data: unknown): StateAssignment<StateValue>[] {
  if (!Array.isArray(data)) throw new InvalidStateKeyError("expected an array of assignments");
  return data.map((entry: unknown, i) => {
    if (typeof entry !== "object" || entry === null) {
      throw new InvalidStateKeyError(`[${i}]: expected { "state": ..., "value": ... }`);
    }
    const { state, value } = entry as Record<string, unknown>;
    const key = stateKeyFromJson(state);
    if (key instanceof NumberStateKey && typeof value === "number") return key.to(value);
    if (key instanceof FlagStateKey && typeof value === "boolean") return key.to(value);
    throw new InvalidStateKeyError(`[${i}]: value ${JSON.stringify(value)} doesn't fit ${key.id}`);
  });
}
