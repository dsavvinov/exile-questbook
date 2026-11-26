import type { BlockVisibility, KeywordCategory } from "./keywords.ts";

/**
 * Lossless syntax tree of a loot filter. Every byte of the source is stored somewhere in the
 * tree (tokens, whitespace, comments, line endings), so rendering the tree reproduces the
 * source exactly.
 */

export type Eol = "\r\n" | "\n" | "";

export type TokenKind =
  | "word" // Show, BaseType, True, Red, AAAA
  | "number" // 45, -1
  | "string" // "Offering to the Goddess" (text includes the quotes)
  | "operator" // == != = ! < <= > >=
  | "invalid"; // e.g. an unterminated string

export interface Token {
  readonly kind: TokenKind;
  /** Whitespace before the token. Empty for the first token of a line (see Line.indent). */
  readonly space: string;
  readonly text: string;
}

/** Layout shared by all lines: `indent tokens... trailing comment eol`. */
interface LineLayout {
  readonly indent: string;
  readonly tokens: readonly Token[];
  /** Whitespace after the last token, before the comment or the end of line. */
  readonly trailing: string;
  /** Comment including its leading `#`, or null. */
  readonly comment: string | null;
  readonly eol: Eol;
}

export interface BlankLine extends LineLayout {
  readonly kind: "blank";
}

export interface CommentLine extends LineLayout {
  readonly kind: "comment";
}

export interface HeaderLine extends LineLayout {
  readonly kind: "header";
  readonly visibility: BlockVisibility;
}

export interface RuleLine extends LineLayout {
  readonly kind: "rule";
  /** Text of the first token. */
  readonly keyword: string;
  /** Undefined for unknown keywords (reported as a diagnostic). */
  readonly category: KeywordCategory | undefined;
  /** Operator directly after the keyword, if any. */
  readonly operator: string | null;
  /** Tokens after the keyword and operator. */
  readonly values: readonly Token[];
}

/** `Import "file.filter" [Optional]`: pulls another filter's contents in at this point. */
export interface ImportLine extends LineLayout {
  readonly kind: "import";
  /** File path without quotes, or null if missing. */
  readonly path: string | null;
  readonly optional: boolean;
}

export type TriviaLine = BlankLine | CommentLine;
export type Line = TriviaLine | HeaderLine | RuleLine | ImportLine;

/** A Show/Hide/Minimal header and its body, up to and including its last rule. */
export interface Block {
  readonly kind: "block";
  readonly header: HeaderLine;
  /** Rules and the comments/blank lines between them. */
  readonly body: readonly (RuleLine | TriviaLine)[];
}

/**
 * Top-level items in source order. Comments and blank lines between blocks are top-level
 * trivia; an Import ends the current block; a rule before the first block is a top-level rule
 * (and a diagnostic).
 */
export type TopLevelItem = Block | TriviaLine | RuleLine | ImportLine;

export interface FilterDocument {
  readonly bom: boolean;
  readonly items: readonly TopLevelItem[];
}

export type DiagnosticCode =
  | "UnknownKeyword"
  | "RuleOutsideBlock"
  | "UnterminatedString"
  | "UnexpectedToken"
  | "InvalidImport";

export interface Diagnostic {
  readonly code: DiagnosticCode;
  readonly message: string;
  /** 1-based. */
  readonly line: number;
  /** 1-based. */
  readonly column: number;
}

export interface ParseResult {
  readonly document: FilterDocument;
  readonly diagnostics: readonly Diagnostic[];
}
