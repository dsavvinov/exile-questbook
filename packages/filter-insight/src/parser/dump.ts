import type { Line, ParseResult, Token } from "./syntax.ts";

/**
 * Human-readable outline of a parse result, used for golden files. Shows structure and token
 * kinds; exact whitespace is covered by the round-trip tests instead.
 */
export function dumpParseResult({ document, diagnostics }: ParseResult): string {
  const out: string[] = [`bom: ${document.bom ? "yes" : "no"}`];
  let lineNumber = 0;
  const emit = (line: Line, depth: number) => {
    lineNumber++;
    const prefix = `L${lineNumber}`.padEnd(5) + "  ".repeat(depth);
    out.push(prefix + describe(line) + (line.comment !== null ? `  ${line.comment}` : ""));
  };
  for (const item of document.items) {
    if (item.kind === "block") {
      emit(item.header, 0);
      for (const line of item.body) emit(line, 1);
    } else {
      emit(item, 0);
    }
  }
  out.push("diagnostics:");
  if (diagnostics.length === 0) out.push("  (none)");
  for (const d of diagnostics) out.push(`  L${d.line}:${d.column} ${d.code}: ${d.message}`);
  return out.join("\n") + "\n";
}

function describe(line: Line): string {
  switch (line.kind) {
    case "blank":
      return "blank";
    case "comment":
      return "comment";
    case "header":
      return `block ${line.visibility}`;
    case "import":
      return `import ${line.path === null ? "<missing>" : JSON.stringify(line.path)}${line.optional ? " optional" : ""}`;
    case "rule": {
      const parts = [line.category ?? "unknown", line.keyword];
      if (line.operator !== null) parts.push(`op(${line.operator})`);
      parts.push(...line.values.map(describeToken));
      return parts.join(" ");
    }
  }
}

function describeToken(token: Token): string {
  return token.kind === "string" ? token.text : `${token.kind}(${token.text})`;
}
