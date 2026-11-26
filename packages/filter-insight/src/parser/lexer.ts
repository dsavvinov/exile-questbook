import type { Eol, Token } from "./syntax.ts";

/** One physical line split into its layout parts. */
export interface LexedLine {
  readonly indent: string;
  readonly tokens: readonly Token[];
  readonly trailing: string;
  readonly comment: string | null;
  readonly eol: Eol;
  /** 1-based column of each token, parallel to `tokens`. */
  readonly columns: readonly number[];
}

export interface RawLine {
  readonly text: string;
  readonly eol: Eol;
}

/** Splits text into lines, keeping each line's exact line ending. */
export function splitLines(text: string): RawLine[] {
  const lines: RawLine[] = [];
  let start = 0;
  for (;;) {
    const newline = text.indexOf("\n", start);
    if (newline === -1) {
      // A final line without a line ending. An empty one only exists if the text is empty
      // or doesn't end with a newline.
      if (start < text.length) lines.push({ text: text.slice(start), eol: "" });
      return lines;
    }
    const crlf = newline > start && text[newline - 1] === "\r";
    lines.push({
      text: text.slice(start, crlf ? newline - 1 : newline),
      eol: crlf ? "\r\n" : "\n",
    });
    start = newline + 1;
  }
}

// Operators from the official reference. Longer ones first, so "<=" is not read as "<" and "=".
const operators = ["==", "!=", "<=", ">=", "=", "!", "<", ">"] as const;

const isSpace = (c: string | undefined) => c === " " || c === "\t";
const isOperatorStart = (c: string | undefined) => c === "=" || c === "!" || c === "<" || c === ">";

export function lexLine({ text, eol }: RawLine): LexedLine {
  let pos = 0;
  while (isSpace(text[pos])) pos++;
  const indent = text.slice(0, pos);

  const tokens: Token[] = [];
  const columns: number[] = [];
  let space = "";
  let comment: string | null = null;

  while (pos < text.length) {
    const c = text[pos];
    const start = pos;

    if (isSpace(c)) {
      while (isSpace(text[pos])) pos++;
      space = text.slice(start, pos);
      continue;
    }

    if (c === "#") {
      comment = text.slice(pos);
      break;
    }

    let token: Token;
    if (c === '"') {
      const close = text.indexOf('"', pos + 1);
      if (close === -1) {
        pos = text.length;
        token = { kind: "invalid", space, text: text.slice(start) };
      } else {
        pos = close + 1;
        token = { kind: "string", space, text: text.slice(start, pos) };
      }
    } else if (isOperatorStart(c)) {
      const op = operators.find((o) => text.startsWith(o, pos))!;
      pos += op.length;
      token = { kind: "operator", space, text: op };
    } else {
      while (pos < text.length) {
        const d = text[pos];
        if (isSpace(d) || d === "#" || d === '"' || isOperatorStart(d)) break;
        pos++;
      }
      const word = text.slice(start, pos);
      token = { kind: /^-?\d+$/.test(word) ? "number" : "word", space, text: word };
    }
    tokens.push(token);
    columns.push(start + 1);
    space = "";
  }

  return { indent, tokens, trailing: space, comment, eol, columns };
}
