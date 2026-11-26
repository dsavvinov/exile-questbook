/*
 * Keyword sets follow the official item filter reference:
 * https://www.pathofexile.com/item-filter/about
 *
 * The page marks some keywords as PoE2-only, but the marks can't be reliably attributed to
 * keywords, so everything listed there is accepted. Real filters (testData/filters) must only
 * use a subset of these.
 */

export type KeywordCategory = "condition" | "action" | "continue";

const conditions = [
  "AlternateQuality",
  "AlwaysShow",
  "AnyEnchantment",
  "ArchnemesisMod",
  "AreaLevel",
  "BaseArmour",
  "BaseDefencePercentile",
  "BaseEnergyShield",
  "BaseEvasion",
  "BaseType",
  "BaseWard",
  "BlightedMap",
  "Class",
  "Corrupted",
  "CorruptedMods",
  "DropLevel",
  "ElderItem",
  "ElderMap",
  "EnchantmentPassiveNode",
  "EnchantmentPassiveNum",
  "Exceptional",
  "Fated",
  "Foulborn",
  "FracturedItem",
  "GemLevel",
  "HasCruciblePassiveTree",
  "HasEaterOfWorldsImplicit",
  "HasEnchantment",
  "HasExplicitMod",
  "HasImplicitMod",
  "HasInfluence",
  "HasSearingExarchImplicit",
  "HasVaalUniqueMod",
  "Height",
  "Identified",
  "Imbued",
  "IsVaalUnique",
  "ItemLevel",
  "LinkedSockets",
  "MapTier",
  "MemoryStrands",
  "MirageMap",
  "Mirrored",
  "Quality",
  "Rarity",
  "Replica",
  "Scourged",
  "ShapedMap",
  "ShaperItem",
  "SocketGroup",
  "Sockets",
  "StackSize",
  "SynthesisedItem",
  "TransfiguredGem",
  "TwiceCorrupted",
  "UberBlightedMap",
  "UnidentifiedItemTier",
  "Vestigial",
  "WaystoneTier",
  "Width",
  "ZanaMemory",
] as const;

const actions = [
  "CustomAlertSound",
  "CustomAlertSoundOptional",
  "DisableDropSound",
  "DisableDropSoundIfAlertSound",
  "EnableDropSound",
  "EnableDropSoundIfAlertSound",
  "MinimapIcon",
  "PlayAlertSound",
  "PlayAlertSoundPositional",
  "PlayEffect",
  "SetBackgroundColor",
  "SetBorderColor",
  "SetFontSize",
  "SetTextColor",
] as const;

/** Block headers. The official page notes Hide is for normal filters, Minimal for Ruthless. */
export const blockVisibilities = ["Show", "Hide", "Minimal"] as const;
export type BlockVisibility = (typeof blockVisibilities)[number];

/** Top-level statement: `Import "file.filter" [Optional]`. */
export const importKeyword = "Import";
export const importOptionalFlag = "Optional";

const categories = new Map<string, KeywordCategory>([
  ...conditions.map((k) => [k, "condition"] as const),
  ...actions.map((k) => [k, "action"] as const),
  ["Continue", "continue"],
]);

/** Category of a rule keyword, or undefined if the keyword is unknown. */
export function keywordCategory(keyword: string): KeywordCategory | undefined {
  return categories.get(keyword);
}

export function isBlockVisibility(word: string): word is BlockVisibility {
  return (blockVisibilities as readonly string[]).includes(word);
}
