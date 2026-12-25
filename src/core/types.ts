export type SortMode =
  | "default"
  | "popularity-desc"
  | "popularity-asc"
  | "random";

export function isPopularityMode(mode: SortMode): boolean {
  return mode === "popularity-desc" || mode === "popularity-asc";
}

export interface AnswerItem {
  answer: string;
  displayAnswer?: string;
  tier?: string;
  score?: number;
  quip?: string;
  aliases?: string[];
  [key: string]: unknown;
}

export type PromptPopularity = Record<string, number>;

export interface PopularityResponse {
  date: string;
  asOf: string;
  prompts: Record<string, PromptPopularity>;
}

export interface RoundSortState {
  mode: SortMode;
  shuffleSeed: number;
  /** Exact array order generated for the current mode + seed (or null when default). */
  sortedAnswers: AnswerItem[] | null;
}
