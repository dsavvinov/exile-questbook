import type { FilterDocument } from "@questbook/filter-insight";
import type { Preset } from "@questbook/presets";

/**
 * Decides where and how preset blocks go into a filter. The top-of-file section is the
 * generic fallback; strategies for well-known filters (e.g. NeverSink) can place presets more
 * precisely.
 */
export interface PlacementStrategy {
  /**
   * Returns the document with exactly `presets` applied (in the given order), replacing
   * whatever this strategy applied before. An empty list removes all applied presets.
   */
  apply(document: FilterDocument, presets: readonly Preset[]): FilterDocument;

  /**
   * Ids of the presets currently applied in the document, in order. The file only records ids,
   * so this is where ids come back into the program.
   */
  appliedPresetIds(document: FilterDocument): string[];
}
