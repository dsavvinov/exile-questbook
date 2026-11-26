import { predicateFromJson, stateKeyFromJson } from "@questbook/player-state";
import { readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { InvalidPresetError, SimplePreset, SmartPreset, type Preset } from "./preset.ts";

/**
 * Preset folder layout:
 *   <id>/preset.json   { "id", "name", "description", "kind": "simple" | "smart",
 *                        smart only: "predicate", "watches": [<state key>, ...] }
 *   <id>/blocks.filter the filter blocks
 */
export function loadPresetDirectory(dir: string): Preset {
  const json: unknown = JSON.parse(readFileSync(join(dir, "preset.json"), "utf8"));
  const preset = presetFromJson(json, readFileSync(join(dir, "blocks.filter"), "utf8"));
  if (preset.id !== basename(dir)) {
    throw new InvalidPresetError(preset.id, `folder name "${basename(dir)}" must equal the id`);
  }
  return preset;
}

/** Loads every preset folder inside `dir`, sorted by folder name. */
export function loadPresetDirectories(dir: string): Preset[] {
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
    .map((name) => loadPresetDirectory(join(dir, name)));
}

/** Presets shipped with the app (packages/presets/bundled). */
export function loadBundledPresets(): Preset[] {
  return loadPresetDirectories(fileURLToPath(new URL("../bundled/", import.meta.url)));
}

/** Builds a preset from its preset.json content and its blocks text. */
export function presetFromJson(data: unknown, blocks: string): Preset {
  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    throw new InvalidPresetError(null, "preset.json must contain an object");
  }
  const fields = data as Record<string, unknown>;
  if (typeof fields.id !== "string") throw new InvalidPresetError(null, `"id" must be a string`);
  const id = fields.id;
  const fail = (reason: string): never => {
    throw new InvalidPresetError(id, reason);
  };
  const text = (key: string): string =>
    typeof fields[key] === "string" ? fields[key] : fail(`"${key}" must be a string`);
  const allowOnly = (keys: string[]) => {
    const extra = Object.keys(fields).find((k) => !keys.includes(k));
    if (extra !== undefined) fail(`unexpected field "${extra}"`);
  };

  const common = ["id", "name", "description", "kind"];
  const info = { id, name: text("name"), description: text("description"), blocks };
  switch (fields.kind) {
    case "simple":
      allowOnly(common);
      return new SimplePreset(info);
    case "smart": {
      allowOnly([...common, "predicate", "watches"]);
      const { watches } = fields;
      if (!Array.isArray(watches)) return fail(`"watches" must be a list of state keys`);
      try {
        return new SmartPreset({
          ...info,
          predicate: predicateFromJson(fields.predicate),
          watches: watches.map((w: unknown) => stateKeyFromJson(w)),
        });
      } catch (error) {
        if (error instanceof InvalidPresetError) throw error;
        return fail((error as Error).message);
      }
    }
    default:
      return fail(`"kind" must be "simple" or "smart"`);
  }
}
