import type { EventBus, Unsubscribe } from "@questbook/event-bus";
import type { FilterEditor } from "@questbook/filter-editor";
import { parseFilter, renderFilter, type Diagnostic } from "@questbook/filter-insight";
import { ApplyPreset, UnapplyPreset, type Preset, type PresetManager } from "@questbook/presets";
import { CoalescingTask } from "./coalescingTask.ts";
import type { FileSystem } from "./fileSystem.ts";

/** The selected filter has syntax errors; the app won't manage it. */
export class FilterNotParsedError extends Error {
  constructor(
    readonly path: string,
    readonly diagnostics: readonly Diagnostic[],
  ) {
    const first = diagnostics[0]!;
    super(
      `${path} has ${diagnostics.length} syntax error(s); first at line ${first.line}: ${first.message}`,
    );
    this.name = "FilterNotParsedError";
  }
}

/**
 * The .filter file the app edits. Carries out ApplyPreset/UnapplyPreset: each time, it reads
 * the file fresh (so changes made outside the app are kept), applies the presets the
 * PresetManager says should be applied, and writes the result atomically if it changed.
 * Requests arriving during a write are folded into one more write.
 *
 * Before the first write, the original file is copied to `<path>.questbook-backup` (once).
 */
export class ManagedFilter {
  private readonly sync = new CoalescingTask(() => this.write());
  private subscriptions: Unsubscribe[] = [];

  constructor(
    readonly path: string,
    private readonly fs: FileSystem,
    private readonly bus: EventBus,
    private readonly editor: FilterEditor,
    private readonly presets: PresetManager,
  ) {}

  /** Checks that the file can be managed: it parses cleanly and its managed section is intact. */
  static async check(path: string, fs: FileSystem, editor: FilterEditor): Promise<void> {
    const { document, diagnostics } = parseFilter(await fs.readText(path));
    if (diagnostics.length > 0) throw new FilterNotParsedError(path, diagnostics);
    editor.appliedPresetIds(document);
  }

  /** Subscribes to apply requests and brings the file up to date right away. */
  start(): Promise<void> {
    this.subscriptions = [
      this.bus.subscribe(ApplyPreset, () => this.sync.run()),
      this.bus.subscribe(UnapplyPreset, () => this.sync.run()),
    ];
    return this.sync.run();
  }

  stop(): void {
    this.subscriptions.forEach((unsubscribe) => unsubscribe());
    this.subscriptions = [];
  }

  /** Ids of the presets currently written in the file. */
  async appliedPresetIds(): Promise<string[]> {
    return this.editor.appliedPresetIds(parseFilter(await this.fs.readText(this.path)).document);
  }

  /** Removes everything the app wrote, e.g. before managing another filter. */
  async release(): Promise<void> {
    this.stop();
    await this.writeWith([]);
  }

  private write(): Promise<void> {
    return this.writeWith(this.presets.appliedPresets());
  }

  private async writeWith(presets: readonly Preset[]): Promise<void> {
    const text = await this.fs.readText(this.path);
    const next = renderFilter(this.editor.apply(parseFilter(text).document, presets));
    if (next === text) return;
    const backup = `${this.path}.questbook-backup`;
    if (!(await this.fs.exists(backup))) await this.fs.copy(this.path, backup);
    await this.fs.writeTextAtomic(this.path, next);
  }
}
