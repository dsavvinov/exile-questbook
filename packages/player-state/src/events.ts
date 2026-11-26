import { BusEvent } from "@questbook/event-bus";
import type { StateKey, StateValue } from "./stateKey.ts";

/** A player state value changed. */
export class StateChanged extends BusEvent {
  static readonly id = "player-state/StateChanged";

  constructor(
    readonly key: StateKey<StateValue>,
    /** undefined if the state didn't exist before. */
    readonly oldValue: StateValue | undefined,
    /** undefined if the state was removed. */
    readonly newValue: StateValue | undefined,
  ) {
    super();
  }
}

/** All event types owned by this package, for registration with the bus. */
export const playerStateEvents = [StateChanged] as const;
