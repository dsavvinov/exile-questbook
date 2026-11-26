import { parseFilter, type FilterDocument } from "@questbook/filter-insight";
import type { PlayerPredicate, StateKey, StateReader, StateValue } from "@questbook/player-state";

const PRESET_ID = /^[a-z0-9][a-z0-9-]*$/;

export class InvalidPresetError extends Error {
  constructor(
    /** null when the problem is that the id itself is missing. */
    readonly presetId: string | null,
    readonly reason: string,
  ) {
    super(presetId === null ? `Preset: ${reason}` : `Preset "${presetId}": ${reason}`);
    this.name = "InvalidPresetError";
  }
}

export interface PresetInfo {
  /** Lowercase letters, digits and dashes, e.g. "hide-offerings-when-stocked". */
  readonly id: string;
  readonly name: string;
  readonly description: string;
  /** Filter text with one or more Show/Hide/Minimal blocks; parsed once, here. */
  readonly blocks: string;
}

/**
 * A set of filter blocks that can be applied to (written into) or unapplied from the managed
 * filter. Presets are immutable definitions; whether one is enabled or applied is tracked by
 * the PresetManager.
 */
export abstract class Preset {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly blocks: FilterDocument;

  protected constructor(info: PresetInfo) {
    this.id = info.id;
    this.name = info.name;
    this.description = info.description;
    this.blocks = parseBlocks(info);
  }

  /** States whose changes may change `shouldApply`. */
  abstract readonly watches: readonly StateKey<StateValue>[];

  /** Whether the preset should be applied while it is enabled, given the player state. */
  abstract shouldApply(state: StateReader): boolean;
}

/** Applied whenever it is enabled. */
export class SimplePreset extends Preset {
  readonly watches: readonly StateKey<StateValue>[] = [];

  constructor(info: PresetInfo) {
    super(info);
  }

  shouldApply(): boolean {
    return true;
  }
}

/**
 * Applied while it is enabled and its predicate holds. The predicate is re-evaluated when one
 * of the `watches` states changes; states the predicate reads but that aren't watched don't
 * trigger re-evaluation.
 */
export class SmartPreset extends Preset {
  readonly predicate: PlayerPredicate;
  readonly watches: readonly StateKey<StateValue>[];

  constructor(
    info: PresetInfo & {
      predicate: PlayerPredicate;
      watches: readonly StateKey<StateValue>[];
    },
  ) {
    super(info);
    if (info.watches.length === 0) {
      throw new InvalidPresetError(info.id, "a smart preset must watch at least one state");
    }
    this.predicate = info.predicate;
    this.watches = info.watches;
  }

  shouldApply(state: StateReader): boolean {
    return this.predicate.evaluate(state);
  }
}

function parseBlocks({ id, name, blocks }: PresetInfo): FilterDocument {
  if (!PRESET_ID.test(id)) {
    throw new InvalidPresetError(id, "id must be lowercase letters, digits and dashes");
  }
  if (name.trim() === "") throw new InvalidPresetError(id, "name must not be empty");

  const { document, diagnostics } = parseFilter(blocks);
  const [first] = diagnostics;
  if (first) {
    throw new InvalidPresetError(id, `blocks line ${first.line}: ${first.message}`);
  }
  if (document.items.some((item) => item.kind === "import")) {
    throw new InvalidPresetError(id, "blocks must not contain Import");
  }
  if (!document.items.some((item) => item.kind === "block")) {
    throw new InvalidPresetError(id, "blocks must contain at least one Show/Hide/Minimal block");
  }
  return document;
}
