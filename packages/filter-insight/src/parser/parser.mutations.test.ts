import { loadTestData } from "@questbook/test-support";
import { expect, test } from "vitest";
import { parseFilter } from "./parser.ts";
import { renderFilter } from "./render.ts";

/**
 * Broken input must never make the parser throw or lose bytes: take slices of a real filter,
 * damage them, and check the round trip still holds.
 */
test("damaged filter slices still round-trip", () => {
  const source = loadTestData("filters/neversink-8.21.1/1-regular.filter");
  const random = seededRandom(20261126);
  const pick = (n: number) => Math.floor(random() * n);
  const junk = ['"', "#", "\r", "\n", "\r\n", "=", "!", ">=", " ", "\t", "Show", "﻿", "x"];

  for (let i = 0; i < 2000; i++) {
    const start = pick(source.length);
    let text = source.slice(start, start + 50 + pick(2000));
    for (let m = 1 + pick(4); m > 0; m--) {
      const at = pick(text.length + 1);
      const deleted = pick(3) === 0 ? pick(20) : 0;
      text =
        text.slice(0, at) + (deleted > 0 ? "" : junk[pick(junk.length)]) + text.slice(at + deleted);
    }

    const rendered = renderFilter(parseFilter(text).document);
    if (rendered !== text) {
      expect.fail(`Round trip failed for input ${JSON.stringify(text)}`);
    }
  }
});

/** Mulberry32: small deterministic PRNG so failures are reproducible. */
function seededRandom(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
