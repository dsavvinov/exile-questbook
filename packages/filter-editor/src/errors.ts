export type ManagedSectionProblem =
  | "DuplicateBegin"
  | "DuplicateEnd"
  | "MissingBegin"
  | "MissingEnd"
  | "EndBeforeBegin"
  | "MarkerInsideBlock";

/** The filter's managed section is damaged; the editor won't touch the file. */
export class ManagedSectionError extends Error {
  constructor(
    readonly problem: ManagedSectionProblem,
    /** 1-based line of the offending marker. */
    readonly line: number,
  ) {
    super(`Managed section is damaged: ${problem} at line ${line}`);
    this.name = "ManagedSectionError";
  }
}

/**
 * The filter has rules before its first Show/Hide/Minimal block. Blocks inserted above them
 * would take those rules over, so the editor refuses such filters.
 */
export class RulesBeforeFirstBlockError extends Error {
  constructor(
    /** 1-based line of the first such rule. */
    readonly line: number,
  ) {
    super(`The filter has a rule outside of any block at line ${line}`);
    this.name = "RulesBeforeFirstBlockError";
  }
}

/** A preset can't be placed into the filter by this strategy. */
export class PresetPlacementError extends Error {
  constructor(
    readonly presetId: string,
    readonly reason: string,
  ) {
    super(`Preset "${presetId}" can't be placed: ${reason}`);
    this.name = "PresetPlacementError";
  }
}
