import type { AnswerItem, PromptPopularity, SortMode } from "./types";

/** Mirrors Krillion's own `answerCount()` lookup safely. */
export function getAnswerCount(
  popularity: PromptPopularity | undefined,
  answerKey: string,
): number {
  if (!popularity || !Object.hasOwn(popularity, answerKey)) {
    return 0;
  }
  const value = popularity[answerKey];
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0
    ? value
    : 0;
}

/** Deterministic PRNG (Mulberry32) so a shuffle seed produces a stable random order. */
function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Generate a fresh 32-bit random seed for Fisher-Yates shuffling. */
export function createShuffleSeed(): number {
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return buf[0] || 1;
  }
  return (Math.floor(Math.random() * 0xffffffff) >>> 0) || 1;
}

/** Fisher-Yates shuffle returning a new array without mutating the input. */
export function shuffleAnswers(items: readonly AnswerItem[], seed: number): AnswerItem[] {
  const result = items.slice();
  const rng = createRng(seed);
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = result[i];
    result[i] = result[j];
    result[j] = tmp;
  }
  return result;
}

const collator = new Intl.Collator();

export function compareByAnswer(a: AnswerItem, b: AnswerItem): number {
  return collator.compare(a.answer, b.answer);
}

export interface SortOptions {
  mode: SortMode;
  popularity?: PromptPopularity;
  shuffleSeed?: number;
}

/**
 * Sort the full answer list according to the selected mode:
 * - "default": returns a shallow copy of the original order.
 * - "popularity-desc": descending by player count; 0/missing sort last; ties broken A–Z.
 * - "popularity-asc": ascending by player count (0/missing first); ties broken A–Z.
 * - "random": stable Fisher-Yates shuffle keyed by `shuffleSeed`.
 */
export function sortAnswers(
  original: readonly AnswerItem[],
  options: SortOptions,
): AnswerItem[] {
  if (options.mode === "default") {
    return original.slice();
  }

  if (options.mode === "random") {
    return shuffleAnswers(original, options.shuffleSeed ?? 1);
  }

  // Precompute counts once (Schwartzian transform) so sorting 16k+ answers stays fast.
  const pop = options.popularity;
  const ascending = options.mode === "popularity-asc";
  const decorated = original.map((item) => ({
    item,
    count: getAnswerCount(pop, item.answer),
  }));

  decorated.sort((a, b) => {
    const diff = ascending ? a.count - b.count : b.count - a.count;
    return diff !== 0 ? diff : collator.compare(a.item.answer, b.item.answer);
  });

  return decorated.map((entry) => entry.item);
}
