import type { FilterDocument } from "@questbook/filter-insight";
import type { Preset } from "@questbook/presets";
import type { PlacementStrategy } from "./strategy.ts";

/**
 * Applies presets to a filter through a placement strategy. Everything the strategy doesn't
 * touch stays exactly as it was.
 */
export class FilterEditor {
  constructor(private readonly strategy: PlacementStrategy) {}

  apply(document: FilterDocument, presets: readonly Preset[]): FilterDocument {
    return this.strategy.apply(document, presets);
  }

  appliedPresetIds(document: FilterDocument): string[] {
    return this.strategy.appliedPresetIds(document);
  }
}
