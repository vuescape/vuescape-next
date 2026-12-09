/** On the page's root element while a cross-fade runs, for its CSS (see TableTabs' styles) */
export const CROSS_FADE_CLASS = 'vuescape-cross-fade'

// The cross-fade running, so an earlier one that ends late (it's skipped when another starts) doesn't end its styles
let latestTransition: ViewTransition | undefined

/** Whether crossFade can run: the browser has same-document view transitions, and the user hasn't asked for less motion */
export function canCrossFade(): boolean {
  const result =
    typeof document.startViewTransition === 'function' &&
    !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  return result
}

/**
 * Changes what the page shows with a short cross-fade, rather than showing the new content as it builds (e.g. a tab's
 * table, which takes a few frames to get its rows, column widths and height). The browser keeps showing the page as it
 * was until `update` resolves, then fades to the page as it is. `update` makes the change and resolves once the new
 * content looks as it will. The page doesn't respond meanwhile, so the wait is cut short after `maxWaitMs`.
 *
 * Only when canCrossFade() is true.
 */
export function crossFade(update: () => Promise<void>, maxWaitMs: number) {
  const root = document.documentElement
  root.classList.add(CROSS_FADE_CLASS)
  const transition = document.startViewTransition(() =>
    Promise.race([update(), new Promise<void>((resolve) => setTimeout(resolve, maxWaitMs))]),
  )
  latestTransition = transition
  const end = () => {
    if (latestTransition === transition) {
      root.classList.remove(CROSS_FADE_CLASS)
      latestTransition = undefined
    }
  }
  void transition.finished.then(end, end)
}
