import type { SortMode } from "../core/types";

export const SORT_ROW_ATTR = "data-kr-sort-row";
export const SORT_SELECT_ATTR = "data-kr-sort-select";
export const SHUFFLE_BTN_ATTR = "data-kr-shuffle-btn";
const STYLE_ATTR = "data-kr-sort-style";

export interface SortControlHandlers {
  onModeChange: (mode: SortMode) => void;
  onShuffle: () => void;
}

export interface SortControlElements {
  row: HTMLDivElement;
  select: HTMLSelectElement;
  shuffleBtn: HTMLButtonElement;
  popularityDescOption: HTMLOptionElement;
  popularityAscOption: HTMLOptionElement;
}

/**
 * Inject minimal stylesheet matching Krillion's tier filter buttons
 * (transparent fill, hairline border, mono-ui 12px typography, dark native popup).
 */
function ensureSortStyles(): void {
  if (document.querySelector(`style[${STYLE_ATTR}]`)) return;
  const style = document.createElement("style");
  style.setAttribute(STYLE_ATTR, "true");
  style.textContent = `
    [${SORT_SELECT_ATTR}],
    [${SHUFFLE_BTN_ATTR}] {
      color-scheme: dark;
      background: transparent;
      border-color: var(--hairline);
      color: var(--color-foam);
      transition: background-color 120ms ease, border-color 120ms ease, color 120ms ease;
    }
    [${SORT_SELECT_ATTR}] {
      appearance: none;
      -webkit-appearance: none;
      padding-right: 1.5rem;
    }
    [${SORT_ROW_ATTR}] .kr-sort-select-wrap {
      position: relative;
      display: inline-flex;
      align-items: center;
      color: var(--color-foam);
    }
    [${SORT_ROW_ATTR}] .kr-sort-chevron {
      position: absolute;
      right: 0.45rem;
      width: 9px;
      height: 6px;
      pointer-events: none;
      opacity: 0.7;
    }
    [${SORT_SELECT_ATTR}][data-active="true"] {
      background-color: rgba(255, 255, 255, 0.08);
      border-color: var(--color-foam);
      color: var(--color-foam);
    }
    [${SORT_SELECT_ATTR}]:hover,
    [${SHUFFLE_BTN_ATTR}]:hover {
      background-color: rgba(255, 255, 255, 0.08);
      border-color: var(--color-foam);
    }
    [${SORT_SELECT_ATTR}]:focus-visible,
    [${SHUFFLE_BTN_ATTR}]:focus-visible {
      outline: 1px solid var(--color-lumen-cyan, var(--color-foam));
      outline-offset: 1px;
    }
    [${SORT_SELECT_ATTR}] option {
      background: var(--color-abyss, #0a1426);
      color: var(--color-foam, #e8f1f5);
    }
    [${SORT_SELECT_ATTR}] option:disabled {
      color: var(--color-drift, #7c93a8);
    }
  `;
  (document.head ?? document.documentElement).appendChild(style);
}

/**
 * Create the sort control row styled to match Krillion's tier filter buttons
 * (`All`, `Krillion`, `Deep Cut`, etc.) so it blends seamlessly into the sheet.
 */
export function createSortControls(handlers: SortControlHandlers): SortControlElements {
  ensureSortStyles();

  const row = document.createElement("div");
  row.setAttribute(SORT_ROW_ATTR, "true");
  row.className = "mb-2 flex flex-wrap items-center gap-1.5 font-mono-ui text-[12px]";

  const label = document.createElement("label");
  label.className = "flex items-center gap-1.5 text-drift/70";
  const labelText = document.createElement("span");
  labelText.textContent = "Sort";
  labelText.className = "text-drift/70";
  label.appendChild(labelText);

  const select = document.createElement("select");
  select.setAttribute(SORT_SELECT_ATTR, "true");
  select.setAttribute("aria-label", "Sort answers by order");
  select.className = "rounded border px-2 py-1 font-mono-ui text-[12px] cursor-pointer";

  const defaultOpt = document.createElement("option");
  defaultOpt.value = "default";
  defaultOpt.textContent = "Default (A–Z)";

  const popDescOpt = document.createElement("option");
  popDescOpt.value = "popularity-desc";
  popDescOpt.textContent = "Popularity (High → Low)";

  const popAscOpt = document.createElement("option");
  popAscOpt.value = "popularity-asc";
  popAscOpt.textContent = "Popularity (Low → High)";

  const randomOpt = document.createElement("option");
  randomOpt.value = "random";
  randomOpt.textContent = "Random";

  select.append(defaultOpt, popDescOpt, popAscOpt, randomOpt);

  const selectWrap = document.createElement("span");
  selectWrap.className = "kr-sort-select-wrap";
  const chevron = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  chevron.setAttribute("class", "kr-sort-chevron");
  chevron.setAttribute("viewBox", "0 0 10 6");
  chevron.setAttribute("fill", "none");
  chevron.setAttribute("aria-hidden", "true");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", "M1 1l4 4 4-4");
  path.setAttribute("stroke", "currentColor");
  path.setAttribute("stroke-width", "1.3");
  path.setAttribute("stroke-linecap", "square");
  chevron.appendChild(path);
  selectWrap.append(select, chevron);
  label.appendChild(selectWrap);

  const shuffleBtn = document.createElement("button");
  shuffleBtn.type = "button";
  shuffleBtn.setAttribute(SHUFFLE_BTN_ATTR, "true");
  shuffleBtn.setAttribute("aria-label", "Shuffle answers");
  shuffleBtn.title = "Shuffle answers";
  shuffleBtn.className = "rounded border px-2 py-1 font-mono-ui text-[12px] cursor-pointer";
  shuffleBtn.textContent = "↻ Shuffle";
  shuffleBtn.hidden = true;

  select.addEventListener("change", () => {
    const value = select.value;
    if (
      value === "default" ||
      value === "popularity-desc" ||
      value === "popularity-asc" ||
      value === "random"
    ) {
      handlers.onModeChange(value);
    }
  });

  shuffleBtn.addEventListener("click", () => {
    handlers.onShuffle();
  });

  row.append(label, shuffleBtn);

  return {
    row,
    select,
    shuffleBtn,
    popularityDescOption: popDescOpt,
    popularityAscOption: popAscOpt,
  };
}

export function syncSortControls(
  elements: SortControlElements,
  mode: SortMode,
  popularityAvailable: boolean,
): void {
  elements.popularityDescOption.disabled = !popularityAvailable;
  elements.popularityDescOption.textContent = popularityAvailable
    ? "Popularity (High → Low)"
    : "Popularity (High → Low · unavailable)";

  elements.popularityAscOption.disabled = !popularityAvailable;
  elements.popularityAscOption.textContent = popularityAvailable
    ? "Popularity (Low → High)"
    : "Popularity (Low → High · unavailable)";

  if (elements.select.value !== mode) {
    elements.select.value = mode;
  }

  elements.select.setAttribute("data-active", mode === "default" ? "false" : "true");
  elements.shuffleBtn.hidden = mode !== "random";
}

/**
 * Find the best insertion anchor inside Krillion's expanded round container
 * so the sort row sits directly above the search box (or above the `<ul>`).
 */
export function mountSortRow(container: HTMLElement, row: HTMLDivElement): void {
  const searchInput = container.querySelector<HTMLInputElement>('input[type="search"][aria-label="Search answers"]');
  const listEl = container.querySelector<HTMLUListElement>('ul[aria-label="Answers"]');
  const anchor = searchInput ?? listEl;

  if (anchor && anchor.parentElement === container) {
    if (row.parentElement !== container || row.nextElementSibling !== anchor) {
      container.insertBefore(row, anchor);
    }
    return;
  }

  if (row.parentElement !== container) {
    container.prepend(row);
  }
}

/** Find Krillion's native sort `<select>` inside the expanded round container (if present). */
export function findNativeSortSelect(container: HTMLElement): HTMLSelectElement | null {
  return container.querySelector<HTMLSelectElement>(
    `select[aria-label="Sort answers"]:not([${SORT_SELECT_ATTR}])`,
  );
}

/** Programmatically reset a React-controlled `<select>` without breaking its event wiring. */
export function setNativeSelectValue(select: HTMLSelectElement, value: string): void {
  if (select.value === value) return;
  const descriptor = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value");
  descriptor?.set?.call(select, value);
  select.dispatchEvent(new Event("change", { bubbles: true }));
}
