/**
 * Base class of all events. Each event type is a subclass with a static `id`; its instances
 * are the events, carrying their data as ordinary fields:
 *
 *   export class ZoneChanged extends BusEvent {
 *     static readonly id = "client-log/ZoneChanged";
 *     constructor(readonly zoneName: string) {
 *       super();
 *     }
 *   }
 *
 *   bus.publish(new ZoneChanged("Lioneye's Watch"));
 *   bus.subscribe(ZoneChanged, (event) => console.log(event.zoneName));
 *
 * The bus identifies event types by `id`. By convention the id is prefixed with the owning
 * package, e.g. "client-log/ZoneChanged".
 */
export abstract class BusEvent {
  // Makes BusEvent nominal: a plain object literal is not an event. Type-level only.
  declare private readonly busEventBrand: never;
}

/** An event class: constructs events of type `E` and names the type with a static `id`. */
export interface EventType<E extends BusEvent> {
  new (...args: never[]): E;
  readonly id: string;
}

/** Id of the event type an event belongs to. */
export function eventTypeId(event: BusEvent): string {
  return (event.constructor as EventType<BusEvent>).id;
}
