import type { FileSystem } from "./fileSystem.ts";

/** What the app remembers between runs, besides player state. */
export class Settings {
  constructor(
    /** The filter the app manages, or null if none was selected yet. */
    readonly filterPath: string | null,
    /** Ids of the presets the user enabled; ids because this is what gets saved. */
    readonly enabledPresetIds: readonly string[],
  ) {}

  static readonly empty = new Settings(null, []);

  withFilterPath(filterPath: string | null): Settings {
    return new Settings(filterPath, this.enabledPresetIds);
  }

  /** Returns this same object when nothing changes. */
  withEnabled(presetId: string, enabled: boolean): Settings {
    if (enabled === this.enabledPresetIds.includes(presetId)) return this;
    const others = this.enabledPresetIds.filter((id) => id !== presetId);
    return new Settings(this.filterPath, enabled ? [...others, presetId] : others);
  }

  toJson(): unknown {
    return { filterPath: this.filterPath, enabledPresets: this.enabledPresetIds };
  }

  static fromJson(data: unknown): Settings {
    const fields = (typeof data === "object" && data !== null ? data : {}) as Record<
      string,
      unknown
    >;
    const filterPath = typeof fields.filterPath === "string" ? fields.filterPath : null;
    const enabled = Array.isArray(fields.enabledPresets)
      ? fields.enabledPresets.filter((id): id is string => typeof id === "string")
      : [];
    return new Settings(filterPath, enabled);
  }
}

/** Reads and writes a JSON file, returning `fallback` when the file doesn't exist yet. */
export class JsonFile<T> {
  constructor(
    readonly path: string,
    private readonly fs: FileSystem,
    private readonly read: (data: unknown) => T,
    private readonly write: (value: T) => unknown,
  ) {}

  async load(fallback: T): Promise<T> {
    if (!(await this.fs.exists(this.path))) return fallback;
    return this.read(JSON.parse(await this.fs.readText(this.path)));
  }

  save(value: T): Promise<void> {
    return this.fs.writeTextAtomic(this.path, JSON.stringify(this.write(value), null, 2) + "\n");
  }
}
