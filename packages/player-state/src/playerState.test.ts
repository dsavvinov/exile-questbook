import { EventBus } from "@questbook/event-bus";
import { beforeEach, describe, expect, test } from "vitest";
import { playerStateEvents, StateChanged } from "./events.ts";
import { PlayerState } from "./playerState.ts";
import { CustomCounter, CustomFlag, InvalidStateKeyError, StashItemCount } from "./stateKey.ts";

const offerings = new StashItemCount("Offering to the Goddess");
const divines = new StashItemCount("Divine Orb");
const uberLabDone = new CustomFlag("uberLabDone");
const alts = new CustomCounter("alts");

let bus: EventBus;
let events: StateChanged[];

beforeEach(() => {
  bus = new EventBus();
  bus.register(...playerStateEvents);
  events = [];
  bus.subscribe(StateChanged, (e) => void events.push(e));
});

describe("keys", () => {
  test("keys for the same thing are equal, wherever they were created", () => {
    expect(new StashItemCount("Divine Orb").equals(divines)).toBe(true);
    expect(new StashItemCount("Divine Orb")).toStrictEqual(divines);
  });

  test("different kinds of keys with the same name are different keys", () => {
    expect(new CustomFlag("x").equals(new CustomCounter("x"))).toBe(false);
  });

  test.each(["", "  "])("an empty name %j is rejected", (name) => {
    expect(() => new CustomFlag(name)).toThrow(InvalidStateKeyError);
    expect(() => new StashItemCount(name)).toThrow(InvalidStateKeyError);
  });
});

describe("events", () => {
  test("setting a new value publishes StateChanged", async () => {
    const state = new PlayerState(bus);
    await state.set(uberLabDone, true);

    expect(state.get(uberLabDone)).toBe(true);
    expect(events).toStrictEqual([new StateChanged(uberLabDone, undefined, true)]);
  });

  test("changing a value reports old and new value", async () => {
    const state = new PlayerState(bus, [divines.to(1)]);
    await state.set(divines, 2);

    expect(events).toStrictEqual([new StateChanged(divines, 1, 2)]);
  });

  test("setting the same value publishes nothing", async () => {
    const state = new PlayerState(bus, [divines.to(1)]);
    await state.set(new StashItemCount("Divine Orb"), 1);

    expect(events).toStrictEqual([]);
  });

  test("removing publishes newValue undefined; removing a missing state publishes nothing", async () => {
    const state = new PlayerState(bus, [alts.to(1)]);
    await state.remove(alts);
    await state.remove(alts);

    expect(state.get(alts)).toBeUndefined();
    expect(events).toStrictEqual([new StateChanged(alts, 1, undefined)]);
  });

  test("initial values publish nothing", () => {
    new PlayerState(bus, [alts.to(1)]);
    expect(events).toStrictEqual([]);
  });
});

describe("batch update", () => {
  test("publishes once per changed key, after all assignments are applied", async () => {
    const state = new PlayerState(bus, [offerings.to(1), divines.to(2)]);
    const seenByHandlers: unknown[] = [];
    bus.subscribe(StateChanged, () => void seenByHandlers.push(state.entries()));

    await state.update([offerings.to(10), divines.to(2), alts.to(3)]);

    expect(events).toStrictEqual([
      new StateChanged(offerings, 1, 10),
      new StateChanged(alts, undefined, 3),
    ]);
    const complete = [offerings.to(10), divines.to(2), alts.to(3)];
    expect(seenByHandlers).toStrictEqual([complete, complete]);
  });
});

describe("parts", () => {
  test("stashes and custom read and write the same state", async () => {
    const state = new PlayerState(bus);
    await state.stashes.setItemCount("Offering to the Goddess", 3);
    await state.custom.setFlag("uberLabDone", true);
    await state.custom.setCounter("alts", 4);

    expect(state.get(offerings)).toBe(3);
    expect(state.stashes.itemCount("Offering to the Goddess")).toBe(3);
    expect(state.stashes.itemCount("Divine Orb")).toBeUndefined();
    expect(state.custom.flag("uberLabDone")).toBe(true);
    expect(state.custom.counter("alts")).toBe(4);
    expect(events).toStrictEqual([
      new StateChanged(offerings, undefined, 3),
      new StateChanged(uberLabDone, undefined, true),
      new StateChanged(alts, undefined, 4),
    ]);
  });
});
