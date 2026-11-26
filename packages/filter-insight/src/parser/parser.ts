import {
  importKeyword,
  importOptionalFlag,
  isBlockVisibility,
  keywordCategory,
} from "./keywords.ts";
import { lexLine, splitLines, type LexedLine } from "./lexer.ts";
import type {
  Block,
  Diagnostic,
  DiagnosticCode,
  HeaderLine,
  ImportLine,
  ParseResult,
  RuleLine,
  TopLevelItem,
  Token,
  TriviaLine,
} from "./syntax.ts";

const BOM = "﻿";

/**
 * Parses loot filter text into a lossless syntax tree. Never throws: problems are reported as
 * diagnostics, and the tree still renders back to the exact input.
 */
export function parseFilter(text: string): ParseResult {
  const bom = text.startsWith(BOM);
  const diagnostics: Diagnostic[] = [];
  const items: TopLevelItem[] = [];

  let header: HeaderLine | null = null;
  let body: (RuleLine | TriviaLine)[] = [];

  const report = (code: DiagnosticCode, message: string, line: number, column: number) =>
    diagnostics.push({ code, message, line, column });

  const closeBlock = () => {
    if (!header) return;
    // Comments and blank lines after the block's last rule belong to the top level.
    let end = body.length;
    while (end > 0 && body[end - 1]!.kind !== "rule") end--;
    const block: Block = { kind: "block", header, body: body.slice(0, end) };
    items.push(block, ...(body.slice(end) as TriviaLine[]));
    header = null;
    body = [];
  };

  const rawLines = splitLines(bom ? text.slice(BOM.length) : text);
  rawLines.forEach((raw, index) => {
    const lineNumber = index + 1;
    const lexed = lexLine(raw);
    const columnOf = (tokenIndex: number) => lexed.columns[tokenIndex]!;

    lexed.tokens.forEach((token, i) => {
      if (token.kind === "invalid") {
        report("UnterminatedString", "Unterminated string", lineNumber, columnOf(i));
      }
    });

    const first = lexed.tokens[0];
    if (!first) {
      const trivia: TriviaLine = {
        kind: lexed.comment === null ? "blank" : "comment",
        ...layout(lexed),
      };
      if (header) body.push(trivia);
      else items.push(trivia);
      return;
    }

    if (first.kind === "word" && isBlockVisibility(first.text)) {
      closeBlock();
      header = { kind: "header", visibility: first.text, ...layout(lexed) };
      if (lexed.tokens.length > 1) {
        report(
          "UnexpectedToken",
          `Unexpected ${quote(lexed.tokens[1]!)} after ${first.text}`,
          lineNumber,
          columnOf(1),
        );
      }
      return;
    }

    if (first.kind === "word" && first.text === importKeyword) {
      closeBlock();
      const [, path, flag, extra] = lexed.tokens;
      const optional = flag?.kind === "word" && flag.text === importOptionalFlag;
      const line: ImportLine = {
        kind: "import",
        path: path?.kind === "string" ? path.text.slice(1, -1) : null,
        optional,
        ...layout(lexed),
      };
      if (line.path === null) {
        report(
          "InvalidImport",
          "Import expects a quoted file name",
          lineNumber,
          columnOf(path ? 1 : 0),
        );
      } else if (flag && !optional) {
        report("InvalidImport", `Expected Optional, found ${quote(flag)}`, lineNumber, columnOf(2));
      } else if (extra) {
        report("InvalidImport", `Unexpected ${quote(extra)} after Import`, lineNumber, columnOf(3));
      }
      items.push(line);
      return;
    }

    const rule = toRule(lexed);
    if (first.kind !== "word") {
      report(
        "UnexpectedToken",
        `Expected a keyword, found ${quote(first)}`,
        lineNumber,
        columnOf(0),
      );
    } else if (!rule.category) {
      report("UnknownKeyword", `Unknown keyword "${first.text}"`, lineNumber, columnOf(0));
    } else if (rule.category === "continue" && lexed.tokens.length > 1) {
      report(
        "UnexpectedToken",
        `Unexpected ${quote(lexed.tokens[1]!)} after Continue`,
        lineNumber,
        columnOf(1),
      );
    } else {
      // Only one operator is allowed, directly after the keyword.
      const operatorIndex = rule.operator !== null ? 1 : -1;
      const misplaced = lexed.tokens.findIndex(
        (t, i) => t.kind === "operator" && i !== operatorIndex,
      );
      if (misplaced !== -1) {
        report(
          "UnexpectedToken",
          `Unexpected operator ${quote(lexed.tokens[misplaced]!)}`,
          lineNumber,
          columnOf(misplaced),
        );
      }
    }

    if (header) {
      body.push(rule);
    } else {
      report(
        "RuleOutsideBlock",
        "Rule outside of a Show/Hide/Minimal block",
        lineNumber,
        columnOf(0),
      );
      items.push(rule);
    }
  });
  closeBlock();

  return { document: { bom, items }, diagnostics };
}

/** Token text for messages; strings already carry their quotes. */
function quote(token: Token): string {
  return token.kind === "string" ? token.text : `"${token.text}"`;
}

function layout(lexed: LexedLine) {
  return {
    indent: lexed.indent,
    tokens: lexed.tokens,
    trailing: lexed.trailing,
    comment: lexed.comment,
    eol: lexed.eol,
  };
}

function toRule(lexed: LexedLine): RuleLine {
  const [keyword, second] = lexed.tokens;
  const hasOperator = second?.kind === "operator";
  return {
    kind: "rule",
    keyword: keyword!.text,
    category: keyword!.kind === "word" ? keywordCategory(keyword!.text) : undefined,
    operator: hasOperator ? second.text : null,
    values: lexed.tokens.slice(hasOperator ? 2 : 1),
    ...layout(lexed),
  };
}
