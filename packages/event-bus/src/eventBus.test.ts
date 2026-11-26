import { describe, expect, expectTypeOf, test } from "vitest";
import { BusEvent, eventTypeId } from "./busEvent.ts";
import { DuplicateEventError, UnregisteredEventError } from "./errors.ts";
import { EventBus } from "./eventBus.ts";

class Ping extends BusEvent {
  static readonly id = "test/Ping";
  constructor(readonly n: number) {
    super();
  }
}

class Pong extends BusEvent {
  static readonly id = "test/Pong";
  constructor(readonly text: string) {
    super();
  }
}

/** Same id as Ping, defined separately. */
class PingAgain extends BusEvent {
  static readonly id = "test/Ping";
  constructor(readonly n: number) {
    super();
  }
}

class Unknown extends BusEvent {
  static readonly id = "test/Unknown";
}

function recordingBus() {
  const errors: Array<{ error: unknown; event: BusEvent }> = [];
  const bus = new EventBus({ onHandlerError: (error, event) => errors.push({ error, event }) });
  bus.register(Ping, Pong);
  return { bus, errors };
}

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => (resolve = r));
  return { promise, resolve };
}

describe("events", () => {
  test("an event's type id comes from its class", () => {
    expect(eventTypeId(new Ping(1))).toBe("test/Ping");
  });

  test("events of different types with the same fields are not equal", () => {
    expect(new Ping(1)).not.toStrictEqual(new PingAgain(1));
    expect(new Ping(1)).toStrictEqual(new Ping(1));
  });
});

describe("registration", () => {
  test("registering an id twice fails, also with a different class", () => {
    const { bus } = recordingBus();
    expect(() => bus.register(Ping)).toThrow(DuplicateEventError);
    expect(() => bus.register(PingAgain)).toThrow(new DuplicateEventError("test/Ping"));
  });

  test("subscribing to an unregistered event type fails", () => {
    const { bus } = recordingBus();
    expect(() => bus.subscribe(Unknown, () => {})).toThrow(
      new UnregisteredEventError("test/Unknown"),
    );
  });

  test("publishing an event of an unregistered type fails synchronously", () => {
    const { bus } = recordingBus();
    expect(() => bus.publish(new Unknown())).toThrow(UnregisteredEventError);
  });

  test("event types are identified by id, not by class", async () => {
    const { bus } = recordingBus();
    const log: number[] = [];
    bus.subscribe(Ping, (e) => void log.push(e.n));

    await bus.publish(new PingAgain(1));

    expect(log).toEqual([1]);
  });
});

describe("delivery", () => {
  test("handlers receive the published event", async () => {
    const { bus } = recordingBus();
    const received: BusEvent[] = [];
    bus.subscribe(Ping, (e) => void received.push(e));

    const event = new Ping(1);
    await bus.publish(event);

    expect(received[0]).toBe(event);
  });

  test("handlers are called in subscription order", async () => {
    const { bus } = recordingBus();
    const log: string[] = [];
    bus.subscribe(Ping, (e) => void log.push(`a${e.n}`));
    bus.subscribe(Ping, (e) => void log.push(`b${e.n}`));

    await bus.publish(new Ping(1));
    await bus.publish(new Ping(2));

    expect(log).toEqual(["a1", "b1", "a2", "b2"]);
  });

  test("events are routed by type", async () => {
    const { bus } = recordingBus();
    const log: string[] = [];
    bus.subscribe(Ping, () => void log.push("ping"));
    bus.subscribe(Pong, () => void log.push("pong"));

    await bus.publish(new Pong("x"));

    expect(log).toEqual(["pong"]);
  });

  test("publish with no subscribers resolves", async () => {
    const { bus } = recordingBus();
    await expect(bus.publish(new Ping(1))).resolves.toBeUndefined();
  });

  test("subscribing the same function twice delivers twice; each unsubscribe removes one", async () => {
    const { bus } = recordingBus();
    let count = 0;
    const handler = () => void count++;
    const first = bus.subscribe(Ping, handler);
    bus.subscribe(Ping, handler);

    await bus.publish(new Ping(1));
    first();
    await bus.publish(new Ping(2));

    expect(count).toBe(3);
  });

  test("unsubscribed handler is not called again; unsubscribe is idempotent", async () => {
    const { bus } = recordingBus();
    let count = 0;
    const unsubscribe = bus.subscribe(Ping, () => void count++);

    await bus.publish(new Ping(1));
    unsubscribe();
    unsubscribe();
    await bus.publish(new Ping(2));

    expect(count).toBe(1);
  });

  test("a handler subscribed during a publish does not receive that event", async () => {
    const { bus } = recordingBus();
    const log: number[] = [];
    bus.subscribe(Ping, () => {
      bus.subscribe(Ping, (e) => void log.push(e.n));
    });

    await bus.publish(new Ping(1));
    expect(log).toEqual([]);

    await bus.publish(new Ping(2));
    expect(log).toEqual([2]);
  });
});

describe("async handlers", () => {
  test("all handlers start without waiting for each other; publish resolves after all finish", async () => {
    const { bus } = recordingBus();
    const log: string[] = [];
    const gate = deferred();
    bus.subscribe(Ping, async () => {
      log.push("slow start");
      await gate.promise;
      log.push("slow end");
    });
    bus.subscribe(Ping, () => void log.push("fast"));

    let delivered = false;
    const delivery = bus.publish(new Ping(1)).then(() => (delivered = true));
    await Promise.resolve();

    expect(log).toEqual(["slow start", "fast"]);
    expect(delivered).toBe(false);

    gate.resolve();
    await delivery;
    expect(log).toEqual(["slow start", "fast", "slow end"]);
  });
});

describe("errors", () => {
  test("a throwing handler does not stop others; the error and the event go to the sink", async () => {
    const { bus, errors } = recordingBus();
    const log: string[] = [];
    const boom = new Error("boom");
    bus.subscribe(Ping, () => {
      throw boom;
    });
    bus.subscribe(Ping, () => void log.push("after"));

    await expect(bus.publish(new Ping(7))).resolves.toBeUndefined();

    expect(log).toEqual(["after"]);
    expect(errors).toStrictEqual([{ error: boom, event: new Ping(7) }]);
  });

  test("a rejecting async handler is reported the same way", async () => {
    const { bus, errors } = recordingBus();
    const boom = new Error("async boom");
    bus.subscribe(Ping, async () => {
      await Promise.resolve();
      throw boom;
    });

    await bus.publish(new Ping(1));

    expect(errors.map((e) => e.error)).toEqual([boom]);
  });

  test("a throwing error sink does not break delivery", async () => {
    const bus = new EventBus({
      onHandlerError: () => {
        throw new Error("sink broken");
      },
    });
    bus.register(Ping);
    const log: string[] = [];
    bus.subscribe(Ping, () => {
      throw new Error("boom");
    });
    bus.subscribe(Ping, () => void log.push("after"));

    await expect(bus.publish(new Ping(1))).resolves.toBeUndefined();
    expect(log).toEqual(["after"]);
  });
});

describe("idle", () => {
  test("resolves immediately when nothing is in flight", async () => {
    const { bus } = recordingBus();
    await expect(bus.idle()).resolves.toBeUndefined();
  });

  test("waits for events published by handlers, including after an await", async () => {
    const { bus } = recordingBus();
    const log: string[] = [];
    bus.subscribe(Ping, async (e) => {
      await Promise.resolve();
      void bus.publish(new Pong(`from ${e.n}`)); // fire-and-forget
    });
    bus.subscribe(Pong, async (e) => {
      await new Promise((r) => setTimeout(r, 5));
      log.push(e.text);
    });

    void bus.publish(new Ping(1));
    await bus.idle();

    expect(log).toEqual(["from 1"]);
  });
});

describe("types", () => {
  test("handlers receive the event class they subscribed to", () => {
    const bus = new EventBus();
    bus.register(Ping);
    bus.subscribe(Ping, (e) => {
      expectTypeOf(e).toEqualTypeOf<Ping>();
      // @ts-expect-error -- Ping has no `text`
      void e.text;
    });

    // @ts-expect-error -- a plain object is not an event
    void (() => bus.publish({ n: 1 }));
    // @ts-expect-error -- a class without a static id is not an event type
    void (() => bus.register(class extends BusEvent {}));
  });
});
