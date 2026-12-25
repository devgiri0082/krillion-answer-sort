import { describe, expect, it } from "vitest";
import { extractDateFromUrl, formatPlayerCount } from "../src/core/format";
import { getAnswerCount, shuffleAnswers, sortAnswers } from "../src/core/sort";
import type { AnswerItem } from "../src/core/types";

const sampleAnswers: AnswerItem[] = [
  { answer: "Alpha" },
  { answer: "Beta" },
  { answer: "Gamma" },
  { answer: "Delta" },
  { answer: "Epsilon" },
];

describe("getAnswerCount", () => {
  it("returns positive safe integers for own keys only", () => {
    const pop = { Alpha: 42, Zero: 0, Neg: -3, Float: 1.5 };
    expect(getAnswerCount(pop, "Alpha")).toBe(42);
    expect(getAnswerCount(pop, "Zero")).toBe(0);
    expect(getAnswerCount(pop, "Neg")).toBe(0);
    expect(getAnswerCount(pop, "Float")).toBe(0);
    expect(getAnswerCount(pop, "Missing")).toBe(0);
    expect(getAnswerCount(pop, "toString")).toBe(0);
    expect(getAnswerCount(undefined, "Alpha")).toBe(0);
  });
});

describe("sortAnswers", () => {
  it("preserves original order in default mode without mutating input", () => {
    const result = sortAnswers(sampleAnswers, { mode: "default" });
    expect(result).toEqual(sampleAnswers);
    expect(result).not.toBe(sampleAnswers);
  });

  it("sorts popularity descending, ties A-Z, and puts 0/missing last A-Z", () => {
    const pop = {
      Delta: 100,
      Beta: 50,
      Alpha: 50,
      Gamma: 0,
    };
    const result = sortAnswers(sampleAnswers, { mode: "popularity-desc", popularity: pop });
    expect(result.map((item) => item.answer)).toEqual([
      "Delta",
      "Alpha",
      "Beta",
      "Epsilon",
      "Gamma",
    ]);
  });

  it("sorts popularity ascending with 0/missing first and ties A-Z", () => {
    const pop = {
      Delta: 100,
      Beta: 50,
      Alpha: 50,
      Gamma: 0,
    };
    const result = sortAnswers(sampleAnswers, { mode: "popularity-asc", popularity: pop });
    expect(result.map((item) => item.answer)).toEqual([
      "Epsilon",
      "Gamma",
      "Alpha",
      "Beta",
      "Delta",
    ]);
  });

  it("produces deterministic random order for the same seed and different order for new seeds", () => {
    const items: AnswerItem[] = Array.from({ length: 30 }, (_, i) => ({
      answer: `Item ${String(i).padStart(2, "0")}`,
    }));
    const first = shuffleAnswers(items, 12345);
    const sameSeed = shuffleAnswers(items, 12345);
    const otherSeed = shuffleAnswers(items, 99999);

    expect(first).toEqual(sameSeed);
    expect(first.map((i) => i.answer)).not.toEqual(items.map((i) => i.answer));
    expect(first.map((i) => i.answer)).not.toEqual(otherSeed.map((i) => i.answer));
    expect(first).toHaveLength(items.length);
  });

  it("handles missing popularity map by sorting all items A-Z", () => {
    const shuffled = [sampleAnswers[2], sampleAnswers[0], sampleAnswers[1]];
    const desc = sortAnswers(shuffled, { mode: "popularity-desc" });
    const asc = sortAnswers(shuffled, { mode: "popularity-asc" });
    expect(desc.map((item) => item.answer)).toEqual(["Alpha", "Beta", "Gamma"]);
    expect(asc.map((item) => item.answer)).toEqual(["Alpha", "Beta", "Gamma"]);
  });
});

describe("formatPlayerCount", () => {
  it("formats singular, plural, zero, and thousands cleanly", () => {
    expect(formatPlayerCount(0)).toBe("0 players");
    expect(formatPlayerCount(-5)).toBe("0 players");
    expect(formatPlayerCount(1)).toBe("1 player");
    expect(formatPlayerCount(1507)).toBe("1,507 players");
  });
});

describe("extractDateFromUrl", () => {
  it("extracts YYYY-MM-DD from query params and archive paths", () => {
    Object.defineProperty(globalThis, "window", {
      value: { location: { origin: "https://krillion.io" } },
      configurable: true,
    });
    expect(extractDateFromUrl("/api/answer-popularity?date=2026-12-25")).toBe("2026-12-25");
    expect(extractDateFromUrl("https://krillion.io/archive/2026-11-03")).toBe("2026-11-03");
    expect(extractDateFromUrl("https://krillion.io/")).toBeNull();
  });
});
