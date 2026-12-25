import { getAnswerKeyFromListItem } from "../bridge/reactFiber";
import { formatPlayerCount } from "../core/format";
import { getAnswerCount } from "../core/sort";
import type { PromptPopularity } from "../core/types";

const BADGE_ATTR = "data-kr-pop-count";

/**
 * Remove all extension-rendered player count spans from an answer list.
 */
export function clearCountBadges(listEl: HTMLUListElement): void {
  const badges = listEl.querySelectorAll(`[${BADGE_ATTR}]`);
  for (const badge of badges) {
    badge.remove();
  }
}

/**
 * Render (or update) player count spans on every visible `<li>` in the answer list
 * using Krillion's exact metadata typography classes.
 */
export function syncCountBadges(
  listEl: HTMLUListElement,
  popularity: PromptPopularity | undefined,
): void {
  const items = listEl.querySelectorAll<HTMLLIElement>("li");
  for (const li of items) {
    const answerKey = getAnswerKeyFromListItem(li);
    if (!answerKey) continue;

    const count = getAnswerCount(popularity, answerKey);
    const text = formatPlayerCount(count);

    let badge = li.querySelector<HTMLSpanElement>(`[${BADGE_ATTR}]`);
    if (badge) {
      if (badge.textContent !== text) {
        badge.textContent = text;
      }
      continue;
    }

    const contentWrap = li.querySelector<HTMLElement>("span.flex-1.min-w-0");
    if (!contentWrap) continue;

    badge = document.createElement("span");
    badge.setAttribute(BADGE_ATTR, "true");
    badge.className = "block font-mono-ui text-[12px] tabular-nums text-drift/70";
    badge.textContent = text;
    contentWrap.appendChild(badge);
  }
}
