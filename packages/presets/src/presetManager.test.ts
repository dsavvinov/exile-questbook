import { EventBus } from "@questbook/event-bus";
import { CustomFlag, StashItemCount } from "@questbook/player-state";
import { describe, expect, test } from "vitest";
import { ApplyPreset, PresetEnabled, UnapplyPreset } from "./events.ts";
import { SimplePreset } from "./preset.ts";
import { DuplicatePresetError, PresetManager, UnknownPresetError } from "./presetManager.ts";
import { presetHarness, stateSnapshot, testPreset } from "./testing/presetHarness.ts";

const hideOfferingsWhenStocked = testPreset("hide-offerings-when-stocked");
const showCurrency = testPreset("show-currency");
const showMaps = testPreset("show-maps");
const misconfiguredWatches = testPreset("misconfigured-watches");

const offerings = new StashItemCount("Offering to the Goddess");

test("offerings across a league", async () => {
  const h = presetHarness({
    presets: [hideOfferingsWhenStocked],
    state: stateSnapshot("league-start"),
  });

  await h.enable(hideOfferingsWhenStocked);
  h.expectEnabled([hideOfferingsWhenStocked]);
  h.expectApplied([]);

  await h.set(offerings, 3); // a few spare offerings for alts
  h.expectApplied([hideOfferingsWhenStocked]);

  await h.set(offerings, 0); // spammed them all on alts
  h.expectApplied([]);

  await h.set(offerings, 5);
  h.expectApplied([hideOfferingsWhenStocked]);

  await h.disable(hideOfferingsWhenStocked);
  h.expectEnabled([]);
  h.expectApplied([]);
});

describe("simple presets", () => {
  test("applied exactly while enabled", async () => {
    const h = presetHarness({ presets: [showCurrency] });
    h.expectApplied([]);

    await h.enable(showCurrency);
    h.expectApplied([showCurrency]);

    await h.disable(showCurrency);
    h.expectApplied([]);
  });

  test("enabling twice or disabling a disabled preset changes nothing", async () => {
    const h = presetHarness({ presets: [showCurrency] });
    await h.disable(showCurrency);
    await h.enable(showCurrency);
    await h.enable(showCurrency);

    h.expectApplied([showCurrency]);
    expect(h.applyEvents).toStrictEqual([new ApplyPreset(showCurrency)]);
  });
});

describe("smart presets", () => {
  test("applied right away when the predicate already holds", async () => {
    const h = presetHarness({
      presets: [hideOfferingsWhenStocked],
      state: stateSnapshot("mid-league"),
    });
    await h.enable(hideOfferingsWhenStocked);
    h.expectApplied([hideOfferingsWhenStocked]);
  });

  test("a disabled smart preset ignores state changes", async () => {
    const h = presetHarness({ presets: [hideOfferingsWhenStocked] });
    await h.enable(hideOfferingsWhenStocked);
    await h.disable(hideOfferingsWhenStocked);

    await h.set(offerings, 10);
    h.expectApplied([]);
  });

  test("only watched states trigger re-evaluation", async () => {
    // The predicate reads flag "a", but the preset watches flag "b".
    const h = presetHarness({ presets: [misconfiguredWatches] });
    await h.enable(misconfiguredWatches);

    await h.set(new CustomFlag("a"), true);
    h.expectApplied([]);

    await h.set(new CustomFlag("b"), true);
    h.expectApplied([misconfiguredWatches]);
  });
});

describe("apply order and events", () => {
  test("presets are applied in the order they were given, not the order they were enabled", async () => {
    const h = presetHarness({ presets: [showCurrency, showMaps, hideOfferingsWhenStocked] });
    await h.enable(hideOfferingsWhenStocked);
    await h.enable(showMaps);
    await h.enable(showCurrency);
    await h.set(offerings, 3);

    h.expectEnabled([showCurrency, showMaps, hideOfferingsWhenStocked]);
    h.expectApplied([showCurrency, showMaps, hideOfferingsWhenStocked]);
  });

  test("ApplyPreset/UnapplyPreset are published only on actual changes", async () => {
    const h = presetHarness({ presets: [showCurrency, hideOfferingsWhenStocked] });
    await h.enable(hideOfferingsWhenStocked); // predicate false: nothing applied
    await h.enable(showCurrency);
    await h.set(offerings, 3);
    await h.set(offerings, 4); // still applied
    await h.disable(showCurrency);

    expect(h.applyEvents).toStrictEqual([
      new ApplyPreset(showCurrency),
      new ApplyPreset(hideOfferingsWhenStocked),
      new UnapplyPreset(showCurrency),
    ]);
  });
});

describe("unknown and duplicate presets", () => {
  test("enabling a preset the manager wasn't given is reported as a handler error", async () => {
    const h = presetHarness({ presets: [showCurrency] });
    await h.bus.publish(new PresetEnabled(showMaps));

    expect(h.errors).toStrictEqual([new UnknownPresetError(showMaps)]);
  });

  test("two presets with the same id are rejected", () => {
    const copy = new SimplePreset({
      id: showCurrency.id,
      name: "Copy",
      description: "",
      blocks: "Show\n",
    });
    expect(() => presetHarness({ presets: [showCurrency, copy] })).toThrow(
      new DuplicatePresetError(showCurrency.id),
    );
  });

  test("byId finds presets by id", () => {
    const manager = new PresetManager(new EventBus(), { get: () => undefined }, [
      showCurrency,
      showMaps,
    ]);
    expect(manager.byId("show-maps")).toBe(showMaps);
    expect(manager.byId("nope")).toBeUndefined();
  });
});
