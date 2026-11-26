import { parseFilter, renderFilter, type FilterDocument } from "@questbook/filter-insight";
import { loadPresetDirectory, SimplePreset, type Preset } from "@questbook/presets";
import { expectGolden, loadTestData, testDataPath } from "@questbook/test-support";
import { describe, expect, test } from "vitest";
import {
  ManagedSectionError,
  PresetPlacementError,
  RulesBeforeFirstBlockError,
  type ManagedSectionProblem,
} from "./errors.ts";
import { FilterEditor } from "./filterEditor.ts";
import { TopSectionStrategy } from "./topSection.ts";

const editor = new FilterEditor(new TopSectionStrategy());

const preset = (id: string): Preset => loadPresetDirectory(testDataPath(`presets/${id}`));
const hideOfferings = preset("hide-offerings");
const showOfferingsBig = preset("show-offerings-big");
const hideWisdomScrolls = preset("hide-wisdom-scrolls");

const filter = (path: string): FilterDocument => parseFilter(loadTestData(path)).document;
const regularText = loadTestData("filters/neversink-8.21.1/1-regular.filter");
const regular = parseFilter(regularText).document;
const small = filter("filter-editor/inputs/small.filter");

/** Applies presets and renders the result, so tests compare exact bytes. */
const applied = (document: FilterDocument, presets: readonly Preset[]): string =>
  renderFilter(editor.apply(document, presets));

describe("golden outputs", () => {
  test("NeverSink regular + two presets", () => {
    expectGolden(
      applied(regular, [showOfferingsBig, hideWisdomScrolls]),
      "filter-editor/top-section/regular-two-presets.filter",
    );
  });

  test("small LF filter + one preset", () => {
    expectGolden(
      applied(small, [hideOfferings]),
      "filter-editor/top-section/small-one-preset.filter",
    );
  });

  test("empty filter + one preset", () => {
    expectGolden(
      applied(parseFilter("").document, [hideOfferings]),
      "filter-editor/top-section/empty-one-preset.filter",
    );
  });
});

describe("rewriting the section", () => {
  test("applying the same presets again changes nothing", () => {
    const once = editor.apply(regular, [showOfferingsBig, hideWisdomScrolls]);
    const twice = editor.apply(once, [showOfferingsBig, hideWisdomScrolls]);
    expect(renderFilter(twice) === renderFilter(once)).toBe(true);
  });

  test("applying no presets restores the original file", () => {
    const withSection = editor.apply(regular, [showOfferingsBig, hideWisdomScrolls]);
    expect(applied(withSection, []) === regularText).toBe(true);
  });

  test("no presets on a file without a section changes nothing", () => {
    expect(applied(regular, []) === regularText).toBe(true);
  });

  test("a different set replaces the previous one", () => {
    const first = editor.apply(small, [hideOfferings]);
    expect(applied(first, [hideWisdomScrolls, showOfferingsBig])).toBe(
      applied(small, [hideWisdomScrolls, showOfferingsBig]),
    );
  });

  test("applied preset ids are read back from the file, in order", () => {
    const out = editor.apply(regular, [showOfferingsBig, hideWisdomScrolls]);
    expect(editor.appliedPresetIds(out)).toEqual([showOfferingsBig.id, hideWisdomScrolls.id]);
    expect(editor.appliedPresetIds(regular)).toEqual([]);
  });
});

describe("filters the editor refuses", () => {
  const damaged: Array<[file: string, problem: ManagedSectionProblem, line: number]> = [
    ["broken-duplicate-begin", "DuplicateBegin", 2],
    ["broken-duplicate-end", "DuplicateEnd", 3],
    ["broken-missing-end", "MissingEnd", 1],
    ["broken-missing-begin", "MissingBegin", 4],
    ["broken-end-before-begin", "EndBeforeBegin", 1],
    ["broken-marker-inside-block", "MarkerInsideBlock", 3],
  ];

  test.each(damaged)("%s", (file, problem, line) => {
    const input = filter(`filter-editor/inputs/${file}.filter`);
    for (const presets of [[hideOfferings], []]) {
      expect(() => editor.apply(input, presets)).toThrow(new ManagedSectionError(problem, line));
    }
    expect(() => editor.appliedPresetIds(input)).toThrow(ManagedSectionError);
  });

  test("rules before the first block", () => {
    const input = filter("filter-editor/inputs/broken-rules-before-first-block.filter");
    expect(() => editor.apply(input, [hideOfferings])).toThrow(new RulesBeforeFirstBlockError(2));
  });
});

describe("presets the editor can't place", () => {
  test("the same preset twice", () => {
    expect(() => editor.apply(small, [hideOfferings, hideOfferings])).toThrow(
      new PresetPlacementError(hideOfferings.id, "applied more than once"),
    );
  });

  test("a preset containing a section marker", () => {
    const sneaky = new SimplePreset({
      id: "sneaky",
      name: "Sneaky",
      description: "",
      blocks: "# ---- preset: other ----\nShow\n",
    });
    expect(() => editor.apply(small, [sneaky])).toThrow(
      new PresetPlacementError("sneaky", "contains a managed section marker"),
    );
  });
});
