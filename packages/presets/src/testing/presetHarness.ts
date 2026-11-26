import { EventBus } from "@questbook/event-bus";
import {
  PlayerState,
  playerStateEvents,
  stateAssignmentsFromJson,
  type StateAssignment,
  type StateKey,
  type StateValue,
} from "@questbook/player-state";
import { loadTestJson, testDataPath } from "@questbook/test-support";
import { expect } from "vitest";
import {
  ApplyPreset,
  presetEvents,
  PresetDisabled,
  PresetEnabled,
  UnapplyPreset,
} from "../events.ts";
import { loadPresetDirectory } from "../loader.ts";
import type { Preset } from "../preset.ts";
import { PresetManager } from "../presetManager.ts";

/** Loads a test preset from testData/presets/<id>. */
export function testPreset(id: string): Preset {
  return loadPresetDirectory(testDataPath(`presets/${id}`));
}

/** Loads a named state snapshot from testData/player-state/states. */
export function stateSnapshot(name: string): StateAssignment<StateValue>[] {
  return stateAssignmentsFromJson(loadTestJson(`player-state/states/${name}.json`));
}

/**
 * Real bus, state and PresetManager for scenario tests. Every action waits until all events it
 * caused have been handled, and fails the test if any handler threw.
 */
export function presetHarness(setup: {
  presets: readonly Preset[];
  state?: readonly StateAssignment<StateValue>[];
}) {
  const errors: unknown[] = [];
  const bus = new EventBus({ onHandlerError: (error) => errors.push(error) });
  bus.register(...playerStateEvents, ...presetEvents);
  const state = new PlayerState(bus, setup.state ?? []);
  const manager = new PresetManager(bus, state, setup.presets);
  manager.start();

  const applyEvents: Array<ApplyPreset | UnapplyPreset> = [];
  bus.subscribe(ApplyPreset, (event) => void applyEvents.push(event));
  bus.subscribe(UnapplyPreset, (event) => void applyEvents.push(event));

  const settle = async (action: Promise<void>) => {
    await action;
    await bus.idle();
    expect(errors, "handler errors").toEqual([]);
  };

  return {
    bus,
    errors,
    /** ApplyPreset and UnapplyPreset events published so far, in order. */
    applyEvents,
    enable: (preset: Preset) => settle(bus.publish(new PresetEnabled(preset))),
    disable: (preset: Preset) => settle(bus.publish(new PresetDisabled(preset))),
    set: <T extends StateValue>(key: StateKey<T>, value: T) => settle(state.set(key, value)),
    expectApplied: (presets: readonly Preset[]) =>
      expect(manager.appliedPresets(), "applied").toStrictEqual(presets),
    expectEnabled: (presets: readonly Preset[]) =>
      expect(manager.enabledPresets(), "enabled").toStrictEqual(presets),
  };
}
