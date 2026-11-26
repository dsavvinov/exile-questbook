import type { FilterDocument, Line, TopLevelItem } from "./syntax.ts";

/** Renders a syntax tree back to filter text. Inverse of parseFilter for parsed documents. */
export function renderFilter(document: FilterDocument): string {
  const out: string[] = document.bom ? ["﻿"] : [];
  for (const item of document.items) renderItem(item, out);
  return out.join("");
}

function renderItem(item: TopLevelItem, out: string[]): void {
  if (item.kind === "block") {
    renderLine(item.header, out);
    for (const line of item.body) renderLine(line, out);
  } else {
    renderLine(item, out);
  }
}

export function renderLine(line: Line, out: string[] = []): string[] {
  out.push(line.indent);
  for (const token of line.tokens) out.push(token.space, token.text);
  out.push(line.trailing, line.comment ?? "", line.eol);
  return out;
}
