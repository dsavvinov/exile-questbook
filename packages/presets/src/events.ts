import { BusEvent } from "@questbook/event-bus";
import type { Preset } from "./preset.ts";

/** The user enabled a preset (e.g. from the UI). */
export class PresetEnabled extends BusEvent {
  static readonly id = "presets/PresetEnabled";
  constructor(readonly preset: Preset) {
    super();
  }
}

/** The user disabled a preset. */
export class PresetDisabled extends BusEvent {
  static readonly id = "presets/PresetDisabled";
  constructor(readonly preset: Preset) {
    super();
  }
}

/** Write this preset's blocks into the managed filter. */
export class ApplyPreset extends BusEvent {
  static readonly id = "presets/ApplyPreset";
  constructor(readonly preset: Preset) {
    super();
  }
}

/** Remove this preset's blocks from the managed filter. */
export class UnapplyPreset extends BusEvent {
  static readonly id = "presets/UnapplyPreset";
  constructor(readonly preset: Preset) {
    super();
  }
}

/** All event types owned by this package, for registration with the bus. */
export const presetEvents = [PresetEnabled, PresetDisabled, ApplyPreset, UnapplyPreset] as const;
