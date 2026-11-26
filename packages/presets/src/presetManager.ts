import type { EventBus, Unsubscribe } from "@questbook/event-bus";
import { StateChanged, type StateReader } from "@questbook/player-state";
import { ApplyPreset, PresetDisabled, PresetEnabled, UnapplyPreset } from "./events.ts";
import type { Preset } from "./preset.ts";

/** A preset this manager wasn't given. */
export class UnknownPresetError extends Error {
  constructor(readonly preset: Preset) {
    super(`Unknown preset "${preset.id}"`);
    this.name = "UnknownPresetError";
  }
}

/** Two presets given to one manager share an id. */
export class DuplicatePresetError extends Error {
  constructor(readonly presetId: string) {
    super(`Two presets have the id "${presetId}"`);
    this.name = "DuplicatePresetError";
  }
}

/**
 * Tracks which presets are enabled (the user's choice) and decides which should be applied (be
 * in the filter): an enabled preset is applied while `shouldApply` holds. A preset that watches
 * states gets its own StateChanged subscription while enabled, limited to those states.
 *
 * When a preset should become applied or unapplied, the manager publishes ApplyPreset or
 * UnapplyPreset; whoever owns the filter file carries it out. Presets go into the filter in the
 * order they were given to the manager.
 */
export class PresetManager {
  private readonly presets: readonly Preset[];
  private readonly enabled = new Set<Preset>();
  private readonly applied = new Set<Preset>();
  private readonly watchSubscriptions = new Map<Preset, Unsubscribe>();
  private busSubscriptions: Unsubscribe[] = [];

  constructor(
    private readonly bus: EventBus,
    private readonly state: StateReader,
    presets: readonly Preset[],
  ) {
    const ids = new Set<string>();
    for (const preset of presets) {
      if (ids.has(preset.id)) throw new DuplicatePresetError(preset.id);
      ids.add(preset.id);
    }
    this.presets = presets;
  }

  start(): void {
    if (this.busSubscriptions.length > 0) throw new Error("PresetManager is already started");
    this.busSubscriptions = [
      this.bus.subscribe(PresetEnabled, (event) => this.enable(event.preset)),
      this.bus.subscribe(PresetDisabled, (event) => this.disable(event.preset)),
    ];
  }

  stop(): void {
    for (const unsubscribe of [...this.busSubscriptions, ...this.watchSubscriptions.values()]) {
      unsubscribe();
    }
    this.busSubscriptions = [];
    this.watchSubscriptions.clear();
  }

  /** All presets, in apply order. */
  all(): readonly Preset[] {
    return this.presets;
  }

  /** The preset with this id, e.g. for ids read from saved settings. */
  byId(id: string): Preset | undefined {
    return this.presets.find((p) => p.id === id);
  }

  enabledPresets(): Preset[] {
    return this.presets.filter((p) => this.enabled.has(p));
  }

  /** Presets that should be in the filter (ApplyPreset was published last), in apply order. */
  appliedPresets(): Preset[] {
    return this.presets.filter((p) => this.applied.has(p));
  }

  private async enable(preset: Preset): Promise<void> {
    this.requireKnown(preset);
    if (this.enabled.has(preset)) return;
    this.enabled.add(preset);
    if (preset.watches.length > 0) {
      this.watchSubscriptions.set(
        preset,
        this.bus.subscribe(StateChanged, (event) =>
          preset.watches.some((key) => key.equals(event.key)) ? this.evaluate(preset) : undefined,
        ),
      );
    }
    await this.evaluate(preset);
  }

  private async disable(preset: Preset): Promise<void> {
    this.requireKnown(preset);
    if (!this.enabled.delete(preset)) return;
    this.watchSubscriptions.get(preset)?.();
    this.watchSubscriptions.delete(preset);
    await this.setApplied(preset, false);
  }

  private async evaluate(preset: Preset): Promise<void> {
    if (!this.enabled.has(preset)) return;
    await this.setApplied(preset, preset.shouldApply(this.state));
  }

  private async setApplied(preset: Preset, applied: boolean): Promise<void> {
    if (this.applied.has(preset) === applied) return;
    if (applied) this.applied.add(preset);
    else this.applied.delete(preset);
    await this.bus.publish(applied ? new ApplyPreset(preset) : new UnapplyPreset(preset));
  }

  private requireKnown(preset: Preset): void {
    if (!this.presets.includes(preset)) throw new UnknownPresetError(preset);
  }
}
