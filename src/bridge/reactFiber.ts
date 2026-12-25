import type { AnswerItem, PopularityResponse } from "../core/types";

interface ReactDispatchQueue {
  dispatch?: (action: unknown) => void;
  lastRenderedState?: unknown;
}

interface ReactHookNode {
  memoizedState: unknown;
  queue: ReactDispatchQueue | null;
  next: ReactHookNode | null;
}

interface ReactContextDependency {
  context?: unknown;
  memoizedValue?: unknown;
  next: ReactContextDependency | null;
}

export interface ReactFiberLike {
  return: ReactFiberLike | null;
  alternate: ReactFiberLike | null;
  memoizedProps: Record<string, unknown> | null;
  pendingProps: Record<string, unknown> | null;
  memoizedState: ReactHookNode | null;
  dependencies?: {
    firstContext?: ReactContextDependency | null;
  } | null;
  key?: string | null;
}

export interface AnswerListHandle {
  fiber: ReactFiberLike;
  promptId: string;
  currentAnswers: AnswerItem[];
  originalAnswers: AnswerItem[];
  contextPopularity: PopularityResponse | null;
}

export function isExtensionSortedArray(answers: AnswerItem[]): boolean {
  return knownSortedArrays.has(answers);
}

/** Remember the untouched original A–Z array for each unique answer-list array instance. */
const originalByPrompt = new Map<string, AnswerItem[]>();
const knownSortedArrays = new WeakSet<AnswerItem[]>();
const pendingResets = new WeakMap<ReactFiberLike, number>();

export function getFiberFromElement(el: Element): ReactFiberLike | null {
  const keys = Object.keys(el);
  for (const key of keys) {
    if (key.startsWith("__reactFiber$") || key.startsWith("__reactInternalInstance$")) {
      const fiber = (el as unknown as Record<string, unknown>)[key];
      if (fiber && typeof fiber === "object") {
        return fiber as ReactFiberLike;
      }
    }
  }
  return null;
}

function isPopularityLike(value: unknown): value is PopularityResponse {
  if (!value || typeof value !== "object") return false;
  const obj = value as Record<string, unknown>;
  return (
    typeof obj.date === "string" &&
    typeof obj.asOf === "string" &&
    !!obj.prompts &&
    typeof obj.prompts === "object"
  );
}

function readPopularityFromDependencies(fiber: ReactFiberLike): PopularityResponse | null {
  let dep = fiber.dependencies?.firstContext ?? null;
  let guard = 0;
  while (dep && guard < 32) {
    if (isPopularityLike(dep.memoizedValue)) {
      return dep.memoizedValue;
    }
    dep = dep.next;
    guard++;
  }
  return null;
}

function readPopularityFromAncestors(start: ReactFiberLike): PopularityResponse | null {
  let cursor: ReactFiberLike | null = start;
  let guard = 0;
  while (cursor && guard < 40) {
    const fromDep = readPopularityFromDependencies(cursor);
    if (fromDep) return fromDep;
    const value = cursor.memoizedProps?.value;
    if (isPopularityLike(value)) {
      return value;
    }
    cursor = cursor.return;
    guard++;
  }
  return null;
}

/**
 * Derive a stable cache key for a round's original array.
 * Combines `promptId`, length, and boundary answer strings so switching dates
 * cleanly replaces the cached original instead of reusing yesterday's answers.
 */
function buildOriginalCacheKey(promptId: string, answers: readonly AnswerItem[]): string {
  const first = answers[0]?.answer ?? "";
  const last = answers[answers.length - 1]?.answer ?? "";
  const mid = answers[Math.floor(answers.length / 2)]?.answer ?? "";
  return `${promptId}|${answers.length}|${first}|${mid}|${last}`;
}

/** Walk up from `ul[aria-label="Answers"]` to locate Krillion's AnswerList React fiber. */
export function findAnswerListHandle(listEl: HTMLUListElement): AnswerListHandle | null {
  let fiber = getFiberFromElement(listEl);
  let guard = 0;

  while (fiber && guard < 20) {
    const props = fiber.memoizedProps;
    if (
      props &&
      Array.isArray(props.answers) &&
      typeof props.promptId === "string"
    ) {
      const promptId = props.promptId;
      const currentAnswers = props.answers as AnswerItem[];
      const contextPopularity = readPopularityFromAncestors(fiber);

      let originalAnswers: AnswerItem[];
      if (knownSortedArrays.has(currentAnswers)) {
        const cachedKey = getCachedOriginalKeyForSorted(currentAnswers);
        originalAnswers =
          (cachedKey ? originalByPrompt.get(cachedKey) : undefined) ?? currentAnswers;
      } else {
        const cacheKey = buildOriginalCacheKey(promptId, currentAnswers);
        const existing = originalByPrompt.get(cacheKey);
        if (existing) {
          originalAnswers = existing;
        } else {
          originalAnswers = currentAnswers.slice();
          originalByPrompt.set(cacheKey, originalAnswers);
        }
      }

      return {
        fiber,
        promptId,
        currentAnswers,
        originalAnswers,
        contextPopularity,
      };
    }
    fiber = fiber.return;
    guard++;
  }

  return null;
}

const sortedToOriginalKey = new WeakMap<AnswerItem[], string>();

function getCachedOriginalKeyForSorted(sorted: AnswerItem[]): string | undefined {
  return sortedToOriginalKey.get(sorted);
}

/**
 * Find the `visibleCount` `useState` hook in Krillion's AnswerList component.
 * In Krillion's component it is the sole numeric `useState` hook (initialized to 100).
 */
function findVisibleCountHook(fiber: ReactFiberLike): ReactHookNode | null {
  let hook = fiber.memoizedState;
  let guard = 0;
  while (hook && guard < 24) {
    if (
      hook.queue &&
      typeof hook.queue.dispatch === "function" &&
      typeof hook.memoizedState === "number"
    ) {
      return hook;
    }
    hook = hook.next;
    guard++;
  }
  return null;
}

/**
 * Patch the cached React element held by the parent `Context.Provider` (or parent fiber)
 * so periodic parent re-renders (e.g. Krillion's 1-second countdown timer or 45-second
 * popularity refresh) keep passing `nextAnswers` instead of reverting to the original A–Z array.
 */
function patchParentElementProps(fiber: ReactFiberLike, nextAnswers: AnswerItem[]): void {
  const parent = fiber.return;
  if (!parent) return;

  const patchCandidate = (holder: ReactFiberLike | null) => {
    const child = holder?.memoizedProps?.children;
    if (!child || typeof child !== "object" || Array.isArray(child)) return;
    const el = child as { props?: Record<string, unknown> };
    if (!el.props || !Array.isArray(el.props.answers) || typeof el.props.promptId !== "string") {
      return;
    }
    if (el.props.answers === nextAnswers) return;
    try {
      if (!Object.isFrozen(el)) {
        el.props = { ...el.props, answers: nextAnswers };
      } else if (!Object.isFrozen(el.props)) {
        el.props.answers = nextAnswers;
      }
    } catch {
      // Ignore if host object is non-writable
    }
  };

  patchCandidate(parent);
  patchCandidate(parent.alternate);
}

/**
 * Swap the `answers` prop on the React fiber (and its cached parent React element)
 * and trigger a clean React re-render so Krillion's own `useMemo` pipeline (tier filters,
 * search, infinite scroll) operates on the full sorted dataset without changing Krillion's UI.
 */
export function applyAnswersToFiber(
  handle: AnswerListHandle,
  nextAnswers: AnswerItem[],
  resetScrollEl?: HTMLUListElement | null,
  markAsSorted = true,
): void {
  const { fiber, promptId, originalAnswers } = handle;
  const origKey = buildOriginalCacheKey(promptId, originalAnswers);
  if (markAsSorted) {
    knownSortedArrays.add(nextAnswers);
    sortedToOriginalKey.set(nextAnswers, origKey);
  }

  patchParentElementProps(fiber, nextAnswers);

  const patchProps = (target: ReactFiberLike | null) => {
    if (!target || !target.memoizedProps) return;
    target.memoizedProps = { ...target.memoizedProps, answers: nextAnswers };
    target.pendingProps = target.memoizedProps;
  };

  patchProps(fiber);
  patchProps(fiber.alternate);

  if (resetScrollEl) {
    resetScrollEl.scrollTop = 0;
  }

  const visibleHook = findVisibleCountHook(fiber);
  const dispatch = visibleHook?.queue?.dispatch;
  if (!dispatch) return;

  const prevRaf = pendingResets.get(fiber);
  if (prevRaf !== undefined) {
    window.cancelAnimationFrame(prevRaf);
    pendingResets.delete(fiber);
  }

  const currentCount = typeof visibleHook.memoizedState === "number" ? visibleHook.memoizedState : 100;
  if (currentCount !== 100) {
    dispatch(100);
  } else {
    // Dispatching 100 when state is already 100 bails out in React 19; bump to 101
    // then restore 100 on the next animation frame so React never coalesces both
    // updates into a no-op bailout (even while the popup briefly covers the tab).
    dispatch(101);
    const rafId = window.requestAnimationFrame(() => {
      const innerRaf = window.requestAnimationFrame(() => {
        pendingResets.delete(fiber);
        dispatch(100);
      });
      pendingResets.set(fiber, innerRaf);
    });
    pendingResets.set(fiber, rafId);
  }
}

/** Read the exact `answer` key from an `<li>` element's React fiber (set via `key={e.answer}`). */
export function getAnswerKeyFromListItem(li: HTMLLIElement): string | null {
  const fiber = getFiberFromElement(li);
  if (fiber && typeof fiber.key === "string" && fiber.key.length > 0) {
    return fiber.key;
  }
  const label = li.querySelector<HTMLElement>("span.flex-1 span");
  return label?.textContent?.trim() || null;
}
