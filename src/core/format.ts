/** Format a player count to match Krillion's phrasing (e.g. "0 players", "1 player", "1,234 players"). */
export function formatPlayerCount(count: number): string {
  const safe = Number.isSafeInteger(count) && count > 0 ? count : 0;
  return `${safe.toLocaleString()} ${safe === 1 ? "player" : "players"}`;
}

/** Extract a YYYY-MM-DD date string from a URL (query param `?date=` or `/archive/YYYY-MM-DD` path). */
export function extractDateFromUrl(urlString: string): string | null {
  try {
    const url = new URL(urlString, window.location.origin);
    const param = url.searchParams.get("date");
    if (param && /^\d{4}-\d{2}-\d{2}$/.test(param)) {
      return param;
    }
    const pathMatch = url.pathname.match(/\/archive\/(\d{4}-\d{2}-\d{2})(?:\/|$)/);
    if (pathMatch) {
      return pathMatch[1];
    }
  } catch {
    // Ignore malformed URLs
  }
  return null;
}
