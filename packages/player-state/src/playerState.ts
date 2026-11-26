import type { EventBus } from "@questbook/event-bus";
import { StateChanged } from "./events.ts";
import {
  CustomCounter,
  CustomFlag,
  StashItemCount,
  type StateAssignment,
  type StateKey,
  type StateValue,
} from "./stateKey.ts";

/** Read access to player state; what predicates evaluate against. */
export interface StateReader {
  get<T extends StateValue>(key: StateKey<T>): T | undefined;
}

/**
 * Model of the player's situation. It has two parts: what the stash scans found
 * (`stashes`) and what players or preset authors defined themselves (`custom`).
 *
 * Every actual change publishes StateChanged; assigning the value a key already has publishes
 * nothing.
 */
export class PlayerState implements StateReader {
  private readonly values = new Map<string, StateAssignment<StateValue>>();

  readonly stashes = new PlayerStashesState(this);
  readonly custom = new PlayerCustomState(this);

  /** `initial` is loaded without publishing events. */
  constructor(
    private readonly bus: EventBus,
    initial: readonly StateAssignment<StateValue>[] = [],
  ) {
    for (const assignment of initial) {
      if (assignment.value !== undefined) this.values.set(assignment.key.id, assignment);
    }
  }

  get<T extends StateValue>(key: StateKey<T>): T | undefined {
    return this.values.get(key.id)?.value as T | undefined;
  }

  /** Every key that has a value. */
  entries(): StateAssignment<StateValue>[] {
    return [...this.values.values()];
  }

  set<T extends StateValue>(key: StateKey<T>, value: T): Promise<void> {
    return this.update([key.to(value)]);
  }

  remove(key: StateKey<StateValue>): Promise<void> {
    return this.update([key.to(undefined)]);
  }

  /**
   * Applies all assignments first, then publishes one StateChanged per changed key, so
   * handlers always see the complete new state. Resolves when all handlers have finished.
   */
  update(assignments: readonly StateAssignment<StateValue>[]): Promise<void> {
    const events: StateChanged[] = [];
    for (const assignment of assignments) {
      const { key, value } = assignment;
      const oldValue = this.get(key);
      if (oldValue === value) continue;
      if (value === undefined) this.values.delete(key.id);
      else this.values.set(key.id, assignment);
      events.push(new StateChanged(key, oldValue, value));
    }
    return Promise.all(events.map((e) => this.bus.publish(e))).then(() => undefined);
  }
}

/** What the stash scans found: item counts by base type. */
export class PlayerStashesState {
  constructor(private readonly state: PlayerState) {}

  /** undefined until a scan has counted this base type. */
  itemCount(baseType: string): number | undefined {
    return this.state.get(new StashItemCount(baseType));
  }

  setItemCount(baseType: string, count: number): Promise<void> {
    return this.state.set(new StashItemCount(baseType), count);
  }
}

/** Facts defined by players or preset authors. */
export class PlayerCustomState {
  constructor(private readonly state: PlayerState) {}

  flag(name: string): boolean | undefined {
    return this.state.get(new CustomFlag(name));
  }

  setFlag(name: string, value: boolean): Promise<void> {
    return this.state.set(new CustomFlag(name), value);
  }

  counter(name: string): number | undefined {
    return this.state.get(new CustomCounter(name));
  }

  setCounter(name: string, value: number): Promise<void> {
    return this.state.set(new CustomCounter(name), value);
  }
}
