import { EventBus, type Unsubscribe } from "@questbook/event-bus";
import { FilterEditor, TopSectionStrategy } from "@questbook/filter-editor";
import {
  PlayerState,
  playerStateEvents,
  StateChanged,
  stateAssignmentsFromJson,
  type StateAssignment,
  type StateValue,
} from "@questbook/player-state";
import {
  loadBundledPresets,
  presetEvents,
  PresetDisabled,
  PresetEnabled,
  PresetManager,
  type Preset,
} from "@questbook/presets";
import { join, resolve } from "node:path";
import { CoalescingTask } from "./coalescingTask.ts";
import { NodeFileSystem, type FileSystem } from "./fileSystem.ts";
import { ManagedFilter } from "./managedFilter.ts";
import { JsonFile, Settings } from "./settings.ts";

export interface AppOptions {
  /** Directory for settings.json and state.json. */
  readonly home: string;
  readonly fs?: FileSystem;
  /** Defaults to the bundled presets. */
  readonly presets?: readonly Preset[];
}

/**
 * The running app: event bus, player state, presets and the managed filter, wired together.
 * Settings (managed filter, enabled presets) and player state are saved to `home` whenever
 * they change, and restored by `start`.
 */
export class App {
  private managedFilter: ManagedFilter | null = null;
  private readonly subscriptions: Unsubscribe[] = [];
  private readonly saveSettings = new CoalescingTask(() => this.settingsFile.save(this.settings));
  private readonly saveState = new CoalescingTask(() => this.stateFile.save(this.state.entries()));

  private constructor(
    readonly bus: EventBus,
    readonly state: PlayerState,
    readonly presets: PresetManager,
    private settings: Settings,
    private readonly fs: FileSystem,
    private readonly editor: FilterEditor,
    private readonly settingsFile: JsonFile<Settings>,
    private readonly stateFile: JsonFile<readonly StateAssignment<StateValue>[]>,
  ) {}

  static async start(options: AppOptions): Promise<App> {
    const fs = options.fs ?? new NodeFileSystem();
    const settingsFile = new JsonFile(
      join(options.home, "settings.json"),
      fs,
      Settings.fromJson,
      (settings) => settings.toJson(),
    );
    const stateFile = new JsonFile<readonly StateAssignment<StateValue>[]>(
      join(options.home, "state.json"),
      fs,
      stateAssignmentsFromJson,
      (assignments) => assignments.map((a) => a.toJson()),
    );

    const bus = new EventBus();
    bus.register(...playerStateEvents, ...presetEvents);
    const state = new PlayerState(bus, await stateFile.load([]));
    const presets = new PresetManager(bus, state, options.presets ?? loadBundledPresets());
    presets.start();

    const settings = await settingsFile.load(Settings.empty);
    const editor = new FilterEditor(new TopSectionStrategy());
    const app = new App(bus, state, presets, settings, fs, editor, settingsFile, stateFile);
    app.subscribe();

    for (const id of settings.enabledPresetIds) {
      const preset = presets.byId(id);
      if (preset) {
        await bus.publish(new PresetEnabled(preset));
      } else {
        console.warn(`Enabled preset "${id}" no longer exists; disabling it.`);
        app.settings = app.settings.withEnabled(id, false);
        await app.saveSettings.run();
      }
    }
    await bus.idle();

    // Start the filter after the presets, so it's written once with the full set.
    if (settings.filterPath !== null) await app.manage(settings.filterPath);
    return app;
  }

  get filterPath(): string | null {
    return this.settings.filterPath;
  }

  /** Ids of the presets currently written in the managed filter. */
  appliedInFile(): Promise<string[]> {
    return this.managedFilter?.appliedPresetIds() ?? Promise.resolve([]);
  }

  /**
   * Makes `path` the managed filter. It must parse without errors. If another filter was
   * managed, everything the app wrote there is removed first.
   */
  async selectFilter(path: string): Promise<void> {
    const absolute = resolve(path);
    await ManagedFilter.check(absolute, this.fs, this.editor);
    if (this.managedFilter && this.managedFilter.path !== absolute) {
      await this.managedFilter.release();
      this.managedFilter = null;
    }
    this.settings = this.settings.withFilterPath(absolute);
    await this.saveSettings.run();
    if (!this.managedFilter) await this.manage(absolute);
  }

  async enable(preset: Preset): Promise<void> {
    await this.bus.publish(new PresetEnabled(preset));
    await this.bus.idle();
  }

  async disable(preset: Preset): Promise<void> {
    await this.bus.publish(new PresetDisabled(preset));
    await this.bus.idle();
  }

  /** Waits for pending work (file writes, saves), then stops reacting to events. */
  async stop(): Promise<void> {
    await this.bus.idle();
    this.managedFilter?.stop();
    this.presets.stop();
    this.subscriptions.forEach((unsubscribe) => unsubscribe());
  }

  private async manage(path: string): Promise<void> {
    this.managedFilter = new ManagedFilter(path, this.fs, this.bus, this.editor, this.presets);
    await this.managedFilter.start();
  }

  private subscribe(): void {
    this.subscriptions.push(
      this.bus.subscribe(PresetEnabled, (event) => this.rememberEnabled(event.preset, true)),
      this.bus.subscribe(PresetDisabled, (event) => this.rememberEnabled(event.preset, false)),
      this.bus.subscribe(StateChanged, () => this.saveState.run()),
    );
  }

  private async rememberEnabled(preset: Preset, enabled: boolean): Promise<void> {
    const next = this.settings.withEnabled(preset.id, enabled);
    if (next === this.settings) return;
    this.settings = next;
    return this.saveSettings.run();
  }
}
