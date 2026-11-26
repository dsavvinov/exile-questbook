import type { EventBus, Unsubscribe } from "@questbook/event-bus";
import type { PlayerState } from "./playerState.ts";

/**
 * Something that keeps part of the player state up to date. An updater decides how often it
 * runs by subscribing to the events it needs (e.g. ZoneChanged); the bus then calls it.
 *
 * How to handle a new trigger while a previous run is still going (overlap, skip, queue) is
 * left to the first real implementations.
 */
export abstract class StateUpdater {
  private subscriptions: Unsubscribe[] | null = null;

  constructor(
    protected readonly bus: EventBus,
    protected readonly state: PlayerState,
  ) {}

  start(): void {
    if (this.subscriptions) throw new Error(`${this.constructor.name} is already started`);
    this.subscriptions = this.subscribe();
  }

  stop(): void {
    this.subscriptions?.forEach((unsubscribe) => unsubscribe());
    this.subscriptions = null;
  }

  /** Subscribes to the triggering events; called by start(). */
  protected abstract subscribe(): Unsubscribe[];
}
