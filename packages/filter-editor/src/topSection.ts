import {
  parseFilter,
  renderLine,
  type Eol,
  type FilterDocument,
  type Line,
  type TopLevelItem,
} from "@questbook/filter-insight";
import type { Preset } from "@questbook/presets";
import { ManagedSectionError, PresetPlacementError, RulesBeforeFirstBlockError } from "./errors.ts";
import type { PlacementStrategy } from "./strategy.ts";

export const SECTION_BEGIN = "# ==== exile-questbook:begin (managed section, do not edit) ====";
export const SECTION_END = "# ==== exile-questbook:end ====";
const BEGIN_PREFIX = "# ==== exile-questbook:begin";
const END_PREFIX = "# ==== exile-questbook:end";
const PRESET_HEADER = /^# ---- preset: ([a-z0-9][a-z0-9-]*) ----$/;

/**
 * Fallback placement: all applied presets live in one marked section at the very top of the
 * file, so they take priority over every block of the user's filter.
 *
 *   # ==== exile-questbook:begin (managed section, do not edit) ====
 *   # ---- preset: hide-offerings ----
 *   Hide
 *       BaseType == "Offering to the Goddess"
 *
 *   # ==== exile-questbook:end ====
 *   ...the user's filter, unchanged...
 *
 * The section is always rewritten as a whole. Removing it restores the original file exactly.
 * Damaged markers (duplicated, missing, out of order, inside a block) are an error: the
 * strategy never guesses which lines belong to it.
 */
export class TopSectionStrategy implements PlacementStrategy {
  apply(document: FilterDocument, presets: readonly Preset[]): FilterDocument {
    const section = findSection(document);
    const rest = section
      ? [...document.items.slice(0, section.begin), ...document.items.slice(section.end + 1)]
      : document.items;
    if (presets.length === 0) return { bom: document.bom, items: rest };

    requireNoRulesBeforeFirstBlock(document);
    return { bom: document.bom, items: [...buildSection(presets, detectEol(document)), ...rest] };
  }

  appliedPresetIds(document: FilterDocument): string[] {
    const section = findSection(document);
    if (!section) return [];
    const ids: string[] = [];
    for (const item of document.items.slice(section.begin + 1, section.end)) {
      if (item.kind !== "comment") continue;
      const match = PRESET_HEADER.exec(item.comment ?? "");
      if (match) ids.push(match[1]!);
    }
    return ids;
  }
}

/** Top-level item indexes of the begin and end markers. */
interface SectionBounds {
  readonly begin: number;
  readonly end: number;
}

function findSection(document: FilterDocument): SectionBounds | null {
  let begin: { index: number; line: number } | null = null;
  let end: { index: number; line: number } | null = null;

  for (const { line, lineNumber, topLevelIndex } of allLines(document)) {
    const marker = markerOf(line);
    if (!marker) continue;
    if (topLevelIndex === null) throw new ManagedSectionError("MarkerInsideBlock", lineNumber);
    if (marker === "begin") {
      if (begin) throw new ManagedSectionError("DuplicateBegin", lineNumber);
      begin = { index: topLevelIndex, line: lineNumber };
    } else {
      if (end) throw new ManagedSectionError("DuplicateEnd", lineNumber);
      end = { index: topLevelIndex, line: lineNumber };
    }
  }

  if (begin && !end) throw new ManagedSectionError("MissingEnd", begin.line);
  if (end && !begin) throw new ManagedSectionError("MissingBegin", end.line);
  if (begin && end && end.index < begin.index) {
    throw new ManagedSectionError("EndBeforeBegin", end.line);
  }
  return begin && end ? { begin: begin.index, end: end.index } : null;
}

function markerOf(line: Line): "begin" | "end" | null {
  if (line.kind !== "comment" || line.comment === null) return null;
  if (line.comment.startsWith(BEGIN_PREFIX)) return "begin";
  if (line.comment.startsWith(END_PREFIX)) return "end";
  return null;
}

/**
 * Rules before the first block belong to no block. Once the section is above them, they would
 * become part of the section's last block.
 */
function requireNoRulesBeforeFirstBlock(document: FilterDocument): void {
  for (const { line, lineNumber } of allLines(document)) {
    if (line.kind === "header" || line.kind === "import") return;
    if (line.kind === "rule") throw new RulesBeforeFirstBlockError(lineNumber);
  }
}

/** Every line in source order, with its line number and top-level index (null inside a block). */
function* allLines(document: FilterDocument) {
  let lineNumber = 0;
  for (const [index, item] of document.items.entries()) {
    if (item.kind === "block") {
      for (const line of [item.header, ...item.body]) {
        yield { line: line as Line, lineNumber: ++lineNumber, topLevelIndex: null };
      }
    } else {
      yield { line: item as Line, lineNumber: ++lineNumber, topLevelIndex: index as number | null };
    }
  }
}

/** The file's line ending: the first one found, or "\n" for files without any. */
function detectEol(document: FilterDocument): Eol {
  for (const { line } of allLines(document)) if (line.eol !== "") return line.eol;
  return "\n";
}

function buildSection(presets: readonly Preset[], eol: Eol): TopLevelItem[] {
  const placed = new Set<string>();
  const lines: string[] = [SECTION_BEGIN];
  for (const preset of presets) {
    if (placed.has(preset.id)) throw new PresetPlacementError(preset.id, "applied more than once");
    placed.add(preset.id);
    if (placed.size > 1) lines.push("");
    lines.push(`# ---- preset: ${preset.id} ----`, ...presetLines(preset));
  }
  lines.push("", SECTION_END);

  const { document, diagnostics } = parseFilter(lines.map((l) => l + eol).join(""));
  if (diagnostics.length > 0) {
    throw new Error(`Generated section doesn't parse: ${diagnostics[0]!.message}`);
  }
  return [...document.items];
}

/** The preset's lines without line endings or trailing blank lines. */
function presetLines(preset: Preset): string[] {
  const lines: string[] = [];
  for (const { line } of allLines(preset.blocks)) {
    if (markerOf(line) || PRESET_HEADER.test(line.comment ?? "")) {
      throw new PresetPlacementError(preset.id, "contains a managed section marker");
    }
    lines.push(renderLine({ ...line, eol: "" }).join(""));
  }
  while (lines.length > 0 && lines.at(-1)!.trim() === "") lines.pop();
  return lines;
}
