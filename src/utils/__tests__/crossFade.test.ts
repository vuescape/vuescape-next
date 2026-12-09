import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { canCrossFade, CROSS_FADE_CLASS, crossFade } from '../crossFade'

/** A stand-in for the browser's view transitions: runs the update at once, and finishes when it's done */
function stubViewTransitions() {
  const startViewTransition = vi.fn((update: () => Promise<void>) => {
    const finished = update()
    return { finished } as unknown as ViewTransition
  })
  Object.defineProperty(document, 'startViewTransition', {
    configurable: true,
    value: startViewTransition,
  })
  return startViewTransition
}

function stubReducedMotion(prefersReducedMotion: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query === '(prefers-reduced-motion: reduce)' && prefersReducedMotion,
  }))
}

describe('crossFade', () => {
  afterEach(() => {
    delete (document as Partial<Document>).startViewTransition
    vi.unstubAllGlobals()
    vi.useRealTimers()
    document.documentElement.classList.remove(CROSS_FADE_CLASS)
  })

  describe('canCrossFade', () => {
    it('should be false without view transitions in the browser', () => {
      // Arrange
      stubReducedMotion(false)

      // Act
      const actual = canCrossFade()

      // Assert
      expect(actual).toBe(false)
    })

    it('should be false when the user prefers reduced motion', () => {
      // Arrange
      stubViewTransitions()
      stubReducedMotion(true)

      // Act
      const actual = canCrossFade()

      // Assert
      expect(actual).toBe(false)
    })

    it('should be true with view transitions and no preference for reduced motion', () => {
      // Arrange
      stubViewTransitions()
      stubReducedMotion(false)

      // Act
      const actual = canCrossFade()

      // Assert
      expect(actual).toBe(true)
    })
  })

  describe('crossFade', () => {
    beforeEach(() => {
      vi.useFakeTimers()
    })

    it('should show the new content once the update is done, with its styles until then', async () => {
      // Arrange
      const startViewTransition = stubViewTransitions()
      let finishUpdate = () => {}
      const update = vi.fn(() => new Promise<void>((resolve) => (finishUpdate = resolve)))

      // Act
      crossFade(update, 300)
      const isStyledWhileUpdating = document.documentElement.classList.contains(CROSS_FADE_CLASS)
      finishUpdate()
      await vi.advanceTimersByTimeAsync(0)

      // Assert
      expect(startViewTransition).toHaveBeenCalledTimes(1)
      expect(update).toHaveBeenCalledTimes(1)
      expect(isStyledWhileUpdating).toBe(true)
      expect(document.documentElement.classList.contains(CROSS_FADE_CLASS)).toBe(false)
    })

    it('should stop waiting for the update after the longest wait', async () => {
      // Arrange
      stubViewTransitions()
      const update = () => new Promise<void>(() => {})

      // Act
      crossFade(update, 300)
      await vi.advanceTimersByTimeAsync(299)
      const isWaitingJustBefore = document.documentElement.classList.contains(CROSS_FADE_CLASS)
      await vi.advanceTimersByTimeAsync(1)

      // Assert
      expect(isWaitingJustBefore).toBe(true)
      expect(document.documentElement.classList.contains(CROSS_FADE_CLASS)).toBe(false)
    })

    it('should keep its styles for a later cross-fade when an earlier one ends', async () => {
      // Arrange
      stubViewTransitions()
      let finishFirst = () => {}
      crossFade(() => new Promise<void>((resolve) => (finishFirst = resolve)), 300)
      crossFade(() => new Promise<void>(() => {}), 300)

      // Act
      finishFirst()
      await vi.advanceTimersByTimeAsync(0)

      // Assert
      expect(document.documentElement.classList.contains(CROSS_FADE_CLASS)).toBe(true)
    })
  })
})
