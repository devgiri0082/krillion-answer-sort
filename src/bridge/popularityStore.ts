import { extractDateFromUrl } from "../core/format";
import type { PopularityResponse, PromptPopularity } from "../core/types";

type Listener = (payload: PopularityResponse) => void;

const cache = new Map<string, PopularityResponse>();
const unavailableDates = new Set<string>();
const inFlight = new Map<string, Promise<PopularityResponse | null>>();
const listeners = new Set<Listener>();

let latestDate: string | null = null;
let fetchPatched = false;

function isValidPopularityPayload(value: unknown): value is PopularityResponse {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.date === "string" &&
    typeof candidate.asOf === "string" &&
    !!candidate.prompts &&
    typeof candidate.prompts === "object"
  );
}

function storePayload(payload: PopularityResponse, notify = true): void {
  const existing = cache.get(payload.date);
  cache.set(payload.date, payload);
  latestDate = payload.date;
  unavailableDates.delete(payload.date);
  if (notify && (!existing || existing.asOf !== payload.asOf)) {
    for (const listener of listeners) {
      listener(payload);
    }
  }
}

function getRequestUrl(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.href;
  return input.url;
}

/**
 * Intercept `window.fetch` for `/api/answer-popularity?date=...` responses so we
 * reuse the site's own API calls without duplicating network traffic.
 */
export function installPopularityInterceptor(): void {
  if (fetchPatched || typeof window.fetch !== "function") return;
  fetchPatched = true;

  const originalFetch = window.fetch.bind(window);
  window.fetch = async function patchedFetch(
    input: RequestInfo | URL,
    init?: RequestInit,
  ): Promise<Response> {
    const response = await originalFetch(input, init);
    try {
      const url = getRequestUrl(input);
      if (url.includes("/api/answer-popularity")) {
        const reqDate = extractDateFromUrl(url);
        if (response.status === 403 && reqDate) {
          unavailableDates.add(reqDate);
        } else if (response.ok) {
          const clone = response.clone();
          clone
            .json()
            .then((data: unknown) => {
              if (isValidPopularityPayload(data)) {
                storePayload(data);
              }
            })
            .catch(() => {
              // Ignore JSON parse errors on non-standard responses
            });
        }
      }
    } catch {
      // Never interfere with the page's own fetch call
    }
    return response;
  };
}

export function registerPopularityFromContext(payload: unknown): void {
  if (isValidPopularityPayload(payload)) {
    storePayload(payload, false);
  }
}

export function subscribePopularity(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getPopularityPayload(date?: string | null): PopularityResponse | undefined {
  if (date && cache.has(date)) {
    return cache.get(date);
  }
  const urlDate = extractDateFromUrl(window.location.href);
  if (urlDate && cache.has(urlDate)) {
    return cache.get(urlDate);
  }
  if (latestDate && cache.has(latestDate)) {
    return cache.get(latestDate);
  }
  return undefined;
}

export function getPromptPopularity(
  promptId: string,
  contextPayload?: unknown,
): PromptPopularity | undefined {
  if (isValidPopularityPayload(contextPayload)) {
    storePayload(contextPayload, false);
    return contextPayload.prompts[promptId];
  }
  const payload = getPopularityPayload();
  return payload?.prompts[promptId];
}

export function isDateUnavailable(date: string): boolean {
  return unavailableDates.has(date);
}

/**
 * Fallback fetch for cases where the extension loaded after the page fetch
 * (or on an archive date page that hasn't fetched popularity yet).
 */
export function ensurePopularityFetched(date: string): Promise<PopularityResponse | null> {
  if (cache.has(date)) {
    return Promise.resolve(cache.get(date) ?? null);
  }
  if (unavailableDates.has(date)) {
    return Promise.resolve(null);
  }
  const existing = inFlight.get(date);
  if (existing) {
    return existing;
  }

  const promise = window
    .fetch(`/api/answer-popularity?date=${encodeURIComponent(date)}`)
    .then(async (res) => {
      if (res.status === 403 || !res.ok) {
        if (res.status === 403) unavailableDates.add(date);
        return null;
      }
      const data: unknown = await res.json();
      if (isValidPopularityPayload(data)) {
        storePayload(data);
        return data;
      }
      return null;
    })
    .catch(() => null)
    .finally(() => {
      inFlight.delete(date);
    });

  inFlight.set(date, promise);
  return promise;
}
