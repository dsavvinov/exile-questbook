import { CustomCounter, CustomFlag, StashItemCount } from "@questbook/player-state";
import type { Preset } from "@questbook/presets";
import { homedir } from "node:os";
import { join } from "node:path";
import { App } from "./app.ts";

const usage = `Usage: questbook <command>

  status                          managed filter, presets, player state
  select-filter <path>            manage this .filter file
  enable <preset-id>              enable a preset
  disable <preset-id>             disable a preset
  set-flag <name> <true|false>    set a custom flag
  set-counter <name> <number>     set a custom counter
  set-item-count <base type> <n>  set a stash item count (until stash scanning exists)

Data is kept in $QUESTBOOK_HOME (default ~/.exile-questbook).`;

class UsageError extends Error {}

async function main(args: readonly string[]): Promise<void> {
  const [command, ...rest] = args;
  if (command === undefined || command === "help" || command === "--help") {
    console.log(usage);
    return;
  }

  const home = process.env.QUESTBOOK_HOME ?? join(homedir(), ".exile-questbook");
  const app = await App.start({ home });
  try {
    await run(app, command, rest);
  } finally {
    await app.stop();
  }
}

async function run(app: App, command: string, args: readonly string[]): Promise<void> {
  const arg = (index: number, name: string): string => {
    const value = args[index];
    if (value === undefined) throw new UsageError(`Missing <${name}>`);
    return value;
  };
  const preset = (id: string): Preset => {
    const found = app.presets.byId(id);
    if (!found) throw new UsageError(`Unknown preset "${id}"`);
    return found;
  };
  const number = (text: string): number => {
    const value = Number(text);
    if (!Number.isFinite(value)) throw new UsageError(`Not a number: ${text}`);
    return value;
  };

  switch (command) {
    case "status":
      break;
    case "select-filter":
      await app.selectFilter(arg(0, "path"));
      break;
    case "enable":
      await app.enable(preset(arg(0, "preset-id")));
      break;
    case "disable":
      await app.disable(preset(arg(0, "preset-id")));
      break;
    case "set-flag": {
      const value = arg(1, "true|false");
      if (value !== "true" && value !== "false") throw new UsageError("Expected true or false");
      await app.state.set(new CustomFlag(arg(0, "name")), value === "true");
      break;
    }
    case "set-counter":
      await app.state.set(new CustomCounter(arg(0, "name")), number(arg(1, "number")));
      break;
    case "set-item-count":
      await app.state.set(new StashItemCount(arg(0, "base type")), number(arg(1, "n")));
      break;
    default:
      throw new UsageError(`Unknown command "${command}"`);
  }
  await app.bus.idle();
  await printStatus(app);
}

async function printStatus(app: App): Promise<void> {
  console.log(`Managed filter: ${app.filterPath ?? "(none selected)"}`);
  const enabled = new Set(app.presets.enabledPresets());
  const applied = new Set(app.presets.appliedPresets());
  const inFile = new Set(await app.appliedInFile());
  console.log("\nPresets (enabled / applied / in file):");
  for (const preset of app.presets.all()) {
    const marks = [enabled.has(preset), applied.has(preset), inFile.has(preset.id)]
      .map((on) => (on ? "x" : " "))
      .join(" ");
    console.log(`  [${marks}] ${preset.id} — ${preset.name}`);
  }
  const entries = app.state.entries();
  console.log("\nPlayer state:");
  if (entries.length === 0) console.log("  (empty)");
  for (const { key, value } of entries) console.log(`  ${key.id} = ${String(value)}`);
}

main(process.argv.slice(2)).catch((error: unknown) => {
  console.error(error instanceof UsageError ? `${error.message}\n\n${usage}` : error);
  process.exitCode = 1;
});
