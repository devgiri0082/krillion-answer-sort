import {
  ensurePopularityFetched,
  getPromptPopularity,
  installPopularityInterceptor,
  registerPopularityFromContext,
  subscribePopularity,
} from "./bridge/popularityStore";
import {
  applyAnswersToFiber,
  findAnswerListHandle,
  isExtensionSortedArray,
} from "./bridge/reactFiber";
import { extractDateFromUrl } from "./core/format";
import { ENABLED_DATA_ATTR, isEnabledStateMessage } from "./core/settings";
import { createShuffleSeed, sortAnswers } from "./core/sort";
import {
  isPopularityMode,
  type PromptPopularity,
  type RoundSortState,
  type SortMode,
} from "./core/types";
import {
  createSortControls,
  findNativeSortSelect,
  mountSortRow,
  setNativeSelectValue,
  syncSortControls,
  type SortControlElements,
} from "./ui/controls";
import { clearCountBadges, syncCountBadges } from "./ui/countBadges";

const ANSWER_LIST_SELECTOR = 'ul[aria-label="Answers"]';

interface ListInstance {
  listEl: HTMLUListElement;
  container: HTMLElement;
  promptId: string;
  controls: SortControlElements;
  nativeSelectBound: WeakSet<HTMLSelectElement>;
  listObserver: MutationObserver;
  applyingNativeReset: boolean;
}

const roundStates = new Map<string, RoundSortState>();
const instances = new WeakMap<HTMLUListElement, ListInstance>();
const activeLists = new Set<HTMLUListElement>();

let scheduledScan = false;
let lastObservedUrl = "";
let enabled = true;

function getOrCreateRoundState(promptId: string): RoundSortState {
  let state = roundStates.get(promptId);
  if (!state) {
    state = {
      mode: "default",
      shuffleSeed: createShuffleSeed(),
      sortedAnswers: null,
    };
    roundStates.set(promptId, state);
  }
  return state;
}

function getRoundKey(promptId: string, contextDate: string | null): string {
  const date = contextDate ?? extractDateFromUrl(window.location.href) ?? "current";
  return `${date}:${promptId}`;
}

function hasUsablePopularity(pop: PromptPopularity | undefined): boolean {
  return !!pop && Object.keys(pop).length > 0;
}

function syncBadgesForList(
  listEl: HTMLUListElement,
  mode: SortMode,
  popularity: PromptPopularity | undefined,
): void {
  if (isPopularityMode(mode) && popularity) {
    syncCountBadges(listEl, popularity);
  } else {
    clearCountBadges(listEl);
  }
}

function applyRoundOrder(
  instance: ListInstance,
  forceResort: boolean,
  resetScroll: boolean,
): void {
  const handle = findAnswerListHandle(instance.listEl);
  if (!handle) return;

  if (handle.contextPopularity) {
    registerPopularityFromContext(handle.contextPopularity);
  }

  const contextDate = handle.contextPopularity?.date ?? null;
  const roundKey = getRoundKey(handle.promptId, contextDate);
  const state = getOrCreateRoundState(roundKey);
  const popularity = getPromptPopularity(handle.promptId, handle.contextPopularity);
  const popAvailable = hasUsablePopularity(popularity);

  if (isPopularityMode(state.mode) && !popAvailable) {
    state.mode = "default";
    state.sortedAnswers = null;
  }

  syncSortControls(instance.controls, state.mode, popAvailable);

  if (state.mode === "default") {
    state.sortedAnswers = null;
    if (isExtensionSortedArray(handle.currentAnswers) || forceResort) {
      applyAnswersToFiber(
        handle,
        handle.originalAnswers.slice(),
        resetScroll ? instance.listEl : null,
        false,
      );
    }
  } else {
    const expectedAnswers =
      forceResort || !state.sortedAnswers
        ? sortAnswers(handle.originalAnswers, {
            mode: state.mode,
            popularity,
            shuffleSeed: state.shuffleSeed,
          })
        : state.sortedAnswers;

    state.sortedAnswers = expectedAnswers;

    if (handle.currentAnswers !== expectedAnswers || forceResort) {
      applyAnswersToFiber(
        handle,
        expectedAnswers,
        resetScroll ? instance.listEl : null,
      );
    }
  }

  syncBadgesForList(instance.listEl, state.mode, popularity);
}

function bindNativeSortSelect(instance: ListInstance): void {
  const nativeSelect = findNativeSortSelect(instance.container);
  if (!nativeSelect || instance.nativeSelectBound.has(nativeSelect)) return;

  instance.nativeSelectBound.add(nativeSelect);
  nativeSelect.addEventListener("change", () => {
    if (instance.applyingNativeReset) return;
    if (nativeSelect.value === "alphabetical") return;

    const handle = findAnswerListHandle(instance.listEl);
    if (!handle) return;
    const roundKey = getRoundKey(handle.promptId, handle.contextPopularity?.date ?? null);
    const state = getOrCreateRoundState(roundKey);
    if (state.mode === "default") return;

    state.mode = "default";
    state.sortedAnswers = null;
    applyRoundOrder(instance, true, false);
  });
}

function isOnlyBadgeMutations(records: readonly MutationRecord[]): boolean {
  for (const record of records) {
    for (const node of record.addedNodes) {
      if (!(node instanceof Element) || !node.hasAttribute("data-kr-pop-count")) {
        return false;
      }
    }
    for (const node of record.removedNodes) {
      if (!(node instanceof Element) || !node.hasAttribute("data-kr-pop-count")) {
        return false;
      }
    }
  }
  return true;
}

function attachToAnswerList(listEl: HTMLUListElement): void {
  if (!enabled) return;
  const container = listEl.parentElement;
  if (!container) return;

  const existing = instances.get(listEl);
  if (existing) {
    mountSortRow(container, existing.controls.row);
    bindNativeSortSelect(existing);
    return;
  }

  const handle = findAnswerListHandle(listEl);
  if (!handle) return;

  if (handle.contextPopularity) {
    registerPopularityFromContext(handle.contextPopularity);
  } else {
    const urlDate = extractDateFromUrl(window.location.href);
    if (urlDate) {
      void ensurePopularityFetched(urlDate);
    }
  }

  const instanceRef: { current: ListInstance | null } = { current: null };

  const controls = createSortControls({
    onModeChange: (nextMode) => {
      const inst = instanceRef.current;
      if (!inst) return;
      const liveHandle = findAnswerListHandle(inst.listEl);
      if (!liveHandle) return;

      const roundKey = getRoundKey(
        liveHandle.promptId,
        liveHandle.contextPopularity?.date ?? null,
      );
      const state = getOrCreateRoundState(roundKey);
      state.mode = nextMode;
      if (nextMode === "random") {
        state.shuffleSeed = createShuffleSeed();
      }
      state.sortedAnswers = null;

      if (nextMode !== "default") {
        const nativeSelect = findNativeSortSelect(inst.container);
        if (nativeSelect && nativeSelect.value !== "alphabetical") {
          inst.applyingNativeReset = true;
          setNativeSelectValue(nativeSelect, "alphabetical");
          inst.applyingNativeReset = false;
        }
      }

      applyRoundOrder(inst, true, true);
    },
    onShuffle: () => {
      const inst = instanceRef.current;
      if (!inst) return;
      const liveHandle = findAnswerListHandle(inst.listEl);
      if (!liveHandle) return;

      const roundKey = getRoundKey(
        liveHandle.promptId,
        liveHandle.contextPopularity?.date ?? null,
      );
      const state = getOrCreateRoundState(roundKey);
      state.mode = "random";
      state.shuffleSeed = createShuffleSeed();
      state.sortedAnswers = null;
      applyRoundOrder(inst, true, true);
    },
  });

  // Watch child updates inside the <ul> (e.g., infinite scroll, search, tier filter)
  // while ignoring our own badge insertions/removals so there is zero feedback loop.
  let badgeRaf = false;
  const listObserver = new MutationObserver((records) => {
    if (isOnlyBadgeMutations(records)) return;
    if (badgeRaf) return;
    badgeRaf = true;
    requestAnimationFrame(() => {
      badgeRaf = false;
      const inst = instanceRef.current;
      if (!inst || !inst.listEl.isConnected) return;
      const liveHandle = findAnswerListHandle(inst.listEl);
      if (!liveHandle) return;
      const roundKey = getRoundKey(
        liveHandle.promptId,
        liveHandle.contextPopularity?.date ?? null,
      );
      const state = getOrCreateRoundState(roundKey);
      const popularity = getPromptPopularity(
        liveHandle.promptId,
        liveHandle.contextPopularity,
      );
      syncBadgesForList(inst.listEl, state.mode, popularity);
    });
  });
  listObserver.observe(listEl, { childList: true });

  const instance: ListInstance = {
    listEl,
    container,
    promptId: handle.promptId,
    controls,
    nativeSelectBound: new WeakSet<HTMLSelectElement>(),
    listObserver,
    applyingNativeReset: false,
  };
  instanceRef.current = instance;

  instances.set(listEl, instance);
  activeLists.add(listEl);

  mountSortRow(container, controls.row);
  bindNativeSortSelect(instance);
  applyRoundOrder(instance, false, false);
}

function teardownAll(): void {
  for (const listEl of Array.from(activeLists)) {
    const inst = instances.get(listEl);
    if (inst) {
      inst.listObserver.disconnect();
      inst.controls.row.remove();
    }
    clearCountBadges(listEl);

    if (listEl.isConnected) {
      const handle = findAnswerListHandle(listEl);
      if (handle && isExtensionSortedArray(handle.currentAnswers)) {
        applyAnswersToFiber(handle, handle.originalAnswers.slice(), null, false);
      }
    }

    instances.delete(listEl);
    activeLists.delete(listEl);
  }
}

function setEnabled(next: boolean): void {
  if (enabled === next) return;
  enabled = next;

  if (!enabled) {
    teardownAll();
    return;
  }

  scanDocument();
}

function scanDocument(): void {
  if (!enabled) return;

  if (window.location.href !== lastObservedUrl) {
    lastObservedUrl = window.location.href;
    const urlDate = extractDateFromUrl(lastObservedUrl);
    if (urlDate) {
      void ensurePopularityFetched(urlDate);
    }
  }

  for (const listEl of Array.from(activeLists)) {
    if (!listEl.isConnected) {
      const inst = instances.get(listEl);
      inst?.listObserver.disconnect();
      activeLists.delete(listEl);
    }
  }

  const lists = document.querySelectorAll<HTMLUListElement>(ANSWER_LIST_SELECTOR);
  for (const listEl of lists) {
    attachToAnswerList(listEl);
  }
}

function scheduleScan(): void {
  if (scheduledScan) return;
  scheduledScan = true;
  requestAnimationFrame(() => {
    scheduledScan = false;
    scanDocument();
  });
}

function start(): void {
  // Capture Krillion's own `/api/answer-popularity` fetches immediately at document_start
  // so toggling the extension back on mid-session works without reloading.
  installPopularityInterceptor();

  // Check initial attribute set by the isolated-world bridge if already available.
  const initialAttr = document.documentElement?.getAttribute(ENABLED_DATA_ATTR);
  if (initialAttr === "0") {
    enabled = false;
  }

  window.addEventListener("message", (event) => {
    if (event.source !== window) return;
    if (event.origin !== window.location.origin) return;
    if (!isEnabledStateMessage(event.data)) return;
    setEnabled(event.data.enabled);
  });

  subscribePopularity(() => {
    if (!enabled) return;
    for (const listEl of Array.from(activeLists)) {
      if (!listEl.isConnected) continue;
      const inst = instances.get(listEl);
      if (!inst) continue;
      const handle = findAnswerListHandle(listEl);
      if (!handle) continue;
      const roundKey = getRoundKey(handle.promptId, handle.contextPopularity?.date ?? null);
      const state = getOrCreateRoundState(roundKey);
      // Re-sort only when a popularity mode is active; otherwise just unlock the options.
      applyRoundOrder(inst, isPopularityMode(state.mode), false);
    }
  });

  const bootDom = () => {
    // Re-read in case bridge ran between document_start and DOMContentLoaded.
    const attr = document.documentElement.getAttribute(ENABLED_DATA_ATTR);
    if (attr === "0") {
      enabled = false;
    } else if (attr === "1") {
      enabled = true;
    }

    if (enabled) {
      scanDocument();
    }

    const observer = new MutationObserver((records) => {
      if (!enabled) return;
      // Ignore our own UI/badge insertions and unrelated text/timer updates.
      if (isOnlyBadgeMutations(records)) return;
      let shouldScan = window.location.href !== lastObservedUrl;
      if (!shouldScan) {
        for (const record of records) {
          for (const node of record.addedNodes) {
            if (!(node instanceof Element)) continue;
            if (node.hasAttribute("data-kr-sort-row")) continue;
            if (
              node.matches(ANSWER_LIST_SELECTOR) ||
              node.querySelector(ANSWER_LIST_SELECTOR)
            ) {
              shouldScan = true;
              break;
            }
          }
          if (shouldScan) break;
          for (const node of record.removedNodes) {
            if (
              node instanceof Element &&
              (node.matches(ANSWER_LIST_SELECTOR) || node.querySelector(ANSWER_LIST_SELECTOR))
            ) {
              shouldScan = true;
              break;
            }
          }
          if (shouldScan) break;
        }
      }
      if (shouldScan) {
        scheduleScan();
      }
    });
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
    });
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootDom, { once: true });
  } else {
    bootDom();
  }
}

start();
