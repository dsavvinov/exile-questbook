/** Thrown when registering an event whose id is already registered. */
export class DuplicateEventError extends Error {
  constructor(readonly eventId: string) {
    super(`Event "${eventId}" is already registered`);
    this.name = "DuplicateEventError";
  }
}

/** Thrown when subscribing to or publishing an event that was never registered. */
export class UnregisteredEventError extends Error {
  constructor(readonly eventId: string) {
    super(`Event "${eventId}" is not registered`);
    this.name = "UnregisteredEventError";
  }
}
