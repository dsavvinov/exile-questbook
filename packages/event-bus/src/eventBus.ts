import { eventTypeId, type BusEvent, type EventType } from "./busEvent.ts";
import { DuplicateEventError, UnregisteredEventError } from "./errors.ts";

export type Handler<E extends BusEvent> = (event: E) => void | Promise<void>;
export type Unsubscribe = () => void;

export type HandlerErrorSink = (error: unknown, event: BusEvent) => void;

export interface EventBusOptions {
  /** Receives errors thrown (or rejected) by handlers. Defaults to console.error. */
  readonly onHandlerError?: HandlerErrorSink;
}

/**
 * In-process publish/subscribe bus. Event types are identified by their static `id`.
 *
 * - Every event type must be registered before anyone subscribes to or publishes it;
 *   registering an id twice is an error.
 * - Handlers of one event are started in subscription order, without waiting for each other.
 * - The set of handlers is captured when `publish` is called: handlers subscribed during a
 *   publish don't receive that event.
 * - A failing handler never affects other handlers or the publisher; its error goes to the
 *   error sink.
 */
export class EventBus {
  /** Registered event type ids → their subscriptions. */
  private readonly handlers = new Map<string, Set<Handler<BusEvent>>>();
  private readonly inFlight = new Set<Promise<void>>();
  private readonly onHandlerError: HandlerErrorSink;

  constructor(options: EventBusOptions = {}) {
    this.onHandlerError =
      options.onHandlerError ??
      ((error, event) => console.error(`Handler for ${eventTypeId(event)} failed:`, error));
  }

  /** @throws DuplicateEventError if an event type with the same id is already registered. */
  register(...types: ReadonlyArray<EventType<BusEvent>>): void {
    for (const type of types) {
      if (this.handlers.has(type.id)) throw new DuplicateEventError(type.id);
      this.handlers.set(type.id, new Set());
    }
  }

  /** @throws UnregisteredEventError if the event type is not registered. */
  subscribe<E extends BusEvent>(type: EventType<E>, handler: Handler<E>): Unsubscribe {
    const set = this.subscriptionsOf(type.id);
    // Each subscription gets its own wrapper, so subscribing the same function twice
    // creates two independent subscriptions.
    const subscription: Handler<BusEvent> = (event) => handler(event as E);
    set.add(subscription);
    return () => {
      set.delete(subscription);
    };
  }

  /**
   * Delivers the event to all current subscribers of its type. Resolves when all of them have
   * finished.
   *
   * @throws UnregisteredEventError (synchronously) if the event type is not registered.
   */
  publish(event: BusEvent): Promise<void> {
    const subscribers = [...this.subscriptionsOf(eventTypeId(event))];
    const runs = subscribers.map((handler) => this.run(handler, event));
    const delivery = Promise.all(runs).then(() => undefined);
    this.inFlight.add(delivery);
    void delivery.finally(() => this.inFlight.delete(delivery));
    return delivery;
  }

  /**
   * Resolves once no publish is in flight, including publishes made by handlers while
   * handling other events.
   */
  async idle(): Promise<void> {
    while (this.inFlight.size > 0) {
      await Promise.all(this.inFlight);
    }
  }

  private subscriptionsOf(id: string): Set<Handler<BusEvent>> {
    const set = this.handlers.get(id);
    if (!set) throw new UnregisteredEventError(id);
    return set;
  }

  private async run(handler: Handler<BusEvent>, event: BusEvent): Promise<void> {
    try {
      await handler(event);
    } catch (error) {
      this.reportError(error, event);
    }
  }

  private reportError(error: unknown, event: BusEvent): void {
    try {
      this.onHandlerError(error, event);
    } catch {
      // A broken error sink must not break event delivery.
    }
  }
}
